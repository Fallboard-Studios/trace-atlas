// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2)
// ========================================
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SWEEP_BPM,
  formatSweep,
  sweepChecks,
  sweepSong,
  sweepTallies,
  sweepWorld,
  sweepWorlds,
  type SlotReason,
  type SweepChord,
  type SweepSection,
  type SweepSong,
  type SweepWorld,
} from './chordSweep';
import { SIM_SEED_COORDS } from './lifecycleSim';
import { fifthsBetween, labelOf, sharesChord } from '../engine/chordWalk';
import { voiceChord } from '../engine/harmonySystem';
import { holdFor, setlistSize, songOf } from '../engine/songForm';
import { roleOf, type KeyName } from '../data/chordRoles';
import { BAND_UNTIL_DIAL, KEY_STEPS_BY_BAND } from '../constants';
import { worldKeyOf } from '../utils/worldKey';

/** Every check at 0. */
const NO_FAULTS = { total: 0, eight: 0, spelling: 0, distinct: 0, move: 0, cycle: 0, join: 0, key: 0, repeat: 0 };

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

/** Role `role` of `key` as the recipe voices it at two colours (Task 26), a first pick: a chord the checks pass. */
const voiced = (role: string, key: KeyName) => ({ ...voiceChord(role, key, 2), from: 'first pick' });
/** Role `role` in C, voiced. */
const built = (role: string) => voiced(role, 'C');
/** Its eight notes, a copy. */
const notesOf = (role: string) => [...built(role).notes];

/** Role `role` of `key` as the sweep reads a chord at `place`: the recipe's chord, the reasons as written. */
const chordAt = (role: string, key: KeyName, place: number): SweepChord => {
  const chord = voiced(role, key);
  return { place, role, name: chord.name, notes: [...chord.notes], reasons: [...AS_WRITTEN], from: chord.from };
};

describe('sweepSong (Task 1)', () => {
  it('gives the opener of Kryndara as its six sections, the join included, each labelled by its written progression and its chords as built', () => {
    const song = songOf(KRYNDARA, 0);
    const swept = sweepSong(KRYNDARA, 0);
    expect(swept.worldKey).toBe(KRYNDARA);
    expect(swept.songIndex).toBe(0);
    expect(swept.shapeId).toBe('opener');
    expect(swept.ending).toBe(song.ending);
    // The opener's five, and the connector its joins lay (CHORD_GRAMMAR §1.7; the verse's join to the chorus is
    // direct since Gate R2, vi7 → III7).
    expect(swept.sections.map((s) => s.type)).toEqual(['intro', 'chorusIntro', 'chorus', 'verse', 'chorus', 'outro']);
    expect(swept.sections.map((s) => s.label)).toEqual(song.sections.map((s) => labelOf(s.type, s.written)));
    expect(swept.sections[0].label).toMatch(/^intro in [A-G]b? · /);
    expect(swept.sections.map((s) => s.passes)).toEqual(song.sections.map((s) => s.passes));
    swept.sections.forEach((section, i) => {
      const chords = song.sections[i].chords;
      expect(section.chords.map((c) => c.name)).toEqual(chords.map((c) => c.name));
      section.chords.forEach((chord, place) => {
        expect(chord.place).toBe(place);
        expect(chord.notes).toEqual(chords[place].notes);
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
    expect(again.sections[0].chords[0].notes[0]).toBe(songOf(KRYNDARA, 0).sections[0].chords[0].notes[0]);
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

  it('gives the same chords whichever song is asked first', () => {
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

/** A song of an intro and a chorus of four chords in C, for a check of the notes to be broken on: its walks are
 *  moves of the table and its join direct, so only the notes given can fail. */
function fixture(rows: string[][]): SweepSong {
  const roles = ['I', 'IV', 'V', 'vi7'];
  return {
    worldKey: 'fixture',
    songIndex: 2,
    shapeId: 'opener',
    ending: 'outro',
    sections: [
      {
        type: 'intro',
        label: 'open',
        written: { key: 'C', roles: ['V'] },
        passes: 1,
        chords: [chordAt('V', 'C', 0)],
      },
      {
        type: 'chorus',
        label: 'lift',
        written: { key: 'C', roles },
        passes: 2,
        chords: rows.map((notes, place) => ({ ...chordAt(roles[place], 'C', place), notes })),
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

  it('lists nothing on a song of chords as the recipe voices them', () => {
    expect(sweepChecks(fixture([notesOf('I'), notesOf('IV'), notesOf('V'), notesOf('ii7')]))).toEqual([]);
  });

  it('lists a chord of seven notes, a name with sharps and flats both, and a chord of three distinct notes, each by its section and chord', () => {
    const seven = notesOf('IV').slice(0, 7);
    const mixed = notesOf('V');
    mixed[3] = 'G#b';
    const three = ['C', 'E', 'G', 'C', 'E', 'G', 'C', 'E'];
    const faults = sweepChecks(fixture([notesOf('I'), seven, mixed, three]));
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
      fixture([notesOf('I'), notesOf('IV'), notesOf('V'), ['C', 'B#', 'E', 'G', 'C', 'E', 'G', 'B#']])
    );
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[3, 'distinct']]);
  });

  it('allows four to six distinct notes and no fewer or more', () => {
    const four = ['C', 'E', 'G', 'D', 'C', 'E', 'G', 'D'];
    const six = ['C', 'E', 'G', 'D', 'A', 'F', 'G', 'D'];
    const seven = ['C', 'E', 'G', 'D', 'A', 'F', 'B', 'D'];
    const faults = sweepChecks(fixture([four, six, seven, notesOf('ii7')]));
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

});

// ========================================
// THE REPORT AND THE TALLIES (Task 2)
// ========================================

/** A section of `label` with one chord a role of `roles`, in C, the reasons as written. */
const sectionOf = (
  type: SweepSection['type'],
  label: string,
  roles: string[],
  more: Partial<SweepSection> = {}
): SweepSection => ({
  type,
  label,
  written: { key: 'C', roles },
  passes: 1,
  chords: roles.map((role, place) => chordAt(role, 'C', place)),
  ...more,
});

/** One world of one song: a verse of `verse`, a chorus of `chorus` played twice, an outro; every move and join one
 *  the table allows, so the checks pass. */
const worldOf = (worldKey: string, verse: string, chorus: string): SweepWorld => ({
  worldKey,
  songs: [
    {
      worldKey,
      songIndex: 1,
      shapeId: 'two-verses',
      ending: 'outro',
      sections: [
        sectionOf('verse', verse, ['I', 'iii7']),
        sectionOf('chorus', chorus, ['IV', 'V'], { passes: 2 }),
        sectionOf('outro', 'close', ['vi7', 'IV', 'ii7', 'I']),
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
    const verse = at('  home-walk · 1 pass');
    const chorus = at('  lift · 2 passes');
    const outro = at('  close · 1 pass');
    expect([world, song, verse, chorus, outro].every((i) => i >= 0)).toBe(true);
    expect(world).toBeLessThan(song);
    expect(song).toBeLessThan(verse);
    // Each section's chords follow it, one line a chord, in playing order.
    const chordLines = (from: number, count: number) => lines.slice(from + 1, from + 1 + count);
    const reasons = AS_WRITTEN.join(' · ');
    // A chord's line (Task 19): its place, its role, its name, its notes, the reasons, and the move it came from.
    expect(chordLines(verse, 2).map((l) => l.trim().split(/\s{2,}/))).toEqual([
      ['0', 'I', built('I').name, notesOf('I').join(' '), reasons, built('I').from],
      ['1', 'iii7', built('iii7').name, notesOf('iii7').join(' '), reasons, built('iii7').from],
    ]);
    expect(verse + 3).toBe(chorus);
    expect(chordLines(chorus, 2).map((l) => l.trim().split(/\s{2,}/)[2])).toEqual(['IV', 'V'].map((r) => built(r).name));
    expect(chorus + 3).toBe(outro);
    expect(chordLines(outro, 4).map((l) => l.trim().split(/\s{2,}/)[2])).toEqual(
      ['vi7', 'IV', 'ii7', 'I'].map((r) => built(r).name)
    );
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
      .find((l) => l.trim().startsWith('0  I '))!;
    expect(line.trim().split(/\s{2,}/)[4]).toBe('back · colour · skeleton · back · colour · skeleton · back · colour');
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
    expect(lines).toContain('  lift · 4 passes · doubled');
    expect(lines).toContain('  lift · 3 passes · ending fade');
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
    expect(lines.indexOf('  long-climb · 1 pass')).toBeLessThan(checks);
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
    expect(lines.filter((l) => /^ {4}\d+ {2}\S+ +[A-G]\S* {2}/.test(l))).toHaveLength(chordCount);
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
      sectionOf('chorus', 'lift', ['IV']),
      sectionOf('chorus', 'flat-side', ['I', 'vi7']),
    ];
    world.songs.push({ ...song, songIndex: 2, sections: [sectionOf('verse', 'home-walk', ['I'])] });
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
    broken.songs[0].sections[2].chords[1].notes = ['C', 'E', 'G#b', 'D', 'B', 'C', 'E', 'G'];
    const tallies = sweepTallies([worldOf('12:68', 'home-walk', 'lift'), broken]);
    expect(tallies.faults).toEqual({ ...NO_FAULTS, total: 3, eight: 1, spelling: 1, distinct: 1 });
    expect(sweepTallies([worldOf('12:68', 'home-walk', 'lift')]).faults).toEqual(NO_FAULTS);
  });

  it('counts nothing over no worlds', () => {
    expect(sweepTallies([])).toEqual({
      worlds: 0,
      songs: 0,
      bpm: SWEEP_BPM,
      labels: [],
      roles: [],
      connectors: { total: 0, needed: 0, breath: 0, lifted: 0, borrowed: 0, pinned: 0 },
      keyChanges: 0,
      worldsWithNoKeyChange: 0,
      fallbacks: 0,
      unended: 0,
      lengths: [],
      faults: NO_FAULTS,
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

// ========================================
// THE WALK SLICE'S COLUMNS, CHECKS AND TALLIES (Task 19)
// ========================================

/** A section of `type` in `key` playing `roles` (Task 19's fixtures), its chords as the recipe voices them. A
 *  connector `switched` reads its first `at` roles in `from`; its label names both keys, as sweepSong's does. */
function walkSection(type: SweepSection['type'], key: KeyName, roles: string[], more: Partial<SweepSection> = {}): SweepSection {
  const switched = more.switched;
  const label = switched ? `${type} ${switched.from}→${key} · ${roles.join(' ')}` : labelOf(type, { key, roles });
  return {
    type,
    label,
    written: { key, roles },
    passes: 1,
    chords: roles.map((role, place) => chordAt(role, switched && place < switched.at ? switched.from : key, place)),
    ...more,
  };
}

/** A song of a verse in C, then `rest`; every walk a move of the table. */
const walkSong = (songIndex: number, shapeId: string, rest: SweepSection[], verse = ['I', 'ii7', 'V', 'vi7']): SweepSong => ({
  worldKey: 'walks',
  songIndex,
  shapeId,
  ending: 'outro',
  sections: [walkSection('verse', 'C', verse, { passes: 2 }), ...rest],
});

/** The clean song: the verse, then a chorus in C on IV, which vi7 moves to. */
const cleanChorus = (roles = ['IV', 'V', 'I', 'Isus'], more: Partial<SweepSection> = {}) =>
  walkSection('chorus', 'C', roles, { passes: 2, keyFrom: 'C', ...more });

/** Song A: the verse, a needed verseOutro from C to G (IV of C is bVII of G, which moves to V), a chorus in G. */
const songA = () =>
  walkSong(1, 'two-verses', [
    walkSection('verseOutro', 'G', ['IV', 'V'], { connector: 'needed', switched: { from: 'C', at: 1 } }),
    walkSection('chorus', 'G', ['I', 'IV', 'V', 'vi7'], { passes: 2, keyFrom: 'C' }),
  ]);

/** Song B: the verse, a breath in C (ii7 V, and V moves to IV), the chorus in C. */
const songB = () => walkSong(2, 'bridge', [walkSection('verseOutro', 'C', ['ii7', 'V'], { connector: 'breath' }), cleanChorus()]);

/** The faults of `song` as check, section and chord. */
const faultsOf = (song: SweepSong) => sweepChecks(song).map((f) => ({ check: f.check, section: f.section, chord: f.chord }));

describe('sweepSong reads the walk (Task 19)', () => {
  it('gives each section its written progression, each chord its role and the move it came from, as the song has them', () => {
    for (const index of [0, 1, 2]) {
      const song = songOf(KRYNDARA, index);
      const swept = sweepSong(KRYNDARA, index);
      swept.sections.forEach((section, i) => {
        const drawn = song.sections[i];
        expect(section.written).toEqual(drawn.written);
        expect(section.chords.map((c) => [c.role, c.from])).toEqual(drawn.chords.map((c) => [c.role, c.from]));
        expect(section.connector).toBe(drawn.connector);
        expect(section.switched).toEqual(drawn.switched);
        expect(section.variant).toBe(drawn.variant);
        expect(section.unended).toBe(drawn.unended);
      });
    }
  });

  it("labels a connector by both its keys where it switches, as the overlay's chord line does", () => {
    const keys = SIM_SEED_COORDS.map(worldKeyOf);
    const found = keys
      .flatMap((key) => [0, 1, 2].map((i) => ({ key, i, song: songOf(key, i) })))
      .flatMap(({ key, i, song }) => song.sections.map((s, at) => ({ key, i, at, s })))
      .find(({ s }) => s.switched !== undefined)!;
    const swept = sweepSong(found.key, found.i).sections[found.at];
    expect(swept.label).toBe(`${found.s.type} ${found.s.switched!.from}→${found.s.written.key} · ${found.s.written.roles.join(' ')}`);
  });

  it("gives the chorus the verse's key and the bridge the chorus's, as keyFrom, and nothing else one", () => {
    const keys = SIM_SEED_COORDS.map(worldKeyOf);
    const songs = keys.flatMap((key) => Array.from({ length: 1 + setlistSize(key) }, (_, i) => sweepSong(key, i)));
    let bridges = 0;
    for (const song of songs) {
      const keyOf = (type: string) => song.sections.find((s) => s.type === type && s.connector === undefined)?.written.key;
      for (const section of song.sections) {
        const expected =
          section.connector !== undefined ? undefined : section.type === 'chorus' ? keyOf('verse') : section.type === 'bridge' ? keyOf('chorus') : undefined;
        expect(section.keyFrom, `${song.worldKey} song ${song.songIndex} ${section.type}`).toBe(expected);
        if (section.type === 'bridge') bridges++;
      }
    }
    expect(bridges).toBeGreaterThan(10);
  });
});

describe('sweepChecks: the walk slice checks (Task 19)', () => {
  it('lists nothing on the clean fixture songs: a direct join, a needed connector and a breath', () => {
    expect(faultsOf(walkSong(1, 'two-verses', [cleanChorus()]))).toEqual([]);
    expect(faultsOf(songA())).toEqual([]);
    expect(faultsOf(songB())).toEqual([]);
  });

  it('a move off the table fails move alone, on the chord it moves to', () => {
    // iii7 does not move to V.
    expect(faultsOf(walkSong(1, 'two-verses', [cleanChorus()], ['I', 'iii7', 'V', 'vi7']))).toEqual([{ check: 'move', section: 0, chord: 2 }]);
  });

  it('a role the table lacks fails move alone, and names it', () => {
    const song = walkSong(1, 'two-verses', [cleanChorus()]);
    song.sections[0] = { ...song.sections[0], written: { key: 'C', roles: ['I', 'ii7', 'V', 'vii'] } };
    const faults = sweepChecks(song);
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['move', 0, 3]]);
    expect(faults[0].detail).toContain('vii');
  });

  it('a section of two passes whose last chord does not lead to its first fails cycle alone, on its last chord', () => {
    expect(faultsOf(walkSong(1, 'two-verses', [cleanChorus()], ['I', 'IV', 'V', 'I']))).toEqual([{ check: 'cycle', section: 0, chord: 3 }]);
    // The same walk played once needs no cycle.
    const once = walkSong(1, 'two-verses', [cleanChorus()], ['I', 'IV', 'V', 'I']);
    once.sections[0] = { ...once.sections[0], passes: 1 };
    expect(faultsOf(once)).toEqual([]);
  });

  it('a join neither direct nor connected fails join alone, on the arriving chord', () => {
    // vi7 does not move to V7, in C read either way.
    const faults = sweepChecks(walkSong(1, 'two-verses', [cleanChorus(['V7', 'vi7', 'IV', 'I'])]));
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['join', 1, 0]]);
    expect(faults[0].detail).toContain(`${built('vi7').name} → ${built('V7').name}`);
  });

  it("a connector whose last chord does not lead to the arriving first fails join, on the connector's last chord", () => {
    const song = songA();
    // The connector ends on V of G, which does not move to ii7.
    song.sections[2] = walkSection('chorus', 'G', ['ii7', 'V', 'I', 'vi7'], { passes: 2, keyFrom: 'C' });
    expect(faultsOf(song)).toEqual([{ check: 'join', section: 1, chord: 1 }]);
  });

  it("a needed connector's first chord must follow the leaving chord; a breath's need not", () => {
    // vi7 of C does not move to V of C.
    const needed = walkSong(1, 'two-verses', [walkSection('verseOutro', 'C', ['V7', 'I'], { connector: 'needed' }), cleanChorus()]);
    expect(faultsOf(needed)).toEqual([{ check: 'move', section: 1, chord: 0 }]);
    const breath = walkSong(1, 'two-verses', [walkSection('verseOutro', 'C', ['V7', 'I'], { connector: 'breath' }), cleanChorus()]);
    expect(faultsOf(breath)).toEqual([]);
  });

  it('two choruses in a row are one section loop: their join is not checked, even where the last does not lead to the first', () => {
    // V7 does not move to IV; played once, neither chorus needs to cycle.
    const once = cleanChorus(['IV', 'V', 'I', 'V7'], { passes: 1 });
    expect(roleOf('V7')!.next).not.toContain('IV');
    expect(faultsOf(walkSong(1, 'two-verses', [once, { ...once, ending: 'thin' }]))).toEqual([]);
  });

  it('a key move further round the circle of fifths than the band allows fails key alone, on the first chord', () => {
    const max = KEY_STEPS_BY_BAND[BAND_UNTIL_DIAL];
    expect(fifthsBetween('Gb', 'C')).toBeGreaterThan(max);
    const faults = sweepChecks(walkSong(1, 'two-verses', [cleanChorus(undefined, { keyFrom: 'Gb' })]));
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['key', 1, 0]]);
    expect(faults[0].detail).toContain('Gb→C');
    // Within the band and sharing a chord: no fault.
    expect(sharesChord('F', 'C')).toBe(true);
    expect(faultsOf(walkSong(1, 'two-verses', [cleanChorus(undefined, { keyFrom: 'F' })]))).toEqual([]);
  });

  it('a chord that repeats the one before it fails repeat alone, not move as well', () => {
    expect(roleOf('V')!.next).not.toContain('V');
    expect(faultsOf(walkSong(1, 'two-verses', [cleanChorus()], ['I', 'V', 'V', 'vi7']))).toEqual([{ check: 'repeat', section: 0, chord: 2 }]);
  });

  it('lists the same chord across a connector key switch as a repeat: V of C then I of G is G twice', () => {
    const song = songA();
    song.sections[1] = walkSection('verseOutro', 'G', ['V', 'I'], { connector: 'breath', switched: { from: 'C', at: 1 } });
    song.sections[2] = walkSection('chorus', 'G', ['IV', 'V', 'I', 'vi7'], { passes: 2, keyFrom: 'C' });
    expect(faultsOf(song)).toEqual([{ check: 'repeat', section: 1, chord: 1 }]);
  });

  it('lists nothing over the opener and setlist of every one of the 121 grid worlds', () => {
    const faults = SIM_SEED_COORDS.map(worldKeyOf).flatMap((key) => sweepWorld(key).songs.flatMap(sweepChecks));
    expect(faults).toEqual([]);
  });
});

describe('formatSweep: the walk slice lines (Task 19)', () => {
  const lines = () => formatSweep([{ worldKey: 'walks', songs: [songA(), songB()] }]).split('\n');

  it('prints a drawn section as its label, its passes and, for a chorus or a bridge, its key move', () => {
    expect(lines()).toContain('  verse in C · I ii7 V vi7 · 2 passes');
    expect(lines()).toContain('  chorus in G · I IV V vi7 · 2 passes · key moved C→G (one step; shares C)');
    expect(lines()).toContain('  chorus in C · IV V I Isus · 2 passes · key kept');
  });

  it('prints a connector as its label and its reason, the leaving and arriving chords named', () => {
    const am7 = built('vi7').name;
    expect(lines()).toContain(`  ↳ verseOutro C→G · IV V · needed (no move ${am7} → G)`);
    expect(lines()).toContain(`  ↳ verseOutro in C · ii7 V · breath (${am7} → ${built('IV').name} is direct)`);
  });

  it('marks a lifted and a borrowed connector, an intro and an outro that play another section, an unended outro and a fallback', () => {
    const song = walkSong(1, 'two-verses', [
      walkSection('verseOutro', 'C', ['ii7', 'V'], { connector: 'lifted' }),
      cleanChorus(undefined, { fallback: true }),
      walkSection('chorusOutro', 'C', ['I', 'Isus'], { connector: 'borrowed' }),
      walkSection('outro', 'C', ['IV', 'V'], { variant: 'before', unended: true }),
    ]);
    song.sections.unshift(walkSection('intro', 'C', ['IV', 'V', 'I', 'Isus'], { passes: 2, variant: 'chorus' }));
    const printed = formatSweep([{ worldKey: 'walks', songs: [song] }]).split('\n');
    expect(printed).toContain('  intro in C · IV V I Isus · 2 passes · (the chorus, plainer)');
    expect(printed.find((l) => l.startsWith('  ↳ verseOutro in C · ii7 V · lifted'))).toBeDefined();
    expect(printed).toContain('  chorus in C · IV V I Isus · 2 passes · key kept · fallback');
    expect(printed.find((l) => l.startsWith('  ↳ chorusOutro in C · I Isus · borrowed'))).toBeDefined();
    expect(printed).toContain('  outro in C · IV V · 1 pass · (the section before, ended) · unended');
    // And the marks are listed after the checks, by world, song and section.
    const marks = printed.slice(printed.indexOf('## Marks'));
    expect(marks).toContain('- walks · song 1 · section 3 (chorus) · fallback');
    expect(marks).toContain('- walks · song 1 · section 5 (outro) · unended');
  });

  it('says so when nothing is marked', () => {
    const printed = lines();
    expect(printed[printed.indexOf('## Marks') + 2]).toBe('None.');
  });
});

describe('sweepTallies: the walk slice tallies (Task 19)', () => {
  it('counts a needed and a breath connector, one key change and the worlds with none', () => {
    const tallies = sweepTallies([
      { worldKey: 'walks', songs: [songA(), songB()] },
      { worldKey: 'kept', songs: [songB()] },
    ]);
    expect(tallies.connectors).toEqual({ total: 3, needed: 1, breath: 2, lifted: 0, borrowed: 0, pinned: 0 });
    expect(tallies.keyChanges).toBe(1);
    expect(tallies.worldsWithNoKeyChange).toBe(1);
  });

  it("counts a role's picks by type, a song once for each label it plays, and the histogram sums to the picks", () => {
    const tallies = sweepTallies([{ worldKey: 'walks', songs: [songA(), songB()] }]);
    const chorus = tallies.roles.find((t) => t.type === 'chorus')!;
    // Song A's chorus I IV V vi7 and song B's IV V I Isus.
    expect(chorus.picks).toBe(8);
    expect(chorus.roles).toEqual([
      { role: 'I', picks: 2, share: 0.25 },
      { role: 'IV', picks: 2, share: 0.25 },
      { role: 'V', picks: 2, share: 0.25 },
      { role: 'Isus', picks: 1, share: 0.125 },
      { role: 'vi7', picks: 1, share: 0.125 },
    ]);
    for (const type of tallies.roles) expect(type.roles.reduce((n, r) => n + r.picks, 0)).toBe(type.picks);
    // A chorus played twice in one song is one label: its roles count once.
    const twice = songB();
    twice.sections.push(cleanChorus());
    expect(sweepTallies([{ worldKey: 'walks', songs: [twice] }]).roles.find((t) => t.type === 'chorus')!.picks).toBe(4);
    expect(tallies.roles.map((t) => t.type)).toEqual(['verse', 'verseOutro', 'chorus']);
  });

  it('counts the fallbacks and the unended outros, a section once a song', () => {
    const song = songB();
    song.sections = [...song.sections.slice(0, 2), cleanChorus(undefined, { fallback: true }), cleanChorus(undefined, { fallback: true })];
    song.sections.push(walkSection('outro', 'C', ['IV', 'V'], { unended: true }));
    const tallies = sweepTallies([{ worldKey: 'walks', songs: [song] }]);
    expect(tallies.fallbacks).toBe(1);
    expect(tallies.unended).toBe(1);
  });

  it("gives each shape's songs in bars at the sweep's tempo, chords by passes by the hold", () => {
    // Song A: 4 × 2 + 2 + 4 × 2 = 18 chords; song B the same.
    const worlds = [{ worldKey: 'walks', songs: [songA(), songB(), { ...songB(), songIndex: 3, sections: songB().sections.slice(0, 1) }] }];
    expect(SWEEP_BPM).toBe(100);
    expect(sweepTallies(worlds).bpm).toBe(SWEEP_BPM);
    expect(sweepTallies(worlds).lengths).toEqual([
      { shapeId: 'two-verses', songs: 1, bars: { least: 36, median: 36, most: 36 } },
      { shapeId: 'bridge', songs: 2, bars: { least: 16, median: 16, most: 36 } },
    ]);
    expect(holdFor(200)).toBe(4);
    expect(sweepTallies(worlds, 200).lengths[0].bars).toEqual({ least: 72, median: 72, most: 72 });
  });

  it('prints the connectors, the key changes, the fallbacks, the roles against 40 % and the lengths', () => {
    const text = formatSweep([{ worldKey: 'walks', songs: [songA(), songB()] }]);
    const lines = text.split('\n').slice(text.split('\n').indexOf('## Tallies'));
    expect(lines).toContain('Connectors: 2, 1.00 a song: needed 1, breath 1, lifted 0, borrowed 0, pinned 0.');
    expect(lines).toContain('Key changes: 1, 0.50 a song; worlds with no key change: 0 of 1.');
    expect(lines).toContain('Fallbacks: 0; unended outros: 0.');
    expect(lines).toContain('| Type | Picks | Roles, most picked first | Most picked | Its share | Over 40 % |');
    expect(lines).toContain('| chorus | 8 | I 25.0 %, IV 25.0 %, V 25.0 %, Isus 12.5 %, vi7 12.5 % | I | 25.0 % | no |');
    expect(lines).toContain(`| Shape | Songs | Bars at ${SWEEP_BPM} BPM (least, median, most) |`);
    expect(lines).toContain('| two-verses | 1 | 36, 36, 36 |');
  });
});
