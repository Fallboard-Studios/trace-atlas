// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2, 19, 28)
// ========================================
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SWEEP_BPM,
  formatSweep,
  slotReasons,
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
import { THEME_IDS } from '../data/bands/themes';
import { resolveBands, songBandsOf } from '../data/bands/resolveBands';
import { fifthsBetween, labelOf, sharesChord } from '../engine/chordWalk';
import { chordScale, chordTones, pitchClass, voiceChord } from '../engine/harmonySystem';
import { holdFor, setlistSize, songOf } from '../engine/songForm';
import { KEYS, ROLES, roleOf, type DialBand, type KeyName, type Quality } from '../data/chordRoles';
import { KEY_STEPS_BY_BAND } from '../constants';
import { worldKeyOf } from '../utils/worldKey';

/** Every check at 0. */
const NO_FAULTS = {
  total: 0,
  eight: 0,
  spelling: 0,
  distinct: 0,
  scale: 0,
  tone: 0,
  name: 0,
  move: 0,
  cycle: 0,
  join: 0,
  key: 0,
  repeat: 0,
  distance: 0,
  colours: 0,
  bridge: 0,
  ladder: 0,
  back: 0,
  passing: 0,
};

/** Kryndara, one of the three preset worlds. */
const KRYNDARA = '12:68';

/** Each slot's reason as the recipe builds a chord at two colours (§1.15, Task 28), by quality: the bass, the
 *  skeleton's fifth and third (or fourth), the two colours, then the two colours and a passing tone (Task 38b), the
 *  back slots of a chord with no chord before and no draws (Task 38a; kept and picked: reasonsAt). Written out, not
 *  read from the module. */
const AT_TWO: Record<Quality, SlotReason[]> = {
  major: ['bass', 'fifth', 'third', 'ninth', 'sixth', 'ninth', 'sixth', 'passing tone'],
  major7: ['bass', 'fifth', 'third', 'seventh', 'ninth', 'seventh', 'ninth', 'passing tone'],
  minor7: ['bass', 'fifth', 'third', 'seventh', 'eleventh', 'seventh', 'eleventh', 'passing tone'],
  dominant7: ['bass', 'fifth', 'third', 'seventh', 'ninth', 'seventh', 'ninth', 'passing tone'],
  dominant7b9: ['bass', 'fifth', 'third', 'seventh', 'flat ninth', 'seventh', 'flat ninth', 'passing tone'],
  sus: ['bass', 'fifth', 'fourth', 'ninth', 'sixth', 'ninth', 'sixth', 'passing tone'],
};
/** At one colour: slot 4 repeats the third (or fourth); the back slots are the one colour, the first passing tone,
 *  then a second where it rubs on nothing (major7's sixth, Task 38b; V's, the key's seventh, Task 38c), else the root. */
const AT_ONE: Record<Quality, SlotReason[]> = Object.fromEntries(
  Object.entries(AT_TWO).map(([quality, reasons]) => [
    quality,
    reasons.map((reason, slot): SlotReason => {
      if (slot === 4) return quality === 'sus' ? 'fourth again' : 'third again';
      if (slot === 6) return 'passing tone';
      if (slot === 7) return quality === 'major7' ? 'passing tone' : 'root';
      return reason;
    }),
  ])
) as Record<Quality, SlotReason[]>;

/** A back slot's reason where its note's front slot says it another way: the root where it is the bass, the third
 *  (or fourth) where it is slot 4's again. */
const BACK_REASON: Partial<Record<SlotReason, SlotReason>> = { bass: 'root', 'third again': 'third', 'fourth again': 'fourth' };

/** Each slot's reason on a chord of `quality` at `colours` playing `notes` laid in `order` (Tasks 34 and 36a): the front
 *  slots by the tables in that order, the bass only the root in slot 0 and the third (or fourth) again only in slot 4
 *  under the same tone in slot 2; each back slot, kept or picked (Task 38a), the recipe tone it plays, read off the
 *  first front slot that holds its note, or a passing tone where no front slot holds it (Task 38b). */
function reasonsAt(quality: Quality, colours: 1 | 2, notes: readonly string[], order: readonly number[] = [0, 1, 2, 3, 4]): SlotReason[] {
  const tones = (colours === 1 ? AT_ONE : AT_TWO)[quality].slice(0, 5).map((reason) => BACK_REASON[reason] ?? reason);
  const front = order.map((slot, i): SlotReason => (i === 0 && tones[slot] === 'root' ? 'bass' : tones[slot]));
  if (colours === 1 && front[4] === front[2]) front[4] = quality === 'sus' ? 'fourth again' : 'third again';
  const back = notes.slice(5).map((note): SlotReason => {
    const at = notes.slice(0, 5).indexOf(note);
    if (at < 0) return 'passing tone';
    return BACK_REASON[front[at]] ?? front[at];
  });
  return [...front, ...back];
}

/** Role `role` of `key` as the recipe voices it at two colours (Task 26), a first pick: a chord the checks pass. */
const voiced = (role: string, key: KeyName) => ({ ...voiceChord(role, key, 2), from: 'first pick' });
/** Role `role` in C, voiced. */
const built = (role: string) => voiced(role, 'C');
/** Its eight notes, a copy. */
const notesOf = (role: string) => [...built(role).notes];

/** Role `role` of `key` as the sweep reads a chord at `place`: the recipe's chord at two colours, with its reasons. */
const chordAt = (role: string, key: KeyName, place: number): SweepChord => {
  const chord = voiced(role, key);
  return {
    place,
    role,
    name: chord.name,
    notes: [...chord.notes],
    tones: [...chord.tones],
    order: [...chord.order],
    reasons: [...AT_TWO[roleOf(role)!.quality]],
    from: chord.from,
  };
};

describe('sweepSong (Task 1)', () => {
  it('gives the opener of Kryndara as its eight sections, the joins included, each labelled by its written progression and its chords as built', () => {
    const song = songOf(KRYNDARA, 0);
    const swept = sweepSong(KRYNDARA, 0);
    expect(swept.worldKey).toBe(KRYNDARA);
    expect(swept.songIndex).toBe(0);
    expect(swept.shapeId).toBe('opener');
    expect(swept.ending).toBe(song.ending);
    // The opener's five, and the connectors its joins lay (CHORD_GRAMMAR §1.7): since the bands (Task 33) its verse
    // walks in mid, breathed into from the chorus and joined to the chorus after it by a needed one.
    expect(swept.sections.map((s) => s.type)).toEqual([
      'intro',
      'chorusIntro',
      'chorus',
      'chorusOutro',
      'verse',
      'verseOutro',
      'chorus',
      'outro',
    ]);
    expect(swept.sections.map((s) => s.label)).toEqual(song.sections.map((s) => labelOf(s.type, s.written)));
    expect(swept.sections[0].label).toMatch(/^intro in [A-G]b? · /);
    expect(swept.sections.map((s) => s.passes)).toEqual(song.sections.map((s) => s.passes));
    swept.sections.forEach((section, i) => {
      const chords = song.sections[i].chords;
      expect(section.chords.map((c) => c.name)).toEqual(chords.map((c) => c.name));
      section.chords.forEach((chord, place) => {
        expect(chord.place).toBe(place);
        expect(chord.notes).toEqual(chords[place].notes);
        expect(chord.tones).toEqual(chords[place].tones);
        // The front by the recipe in the chord's order (Task 36a); the back slots name the tones they are led to.
        const quality = roleOf(chord.role)!.quality;
        expect(chord.reasons).toEqual(reasonsAt(quality, song.sections[i].colours!, chord.notes, chords[place].order));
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
    first.sections[0].chords[0].reasons[0] = 'root';
    first.sections[0].chords[0].tones[0] = false;
    const again = sweepSong(KRYNDARA, 0);
    expect(again.sections[0].chords[0].notes[0]).toBe(songOf(KRYNDARA, 0).sections[0].chords[0].notes[0]);
    expect(again.sections[0].chords[0].reasons[0]).toBe('bass');
    expect(again.sections[0].chords[0].tones[0]).toBe(true);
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

/** C major's pitch classes: the key a diatonic chord of the fixture passes on (Task 38c). */
const C_MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** The marks the engine gives `notes` played as `role` in C (Task 38b): false on a passing tone in a back slot (5 to
 *  7), a note of its scale that is none of its recipe's tones and not the major third a sus chord takes out; true on
 *  every other, the front's slots all. A diatonic chord's scale is C major, any other's its own (Task 38c). The test's
 *  own rule, read off the spec, so a row written here is marked as voiceChord would mark it. */
function marksOf(role: string, notes: readonly string[]): boolean[] {
  const { quality, degree } = roleOf(role)!;
  const recipe = chordTones(quality, degree).map((tone) => tone.pc);
  const scale = recipe.every((pc) => C_MAJOR.includes(pc)) ? C_MAJOR : chordScale(quality, degree);
  const passing = scale.filter((pc) => !recipe.includes(pc) && !(quality === 'sus' && pc === (degree + 4) % 12));
  return notes.map((note, slot) => slot < 5 || !passing.includes(pitchClass(note)));
}

/** A song of an intro and a chorus of four chords in C, for a check of the notes to be broken on: its walks are
 *  moves of the table and its join direct, so only the notes given can fail. `roles`, the chorus's (I IV V vi7 by
 *  default), must walk a cycle from I; each row is marked by marksOf unless `marks` gives its marks. */
function fixture(rows: string[][], { roles = ['I', 'IV', 'V', 'vi7'], marks = [] }: { roles?: string[]; marks?: (boolean[] | undefined)[] } = {}): SweepSong {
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
        chords: rows.map((notes, place) => ({ ...chordAt(roles[place], 'C', place), notes, tones: marks[place] ?? marksOf(roles[place], notes) })),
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

  // CHORD_GRAMMAR Task 33: the bands walk the songs, so each theme's song bands lay songs of their own.
  it.each(THEME_IDS.filter((theme) => theme !== 'classic'))('lists nothing on the grid in the %s theme s song bands', (theme) => {
    const bands = songBandsOf(resolveBands(theme, {}));
    const keys = SIM_SEED_COORDS.map(worldKeyOf);
    const faults = keys.flatMap((key) => sweepWorld(key, bands).songs.flatMap((song) => sweepChecks(song)));
    expect(faults).toEqual([]);
    // Not vacuous: the theme's songs are not Classic's.
    const differs = keys.some((key) => JSON.stringify(sweepWorld(key, bands)) !== JSON.stringify(sweepWorld(key)));
    expect(differs).toBe(true);
  });

  it('lists nothing on a song of chords as the recipe voices them', () => {
    expect(sweepChecks(fixture([notesOf('I'), notesOf('IV'), notesOf('V'), notesOf('vi7')]))).toEqual([]);
  });

  it('lists a chord of seven notes, a name with sharps and flats both, and a chord of three distinct notes, each by its section and chord', () => {
    const seven = notesOf('IV').slice(0, 7);
    const mixed = notesOf('V');
    mixed[3] = 'G#b';
    // Since Task 28 each row is one its role's chord tones fill, so only the check under test fails: vi7's three, its
    // back slots held over from V's A E C (so none picked over a passing tone, Task 38b).
    const three = ['A', 'E', 'C', 'A', 'E', 'A', 'E', 'C'];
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
    // Four names, three pitch classes, on vi7 (no note twice in its back slots, Task 38a; each held over from V's A E C,
    // so none picked over a passing tone, Task 38b).
    const faults = sweepChecks(
      fixture([notesOf('I'), notesOf('IV'), notesOf('V'), ['A', 'E', 'C', 'B#', 'A', 'A', 'E', 'B#']])
    );
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[3, 'distinct']]);
  });

  it('allows four or five distinct notes (the recipe at one and two colours) and no fewer or more', () => {
    const four = [...voiceChord('I', 'C', 1).notes];
    const five = notesOf('IV');
    // V's five and F#, in G's scale but none of its chord tones, marked a chord tone (not a passing tone, Task 38b):
    // six, and a tone fault beside.
    const six = ['G', 'D', 'B', 'A', 'E', 'F#', 'A', 'E'];
    const faults = sweepChecks(fixture([four, five, six, notesOf('vi7')], { marks: [undefined, undefined, Array(8).fill(true)] }));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([
      [2, 'distinct'],
      [2, 'tone'],
    ]);
  });

  it('reads a name as a letter A to G with only sharps or only flats after it', () => {
    // I with its sixth as Bbb: a double flat, and flats only, passes. Each row's slot 7 its passing tone (Task 38b).
    const doubled = ['C', 'G', 'E', 'D', 'Bbb', 'D', 'Bbb', 'F'];
    // IV with H in its fifth's slot, which pitchClass reads as C.
    const notALetter = ['F', 'H', 'A', 'G', 'D', 'G', 'D', 'B'];
    const lower = ['g', 'D', 'B', 'A', 'E', 'A', 'E', 'C'];
    const trailing = ['A', 'E', 'C', 'G', 'D5', 'G', 'D', 'B'];
    const faults = sweepChecks(fixture([doubled, notALetter, lower, trailing]));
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

/** A section of `label` with one chord a role of `roles`, in C, each with its reasons. */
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
    expect(sweepWorlds(keys)).toEqual(keys.map((key) => sweepWorld(key)));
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
    // A chord's line (Task 19): its place, its role, its name, its notes, the reasons, and the move it came from.
    expect(chordLines(verse, 2).map((l) => l.trim().split(/\s{2,}/))).toEqual([
      ['0', 'I', built('I').name, notesOf('I').join(' '), AT_TWO.major.join(' · '), built('I').from],
      ['1', 'iii7', built('iii7').name, notesOf('iii7').join(' '), AT_TWO.minor7.join(' · '), built('iii7').from],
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
      'root',
      'off the chord',
      'third again',
      'bridge tone',
      'eleventh',
      'bass',
      'fourth again',
      'seventh',
    ];
    const line = formatSweep([world])
      .split('\n')
      .find((l) => l.trim().startsWith('0  I '))!;
    expect(line.trim().split(/\s{2,}/)[4]).toBe(
      'root · off the chord · third again · bridge tone · eleventh · bass · fourth again · seventh'
    );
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
    // The chorus's V, three of its tones: slots 5 and 6 held over from IV, slot 7 its passing tone (Task 38b).
    broken.songs[0].sections[1].chords[1].notes = ['G', 'B', 'D', 'G', 'B', 'G', 'D', 'C'];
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
    // The chorus's V, three of its tones (slots 5 and 6 held over from IV, slot 7 its passing tone); the outro's vi7,
    // seven of its notes; its IV, a name of both accidentals (slot 7 its passing tone, Task 38b).
    broken.songs[0].sections[1].chords[1].notes = ['G', 'B', 'D', 'G', 'B', 'G', 'D', 'C'];
    broken.songs[0].sections[2].chords[0].notes = ['A', 'E', 'C', 'G', 'D', 'A', 'C'];
    broken.songs[0].sections[2].chords[1].notes = ['F', 'C', 'A', 'G#b', 'D', 'G', 'D', 'B'];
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
      bands: { low: 0, mid: 0, high: 0 },
      leaving: { chords: 0, rows: 0, moves: [] },
      orders: { recipe: 0, swapped: 0, reordered: 0, both: 0 },
      backs: { slots: 0, could: 0, held: 0 },
      passing: { chords: 0, withPassing: 0, tones: 0, byQuality: {} },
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
    // A section with no band (a fixture's) reads the high band, the widest.
    const max = KEY_STEPS_BY_BAND.high;
    expect(fifthsBetween('Gb', 'C')).toBeGreaterThan(max);
    const faults = sweepChecks(walkSong(1, 'two-verses', [cleanChorus(undefined, { keyFrom: 'Gb' })]));
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['key', 1, 0]]);
    expect(faults[0].detail).toContain('Gb→C');
    // Within the band and sharing a chord: no fault.
    expect(sharesChord('F', 'C')).toBe(true);
    expect(faultsOf(walkSong(1, 'two-verses', [cleanChorus(undefined, { keyFrom: 'F' })]))).toEqual([]);
  });

  it('reads a key move by its type s band, the lowest of its own sections, the ending chorus aside (CHORD_GRAMMAR Task 33)', () => {
    // F→C is one step round the circle of fifths: inside mid and high, over low's none.
    expect(fifthsBetween('F', 'C')).toBe(1);
    expect([KEY_STEPS_BY_BAND.low, KEY_STEPS_BY_BAND.mid]).toEqual([0, 1]);
    const chorus = (band: 'low' | 'mid' | 'high', more: Partial<SweepSection> = {}) =>
      cleanChorus(undefined, { keyFrom: 'F', band, ...more });
    expect(faultsOf(walkSong(1, 'two-verses', [chorus('mid')]))).toEqual([]);
    expect(faultsOf(walkSong(1, 'two-verses', [chorus('low')]))).toEqual([{ check: 'key', section: 1, chord: 0 }]);
    // A high chorus and a low one share one walk and one key: the low one rules, so both fail.
    const mixed = sweepChecks(walkSong(1, 'two-verses', [chorus('high'), chorus('low')]));
    expect(mixed.map((f) => [f.check, f.section])).toEqual([['key', 1], ['key', 2]]);
    expect(mixed[0].detail).toContain('in the low band');
    // The ending chorus copies the chorus at the outro's place: its low band reads nothing of the key move.
    expect(faultsOf(walkSong(1, 'two-verses', [chorus('mid'), chorus('low', { ending: 'thin', passes: 1 })]))).toEqual([]);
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

// ========================================
// THE RECIPE SLICE'S REASONS AND CHECKS (Task 28)
// ========================================

/** `role` of `key` voiced at `colours`, with its notes and chord-tone marks as the sweep copies them. */
const slotsOf = (role: string, key: KeyName, colours: 1 | 2) => {
  const chord = voiceChord(role, key, colours);
  return { role, notes: [...chord.notes], tones: [...chord.tones] };
};

describe('slotReasons (Task 28)', () => {
  it('names each slot by the recipe at two colours: I in C is bass · fifth · third · ninth · sixth · ninth · sixth · passing tone', () => {
    expect(slotReasons(slotsOf('I', 'C', 2), 'C')).toEqual(['bass', 'fifth', 'third', 'ninth', 'sixth', 'ninth', 'sixth', 'passing tone']);
  });

  it('names slot 4 the third again at one colour, and the fourth again on a sus chord', () => {
    expect(slotReasons(slotsOf('I', 'C', 1), 'C')).toEqual(AT_ONE.major);
    expect(slotReasons(slotsOf('Isus', 'C', 1), 'C')).toEqual(['bass', 'fifth', 'fourth', 'ninth', 'fourth again', 'ninth', 'passing tone', 'root']);
  });

  it("names each quality's colours: the seventh and the eleventh, the major seventh and the ninth, the seventh and the ninth", () => {
    expect(slotReasons(slotsOf('vi7', 'C', 2), 'C')).toEqual(AT_TWO.minor7);
    expect(slotReasons(slotsOf('bVI', 'C', 2), 'C')).toEqual(AT_TWO.major7);
    expect(slotReasons(slotsOf('V7', 'C', 2), 'C')).toEqual(AT_TWO.dominant7);
    expect(slotReasons(slotsOf('Isus', 'C', 2), 'C')).toEqual(AT_TWO.sus);
  });

  it('names III7 second colour the flat ninth (Gate R3, Task 31): F in E7b9', () => {
    expect(slotReasons(slotsOf('III7', 'C', 2), 'C')).toEqual(['bass', 'fifth', 'third', 'seventh', 'flat ninth', 'seventh', 'flat ninth', 'passing tone']);
  });

  it('reads every role in every key at either number of colours by its own recipe', () => {
    // V at one colour passes on the key's fourth and seventh: the seventh rubs on nothing, so slot 7 plays it (Task 38c).
    const atOne = (role: string, quality: Quality) => (role === 'V' ? [...AT_ONE.major.slice(0, 7), 'passing tone'] : AT_ONE[quality]);
    for (const key of KEYS) {
      for (const { name: role, quality } of ROLES) {
        expect(slotReasons(slotsOf(role, key, 1), key), `${role} in ${key}`).toEqual(atOne(role, quality));
        expect(slotReasons(slotsOf(role, key, 2), key), `${role} in ${key}`).toEqual(AT_TWO[quality]);
      }
    }
  });

  it('reads the chord in the key given: IV of C read in G is C major, where F is off the chord', () => {
    const iv = slotsOf('IV', 'C', 2);
    expect(slotReasons(iv, 'C')).toEqual(AT_TWO.major);
    expect(slotReasons(iv, 'G')[0]).toBe('off the chord');
  });

  it('names a slot that holds none of the chord tones off the chord, and a slot marked a bridge tone so', () => {
    const chord = slotsOf('I', 'C', 2);
    chord.notes[3] = 'B';
    chord.notes[7] = 'F#';
    chord.tones[7] = false;
    expect(slotReasons(chord, 'C')).toEqual(['bass', 'fifth', 'third', 'off the chord', 'sixth', 'ninth', 'sixth', 'bridge tone']);
  });

  it('names a root out of slot 0 the root, and the bass only in slot 0', () => {
    const chord = slotsOf('I', 'C', 2);
    chord.notes[0] = 'E';
    chord.notes[2] = 'C';
    expect(slotReasons(chord, 'C').slice(0, 3)).toEqual(['third', 'fifth', 'root']);
  });

  it('names slot 4 again only when it holds slot 2 tone: a fifth in slot 4 is the fifth', () => {
    const chord = slotsOf('I', 'C', 1);
    chord.notes[4] = 'G';
    expect(slotReasons(chord, 'C')[4]).toBe('fifth');
    // The third in slot 4 under a fifth in slot 2 is the third, not the third again.
    const under = slotsOf('I', 'C', 1);
    under.notes[2] = 'G';
    expect(slotReasons(under, 'C').slice(2, 5)).toEqual(['fifth', 'ninth', 'third']);
  });

  it('reads a role the table lacks as every slot off the chord, a slot marked false a bridge tone', () => {
    // With no scale to read, the passing tone in slot 7 is read as its mark alone says.
    expect(slotReasons({ ...slotsOf('I', 'C', 2), role: 'vii' }, 'C')).toEqual([...Array(7).fill('off the chord'), 'bridge tone']);
  });
});

describe('sweepSong gives each chord its reasons (Task 28)', () => {
  it('names every slot of every chord of the grid worlds by its recipe, at its section s colours (Task 33), each back slot by the tone it is led to (Task 34)', () => {
    const keys = SIM_SEED_COORDS.map(worldKeyOf).slice(0, 30);
    const seen = { 1: 0, 2: 0, plainer: 0, led: 0, reordered: 0 };
    for (const key of keys) {
      for (const song of sweepWorld(key).songs) {
        const built = songOf(key, song.songIndex).sections;
        const colours = built.map((s) => s.colours!);
        song.sections.forEach((section, i) => {
          section.chords.forEach((chord, c) => {
            const quality = roleOf(chord.role)!.quality;
            const label = `${key} song ${song.songIndex} ${section.label} ${chord.role} on ${built[i].chords[c].order}`;
            expect(chord.reasons, label).toEqual(reasonsAt(quality, colours[i], chord.notes, built[i].chords[c].order));
            if (built[i].chords[c].order.join() !== '0,1,2,3,4') seen.reordered += 1;
            if (chord.reasons.slice(5).join() !== AT_TWO[quality].slice(5).join()) seen.led += 1;
          });
          seen[colours[i]] += 1;
          if (section.variant === 'chorus') seen.plainer += 1;
        });
      }
    }
    // Every case met: one colour, two, an intro that plays the chorus's, back slots led off root, third, fifth, and
    // fronts laid in another order than the recipe's (Task 36a).
    expect(Math.min(seen[1], seen[2], seen.plainer, seen.led, seen.reordered)).toBeGreaterThan(0);
  });
});

describe('sweepChecks: the recipe slice checks (Task 28)', () => {
  /** The faults of fixture `rows` (roles I, IV, V, vi7 in C) as chord and check. */
  const checksOf = (rows: string[][]) => sweepChecks(fixture(rows)).map((f) => [f.chord, f.check]);
  const clean = () => [notesOf('I'), notesOf('IV'), notesOf('V'), notesOf('vi7')];

  // Each note broken here is one its row holds once (the third, played in no back slot with no draws: Task 38a), so the
  // count of distinct notes holds.
  it('fails scale on a chord with a note off its scale, and names the note', () => {
    const rows = clean();
    // F# is off C's major scale.
    rows[0][2] = 'F#';
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'scale']]);
    expect(faults[0].detail).toContain('F#');
  });

  it("reads the scale by the chord's quality: F on vi7 is off A dorian, F# on it is on it but no chord tone", () => {
    const off = clean();
    off[3][2] = 'F';
    expect(checksOf(off)).toEqual([[3, 'scale']]);
    const dorian = clean();
    dorian[3][2] = 'F#';
    expect(checksOf(dorian)).toEqual([[3, 'tone']]);
  });

  it('fails tone on a note of the scale that is none of the chord tones, and names it', () => {
    const rows = clean();
    // B is in C's major scale, but I's recipe holds C G E D A.
    rows[0][2] = 'B';
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'tone']]);
    expect(faults[0].detail).toContain('B');
  });

  it('leaves a slot marked a bridge tone out of the scale, the tone and the distinct checks', () => {
    // I's five and F# in slot 7: six classes, five of them chord tones.
    const song = fixture(clean());
    const chord = song.sections[1].chords[0];
    chord.notes[7] = 'F#';
    chord.tones[7] = false;
    // Only the passing check reads it (Task 38b): in a chord's own row a slot marked false off its scale is no passing tone.
    expect(sweepChecks(song).map((f) => f.check)).toEqual(['passing']);
    chord.tones[7] = true;
    expect(sweepChecks(song).map((f) => f.check)).toEqual(['distinct', 'scale']);
  });

  it('reads a chord of a connector in the key its role is read in', () => {
    // Song A's connector plays IV of C, then V of G: each clean only in its own key.
    expect(faultsOf(songA())).toEqual([]);
    const song = songA();
    song.sections[1] = { ...song.sections[1], switched: { from: 'C', at: 0 } };
    expect(faultsOf(song).filter((f) => f.check === 'tone' || f.check === 'scale' || f.check === 'name')).not.toEqual([]);
  });

  it('fails spelling on a row of sharps and flats both, each name clean, and names them', () => {
    const rows = clean();
    // I in C with its root as B# and its third as Fb (slot 7 its passing tone, Task 38b).
    rows[0] = ['B#', 'G', 'Fb', 'D', 'A', 'D', 'A', 'F'];
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'spelling']]);
    expect(faults[0].detail).toContain('B#');
    expect(faults[0].detail).toContain('Fb');
    // Sharps alone pass, and flats alone.
    rows[0] = ['B#', 'G', 'E', 'D', 'A', 'D', 'A', 'F'];
    expect(checksOf(rows)).toEqual([]);
    rows[0] = ['C', 'G', 'Fb', 'D', 'A', 'D', 'A', 'F'];
    expect(checksOf(rows)).toEqual([]);
  });

  it("passes a flat ninth's flat beside sharps (A7b9 is A E C# G Bb; Task 31) and fails any other flat there", () => {
    // III7 in F and in Bb: A7b9 and D7b9, the flat ninth Bb and Eb over a sharp third.
    const song = walkSong(3, 'bridge', [walkSection('chorus', 'F', ['vi7', 'III7']), walkSection('bridge', 'Bb', ['vi7', 'III7'])]);
    expect(song.sections[1].chords[1].notes).toContain('Bb');
    expect(faultsOf(song).filter((f) => f.check === 'spelling')).toEqual([]);
    // D7b9's flat thirteenth, Bb, a passing tone in its back slots (Task 38b), is a flat beside sharps that passes too.
    const d7b9 = song.sections[2].chords[1];
    expect([d7b9.notes[2], d7b9.tones[7]], 'precondition: a sharp third, slot 7 a passing tone').toEqual(['F#', false]);
    d7b9.notes[7] = 'Bb';
    expect(faultsOf(song)).toEqual([]);
    // An Ab in the seventh's slot is a flat that is no flat ninth: the row of sharps and flats fails spelling.
    song.sections[1].chords[1].notes[3] = 'Ab';
    expect(faultsOf(song).filter((f) => f.check === 'spelling')).toEqual([{ check: 'spelling', section: 1, chord: 1 }]);
  });

  it("fails name where the chord's name disagrees with slot 0's class or with its role's quality", () => {
    const song = fixture(clean());
    const [i, iv, v, vi7] = song.sections[1].chords;
    i.name = 'Cmaj7';
    iv.name = 'G';
    v.name = 'Gm7';
    vi7.name = 'Am';
    const faults = sweepChecks(song);
    expect(faults.map((f) => [f.chord, f.check])).toEqual([
      [0, 'name'],
      [1, 'name'],
      [2, 'name'],
      [3, 'name'],
    ]);
    expect(faults[0].detail).toContain('Cmaj7');
  });

  // Task 36a: a chord's root and fifth may be swapped, so slot 0 is not always its root.
  it("reads the name's root off the role and its key, not slot 0: I in C with its root and fifth swapped is still C", () => {
    const rows = clean();
    rows[0] = ['G', 'C', 'E', 'D', 'A', 'D', 'A', 'F'];
    expect(checksOf(rows)).toEqual([]);
    // Named after slot 0's class, G, it fails: I in C is a chord on C.
    const song = fixture(rows);
    song.sections[1].chords[0].name = 'G';
    const faults = sweepChecks(song);
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'name']]);
    expect(faults[0].detail).toContain('on C');
  });

  it('reads the name by class, not by spelling: B# names a chord on C', () => {
    const song = fixture(clean());
    song.sections[1].chords[0].name = 'B#';
    song.sections[1].chords[3].name = 'Am7';
    expect(sweepChecks(song)).toEqual([]);
  });

  it('checks no scale, tone or name on a role the table lacks: the move check names it', () => {
    const song = fixture(clean());
    song.sections[1] = { ...song.sections[1], written: { key: 'C', roles: ['I', 'IV', 'V', 'vii'] } };
    expect(sweepChecks(song).map((f) => f.check)).toEqual(['move']);
  });

  it('counts the new checks in the tallies and prints them', () => {
    const broken = worldOf('-84:131', 'long-climb', 'lift');
    // The verse's I with F#, its iii7 with a name of another class, the chorus's IV with Bb (in F's scale, no tone),
    // each in place of its third, which no back slot plays (the fixture's chords have no draws: Task 38a).
    broken.songs[0].sections[0].chords[0].notes[2] = 'F#';
    broken.songs[0].sections[0].chords[1].name = 'Dm7';
    broken.songs[0].sections[1].chords[0].notes[2] = 'Bb';
    const tallies = sweepTallies([broken]);
    expect(tallies.faults).toEqual({ ...NO_FAULTS, total: 3, scale: 1, tone: 1, name: 1 });
    const text = formatSweep([broken]);
    expect(text).toContain('3 checks failed (0 eight, 0 spelling, 0 distinct, 1 scale, 1 tone, 1 name, 0 move,');
  });
});

// ========================================
// THE DIAL SLICE'S COLUMNS, CHECKS AND TALLIES (Task 37)
// ========================================

/** The key chord `place` of `section` is read in: a connector that switches reads its first `at` in the leaving key. */
function keyOfPlace(section: SweepSection, place: number): KeyName {
  return section.switched && place < section.switched.at ? section.switched.from : section.written.key;
}

/** `section` in `band` at `colours` (the low band's one, else two, unless given), its chords voiced at them by the
 *  recipe with no chord before, in the recipe's order. */
function banded(section: SweepSection, band: DialBand, colours: 1 | 2 = band === 'low' ? 1 : 2): SweepSection {
  return {
    ...section,
    band,
    colours,
    chords: section.chords.map((chord, place) => {
      const at = voiceChord(chord.role, keyOfPlace(section, place), colours);
      return { ...chord, name: at.name, notes: [...at.notes], tones: [...at.tones], order: [...at.order] };
    }),
  };
}

/** `chord`'s leaving row: its notes and marks with `notes` laid in its back slots from slot 5, each marked a bridge
 *  tone (spec §1.11; slot 5 first, Crawford 2026-12-09). */
function rowOf(chord: SweepChord, notes: string[]): { notes: string[]; tones: boolean[] } {
  const row = { notes: [...chord.notes], tones: [...chord.tones] };
  notes.forEach((note, i) => {
    row.notes[5 + i] = note;
    row.tones[5 + i] = false;
  });
  return row;
}

/** A song read at a hold of 2: a verse in C at mid (dial 50) ending on IV, its row out the move IV → V (#4, F#), into a
 *  chorus in G at high (dial 71) whose IV and V leave with rows (#4 C#, #5 D#), then an outro in G at low (dial 20).
 *  Every check passes. */
function dialWorld(): SweepWorld {
  const verse = { ...banded(walkSection('verse', 'C', ['I', 'ii7', 'V', 'IV'], { passes: 2 }), 'mid'), dial: 50 };
  verse.leavingOut = rowOf(verse.chords[3], ['F#']);
  const chorus = { ...banded(walkSection('chorus', 'G', ['I', 'IV', 'V', 'vi7'], { passes: 2, keyFrom: 'C' }), 'high'), dial: 71 };
  chorus.chords[1].leaving = rowOf(chorus.chords[1], ['C#']);
  chorus.chords[2].leaving = rowOf(chorus.chords[2], ['D#']);
  const outro = { ...banded(walkSection('outro', 'G', ['IV', 'I']), 'low'), dial: 20 };
  return {
    worldKey: 'dial',
    songs: [{ worldKey: 'dial', songIndex: 1, shapeId: 'two-verses', ending: 'outro', hold: 2, sections: [verse, chorus, outro] }],
  };
}

/** A song of one verse in C at mid, vi7 IV V twice round: IV leaves to V (#4, F#) and V round to vi7 (#5, G#), and
 *  on the last pass V leaves out to the chorus's vi7 (#5 again), so V has two rows. */
function cycleSong(): SweepSong {
  const verse = banded(walkSection('verse', 'C', ['vi7', 'IV', 'V'], { passes: 2 }), 'mid');
  verse.chords[1].leaving = rowOf(verse.chords[1], ['F#']);
  verse.chords[2].leaving = rowOf(verse.chords[2], ['G#']);
  verse.leavingOut = rowOf(verse.chords[2], ['G#']);
  const chorus = banded(walkSection('chorus', 'C', ['vi7', 'IV', 'I', 'V'], { passes: 2, keyFrom: 'C' }), 'mid');
  return { worldKey: 'walks', songIndex: 1, shapeId: 'two-verses', ending: 'outro', hold: 2, sections: [verse, chorus] };
}

describe('sweepSong reads the dial (Task 37)', () => {
  it('gives each section its dial, band and colours, each chord its slot order, and the song the hold it is read at', () => {
    expect(holdFor(SWEEP_BPM)).toBe(2);
    for (const index of [0, 1, 2]) {
      const song = songOf(KRYNDARA, index);
      const swept = sweepSong(KRYNDARA, index);
      expect(swept.hold).toBe(2);
      swept.sections.forEach((section, i) => {
        const drawn = song.sections[i];
        expect([section.dial, section.band, section.colours]).toEqual([drawn.dial, drawn.band, drawn.colours]);
        expect(section.chords.map((c) => c.order)).toEqual(drawn.chords.map((c) => [...c.order]));
      });
    }
  });

  it('gives each chord the row its last bar plays at the hold: round its section where a chord or a pass follows, and a last chord its row out on its last pass', () => {
    const seen = { round: 0, cycle: 0, out: 0 };
    for (const key of SIM_SEED_COORDS.map(worldKeyOf).slice(0, 40)) {
      for (let index = 0; index <= setlistSize(key); index++) {
        const song = songOf(key, index);
        sweepSong(key, index).sections.forEach((section, i) => {
          const drawn = song.sections[i];
          const last = drawn.chords.length - 1;
          section.chords.forEach((chord, c) => {
            const round = c < last || drawn.passes > 1 ? drawn.chords[c].leaving : undefined;
            expect(chord.leaving, `${key} song ${index} #${i} chord ${c}`).toEqual(round && { notes: [...round.notes], tones: [...round.tones] });
            if (round) seen[c < last ? 'round' : 'cycle'] += 1;
          });
          const out = drawn.leavingOut;
          expect(section.leavingOut, `${key} song ${index} #${i} out`).toEqual(out && { notes: [...out.notes], tones: [...out.tones] });
          if (out) seen.out += 1;
        });
      }
    }
    // Every kind met: a row to the next chord, a last chord round its cycle, a last chord out of its section.
    expect(Math.min(seen.round, seen.cycle, seen.out)).toBeGreaterThan(0);
  });

  it('reads no leaving row at a hold of 1 (60 BPM) and the same rows at a hold of 4 (200 BPM) as at 2', () => {
    let rows = 0;
    for (const key of SIM_SEED_COORDS.map(worldKeyOf).slice(0, 20)) {
      for (let index = 0; index <= setlistSize(key); index++) {
        const slow = sweepSong(key, index, undefined, 60);
        expect(slow.hold).toBe(1);
        for (const section of slow.sections) {
          expect(section.leavingOut).toBeUndefined();
          for (const chord of section.chords) expect(chord.leaving).toBeUndefined();
        }
        const fast = sweepSong(key, index, undefined, 200);
        expect(fast.hold).toBe(4);
        const atTwo = sweepSong(key, index);
        expect(fast.sections).toEqual(atTwo.sections);
        rows += atTwo.sections.filter((s) => s.leavingOut || s.chords.some((c) => c.leaving)).length;
      }
    }
    // Not vacuous: the hold of 2 has rows to lose.
    expect(rows).toBeGreaterThan(0);
  });

  it('sweeps a world and a list of worlds at the tempo given', () => {
    expect(sweepWorld(KRYNDARA, undefined, 60).songs.map((s) => s.hold)).toEqual(Array(1 + setlistSize(KRYNDARA)).fill(1));
    expect(sweepWorlds([KRYNDARA], undefined, 60)).toEqual([sweepWorld(KRYNDARA, undefined, 60)]);
    expect(sweepWorlds([KRYNDARA])).toEqual([sweepWorld(KRYNDARA, undefined, SWEEP_BPM)]);
  });
});

describe('sweepChecks: the dial slice checks (Task 37)', () => {
  /** The clean verse walking to iii7 (distance 2) in `band`, then the clean chorus. */
  const reaching = (band: DialBand) => {
    const song = walkSong(1, 'two-verses', [cleanChorus()], ['I', 'iii7', 'vi7', 'ii7']);
    song.sections[0] = banded(song.sections[0], band);
    return song;
  };

  it('fails distance on a role further from home than its band admits, on its chord, and passes it inside the band (the proof)', () => {
    expect(roleOf('iii7')!.distance).toBe(2);
    const faults = sweepChecks(reaching('low'));
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['distance', 0, 1]]);
    expect(faults[0].detail).toContain('iii7');
    expect(faultsOf(reaching('mid'))).toEqual([]);
    expect(faultsOf(reaching('high'))).toEqual([]);
  });

  it('reads a walk two sections share by the lower band: a high verse beside a low one fails as the low one does', () => {
    const verse = (band: DialBand) => banded(walkSection('verse', 'C', ['I', 'iii7', 'vi7', 'ii7'], { passes: 2 }), band);
    const song = walkSong(1, 'two-verses', [cleanChorus(), verse('low')]);
    song.sections[0] = verse('high');
    expect(faultsOf(song)).toEqual([
      { check: 'distance', section: 0, chord: 1 },
      { check: 'distance', section: 2, chord: 1 },
    ]);
    // Both high: neither fails.
    song.sections[2] = verse('high');
    expect(faultsOf(song)).toEqual([]);
  });

  it("reads a copy by its source's band: an intro playing the chorus's, the ending chorus and an outro playing the section before", () => {
    // The chorus walks to bVII, distance 2, inside its mid band; each copy sits in the low band.
    const roles = ['IV', 'bVII', 'I', 'Isus'];
    const chorus = banded(cleanChorus(roles), 'mid');
    const song = (intro: SweepSection, ...rest: SweepSection[]) => {
      const built = walkSong(1, 'two-verses', [chorus, ...rest]);
      built.sections.unshift(intro);
      return built;
    };
    const intro = (more: Partial<SweepSection>) => banded(walkSection('intro', 'C', roles, more), 'low');
    const ending = (more: Partial<SweepSection>) => ({ ...banded(cleanChorus(roles), 'low'), passes: 1, ...more });
    const outro = (more: Partial<SweepSection>) => banded(walkSection('outro', 'C', roles, more), 'low');
    expect(faultsOf(song(intro({ variant: 'chorus' }), ending({ ending: 'thin' })))).toEqual([]);
    expect(faultsOf(song(intro({ variant: 'chorus' }), outro({ variant: 'before' })))).toEqual([]);
    // Each, walked as its own: bVII is past the low band.
    expect(faultsOf(song(intro({}), outro({ variant: 'before' })))).toEqual([{ check: 'distance', section: 0, chord: 1 }]);
    expect(faultsOf(song(intro({ variant: 'chorus' }), outro({})))).toEqual([{ check: 'distance', section: 3, chord: 1 }]);
    // A low chorus that ends nothing is the chorus's own: the walk both share reads low, so both fail.
    expect(faultsOf(song(intro({ variant: 'chorus' }), ending({})))).toEqual([
      { check: 'distance', section: 0, chord: 1 },
      { check: 'distance', section: 2, chord: 1 },
      { check: 'distance', section: 3, chord: 1 },
    ]);
  });

  it('admits a lifted connector to the whole table, and a borrowed one as the section it leads into is admitted', () => {
    // vi7 → bVII → I → the chorus's IV, the connector and the chorus in the low band: bVII is past it.
    const connector = (why: 'needed' | 'lifted') => banded(walkSection('verseOutro', 'C', ['bVII', 'I'], { connector: why }), 'low');
    const lowChorus = banded(cleanChorus(), 'low');
    expect(faultsOf(walkSong(1, 'two-verses', [connector('lifted'), lowChorus]))).toEqual([]);
    expect(faultsOf(walkSong(1, 'two-verses', [connector('needed'), lowChorus]))).toEqual([{ check: 'distance', section: 1, chord: 0 }]);
    // A borrowed connector plays the tail of what it leads into: before the ending chorus, low, the chorus's own walk,
    // mid, which reaches bVII.
    const roles = ['IV', 'I', 'Isus', 'bVII'];
    const borrowed = banded(walkSection('verseOutro', 'C', ['Isus', 'bVII'], { connector: 'borrowed' }), 'low');
    const ending = { ...banded(cleanChorus(roles), 'low'), passes: 1, ending: 'thin' as const };
    const verse = walkSection('verse', 'C', ['I', 'ii7', 'V', 'vi7'], { passes: 2 });
    expect(faultsOf(walkSong(1, 'two-verses', [banded(cleanChorus(roles), 'mid'), verse, borrowed, ending]))).toEqual([]);
  });

  it("fails colours where a section's colours are not its band's, on its first chord", () => {
    const chorus = (band: DialBand, colours: 1 | 2) => walkSong(1, 'two-verses', [banded(cleanChorus(), band, colours)]);
    expect(faultsOf(chorus('low', 1))).toEqual([]);
    expect(faultsOf(chorus('mid', 1))).toEqual([]);
    expect(faultsOf(chorus('mid', 2))).toEqual([]);
    expect(faultsOf(chorus('high', 2))).toEqual([]);
    expect(faultsOf(chorus('low', 2))).toEqual([{ check: 'colours', section: 1, chord: 0 }]);
    const faults = sweepChecks(chorus('high', 1));
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['colours', 1, 0]]);
    expect(faults[0].detail).toContain('high');
  });

  it("admits an intro playing the chorus's one colour only, and a connector its arriving section's colours only", () => {
    const intro = (colours: 1 | 2) => {
      const song = walkSong(1, 'two-verses', [cleanChorus()]);
      song.sections.unshift(banded(walkSection('intro', 'C', ['IV', 'V', 'I', 'Isus'], { variant: 'chorus' }), 'high', colours));
      return song;
    };
    expect(faultsOf(intro(1))).toEqual([]);
    expect(faultsOf(intro(2))).toEqual([{ check: 'colours', section: 0, chord: 0 }]);
    const breath = (colours: 1 | 2) =>
      walkSong(1, 'two-verses', [banded(walkSection('verseOutro', 'C', ['ii7', 'V'], { connector: 'breath' }), 'mid', colours), banded(cleanChorus(), 'mid', 2)]);
    expect(faultsOf(breath(2))).toEqual([]);
    expect(faultsOf(breath(1))).toEqual([{ check: 'colours', section: 1, chord: 0 }]);
  });

  it("fails colours on a chord whose chord tones are not its section's colours (four at one, five at two), and leaves a count past four to five to distinct", () => {
    const song = walkSong(1, 'two-verses', [banded(cleanChorus(), 'mid', 2)]);
    const chord = song.sections[1].chords[1];
    const one = voiceChord('V', 'C', 1);
    chord.notes = [...one.notes];
    chord.tones = [...one.tones];
    expect(faultsOf(song)).toEqual([{ check: 'colours', section: 1, chord: 1 }]);
    // Three of its tones: slots 5 and 6 held over from IV's G D, slot 7 its passing tone (Task 38b).
    chord.notes = ['G', 'B', 'D', 'G', 'B', 'G', 'D', 'C'];
    chord.tones = [true, true, true, true, true, true, true, false];
    expect(faultsOf(song)).toEqual([{ check: 'distinct', section: 1, chord: 1 }]);
  });

  /** The clean song, its chorus at `band`, chord `at` (IV, moving to V, unless given) leaving with `notes` from slot 5. */
  const leavingSong = (band: DialBand, notes: string[], at = 0) => {
    const song = walkSong(1, 'two-verses', [banded(cleanChorus(), band)]);
    const chord = song.sections[1].chords[at];
    chord.leaving = rowOf(chord, notes);
    return song;
  };

  it("passes a leaving row whose bridge tones are its move's in the column, spelt in its key from slot 5", () => {
    expect(faultsOf(leavingSong('mid', ['F#']))).toEqual([]);
    expect(faultsOf(leavingSong('high', ['F#']))).toEqual([]);
    expect(faultsOf({ ...leavingSong('mid', ['F#']), hold: 2 })).toEqual([]);
    expect(faultsOf(cycleSong())).toEqual([]);
  });

  it('fails bridge on a bridge tone that is not its move s in the column, and names both (the proof)', () => {
    const faults = sweepChecks(leavingSong('mid', ['G#']));
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['bridge', 1, 0]]);
    expect(faults[0].detail).toContain('G#');
    expect(faults[0].detail).toContain('F#');
    // Two bridge tones where the column writes one.
    expect(faultsOf(leavingSong('mid', ['F#', 'G#']))).toEqual([{ check: 'bridge', section: 1, chord: 0 }]);
    // A row on a move the column does not hold: I → Isus.
    const off = sweepChecks(leavingSong('mid', ['C#'], 2));
    expect(off.map((f) => [f.check, f.section, f.chord])).toEqual([['bridge', 1, 2]]);
    expect(off[0].detail).toContain('I → Isus');
  });

  it('fails bridge on a leaving row in the low band, and on any at a hold of 1', () => {
    const low = sweepChecks(leavingSong('low', ['F#']));
    expect(low.map((f) => [f.check, f.section, f.chord])).toEqual([['bridge', 1, 0]]);
    expect(low[0].detail).toContain('low');
    const slow = sweepChecks({ ...leavingSong('mid', ['F#']), hold: 1 });
    expect(slow.map((f) => [f.check, f.section, f.chord])).toEqual([['bridge', 1, 0]]);
    expect(slow[0].detail).toContain('hold of 1');
  });

  it("reads a last chord's own row as its move round to its section's first chord", () => {
    const song = cycleSong();
    // V round to vi7 is #5, G#; F#, IV → V's, is not.
    song.sections[0].chords[2].leaving = rowOf(song.sections[0].chords[2], ['F#']);
    expect(faultsOf(song)).toEqual([{ check: 'bridge', section: 0, chord: 2 }]);
  });

  it("reads a last chord's row out as its move to the next section's first chord, named in the key it leaves", () => {
    // dialWorld's verse in C ends on IV into the chorus in G on I: G, V of C, so IV → V and its #4, F#. C# is #4 of
    // G, the move read in the chorus's key.
    const song = dialWorld().songs[0];
    expect(faultsOf(song)).toEqual([]);
    song.sections[0].leavingOut = rowOf(song.sections[0].chords[3], ['C#']);
    expect(faultsOf(song)).toEqual([{ check: 'bridge', section: 0, chord: 3 }]);
    // A row out of the song's last section has nowhere to go.
    song.sections[2].leavingOut = rowOf(song.sections[2].chords[1], ['C#']);
    expect(faultsOf(song).filter((f) => f.section === 2)).toEqual([{ check: 'bridge', section: 2, chord: 1 }]);
  });

  it("fails ladder where a leaving row's ladder through chordLadder is not its plain row's: a bridge note marked a chord tone, a chord tone marked a bridge tone", () => {
    const song = leavingSong('mid', ['F#']);
    const row = song.sections[1].chords[0].leaving!;
    row.tones[5] = true;
    const faults = sweepChecks(song);
    expect(faults.map((f) => [f.check, f.section, f.chord])).toEqual([['ladder', 1, 0]]);
    expect(faults[0].detail).toContain('F#');
    row.tones[5] = false;
    row.tones[2] = false;
    expect(faultsOf(song)).toEqual([{ check: 'ladder', section: 1, chord: 0 }]);
    // And a row out.
    const out = dialWorld().songs[0];
    out.sections[0].leavingOut!.tones[5] = true;
    expect(faultsOf(out)).toEqual([{ check: 'ladder', section: 0, chord: 3 }]);
  });

  it('meets every band, both colours and every move of the column on the grid at the sweep s tempo, and lists nothing at a hold of 1, where no row sounds', () => {
    const keys = SIM_SEED_COORDS.map(worldKeyOf);
    const worlds = sweepWorlds(keys);
    const tallies = sweepTallies(worlds);
    expect(tallies.faults.total).toBe(0);
    expect(Math.min(tallies.bands.low, tallies.bands.mid, tallies.bands.high)).toBeGreaterThan(0);
    expect(tallies.leaving.moves.map((m) => m.move).sort()).toEqual(['I>ii7', 'IV>V', 'V>vi7']);
    const colours = new Set(worlds.flatMap((w) => w.songs.flatMap((s) => s.sections.map((x) => x.colours))));
    expect([...colours].sort()).toEqual([1, 2]);
    const slow = sweepWorlds(keys, undefined, 60);
    expect(sweepTallies(slow).leaving).toEqual({ chords: 0, rows: 0, moves: [] });
    expect(slow.flatMap((w) => w.songs.flatMap(sweepChecks))).toEqual([]);
  });
});

describe('formatSweep: the dial slice lines (Task 37)', () => {
  const lines = () => formatSweep([dialWorld()]).split('\n');
  const VERSE = '  verse in C · I ii7 V IV · 2 passes · dial 50 mid';
  const CHORUS = '  chorus in G · I IV V vi7 · 2 passes · dial 71 high · key moved C→G (one step; shares C)';
  const OUTRO = '  outro in G · IV I · 1 pass · dial 20 low';
  /** A chord line's fields past its place, role, name, notes, reasons and move. */
  const tail = (line: string) => line.trim().split(/\s{2,}/).slice(6);

  it("prints a section's dial and band before its key move (spec §1.15)", () => {
    expect(lines()).toContain(VERSE);
    expect(lines()).toContain(CHORUS);
    expect(lines()).toContain(OUTRO);
  });

  it("ends each chord line with its section's colours and its role's distance, and what the band admits", () => {
    const printed = lines();
    const verse = printed.indexOf(VERSE);
    expect(tail(printed[verse + 1])).toEqual(['2 colours (admits 1 or 2) · distance 0 (admits up to 2)']);
    expect(tail(printed[verse + 2])).toEqual(['2 colours (admits 1 or 2) · distance 1 (admits up to 2)']);
    expect(tail(printed[printed.indexOf(CHORUS) + 1])).toEqual(['2 colours (admits 2) · distance 0 (admits up to 3)']);
    expect(tail(printed[printed.indexOf(OUTRO) + 1])).toEqual(['1 colour (admits 1) · distance 1 (admits up to 1)']);
    // A section with no band (a fixture's) prints none.
    const plain = formatSweep([worldOf('12:68', 'home-walk', 'lift')]).split('\n');
    expect(tail(plain[plain.indexOf('  home-walk · 1 pass') + 1])).toEqual([]);
  });

  it('prints a leaving row under its chord as spec §1.15 does, the bridge note in slot 5: round its section, then out of it', () => {
    const printed = lines();
    const chorus = printed.indexOf(CHORUS);
    // I, then IV and its row, V and its row, vi7.
    expect(printed[chorus + 2].trim().startsWith('1  IV')).toBe(true);
    expect(printed[chorus + 3]).toBe('      leaving: C G E D A C# A F# (bridge #4 from IV → V)');
    expect(printed[chorus + 4].trim().startsWith('2  V')).toBe(true);
    expect(printed[chorus + 5]).toBe('      leaving: D A F# E B D# B G (bridge #5 from V → vi7)');
    expect(printed[chorus + 6].trim().startsWith('3  vi7')).toBe(true);
    expect(printed[chorus + 7]).toBe(OUTRO);
    // The verse's last chord leaves out into the chorus's key.
    const verse = printed.indexOf(VERSE);
    expect(printed[verse + 4].trim().startsWith('3  IV')).toBe(true);
    expect(printed[verse + 5]).toBe('      leaving out: F C A G D F# D B (bridge #4 from IV → V)');
    expect(printed[verse + 6]).toBe(CHORUS);
  });

  it('prints a last chord with both rows round its cycle, then out', () => {
    const printed = formatSweep([{ worldKey: 'walks', songs: [cycleSong()] }]).split('\n');
    const at = printed.findIndex((l) => l.trim().startsWith('2  V'));
    expect(printed.slice(at + 1, at + 3)).toEqual([
      '      leaving: G D B A E G# E C (bridge #5 from V → vi7)',
      '      leaving out: G D B A E G# E C (bridge #5 from V → vi7)',
    ]);
  });

  it('prints a leaving line for every row of the real worlds, and no chord line among them', () => {
    const worlds = sweepWorlds(SIM_SEED_COORDS.map(worldKeyOf).slice(0, 6));
    const printed = formatSweep(worlds).split('\n');
    const rows = sweepTallies(worlds).leaving.rows;
    expect(rows).toBeGreaterThan(0);
    expect(printed.filter((l) => /^ {6}leaving( out)?: /.test(l))).toHaveLength(rows);
    const chords = worlds.flatMap((w) => w.songs.flatMap((s) => s.sections)).reduce((n, s) => n + s.chords.length, 0);
    expect(printed.filter((l) => /^ {4}\d+ {2}\S+ +[A-G]\S* {2}/.test(l))).toHaveLength(chords);
  });
});

describe('sweepTallies: the dial slice tallies (Task 37)', () => {
  it('counts the sections by band, a section with none (a fixture s) uncounted', () => {
    expect(sweepTallies([dialWorld()]).bands).toEqual({ low: 1, mid: 1, high: 1 });
    expect(sweepTallies([dialWorld(), dialWorld()]).bands).toEqual({ low: 2, mid: 2, high: 2 });
    expect(sweepTallies([worldOf('12:68', 'home-walk', 'lift')]).bands).toEqual({ low: 0, mid: 0, high: 0 });
  });

  it('counts the chords with a leaving row, the rows, and the rows by move, most first', () => {
    expect(sweepTallies([dialWorld()]).leaving).toEqual({
      chords: 3,
      rows: 3,
      moves: [
        { move: 'IV>V', rows: 2 },
        { move: 'V>vi7', rows: 1 },
      ],
    });
    // A last chord with both rows is one chord and two rows.
    expect(sweepTallies([{ worldKey: 'walks', songs: [cycleSong()] }]).leaving).toEqual({
      chords: 2,
      rows: 3,
      moves: [
        { move: 'V>vi7', rows: 2 },
        { move: 'IV>V', rows: 1 },
      ],
    });
  });

  it("counts the chords by slot order: the recipe's, root and fifth swapped, the upper slots reordered, both", () => {
    const world = worldOf('12:68', 'home-walk', 'lift');
    const chords = world.songs[0].sections.flatMap((s) => s.chords);
    expect(chords).toHaveLength(8);
    chords[0].order = [1, 0, 2, 3, 4];
    chords[1].order = [0, 1, 3, 2, 4];
    chords[2].order = [1, 0, 4, 3, 2];
    chords[3].order = [1, 0, 2, 3, 4];
    expect(sweepTallies([world]).orders).toEqual({ recipe: 4, swapped: 2, reordered: 1, both: 1 });
  });

  it('prints the bands, the leaving rows and the slot orders among the counts', () => {
    const printed = formatSweep([dialWorld()]).split('\n');
    const tallies = printed.slice(printed.indexOf('## Tallies'));
    expect(tallies).toContain('Sections by band: low 1, mid 1, high 1.');
    expect(tallies).toContain('Leaving rows: 3 on 3 chords; by move: IV → V 2, V → vi7 1.');
    expect(tallies).toContain("Chords by slot order: the recipe's 10, root and fifth swapped 0, the upper slots reordered 0, both 0.");
    const none = formatSweep([worldOf('12:68', 'home-walk', 'lift')]).split('\n');
    expect(none).toContain('Leaving rows: 0 on 0 chords.');
  });
});

// ========================================
// THE BACK SLOTS' CHECK AND TALLY (Task 38a)
// ========================================

// Slots 5 to 7 kept and picked (CHORD_GRAMMAR §1.9; Crawford 2026-12-09): no note twice in them, and a slot that does
// not play the note the chord before played there (so was picked, not kept) plays the root, fifth or third only where
// every colour of the chord is in the back slots. The chord before: the one before in the section, a drawn section's
// first from its own last (the cycle), a connector's first from the last of the section before.
describe('sweepChecks and sweepTallies: the back slots (Task 38a)', () => {
  const checksOf = (rows: string[][]) => sweepChecks(fixture(rows)).map((f) => [f.chord, f.check]);
  const clean = () => [notesOf('I'), notesOf('IV'), notesOf('V'), notesOf('vi7')];

  it('fails back on a chord with a note twice in its back slots, and names the slots', () => {
    const rows = clean();
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'D', 'A'];
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'back']]);
    expect(faults[0].detail).toContain('D D A');
  });

  it('fails back on a picked slot playing the root, fifth or third with a colour left out, and names it', () => {
    const rows = clean();
    // I in C after vi7's G D B: C and G picked, A left out.
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'C', 'G'];
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'back']]);
    expect(faults[0].detail).toContain('A');
  });

  it('passes a kept slot playing the third or fifth whatever the colours, and fails the same row where the slot was picked', () => {
    const rows = clean();
    // vi7 keeps V's A E and picks its seventh G; I keeps its E and G and picks D: A is left out, but no root, fifth or
    // third was picked.
    rows[3] = ['A', 'E', 'C', 'G', 'D', 'A', 'E', 'G'];
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'E', 'G'];
    expect(checksOf(rows)).toEqual([]);
    // C in slot 7, where vi7 played G, was picked over A.
    rows[0][7] = 'C';
    expect(checksOf(rows)).toEqual([[0, 'back']]);
  });

  it('checks a connector s chords as any other, its first after the last chord of the section before it', () => {
    // Song A's connector: IV of C, then V of G, after the verse's vi7 (G D B behind). Its IV with C picked over D.
    const song = songA();
    const iv = song.sections[1].chords[0];
    expect(iv.notes.slice(5)).toEqual(['G', 'D', 'B']);
    expect(faultsOf(song)).toEqual([]);
    iv.notes = [...iv.notes.slice(0, 5), 'G', 'C', 'B'];
    expect(faultsOf(song)).toEqual([{ check: 'back', section: 1, chord: 0 }]);
  });

  it('counts the back slots, those whose note before the chord has, and those that play it again', () => {
    // The intro's V, behind it itself: its A and E again (its passing tone C none of its own, Task 38b). Then I, IV, V
    // and vi7, each from the one before (I from vi7): 2, 3, 3 (IV's passing tone B, the key's, is V's third; Task 38c)
    // and 3 that could keep, none played again.
    expect(sweepTallies([{ worldKey: 'fixture', songs: [fixture(clean())] }]).backs).toEqual({ slots: 15, could: 13, held: 2 });
    const printed = formatSweep([{ worldKey: 'fixture', songs: [fixture(clean())] }]).split('\n');
    expect(printed).toContain('Back slots: 15; of the 13 whose note before the chord has, 2 play it again (15.4 %).');
  });
});

// ========================================
// PASSING TONES (Task 38b)
// ========================================

// Passing tones in the back slots (CHORD_GRAMMAR §1.9; Crawford 2026-12-09): scale notes off the chord, marked false.
// The reason `passing tone`; the check `passing`: every passing tone of its chord's scale, none of its recipe's tones nor
// the note its quality takes out (the sus chord's major third), at most one a half step from another note the chord
// plays, and, once every colour is in, a picked slot playing root, fifth or third only where no passing tone could have
// been picked. `back` reads a passing tone as it reads root, fifth and third: picked only with every colour in.
describe('slotReasons, sweepChecks and sweepTallies: passing tones (Task 38b)', () => {
  const T = true;
  const F = false;
  const checksOf = (rows: string[][], options?: Parameters<typeof fixture>[1]) => sweepChecks(fixture(rows, options)).map((f) => [f.chord, f.check]);
  const clean = () => [notesOf('I'), notesOf('IV'), notesOf('V'), notesOf('vi7')];

  it('names a passing tone by its reason, and a slot marked false off its chord s scale a bridge tone', () => {
    const I = voiceChord('I', 'C', 2);
    expect(slotReasons(I, 'C')).toEqual(['bass', 'fifth', 'third', 'ninth', 'sixth', 'ninth', 'sixth', 'passing tone']);
    // I's leaving row for ii7: C#, #1 in C, a bridge tone; F still a passing tone.
    const row = { role: 'I', notes: ['C', 'G', 'E', 'D', 'A', 'C#', 'A', 'F'], tones: [T, T, T, T, T, F, T, F] };
    expect(slotReasons(row, 'C').slice(5)).toEqual(['bridge tone', 'sixth', 'passing tone']);
  });

  it('lists nothing on chords as the recipe voices them, two passing tones in bVI at one colour among them', () => {
    expect(checksOf(clean())).toEqual([]);
    // Abmaj7 at one colour, Ab Eb C G C G Db F: Db rubs C, F rubs nothing.
    const roles = ['I', 'V', 'bVI', 'IV'];
    const rows = [notesOf('I'), notesOf('V'), [...voiceChord('bVI', 'C', 1).notes], notesOf('IV')];
    expect(rows[2].slice(5)).toEqual(['G', 'Db', 'F']);
    expect(checksOf(rows, { roles })).toEqual([]);
  });

  it('fails passing on E marked a passing tone in Csus s back: the third a sus chord takes out', () => {
    const roles = ['I', 'IV', 'Isus', 'V'];
    const rows = [notesOf('I'), notesOf('IV'), ['C', 'G', 'F', 'D', 'A', 'D', 'A', 'E'], notesOf('V')];
    const faults = sweepChecks(fixture(rows, { roles, marks: [undefined, undefined, [T, T, T, T, T, T, T, F]] }));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[2, 'passing']]);
    expect(faults[0].detail).toContain('E');
  });

  it('fails passing on two passing tones that rub: F on E and B on C in I in C at one colour', () => {
    const rows = clean();
    rows[0] = ['C', 'G', 'E', 'D', 'E', 'D', 'F', 'B'];
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'passing']]);
    expect(faults[0].detail).toContain('F B');
  });

  it('fails passing on a slot marked passing off its chord s scale, and on one of its chord tones marked passing', () => {
    const rows = clean();
    // Bb is off C major's scale.
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'A', 'Bb'];
    expect(checksOf(rows, { marks: [[T, T, T, T, T, T, T, F]] })).toEqual([[0, 'passing']]);
    // G is I's fifth.
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'A', 'G'];
    expect(checksOf(rows, { marks: [[T, T, T, T, T, T, T, F]] })).toEqual([[0, 'passing']]);
  });

  it('fails passing on a picked root, fifth or third once every colour is in, where a passing tone could have been picked', () => {
    const rows = clean();
    // I after vi7's G D B: C picked in slot 7, F and B left out.
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'A', 'C'];
    const faults = sweepChecks(fixture(rows));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[0, 'passing']]);
    expect(faults[0].detail).toContain('C');
    // At one colour, after D and F: B rubs too, so the root is the pick.
    rows[0] = ['C', 'G', 'E', 'D', 'E', 'D', 'F', 'C'];
    expect(checksOf(rows)).toEqual([]);
    // Held over from the chord before, the root passes: vi7 behind with C in slot 7.
    rows[3] = ['A', 'E', 'C', 'G', 'D', 'G', 'D', 'C'];
    rows[0] = ['C', 'G', 'E', 'D', 'A', 'D', 'A', 'C'];
    expect(checksOf(rows, { marks: [undefined, undefined, undefined, [T, T, T, T, T, T, T, T]] })).toEqual([]);
  });

  it('fails back on a passing tone picked with a colour left out', () => {
    const roles = ['I', 'V', 'bVI', 'IV'];
    // Abmaj7 at two colours with Db and F picked, Bb left out.
    const rows = [notesOf('I'), notesOf('V'), ['Ab', 'Eb', 'C', 'G', 'Bb', 'G', 'Db', 'F'], notesOf('IV')];
    const faults = sweepChecks(fixture(rows, { roles }));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[2, 'back']]);
    expect(faults[0].detail).toContain('Bb');
  });

  it('counts the chords with a passing tone and the passing tones by quality, and prints them', () => {
    // The intro's V, then I, IV, V and vi7 at two colours: one passing tone each.
    const worlds = [{ worldKey: 'fixture', songs: [fixture(clean())] }];
    expect(sweepTallies(worlds).passing).toEqual({ chords: 5, withPassing: 5, tones: 5, byQuality: { major: 4, minor7: 1 } });
    expect(formatSweep(worlds).split('\n')).toContain('Passing tones: 5 in 5 of 5 chords (100.0 %); by quality: major 4, minor7 1.');
    // bVI at one colour plays two.
    const roles = ['I', 'V', 'bVI', 'IV'];
    const two = [{ worldKey: 'fixture', songs: [fixture([notesOf('I'), notesOf('V'), [...voiceChord('bVI', 'C', 1).notes], notesOf('IV')], { roles })] }];
    expect(sweepTallies(two).passing).toEqual({ chords: 5, withPassing: 5, tones: 6, byQuality: { major: 4, major7: 2 } });
  });
});

// ========================================
// PASSING TONES IN THE KEY (Task 38c)
// ========================================

// A diatonic chord, every recipe tone in the key's major scale, passes on the key's notes (Crawford 2026-12-09, "keep
// passing tones in the key for diatonic chords"); a borrowed chord keeps its own scale. The reason and the check read
// the same scale the engine picks from.
describe('slotReasons and sweepChecks: a diatonic chord s passing tones in its key (Task 38c)', () => {
  const T = true;
  const F = false;
  const MARKED = [T, T, T, T, T, T, T, F];
  const checksOf = (rows: string[][], options?: Parameters<typeof fixture>[1]) => sweepChecks(fixture(rows, options)).map((f) => [f.chord, f.check]);
  const clean = () => [notesOf('I'), notesOf('IV'), notesOf('V'), notesOf('vi7')];

  it('names B a passing tone of IV in C, and Bb, off the key, a bridge tone', () => {
    expect(slotReasons({ role: 'IV', notes: ['F', 'C', 'A', 'G', 'D', 'G', 'D', 'B'], tones: MARKED }, 'C')).toEqual(AT_TWO.major);
    expect(slotReasons({ role: 'IV', notes: ['F', 'C', 'A', 'G', 'D', 'G', 'D', 'Bb'], tones: MARKED }, 'C')[7]).toBe('bridge tone');
    // bVII, borrowed, keeps Bb major's scale: Eb a passing tone, E a bridge tone.
    expect(slotReasons({ role: 'bVII', notes: ['Bb', 'F', 'D', 'C', 'G', 'C', 'G', 'Eb'], tones: MARKED }, 'C')[7]).toBe('passing tone');
    expect(slotReasons({ role: 'bVII', notes: ['Bb', 'F', 'D', 'C', 'G', 'C', 'G', 'E'], tones: MARKED }, 'C')[7]).toBe('bridge tone');
  });

  it('fails passing on Bb marked a passing tone in IV in C, and on E in bVII', () => {
    const rows = clean();
    rows[1] = ['F', 'C', 'A', 'G', 'D', 'G', 'D', 'Bb'];
    const faults = sweepChecks(fixture(rows, { marks: [undefined, MARKED] }));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[1, 'passing']]);
    expect(faults[0].detail).toContain('Bb');
    // B in its place passes.
    rows[1] = ['F', 'C', 'A', 'G', 'D', 'G', 'D', 'B'];
    expect(checksOf(rows, { marks: [undefined, MARKED] })).toEqual([]);
    // bVII in C: Eb of Bb major passes, E of C major fails.
    const roles = ['I', 'IV', 'bVII', 'V'];
    const borrowed = [notesOf('I'), notesOf('IV'), ['Bb', 'F', 'D', 'C', 'G', 'C', 'G', 'Eb'], notesOf('V')];
    expect(checksOf(borrowed, { roles, marks: [undefined, undefined, MARKED] })).toEqual([]);
    borrowed[2] = ['Bb', 'F', 'D', 'C', 'G', 'C', 'G', 'E'];
    expect(checksOf(borrowed, { roles, marks: [undefined, undefined, MARKED] })).toEqual([[2, 'passing']]);
  });

  it('fails passing on a root picked in V in C at one colour, where F, of the key, rubs on nothing', () => {
    // G D B A B: C rubs B, F rubs nothing, so slot 7 is F.
    const rows = clean();
    rows[2] = ['G', 'D', 'B', 'A', 'B', 'A', 'C', 'G'];
    expect(checksOf(rows)).toEqual([[2, 'passing']]);
    rows[2] = ['G', 'D', 'B', 'A', 'B', 'A', 'C', 'F'];
    expect(checksOf(rows)).toEqual([]);
  });
});
