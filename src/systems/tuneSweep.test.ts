import { describe, expect, it, vi } from 'vitest';

import {
  sectionRead,
  TUNE_CHECKS,
  tuneChecks,
  tuneRow,
  tuneSweepSong,
  tuneSweepWorld,
  tuneSweepWorlds,
} from './tuneSweep';
import type { TuneFault, TunePosition, TuneSweepIdea, TuneSweepSong } from './tuneSweep';
import type { TuneSweepSection, TuneSweepWorld } from './tuneSweep';
import { formatTuneSweep, tuneTallies } from './tuneSweepReport';
import { SIM_SEED_COORDS } from './lifecycleSim';
import { cellNotes } from '../data/tuneCells';
import { TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName } from '../data/tuneTables';
import type { KeyName } from '../data/chordRoles';
import { castingOf, sectionTune, songTunes, tuneBarOn } from '../engine/songSingers';
import { openSong, setlistSize, songOf, songPlace, stepSong } from '../engine/songForm';
import { ratingAt } from '../engine/songMap';
import { FULLER_FROM_RATING, TUNE_SLOTS_PER_CHORD } from '../constants';
import { SWEEP_BPM } from './chordSweep';
import type { CastRobot } from '../engine/songForm';
import { chordOf } from '../engine/songWalks';
import type { TuneSection } from '../engine/tuneBars';
import { frontPcs, plainName } from '../engine/harmonySystem';
import { writeTune } from '../engine/tuneMaker';
import type { Idea, IdeaCells, Tune, TuneKind, TuneNote } from '../engine/tuneMaker';
import type {
  BuiltChord,
  LaidSection,
  Song,
  SongCharacter,
  SongSection,
  Written,
} from '../types/song';
import { TUNE_STYLES } from '../data/tuneStyles';
import type { TuneStyle } from '../data/tuneStyles';

// Groundwork Task 9: a made-up style filed in the table beside Hymn, so a row of a tune written in it is checked and
// reported by the id it names. Its half close is 8 slots (Hymn's 4), its window 4 behind and 9 ahead (Hymn's 15) with a
// headroom of 3 (Hymn's 2), its shifts 5 or 6 steps (Hymn's 3 or 4), and every odds the report prints its own. The rest
// of the table is the real one.
vi.mock('../data/tuneStyles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/tuneStyles')>();
  const madeUp: TuneStyle = {
    ...actual.TUNE_STYLES.hymn,
    // SongCharacter has one member; the made-up id is cast to it (the groundwork plan's Task 8).
    id: 'made-up' as SongCharacter,
    halfCloseSlots: 8,
    window: { behind: 4, ahead: 9 },
    aHeadroom: 3,
    leapSteps: { fourth: 5, fifth: 6 },
    kindOdds: [0.1, 0.2, 0.3, 0.4],
    bSwapOdds: 0.7,
    leapOdds: { fourth: 0.6 },
    againSameOdds: 0.9,
    varyOdds: { last: 0.8 },
  };
  const table: Record<string, TuneStyle> = { ...actual.TUNE_STYLES, [madeUp.id]: madeUp };
  return { ...actual, TUNE_STYLES: table, styleOf: (character: string) => table[character] };
});

/** The made-up style's id (the mock above). */
const MADE_UP = 'made-up' as SongCharacter;

// The tune sweep (docs/specs/THE_SINGER.md §1.14; plan docs/tasks/THE_SINGER.md Tasks 14 to 17).

// ---- a fixture tune, written by hand ----

const written = (key: KeyName, roles: string): Written => ({ key, roles: roles.split(' ') });
const chordsFor = (w: Written, colours: 1 | 2): BuiltChord[] => {
  const chords: BuiltChord[] = [];
  w.roles.forEach((role, i) => chords.push(chordOf(role, w.key, colours, chords[i - 1])));
  return chords;
};
const FIXTURE_WRITTEN = written('C', 'I vi7 IV V');
const FIXTURE_SECTION: Pick<SongSection, 'written' | 'chords' | 'colours'> = {
  written: FIXTURE_WRITTEN,
  chords: chordsFor(FIXTURE_WRITTEN, 2),
  colours: 2,
};

/** A core note on paper: chord, slot, slots, its degree in the chord's step scale (on I in C: root 0, ninth 1, third 2,
 *  fifth 4; on vi7: root 0, third 2, fifth 4, seventh 6) and its octave, the note name's own (C to B). */
const at = (
  chord: number,
  slot: number,
  slots: number,
  degree: number,
  octave: number
): TuneNote => ({ chord, slot, slots, tone: { degree, octave } });

/** A statement's notes as degrees and octaves in its chord's step scale (the tune's frame, C0 = 0). */
type Tones = readonly (readonly [degree: number, octave: number])[];

/**
 * One statement as the maker writes it (THE_PITCH_WALK §1.4): the notes of `cell`, one for each of `tones` (the cell's
 * count at most), then, on the first phrase's last chord (`halfClose`), the half close: a note that would start in the
 * last `halfCloseSlots` of Hymn dropped, one that would run into them cut short.
 */
const statementOf = (
  chord: number,
  cell: TuneCellName,
  tones: Tones,
  halfClose: boolean
): TuneNote[] => {
  const quiet = TUNE_SLOTS_PER_CHORD - TUNE_STYLES.hymn.halfCloseSlots;
  const notes: TuneNote[] = [];
  cellNotes(cell)
    .slice(0, tones.length)
    .forEach(({ slot, slots }, i) => {
      const [degree, octave] = tones[i];
      if (!halfClose || slot < quiet) {
        const kept = halfClose ? Math.min(slots, quiet - slot) : slots;
        notes.push({ chord, slot, slots: kept, tone: { degree, octave } });
      }
    });
  return notes;
};

/**
 * An idea on paper from the statement of each body chord (`bodies`, the first phrase's chords the first half, rounded
 * up): the busy cell plays the first phrase and the plain cell the second, the other way round for a swap (§1.5).
 */
const ideaOf = (
  cells: IdeaCells,
  kind: TuneKind,
  bodies: readonly Tones[],
  landing: Idea['landing'],
  extra: Partial<Idea> = {}
): Idea => {
  const firstPhrase = Math.ceil(bodies.length / 2);
  const notes = bodies.flatMap((tones, chord) => {
    const inFirst = chord < firstPhrase;
    const cell = inFirst === !extra.swap ? cells.busy : cells.plain;
    return statementOf(chord, cell, tones, chord === firstPhrase - 1);
  });
  return { cells, kind, notes, landing, ...extra };
};

/** The landings on V from the note before: home G (the key's fifth), in the air A (V's ninth) or D (V's fifth). */
const LAND_A = { home: at(3, 0, 8, 0, 0), air: at(3, 0, 8, 1, 0) }; // G 7; A 9
const LAND_D = { home: at(3, 0, 8, 0, 0), air: at(3, 0, 8, 4, 1) }; // G 7; D 14

/** Idea A of the verse tune, moved up, in `dotted` (6 2 4 4) busy and `long-short-short` plain, on C: I vi7 IV V. Its
 *  figure from E is E D E F (a step down first, then up and up); on vi7 it starts on E again and the half close drops
 *  its last note; the plain cell plays it cut to three notes from A (E and three steps), its last note a step up for
 *  the variation. Its landings on V from B (11): G4, in the air A4. Window from E (4): 0 to 19. Heights, C0 = 0. */
const VERSE_A: readonly Tones[] = [
  [[2, 0], [1, 0], [2, 0], [3, 0]], // E D E F on I
  [[4, 0], [3, 0], [4, 0], [5, 0]], // E D E (F dropped) on vi7: E is its fifth
  [[2, 0], [1, 0], [3, 0]], // A G B on IV: the shift of three steps, the last note a step up
];
const IDEA_A: Idea = ideaOf(
  { busy: 'dotted', plain: 'long-short-short' },
  'up',
  VERSE_A,
  LAND_A
);

/** Idea B of the verse tune, the swap: A's figure in A's plain cell for the first phrase and A's busy cell, full, for
 *  the second, from A's start, its own variation (the last note up a step). Its landings on V from C (12): G, D. */
const IDEA_B: Idea = ideaOf(
  IDEA_A.cells,
  'up',
  [
    [[2, 0], [1, 0], [2, 0]], // E D E in the plain cell
    [[4, 0], [3, 0], [4, 0]], // E D (the third starts in the half close and is dropped)
    [[2, 0], [1, 0], [2, 0], [4, 1]], // A G A C in the busy cell
  ],
  LAND_D,
  { swap: true }
);

const FIXTURE_TUNE: Tune = { style: 'hymn', family: 'sentence', A: IDEA_A, B: IDEA_B };

/** The chorus tune's A, moved up from D in `lilt` (6 2 6 2) busy and `long-short-short` plain: D C D E, again on vi7
 *  (the half close cuts its third and drops its fourth), then G F A on IV (a shift of three from D). Its landings
 *  from A (9): G, A. */
const CHORUS_A: Idea = ideaOf(
  { busy: 'lilt', plain: 'long-short-short' },
  'up',
  [
    [[1, 0], [0, 0], [1, 0], [2, 0]],
    [[3, 0], [2, 0], [3, 0], [4, 0]],
    [[1, 0], [0, 0], [2, 0]],
  ],
  LAND_A
);

/** The chorus tune's B, its own figure in `walk` (4 4 4 4) busy and `long-short-short` plain: a step over A's first
 *  note (E over D), E D E F, again on vi7, then A G B on IV. Its peak, B 11, is over A's A 9. */
const CHORUS_B: Idea = ideaOf(
  { busy: 'walk', plain: 'long-short-short' },
  'up',
  [
    [[2, 0], [1, 0], [2, 0], [3, 0]],
    [[4, 0], [3, 0], [4, 0], [5, 0]],
    [[2, 0], [1, 0], [3, 0]],
  ],
  LAND_A,
  { flat: true }
);

const CHORUS_TUNE: Tune = { style: 'hymn', family: 'answer', A: CHORUS_A, B: CHORUS_B };

/** A position as the report prints it, for short expectations: a note `E4`, a held position `–`, a rest `.`. */
const shown = (position: TunePosition): string => {
  switch (position.kind) {
    case 'note':
      return position.note;
    case 'held':
      return '–';
    case 'rest':
      return '.';
  }
};
const shownChords = (idea: TuneSweepIdea) =>
  idea.chords.map((chord) => chord.positions.map(shown).join(' '));

/** The kind of each of a chord's eight positions as an idea's paper says, worked out here: a note on its first
 *  slot's position, held on the rest of its slots, a rest where nothing is written. The home landing on the last
 *  chord. */
const kindsOnPaper = (idea: Idea, chords: number): string[][] => {
  const kinds = Array.from({ length: chords }, () => Array.from({ length: 8 }, () => 'rest'));
  for (const note of [...idea.notes, idea.landing.home]) {
    kinds[note.chord][note.slot / 2] = 'note';
    for (let p = note.slot / 2 + 1; p < (note.slot + note.slots) / 2; p++)
      kinds[note.chord][p] = 'held';
  }
  return kinds;
};

const KRYNDARA = '12:68';

describe('Task 14: the rows', () => {
  describe('a tune row (tuneRow)', () => {
    const row = tuneRow('verse', FIXTURE_TUNE, FIXTURE_SECTION);

    it('holds the type, its written progression, the family and its forms for two, three and four passes, and both cells', () => {
      expect(row.type).toBe('verse');
      expect(row.written).toEqual(FIXTURE_WRITTEN);
      expect(row.family).toBe('sentence');
      expect(row.forms).toEqual({ 2: 'aB', 3: 'aaB', 4: 'aabB' });
      expect(row.ideas.A.cells.busy).toBe('dotted');
      expect(row.ideas.B.cells.busy).toBe('dotted');
    });

    it("carries each idea's cells, kind, swap, low and redraws (Pitch walk Task 27)", () => {
      expect(row.ideas.A).toMatchObject({
        cells: { busy: 'dotted', plain: 'long-short-short' },
        kind: 'up',
      });
      expect(row.ideas.A.swap).toBeUndefined();
      // The verse's B is the swap: A's cells and kind, marked.
      expect(row.ideas.B).toMatchObject({
        cells: { busy: 'dotted', plain: 'long-short-short' },
        kind: 'up',
        swap: true,
      });
      const kept: Idea = { ...CHORUS_B, low: true, redraws: 20 };
      const own = tuneRow('verse', { ...FIXTURE_TUNE, B: kept }, FIXTURE_SECTION).ideas.B;
      expect(own).toMatchObject({ low: true, redraws: 20 });
      expect(own.swap).toBeUndefined();
      const down = tuneRow(
        'verse',
        { ...FIXTURE_TUNE, A: { ...IDEA_A, kind: 'down' } },
        FIXTURE_SECTION
      ).ideas.A;
      expect(down.kind).toBe('down');
    });

    it('reads idea A chord by chord, eight positions a chord, A first note in octave 4', () => {
      expect(row.ideas.A.chords.map((chord) => chord.name)).toEqual(
        FIXTURE_SECTION.chords.map((chord) => chord.name)
      );
      expect(shownChords(row.ideas.A)).toEqual([
        'E4 – – D4 E4 – F4 –',
        'E4 – – D4 E4 – . .',
        'A4 – – – G4 – B4 –',
        'G4 – – – . . . .',
      ]);
    });

    it('a note of 6 slots is a note and two held positions, never a rest', () => {
      const first = row.ideas.A.chords[0].positions.slice(0, 3).map((position) => position.kind);
      expect(first).toEqual(['note', 'held', 'held']);
    });

    it('the half close and the breath are rests', () => {
      expect(row.ideas.A.chords[1].positions.slice(6).map((p) => p.kind)).toEqual(['rest', 'rest']);
      expect(row.ideas.A.chords[3].positions.slice(4).map((p) => p.kind)).toEqual([
        'rest',
        'rest',
        'rest',
        'rest',
      ]);
    });

    it('a note is named as its chord spells it, with its octave and its height over C0', () => {
      const flat = written('Bb', 'I IV V I');
      const section = { written: flat, chords: chordsFor(flat, 2), colours: 2 as const };
      const idea: Idea = {
        cells: IDEA_B.cells,
        kind: 'up',
        notes: [at(0, 0, 16, 0, 0)],
        landing: IDEA_A.landing,
      };
      const note = tuneRow('verse', { ...FIXTURE_TUNE, A: idea, B: idea }, section).ideas.A
        .notes[0];
      expect(note).toMatchObject({ note: 'Bb4', height: 58 });

      // II7 in C spells its third F#, where C's plain names are flats.
      const sharp = written('C', 'II7 V I I');
      const third: Idea = {
        cells: IDEA_B.cells,
        kind: 'up',
        notes: [at(0, 0, 16, 2, 0)],
        landing: IDEA_A.landing,
      };
      const onII7 = tuneRow(
        'verse',
        { ...FIXTURE_TUNE, A: third, B: third },
        { written: sharp, chords: chordsFor(sharp, 2), colours: 2 as const }
      ).ideas.A.notes[0];
      expect(onII7).toMatchObject({ note: 'F#4', height: 54 });
    });

    it('its lowest note, highest note and span agree with its positions and landings', () => {
      expect(row.ideas.A).toMatchObject({ lowest: 'D4', highest: 'B4', span: 9 });
      // B's highest note is its landing in the air, D5.
      expect(row.ideas.B).toMatchObject({ lowest: 'D4', highest: 'D5', span: 12 });
    });

    it('a landing past the notes is the lowest or the highest note', () => {
      const high = { ...IDEA_A, landing: { home: IDEA_A.landing.home, air: at(3, 0, 8, 1, 1) } }; // A 21
      const low = { ...IDEA_A, landing: { home: at(3, 0, 8, 0, -1), air: IDEA_A.landing.air } }; // G -5
      const rowOf = (idea: Idea) =>
        tuneRow('verse', { ...FIXTURE_TUNE, A: idea }, FIXTURE_SECTION).ideas.A;
      expect(rowOf(high)).toMatchObject({ lowest: 'D4', highest: 'A5', span: 19 });
      expect(rowOf(low)).toMatchObject({ lowest: 'G3', highest: 'B4', span: 16 });
    });

    it('each landing names its note and the tone it takes', () => {
      expect(row.ideas.A.landings.home).toMatchObject({ note: 'G4', tone: 'fifth' });
      expect(row.ideas.A.landings.air).toMatchObject({ note: 'A4', tone: 'colour' });
      expect(row.ideas.B.landings.home).toMatchObject({ note: 'G4', tone: 'fifth' });
      expect(row.ideas.B.landings.air).toMatchObject({ note: 'D5', tone: 'fifth' });
    });

    it('a home landing on the key tonic is the tonic, on its third the third, on none the chord root; in the air on the fifth the fifth', () => {
      const idea = (home: TuneNote, air: TuneNote): Idea => ({ ...IDEA_A, landing: { home, air } });
      const rowWith = (home: TuneNote, air: TuneNote, w = FIXTURE_WRITTEN) =>
        tuneRow(
          'verse',
          { ...FIXTURE_TUNE, A: idea(home, air) },
          { written: w, chords: chordsFor(w, 2), colours: 2 as const }
        ).ideas.A.landings;
      const onI = written('C', 'I vi7 IV I');
      expect(rowWith(at(3, 0, 8, 0, 0), at(3, 0, 8, 4, 0), onI)).toMatchObject({
        home: { note: 'C4', tone: 'tonic' },
        air: { note: 'G4', tone: 'fifth' },
      });
      const onIii = written('C', 'I vi7 IV iii7');
      expect(rowWith(at(3, 0, 8, 0, 0), at(3, 0, 8, 6, 0), onIii).home).toMatchObject({
        note: 'E4',
        tone: 'third',
      });
      const onBVII = written('C', 'I vi7 IV bVII');
      expect(rowWith(at(3, 0, 8, 0, 0), at(3, 0, 8, 1, 0), onBVII).home).toMatchObject({
        note: 'Bb4',
        tone: 'root',
      });
    });

    it('a flat idea is marked', () => {
      const flat = tuneRow(
        'verse',
        { ...FIXTURE_TUNE, A: { ...IDEA_A, flat: true } },
        FIXTURE_SECTION
      );
      expect(flat.ideas.A.flat).toBe(true);
      expect(row.ideas.A.flat).toBeUndefined();
    });
  });

  describe("a world's rows", () => {
    const world = tuneSweepWorld(KRYNDARA);

    it('a world holds one row a song, the opener first, then one setlist in order', () => {
      expect(world.worldKey).toBe(KRYNDARA);
      expect(world.songs.map((song) => song.songIndex)).toEqual(
        Array.from({ length: 1 + setlistSize(KRYNDARA) }, (_, i) => i)
      );
      expect(world.songs.map((song) => song.place)).toEqual(
        world.songs.map((song) => songPlace(KRYNDARA, song.songIndex))
      );
    });

    it("each song has a tune row for each of verse, chorus and bridge it plays, in that order, written as songOf's and drawn as songTunes's", () => {
      for (const row of world.songs) {
        const song = songOf(KRYNDARA, row.songIndex);
        const tunes = songTunes(KRYNDARA, songPlace(KRYNDARA, row.songIndex), song);
        const types = (['verse', 'chorus', 'bridge'] as const).filter((type) =>
          song.sections.some((section) => section.type === type && !section.connector)
        );
        expect(row.tunes.map((tune) => tune.type)).toEqual(types);
        for (const tune of row.tunes) {
          const first = song.sections.find((s) => s.type === tune.type && !s.connector)!;
          expect(tune.written).toEqual(first.written);
          expect(tune.family).toBe(tunes[tune.type]!.family);
          expect(tune.forms).toEqual(TUNE_FORMS[tune.family]);
          expect(tune.ideas.A.cells).toEqual(tunes[tune.type]!.A.cells);
          expect(tune.ideas.B.cells).toEqual(tunes[tune.type]!.B.cells);
        }
      }
    });

    it('each song has a line a section: what it sings, a letter a pass, or nothing', () => {
      for (const row of world.songs) {
        const song = songOf(KRYNDARA, row.songIndex);
        expect(row.sections.map((line) => line.type)).toEqual(song.sections.map((s) => s.type));
        row.sections.forEach((line, index) => {
          const sung = sectionTune(KRYNDARA, row.place, song, index);
          expect(line.sings).toEqual(sung ? { type: sung.type, form: sung.form } : undefined);
        });
      }
    });

    it('every chord of every idea has eight positions, as its paper says', () => {
      for (const row of world.songs) {
        const tunes = songTunes(KRYNDARA, row.place, songOf(KRYNDARA, row.songIndex));
        for (const tune of row.tunes) {
          for (const letter of ['A', 'B'] as const) {
            const kinds = tune.ideas[letter].chords.map((chord) =>
              chord.positions.map((p) => p.kind)
            );
            expect(kinds).toEqual(
              kindsOnPaper(tunes[tune.type]![letter], tune.written.roles.length)
            );
          }
        }
      }
    });

    it('the same key gives the same rows', () => {
      expect(tuneSweepWorld(KRYNDARA)).toEqual(world);
      expect(tuneSweepSong(KRYNDARA, 1)).toEqual(world.songs[1]);
    });
  });

  describe('the grid', () => {
    it('a connector, an own-walk intro or outro and a gap sing nothing; a verse, chorus or bridge a letter a pass', () => {
      const keys = ['12:68', '-84:131', '143:-57', '0:0', '5:-3'];
      let connectors = 0;
      let ownWalks = 0;
      for (const world of tuneSweepWorlds(keys)) {
        for (const row of world.songs) {
          const song = songOf(world.worldKey, row.songIndex);
          row.sections.forEach((line, index) => {
            const section = song.sections[index];
            if (section.connector) {
              connectors++;
              expect(line.sings).toBeUndefined();
            } else if ((section.type === 'intro' || section.type === 'outro') && !section.variant) {
              ownWalks++;
              expect(line.sings).toBeUndefined();
            } else if (['verse', 'chorus', 'bridge'].includes(section.type)) {
              expect(line.sings?.form).toHaveLength(section.passes);
            }
          });
        }
      }
      expect(connectors).toBeGreaterThan(0);
      expect(ownWalks).toBeGreaterThan(0);
    }, 60_000);

    it("an idea's chords are read on the type's first section that is no connector", () => {
      const keys = ['12:68', '-84:131', '143:-57', '0:0', '5:-3'];
      for (const world of tuneSweepWorlds(keys)) {
        for (const row of world.songs) {
          const song = songOf(world.worldKey, row.songIndex);
          for (const tune of row.tunes) {
            const first = song.sections.find((s) => s.type === tune.type && !s.connector)!;
            for (const letter of ['A', 'B'] as const) {
              expect(tune.ideas[letter].chords.map((chord) => chord.name)).toEqual(
                first.chords.map((chord) => chord.name)
              );
            }
          }
        }
      }
    }, 60_000);
  });
});

// ---- Task 15 ----

/** A fixture song's rows: one tune row (the fixture tune as a verse) and one section singing `aaB`. */
const fixtureSong = (): TuneSweepSong => ({
  worldKey: 'fixture',
  songIndex: 2,
  place: 2,
  tunes: [tuneRow('verse', FIXTURE_TUNE, FIXTURE_SECTION)],
  sections: [{ index: 0, type: 'verse', sings: { type: 'verse', form: 'aaB' } }],
});
/** The fixture's rows edited by hand: a broken twin. */
const twin = (edit: (song: TuneSweepSong) => void): TuneSweepSong => {
  const song = structuredClone(fixtureSong());
  edit(song);
  return song;
};
/** The checks a list of faults names, each once, in order. */
const checksOf = (faults: readonly TuneFault[]) => [...new Set(faults.map((fault) => fault.check))];
/** A note's name and height together: `name` in octave `octave`, `pc` semitones over its C. */
const heard = (name: string, octave: number, pc: number) => ({
  note: `${name}${octave}`,
  height: 12 * octave + pc,
});

describe('Task 15: the checks on paper', () => {
  it("a fixture tune's rows fail nothing", () => {
    expect(tuneChecks(fixtureSong())).toEqual([]);
  });

  it('grid: a note on an odd slot, one of 3 slots, one across slot 8', () => {
    const odd = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[1], { slot: 5 }));
    const three = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[0], { slots: 3 }));
    const across = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[2], { slot: 6, slots: 6 }));
    expect(checksOf(tuneChecks(odd))).toEqual(['grid']);
    expect(checksOf(tuneChecks(three))).toEqual(['grid']);
    const acrossFaults = tuneChecks(across);
    expect(checksOf(acrossFaults)).toEqual(['grid']);
    // Slot 8 is a strong beat (AUDIO_OVERHAUL_GROUNDWORK §1.4).
    expect(acrossFaults[0].detail).toMatch(/crosses a strong beat$/);
  });

  // A strong beat is a group's first beat (AUDIO_OVERHAUL_GROUNDWORK §1.4): in four, beats 0 and 2, slots 0 and 8. A
  // note may run across a beat inside its group, never across a strong beat (the case above).
  it('grid: a note across a beat inside its group is not faulted', () => {
    const insideGroup = twin((s) =>
      Object.assign(s.tunes[0].ideas.A.notes[0], { slot: 2, slots: 6 })
    );
    expect(tuneChecks(insideGroup)).toEqual([]);
  });

  it('landing: a form that ends on a small letter', () => {
    const tuneForm = twin((s) => Object.assign(s.tunes[0].forms, { 3: 'aab' }));
    const sung = twin((s) =>
      Object.assign(s.sections[0], { sings: { type: 'verse', form: 'aab' } })
    );
    expect(checksOf(tuneChecks(tuneForm))).toEqual(['landing']);
    const faults = tuneChecks(sung);
    expect(checksOf(faults)).toEqual(['landing']);
    expect(faults[0]).toMatchObject({ section: 0, type: 'verse' });
  });

  it('landing: two landings on one note', () => {
    const song = twin((s) => {
      const { home, air } = s.tunes[0].ideas.A.landings;
      Object.assign(air, { note: home.note, height: home.height });
    });
    expect(checksOf(tuneChecks(song))).toEqual(['landing']);
  });

  it("breath: a note in the last chord's second half", () => {
    // B4 on V's slot 10, a step over the A4 before it.
    const song = twin((s) =>
      s.tunes[0].ideas.A.notes.push({ chord: 3, slot: 10, slots: 2, ...heard('B', 4, 11) })
    );
    expect(checksOf(tuneChecks(song))).toEqual(['breath']);
  });

  it("breath: a note in a half close's last four slots", () => {
    // F4 on vi7's slot 12, the first phrase's last chord: the figure's fourth note, as the first chord plays it.
    const song = twin((s) =>
      s.tunes[0].ideas.A.notes.splice(7, 0, { chord: 1, slot: 12, slots: 2, ...heard('F', 4, 5) })
    );
    expect(checksOf(tuneChecks(song))).toEqual(['breath']);
  });

  it('alike: two tunes of a song in one cell for A', () => {
    const alike = twin((s) => s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' }));
    const apart = twin((s) => {
      const chorus = { ...structuredClone(s.tunes[0]), type: 'chorus' as const };
      chorus.ideas.A.cells = { busy: 'lilt', plain: 'long-short-short' };
      chorus.ideas.B.cells = chorus.ideas.A.cells; // the swap's cells are A's
      s.tunes.push(chorus);
    });
    const faults = tuneChecks(alike);
    expect(checksOf(faults)).toEqual(['alike']);
    expect(faults[0]).toMatchObject({ type: 'chorus', idea: 'A' });
    expect(tuneChecks(apart)).toEqual([]);
  });

  it("the checks come in spec §1.9's order", () => {
    const song = twin((s) => {
      s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' });
      Object.assign(s.tunes[0].ideas.A.notes[0], { slots: 3 });
      Object.assign(s.tunes[0].ideas.A.landings.home, heard('F', 4, 5));
    });
    expect(checksOf(tuneChecks(song))).toEqual(['scale', 'grid', 'alike']);
  });
});

// ---- Pitch walk Task 27 ----

/** A song whose one tune is `tune`, read on the fixture section and sung `aaB`: the fixture's rows, another tune. */
const songWith = (tune: Tune): TuneSweepSong => ({
  ...fixtureSong(),
  tunes: [tuneRow('verse', tune, FIXTURE_SECTION)],
});
/** A song of a tune whose forms never sing B (a B copy of A is then no high point to hold), for checks that read one
 *  idea: B is A's copy, so every fault of A is B's too. */
const soloSong = (a: Idea): TuneSweepSong => songWith({ style: 'hymn', family: 'answer', A: a, B: a });
const verseTune = (a: readonly Tones[], b: readonly Tones[]): Tune => ({
  style: 'hymn',
  family: 'sentence',
  A: ideaOf(IDEA_A.cells, 'up', a, LAND_A),
  B: ideaOf(IDEA_A.cells, 'up', b, LAND_D, { swap: true }),
});
/** The chorus tune as a tune whose forms sing B (the sentence family), its own-figure B held to A's peak. */
const ownSong = (tune: Tune = CHORUS_TUNE): TuneSweepSong =>
  songWith({ ...tune, family: 'sentence' });
const faultsOf = (song: TuneSweepSong, check: string) =>
  tuneChecks(song).filter((fault) => fault.check === check);

describe('Pitch walk Task 27: the checks on the walk', () => {
  it('TUNE_CHECKS holds shape and scale, not core, in the spec’s order', () => {
    expect([...TUNE_CHECKS]).toEqual([
      'slot',
      'scale',
      'grid',
      'bars',
      'window',
      'step',
      'shape',
      'peak',
      'landing',
      'breath',
      'alike',
    ]);
  });

  it('the fixture tunes, the swapped verse and the own-figure chorus, list none', () => {
    expect(tuneChecks(fixtureSong())).toEqual([]);
    expect(tuneChecks(ownSong())).toEqual([]);
    expect(tuneChecks(soloSong(IDEA_A))).toEqual([]);
    expect(tuneChecks(soloSong(CHORUS_A))).toEqual([]);
  });

  describe('scale', () => {
    it("a written note that is none of its chord's step scale", () => {
      // F#4 for A's last note on IV (F G A B C D E).
      const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[9], heard('F#', 4, 6)));
      const faults = faultsOf(song, 'scale');
      expect(faults).toHaveLength(1);
      expect(faults[0]).toMatchObject({ idea: 'A', chord: 2, type: 'verse' });
    });

    it('a landing that is no core tone of its chord, though it is in its step scale', () => {
      // F4 on V: in the scale (G A B C D E F), none of its core tones (G D B A).
      const song = twin((s) => Object.assign(s.tunes[0].ideas.A.landings.home, heard('F', 4, 5)));
      expect(checksOf(tuneChecks(song))).toEqual(['scale']);
    });

    it("A's first note that is no core tone of its chord, though it is in its step scale", () => {
      // F4 for E4 on I (C G E D).
      const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[0], heard('F', 4, 5)));
      const faults = faultsOf(song, 'scale');
      expect(faults).toHaveLength(1);
      expect(faults[0].detail).toContain('first note');
    });

    it("an own-figure B's first note is a step over A's, and need be no core tone", () => {
      // The chorus B starts on E over A's D; moved to F (a step over E, none of I's core tones) it is still clean.
      const song = twin((s) => {
        s.tunes[0] = tuneRow('verse', { ...CHORUS_TUNE, family: 'sentence' }, FIXTURE_SECTION);
        Object.assign(s.tunes[0].ideas.B.notes[0], heard('F', 4, 5));
      });
      expect(faultsOf(song, 'scale')).toEqual([]);
    });
  });

  describe('window', () => {
    it('reads the one window from A’s first note: a note under it, a note over it', () => {
      // A starts on E4 (52): the window is 48 to 71. A's home landing G moved to G2 and to G6.
      const under = twin((s) => Object.assign(s.tunes[0].ideas.A.landings.home, heard('G', 2, 7)));
      const over = twin((s) => Object.assign(s.tunes[0].ideas.A.landings.home, heard('G', 6, 7)));
      expect(checksOf(tuneChecks(under))).toEqual(['window']);
      expect(checksOf(tuneChecks(over))).toEqual(['window']);
    });

    it("reads B from A's first note, not B's own: a note on A's bottom is in", () => {
      // The chorus tune: A starts on D4 (50), B on E4 (52). B's air landing on B3 (47) is over the window's bottom (46)
      // read from A, and under the bottom (48) read from B's own first note; A3 (45) is under both.
      const edge = twin((s) => {
        s.tunes[0] = tuneRow('verse', CHORUS_TUNE, FIXTURE_SECTION);
        Object.assign(s.tunes[0].ideas.B.landings.air, heard('B', 3, 11));
      });
      expect(tuneChecks(edge)).toEqual([]);
      const under = twin((s) => {
        s.tunes[0] = tuneRow('verse', CHORUS_TUNE, FIXTURE_SECTION);
        Object.assign(s.tunes[0].ideas.B.landings.air, heard('A', 3, 9));
      });
      expect(checksOf(tuneChecks(under))).toEqual(['window']);
    });

    it('an own-figure A keeps the headroom under the top; a swapped tune’s A may use it', () => {
      // A's air landing on G at the window's top (19 over C0: G5), over the 17 an own-figure A keeps to.
      const top = (b: Idea) =>
        songWith({
          style: 'hymn',
          family: 'answer',
          A: { ...IDEA_A, landing: { home: IDEA_A.landing.home, air: at(3, 0, 8, 0, 1) } },
          B: b,
        });
      expect(tuneChecks(top(IDEA_B))).toEqual([]);
      const own = tuneChecks(top(CHORUS_B));
      expect(checksOf(own)).toEqual(['window']);
      expect(own[0]).toMatchObject({ idea: 'A', type: 'verse' });
    });

    it('a moved-down idea’s window runs the other way: 15 under its first note, 4 over', () => {
      const down = twin((s) => {
        s.tunes[0].ideas.A.kind = 'down';
        s.tunes[0].ideas.B.kind = 'down';
      });
      // E4's window falling is 37 to 56 (a swapped tune's A keeps no headroom): A's A4 (57) and B4 (59) on IV and its landing A4 (57) are
      // over it; read rising (48 to 67) they are in.
      expect(
        faultsOf(down, 'window')
          .filter((fault) => fault.idea === 'A')
          .map((fault) => fault.detail)
      ).toEqual(['A4 is outside the window', 'B4 is outside the window', 'A4 is outside the window']);
      expect(faultsOf(fixtureSong(), 'window')).toEqual([]);
    });
  });

  describe('step', () => {
    it('a skip not paid back by a step the other way', () => {
      // Every statement: E D F G: a skip up (D to F) followed by a step up, not back.
      const song = songWith(
        verseTune(
          [
            [[2, 0], [1, 0], [3, 0], [4, 0]],
            [[4, 0], [3, 0], [5, 0], [6, 0]],
            [[2, 0], [1, 0], [3, 0]],
          ],
          [
            [[2, 0], [1, 0], [3, 0]],
            [[4, 0], [3, 0], [5, 0]],
            [[2, 0], [1, 0], [3, 0], [4, 1]],
          ]
        )
      );
      const faults = tuneChecks(song);
      expect(checksOf(faults)).toEqual(['step']);
      expect(faults.some((f) => f.detail.includes('not one back'))).toBe(true);
    });

    it('a skip paid back by a step the other way, and a skip at the end of a statement, are clean', () => {
      // E D F E: a skip up then a step back; and the verse's own c2 (A G B) ends on a skip.
      const song = songWith(
        verseTune(
          [
            [[2, 0], [1, 0], [3, 0], [2, 0]],
            [[4, 0], [3, 0], [5, 0], [4, 0]],
            [[2, 0], [1, 0], [3, 0]],
          ],
          [
            [[2, 0], [1, 0], [3, 0]],
            [[4, 0], [3, 0], [5, 0]],
            [[2, 0], [1, 0], [3, 0], [2, 0]],
          ]
        )
      );
      expect(tuneChecks(song)).toEqual([]);
    });

    it('a leap inside a statement', () => {
      // E D G A: a move of three steps up, in every statement.
      const song = songWith(
        verseTune(
          [
            [[2, 0], [1, 0], [4, 0], [5, 0]],
            [[4, 0], [3, 0], [6, 0], [0, 1]],
            [[2, 0], [1, 0], [4, 1]],
          ],
          [
            [[2, 0], [1, 0], [4, 0]],
            [[4, 0], [3, 0], [6, 0]],
            [[2, 0], [1, 0], [4, 1], [5, 1]],
          ]
        )
      );
      const faults = tuneChecks(song);
      expect(checksOf(faults)).toEqual(['step']);
      expect(faults.some((f) => f.detail.includes('move of 3 steps'))).toBe(true);
    });

    it("a statement's first move the direction's way", () => {
      // E F E F in every statement: the first move up, in a rising idea.
      const song = songWith(
        verseTune(
          [
            [[2, 0], [3, 0], [2, 0], [3, 0]],
            [[4, 0], [5, 0], [4, 0], [5, 0]],
            [[2, 0], [3, 0], [2, 0]],
          ],
          [
            [[2, 0], [3, 0], [2, 0]],
            [[4, 0], [5, 0], [4, 0]],
            [[2, 0], [3, 0], [2, 0], [3, 0]],
          ]
        )
      );
      const faults = tuneChecks(song);
      expect(checksOf(faults)).toEqual(['step']);
      expect(faults.some((f) => f.detail.includes('not a step against the direction'))).toBe(true);
    });

    it('a statement’s first move in a moved-down idea is a step up', () => {
      const down = twin((s) => {
        s.tunes[0].ideas.A.kind = 'down';
      });
      // The fixture's first moves are steps down: against a rising idea, with a falling one.
      expect(faultsOf(down, 'step').some((f) => f.detail.includes('not a step against'))).toBe(
        true
      );
    });

    it('a start that would sound a note a third time running is a step the direction’s way', () => {
      // The figure E D E E ends on two Es; the second statement would start on E, a third E, so it starts on F.
      const tune = (last: number): Tune =>
        verseTune(
          [
            [[2, 0], [1, 0], [2, 0], [last === 4 ? 2 : 3, 0]],
            [[5, 0], [4, 0], [5, 0], [5, 0]],
            [[2, 0], [1, 0], [3, 0]],
          ],
          [
            [[2, 0], [1, 0], [2, 0]],
            [[4, 0], [3, 0], [4, 0]],
            [[2, 0], [1, 0], [2, 0], last === 4 ? [2, 0] : [3, 0]],
          ]
        );
      const turned = songWith({ ...tune(4), B: { ...tune(4).B, landing: LAND_A } });
      expect(tuneChecks(turned)).toEqual([]);
      // With the figure ending E D E F there is no third E, and F is no start for the second statement.
      expect(faultsOf(songWith(tune(5)), 'step').some((f) => f.detail.includes('steps from'))).toBe(
        true
      );
    });

    it('a later first-phrase chord starts on the nearest note of its scale to the figure’s first', () => {
      // A's second statement on vi7 starts on F4 (E4 is the nearest note to the figure's first, E4): a start moved.
      const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[4], heard('F', 4, 5)));
      expect(faultsOf(song, 'step').some((f) => f.detail.includes('start'))).toBe(true);
    });

    it('the second phrase starts a fourth or a fifth in steps over the figure’s first: a sixth fails', () => {
      // A's IV statement starts on A4 (3 steps over E4); D5 is 6 steps over.
      const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[7], heard('D', 5, 2)));
      expect(faultsOf(song, 'step').some((f) => f.detail.includes('start'))).toBe(true);
    });
  });

  describe('shape', () => {
    it('a statement whose steps are not the figure’s', () => {
      // vi7's statement E D F (a skip up) where the figure goes E D E: the skip is the last move, so `step` has no
      // complaint of its own.
      const song = songWith(
        verseTune(
          [
            [[2, 0], [1, 0], [2, 0], [3, 0]],
            [[4, 0], [3, 0], [5, 0], [6, 0]],
            [[2, 0], [1, 0], [3, 0]],
          ],
          [
            [[2, 0], [1, 0], [2, 0]],
            [[4, 0], [3, 0], [4, 0]],
            [[2, 0], [1, 0], [2, 0], [4, 1]],
          ]
        )
      );
      const faults = tuneChecks(song);
      expect(checksOf(faults)).toEqual(['shape']);
      expect(faults[0]).toMatchObject({ idea: 'A', chord: 1 });
    });

    it('a last statement one step off in one note is the variation; one two steps off is not', () => {
      // A's plain statement is A G B: the figure's A G A with the last note a step up.
      expect(tuneChecks(fixtureSong())).toEqual([]);
      const wrong = (tones: Tones) =>
        soloSong(
          ideaOf(IDEA_A.cells, 'up', [VERSE_A[0], VERSE_A[1], tones], LAND_A)
        );
      expect(tuneChecks(wrong([[2, 0], [1, 0], [2, 0]]))).toEqual([]); // the figure itself, no note off
      expect(tuneChecks(wrong([[2, 0], [1, 0], [1, 0]]))).toEqual([]); // the last note a step down
      const faults = tuneChecks(wrong([[2, 0], [1, 0], [0, 0]])); // the last note two steps down
      expect(checksOf(faults)).toEqual(['shape']);
      expect(faults[0]).toMatchObject({ chord: 2 });
    });

    it('a last statement with two notes off', () => {
      // `skip` busy (six notes) and `push` plain (five): the figure E D E F E D on I, its last statement from A on IV
      // A G A B A; changed in two notes, the fourth to A and the fifth to B, each one step, A G A A B.
      const cells: IdeaCells = { busy: 'skip', plain: 'push' };
      const figure: Tones = [[2, 0], [1, 0], [2, 0], [3, 0], [2, 0], [1, 0]];
      const viFigure: Tones = [[4, 0], [3, 0], [4, 0], [5, 0], [4, 0], [3, 0]];
      const idea = (last: Tones) => soloSong(ideaOf(cells, 'up', [figure, viFigure, last], LAND_A));
      expect(tuneChecks(idea([[2, 0], [1, 0], [2, 0], [3, 0], [2, 0]]))).toEqual([]);
      expect(tuneChecks(idea([[2, 0], [1, 0], [2, 0], [3, 0], [3, 0]]))).toEqual([]);
      const faults = tuneChecks(idea([[2, 0], [1, 0], [2, 0], [2, 0], [3, 0]]));
      expect(checksOf(faults)).toEqual(['shape']);
    });

    it('an inverted second half is the figure mirrored', () => {
      const inverted = (second: Tones) =>
        soloSong(
          ideaOf(IDEA_A.cells, 'inverted', [VERSE_A[0], VERSE_A[1], second], LAND_A)
        );
      // The figure E D E F: its mirror from E is E F E (a step up, a step down).
      expect(tuneChecks(inverted([[6, 0], [0, 0], [6, 0]]))).toEqual([]);
      // The figure itself, not mirrored: E D E.
      const faults = tuneChecks(inverted([[6, 0], [5, 0], [6, 0]]));
      expect(checksOf(faults)).toEqual(['step', 'shape']); // a first move down is no mirror, nor a step with the direction
    });

    it('a swapped B whose halves are not A’s traded, and one whose first note is not A’s', () => {
      const keep: Tones[] = [VERSE_A[0], VERSE_A[1], [[2, 0], [1, 0], [2, 0], [3, 0]]];
      // B played as A is, the busy cell first and the plain cell second, marked a swap.
      const notTraded = songWith({
        style: 'hymn',
        family: 'sentence',
        A: IDEA_A,
        B: { ...ideaOf(IDEA_A.cells, 'up', keep, LAND_D), swap: true },
      });
      expect(checksOf(tuneChecks(notTraded))).toContain('shape');
      const first = twin((s) => Object.assign(s.tunes[0].ideas.B.notes[0], heard('D', 4, 2)));
      expect(faultsOf(first, 'shape').length).toBeGreaterThan(0);
    });

    it('a swapped B whose cells or kind are not A’s', () => {
      const cells = twin((s) => {
        s.tunes[0].ideas.B.cells = { busy: 'walk', plain: 'long-short-short' };
      });
      expect(faultsOf(cells, 'shape').length).toBeGreaterThan(0);
      const kind = twin((s) => {
        s.tunes[0].ideas.B.kind = 'again';
      });
      expect(faultsOf(kind, 'shape').length).toBeGreaterThan(0);
    });
  });

  describe('peak', () => {
    it('an own-figure B whose peak is not over A’s, in a tune whose forms sing B', () => {
      // A and B swapped: A the E walk (peak B4), B the D lilt (peak A4).
      const swapped: Tune = { style: 'hymn', family: 'sentence', A: CHORUS_B, B: CHORUS_A };
      const song = songWith(swapped);
      const faults = tuneChecks(song);
      expect(checksOf(faults)).toEqual(['peak']);
      expect(faults[0]).toMatchObject({ idea: 'B', type: 'verse' });
      // A tie is not a high point held.
      const tie = tuneChecks(songWith({ style: 'hymn', family: 'sentence', A: CHORUS_A, B: CHORUS_A }));
      expect(checksOf(tie)).toEqual(['peak']);
      // A tune whose forms never sing B has no high point to hold.
      expect(tuneChecks(songWith({ ...swapped, family: 'answer' }))).toEqual([]);
    });

    it('a swapped B is not held over A', () => {
      // B played in A's busy cell without the variation: its peak B4 ties A's.
      const level = songWith({
        style: 'hymn',
        family: 'sentence',
        A: IDEA_A,
        B: ideaOf(
          IDEA_A.cells,
          'up',
          [
            [[2, 0], [1, 0], [2, 0]],
            [[4, 0], [3, 0], [4, 0]],
            [[2, 0], [1, 0], [2, 0], [3, 0]],
          ],
          LAND_A,
          { swap: true }
        ),
      });
      expect(tuneChecks(level)).toEqual([]);
    });

    it('an idea whose highest note sounds in more than one statement', () => {
      // A's F4 on the first chord moved to B4, A's top, which also sounds in its last statement.
      const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[3], heard('B', 4, 11)));
      const faults = faultsOf(song, 'peak');
      expect(faults).toHaveLength(1);
      expect(faults[0]).toMatchObject({ idea: 'A' });
    });

    it('a high point reached once passes, a landing the highest note counts no statement', () => {
      expect(faultsOf(fixtureSong(), 'peak')).toEqual([]);
      // B's air landing D5 is its highest note: no body statement sounds it.
      expect(tuneChecks(fixtureSong())).toEqual([]);
    });
  });

  describe('the order', () => {
    it('tuneChecks runs all eleven, in order', () => {
      const song = twin((s) => {
        s.sections[0].sings = { type: 'verse', form: 'aab' }; // landing (the section)
        s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' }); // alike
        const { A } = s.tunes[0].ideas;
        Object.assign(A.notes[9], heard('F#', 4, 6)); // scale (a note off the scale)
        Object.assign(A.notes[0], { slots: 3 }); // grid
        Object.assign(A.landings.home, heard('G', 2, 7)); // window
        Object.assign(A.notes[5], heard('G', 4, 7)); // step (a leap)
        s.tunes[0].ideas.B = structuredClone(A); // peak (an own B no higher than A)
        delete s.tunes[0].ideas.B.swap;
        A.notes.push({ chord: 3, slot: 10, slots: 2, ...heard('B', 4, 11) }); // breath
      });
      const faults = tuneChecks(song);
      expect(checksOf(faults).filter((check) => !['slot', 'bars'].includes(check))).toEqual(
        TUNE_CHECKS.filter((check) => !['slot', 'bars'].includes(check))
      );
    });
  });

  // The spec's §5.4 pins this grid to none. Found at Task 27, put to Crawford for Gate W (the plan's Results, "Task 27"):
  // the checks hold `slot`, `scale`, `grid`, `bars`, `window`, `landing`, `breath` and `alike` at none over all
  // 1,219 tunes, but the maker leaves 393 of them with a `step`, `shape` or `peak` fault, in three kinds: (1) an own-figure
  // B whose kind runs the other way from A's (down in an up window, or the reverse) is drawn with no room for its chain
  // and walks leaps (206 tunes); (2) a figure in `again` is drawn with a step less room at the bottom, and its forced
  // first move down is turned up (A again, 96 of 250 tunes); (3) an idea's highest note sounds in more than one
  // statement where the second half does not rise (again, inverted, 136 tunes with this alone). The count moves when the
  // maker's rules are struck or the numbers are; this pins what the run shows until Gate W rules.
  describe('the grid', () => {
    it('the opener and setlist of the 121 grid worlds fail only step, shape and peak, as found until Gate W', () => {
      const faults = SIM_SEED_COORDS.flatMap(({ x, y }) =>
        tuneSweepWorld(`${x}:${y}`).songs.flatMap((song) => tuneChecks(song))
      );
      const counts: Record<string, number> = {};
      for (const fault of faults) {
        const key = `${fault.check} ${fault.idea}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
      expect(counts).toEqual({
        'peak A': 82,
        'peak B': 140,
        'shape A': 10,
        'shape B': 479,
        'step A': 181,
        'step B': 1308,
      });
    }, 120_000);
  });
});

// ---- Task 16 ----

/** The fixture tune sung `aaB` by a verse on the fixture's chords: the rows with the section's read. */
const FIXTURE_SUNG = { type: 'verse' as const, tune: FIXTURE_TUNE, form: 'aaB', style: TUNE_STYLES.hymn };
const readSong = (section = FIXTURE_SECTION): TuneSweepSong => ({
  ...fixtureSong(),
  sections: [
    {
      index: 0,
      type: 'verse',
      sings: { type: 'verse', form: 'aaB' },
      read: sectionRead(FIXTURE_SUNG, section),
    },
  ],
});
const readTwin = (edit: (song: TuneSweepSong) => void): TuneSweepSong => {
  const song = structuredClone(readSong());
  edit(song);
  return song;
};
/** The read at a hold, by its place in the list (holds 1, 2 and 4). */
const holdOf = (song: TuneSweepSong, i: number) => song.sections[0].read!.holds[i];

describe('Task 16: the checks as read', () => {
  it("a fixture section's read fails nothing", () => {
    expect(tuneChecks(readSong())).toEqual([]);
  });

  it('a section is read at a hold of 1, 2 and 4, every bar of its form as tuneBarOn plays it', () => {
    const read = sectionRead(FIXTURE_SUNG, FIXTURE_SECTION);
    expect(read.holds.map((h) => h.hold)).toEqual([1, 2, 4]);
    for (const { hold, bars } of read.holds) {
      expect(bars).toHaveLength(3 * 4 * hold);
      bars.forEach((bar, b) => {
        expect(bar).toMatchObject({
          bar: b,
          pass: Math.floor(b / (4 * hold)),
          letter: 'aaB'[Math.floor(b / (4 * hold))],
          chord: Math.floor(b / hold) % 4,
        });
        const played = tuneBarOn(FIXTURE_SUNG, FIXTURE_SECTION, { start: 0, hold }, b);
        expect(
          bar.events.map(({ startStep, sixteenths, noteIndex, octave }) => ({
            startStep,
            sixteenths,
            noteIndex,
            octave,
          }))
        ).toEqual(
          played.map(({ startStep, sixteenths, noteIndex, octave }) => ({
            startStep,
            sixteenths,
            noteIndex,
            octave,
          }))
        );
      });
    }
  });

  it('each event stands beside the written note it came from, a note cut at a bar line twice', () => {
    const [, , four] = sectionRead(FIXTURE_SUNG, FIXTURE_SECTION).holds;
    // At a hold of 4, A's E4 of 6 slots on I sounds in bar 0 (16 sixteenths) and bar 1 (8): one written note.
    const [first, second] = [four.bars[0].events[0], four.bars[1].events[0]];
    expect(first).toMatchObject({ startStep: 1, sixteenths: 16, heard: 'E4', height: 52 });
    expect(second).toMatchObject({ startStep: 1, sixteenths: 8, heard: 'E4', height: 52 });
    expect(first.written).toEqual({ slot: 0, slots: 6, note: 'E4', height: 52 });
    expect(second.written).toEqual(first.written);
  });

  it('slot: an index of 8, and a slot whose note is not the one written', () => {
    const eight = readTwin((s) => Object.assign(holdOf(s, 0).bars[0].events[1], { noteIndex: 8 }));
    const faults = tuneChecks(eight);
    expect(checksOf(faults)).toEqual(['slot']);
    expect(faults[0]).toMatchObject({ section: 0, type: 'verse', chord: 0 });
    const wrong = readTwin((s) =>
      Object.assign(holdOf(s, 1).bars[2].events[0], { heard: 'F4', height: 53 })
    );
    expect(checksOf(tuneChecks(wrong))).toEqual(['slot']);
  });

  it('slot: a chord that lacks a core tone lists that note', () => {
    // I's E taken out of its eight: A's two E4s on I go unsung.
    const lacking = structuredClone(FIXTURE_SECTION) as typeof FIXTURE_SECTION;
    (lacking.chords[0].notes as string[]).splice(lacking.chords[0].notes.indexOf('E'), 1, 'F');
    const read = sectionRead(FIXTURE_SUNG, lacking);
    // Each letter the form sings, once: A's two E4s and the swapped B's two.
    expect(read.unsung).toEqual([
      { letter: 'a', chord: 0, note: 'E4' },
      { letter: 'a', chord: 0, note: 'E4' },
      { letter: 'B', chord: 0, note: 'E4' },
      { letter: 'B', chord: 0, note: 'E4' },
    ]);
    const faults = tuneChecks(readSong(lacking)).filter((fault) => fault.check === 'slot');
    expect(faults).toHaveLength(4);
    expect(faults[0]).toMatchObject({ section: 0, chord: 0 });
  });

  it('bars: an event of 20 sixteenths on step 5', () => {
    const song = readTwin((s) =>
      Object.assign(holdOf(s, 0).bars[0].events[0], { startStep: 5, sixteenths: 20 })
    );
    expect(checksOf(tuneChecks(song))).toEqual(['bars']);
  });

  it('bars: an event that ends on step 16 is inside its bar; one that ends on 17 or starts on 0 is not', () => {
    const edit = (change: object) =>
      readTwin((s) => Object.assign(holdOf(s, 0).bars[0].events[0], change));
    expect(tuneChecks(edit({ startStep: 5, sixteenths: 12 }))).toEqual([]);
    expect(checksOf(tuneChecks(edit({ startStep: 5, sixteenths: 13 })))).toEqual(['bars']);
    expect(checksOf(tuneChecks(edit({ startStep: 0, sixteenths: 2 })))).toEqual(['bars']);
  });

  it('tuneChecks runs all eleven, in order', () => {
    const song = readTwin((s) => {
      s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' });
      const { A } = s.tunes[0].ideas;
      Object.assign(A.notes[9], heard('F#', 4, 6)); // scale
      Object.assign(A.notes[0], { slots: 3 }); // grid
      Object.assign(A.landings.home, heard('G', 2, 7)); // window
      Object.assign(A.notes[1], heard('D', 5, 2)); // step, and shape: not the figure's steps
      s.tunes[0].ideas.B = structuredClone(s.tunes[0].ideas.A); // peak
      Object.assign(s.tunes[0].forms, { 3: 'aab' }); // landing
      A.notes.push({ chord: 3, slot: 10, slots: 2, ...heard('B', 4, 11) }); // breath
      Object.assign(holdOf(s, 0).bars[0].events[1], { noteIndex: 8 }); // slot
      Object.assign(holdOf(s, 0).bars[0].events[0], { startStep: 5, sixteenths: 20 }); // bars
    });
    expect(checksOf(tuneChecks(song))).toEqual(TUNE_CHECKS);
  });

  it("a world's lines carry a read where they sing and none where they do not", () => {
    for (const row of tuneSweepWorld(KRYNDARA).songs) {
      for (const line of row.sections)
        expect(line.read !== undefined).toBe(line.sings !== undefined);
    }
  });

  describe('the grid', () => {
    it('every section that sings in the 121 grid worlds, read at a hold of 1, 2 and 4, fails neither slot nor bars', () => {
      let sections = 0;
      let unsung = 0;
      const faults = SIM_SEED_COORDS.flatMap(({ x, y }) =>
        tuneSweepWorld(`${x}:${y}`).songs.flatMap((song) => {
          for (const line of song.sections) {
            if (!line.read) continue;
            sections++;
            unsung += line.read.unsung.length;
          }
          return tuneChecks(song).filter((f) => ['slot', 'bars'].includes(f.check));
        })
      );
      expect(faults).toEqual([]);
      // The slot check's "none" (§5.2): every core note a sung chord holds.
      expect(unsung).toBe(0);
      expect(sections).toBeGreaterThan(121 * 4);
    }, 120_000);
  });
});

// ---- Task 17 ----

/** A fixture world of two songs: the fixture verse singing `aaB` (with its read), and a chorus tune of the `answer`
 *  family whose A sings in `lilt` and whose B is flat, sung `aA` between an intro and a connector that sing nothing. */
const fixtureWorld = (): TuneSweepWorld => {
  const chorusTune = CHORUS_TUNE;
  return {
    worldKey: 'fixture',
    songs: [
      { ...readSong(), songIndex: 0, place: 0 },
      {
        worldKey: 'fixture',
        songIndex: 1,
        place: 1,
        tunes: [tuneRow('chorus', chorusTune, FIXTURE_SECTION)],
        sections: [
          { index: 0, type: 'intro' },
          {
            index: 1,
            type: 'chorus',
            sings: { type: 'chorus', form: 'aA' },
            read: sectionRead(
              { type: 'chorus', tune: chorusTune, form: 'aA', style: TUNE_STYLES.hymn },
              FIXTURE_SECTION
            ),
          },
          { index: 2, type: 'verseOutro' },
        ],
      },
    ],
  };
};

/** The report's lines from `from` (a line that equals it) to the next blank line. */
const block = (text: string, from: string): string[] => {
  const lines = text.split('\n');
  const start = lines.indexOf(from);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = lines.indexOf('', start);
  return lines.slice(start, end < 0 ? undefined : end);
};

describe('Task 17: the tallies and the report', () => {
  it("a fixture world's tallies count its families, forms, cells, spans, notes a chord and flat ideas", () => {
    const world = fixtureWorld();
    const tallies = tuneTallies([world]);
    expect(tallies).toMatchObject({
      worlds: 1,
      songs: 2,
      tunes: 2,
      ideas: 4,
      families: { sentence: 1, answer: 1, middle: 0, halves: 0 },
      forms: { 2: { aA: 1 }, 3: { aaB: 1 } },
      // The cells drawn: the swapped B's are A's, not drawn.
      cells: { busy: { dotted: 1, lilt: 1, walk: 1 }, plain: { 'long-short-short': 3 } },
      spans: { 9: 3, 12: 1 },
      notesPerChord: { 1: 4, 2: 1, 3: 7, 4: 4 },
      flat: 1,
      // Eight chords sung (the verse's four and the chorus's four), none reserved, every line's unsung list empty.
      reserved: { byCount: { 0: 8, 1: 0, 2: 0, 3: 0 }, slots: 0, of: 24, twoRubs: 0, secondColour: 0 },
      unsung: 0,
    });
    const families = Object.values(tallies.families).reduce((a, b) => a + b, 0);
    expect(families).toBe(tallies.tunes);
  });

  it('the tallies count the faults by check', () => {
    const world = fixtureWorld();
    Object.assign(world.songs[0].tunes[0].ideas.A.notes[0], { slots: 3 });
    const tallies = tuneTallies([world]);
    expect(tallies.faults.grid).toBe(1);
    expect(tallies.failed).toBe(1);
    expect(Object.keys(tallies.faults)).toEqual([...TUNE_CHECKS]);
  });

  it('a tune prints its written progression, family, forms and cells', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    expect(block(text, '### Song 0 · verse')).toEqual([
      '### Song 0 · verse',
      'verse in C · I vi7 IV V',
      'family sentence (2 aB · 3 aaB · 4 aabB) · A dotted · B dotted',
    ]);
  });

  it('an idea prints a line a chord: its name, then its eight positions', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const idea = block(text, 'A · dotted / long-short-short · moved up +3');
    expect(idea.slice(1, 5).map((line) => line.trim().split(/\s+/))).toEqual([
      ['C', 'E4', '–', '–', 'D4', 'E4', '–', 'F4', '–'],
      ['Am7', 'E4', '–', '–', 'D4', 'E4', '–', '.', '.'],
      ['F', 'A4', '–', '–', '–', 'G4', '–', 'B4', '–'],
      ['G', 'G4', '–', '–', '–', '.', '.', '.', '.'],
    ]);
  });

  it('then its contour: a line a pitch, highest first, a mark where it sounds, no line for a pitch never heard', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const idea = block(text, 'A · dotted / long-short-short · moved up +3');
    const start = idea.findIndex((line) => line.trim() === 'contour');
    const contour = idea.slice(start + 1, -1).map((line) => line.trim().split(/\s+/));
    expect(contour.map(([pitch]) => pitch)).toEqual(['B4', 'A4', 'G4', 'F4', 'E4', 'D4']);
    const marks = Object.fromEntries(contour.map(([pitch, row]) => [pitch, row]));
    expect(marks.B4).toBe('|........|........|......oo|........|');
    expect(marks.A4).toBe('|........|........|oooo....|........|');
    expect(marks.G4).toBe('|........|........|....oo..|oooo....|');
    expect(marks.F4).toBe('|......oo|........|........|........|');
    expect(marks.E4).toBe('|ooo.oo..|ooo.oo..|........|........|');
    expect(marks.D4).toBe('|...o....|...o....|........|........|');
  });

  it('a tally of counts prints the most first', () => {
    const second = fixtureWorld();
    Object.assign(second.songs[1].tunes[0].ideas.B.cells, { busy: 'lilt' });
    const text = formatTuneSweep([fixtureWorld(), second]);
    expect(text.split('\n')).toContain(
      'Cells drawn, busy: lilt 3, dotted 2, walk 1. Cells drawn, plain: long-short-short 6.'
    );
  });

  it('then its lowest and highest note, its peak and both landings with their tones', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const idea = block(text, 'A · dotted / long-short-short · moved up +3');
    expect(idea.at(-1)!.trim()).toBe(
      "lowest D4 · highest B4 · peak B4 on chord 2 (F) · home G4 (the key's fifth) · in the air A4 (the colour)"
    );
    const flat = block(text, 'B · own · walk / long-short-short · moved up +3 · flat');
    expect(flat.at(-1)!.trim()).toMatch(
      /^lowest D4 · highest B4 · peak B4 on chord 2 \(F\) · home G4/
    );
  });

  it('a section line reads its type and its letters, or that it sings nothing', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    expect(
      block(text, 'sections')
        .slice(1)
        .map((line) => line.trim())
    ).toEqual(['0 verse · sings the verse: a a B']);
    const lines = text.split('\n');
    const second = lines.indexOf('sections', lines.indexOf('### Song 1 · chorus'));
    expect(lines.slice(second + 1, second + 4).map((line) => line.trim())).toEqual([
      '0 intro · sings nothing',
      '1 chorus · sings the chorus: a A',
      '2 verseOutro · sings nothing',
    ]);
  });

  it('a fault prints with its world, song and place; a clean sweep prints None.; the report ends with the tallies', () => {
    const clean = formatTuneSweep([fixtureWorld()]);
    expect(block(clean, '## Checks')).toEqual(['## Checks']);
    expect(clean.split('\n')[clean.split('\n').indexOf('## Checks') + 2]).toBe('None.');
    const world = fixtureWorld();
    Object.assign(world.songs[0].tunes[0].ideas.A.notes[0], { slots: 3 });
    const faulty = formatTuneSweep([world]);
    const lines = faulty.split('\n');
    expect(lines[lines.indexOf('## Checks') + 2]).toBe(
      '- fixture · song 0 · verse A · chord 0 · grid: E4 is 3 slots'
    );
    const tallies = faulty.lastIndexOf('## Tallies');
    expect(tallies).toBeGreaterThan(faulty.lastIndexOf('## Checks'));
    expect(faulty.slice(tallies + '## Tallies'.length)).not.toContain('## ');
    expect(faulty.slice(tallies)).toContain('1 check failed (grid 1)');
  });

  it('the tallies print their counts', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const tallies = text.slice(text.lastIndexOf('## Tallies')).split('\n');
    expect(tallies).toEqual(
      expect.arrayContaining([
        '1 worlds, 2 songs, 2 tunes, 4 ideas; no check failed.',
        'Families: sentence 1, answer 1, middle 0, halves 0.',
        'Forms by passes: 2: aA 1; 3: aaB 1.',
        'Cells drawn, busy: dotted 1, lilt 1, walk 1. Cells drawn, plain: long-short-short 3.',
        'Spans of ideas in semitones: 9: 3, 12: 1.',
        'Notes a chord: 1: 4, 2: 1, 3: 7, 4: 4.',
        'Flat ideas kept: 1.',
      ])
    );
  });
});

// ---- Pitch walk Task 18 ----

describe('Pitch walk Task 18: the between note struck from the sweep', () => {
  it('no check is between', () => {
    expect([...TUNE_CHECKS]).not.toContain('between');
    expect(tuneTallies([fixtureWorld()]).faults).not.toHaveProperty('between');
  });

  it('no line of the report, its section lines and its tallies included, says between, and the tallies have no between key', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    expect(text.split('\n').filter((line) => /between/i.test(line))).toEqual([]);
    expect(tuneTallies([fixtureWorld()])).not.toHaveProperty('between');
  });
});

// ---- Pitch walk Task 28 ----

/** A one-song world of `tunes` (each a type and a tune), read on the fixture's section. */
const worldOfTunes = (
  tunes: readonly (readonly ['verse' | 'chorus' | 'bridge', Tune])[]
): TuneSweepWorld => ({
  worldKey: 'fixture',
  songs: [
    {
      worldKey: 'fixture',
      songIndex: 0,
      place: 0,
      tunes: tunes.map(([type, tune]) => tuneRow(type, tune, FIXTURE_SECTION)),
      sections: [],
    },
  ],
});

/** A tune of `a` whose B is `a` again, its own figure: both ideas read alike. */
const twice = (a: Idea): Tune => ({ style: 'hymn', family: 'sentence', A: a, B: { ...a } });

/** The ideas' lines of a world: `text`'s lines from the first heading that starts `letter · `. */
const headingsOf = (text: string): string[] =>
  text.split('\n').filter((line) => /^[AB] · /.test(line));

describe('Pitch walk Task 28: the headings', () => {
  it('an idea names its two cells, its kind and the shift the notes make: A · dotted / long-short-short · moved up +3', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    expect(headingsOf(text)).toEqual([
      'A · dotted / long-short-short · moved up +3',
      'B · swap',
      'A · lilt / long-short-short · moved up +3',
      'B · own · walk / long-short-short · moved up +3 · flat',
    ]);
  });

  it('a swapped B is named swap alone (its cells and kind are A’s); an own-figure B names own, its cells and its kind', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const lines = text.split('\n');
    expect(lines).toContain('B · swap');
    expect(lines.filter((line) => line.startsWith('B · swap'))).toEqual(['B · swap']);
    expect(lines.filter((line) => line.startsWith('B · own'))).toEqual([
      'B · own · walk / long-short-short · moved up +3 · flat',
    ]);
  });

  it('low is named beside flat', () => {
    const own: Idea = { ...CHORUS_B, low: true };
    const text = formatTuneSweep([
      worldOfTunes([['chorus', { style: 'hymn', family: 'answer', A: CHORUS_A, B: own }]]),
    ]);
    expect(text.split('\n')).toContain(
      'B · own · walk / long-short-short · moved up +3 · flat · low'
    );
    const alone: Idea = { ...CHORUS_B, low: true };
    delete alone.flat;
    const low = formatTuneSweep([
      worldOfTunes([['chorus', { style: 'hymn', family: 'answer', A: CHORUS_A, B: alone }]]),
    ]);
    expect(low.split('\n')).toContain('B · own · walk / long-short-short · moved up +3 · low');
  });

  it('a falling idea reads its shift down, and again and inverted name no shift', () => {
    // E F E D on I, D E D on vi7 (a step lower), then from E three steps down on IV: B C B.
    const down = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'down',
      [
        [[2, 0], [3, 0], [2, 0], [1, 0]],
        [[3, 0], [4, 0], [3, 0]],
        [[3, -1], [4, 0], [3, -1]],
      ],
      LAND_A
    );
    const again: Idea = { ...IDEA_A, kind: 'again' };
    const inverted: Idea = { ...IDEA_A, kind: 'inverted' };
    const headings = headingsOf(
      formatTuneSweep([
        worldOfTunes([
          ['verse', twice(down)],
          ['chorus', twice(again)],
          ['bridge', twice(inverted)],
        ]),
      ])
    );
    expect(headings.filter((_, i) => i % 2 === 0)).toEqual([
      'A · dotted / long-short-short · moved down -3',
      'A · dotted / long-short-short · again',
      'A · dotted / long-short-short · inverted',
    ]);
    // A falling idea's shift is counted the way it goes: three steps, one of the odds' two sizes, not other.
    const falling = worldOfTunes([['verse', twice(down)]]);
    expect(tuneTallies([falling]).shifts).toEqual({ 3: 2 });
    expect(formatTuneSweep([falling]).split('\n')).toContain(
      'Shifts of moved ideas, in steps: 3 steps 2 (100.0 %, odds 80 %), 4 steps 0 (0.0 %, odds 20 %).'
    );
  });
});

describe('Pitch walk Task 28: the tallies', () => {
  const tallies = tuneTallies([fixtureWorld()]);

  it('the cells drawn, busy and plain, leave out a swapped B (its cells are A’s)', () => {
    expect(tallies.cells).toEqual({
      busy: { dotted: 1, lilt: 1, walk: 1 },
      plain: { 'long-short-short': 3 },
    });
  });

  it('the kinds drawn and B own and swap count the ideas that drew them', () => {
    expect(tallies.kinds).toEqual({ up: 3, down: 0, again: 0, inverted: 0 });
    expect(tallies.b).toEqual({ own: 1, swap: 1 });
  });

  it('moves are counted by kind in steps on the chord’s scale: steps, repeats, skips, wider', () => {
    expect(tallies.moves).toEqual({ step: 23, repeat: 0, skip: 4, wider: 0 });
  });

  it('the heard leap into the second phrase is the last note before to the first after, in steps and semitones', () => {
    expect(tallies.heardLeaps).toEqual({
      steps: { 3: 3, 4: 1 },
      semitones: { 5: 3, 7: 1 },
    });
  });

  it('the shifts are read off the figure’s first note, a swapped B left out', () => {
    expect(tallies.shifts).toEqual({ 3: 3 });
  });

  it('the shift is from the figure’s first note and the heard leap from the note before (they differ here)', () => {
    // The first phrase's last note is D, not the first note E: the heard leap to A is four steps, the shift three.
    const short = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'up',
      [
        [[2, 0], [1, 0], [2, 0], [3, 0]],
        [[4, 0], [3, 0]],
        [[2, 0], [1, 0], [3, 0]],
      ],
      LAND_A
    );
    const world = worldOfTunes([
      ['verse', { style: 'hymn', family: 'sentence', A: short, B: { ...short, swap: true } }],
    ]);
    const read = tuneTallies([world]);
    expect(read.shifts).toEqual({ 3: 1 });
    expect(read.heardLeaps.steps).toEqual({ 4: 2 });
    expect(formatTuneSweep([world]).split('\n')).toContain(
      'A · dotted / long-short-short · moved up +3'
    );
  });

  it('the variations are counted by which note moved; the fixture’s four all moved the last', () => {
    expect(tallies.variations).toEqual({ last: 4, inner: 0, highest: 0 });
  });

  it('an inner note moved is inner', () => {
    // The last statement is A F A where the figure plays A G A: the middle note one step down.
    const inner = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'up',
      [
        [[2, 0], [1, 0], [2, 0], [3, 0]],
        [[4, 0], [3, 0], [4, 0], [5, 0]],
        [[2, 0], [0, 0], [2, 0]],
      ],
      LAND_A
    );
    expect(tuneTallies([worldOfTunes([['verse', twice(inner)]])]).variations).toEqual({
      last: 0,
      inner: 2,
      highest: 0,
    });
  });

  it('an again idea moves its highest note up, whether that is the start or not, and its start is read as it was', () => {
    // E D E F, E D E, then on IV the figure E D E with its highest (the start, first of two) a step up: F D E.
    const same = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'again',
      [
        [[2, 0], [1, 0], [2, 0], [3, 0]],
        [[4, 0], [3, 0], [4, 0], [5, 0]],
        [[0, 0], [5, 0], [6, 0]],
      ],
      LAND_A
    );
    // F E F on IV (F is IV's core tone nearest E) with its first F a step up: G E F.
    const core = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'again',
      [
        [[2, 0], [1, 0], [2, 0], [3, 0]],
        [[4, 0], [3, 0], [4, 0], [5, 0]],
        [[1, 0], [6, 0], [0, 0]],
      ],
      LAND_A
    );
    const read = tuneTallies([
      worldOfTunes([
        ['verse', twice(same)],
        ['chorus', twice(core)],
      ]),
    ]);
    expect(read.againStarts).toEqual({ same: 2, core: 2, either: 0, other: 0 });
    expect(read.variations).toEqual({ last: 0, inner: 0, highest: 4 });
    expect(read.shifts).toEqual({});
  });

  it('an again start that is the same note and the core tone both is either; one that is neither is other', () => {
    // From C: C B C D on I, C B C on vi7; on IV the start C is its nearest note and its nearest core tone.
    const either = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'again',
      [
        [[0, 0], [6, -1], [0, 0], [1, 0]],
        [[2, 0], [1, -1], [2, 0]],
        [[4, 0], [3, -1], [4, 0]],
      ],
      LAND_A
    );
    // From E: the statement on IV starts on A, which is neither E nor F.
    const other = ideaOf(
      { busy: 'dotted', plain: 'long-short-short' },
      'again',
      [
        [[2, 0], [1, 0], [2, 0], [3, 0]],
        [[4, 0], [3, 0], [4, 0]],
        [[2, 0], [1, 0], [2, 0]],
      ],
      LAND_A
    );
    expect(tuneTallies([worldOfTunes([['verse', twice(either)]])]).againStarts).toEqual({
      same: 0,
      core: 0,
      either: 2,
      other: 0,
    });
    expect(tuneTallies([worldOfTunes([['verse', twice(other)]])]).againStarts).toEqual({
      same: 0,
      core: 0,
      either: 0,
      other: 2,
    });
  });

  it('the kinds drawn count down, again and inverted, and a swapped B draws none', () => {
    const swapOf = (a: Idea): Tune => ({ style: 'hymn', family: 'sentence', A: a, B: { ...a, swap: true } });
    const read = tuneTallies([
      worldOfTunes([
        ['verse', swapOf({ ...IDEA_A, kind: 'down' })],
        ['chorus', swapOf({ ...IDEA_A, kind: 'again' })],
        ['bridge', swapOf({ ...IDEA_A, kind: 'inverted' })],
      ]),
    ]);
    expect(read.kinds).toEqual({ up: 0, down: 1, again: 1, inverted: 1 });
    expect(read.b).toEqual({ own: 0, swap: 3 });
  });

  it('the spans are counted for the ideas and, over both ideas and every landing, for the tunes', () => {
    expect(tallies.spans).toEqual({ 9: 3, 12: 1 });
    // The verse tune is D4 to D5 (B's air landing), the chorus tune C4 to B4.
    expect(tallies.tuneSpans).toEqual({ 11: 1, 12: 1 });
  });

  it('B redraws count the own-figure Bs that redrew and their tries; low and flat are counted beside', () => {
    expect(tallies).toMatchObject({ redraws: { ideas: 0, of: 1, tries: 0 }, low: 0, flat: 1 });
    const kept: Idea = { ...CHORUS_B, low: true, redraws: 3 };
    // A's redraws and a swapped B are not B's.
    const a: Idea = { ...CHORUS_A, redraws: 2 };
    const read = tuneTallies([
      worldOfTunes([
        ['chorus', { style: 'hymn', family: 'answer', A: a, B: kept }],
        ['verse', FIXTURE_TUNE],
      ]),
    ]);
    expect(read).toMatchObject({ redraws: { ideas: 1, of: 1, tries: 3 }, low: 1, flat: 1 });
  });
});

describe('Pitch walk Task 28: the report', () => {
  const lines = formatTuneSweep([fixtureWorld()]).split('\n');

  it('prints each tally, each odds line as the casting lines are: kind n (p %, odds q %)', () => {
    expect(lines).toEqual(
      expect.arrayContaining([
        'Cells drawn, busy: dotted 1, lilt 1, walk 1. Cells drawn, plain: long-short-short 3.',
        'Kinds drawn: up 3 (100.0 %, odds 35 %), down 0 (0.0 %, odds 15 %), again 0 (0.0 %, odds 25 %), inverted 0 (0.0 %, odds 25 %).',
        'B drawn: own 1 (50.0 %, odds 60 %), swap 1 (50.0 %, odds 40 %).',
        'Moves inside statements: steps 23 (85.2 %), repeats 0 (0.0 %), skips 4 (14.8 %), wider 0 (0.0 %).',
        'Heard leaps into the second phrase, in steps: 3: 3, 4: 1. In semitones: 5: 3, 7: 1.',
        'Shifts of moved ideas, in steps: 3 steps 3 (100.0 %, odds 80 %), 4 steps 0 (0.0 %, odds 20 %).',
        'Again starts: same 0 (0.0 %, odds 50 %), core 0 (0.0 %, odds 50 %); the same note either way 0; other 0.',
        'Variations: last 4 (100.0 %, odds 50 %), inner 0 (0.0 %, odds 50 %); under again the highest note moved up 0.',
        'Spans of ideas in semitones: 9: 3, 12: 1.',
        'Spans of tunes in semitones: 11: 1, 12: 1.',
        'B redraws: 0 of 1 own-figure B ideas redrew, 0 tries in all.',
        'Flat ideas kept: 1.',
        'Low ideas kept: 0.',
      ])
    );
  });

  it('a shift of four steps is the fifth, and one of any other size is printed as other', () => {
    const moved = (third: Tones) =>
      ideaOf(
        { busy: 'dotted', plain: 'long-short-short' },
        'up',
        [
          [[2, 0], [1, 0], [2, 0], [3, 0]],
          [[4, 0], [3, 0], [4, 0], [5, 0]],
          third,
        ],
        LAND_A
      );
    // From E on IV: B is four steps up (E F G A B), G is two.
    const fifth = moved([[3, 0], [2, 0], [4, 0]]);
    const two = moved([[1, 0], [0, 0], [2, 0]]);
    const world = worldOfTunes([
      ['verse', { style: 'hymn', family: 'sentence', A: fifth, B: { ...fifth, swap: true } }],
      ['chorus', { style: 'hymn', family: 'sentence', A: two, B: { ...two, swap: true } }],
    ]);
    expect(formatTuneSweep([world]).split('\n')).toContain(
      'Shifts of moved ideas, in steps: 3 steps 0 (0.0 %, odds 80 %), 4 steps 1 (50.0 %, odds 20 %), other 1.'
    );
  });

  it('says nothing between', () => {
    expect(lines.filter((line) => /between/i.test(line))).toEqual([]);
  });
});

// ---- Task 44 ----

/** A roster of `free` robots with no company, then `companied` in company `c`. */
const rosterOf = (free: number, companied = 6): CastRobot[] => [
  ...Array.from({ length: free }, (_, i) => ({ id: `f${i}`, companyId: undefined })),
  ...Array.from({ length: companied }, (_, i) => ({ id: `c${i}`, companyId: 'c' })),
];

/** The first world of the grid with a song that drew `drawn` and has the sections `needs` (non-connector types);
 *  its key and the song's place in the setlist. */
const songThatDrew = (
  drawn: 'one' | 'two' | 'three',
  needs: readonly string[] = []
): { worldKey: string; songIndex: number } => {
  for (const { x, y } of SIM_SEED_COORDS) {
    const worldKey = `${x}:${y}`;
    for (let songIndex = 0; songIndex <= setlistSize(worldKey); songIndex++) {
      const song = songOf(worldKey, songIndex);
      if (
        castingOf(worldKey, songPlace(worldKey, songIndex), rosterOf(3)).drawn === drawn &&
        needs.every((type) => song.sections.some((s) => s.type === type && !s.connector))
      )
        return { worldKey, songIndex };
    }
  }
  throw new Error(`no song drew ${drawn}`);
};

describe('Task 44: the sweep’s casting columns', () => {
  describe('the rows', () => {
    it('with no roster handed in a song has no casting and a line has no singer: slice 1’s rows', () => {
      for (const song of tuneSweepWorld(KRYNDARA).songs) {
        expect(song.casting).toBeUndefined();
        for (const line of song.sections) {
          expect(line.singer).toBeUndefined();
          expect(line.out).toBeUndefined();
        }
      }
    });

    it('a song’s row holds its casting as drawn and as sung, and its added part, as castingOf reads the roster', () => {
      const roster = rosterOf(3);
      const world = tuneSweepWorld(KRYNDARA, undefined, roster);
      for (const song of world.songs) {
        const casting = castingOf(KRYNDARA, songPlace(KRYNDARA, song.songIndex), roster);
        expect(song.casting).toEqual({
          drawn: casting.drawn,
          kind: casting.kind,
          join: casting.join,
          cast: 3 - (casting.kind === 'one' ? 2 : casting.kind === 'two' ? 1 : 0),
        });
      }
    });

    it('two freelancers that drew three sing two: drawn three, kind two, two cast', () => {
      const { worldKey, songIndex } = songThatDrew('three');
      const row = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(2));
      expect(row.casting).toMatchObject({ drawn: 'three', kind: 'two', cast: 2 });
    });

    it('one freelancer sings every casting alone; none casts nobody', () => {
      const { worldKey, songIndex } = songThatDrew('three');
      expect(tuneSweepSong(worldKey, songIndex, undefined, rosterOf(1)).casting).toMatchObject({
        drawn: 'three',
        kind: 'one',
        cast: 1,
      });
      expect(tuneSweepSong(worldKey, songIndex, undefined, rosterOf(0)).casting).toMatchObject({
        drawn: 'three',
        kind: 'one',
        cast: 0,
      });
    });

    it('a roster is read for every world by the function the worlds are swept with', () => {
      const [first, second] = tuneSweepWorlds([KRYNDARA, '3:4'], undefined, (key) =>
        rosterOf(key === KRYNDARA ? 3 : 0)
      );
      expect(first.songs[0].casting?.cast).toBeGreaterThan(0);
      expect(second.songs[0].casting?.cast).toBe(0);
    });
  });

  describe('a section’s line', () => {
    it('under three: the verse is main’s, the chorus the chorus singer’s with main out, the bridge the bridge singer’s with main out', () => {
      const { worldKey, songIndex } = songThatDrew('three', ['verse', 'chorus', 'bridge']);
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(3));
      const lines = (type: string) =>
        song.sections.filter((line) => line.type === type && line.sings);
      for (const type of ['verse', 'chorus', 'bridge']) expect(lines(type).length).toBeGreaterThan(0);
      for (const line of lines('verse')) expect(line).toMatchObject({ singer: 'main', out: [] });
      for (const line of lines('chorus'))
        expect(line).toMatchObject({ singer: 'chorus', out: ['main'] });
      for (const line of lines('bridge'))
        expect(line).toMatchObject({ singer: 'bridge', out: ['main'] });
    });

    it('under one the main singer sings them all and nobody else is out', () => {
      const { worldKey, songIndex } = songThatDrew('one', ['verse', 'chorus']);
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(3));
      for (const line of song.sections.filter((l) => l.sings)) {
        expect(line.singer).toBe('main');
        expect(line.out).toEqual([]);
      }
    });

    it('a section that sings nothing has no singer, and each singer out is named', () => {
      const { worldKey, songIndex } = songThatDrew('two', ['chorus']);
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(3));
      const silent = song.sections.filter((line) => !line.sings);
      expect(silent.length).toBeGreaterThan(0);
      for (const line of silent) {
        expect(line.singer).toBeUndefined();
        expect(line.out).toContain('main');
      }
    });

    it('with no freelancer the lead sings a section that sings, and nobody is out', () => {
      const { worldKey, songIndex } = songThatDrew('three', ['verse']);
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(0));
      for (const line of song.sections) {
        expect(line.singer).toBe(line.sings ? 'lead' : undefined);
        expect(line.out).toEqual([]);
      }
    });
  });

  describe('the tallies and the report', () => {
    const drew = () => {
      const { worldKey, songIndex } = songThatDrew('three');
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(2));
      const world: TuneSweepWorld = { worldKey, songs: [song] };
      return { world, song };
    };

    it('a song that drew three over two freelancers counts once drawn three, once sung two, and once for its added part', () => {
      const { world, song } = drew();
      const { casting } = tuneTallies([world]);
      expect(casting.drawn).toEqual({ one: 0, two: 0, three: 1 });
      expect(casting.sung).toEqual({ one: 0, two: 1, three: 0 });
      expect(casting.nobody).toBe(0);
      expect(casting.joins).toEqual({
        none: song.casting!.join === 'none' ? 1 : 0,
        harmony: song.casting!.join === 'harmony' ? 1 : 0,
        counter: song.casting!.join === 'counter' ? 1 : 0,
      });
    });

    it('a song with nobody cast counts as nobody, not as one', () => {
      const { worldKey, songIndex } = songThatDrew('two');
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(0));
      const { casting } = tuneTallies([{ worldKey, songs: [song] }]);
      expect(casting.drawn.two).toBe(1);
      expect(casting.sung).toEqual({ one: 0, two: 0, three: 0 });
      expect(casting.nobody).toBe(1);
    });

    it('a sweep with no roster tallies no casting and prints none', () => {
      const world = fixtureWorld();
      const { casting } = tuneTallies([world]);
      expect(casting.drawn).toEqual({ one: 0, two: 0, three: 0 });
      expect(casting.nobody).toBe(0);
      const text = formatTuneSweep([world]);
      expect(text).not.toContain('casting');
      expect(text).not.toContain('Casting');
    });

    it('the song’s line reads `two (drawn three)`; a casting drawn as sung reads plain; nobody reads nobody', () => {
      const { world, song } = drew();
      const lines = formatTuneSweep([world]).split('\n');
      expect(lines).toContain(`casting two (drawn three) · added part ${song.casting!.join}`);
      const one = songThatDrew('one');
      const plain = tuneSweepSong(one.worldKey, one.songIndex, undefined, rosterOf(3));
      expect(formatTuneSweep([{ worldKey: one.worldKey, songs: [plain] }]).split('\n')).toContain(
        `casting one · added part ${plain.casting!.join}`
      );
      const none = tuneSweepSong(one.worldKey, one.songIndex, undefined, rosterOf(0));
      expect(formatTuneSweep([{ worldKey: one.worldKey, songs: [none] }]).split('\n')).toContain(
        `casting nobody (drawn one) · added part ${none.casting!.join}`
      );
    });

    it('a section’s line names who sings it and who else is out', () => {
      const { worldKey, songIndex } = songThatDrew('three', ['verse', 'chorus']);
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(3));
      const text = formatTuneSweep([{ worldKey, songs: [song] }]);
      const lines = text.split('\n');
      const sections = lines.slice(
        lines.indexOf('sections') + 1,
        lines.indexOf('', lines.indexOf('sections'))
      );
      const chorus = song.sections.findIndex((l) => l.type === 'chorus' && l.sings);
      const verse = song.sections.findIndex((l) => l.type === 'verse' && l.sings);
      expect(sections[chorus]).toMatch(/ · sung by chorus · main out$/);
      expect(sections[verse]).toMatch(/ · sung by main$/);
    });

    it('a line that sings a tune with no singer laid reads nobody, not a blank', () => {
      const { worldKey, songIndex } = songThatDrew('one', ['verse']);
      const song = tuneSweepSong(worldKey, songIndex, undefined, rosterOf(3));
      const at = song.sections.findIndex((line) => line.sings);
      const sections = song.sections.map((line, i) => (i === at ? { ...line, singer: 'nobody' as const } : line));
      const text = formatTuneSweep([{ worldKey, songs: [{ ...song, sections }] }]);
      expect(text.split('\n').filter((line) => line.endsWith(' · sung by nobody'))).toHaveLength(1);
    });

    it('the tallies print the drawn shares beside the odds, the sung counts and the added parts', () => {
      const { world } = drew();
      const text = formatTuneSweep([world]);
      const tallies = text.slice(text.lastIndexOf('## Tallies')).split('\n');
      expect(tallies).toContain(
        'Castings drawn: one 0 (0.0 %, odds 25 %), two 0 (0.0 %, odds 40 %), three 1 (100.0 %, odds 35 %).'
      );
      expect(tallies).toContain('Castings as sung: one 0, two 1, three 0, nobody 0.');
      expect(tallies.find((line) => line.startsWith('Added parts drawn: none '))).toMatch(
        /^Added parts drawn: none \d \([\d.]+ %, odds 35 %\), harmony \d \([\d.]+ %, odds 40 %\), counter \d \([\d.]+ %, odds 25 %\)\.$/
      );
    });
  });
});

// ---- Task 63 ----

/** Song `songIndex` of `worldKey` laid as the form lays it, stepped from the world's opener at the sweep's tempo on
 *  `roster`: the way the sweep's rows are meant to read it, here by the rating of each pass's first bar. */
const laidSections = (worldKey: string, songIndex: number, roster: readonly CastRobot[]): LaidSection[] => {
  const env = { bpm: SWEEP_BPM, worldKey };
  const laid: LaidSection[] = [];
  let now = openSong(0, env, roster);
  while (now.songIndex <= songIndex) {
    if (now.songIndex === songIndex) laid.push(now.section);
    now = stepSong(now, now.section.start + now.section.bars, env, roster);
  }
  return laid;
};

/** The passes of a chorus, counted from 0, whose first bar rates FULLER_FROM_RATING or over. */
const fullerOf = (song: Song, laid: LaidSection): number[] => {
  const section = song.sections[laid.index];
  const passBars = section.chords.length * laid.hold;
  return Array.from({ length: laid.bars / passBars }, (_, pass) => pass).filter(
    (pass) => ratingAt(laid, laid.start + pass * passBars)! >= FULLER_FROM_RATING
  );
};

/** A chorus line with `fuller` passes of `of`, on a hand-made song row: the tallies and the report read these. */
const chorusLine = (index: number, fuller?: TuneSweepSection['fuller']): TuneSweepSection => ({
  index,
  type: 'chorus',
  ...(fuller ? { fuller } : {}),
});

describe('Task 63: the fuller passes', () => {
  describe('the rows', () => {
    it('with no roster handed in no line has a fuller row: the sweep lays nothing', () => {
      for (const song of tuneSweepWorld(KRYNDARA).songs)
        for (const line of song.sections) expect(line.fuller).toBeUndefined();
    });

    it('a chorus line holds its passes, which of them are fuller (counted from 0) as the rating of each pass’s first bar says, and no other line holds one', () => {
      const roster = rosterOf(3);
      let choruses = 0;
      let withFuller = 0;
      let without = 0;
      for (const { x, y } of SIM_SEED_COORDS.slice(0, 6)) {
        const worldKey = `${x}:${y}`;
        for (const row of tuneSweepWorld(worldKey, undefined, roster).songs) {
          const song = songOf(worldKey, row.songIndex);
          const laid = laidSections(worldKey, row.songIndex, roster);
          for (const line of row.sections) {
            const section = song.sections[line.index];
            if (section.type !== 'chorus') {
              expect(line.fuller, `${worldKey} song ${row.songIndex} ${section.type}`).toBeUndefined();
              continue;
            }
            const passBars = section.chords.length * laid[line.index].hold;
            const fuller = fullerOf(song, laid[line.index]);
            expect(line.fuller, `${worldKey} song ${row.songIndex} section ${line.index}`).toMatchObject({
              of: laid[line.index].bars / passBars,
              passes: fuller,
            });
            choruses++;
            if (fuller.length > 0) withFuller++;
            else without++;
          }
        }
      }
      // The case is not empty either way: some choruses have a fuller pass and some have none.
      expect(choruses).toBeGreaterThan(0);
      expect(withFuller).toBeGreaterThan(0);
      expect(without).toBeGreaterThan(0);
    });

    it('the part a chorus adds is the song’s drawn part when two or more sing it, and none when one voice or nobody does', () => {
      const { worldKey, songIndex } = songThatDrew('three', ['chorus']);
      const join = castingOf(worldKey, songPlace(worldKey, songIndex), rosterOf(3)).join;
      const partsFor = (free: number) =>
        tuneSweepSong(worldKey, songIndex, undefined, rosterOf(free)).sections.flatMap((line) =>
          line.fuller ? [line.fuller.part] : []
        );
      expect(partsFor(3).length).toBeGreaterThan(0);
      expect(new Set(partsFor(3))).toEqual(new Set([join]));
      expect(new Set(partsFor(2))).toEqual(new Set([join]));
      expect(new Set(partsFor(1))).toEqual(new Set(['none']));
      expect(new Set(partsFor(0))).toEqual(new Set(['none']));
    });
  });

  describe('the tallies and the report', () => {
    const song = (sections: TuneSweepSection[]): TuneSweepSong => ({
      worldKey: 'w',
      songIndex: 0,
      place: 0,
      tunes: [],
      sections,
    });
    const world = (...songs: TuneSweepSong[]): TuneSweepWorld => ({ worldKey: 'w', songs });

    it('the tallies count the choruses, the choruses with a fuller pass, the fuller passes and the passes', () => {
      const tallies = tuneTallies([
        world(
          song([
            chorusLine(1, { of: 4, passes: [2, 3], part: 'harmony' }),
            chorusLine(3, { of: 3, passes: [], part: 'harmony' }),
          ]),
          song([chorusLine(1, { of: 2, passes: [1], part: 'none' }), chorusLine(2)]),
          song([chorusLine(1, { of: 5, passes: [2, 3, 4], part: 'counter' }), chorusLine(3, { of: 3, passes: [], part: 'counter' })])
        ),
      ]);
      // Of the fuller passes, those whose song adds a harmony: the first chorus's two. The second has none, the third adds
      // none; the last song's three carry a counter-melody.
      expect(tallies.fuller).toEqual({
        choruses: 5,
        withFuller: 3,
        fuller: 6,
        passes: 17,
        withHarmony: 1,
        harmony: 2,
        withCounter: 1,
        counter: 3,
      });
    });

    it('a sweep with no roster tallies no fuller passes and prints none', () => {
      const text = formatTuneSweep([tuneSweepWorld(KRYNDARA)]);
      expect(tuneTallies([tuneSweepWorld(KRYNDARA)]).fuller).toEqual({
        choruses: 0,
        withFuller: 0,
        fuller: 0,
        passes: 0,
        withHarmony: 0,
        harmony: 0,
        withCounter: 0,
        counter: 0,
      });
      expect(text.slice(text.lastIndexOf('## Tallies'))).not.toContain('Fuller passes');
      expect(text).not.toContain('fuller pass');
    });

    it('the tallies print the choruses with a fuller pass as a share, and the passes', () => {
      const text = formatTuneSweep([
        world(
          song([
            chorusLine(1, { of: 4, passes: [2, 3], part: 'harmony' }),
            chorusLine(3, { of: 3, passes: [], part: 'harmony' }),
          ]),
          song([chorusLine(1, { of: 2, passes: [1], part: 'none' })]),
          song([chorusLine(1, { of: 5, passes: [2, 3, 4], part: 'counter' }), chorusLine(3, { of: 3, passes: [], part: 'counter' })])
        ),
      ]);
      expect(text.slice(text.lastIndexOf('## Tallies')).split('\n')).toContain(
        `Fuller passes, laid at ${SWEEP_BPM} BPM: 3 of 5 choruses have one (60.0 %); 6 of 17 chorus passes are fuller.`
      );
      expect(text.slice(text.lastIndexOf('## Tallies')).split('\n')).toContain(
        'Fuller passes that carry a harmony: 2 of the 6 fuller passes, in 1 of 5 choruses (20.0 %).'
      );
      expect(text.slice(text.lastIndexOf('## Tallies')).split('\n')).toContain(
        'Fuller passes that carry a counter-melody: 3 of the 6 fuller passes, in 1 of 5 choruses (20.0 %).'
      );
    });

    it('a chorus’s line names its fuller passes, counted from 1, and the part its song adds; one with none says nothing', () => {
      const lines = (section: TuneSweepSection) => {
        const text = formatTuneSweep([world(song([section]))]);
        return text.split('\n').find((line) => line.startsWith('  0 chorus'))!;
      };
      expect(lines(chorusLine(0, { of: 4, passes: [2, 3], part: 'harmony' }))).toBe(
        '  0 chorus · sings nothing · fuller passes 3, 4 of 4 · harmony'
      );
      expect(lines(chorusLine(0, { of: 3, passes: [1], part: 'none' }))).toBe(
        '  0 chorus · sings nothing · fuller pass 2 of 3 · none'
      );
      expect(lines(chorusLine(0, { of: 3, passes: [], part: 'harmony' }))).toBe(
        '  0 chorus · sings nothing'
      );
    });

    it('the fuller passes come before who sings the line', () => {
      const line: TuneSweepSection = {
        ...chorusLine(0, { of: 4, passes: [2, 3], part: 'harmony' }),
        singer: 'chorus',
        out: ['main'],
      };
      const text = formatTuneSweep([world(song([line]))]);
      expect(text.split('\n')).toContain(
        '  0 chorus · sings nothing · fuller passes 3, 4 of 4 · harmony · sung by chorus · main out'
      );
    });
  });
});

// ---- Task 11: the reserved slots and the unsung notes (THE_PITCH_WALK §1.9) ----

/** The fixture section's chords at `colours`, each edited by `edit` before the section is read. */
const sectionEdited = (edit: (chords: BuiltChord[]) => void, colours: 1 | 2 = 2): TuneSection => {
  const chords = chordsFor(FIXTURE_WRITTEN, colours);
  edit(chords);
  return { written: FIXTURE_WRITTEN, chords, colours };
};
const notesOf = (spelt: string) => spelt.split(' ') as BuiltChord['notes'];

describe('Task 11: the reserved slots and the unsung notes', () => {
  it('a chord with two reserved slots reads a count of 2 for it (the Proof)', () => {
    const section = sectionEdited((c) => {
      c[0].reserved = [5, 6];
    });
    expect(sectionRead(FIXTURE_SUNG, section).reserved.byChord[0]).toBe(2);
  });

  it('a chord with none, one or two reserved slots counts 0, 1 and 2', () => {
    const section = sectionEdited((c) => {
      c[1].reserved = [5];
      c[2].reserved = [5, 6];
    });
    expect(sectionRead(FIXTURE_SUNG, section).reserved.byChord).toEqual([0, 1, 2, 0]);
  });

  it('a chord with two reserved notes that rub the chord (each against its other notes) counts once', () => {
    // F (slot 5) rubs E (slot 4), B (slot 6) rubs C (slot 7); the pair does not rub each other, so a pair-only read finds none.
    const rubbing = notesOf('C E G C E F B C');
    const section = sectionEdited((c) => {
      c[0].notes = rubbing;
      c[0].reserved = [5, 6, 7];
      c[2].notes = rubbing;
      c[2].reserved = [5, 6];
    });
    expect(sectionRead(FIXTURE_SUNG, section).reserved.twoRubs).toBe(2);
  });

  it('a chord with one reserved note that rubs is not counted: it takes two', () => {
    // F (slot 5) rubs E (slot 4); D (slot 6) rubs nothing in C E G C E F D C.
    const section = sectionEdited((c) => {
      c[0].notes = notesOf('C E G C E F D C');
      c[0].reserved = [5, 6];
    });
    expect(sectionRead(FIXTURE_SUNG, section).reserved.twoRubs).toBe(0);
  });

  it('two reserved notes that rub nothing in their chord are not counted as a rub', () => {
    const quiet = sectionEdited((c) => {
      c[0].notes = notesOf('C E G C E G D A');
      c[0].reserved = [5, 6];
    });
    expect(sectionRead(FIXTURE_SUNG, quiet).reserved.twoRubs).toBe(0);
  });

  it('a reserved note that is the second colour counts at one colour, not at two', () => {
    // The recipe's second colour at one colour is the note a chord at one colour leaves out of its front.
    const second = plainName(frontPcs('I', 'C', 2)[4], 'C');
    const at = (colours: 1 | 2) =>
      sectionRead(
        FIXTURE_SUNG,
        sectionEdited(
          (c) => {
            c[0].notes = notesOf(`C E G C E G ${second} G`);
            c[0].reserved = [5, 6];
          },
          colours
        )
      ).reserved.secondColour;
    expect(at(1)).toBe(1);
    expect(at(2)).toBe(0);
  });

  it('the tallies sum the reserved counts of the sung sections only, and the unsung lists of every line', () => {
    // I's E taken out of its eight: A's two E4s on I and the swapped B's two go unsung (four).
    const lacking = sectionEdited((c) => {
      c[0].notes = c[0].notes.map((note) => (note === 'E' ? 'F' : note)) as BuiltChord['notes'];
    });
    const world: TuneSweepWorld = {
      worldKey: 'fixture',
      songs: [
        readSong(sectionEdited((c) => {
          c[1].reserved = [5];
        })),
        { ...readSong(lacking), songIndex: 1, place: 1 },
        { worldKey: 'fixture', songIndex: 2, place: 2, tunes: [], sections: [{ index: 0, type: 'intro' }] },
      ],
    };
    const { reserved, unsung } = tuneTallies([world]);
    expect(reserved).toEqual({ byCount: { 0: 7, 1: 1, 2: 0, 3: 0 }, slots: 1, of: 24, twoRubs: 0, secondColour: 0 });
    expect(unsung).toBe(4);
  });

  it('the report prints the reserved line and the unsung line, the share against the back slots of the sung sections', () => {
    const world: TuneSweepWorld = {
      worldKey: 'fixture',
      songs: [readSong(sectionEdited((c) => { c[1].reserved = [5]; }))],
    };
    const text = formatTuneSweep([world]).split('\n');
    expect(text).toContain(
      'Reserved slots by chord (0: 3, 1: 1, 2: 0, 3: 0); 1 of 12 back slots in sung sections (8.3 %); chords with two reserved rubs 0; second colours at one colour 0.'
    );
    expect(text).toContain('Unsung written notes: 0.');
  });
});

// ---- Groundwork Task 9 ----

/** `tune` as written in the made-up style: the same notes, another style's id. */
const madeUp = (tune: Tune): Tune => ({ ...tune, style: MADE_UP });
/** A check's faults as idea, chord and detail, for short expectations. */
const placesOf = (song: TuneSweepSong, check: string) =>
  faultsOf(song, check).map((fault) => [fault.idea, fault.chord, fault.detail]);

describe("Groundwork Task 9: the sweep reads the tune's own style", () => {
  it("a tune's row carries its style", () => {
    expect(tuneRow('verse', FIXTURE_TUNE, FIXTURE_SECTION).style).toBe('hymn');
    expect(tuneRow('verse', madeUp(FIXTURE_TUNE), FIXTURE_SECTION).style).toBe(MADE_UP);
  });

  it("breath: a half close of the made-up style's 8 slots finds the notes Hymn's 4 leave alone", () => {
    expect(faultsOf(songWith(FIXTURE_TUNE), 'breath')).toEqual([]);
    // On vi7, the first phrase's last chord: A's E from slot 8 and B's D from slot 8, both ending on slot 12.
    expect(placesOf(songWith(madeUp(FIXTURE_TUNE)), 'breath')).toEqual([
      ['A', 1, 'E4 sounds in the half close'],
      ['B', 1, 'D4 sounds in the half close'],
    ]);
  });

  it("window: the made-up style's window, 9 ahead, leaves out the swapped B's air landing that Hymn's 15 holds", () => {
    expect(faultsOf(songWith(FIXTURE_TUNE), 'window')).toEqual([]);
    // From E4, A's first note: D5 is ten semitones up.
    expect(placesOf(songWith(madeUp(FIXTURE_TUNE)), 'window')).toEqual([
      ['B', 3, 'D5 is outside the window'],
    ]);
  });

  it("window: an own-figure A keeps the made-up style's headroom of 3 under its top, not Hymn's 2", () => {
    expect(faultsOf(songWith(CHORUS_TUNE), 'window')).toEqual([]);
    // From D4, A's first note, the top is 9 up less 3: A4, seven up, is over it, on IV and as the air landing.
    expect(placesOf(songWith(madeUp(CHORUS_TUNE)), 'window')).toEqual([
      ['A', 2, 'A4 is over the headroom an own-figure A keeps'],
      ['A', 3, 'A4 is over the headroom an own-figure A keeps'],
    ]);
  });

  it("step: a moved idea's shift is read against the made-up style's 5 or 6 steps, not Hymn's 3 or 4", () => {
    expect(faultsOf(songWith(FIXTURE_TUNE), 'step')).toEqual([]);
    // Both ideas shift three steps into IV: no step of one note mends that to five or six.
    expect(placesOf(songWith(madeUp(FIXTURE_TUNE)), 'step')).toEqual([
      ['A', 2, "A4 starts 3 steps from the figure's first note, not 5 or 6"],
      ['B', 2, "A4 starts 3 steps from the figure's first note, not 5 or 6"],
    ]);
  });

  it("the report prints each drawn share against the made-up style's odds and its shift sizes", () => {
    const lines = formatTuneSweep([
      worldOfTunes([
        ['verse', madeUp(FIXTURE_TUNE)],
        ['chorus', madeUp(CHORUS_TUNE)],
      ]),
    ]).split('\n');
    // The counts are Hymn's fixture's but for the variations: a variation is read through `step`, and a shift of three
    // mended by one step is none of the made-up style's five or six, so no last statement reads as varied.
    expect(lines).toEqual(
      expect.arrayContaining([
        'Kinds drawn: up 3 (100.0 %, odds 10 %), down 0 (0.0 %, odds 20 %), again 0 (0.0 %, odds 30 %), inverted 0 (0.0 %, odds 40 %).',
        'B drawn: own 1 (50.0 %, odds 30 %), swap 1 (50.0 %, odds 70 %).',
        'Shifts of moved ideas, in steps: 5 steps 0 (0.0 %, odds 60 %), 6 steps 0 (0.0 %, odds 40 %), other 3.',
        'Again starts: same 0 (0.0 %, odds 90 %), core 0 (0.0 %, odds 10 %); the same note either way 0; other 0.',
        'Variations: last 0 (0.0 %, odds 80 %), inner 0 (0.0 %, odds 20 %); under again the highest note moved up 0.',
      ])
    );
  });

  it("the report's odds are the first tune's style's", () => {
    const kinds = (first: Tune, second: Tune) =>
      formatTuneSweep([worldOfTunes([['verse', first], ['chorus', second]])])
        .split('\n')
        .find((line) => line.startsWith('Kinds drawn: '));
    expect(kinds(FIXTURE_TUNE, madeUp(CHORUS_TUNE))).toContain('down 0 (0.0 %, odds 15 %)');
    expect(kinds(madeUp(FIXTURE_TUNE), CHORUS_TUNE)).toContain('down 0 (0.0 %, odds 20 %)');
  });
});

// ---- Groundwork Task 21: the sweep's own recount reads the lengths (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.6) ----

describe("Groundwork Task 21: the sweep's recount reads a long chord", () => {
  const THREE = written('F', 'IV V vi7');
  /** Its first chord two holds long: a pass is four holds. Nothing in the app writes a length yet. */
  const LONG: Written = { ...THREE, lengths: [2, 1, 1] };
  const section: TuneSection = { written: LONG, chords: chordsFor(THREE, 2), colours: 2 };
  const sung = {
    type: 'chorus' as const,
    tune: writeTune(THREE, TUNE_STYLES.hymn, 'fixture:long'),
    form: 'aaB',
    style: TUNE_STYLES.hymn,
  };
  /** Every bar of a pass of LONG at `hold`, laid out by hand: its chord, and the bar inside it from the chord's first. */
  const layout = (hold: number) =>
    LONG.lengths!.flatMap((length, chord) =>
      Array.from({ length: length * hold }, (_, bar) => ({ chord, bar }))
    );
  /** A heard note's name without its octave. */
  const nameOf = (heard: string) => heard.replace(/-?\d+$/, '');

  it('a pass is four holds: form.length × 4 × hold bars, each its chord and the events tuneBarOn plays on it', () => {
    const read = sectionRead(sung, section);
    expect(read.holds.map((h) => h.hold)).toEqual([1, 2, 4]);
    let events = 0;
    for (const { hold, bars } of read.holds) {
      const perPass = 4 * hold;
      expect(bars, `hold ${hold}`).toHaveLength(sung.form.length * perPass);
      // The long chord's first bar sings, so a second hold that replayed it would show.
      expect(bars[0].events.length, `hold ${hold}`).toBeGreaterThan(0);
      bars.forEach((bar, b) => {
        const where = `hold ${hold}, bar ${b}`;
        const { chord } = layout(hold)[b % perPass];
        const pass = Math.floor(b / perPass);
        expect(bar, where).toMatchObject({ bar: b, pass, letter: sung.form[pass], chord });
        const played = tuneBarOn(sung, section, { start: 0, hold }, b);
        expect(
          bar.events.map(({ startStep, sixteenths, noteIndex, octave }) => ({
            startStep,
            sixteenths,
            noteIndex,
            octave,
          })),
          where
        ).toEqual(
          played.map(({ startStep, sixteenths, noteIndex, octave }) => ({
            startStep,
            sixteenths,
            noteIndex,
            octave,
          }))
        );
        // Each event heard on its own chord, beside a written note of it.
        for (const e of bar.events) {
          expect(nameOf(e.heard), where).toBe(section.chords[chord].notes[e.noteIndex]);
          expect(e.written, where).toBeDefined();
        }
        events += bar.events.length;
      });
    }
    // The section sings, so a bar filed under the wrong chord would show.
    expect(events).toBeGreaterThan(0);
  });
});
