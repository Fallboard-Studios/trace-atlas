import { describe, expect, it } from 'vitest';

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
import { TUNE_FORMS } from '../data/tuneTables';
import type { KeyName } from '../data/chordRoles';
import { castingOf, sectionTune, songTunes, tuneBarOn } from '../engine/songSingers';
import { openSong, setlistSize, songOf, songPlace, stepSong } from '../engine/songForm';
import { ratingAt } from '../engine/songMap';
import { FULLER_FROM_RATING } from '../constants';
import { SWEEP_BPM } from './chordSweep';
import type { CastRobot } from '../engine/songForm';
import { chordOf } from '../engine/songWalks';
import { ideaOnChords } from '../engine/tuneBars';
import type { TuneSection } from '../engine/tuneBars';
import { frontPcs, plainName } from '../engine/harmonySystem';
import type { Idea, Tune, TuneNote } from '../engine/tuneMaker';
import type { BuiltChord, LaidSection, Song, SongSection, Written } from '../types/song';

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
const between = (chord: number, slot: number): TuneNote => ({
  chord,
  slot,
  slots: 2,
  between: true,
});

/**
 * Idea A in the cell `dotted` (6 2 4 4) on C: I vi7 IV V, by the rules. The figure E G E D on I; the figure again on
 * vi7 from E, its E giving its last two slots to a between note, its last note dropped by the half close; the climb on
 * IV, G A C A. Its landings on V from A (9), its window from E (4): home G4 (the key's fifth), in the air A4 (V's ninth).
 * Heights in the tune's frame: C0 = 0.
 */
const IDEA_A: Idea = {
  cell: 'dotted',
  notes: [
    at(0, 0, 6, 2, 0), // E 4
    at(0, 6, 2, 4, 0), // G 7
    at(0, 8, 4, 2, 0), // E 4
    at(0, 12, 4, 1, 0), // D 2 (C's ninth)
    at(1, 0, 4, 4, 0), // E 4 (Am7's fifth)
    between(1, 4),
    at(1, 6, 2, 6, 0), // G 7 (Am7's seventh)
    at(1, 8, 4, 4, 0), // E 4
    at(2, 0, 6, 1, 0), // G 7 (F's ninth)
    at(2, 6, 2, 2, 0), // A 9 (F's third)
    at(2, 8, 4, 4, 1), // C 12 (F's fifth)
    at(2, 12, 4, 2, 0), // A 9
  ],
  landing: { home: at(3, 0, 8, 0, 0), air: at(3, 0, 8, 1, 0) }, // G 7; A 9
};

/** Idea B in `walk` from C (two rungs over E), climbing on vi7 and IV: its peak C 24, over A's C 12. Its landings on V
 *  from A (21), its window from C (12): home G 19, in the air A 21. */
const IDEA_B: Idea = {
  cell: 'walk',
  notes: [
    at(0, 0, 4, 0, 1), // C 12
    at(0, 4, 4, 1, 1), // D 14
    at(0, 8, 4, 2, 1), // E 16
    at(0, 12, 4, 1, 1), // D 14
    at(1, 0, 4, 2, 1), // C 12 (Am7's third)
    at(1, 4, 4, 4, 1), // E 16
    at(1, 8, 4, 6, 1), // G 19
    at(2, 0, 4, 2, 1), // A 21
    at(2, 4, 4, 4, 2), // C 24
    at(2, 8, 4, 2, 1), // A 21
    at(2, 12, 4, 4, 2), // C 24
  ],
  landing: { home: at(3, 0, 8, 0, 1), air: at(3, 0, 8, 1, 1) }, // G 19; A 21
};

const FIXTURE_TUNE: Tune = { family: 'sentence', A: IDEA_A, B: IDEA_B };

/** A position as the report prints it, for short expectations: a note `E4`, a between note `[F#4]` or `[]`, a held
 *  position `–`, a rest `.`. */
const shown = (position: TunePosition): string => {
  switch (position.kind) {
    case 'note':
      return position.note;
    case 'between':
      return `[${position.heard ?? ''}]`;
    case 'held':
      return '–';
    case 'rest':
      return '.';
  }
};
const shownChords = (idea: TuneSweepIdea) =>
  idea.chords.map((chord) => chord.positions.map(shown).join(' '));

/** The kind of each of a chord's eight positions as an idea's paper says, worked out here: a note or a between note
 *  on its first slot's position, held on the rest of its slots, a rest where nothing is written. The home landing on
 *  the last chord. */
const kindsOnPaper = (idea: Idea, chords: number): string[][] => {
  const kinds = Array.from({ length: chords }, () => Array.from({ length: 8 }, () => 'rest'));
  for (const note of [...idea.notes, idea.landing.home]) {
    kinds[note.chord][note.slot / 2] = note.between ? 'between' : 'note';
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
      expect(row.ideas.A.cell).toBe('dotted');
      expect(row.ideas.B.cell).toBe('walk');
    });

    it('reads idea A chord by chord, eight positions a chord, A first note in octave 4', () => {
      const heard = ideaOnChords(FIXTURE_TUNE, 'A', FIXTURE_SECTION).find((note) => note.between);
      const fill = heard
        ? `[${FIXTURE_SECTION.chords[1].notes[heard.noteIndex]}${heard.octave + 4}]`
        : '[]';
      expect(row.ideas.A.chords.map((chord) => chord.name)).toEqual(
        FIXTURE_SECTION.chords.map((chord) => chord.name)
      );
      expect(shownChords(row.ideas.A)).toEqual([
        'E4 – – G4 E4 – D4 –',
        `E4 – ${fill} G4 E4 – . .`,
        'G4 – – A4 C5 – A4 –',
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

    it('a between note is marked and carries the note the section gives it, or none', () => {
      const mark = row.ideas.A.notes.find((note) => note.between);
      const heard = ideaOnChords(FIXTURE_TUNE, 'A', FIXTURE_SECTION).find((note) => note.between);
      expect(mark).toMatchObject({ chord: 1, slot: 4, slots: 2 });
      expect(mark?.between?.heard).toBe(
        heard ? `${FIXTURE_SECTION.chords[1].notes[heard.noteIndex]}${heard.octave + 4}` : null
      );
      expect(mark?.note).toBeUndefined();
    });

    it('a chord with no note between its neighbours carries none', () => {
      // On I, nothing lies strictly between D (2) and E (4).
      const plain = { written: FIXTURE_WRITTEN, chords: chordsFor(FIXTURE_WRITTEN, 2), colours: 2 as const };
      const idea: Idea = {
        ...IDEA_A,
        notes: [at(0, 0, 4, 1, 0), between(0, 4), at(0, 6, 2, 2, 0)],
      };
      const tune = { ...FIXTURE_TUNE, A: idea };
      expect(plain.chords[0].notes.some((note) => ['Eb', 'D#'].includes(note))).toBe(false);
      expect(tuneRow('verse', tune, plain).ideas.A.notes[1].between).toEqual({ heard: null });
    });

    it('a note is named as its chord spells it, with its octave and its height over C0', () => {
      const flat = written('Bb', 'I IV V I');
      const section = { written: flat, chords: chordsFor(flat, 2), colours: 2 as const };
      const idea: Idea = { cell: 'walk', notes: [at(0, 0, 16, 0, 0)], landing: IDEA_A.landing };
      const note = tuneRow('verse', { ...FIXTURE_TUNE, A: idea, B: idea }, section).ideas.A
        .notes[0];
      expect(note).toMatchObject({ note: 'Bb4', height: 58 });

      // II7 in C spells its third F#, where C's plain names are flats.
      const sharp = written('C', 'II7 V I I');
      const third: Idea = { cell: 'walk', notes: [at(0, 0, 16, 2, 0)], landing: IDEA_A.landing };
      const onII7 = tuneRow(
        'verse',
        { ...FIXTURE_TUNE, A: third, B: third },
        { written: sharp, chords: chordsFor(sharp, 2), colours: 2 as const }
      ).ideas.A.notes[0];
      expect(onII7).toMatchObject({ note: 'F#4', height: 54 });
    });

    it('its lowest note, highest note and span agree with its positions and landings', () => {
      expect(row.ideas.A).toMatchObject({ lowest: 'D4', highest: 'C5', span: 10 });
      expect(row.ideas.B).toMatchObject({ lowest: 'C5', highest: 'C6', span: 12 });
    });

    it('a landing past the notes is the lowest or the highest note', () => {
      const high = { ...IDEA_A, landing: { home: IDEA_A.landing.home, air: at(3, 0, 8, 1, 1) } }; // A 21
      const low = { ...IDEA_A, landing: { home: at(3, 0, 8, 0, -1), air: IDEA_A.landing.air } }; // G -5
      const rowOf = (idea: Idea) =>
        tuneRow('verse', { ...FIXTURE_TUNE, A: idea }, FIXTURE_SECTION).ideas.A;
      expect(rowOf(high)).toMatchObject({ lowest: 'D4', highest: 'A5', span: 19 });
      expect(rowOf(low)).toMatchObject({ lowest: 'G3', highest: 'C5', span: 17 });
    });

    it('a between note the chord fills carries that note', () => {
      // On I at one colour, F lies between E (4) and G (7).
      const plain = { written: FIXTURE_WRITTEN, chords: chordsFor(FIXTURE_WRITTEN, 1), colours: 1 as const };
      const idea: Idea = {
        ...IDEA_A,
        notes: [at(0, 0, 4, 2, 0), between(0, 4), at(0, 6, 2, 4, 0)],
      };
      expect(
        tuneRow('verse', { ...FIXTURE_TUNE, A: idea }, plain).ideas.A.notes[1].between
      ).toEqual({
        heard: 'F4',
        height: 53,
      });
    });

    it('each landing names its note and the tone it takes', () => {
      expect(row.ideas.A.landings.home).toMatchObject({ note: 'G4', tone: 'fifth' });
      expect(row.ideas.A.landings.air).toMatchObject({ note: 'A4', tone: 'colour' });
      expect(row.ideas.B.landings.home).toMatchObject({ note: 'G5', tone: 'fifth' });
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
          expect(tune.ideas.A.cell).toBe(tunes[tune.type]!.A.cell);
          expect(tune.ideas.B.cell).toBe(tunes[tune.type]!.B.cell);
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

    it("an idea's chords are read on the type's first section that is no connector, and no between note is marked or read", () => {
      const keys = ['12:68', '-84:131', '143:-57', '0:0', '5:-3'];
      let heard = 0;
      for (const world of tuneSweepWorlds(keys)) {
        for (const row of world.songs) {
          const song = songOf(world.worldKey, row.songIndex);
          const tunes = songTunes(world.worldKey, row.place, song);
          for (const tune of row.tunes) {
            const first = song.sections.find((s) => s.type === tune.type && !s.connector)!;
            for (const letter of ['A', 'B'] as const) {
              const idea = tune.ideas[letter];
              expect(idea.chords.map((chord) => chord.name)).toEqual(
                first.chords.map((chord) => chord.name)
              );
              // A's first note is written in the tune's octave 0 and read in octave 4.
              const shift = 4;
              const fills = ideaOnChords(tunes[tune.type]!, letter, first)
                .filter((read) => read.between)
                .map(
                  (read) =>
                    `${first.chords[read.chord].notes[read.noteIndex]}${read.octave + shift}`
                );
              const marked = idea.notes.flatMap((note) =>
                note.between?.heard ? [note.between.heard] : []
              );
              expect(marked).toEqual(fills);
              heard += marked.length;
            }
          }
        }
      }
      // Nothing writes a between note (Pitch walk Task 17), so there is none to mark and none to read.
      expect(heard).toBe(0);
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

  it("core: a note off its chord's four core tones", () => {
    // A's A4 on IV (F: F C A G) moved to Bb4.
    const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[9], heard('Bb', 4, 10)));
    const faults = tuneChecks(song);
    expect(checksOf(faults)).toEqual(['core']);
    expect(faults[0]).toMatchObject({
      check: 'core',
      worldKey: 'fixture',
      songIndex: 2,
      type: 'verse',
      idea: 'A',
      chord: 2,
    });
  });

  it('core: a landing off its chord counts too', () => {
    const song = twin((s) => Object.assign(s.tunes[0].ideas.A.landings.air, heard('Bb', 4, 10)));
    expect(checksOf(tuneChecks(song))).toEqual(['core']);
  });

  it('grid: a note on an odd slot, one of 3 slots, one across slot 8', () => {
    const odd = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[1], { slot: 5 }));
    const three = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[0], { slots: 3 }));
    const across = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[2], { slot: 6, slots: 6 }));
    expect(checksOf(tuneChecks(odd))).toEqual(['grid']);
    expect(checksOf(tuneChecks(three))).toEqual(['grid']);
    expect(checksOf(tuneChecks(across))).toEqual(['grid']);
  });

  it("window: a note under the idea's window, read from its own first note", () => {
    // A's home landing G4 dropped to G2: 9 semitones past the window's 7 under E4.
    const song = twin((s) => Object.assign(s.tunes[0].ideas.A.landings.home, heard('G', 2, 7)));
    expect(checksOf(tuneChecks(song))).toEqual(['window']);
    // B's window is its own: C6 is 12 over B's C5 and inside, though 20 over A's E4.
    expect(checksOf(tuneChecks(fixtureSong()))).toEqual([]);
  });

  it('window: a note one semitone over the window fails, one on its edge does not', () => {
    // B's first note C5 (60): its window runs to C6 (72), which it reaches; C#6 would pass it. A landing is not a move.
    const edge = twin((s) => Object.assign(s.tunes[0].ideas.B.landings.air, heard('C', 6, 0)));
    const over = twin((s) => Object.assign(s.tunes[0].ideas.B.landings.air, { height: 73 }));
    expect(checksOf(tuneChecks(edge))).toEqual(['core']);
    expect(checksOf(tuneChecks(over))).toEqual(['core', 'window']);
  });

  it('step: a move of three rungs', () => {
    // E4 then D5 on I (C D E G): three rungs up, then three down to E4.
    const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[1], heard('D', 5, 2)));
    const faults = tuneChecks(song);
    expect(checksOf(faults)).toEqual(['step']);
    expect(faults).toHaveLength(2);
  });

  it("step: a climb chord's first note is a move, and so is every chord's first note in B", () => {
    // A's G4 on IV (from E4, nearest F) made C5: three rungs (F G A C).
    const climb = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[8], heard('C', 5, 0)));
    expect(checksOf(tuneChecks(climb))).toEqual(['step']);
    // B's C5 on vi7 (from D5, nearest C) made A5: three rungs (C E G A).
    const second = twin((s) => Object.assign(s.tunes[0].ideas.B.notes[4], heard('A', 5, 9)));
    expect(checksOf(tuneChecks(second))).toEqual(['step']);
  });

  it('step: a move of two not followed by one back', () => {
    // E4 then C5: two up, then E4 two down, not one back; then D4 one down after two down, not one up.
    const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[1], heard('C', 5, 0)));
    expect(checksOf(tuneChecks(song))).toEqual(['step']);
  });

  it('step: a move of two then one back passes; a move into a later figure start is no move', () => {
    // E4 G4 E4 D4 made E4 G4 E4 C4: two down at the end of the figure, followed by the figure again on vi7 (a start).
    const song = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[3], heard('C', 4, 0)));
    expect(tuneChecks(song)).toEqual([]);
    // The figure again on vi7 started on A4, three rungs over D4's nearest C: a start, not a move.
    const leap = twin((s) => Object.assign(s.tunes[0].ideas.A.notes[4], heard('A', 4, 9)));
    expect(tuneChecks(leap)).toEqual([]);
    // E4 C5 G4: two up, then one back.
    const back = twin((s) => {
      Object.assign(s.tunes[0].ideas.A.notes[1], heard('C', 5, 0));
      Object.assign(s.tunes[0].ideas.A.notes[2], heard('G', 4, 7));
      Object.assign(s.tunes[0].ideas.A.notes[3], heard('E', 4, 4));
    });
    expect(tuneChecks(back)).toEqual([]);
  });

  it('peak: the highest note in A of a tune whose forms sing B', () => {
    const song = twin((s) => {
      const { A, B } = s.tunes[0].ideas;
      s.tunes[0].ideas = { A: B, B: A };
    });
    expect(checksOf(tuneChecks(song))).toEqual(['peak']);
    // A tie is not a high point held: A a copy of B.
    const tie = twin((s) => {
      s.tunes[0].ideas.A = structuredClone(s.tunes[0].ideas.B);
    });
    expect(checksOf(tuneChecks(tie))).toEqual(['peak']);
    // A tune whose forms never sing B has no peak to hold.
    const answer = twin((s) => {
      const { A, B } = s.tunes[0].ideas;
      s.tunes[0].ideas = { A: B, B: A };
      s.tunes[0].family = 'answer';
      s.tunes[0].forms = { 2: 'aA', 3: 'aaA', 4: 'aAaA' };
      s.sections[0].sings = { type: 'verse', form: 'aaA' };
    });
    expect(tuneChecks(answer)).toEqual([]);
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
    // B4 on V's slot 10, one rung over the A4 before it.
    const song = twin((s) =>
      s.tunes[0].ideas.A.notes.push({ chord: 3, slot: 10, slots: 2, ...heard('B', 4, 11) })
    );
    expect(checksOf(tuneChecks(song))).toEqual(['breath']);
  });

  it("breath: a note in a half close's last four slots", () => {
    // E4 on vi7's slot 12, the first phrase's last chord, after the E4 on slot 8.
    const song = twin((s) =>
      s.tunes[0].ideas.A.notes.splice(8, 0, { chord: 1, slot: 12, slots: 2, ...heard('E', 4, 4) })
    );
    expect(checksOf(tuneChecks(song))).toEqual(['breath']);
  });

  it('alike: two tunes of a song in one cell for A', () => {
    const alike = twin((s) => s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' }));
    const apart = twin((s) => {
      const chorus = { ...structuredClone(s.tunes[0]), type: 'chorus' as const };
      chorus.ideas.A.cell = 'lilt';
      s.tunes.push(chorus);
    });
    const faults = tuneChecks(alike);
    expect(checksOf(faults)).toEqual(['alike']);
    expect(faults[0]).toMatchObject({ type: 'chorus', idea: 'A' });
    expect(tuneChecks(apart)).toEqual([]);
  });

  it("the checks come in spec §1.14's order", () => {
    const song = twin((s) => {
      s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' });
      Object.assign(s.tunes[0].ideas.A.notes[0], { slots: 3 });
      Object.assign(s.tunes[0].ideas.A.notes[9], heard('Bb', 4, 10));
    });
    expect(checksOf(tuneChecks(song))).toEqual(['core', 'grid', 'alike']);
  });

  describe('the grid', () => {
    // Found at Task 15, put to Crawford at Gate T: of 1,219 tunes, 54 have B's highest note moved up to the first rung
    // over A's peak (spec §1.4, "B holds the tune's high point"), which can leap past two rungs and, where the note
    // moved is B's first, carry B's window with it: 171 faults, all `step` and `window`. One more (40:0's opener
    // chorus) is the window (rule 6) turning a one-back move after a move of two. Nothing else fails. With B's window
    // cut to the tune's (TUNE_SPAN_MAX, his at Gate T, 2026-12-13), B is drawn under A and has its high note moved in
    // two more (-200:160's song 3 chorus, 40:-160's song 2 bridge: four `step`), and 40:0's one is gone.
    // Pitch walk Task 17: every tune changed (the between draws left the idea's stream) and these counts did not move,
    // checked on `HEAD` and after; Task 27 rewrites the checks and pins this grid to none.
    it('the opener and setlist of the 121 grid worlds fail none of the other six; step and window only in B, as found', () => {
      const faults = SIM_SEED_COORDS.flatMap(({ x, y }) =>
        tuneSweepWorld(`${x}:${y}`).songs.flatMap((song) => tuneChecks(song))
      );
      const counts: Record<string, number> = {};
      for (const fault of faults) {
        const key = `${fault.check} ${fault.idea}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
      expect(counts).toEqual({ 'step B': 88, 'window B': 87 });
    }, 120_000);
  });
});

// ---- Task 16 ----

/** The fixture tune sung `aaB` by a verse on the fixture's chords: the rows with the section's read. */
const FIXTURE_SUNG = { type: 'verse' as const, tune: FIXTURE_TUNE, form: 'aaB' };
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

  it("a between note's event carries its neighbours' heights", () => {
    const read = sectionRead(FIXTURE_SUNG, FIXTURE_SECTION);
    const events = read.holds[0].bars.flatMap((bar) => bar.events);
    const betweens = events.filter((event) => event.written?.between);
    const filled = ideaOnChords(FIXTURE_TUNE, 'a', FIXTURE_SECTION).filter((n) => n.between).length;
    expect(betweens).toHaveLength(2 * filled);
    for (const event of betweens) expect(event.written?.between).toEqual({ before: 52, after: 55 });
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
    // Each letter the form sings, once: A's two E4s and B's E5.
    expect(read.unsung).toEqual([
      { letter: 'a', chord: 0, note: 'E4' },
      { letter: 'a', chord: 0, note: 'E4' },
      { letter: 'B', chord: 0, note: 'E5' },
    ]);
    const faults = tuneChecks(readSong(lacking)).filter((fault) => fault.check === 'slot');
    expect(faults).toHaveLength(3);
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

  it('between: a between note over both its neighbours', () => {
    // On I at one colour, F fills A's between note from E4 to G4.
    const plain = { written: FIXTURE_WRITTEN, chords: chordsFor(FIXTURE_WRITTEN, 1), colours: 1 as const };
    const idea: Idea = { ...IDEA_A, notes: [at(0, 0, 4, 2, 0), between(0, 4), at(0, 6, 2, 4, 0)] };
    const sung = { type: 'verse' as const, tune: { ...FIXTURE_TUNE, A: idea }, form: 'aA' };
    const song: TuneSweepSong = {
      ...fixtureSong(),
      sections: [
        {
          index: 0,
          type: 'verse',
          sings: { type: 'verse', form: 'aA' },
          read: sectionRead(sung, plain),
        },
      ],
    };
    expect(tuneChecks(song)).toEqual([]);
    const event = song.sections[0].read!.holds[0].bars[0].events.find((e) => e.written?.between);
    expect(event).toMatchObject({
      heard: 'F4',
      height: 53,
      written: { between: { before: 52, after: 55 } },
    });
    Object.assign(event!, { height: 60, heard: 'C5' });
    expect(checksOf(tuneChecks(song))).toEqual(['between']);
    // On either neighbour is not between it either.
    Object.assign(event!, { height: 55, heard: 'G4' });
    expect(checksOf(tuneChecks(song))).toEqual(['between']);
  });

  it("a section's line counts its between notes marked and filled, a pass at a time", () => {
    const read = sectionRead(FIXTURE_SUNG, FIXTURE_SECTION);
    const filled = ideaOnChords(FIXTURE_TUNE, 'a', FIXTURE_SECTION).filter((n) => n.between).length;
    expect(read.between).toEqual({ marked: 2, filled: 2 * filled });
    // On I at one colour, F fills A's between note on I: one marked and one filled a pass.
    const plain = { written: FIXTURE_WRITTEN, chords: chordsFor(FIXTURE_WRITTEN, 1), colours: 1 as const };
    const idea: Idea = { ...IDEA_A, notes: [at(0, 0, 4, 2, 0), between(0, 4), at(0, 6, 2, 4, 0)] };
    const onePass = { type: 'verse' as const, tune: { ...FIXTURE_TUNE, A: idea }, form: 'aA' };
    expect(sectionRead(onePass, plain).between).toEqual({ marked: 2, filled: 2 });
  });

  it('tuneChecks runs all eleven, in order', () => {
    const song = readTwin((s) => {
      s.tunes.push({ ...structuredClone(s.tunes[0]), type: 'chorus' });
      const { A } = s.tunes[0].ideas;
      Object.assign(A.notes[9], heard('Bb', 4, 10)); // core
      Object.assign(A.notes[0], { slots: 3 }); // grid
      Object.assign(A.landings.home, heard('G', 2, 7)); // window
      Object.assign(A.notes[1], heard('D', 5, 2)); // step
      s.tunes[0].ideas.B = structuredClone(s.tunes[0].ideas.A); // peak
      Object.assign(s.tunes[0].forms, { 3: 'aab' }); // landing
      A.notes.push({ chord: 3, slot: 10, slots: 2, ...heard('B', 4, 11) }); // breath
      Object.assign(holdOf(s, 0).bars[0].events[1], { noteIndex: 8 }); // slot
      Object.assign(holdOf(s, 0).bars[0].events[0], { startStep: 5, sixteenths: 20 }); // bars
      const e4 = holdOf(s, 0).bars[1].events[0];
      Object.assign(e4, { written: { slot: 4, slots: 2, between: { before: 52, after: 55 } } }); // between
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
    it('every section that sings in the 121 grid worlds, read at a hold of 1, 2 and 4, fails none of the three', () => {
      let sections = 0;
      let marked = 0;
      let filled = 0;
      let unsung = 0;
      const faults = SIM_SEED_COORDS.flatMap(({ x, y }) =>
        tuneSweepWorld(`${x}:${y}`).songs.flatMap((song) => {
          for (const line of song.sections) {
            if (!line.read) continue;
            sections++;
            marked += line.read.between.marked;
            filled += line.read.between.filled;
            unsung += line.read.unsung.length;
          }
          return tuneChecks(song).filter((f) => ['slot', 'bars', 'between'].includes(f.check));
        })
      );
      expect(faults).toEqual([]);
      // The slot check's "none" (§5.2): every core note a sung chord holds.
      expect(unsung).toBe(0);
      expect(sections).toBeGreaterThan(121 * 4);
      // No between note is written (Pitch walk Task 17): none marked, none filled.
      expect(marked).toBe(0);
      expect(filled).toBe(0);
    }, 120_000);
  });
});

// ---- Task 17 ----

/** A fixture world of two songs: the fixture verse singing `aaB` (with its read), and a chorus tune of the `answer`
 *  family whose A sings in `lilt` and whose B is flat, sung `aA` between an intro and a connector that sing nothing. */
const fixtureWorld = (): TuneSweepWorld => {
  const chorusTune: Tune = {
    family: 'answer',
    A: { ...IDEA_A, cell: 'lilt' },
    B: { ...IDEA_B, flat: true },
  };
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
            read: sectionRead({ type: 'chorus', tune: chorusTune, form: 'aA' }, FIXTURE_SECTION),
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
  it("a fixture world's tallies count its families, forms, cells, spans, notes a chord, between notes and flat ideas", () => {
    const world = fixtureWorld();
    const tallies = tuneTallies([world]);
    const readBetween = world.songs.flatMap((song) =>
      song.sections.flatMap((line) => line.read?.between ?? [])
    );
    expect(tallies).toMatchObject({
      worlds: 1,
      songs: 2,
      tunes: 2,
      ideas: 4,
      families: { sentence: 1, answer: 1, middle: 0, halves: 0 },
      forms: { 2: { aA: 1 }, 3: { aaB: 1 } },
      cells: { A: { dotted: 1, lilt: 1 }, B: { walk: 2 } },
      spans: { 10: 2, 12: 2 },
      notesPerChord: { 1: 4, 3: 2, 4: 10 },
      between: {
        marked: 2,
        bySection: {
          marked: readBetween.reduce((n, b) => n + b.marked, 0),
          filled: readBetween.reduce((n, b) => n + b.filled, 0),
        },
      },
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
      'family sentence (2 aB · 3 aaB · 4 aabB) · A dotted · B walk',
    ]);
  });

  it('an idea prints a line a chord: its name, then its eight positions', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const idea = block(text, 'A · dotted');
    // vi7 at two colours holds nothing between E and G, so the between note on chord 1 is unheard.
    expect(idea.slice(1, 5).map((line) => line.trim().split(/\s+/))).toEqual([
      ['C', 'E4', '–', '–', 'G4', 'E4', '–', 'D4', '–'],
      ['Am7', 'E4', '–', '[]', 'G4', 'E4', '–', '.', '.'],
      ['F', 'G4', '–', '–', 'A4', 'C5', '–', 'A4', '–'],
      ['G', 'G4', '–', '–', '–', '.', '.', '.', '.'],
    ]);
  });

  it('then its contour: a line a pitch, highest first, a mark where it sounds, no line for a pitch never heard', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const idea = block(text, 'A · dotted');
    const start = idea.findIndex((line) => line.trim() === 'contour');
    const contour = idea.slice(start + 1, -1).map((line) => line.trim().split(/\s+/));
    // The between note on vi7 is unheard, so E4 sounds on through it.
    expect(contour.map(([pitch]) => pitch)).toEqual(['C5', 'A4', 'G4', 'E4', 'D4']);
    const marks = Object.fromEntries(contour.map(([pitch, row]) => [pitch, row]));
    expect(marks.C5).toBe('|........|........|....oo..|........|');
    expect(marks.A4).toBe('|........|........|...o..oo|........|');
    expect(marks.G4).toBe('|...o....|...o....|ooo.....|oooo....|');
    expect(marks.E4).toBe('|ooo.oo..|ooo.oo..|........|........|');
    expect(marks.D4).toBe('|......oo|........|........|........|');
  });

  it('a between note its chord fills sounds its own pitch on the contour', () => {
    // On I at one colour, F lies between E (4) and G (7): E E F G, then G home on chord 3.
    const plain = { written: FIXTURE_WRITTEN, chords: chordsFor(FIXTURE_WRITTEN, 1), colours: 1 as const };
    const idea: Idea = {
      ...IDEA_A,
      notes: [at(0, 0, 4, 2, 0), between(0, 4), at(0, 6, 2, 4, 0)],
    };
    const world: TuneSweepWorld = {
      worldKey: 'filled',
      songs: [
        {
          worldKey: 'filled',
          songIndex: 0,
          place: 0,
          tunes: [tuneRow('verse', { ...FIXTURE_TUNE, A: idea }, plain)],
          sections: [],
        },
      ],
    };
    const lines = block(formatTuneSweep([world]), 'A · dotted');
    const start = lines.findIndex((line) => line.trim() === 'contour');
    expect(lines.slice(start + 1, -1).map((line) => line.trim().split(/\s+/))).toEqual([
      ['G4', '|...o....|........|........|oooo....|'],
      ['F4', '|..o.....|........|........|........|'],
      ['E4', '|oo......|........|........|........|'],
    ]);
  });

  it('a tally of counts prints the most first', () => {
    const second = fixtureWorld();
    Object.assign(second.songs[1].tunes[0].ideas.B, { cell: 'lilt' });
    const text = formatTuneSweep([fixtureWorld(), second]);
    expect(text.split('\n')).toContain(
      'Cells for A: dotted 2, lilt 2. Cells for B: walk 3, lilt 1.'
    );
  });

  it('then its lowest and highest note, its peak and both landings with their tones', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const idea = block(text, 'A · dotted');
    expect(idea.at(-1)!.trim()).toBe(
      "lowest D4 · highest C5 · peak C5 on chord 2 (F) · home G4 (the key's fifth) · in the air A4 (the colour)"
    );
    const flat = block(text, 'B · walk · flat');
    expect(flat.at(-1)!.trim()).toMatch(
      /^lowest C5 · highest C6 · peak C6 on chord 2 \(F\) · home G5/
    );
  });

  it('a section line reads its type and its letters, or that it sings nothing', () => {
    const text = formatTuneSweep([fixtureWorld()]);
    const read = fixtureWorld().songs[1].sections[1].read!.between;
    expect(
      block(text, 'sections')
        .slice(1)
        .map((line) => line.trim())
    ).toEqual([
      '0 verse · sings the verse: a a B · between notes 2 marked, ' +
        `${fixtureWorld().songs[0].sections[0].read!.between.filled} filled`,
    ]);
    const lines = text.split('\n');
    const second = lines.indexOf('sections', lines.indexOf('### Song 1 · chorus'));
    expect(lines.slice(second + 1, second + 4).map((line) => line.trim())).toEqual([
      '0 intro · sings nothing',
      `1 chorus · sings the chorus: a A · between notes ${read.marked} marked, ${read.filled} filled`,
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
        'Cells for A: dotted 1, lilt 1. Cells for B: walk 2.',
        'Spans in semitones: 10: 2, 12: 2.',
        'Notes a chord: 1: 4, 3: 2, 4: 10.',
        'Flat ideas kept: 1.',
      ])
    );
    expect(
      tallies.some((line) => line.startsWith('Between notes: 2 marked in the ideas; by section, '))
    ).toBe(true);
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
    // I's E taken out of its eight: A's two E4s on I and B's E5 go unsung (three).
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
    expect(unsung).toBe(3);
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
