import { describe, expect, it, vi } from 'vitest';

// Groundwork Task 11: a made-up style filed in the table beside Hymn, so one tune type can be handed a style other than
// the others' and its tune told apart by the style it names (a tune written in it is read back by that id). The rest of
// the table is the real one.
vi.mock('../data/tuneStyles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/tuneStyles')>();
  const madeUp: TuneStyle = {
    ...actual.TUNE_STYLES.hymn,
    // SongCharacter has one member; the made-up id is cast to it (as tuneMaker.test.ts's).
    id: 'made-up' as SongCharacter,
    cells: ['push', 'long-short-short', 'skip'],
    families: ['middle'],
    window: { behind: 3, ahead: 10 },
    bSwapOdds: 1,
  };
  const table: Record<string, TuneStyle> = { ...actual.TUNE_STYLES, [madeUp.id]: madeUp };
  return { ...actual, TUNE_STYLES: table, styleOf: (character: string) => table[character] };
});

// Groundwork Task 12: writeTune as it is, watched, so a case can count the tunes a call writes (songTunes after songOf
// writes none). Nothing it gives is changed.
vi.mock('./tuneMaker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./tuneMaker')>();
  return { ...actual, writeTune: vi.fn(actual.writeTune) };
});

import {
  castingOf,
  counterBarOn,
  isFullerPass,
  isSungBar,
  laySingers,
  partsOn,
  passIndexOn,
  sectionCharacter,
  sectionNeeds,
  sectionTune,
  singerPartOn,
  songStyles,
  songTunes,
  sungBarsOn,
  tunesFor,
  // Aliased: a describe below keeps a local `tunesOf` of its own, a songTunes reader.
  tunesOf as tunesOfMemo,
  tuneBarOn,
  tuneSingerOf,
  type Casting,
  type SungWorld,
  type TuneType,
} from './songSingers';
import { chordInSection, setlistSize, songOf, songPlace, type CastRobot } from './songForm';
import { chairEvents, seatChair, seatsAt, type SeatRobot } from './companySeats';
import { pitchClass } from './harmonySystem';
import { placeName, ratingAt } from './songMap';
import { chordOf } from './songWalks';
import { positionAtFullness } from './melodyDevelopment';
import { partsAt, type Part } from './sectionGroups';
import {
  counterBar,
  holdsIn,
  ideaOnChords,
  paperOf,
  pcOfHeight,
  placeIn,
  tuneBar,
  tuneChanges,
} from './tuneBars';
import {
  directionOf,
  formFor,
  framesOf,
  heightOf,
  landingsOf,
  relanded,
  stepScale,
  tuneNeeds,
  tuneWindow,
  writeTune,
} from './tuneMaker';
import type { Tune } from './tuneMaker';
import {
  FULLER_FROM_RATING,
  FULLNESS_AS_WRITTEN,
  SINGER_CASTING_ODDS,
  SINGER_JOIN_ODDS,
  TUNE_OCTAVES,
} from '../constants';
import { DockingState, type MelodyEvent } from '../types/Robot';
import type { KeyName } from '../data/chordRoles';
import { OCTAVE_REGISTERS } from '../data/octaveRegisters';
import { TUNE_STYLES, type TuneStyle } from '../data/tuneStyles';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import type {
  BuiltChord,
  LaidGroup,
  LaidSection,
  SectionType,
  Song,
  SongCharacter,
  SongPin,
  SongSection,
  TuneCandidate,
  Written,
} from '../types/song';

// What a song's singers sing (docs/specs/THE_SINGER.md §1.8, §5.1; plan docs/tasks/THE_SINGER.md Tasks 12 and 13).

// ---- fixture songs ----

const written = (key: KeyName, roles: string): Written => ({ key, roles: roles.split(' ') });
const chordsFor = (
  w: Written,
  colours: 1 | 2,
  needs?: readonly (readonly number[])[]
): BuiltChord[] => {
  const chords: BuiltChord[] = [];
  w.roles.forEach((role, i) =>
    chords.push(chordOf(role, w.key, colours, chords[i - 1], undefined, undefined, needs?.[i]))
  );
  return chords;
};
/** A section of a fixture song: `type` playing `w` for `passes`, voiced at `colours`. */
const sectionOf = (
  type: SectionType,
  w: Written,
  passes: number,
  extra: Partial<SongSection> = {},
  colours: 1 | 2 = 2
): SongSection => ({
  type,
  written: w,
  chords: chordsFor(w, colours),
  dial: 50,
  band: 'mid',
  colours,
  passes,
  ...extra,
});
const VERSE = written('C', 'I vi7 IV V');
const CHORUS = written('F', 'IV V iii7 vi7');
const BRIDGE = written('A', 'vi7 IV I V');
const songWith = (...sections: SongSection[]): Song => ({
  shapeId: 'fixture',
  character: 'hymn',
  sections,
  ending: 'outro',
});
const WORLD = 'fixture:world';
const PLACE = 1;
const streamOf = (type: string) => `${WORLD}:song:${placeName(PLACE)}:tune:${type}`;
/** Hymn for each tune type, the styles every case before Groundwork Task 11 was written in. */
const HYMN_EACH = { verse: TUNE_STYLES.hymn, chorus: TUNE_STYLES.hymn, bridge: TUNE_STYLES.hymn };

describe('Task 12: songTunes', () => {
  const song = songWith(
    sectionOf('verse', VERSE, 2),
    sectionOf('chorus', CHORUS, 2),
    sectionOf('bridge', BRIDGE, 1),
    sectionOf('chorus', CHORUS, 2)
  );

  it('the verse, chorus and bridge tunes are writeTune on each type written progression and stream, the cells chained', () => {
    const tunes = songTunes(WORLD, PLACE, song);
    const verse = writeTune(VERSE, TUNE_STYLES.hymn, streamOf('verse'));
    const chorus = writeTune(CHORUS, TUNE_STYLES.hymn, streamOf('chorus'), [verse.A.cells.busy]);
    const bridge = writeTune(BRIDGE, TUNE_STYLES.hymn, streamOf('bridge'), [verse.A.cells.busy, chorus.A.cells.busy]);
    expect(tunes).toEqual({ verse, chorus, bridge });
  });

  it('none for a type the song does not play; the chain skips it', () => {
    const tunes = songTunes(
      WORLD,
      PLACE,
      songWith(sectionOf('chorus', CHORUS, 2), sectionOf('bridge', BRIDGE, 1))
    );
    const chorus = writeTune(CHORUS, TUNE_STYLES.hymn, streamOf('chorus'));
    expect(tunes).toEqual({
      chorus,
      bridge: writeTune(BRIDGE, TUNE_STYLES.hymn, streamOf('bridge'), [chorus.A.cells.busy]),
    });
  });

  it('a type tune is written from its first section that is no connector', () => {
    const connector = sectionOf('verse', written('C', 'ii7 V'), 1, { connector: 'pinned' });
    const tunes = songTunes(WORLD, PLACE, songWith(connector, sectionOf('verse', VERSE, 2)));
    expect(tunes.verse).toEqual(writeTune(VERSE, TUNE_STYLES.hymn, streamOf('verse')));
  });

  it('the same song gives the same tunes each time, and another place others', () => {
    expect(songTunes(WORLD, PLACE, song)).toEqual(
      songTunes(WORLD, PLACE, songWith(...song.sections))
    );
    expect(songTunes(WORLD, PLACE + 1, song).verse).not.toEqual(
      songTunes(WORLD, PLACE, song).verse
    );
  });

  it('a pinned progression for one type gives that type another tune and leaves the others', () => {
    const worldKey = '-84:131';
    const plain = songOf(worldKey, 1);
    const pinned = songOf(worldKey, 1, { progressions: { verse: 'D:I-IV-ii7-V' } });
    const before = songTunes(worldKey, songPlace(worldKey, 1), plain);
    const after = songTunes(worldKey, songPlace(worldKey, 1), pinned);
    expect(after.verse).not.toEqual(before.verse);
    expect(after.verse?.A.cells).toEqual(before.verse?.A.cells);
    expect(after.chorus).toEqual(before.chorus);
    expect(after.bridge).toEqual(before.bridge);
  });

  describe('the grid', () => {
    it('in the opener and setlist of all 121 grid worlds, a song verse, chorus and bridge take different cells for A', () => {
      let songs = 0;
      for (const { x, y } of SIM_SEED_COORDS) {
        const worldKey = `${x}:${y}`;
        for (let songIndex = 0; songIndex <= setlistSize(worldKey); songIndex++) {
          const tunes = Object.values(
            songTunes(worldKey, songPlace(worldKey, songIndex), songOf(worldKey, songIndex))
          );
          const cells = tunes.map((tune) => tune.A.cells.busy);
          expect(new Set(cells).size).toBe(cells.length);
          songs++;
        }
      }
      expect(songs).toBeGreaterThan(121 * 4);
    }, 60_000);

    it('a song keeps its tunes when it comes round, whichever is asked first', () => {
      const worldKey = '143:-57';
      const size = setlistSize(worldKey);
      const later = songTunes(worldKey, songPlace(worldKey, 1 + size), songOf(worldKey, 1 + size));
      const first = songTunes(worldKey, songPlace(worldKey, 1), songOf(worldKey, 1));
      expect(later).toEqual(first);
    });
  });
});

describe('Task 6: tunesFor, the writer songTunes shares', () => {
  const song = songWith(
    sectionOf('verse', VERSE, 2),
    sectionOf('chorus', CHORUS, 2),
    sectionOf('bridge', BRIDGE, 1),
    sectionOf('chorus', CHORUS, 2)
  );
  const where = { worldKey: WORLD, place: PLACE };

  it('parity: gives the tunes songTunes gives for the fixture song', () => {
    expect(tunesFor(where, { verse: VERSE, chorus: CHORUS, bridge: BRIDGE }, HYMN_EACH)).toEqual(
      songTunes(WORLD, PLACE, song)
    );
  });

  it("parity: gives the tunes songTunes gives for Kryndara's opener, its sections' writtens handed in", () => {
    const worldKey = '12:68';
    const place = songPlace(worldKey, 0);
    const opener = songOf(worldKey, 0);
    const writtenOf = (type: TuneType) =>
      opener.sections.find((section) => section.type === type && !section.connector)?.written;
    const writtenByType = {
      verse: writtenOf('verse'),
      chorus: writtenOf('chorus'),
      bridge: writtenOf('bridge'),
    };
    // The opener has a verse and a chorus but no bridge, so the answer covers two types, not three.
    expect(Object.keys(tunesFor({ worldKey, place }, writtenByType, HYMN_EACH))).toEqual(['verse', 'chorus']);
    expect(tunesFor({ worldKey, place }, writtenByType, HYMN_EACH)).toEqual(
      songTunes(worldKey, place, opener)
    );
  });

  it('writes each tune on its own stream and chains the A cells in order (absolute: the guard the parity tests above lean on)', () => {
    const verse = writeTune(VERSE, TUNE_STYLES.hymn, streamOf('verse'));
    const chorus = writeTune(CHORUS, TUNE_STYLES.hymn, streamOf('chorus'), [verse.A.cells.busy]);
    const bridge = writeTune(BRIDGE, TUNE_STYLES.hymn, streamOf('bridge'), [verse.A.cells.busy, chorus.A.cells.busy]);
    expect(tunesFor(where, { verse: VERSE, chorus: CHORUS, bridge: BRIDGE }, HYMN_EACH)).toEqual({
      verse,
      chorus,
      bridge,
    });
  });

  it('leaves out a type with no written progression, and out of the chain', () => {
    expect(tunesFor(where, { chorus: CHORUS, bridge: BRIDGE }, HYMN_EACH)).toEqual(
      songTunes(
        WORLD,
        PLACE,
        songWith(sectionOf('chorus', CHORUS, 2), sectionOf('bridge', BRIDGE, 1))
      )
    );
  });

  it('leaves out a type whose written progression has no roles, and out of the chain', () => {
    expect(
      tunesFor(where, { verse: { key: 'C', roles: [] }, chorus: CHORUS, bridge: BRIDGE }, HYMN_EACH)
    ).toEqual(tunesFor(where, { chorus: CHORUS, bridge: BRIDGE }, HYMN_EACH));
  });
});

// ---- Groundwork Task 11: each type in the style handed for it (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3) ----

describe('Groundwork Task 11: tunesFor and tunesOf take a style a type', () => {
  const where = { worldKey: WORLD, place: PLACE };
  const WRITTEN = { verse: VERSE, chorus: CHORUS, bridge: BRIDGE };
  const MADE_UP = TUNE_STYLES['made-up' as SongCharacter];
  const BRIDGE_MADE_UP = { ...HYMN_EACH, bridge: MADE_UP };

  it('a made-up style for the bridge alone writes the bridge in it and the verse and chorus in Hymn, the chain kept', () => {
    const verse = writeTune(VERSE, TUNE_STYLES.hymn, streamOf('verse'));
    const chorus = writeTune(CHORUS, TUNE_STYLES.hymn, streamOf('chorus'), [verse.A.cells.busy]);
    const bridge = writeTune(BRIDGE, MADE_UP, streamOf('bridge'), [verse.A.cells.busy, chorus.A.cells.busy]);
    const tunes = tunesFor(where, WRITTEN, BRIDGE_MADE_UP);
    expect(tunes).toEqual({ verse, chorus, bridge });
    expect([tunes.verse?.style, tunes.chorus?.style, tunes.bridge?.style]).toEqual(['hymn', 'hymn', 'made-up']);
  });

  it('a made-up style for the verse alone leaves the bridge in Hymn', () => {
    const tunes = tunesFor(where, WRITTEN, { ...HYMN_EACH, verse: MADE_UP });
    expect([tunes.verse?.style, tunes.chorus?.style, tunes.bridge?.style]).toEqual(['made-up', 'hymn', 'hymn']);
  });

  it('tunesOf at one world, place and written progressions, with two styles, gives two writings', () => {
    const hymn = tunesOfMemo(where, WRITTEN, HYMN_EACH);
    const madeUp = tunesOfMemo(where, WRITTEN, BRIDGE_MADE_UP);
    expect(hymn).toEqual(tunesFor(where, WRITTEN, HYMN_EACH));
    expect(madeUp).toEqual(tunesFor(where, WRITTEN, BRIDGE_MADE_UP));
    expect(madeUp.bridge).not.toEqual(hymn.bridge);
    // And back again: the first writing is still the memo's, not overwritten by the second.
    expect(tunesOfMemo(where, WRITTEN, HYMN_EACH).bridge?.style).toBe('hymn');
  });

  it('styles missing a type are refused by the type check, from tunesFor and tunesOf alike (groundwork Q2)', () => {
    const { bridge: _bridge, ...noBridge } = HYMN_EACH;
    // Never called: the proof is `npm run build:types`, which fails if either call is accepted.
    const refused = [
      // @ts-expect-error -- every tune type needs a style
      () => tunesFor(where, WRITTEN, noBridge),
      // @ts-expect-error -- every tune type needs a style
      () => tunesOfMemo(where, WRITTEN, noBridge),
    ];
    expect(refused).toHaveLength(2);
  });
});

// ---- Groundwork Task 12: the song's character picks each type's style (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3) ----

describe("Groundwork Task 12: sectionCharacter and songStyles, a song's character to its tunes' styles", () => {
  const MADE_UP_CHARACTER = 'made-up' as SongCharacter;
  const MADE_UP = TUNE_STYLES[MADE_UP_CHARACTER];

  it("a section's own character wins over its song's; a section with none takes the song's", () => {
    const own = sectionOf('bridge', BRIDGE, 1, { character: MADE_UP_CHARACTER });
    const plain = sectionOf('verse', VERSE, 2);
    const song = songWith(plain, own);
    expect(sectionCharacter(song, own)).toBe('made-up');
    expect(sectionCharacter(song, plain)).toBe('hymn');
    // And the other way round: a song of the made-up character, a section of Hymn's.
    const hymnBridge = sectionOf('bridge', BRIDGE, 1, { character: 'hymn' });
    const madeUpSong = { ...songWith(plain, hymnBridge), character: MADE_UP_CHARACTER };
    expect(sectionCharacter(madeUpSong, hymnBridge)).toBe('hymn');
    expect(sectionCharacter(madeUpSong, plain)).toBe('made-up');
  });

  it("reads each type's first section: a later section's character is not read", () => {
    const song = songWith(
      sectionOf('bridge', BRIDGE, 1, { character: MADE_UP_CHARACTER }),
      sectionOf('verse', VERSE, 2),
      sectionOf('bridge', BRIDGE, 1, { character: 'hymn' })
    );
    expect(songStyles(song).bridge).toBe(MADE_UP);
    // The verse's first section is Hymn's, whatever the second bridge carries.
    expect(songStyles(song).verse).toBe(TUNE_STYLES.hymn);
  });

  it("a type the song does not play takes the song's character's style", () => {
    const song = { ...songWith(sectionOf('verse', VERSE, 2)), character: MADE_UP_CHARACTER };
    expect(songStyles(song)).toEqual({ verse: MADE_UP, chorus: MADE_UP, bridge: MADE_UP });
  });

  it("songTunes writes each type in the style songStyles gives it: the bridge of a made-up character in that style", () => {
    const song = songWith(
      sectionOf('verse', VERSE, 2),
      sectionOf('chorus', CHORUS, 2),
      sectionOf('bridge', BRIDGE, 1, { character: MADE_UP_CHARACTER })
    );
    const tunes = songTunes(WORLD, PLACE + 11, song);
    expect([tunes.verse?.style, tunes.chorus?.style, tunes.bridge?.style]).toEqual(['hymn', 'hymn', 'made-up']);
    expect(tunes).toEqual(
      tunesFor({ worldKey: WORLD, place: PLACE + 11 }, { verse: VERSE, chorus: CHORUS, bridge: BRIDGE }, {
        ...HYMN_EACH,
        bridge: MADE_UP,
      })
    );
  });

  it('songTunes after songOf writes nothing new: the two hand the same styles, so they share one memo entry', () => {
    // A world no other case reads, so songOf writes its tunes. Each song's songTunes is read straight after its songOf:
    // nothing writes to the memo between the two, so its emptying at TUNES_MEMO_MAX, whenever it falls, cannot.
    const worldKey = 'groundwork:task12';
    const calls = () => vi.mocked(writeTune).mock.calls.length;
    vi.mocked(writeTune).mockClear();
    for (let n = 0; n <= setlistSize(worldKey); n += 1) {
      const song = songOf(worldKey, n);
      const written = calls();
      songTunes(worldKey, songPlace(worldKey, n), song);
      expect(calls(), `song ${n}`).toBe(written);
    }
    expect(calls()).toBeGreaterThan(0);
  });
});

describe('Task 12: sectionTune, what a section sings', () => {
  /** The style every fixture song here sings in (Listening board Task 8a: what a section sings carries it). */
  const HYMN = TUNE_STYLES.hymn;
  const tunesOf = (song: Song) => songTunes(WORLD, PLACE, song);
  const sung = (song: Song, index: number) => sectionTune(WORLD, PLACE, song, index);

  it('a verse of three passes sings its family three letters', () => {
    const song = songWith(sectionOf('verse', VERSE, 3), sectionOf('chorus', CHORUS, 2));
    const verse = tunesOf(song).verse!;
    expect(sung(song, 0)).toEqual({ type: 'verse', tune: verse, form: formFor(verse.family, 3), style: HYMN });
    expect(sung(song, 0)?.form).toHaveLength(3);
  });

  it('a chorus and a bridge sing their own tunes in the form for their passes', () => {
    const song = songWith(sectionOf('chorus', CHORUS, 4), sectionOf('bridge', BRIDGE, 2));
    const tunes = tunesOf(song);
    expect(sung(song, 0)).toEqual({
      type: 'chorus',
      tune: tunes.chorus,
      form: formFor(tunes.chorus!.family, 4),
      style: HYMN,
    });
    expect(sung(song, 1)).toEqual({
      type: 'bridge',
      tune: tunes.bridge,
      form: formFor(tunes.bridge!.family, 2),
      style: HYMN,
    });
  });

  it('a doubled chorus sings the form for half its passes, twice', () => {
    const song = songWith(
      sectionOf('chorus', CHORUS, 2),
      sectionOf('chorus', CHORUS, 6, { doubled: true })
    );
    const chorus = tunesOf(song).chorus!;
    const half = formFor(chorus.family, 3);
    expect(sung(song, 1)).toEqual({ type: 'chorus', tune: chorus, form: half + half, style: HYMN });
  });

  it('the ending chorus sings the chorus tune in the form for its own passes', () => {
    const song = songWith(
      sectionOf('chorus', CHORUS, 4),
      sectionOf('chorus', CHORUS, 3, { ending: 'thin' })
    );
    const chorus = tunesOf(song).chorus!;
    expect(sung(song, 1)).toEqual({
      type: 'chorus',
      tune: chorus,
      form: formFor(chorus.family, 3),
      style: HYMN,
    });
  });

  it('an intro that plays the chorus chords sings the chorus idea A in the answer form: aA at two passes', () => {
    const song = songWith(
      sectionOf('intro', CHORUS, 2, { variant: 'chorus' }, 1),
      sectionOf('chorus', CHORUS, 2)
    );
    expect(sung(song, 0)).toEqual({ type: 'chorus', tune: tunesOf(song).chorus, form: 'aA', style: HYMN });
    const three = songWith(
      sectionOf('intro', CHORUS, 3, { variant: 'chorus' }),
      sectionOf('chorus', CHORUS, 2)
    );
    expect(sung(three, 0)?.form).toBe(formFor('answer', 3));
  });

  describe('an outro that plays the section before', () => {
    // The chorus ends on vi7; the outro plays its chords with the last swapped for one that ends: I.
    const ENDED = written('F', 'IV V iii7 I');
    const song = songWith(
      sectionOf('verse', VERSE, 2),
      sectionOf('chorus', CHORUS, 3),
      sectionOf('chorusOutro', written('F', 'ii7 V'), 1, { connector: 'needed' }),
      sectionOf('outro', ENDED, 1, { variant: 'before' })
    );
    const chorus = tunesOf(song).chorus!;

    it('sings the last letter of the form the section before it sings, once, that is no connector', () => {
      const outro = sung(song, 3)!;
      expect(outro.type).toBe('chorus');
      expect(outro.form).toBe(formFor(chorus.family, 3).slice(-1));
    });

    it('its landings are worked out again on its own last chord, so a swapped last role lands home', () => {
      const outro = sung(song, 3)!;
      const frames = ENDED.roles.map((role) => stepScale(role, ENDED.key));
      // Each lands inside the tune's window, A's less its headroom (on A's direction: a falling A has its room under).
      const whole = tuneWindow(
        heightOf(outro.tune.A.notes[0], frames[0]),
        TUNE_STYLES.hymn,
        directionOf(outro.tune.A.kind)
      );
      // Where B is the swap (Task 26) A keeps no headroom: it may use the top.
      const keep = outro.tune.B.swap ? 0 : TUNE_STYLES.hymn.aHeadroom;
      const windows = { A: { low: whole.low, high: whole.high - keep }, B: whole };
      for (const idea of ['A', 'B'] as const) {
        const borrowed = outro.tune[idea];
        const first = heightOf(borrowed.notes[0], frames[0]);
        const last = borrowed.notes.at(-1)!;
        expect(borrowed.landing).toEqual(
          landingsOf(ENDED, TUNE_STYLES.hymn, heightOf(last, frames[last.chord]), first, windows[idea])
        );
        expect(borrowed.notes).toEqual(chorus[idea].notes);
        // I in F lands on F.
        expect((heightOf(borrowed.landing.home, frames[3]) + 120) % 12).toBe(pitchClass('F'));
      }
      expect(outro.tune.A.landing).not.toEqual(chorus.A.landing);
    });
  });

  it('nothing for an intro or an outro whose chords are not as many as its tune (a pin makes one)', () => {
    const song = songWith(
      sectionOf('intro', written('F', 'IV V vi7'), 2, { variant: 'chorus' }),
      sectionOf('chorus', CHORUS, 2),
      sectionOf('outro', written('F', 'IV V I'), 1, { variant: 'before' })
    );
    expect(sung(song, 0)).toBeUndefined();
    expect(sung(song, 2)).toBeUndefined();
  });

  it('nothing for an intro or an outro on a walk of its own, a connector, or past the last section', () => {
    const song = songWith(
      sectionOf('intro', written('C', 'I IV'), 2),
      sectionOf('verse', VERSE, 2),
      sectionOf('verseOutro', written('C', 'ii7 V'), 1, { connector: 'needed' }),
      sectionOf('chorus', CHORUS, 2),
      sectionOf('outro', written('F', 'IV I'), 1)
    );
    expect(sung(song, 0)).toBeUndefined();
    expect(sung(song, 2)).toBeUndefined();
    expect(sung(song, 4)).toBeUndefined();
    expect(sung(song, 5)).toBeUndefined();
    expect(sung(song, 1)?.type).toBe('verse');
    // A connector sings nothing, whatever its type.
    const pinned = songWith(
      sectionOf('chorus', CHORUS, 2),
      sectionOf('chorus', written('F', 'ii7 V'), 1, { connector: 'pinned' })
    );
    expect(sung(pinned, 1)).toBeUndefined();
  });

  it('every section of the grid songs that sings has a letter a pass, of its type tune', () => {
    let singing = 0;
    for (const { x, y } of SIM_SEED_COORDS.slice(0, 30)) {
      const worldKey = `${x}:${y}`;
      for (let songIndex = 0; songIndex <= setlistSize(worldKey); songIndex++) {
        const song = songOf(worldKey, songIndex);
        const place = songPlace(worldKey, songIndex);
        song.sections.forEach((section, index) => {
          const tune = sectionTune(worldKey, place, song, index);
          if (!tune) return;
          singing++;
          expect(tune.form).toMatch(/^[aAbB]+$/);
          if (section.type !== 'outro') expect(tune.form).toHaveLength(section.passes);
          expect(tune.form.at(-1)).toMatch(/[AB]/);
        });
      }
    }
    expect(singing).toBeGreaterThan(30 * 4 * 2);
  }, 60_000);
});

describe('Task 13: tuneBarOn, the tune bar on a measure', () => {
  const MID = { range: OCTAVE_REGISTERS.mid };
  const song = songWith(sectionOf('verse', VERSE, 2), sectionOf('chorus', CHORUS, 3));
  const chorus = song.sections[1];
  const sung = sectionTune(WORLD, PLACE, song, 1)!;
  const START = 100;
  const barsOf = (hold: 1 | 2 | 4) =>
    Array.from({ length: CHORUS.roles.length * hold * 3 }, (_, k) =>
      tuneBarOn(sung, chorus, { start: START, hold }, START + k, MID)
    );

  it('the first bar of a chorus is the first bar of its first letter idea', () => {
    expect(tuneBarOn(sung, chorus, { start: START, hold: 2 }, START, MID)).toEqual(
      tuneBar(sung.tune, sung.style, sung.form[0], chorus, { chord: 0, bar: 0, hold: 2 }, MID)
    );
    expect(tuneBarOn(sung, chorus, { start: START, hold: 2 }, START).length).toBeGreaterThan(0);
  });

  it('over three passes at a hold of 2, each pass is its letter idea chord by chord, two bars a chord', () => {
    const bars = barsOf(2);
    expect(sung.form).toHaveLength(3);
    for (let pass = 0; pass < 3; pass++) {
      CHORUS.roles.forEach((_, chord) => {
        for (const bar of [0, 1]) {
          expect(bars[pass * 8 + chord * 2 + bar]).toEqual(
            tuneBar(sung.tune, sung.style, sung.form[pass], chorus, { chord, bar, hold: 2 }, MID)
          );
        }
      });
    }
    // Pass 3 ends home: its last chord is the home landing, then an empty bar.
    const idea = sung.form[2] === 'B' ? sung.tune.B : sung.tune.A;
    expect(sung.form[2]).toMatch(/[AB]/);
    expect(bars[22]).toHaveLength(1);
    expect(bars[22][0]).toMatchObject({ startStep: 1, sixteenths: 16 });
    const home = tuneBar(
      { ...sung.tune, A: { ...idea, notes: [] }, B: { ...idea, notes: [] } },
      sung.style,
      'A',
      chorus,
      { chord: 3, bar: 0, hold: 2 },
      MID
    );
    expect(bars[22][0].noteIndex).toBe(home[0].noteIndex);
    expect(bars[23]).toEqual([]);
  });

  it('nothing before the section first bar, or past its form', () => {
    expect(tuneBarOn(sung, chorus, { start: START, hold: 1 }, START - 1, MID)).toEqual([]);
    expect(tuneBarOn(sung, chorus, { start: START, hold: 1 }, START + 4 * 3, MID)).toEqual([]);
  });

  /** A section's bars as notes on its chords' slots: [chord, slot, slots, noteIndex, octave], hold undone. */
  const onSlots = (hold: 1 | 2 | 4) =>
    barsOf(hold).flatMap((events, k) => {
      const chord = Math.floor(k / hold) % CHORUS.roles.length;
      const pass = Math.floor(k / (hold * CHORUS.roles.length));
      return events.map((e) => [
        pass,
        chord,
        ((k % hold) * 16 + e.startStep - 1) / hold,
        (e.sixteenths ?? 0) / hold,
        e.noteIndex,
        e.octave,
      ]);
    });

  it('laid at a hold of 1 and at a hold of 2 the same section plays the same notes on the same slots', () => {
    expect(onSlots(2)).toEqual(onSlots(1));
  });

  it('two choruses of one song voiced with other colours give the same core notes by letter on every bar', () => {
    // Each is built as the walk builds it, with the notes its tune sounds that its front does not (the reserve): the
    // step-scale tune sounds such notes, and a chord that lacked one would drop it.
    const reserved = (colours: 1 | 2): SongSection => ({
      ...sectionOf('chorus', CHORUS, 3, {}, colours),
      chords: chordsFor(CHORUS, colours, tuneNeeds(sung.tune, CHORUS, colours, ['A', 'B'])),
    });
    const plain = reserved(1);
    const rich = reserved(2);
    let compared = 0;
    for (let k = 0; k < CHORUS.roles.length * 2 * 3; k++) {
      const chord = Math.floor(k / 2) % CHORUS.roles.length;
      const pass = Math.floor(k / 8);
      const read = (s: SongSection) => ideaOnChords(sung.tune, sung.form[pass], s);
      const core = (s: SongSection) =>
        tuneBarOn(sung, s, { start: START, hold: 2 }, START + k, MID)
          .filter((e) => {
            const slot = ((k % 2) * 16 + e.startStep - 1) / 2;
            return read(s).some((r) => r.chord === chord && r.slot === slot);
          })
          .map((e) => `${e.startStep}:${s.chords[chord].notes[e.noteIndex]}${e.octave}`);
      expect(core(rich)).toEqual(core(plain));
      compared += core(plain).length;
    }
    expect(compared).toBeGreaterThan(10);
  });

  describe('the grid (spec §5.5)', () => {
    it('every section that sings in the opener and setlist of the 121 grid worlds, at a hold of 1, 2 and 4: every event an index of 0 to 7, inside its bar', () => {
      const misses: string[] = [];
      let bars = 0;
      for (const { x, y } of SIM_SEED_COORDS) {
        const worldKey = `${x}:${y}`;
        for (let songIndex = 0; songIndex <= setlistSize(worldKey); songIndex++) {
          const s = songOf(worldKey, songIndex);
          const place = songPlace(worldKey, songIndex);
          s.sections.forEach((section, index) => {
            const tune = sectionTune(worldKey, place, s, index);
            if (!tune) return;
            const chords = section.chords.length;
            for (const hold of [1, 2, 4] as const) {
              // Each letter's first pass: a later pass of the same letter plays the same bars.
              const passes = [...new Set(tune.form)].map((letter) => tune.form.indexOf(letter));
              for (const pass of passes) {
                for (let k = 0; k < chords * hold; k++) {
                  bars++;
                  for (const e of tuneBarOn(
                    tune,
                    section,
                    { start: 0, hold },
                    pass * chords * hold + k,
                    MID
                  )) {
                    const inside = e.startStep >= 1 && e.startStep + (e.sixteenths ?? 0) - 1 <= 16;
                    const indexed =
                      Number.isInteger(e.noteIndex) && e.noteIndex >= 0 && e.noteIndex <= 7;
                    if (!inside || !indexed)
                      misses.push(`${worldKey} song ${songIndex} section ${index} hold ${hold}`);
                  }
                }
              }
            }
          });
        }
      }
      expect(misses).toEqual([]);
      expect(bars).toBeGreaterThan(121 * 100);
    }, 120_000);
  });
});

describe('Task 40: singerPartOn and sungBarsOn on the laid singers', () => {
  // An intro on a walk of its own (sings nothing), a verse, then a chorus of three passes, each at a hold of 2.
  const song = songWith(
    sectionOf('intro', written('C', 'I IV'), 2),
    sectionOf('verse', VERSE, 2),
    sectionOf('chorus', CHORUS, 3)
  );
  const world = { worldKey: WORLD, place: PLACE, song };
  const ROSTER = [
    { id: 'r1', floor: 1 },
    { id: 'r2', floor: 1 },
    { id: 'r3', floor: 1 },
    { id: 'r4', floor: 1 },
    { id: 'r5', floor: 1 },
    { id: 'r6', floor: 1 },
  ];
  const START = 100;
  const HOLD = 2;
  // The chorus: four chords, two bars each, three passes, so 24 bars.
  const CHORUS_BARS = 24;
  /** Section `index` laid at `start` with a group in front of `r5` alone and `casting`'s singers. */
  const laidWith = (casting: Casting, index: number, start: number): LaidSection => {
    const bars = song.sections[index].chords.length * song.sections[index].passes * HOLD;
    const groups: LaidGroup[] = [{ ids: ['r5'], from: start, to: start + bars - 1, weight: 3 }];
    return {
      index,
      start,
      bars,
      hold: HOLD,
      map: [50, 50],
      take: 1,
      groups,
      singers: laySingers(casting, song, index, { start, bars, hold: HOLD, groups }),
    };
  };
  const TWO: Casting = { drawn: 'two', kind: 'two', join: 'none', singers: { main: 'r1', chorus: 'r2' } };
  const ONE: Casting = { drawn: 'one', kind: 'one', join: 'none', singers: { main: 'r1' } };
  const CHORUS_TWO = laidWith(TWO, 2, START);
  /** The parts of `ids` at `fullness`: each out, on its own melody, the group in front's number. */
  const heldAt = (fullness: number, ...ids: string[]): ReadonlyMap<string, Part> =>
    new Map(ids.map((id) => [id, { fullness, behind: false, own: true, fade: [1, 1] as const }]));
  const AS_WRITTEN = heldAt(FULLNESS_AS_WRITTEN, 'r1', 'r2');
  const chorusSung = sectionTune(WORLD, PLACE, song, 2)!;
  /** The tune's bar on `measure` of the chorus at `fullness` as the spec reads it (§1.6, §1.7): the pass's letter, the
   *  idea's own counts, positionAtFullness, in octaves 3 to 6 and the singer's floor. */
  const tuneAt = (laid: LaidSection, measure: number, fullness: number, floor = 1) => {
    const section = song.sections[laid.index];
    const sung = sectionTune(WORLD, PLACE, song, laid.index)!;
    const letter = sung.form[Math.floor((measure - laid.start) / (section.chords.length * laid.hold))];
    const { calm, busy } = letter
      ? tuneChanges(sung.tune, letter)
      : { calm: 0, busy: 0 };
    return tuneBarOn(sung, section, laid, measure, {
      range: TUNE_OCTAVES,
      position: positionAtFullness(fullness, busy, calm),
      floor,
    });
  };

  it("the singer cast for a chorus's tune has the tune's bar, and the main singer beside it has none", () => {
    const bars = sungBarsOn(world, CHORUS_TWO, START, AS_WRITTEN, ROSTER);
    expect(bars.get('r2')).toEqual(tuneAt(CHORUS_TWO, START, FULLNESS_AS_WRITTEN));
    expect(bars.get('r2')!.length).toBeGreaterThan(0);
    expect([...bars.keys()]).toEqual(['r2']);
  });

  it("on every bar of the chorus the singer has the tune's bar; where the tune rests (the breath at a hold of 2) its bar is there and empty", () => {
    for (let k = 0; k < CHORUS_BARS; k++) {
      const bars = sungBarsOn(world, CHORUS_TWO, START + k, AS_WRITTEN, ROSTER);
      expect(bars.get('r2'), `bar ${k}`).toEqual(tuneAt(CHORUS_TWO, START + k, FULLNESS_AS_WRITTEN));
    }
    const breath = sungBarsOn(world, CHORUS_TWO, START + CHORUS_BARS - 1, AS_WRITTEN, ROSTER);
    expect(breath.has('r2')).toBe(true);
    expect(breath.get('r2')).toEqual([]);
  });

  it("§1.12's table: the singer cast for the tune is on tune, any other on own, and in a section that sings nothing every singer is on own", () => {
    const partOf = (laid: LaidSection, id: string, measure = laid.start) =>
      singerPartOn(world, laid, measure, laid.singers.find((s) => s.id === id)!);
    // A chorus under two: the chorus singer sings it, the main singer is out beside it on its own melody.
    expect(partOf(CHORUS_TWO, 'r2')).toBe('tune');
    expect(partOf(CHORUS_TWO, 'r1')).toBe('own');
    // The main singer sings a verse under two; the chorus singer is not laid there.
    const verse = laidWith(TWO, 1, START - 16);
    expect(verse.singers.map((s) => s.id)).toEqual(['r1']);
    expect(partOf(verse, 'r1')).toBe('tune');
    // Under one the main singer sings the chorus too.
    expect(partOf(laidWith(ONE, 2, START), 'r1')).toBe('tune');
    // An intro on a walk of its own sings nothing: the main singer is out, on its own melody.
    const intro = laidWith(TWO, 0, START - 24);
    expect(intro.singers.map((s) => s.id)).toEqual(['r1']);
    expect(partOf(intro, 'r1')).toBe('own');
    for (let m = intro.start; m < intro.start + intro.bars; m++) {
      expect(sungBarsOn(world, intro, m, heldAt(FULLNESS_AS_WRITTEN, 'r1'), ROSTER).size).toBe(0);
    }
  });

  it('the main singer on a chorus the chorus singer sings has no bar, on any bar of it (under two)', () => {
    for (let k = 0; k < CHORUS_BARS; k++) {
      expect(sungBarsOn(world, CHORUS_TWO, START + k, AS_WRITTEN, ROSTER).has('r1'), `bar ${k}`).toBe(false);
    }
  });

  it('a singer the roster no longer holds (a robot deleted while its section is laid) has no bar, and no default floor stands in', () => {
    const without = ROSTER.filter((robot) => robot.id !== 'r2');
    expect(sungBarsOn(world, CHORUS_TWO, START, AS_WRITTEN, without).size).toBe(0);
  });

  it('a singer with no part on the bar has no bar, and no default fullness stands in', () => {
    expect(sungBarsOn(world, CHORUS_TWO, START, heldAt(FULLNESS_AS_WRITTEN, 'r1'), ROSTER).size).toBe(0);
  });

  it("the tune follows the group in front: as written at a fullness of 25, calmer under it and busier over it", () => {
    const at = (fullness: number, measure: number) =>
      sungBarsOn(world, CHORUS_TWO, measure, heldAt(fullness, 'r1', 'r2'), ROSTER).get('r2')!;
    const written = (measure: number) =>
      tuneBarOn(chorusSung, song.sections[2], CHORUS_TWO, measure, {
        range: TUNE_OCTAVES,
        position: 0,
        floor: 1,
      });
    let calmer = 0;
    let busier = 0;
    for (let k = 0; k < CHORUS_BARS; k++) {
      const measure = START + k;
      expect(at(FULLNESS_AS_WRITTEN, measure), `25 on bar ${k}`).toEqual(written(measure));
      for (const fullness of [0, 10, 24, 26, 60, 100]) {
        expect(at(fullness, measure), `${fullness} on bar ${k}`).toEqual(tuneAt(CHORUS_TWO, measure, fullness));
      }
      if (JSON.stringify(at(0, measure)) !== JSON.stringify(written(measure))) calmer++;
      if (JSON.stringify(at(100, measure)) !== JSON.stringify(written(measure))) busier++;
    }
    // Not vacuous: the chorus has bars the tune changes on, either way.
    expect(calmer).toBeGreaterThan(0);
    expect(busier).toBeGreaterThan(0);
  });

  it("a singer's own floor bounds the busy changes, as its development floor bounds a robot's", () => {
    const high = [{ id: 'r2', floor: 6 }];
    let moved = 0;
    for (let k = 0; k < CHORUS_BARS; k++) {
      const measure = START + k;
      const bar = sungBarsOn(world, CHORUS_TWO, measure, heldAt(100, 'r2'), high).get('r2')!;
      expect(bar, `bar ${k}`).toEqual(tuneAt(CHORUS_TWO, measure, 100, 6));
      if (JSON.stringify(bar) !== JSON.stringify(tuneAt(CHORUS_TWO, measure, 100, 1))) moved++;
    }
    expect(moved, "precondition: the floor changes a bar").toBeGreaterThan(0);
  });

  describe("Listening board Task 21k: the world's develop sets the tune's position, whatever the fullness", () => {
    /** The tune's bar on `measure` at `position` exactly, at the singer's floor of 1. */
    const tuneAtPosition = (measure: number, position: (busy: number) => number) => {
      const section = song.sections[2];
      const letter = chorusSung.form[Math.floor((measure - CHORUS_TWO.start) / (section.chords.length * CHORUS_TWO.hold))];
      const { busy } = letter ? tuneChanges(chorusSung.tune, letter) : { busy: 0 };
      return tuneBarOn(chorusSung, section, CHORUS_TWO, measure, { range: TUNE_OCTAVES, position: position(busy), floor: 1 });
    };
    const sungUnder = (develop: 'plain' | 'busiest', fullness: number, measure: number) =>
      sungBarsOn({ ...world, develop }, CHORUS_TWO, measure, heldAt(fullness, 'r1', 'r2'), ROSTER).get('r2')!;

    it('under plain the tune is at position 0 on every bar of the chorus, at a fullness of 0, 25 and 100', () => {
      let differs = 0;
      for (let k = 0; k < CHORUS_BARS; k++) {
        const measure = START + k;
        const written = tuneAtPosition(measure, () => 0);
        for (const fullness of [0, FULLNESS_AS_WRITTEN, 100]) {
          expect(sungUnder('plain', fullness, measure), `${fullness} on bar ${k}`).toEqual(written);
        }
        if (JSON.stringify(written) !== JSON.stringify(tuneAt(CHORUS_TWO, measure, 100))) differs++;
      }
      // Not vacuous: at 100 the fullness would have made some bar busier.
      expect(differs).toBeGreaterThan(0);
    });

    it("under busiest the tune is at the pass's whole busy count on every bar, at a fullness of 0, 25 and 100", () => {
      let differs = 0;
      for (let k = 0; k < CHORUS_BARS; k++) {
        const measure = START + k;
        const busiest = tuneAtPosition(measure, (busy) => busy);
        for (const fullness of [0, FULLNESS_AS_WRITTEN, 100]) {
          expect(sungUnder('busiest', fullness, measure), `${fullness} on bar ${k}`).toEqual(busiest);
        }
        if (JSON.stringify(busiest) !== JSON.stringify(tuneAt(CHORUS_TWO, measure, FULLNESS_AS_WRITTEN))) differs++;
      }
      // Not vacuous: at 25 the fullness would have left some bar as written.
      expect(differs).toBeGreaterThan(0);
    });

    it('with none the fullness leads, as before', () => {
      for (let k = 0; k < CHORUS_BARS; k++) {
        const measure = START + k;
        const bars = sungBarsOn({ ...world, develop: undefined }, CHORUS_TWO, measure, heldAt(60, 'r1', 'r2'), ROSTER);
        expect(bars.get('r2'), `bar ${k}`).toEqual(tuneAt(CHORUS_TWO, measure, 60));
      }
    });
  });

  it('every singer sings in octaves 3 to 6, its own range not read', () => {
    for (let k = 0; k < CHORUS_BARS; k++) {
      for (const e of sungBarsOn(world, CHORUS_TWO, START + k, heldAt(100, 'r2'), ROSTER).get('r2')!) {
        expect(e.octave).toBeGreaterThanOrEqual(3);
        expect(e.octave).toBeLessThanOrEqual(6);
      }
    }
  });

  it('a singer has the bar from its spell first bar to its last and none outside it', () => {
    const short: LaidSection = {
      ...CHORUS_TWO,
      singers: CHORUS_TWO.singers.map((s) =>
        s.id === 'r2' ? { ...s, from: START + 8, to: START + 15 } : s
      ),
    };
    for (let measure = START; measure < START + CHORUS_BARS; measure++) {
      const bars = sungBarsOn(world, short, measure, AS_WRITTEN, ROSTER);
      if (measure >= START + 8 && measure <= START + 15) {
        expect(bars.get('r2')).toEqual(tuneAt(short, measure, FULLNESS_AS_WRITTEN));
      } else {
        expect(bars.has('r2')).toBe(false);
      }
    }
    expect(sungBarsOn(world, CHORUS_TWO, START - 1, AS_WRITTEN, ROSTER).size).toBe(0);
    expect(sungBarsOn(world, CHORUS_TWO, START + CHORUS_BARS, AS_WRITTEN, ROSTER).size).toBe(0);
  });

  it('a robot that is out in a group, and not laid as a singer, has no bar', () => {
    const measure = START + 9;
    const bars = sungBarsOn(world, CHORUS_TWO, measure, heldAt(FULLNESS_AS_WRITTEN, 'r1', 'r2', 'r5'), ROSTER);
    expect(bars.has('r5')).toBe(false);
  });

  it('nothing in the gap, where no singer is laid', () => {
    const gap: LaidSection = {
      index: song.sections.length,
      start: START,
      bars: 2,
      hold: 2,
      map: [],
      take: 0,
      groups: [],
      singers: [],
    };
    expect(sungBarsOn(world, gap, START, new Map(), ROSTER).size).toBe(0);
  });

  describe('under sing:<n>', () => {
    const roster: CastRobot[] = ROSTER.map((r, i) => ({ id: r.id, ...(i === 3 ? { companyId: 'c1' } : {}) }));
    const pin = (n: string): SongPin => ({ progressions: {}, sing: n });

    it('robot n has the tune on every bar of every section that sings, and nobody else has one', () => {
      // r4 is in a company: the pin makes it the song's one voice all the same.
      const casting = castingOf(WORLD, PLACE, roster, pin('4'));
      expect(casting.singers).toEqual({ main: 'r4' });
      let start = START;
      let sang = 0;
      let silent = 0;
      song.sections.forEach((_, index) => {
        const laid = laidWith(casting, index, start);
        const sings = sectionTune(WORLD, PLACE, song, index) !== undefined;
        for (let measure = laid.start; measure < laid.start + laid.bars; measure++) {
          const part = partsAt(laid, measure).get('r4')!;
          const bars = sungBarsOn(world, laid, measure, partsAt(laid, measure), ROSTER);
          if (sings) {
            expect([...bars.keys()], `section ${index} bar ${measure}`).toEqual(['r4']);
            expect(bars.get('r4')).toEqual(tuneAt(laid, measure, part.fullness));
            sang++;
          } else {
            expect(bars.size, `section ${index} bar ${measure}`).toBe(0);
            silent++;
          }
        }
        start += laid.bars;
      });
      expect(sang).toBeGreaterThan(0);
      expect(silent).toBeGreaterThan(0);
    });

    it("a sing that names no robot of the roster is read as no pin: the casting is the draw's", () => {
      for (const n of ['7', '12', '0', 'x']) {
        const casting = castingOf(WORLD, PLACE, roster, pin(n));
        expect(casting.singers.main, `sing:${n}`).toBe('r1');
      }
    });
  });
});

// ========================================
// THE CASTING (docs/specs/THE_SINGER.md §1.10; plan docs/tasks/THE_SINGER.md Task 32)
// ========================================

/** A roster of `ids` in order; `inCompany` names the ones a company holds. */
const rosterWith = (count: number, inCompany: readonly number[] = []): CastRobot[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${i + 1}`,
    ...(inCompany.includes(i) ? { companyId: 'c1' } : {}),
  }));
/** Three freelancers first, so every kind is allowed. */
const FREE_THREE = rosterWith(5);

describe('castingOf', () => {
  it('the same world and place give the same casting, whichever song is asked first', () => {
    const forward = [0, 1, 2, 3].map((place) => castingOf('7:9', place, FREE_THREE));
    const backward = [3, 2, 1, 0].map((place) => castingOf('7:9', place, FREE_THREE)).reverse();
    expect(backward).toEqual(forward);
    expect(castingOf('7:9', 2, FREE_THREE)).toEqual(castingOf('7:9', 2, FREE_THREE));
  });

  it('the opener and each slot draw their own', () => {
    const kinds = new Set<string>();
    for (const { x, y } of SIM_SEED_COORDS.slice(0, 20)) {
      const worldKey = `${x}:${y}`;
      for (let place = 0; place <= setlistSize(worldKey); place++) {
        const casting = castingOf(worldKey, place, FREE_THREE);
        kinds.add(`${casting.drawn}/${casting.join}`);
      }
    }
    // Nine pairs are possible; places sharing one draw would leave a pair or two.
    expect(kinds.size).toBeGreaterThan(5);
    const a = castingOf('7:9', 1, FREE_THREE);
    const places = [0, 1, 2, 3, 4, 5].map((place) => castingOf('7:9', place, FREE_THREE));
    expect(places.some((c) => c.drawn !== a.drawn || c.join !== a.join)).toBe(true);
  });

  it('over the grid songs the shares of drawn and join sit within five points of their odds', () => {
    const drawn = { one: 0, two: 0, three: 0 };
    const join = { none: 0, harmony: 0, counter: 0 };
    let songs = 0;
    for (const { x, y } of SIM_SEED_COORDS) {
      const worldKey = `${x}:${y}`;
      for (let place = 0; place <= setlistSize(worldKey); place++) {
        const casting = castingOf(worldKey, place, FREE_THREE);
        drawn[casting.drawn]++;
        join[casting.join]++;
        songs++;
      }
    }
    expect(songs).toBeGreaterThan(121 * 4);
    const near = (count: number, odds: number) => Math.abs(count / songs - odds) <= 0.05;
    expect(near(drawn.one, SINGER_CASTING_ODDS[0])).toBe(true);
    expect(near(drawn.two, SINGER_CASTING_ODDS[1])).toBe(true);
    expect(near(drawn.three, SINGER_CASTING_ODDS[2])).toBe(true);
    expect(near(join.none, SINGER_JOIN_ODDS[0])).toBe(true);
    expect(near(join.harmony, SINGER_JOIN_ODDS[1])).toBe(true);
    expect(near(join.counter, SINGER_JOIN_ODDS[2])).toBe(true);
  }, 60_000);

  // A place whose draw is each kind, found in the grid so the cases below do not depend on one world's luck.
  const placeOf = (kind: 'one' | 'two' | 'three'): { worldKey: string; place: number } => {
    for (const { x, y } of SIM_SEED_COORDS) {
      const worldKey = `${x}:${y}`;
      for (let place = 0; place <= setlistSize(worldKey); place++) {
        if (castingOf(worldKey, place, FREE_THREE).drawn === kind) return { worldKey, place };
      }
    }
    throw new Error(`no ${kind} in the grid`);
  };

  it('the singers are the first three robots with no company, main then chorus then bridge', () => {
    const { worldKey, place } = placeOf('three');
    expect(castingOf(worldKey, place, FREE_THREE).singers).toEqual({
      main: 'r1',
      chorus: 'r2',
      bridge: 'r3',
    });
  });

  it('a freelancer moved into a company hands its place to the next', () => {
    const { worldKey, place } = placeOf('three');
    const moved = rosterWith(5, [0]);
    expect(castingOf(worldKey, place, moved).singers).toEqual({
      main: 'r2',
      chorus: 'r3',
      bridge: 'r4',
    });
    const fourth = rosterWith(6, [0, 2]);
    expect(castingOf(worldKey, place, fourth).singers).toEqual({
      main: 'r2',
      chorus: 'r4',
      bridge: 'r5',
    });
  });

  it('under one only main is cast, under two main and chorus', () => {
    const one = placeOf('one');
    expect(castingOf(one.worldKey, one.place, FREE_THREE).singers).toEqual({ main: 'r1' });
    const two = placeOf('two');
    expect(castingOf(two.worldKey, two.place, FREE_THREE).singers).toEqual({
      main: 'r1',
      chorus: 'r2',
    });
  });

  it('with two freelancers three reads as two and drawn is still three', () => {
    const { worldKey, place } = placeOf('three');
    const casting = castingOf(worldKey, place, rosterWith(5, [2, 3, 4]));
    expect(casting.drawn).toBe('three');
    expect(casting.kind).toBe('two');
    expect(casting.singers).toEqual({ main: 'r1', chorus: 'r2' });
  });

  it('with one freelancer every kind is one, whatever was drawn', () => {
    for (const drawn of ['one', 'two', 'three'] as const) {
      const { worldKey, place } = placeOf(drawn);
      const casting = castingOf(worldKey, place, rosterWith(4, [0, 1, 2]));
      expect(casting.drawn).toBe(drawn);
      expect(casting.kind).toBe('one');
      expect(casting.singers).toEqual({ main: 'r4' });
    }
  });

  it('with none there are no singers', () => {
    const { worldKey, place } = placeOf('three');
    const casting = castingOf(worldKey, place, rosterWith(3, [0, 1, 2]));
    expect(casting.singers).toEqual({});
    expect(casting.drawn).toBe('three');
    expect(castingOf(worldKey, place, [])).toMatchObject({ singers: {}, drawn: 'three' });
  });

  it('what is drawn and the join do not move with the roster', () => {
    const { worldKey, place } = placeOf('three');
    const full = castingOf(worldKey, place, FREE_THREE);
    for (const roster of [rosterWith(5, [0]), rosterWith(3, [0, 1]), rosterWith(2, [0, 1]), []]) {
      const other = castingOf(worldKey, place, roster);
      expect(other.drawn).toBe(full.drawn);
      expect(other.join).toBe(full.join);
    }
  });
});

describe('castingOf under the pin (THE_SINGER Task 33)', () => {
  const pinned = (extra: Partial<SongPin>): SongPin => ({ progressions: {}, ...extra });
  /** Every song of the first grid worlds: [worldKey, place]. */
  const songs: [string, number][] = SIM_SEED_COORDS.slice(0, 12).flatMap(({ x, y }) => {
    const worldKey = `${x}:${y}`;
    return Array.from({ length: setlistSize(worldKey) + 1 }, (_, place): [string, number] => [worldKey, place]);
  });

  it('under cast:three every song drawn is three and its join is its own draw', () => {
    for (const [worldKey, place] of songs) {
      const free = castingOf(worldKey, place, FREE_THREE);
      const casting = castingOf(worldKey, place, FREE_THREE, pinned({ cast: 'three' }));
      expect(casting.drawn, `${worldKey}/${place}`).toBe('three');
      expect(casting.kind, `${worldKey}/${place}`).toBe('three');
      expect(casting.join, `${worldKey}/${place}`).toBe(free.join);
      expect(casting.singers, `${worldKey}/${place}`).toEqual({ main: 'r1', chorus: 'r2', bridge: 'r3' });
    }
  });

  it('under cast:one and cast:two the same, one and two singers', () => {
    const [worldKey, place] = songs[0];
    expect(castingOf(worldKey, place, FREE_THREE, pinned({ cast: 'one' }))).toMatchObject({
      drawn: 'one',
      kind: 'one',
      singers: { main: 'r1' },
    });
    expect(castingOf(worldKey, place, FREE_THREE, pinned({ cast: 'two' }))).toMatchObject({
      drawn: 'two',
      kind: 'two',
      singers: { main: 'r1', chorus: 'r2' },
    });
  });

  it('in a world of two freelancers cast:three has the kind two and lays no bridge singer', () => {
    const two = rosterWith(5, [2, 3, 4]);
    for (const [worldKey, place] of songs) {
      const casting = castingOf(worldKey, place, two, pinned({ cast: 'three' }));
      expect(casting.drawn, `${worldKey}/${place}`).toBe('three');
      expect(casting.kind, `${worldKey}/${place}`).toBe('two');
      expect(casting.singers, `${worldKey}/${place}`).toEqual({ main: 'r1', chorus: 'r2' });
    }
    // One freelancer: every cast reads as one.
    const casting = castingOf(songs[0][0], songs[0][1], rosterWith(4, [0, 1, 2]), pinned({ cast: 'two' }));
    expect(casting).toMatchObject({ drawn: 'two', kind: 'one', singers: { main: 'r4' } });
  });

  it('a cast the form does not know is read as no pin, and a pin with none changes nothing', () => {
    for (const [worldKey, place] of songs) {
      const none = castingOf(worldKey, place, FREE_THREE);
      expect(castingOf(worldKey, place, FREE_THREE, pinned({ cast: 'four' }))).toEqual(none);
      expect(castingOf(worldKey, place, FREE_THREE, pinned({}))).toEqual(none);
      expect(castingOf(worldKey, place, FREE_THREE, null)).toEqual(none);
    }
  });

  it('under sing:4 every song is cast one with the fourth robot as main, a company member included', () => {
    const roster = rosterWith(6, [3]);
    for (const [worldKey, place] of songs) {
      const free = castingOf(worldKey, place, roster);
      const casting = castingOf(worldKey, place, roster, pinned({ sing: '4' }));
      expect(casting.drawn, `${worldKey}/${place}`).toBe('one');
      expect(casting.kind, `${worldKey}/${place}`).toBe('one');
      expect(casting.singers, `${worldKey}/${place}`).toEqual({ main: 'r4' });
      expect(casting.join, `${worldKey}/${place}`).toBe(free.join);
    }
  });

  it('sing wins over a cast beside it, and a sing past the roster is read as no pin', () => {
    const [worldKey, place] = songs[1];
    expect(castingOf(worldKey, place, FREE_THREE, pinned({ sing: '2', cast: 'three' }))).toMatchObject({
      drawn: 'one',
      kind: 'one',
      singers: { main: 'r2' },
    });
    // The roster holds five robots: a sing of 6 names none of them, and a sing of 13 names none at all.
    for (const sing of ['6', '13', 'x']) {
      expect(castingOf(worldKey, place, FREE_THREE, pinned({ sing }))).toEqual(castingOf(worldKey, place, FREE_THREE));
      expect(castingOf(worldKey, place, FREE_THREE, pinned({ sing, cast: 'two' }))).toEqual(
        castingOf(worldKey, place, FREE_THREE, pinned({ cast: 'two' }))
      );
    }
  });
});

describe('castingOf under the pin: the join (THE_SINGER Task 60)', () => {
  const pinned = (extra: Partial<SongPin>): SongPin => ({ progressions: {}, ...extra });
  const songs: [string, number][] = SIM_SEED_COORDS.slice(0, 12).flatMap(({ x, y }) => {
    const worldKey = `${x}:${y}`;
    return Array.from({ length: setlistSize(worldKey) + 1 }, (_, place): [string, number] => [worldKey, place]);
  });

  it('under join:harmony every song joins harmony and its casting is its own draw', () => {
    for (const [worldKey, place] of songs) {
      const free = castingOf(worldKey, place, FREE_THREE);
      const casting = castingOf(worldKey, place, FREE_THREE, pinned({ join: 'harmony' }));
      expect(casting.join, `${worldKey}/${place}`).toBe('harmony');
      expect(casting.drawn, `${worldKey}/${place}`).toBe(free.drawn);
      expect(casting.kind, `${worldKey}/${place}`).toBe(free.kind);
      expect(casting.singers, `${worldKey}/${place}`).toEqual(free.singers);
    }
  });

  it('under join:none and join:counter the same, and some song would have drawn another', () => {
    for (const join of ['none', 'counter'] as const) {
      for (const [worldKey, place] of songs) {
        const free = castingOf(worldKey, place, FREE_THREE);
        const casting = castingOf(worldKey, place, FREE_THREE, pinned({ join }));
        expect(casting.join, `${join} ${worldKey}/${place}`).toBe(join);
        expect({ ...casting, join: free.join }, `${join} ${worldKey}/${place}`).toEqual(free);
      }
      expect(songs.some(([worldKey, place]) => castingOf(worldKey, place, FREE_THREE).join !== join), join).toBe(true);
    }
  });

  it('beside a cast it is the gates pair: cast:two,join:harmony', () => {
    const [worldKey, place] = songs[0];
    expect(castingOf(worldKey, place, FREE_THREE, pinned({ cast: 'two', join: 'harmony' }))).toMatchObject({
      drawn: 'two',
      kind: 'two',
      join: 'harmony',
      singers: { main: 'r1', chorus: 'r2' },
    });
  });

  it('a join the form does not know is read as no pin', () => {
    for (const [worldKey, place] of songs) {
      const none = castingOf(worldKey, place, FREE_THREE);
      expect(castingOf(worldKey, place, FREE_THREE, pinned({ join: 'duet' }))).toEqual(none);
      expect(castingOf(worldKey, place, FREE_THREE, pinned({ join: '' }))).toEqual(none);
    }
  });

  it('under sing:4 the song is one voice and its join is as drawn', () => {
    const roster = rosterWith(6, [3]);
    for (const [worldKey, place] of songs) {
      const free = castingOf(worldKey, place, roster);
      const casting = castingOf(worldKey, place, roster, pinned({ sing: '4', join: 'harmony' }));
      expect(casting.join, `${worldKey}/${place}`).toBe(free.join);
      expect(casting.singers, `${worldKey}/${place}`).toEqual({ main: 'r4' });
    }
  });
});

// ---- Task 36: laySingers and tuneSingerOf (spec §1.10, §1.11) ----

const casting = (kind: Casting['kind'], singers: Casting['singers']): Casting => ({
  drawn: kind,
  kind,
  join: 'none',
  singers,
});
const ONE = casting('one', { main: 'r1' });
const TWO = casting('two', { main: 'r1', chorus: 'r2' });
const THREE = casting('three', { main: 'r1', chorus: 'r2', bridge: 'r3' });
const group = (ids: string[], from: number, to: number): LaidGroup => ({ ids, from, to, weight: 1 });
/** A laid section of `bars` from `start`, two-bar holds, out with one group of robots that sing nothing. */
const laid = (
  start: number,
  bars: number,
  groups: LaidGroup[] = [group(['r9'], start, start + bars - 1)],
  ending?: 'thin' | 'fade'
): Pick<LaidSection, 'start' | 'bars' | 'hold' | 'groups' | 'ending'> => ({
  start,
  bars,
  hold: 2,
  groups,
  ...(ending ? { ending } : {}),
});

// intro, verse, chorus, outro (plays the chorus before it): the song most cases read.
const SONG = songWith(
  sectionOf('intro', VERSE, 1),
  sectionOf('verse', VERSE, 2),
  sectionOf('chorus', CHORUS, 2),
  sectionOf('outro', CHORUS, 1, { variant: 'before' })
);
// intro (plays the chorus), chorus.
const CHORUS_INTRO = songWith(sectionOf('intro', CHORUS, 1, { variant: 'chorus' }), sectionOf('chorus', CHORUS, 2));
// intro, verse, bridge, outro (plays the bridge before it).
const BRIDGE_SONG = songWith(
  sectionOf('intro', VERSE, 1),
  sectionOf('verse', VERSE, 2),
  sectionOf('bridge', BRIDGE, 1),
  sectionOf('outro', BRIDGE, 1, { variant: 'before' })
);

describe('Task 36: laySingers', () => {
  it('under one a fixture chorus lays the main singer for the whole of it, and it sings', () => {
    expect(laySingers(ONE, SONG, 2, laid(9, 8))).toEqual([{ id: 'r1', cast: 'main', from: 9, to: 16, sings: true }]);
  });

  it('under two a chorus is sung by the chorus singer, the main singer staying out for the whole of it', () => {
    expect(laySingers(TWO, SONG, 2, laid(9, 8))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 16 },
      { id: 'r2', cast: 'chorus', from: 9, to: 16, sings: true },
    ]);
  });

  it('under two a verse is sung by the main singer, and no chorus singer is laid for it', () => {
    expect(laySingers(TWO, SONG, 1, laid(5, 4))).toEqual([{ id: 'r1', cast: 'main', from: 5, to: 8, sings: true }]);
  });

  it('under two an outro that plays the chorus before it is sung by the chorus singer, laid for it', () => {
    expect(laySingers(TWO, SONG, 3, laid(17, 2))).toEqual([
      { id: 'r1', cast: 'main', from: 17, to: 18 },
      { id: 'r2', cast: 'chorus', from: 17, to: 18, sings: true },
    ]);
  });

  it('an intro is sung by the main singer, and sings only when it plays the chorus chords', () => {
    expect(laySingers(TWO, SONG, 0, laid(1, 4))).toEqual([{ id: 'r1', cast: 'main', from: 1, to: 4 }]);
    expect(laySingers(TWO, CHORUS_INTRO, 0, laid(1, 4))).toEqual([
      { id: 'r1', cast: 'main', from: 1, to: 4, sings: true },
    ]);
  });

  it('under three the bridge singer is laid for the bridge and the outro after it, and sings them', () => {
    expect(laySingers(THREE, BRIDGE_SONG, 2, laid(9, 4))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 12 },
      { id: 'r3', cast: 'bridge', from: 9, to: 12, sings: true },
    ]);
    expect(laySingers(THREE, BRIDGE_SONG, 3, laid(13, 2))).toEqual([
      { id: 'r1', cast: 'main', from: 13, to: 14 },
      { id: 'r3', cast: 'bridge', from: 13, to: 14, sings: true },
    ]);
  });

  it('under two a bridge is sung by the main singer, and no bridge singer is laid', () => {
    expect(laySingers(TWO, BRIDGE_SONG, 2, laid(9, 4))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 12, sings: true },
    ]);
  });

  it('nobody is laid past the last section, which is the break', () => {
    expect(laySingers(THREE, SONG, 4, laid(20, 8))).toEqual([]);
    expect(laySingers(THREE, SONG, 99, laid(20, 8))).toEqual([]);
  });

  it('a casting with no singers lays none', () => {
    expect(laySingers(casting('one', {}), SONG, 1, laid(5, 4))).toEqual([]);
  });

  it('lays the part its song adds on the main singer alone, in every section it is out (THE_SINGER §1.17)', () => {
    for (const join of ['harmony', 'counter'] as const) {
      for (const index of [0, 1, 2, 3]) {
        const singers = laySingers({ ...THREE, join }, SONG, index, laid(9, 8));
        expect(singers.length, `${join} section ${index}`).toBeGreaterThan(0);
        for (const singer of singers) {
          expect(singer.adds, `${join} section ${index} ${singer.cast}`).toBe(singer.cast === 'main' ? join : undefined);
        }
      }
    }
  });

  it('lays no added part under a song cast one, or one that drew none', () => {
    expect(laySingers({ ...ONE, join: 'harmony' }, SONG, 2, laid(9, 8))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 16, sings: true },
    ]);
    for (const singer of laySingers({ ...TWO, join: 'none' }, SONG, 2, laid(9, 8))) expect(singer).not.toHaveProperty('adds');
  });

  it('a song with the pin forcing a join lays it, as drawn under a sing (THE_SINGER Task 60)', () => {
    const [worldKey, place] = ['7:9', 1] as const;
    const spell = laid(9, 8);
    for (const join of ['none', 'harmony', 'counter'] as const) {
      const pinned = castingOf(worldKey, place, FREE_THREE, { progressions: {}, cast: 'two', join });
      expect(laySingers(pinned, SONG, 2, spell).map((singer) => singer.adds), join).toEqual(
        join === 'none' ? [undefined, undefined] : [join, undefined]
      );
    }
    const sung = castingOf(worldKey, place, FREE_THREE, { progressions: {}, sing: '2', join: 'harmony' });
    expect(laySingers(sung, SONG, 2, spell).map((singer) => singer.adds)).toEqual([undefined]);
  });

  it('a connector sings no tune, whichever of its singers it has out', () => {
    const song = songWith(
      sectionOf('intro', VERSE, 1),
      sectionOf('chorus', CHORUS, 1, { connector: 'needed' }),
      sectionOf('chorus', CHORUS, 2)
    );
    const singers = laySingers(TWO, song, 1, laid(5, 2));
    expect(singers.length).toBeGreaterThan(0);
    expect(singers.some((singer) => singer.sings)).toBe(false);
  });

  it('under a thinning fade the tune singer stays to the last bar and any other leaves with the first group to go', () => {
    const groups = [group(['r3'], 9, 16), group(['r4'], 9, 12)];
    expect(laySingers(TWO, SONG, 2, laid(9, 8, groups, 'thin'))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 12 },
      { id: 'r2', cast: 'chorus', from: 9, to: 16, sings: true },
    ]);
  });

  it('under a thinning fade a singer that is not the tune singer leaves halfway where the group in front is out alone', () => {
    const groups = [group(['r3'], 9, 16)];
    expect(laySingers(TWO, SONG, 2, laid(9, 8, groups, 'thin'))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 12 },
      { id: 'r2', cast: 'chorus', from: 9, to: 16, sings: true },
    ]);
  });

  it('under a master fade nobody leaves early', () => {
    const groups = [group(['r3'], 9, 16), group(['r4'], 9, 12)];
    expect(laySingers(TWO, SONG, 2, laid(9, 8, groups, 'fade'))).toEqual([
      { id: 'r1', cast: 'main', from: 9, to: 16 },
      { id: 'r2', cast: 'chorus', from: 9, to: 16, sings: true },
    ]);
  });

  it('over the grid, a section sings exactly where sectionTune says it sings, under its tune singer', () => {
    for (const { x, y } of SIM_SEED_COORDS) {
      const worldKey = `${x}:${y}`;
      for (let songIndex = 0; songIndex <= setlistSize(worldKey); songIndex++) {
        const place = songPlace(worldKey, songIndex);
        const song = songOf(worldKey, songIndex);
        const drawn = castingOf(worldKey, place, FREE_THREE);
        song.sections.forEach((_, index) => {
          const singers = laySingers(drawn, song, index, laid(0, 4, []));
          const singer = singers.find((s) => s.sings);
          const where = `${worldKey}/${songIndex}/${index}`;
          expect(Boolean(singer), where).toBe(Boolean(sectionTune(worldKey, place, song, index)));
          const sungBy = sectionTune(worldKey, place, song, index) ? tuneSingerOf(drawn, song, index) : undefined;
          expect(singer?.cast, where).toBe(sungBy);
        });
      }
    }
  }, 60_000);
});

describe('Task 36: tuneSingerOf', () => {
  it.each([
    ['a verse, under any casting', TWO, SONG, 1, 'main'],
    ['a chorus under one, the main singer', ONE, SONG, 2, 'main'],
    ['a chorus under two, the chorus singer', TWO, SONG, 2, 'chorus'],
    ['a chorus under three, the chorus singer', THREE, SONG, 2, 'chorus'],
    ['a bridge under three, the bridge singer', THREE, BRIDGE_SONG, 2, 'bridge'],
    ['a bridge under two, the main singer', TWO, BRIDGE_SONG, 2, 'main'],
    ['an intro, the main singer', THREE, SONG, 0, 'main'],
    ['an outro after a chorus under two, the chorus singer', TWO, SONG, 3, 'chorus'],
    ['an outro after a bridge under three, the bridge singer', THREE, BRIDGE_SONG, 3, 'bridge'],
  ] as const)('%s', (_, c, song, index, cast) => {
    expect(tuneSingerOf(c, song, index)).toBe(cast);
  });
});

// ---- Task 41: with one freelancer, and with none (spec §1.19) ----

describe('Task 41: with one freelancer, and with none', () => {
  // An intro that sings nothing, a verse, a chorus of three passes, each at a hold of 2.
  const song = songWith(
    sectionOf('intro', written('C', 'I IV'), 2),
    sectionOf('verse', VERSE, 2),
    sectionOf('chorus', CHORUS, 3)
  );
  const world = { worldKey: WORLD, place: PLACE, song };
  const HOLD = 2;
  const START = 100;
  const bot = (id: string, companyId?: string): SeatRobot => ({
    id,
    ...(companyId ? { companyId } : {}),
    docking: DockingState.Active,
    activity: 'working',
  });
  const castOf = (roster: readonly SeatRobot[], pin?: SongPin) =>
    castingOf(WORLD, PLACE, roster, pin);
  const floors = (roster: readonly SeatRobot[]) => roster.map((r) => ({ id: r.id, floor: 1 }));
  /** Section `index` laid at `start`, `front` the group in front and `behind` the group behind, with `casting`'s singers. */
  const laidFor = (
    casting: Casting,
    index: number,
    start: number,
    front: string[],
    behind: string[]
  ): LaidSection => {
    const bars = song.sections[index].chords.length * song.sections[index].passes * HOLD;
    const groups: LaidGroup[] = [
      { ids: front, from: start, to: start + bars - 1, weight: 3 },
      { ids: behind, from: start, to: start + bars - 1, weight: 1 },
    ];
    return {
      index,
      start,
      bars,
      hold: HOLD,
      map: [50, 50],
      take: 1,
      groups,
      singers: laySingers(casting, song, index, { start, bars, hold: HOLD, groups }),
    };
  };
  const tuneFor = (laid: LaidSection, measure: number, fullness: number) => {
    const section = song.sections[laid.index];
    const sung = sectionTune(WORLD, PLACE, song, laid.index)!;
    const letter = sung.form[Math.floor((measure - laid.start) / (section.chords.length * laid.hold))];
    const { calm, busy } = letter ? tuneChanges(sung.tune, letter) : { calm: 0, busy: 0 };
    return tuneBarOn(sung, section, laid, measure, {
      range: TUNE_OCTAVES,
      position: positionAtFullness(fullness, busy, calm),
      floor: 1,
    });
  };

  describe('with one freelancer', () => {
    const roster = [bot('f1'), bot('a1', 'A'), bot('a2', 'A'), bot('b1', 'B')];

    it('every song is cast one whatever was drawn, and the freelancer is its only singer', () => {
      const kinds = new Set<string>();
      for (let place = 0; place < 40; place++) {
        const casting = castingOf(`world:${place}`, place, roster);
        kinds.add(casting.drawn);
        expect(casting.kind, `place ${place}`).toBe('one');
        expect(casting.singers, `place ${place}`).toEqual({ main: 'f1' });
      }
      // Not vacuous: the draws did vary.
      expect(kinds.size).toBeGreaterThan(1);
    });

    it('it sings every section that sings, and no other singer is laid', () => {
      const casting = castOf(roster);
      let start = START;
      let sang = 0;
      song.sections.forEach((_, index) => {
        const laid = laidFor(casting, index, start, ['a1', 'a2'], ['b1']);
        expect(laid.singers.map((s) => s.id)).toEqual(['f1']);
        const sings = sectionTune(WORLD, PLACE, song, index) !== undefined;
        for (let measure = laid.start; measure < laid.start + laid.bars; measure++) {
          const bars = sungBarsOn(world, laid, measure, partsAt(laid, measure), floors(roster), seatsAt(roster));
          expect([...bars.keys()], `section ${index} bar ${measure}`).toEqual(sings ? ['f1'] : []);
          if (sings) sang++;
        }
        start += laid.bars;
      });
      expect(sang).toBeGreaterThan(0);
    });
  });

  describe('with none', () => {
    // Two companies, nobody free. a2 is ahead of a1 in the group in front: the first robot of the group is a second
    // chair, and the first lead is behind it.
    const roster = [bot('a1', 'A'), bot('a2', 'A'), bot('a3', 'A'), bot('b1', 'B'), bot('b2', 'B')];
    const front = ['a2', 'a1', 'b1'];
    const behind = ['a3', 'b2'];
    const casting = castOf(roster);
    const chorus = laidFor(casting, 2, START, front, behind);
    const barsOf = (laid: LaidSection, measure: number, seats = seatsAt(roster)) =>
      sungBarsOn(world, laid, measure, partsAt(laid, measure), floors(roster), seats);

    it('no section has a singer', () => {
      expect(casting.singers).toEqual({});
      song.sections.forEach((_, index) => {
        expect(laidFor(casting, index, START, front, behind).singers).toEqual([]);
      });
    });

    it("on each bar of a section that sings, the first lead of the group in front has the tune's bar and nobody else has one", () => {
      let sang = 0;
      for (let measure = chorus.start; measure < chorus.start + chorus.bars; measure++) {
        const bars = barsOf(chorus, measure);
        expect([...bars.keys()], `bar ${measure}`).toEqual(['a1']);
        expect(bars.get('a1'), `bar ${measure}`).toEqual(
          tuneFor(chorus, measure, partsAt(chorus, measure).get('a1')!.fullness)
        );
        if (bars.get('a1')!.length > 0) sang++;
      }
      expect(sang).toBeGreaterThan(0);
    });

    it("the tune follows the group in front as a singer's does: it is developed by its fullness", () => {
      let moved = 0;
      for (let measure = chorus.start; measure < chorus.start + chorus.bars; measure++) {
        const at = (fullness: number) =>
          sungBarsOn(
            world,
            chorus,
            measure,
            new Map([['a1', { fullness, behind: false, own: false, fade: [1, 1] as const }]]),
            floors(roster),
            seatsAt(roster)
          ).get('a1');
        expect(at(100), `bar ${measure}`).toEqual(tuneFor(chorus, measure, 100));
        expect(at(0), `bar ${measure}`).toEqual(tuneFor(chorus, measure, 0));
        if (JSON.stringify(at(0)) !== JSON.stringify(at(100))) moved++;
      }
      expect(moved).toBeGreaterThan(0);
    });

    it('a section that sings nothing has no lead singing', () => {
      const intro = laidFor(casting, 0, START - 16, front, behind);
      for (let measure = intro.start; measure < intro.start + intro.bars; measure++) {
        expect(barsOf(intro, measure).size, `bar ${measure}`).toBe(0);
      }
    });

    it('nothing in the gap', () => {
      const gap: LaidSection = {
        index: song.sections.length,
        start: START,
        bars: 2,
        hold: 2,
        map: [],
        take: 0,
        groups: [],
        singers: [],
      };
      expect(sungBarsOn(world, gap, START, new Map(), floors(roster), seatsAt(roster)).size).toBe(0);
    });

    it("a lead's company that has nobody of it in the group in front is not read: only the group in front sings", () => {
      // b1 leads company B and is behind; a1 leads A and is in front.
      const swapped = laidFor(casting, 2, START, ['a2', 'a3'], ['b1', 'b2', 'a1']);
      const seats = seatsAt(roster);
      // a2 is a second chair, a3 a third: nobody of the group in front leads, so nobody sings the tune.
      expect(barsOf(swapped, START, seats).size).toBe(0);
    });

    it('with no seats given there is no lead, so nothing is sung', () => {
      const none = barsOf(chorus, START, new Map());
      expect(none.size).toBe(0);
    });

    it("a later lead of a company (a fourth member) is no first lead: the company's first lead sings, wherever it stands in the group", () => {
      // a4 is dealt the lead seat again (lead, second, third, lead) but names a1, whose melody it sings: it stands ahead of a1.
      const four = [bot('a1', 'A'), bot('a2', 'A'), bot('a3', 'A'), bot('a4', 'A')];
      const seats = seatsAt(four);
      expect(seats.get('a4'), 'precondition: a4 is a lead that names another').toEqual({ role: 'lead', leadId: 'a1' });
      const laidFour = laidFor(castOf(four), 2, START, ['a4', 'a2', 'a1'], ['a3']);
      const bars = sungBarsOn(world, laidFour, START, partsAt(laidFour, START), floors(four), seats);
      expect([...bars.keys()]).toEqual(['a1']);
    });

    it('a docked lead (no seat) leaves the next lead of the group in front to sing', () => {
      const docked = roster.map((r) =>
        r.id === 'a1' ? { ...r, docking: DockingState.Docked, activity: 'charging' as const } : r
      );
      const bars = sungBarsOn(world, chorus, START, partsAt(chorus, START), floors(roster), seatsAt(docked));
      // a2 takes the lead seat of company A, b1 leads B: a2 is first in the group in front.
      expect([...bars.keys()]).toEqual(['a2']);
    });
  });

  it('the fallback is not read where a singer is laid: in a seeded world no lead has a sung bar', () => {
    const roster = [bot('f1'), bot('f2'), bot('a1', 'A'), bot('a2', 'A'), bot('b1', 'B')];
    const casting = castOf(roster);
    expect(casting.singers.main).toBe('f1');
    let sung = 0;
    song.sections.forEach((_, index) => {
      const laid = laidFor(casting, index, START, ['a1', 'a2', 'b1'], []);
      for (let measure = laid.start; measure < laid.start + laid.bars; measure++) {
        const bars = sungBarsOn(world, laid, measure, partsAt(laid, measure), floors(roster), seatsAt(roster));
        expect(bars.has('a1'), `section ${index} bar ${measure}`).toBe(false);
        expect(bars.has('b1'), `section ${index} bar ${measure}`).toBe(false);
        sung += bars.size;
      }
    });
    expect(sung).toBeGreaterThan(0);
  });
});

describe('Task 49: isSungBar', () => {
  // An intro on a walk of its own (sings nothing), then a chorus of three passes: the tune's last chord ends on its
  // home landing, which ends at its chord's middle (spec §1.15).
  const song = songWith(sectionOf('intro', written('C', 'I IV'), 2), sectionOf('chorus', CHORUS, 3));
  const world = { worldKey: WORLD, place: PLACE, song };
  const INTRO = 0;
  const CHORUS_AT = 1;
  const START = 100;
  const CHORDS = CHORUS.roles.length;
  const sung = sectionTune(WORLD, PLACE, song, CHORUS_AT)!;
  const chorus = song.sections[CHORUS_AT];
  const at = (hold: 1 | 2 | 4) => ({ index: CHORUS_AT, start: START, hold });
  /** The chorus's bars of one hold, each sung or not, in order. */
  const barsOf = (hold: 1 | 2 | 4) =>
    Array.from({ length: CHORDS * hold * 3 }, (_, k) => isSungBar(world, at(hold), START + k));
  /** The step a bar's last note stops sounding on, 0 for a bar with none: the tune as written. */
  const endOf = (hold: 1 | 2 | 4, k: number) =>
    Math.max(
      0,
      ...tuneBarOn(sung, chorus, at(hold), START + k).map((e) => e.startStep + (e.sixteenths ?? 0) - 1)
    );

  it('at a hold of 1 the landing bar is not a sung bar: its note ends on the eighth sixteenth', () => {
    const last = CHORDS * 3 - 1;
    expect(endOf(1, last)).toBe(8);
    expect(barsOf(1)[last]).toBe(false);
  });

  it('at a hold of 1 a bar with a note sounding on its ninth sixteenth or later is a sung bar', () => {
    const bars = barsOf(1);
    const sounding = bars.map((_, k) => endOf(1, k) >= 9);
    expect(bars).toEqual(sounding);
    expect(bars.filter(Boolean).length).toBeGreaterThan(CHORDS);
  });

  it("at a hold of 2 the landing's bar is a sung bar and the breath's is not", () => {
    const bars = barsOf(2);
    expect(endOf(2, bars.length - 2)).toBe(16);
    expect(bars[bars.length - 2]).toBe(true);
    expect(tuneBarOn(sung, chorus, at(2), START + bars.length - 1)).toEqual([]);
    expect(bars[bars.length - 1]).toBe(false);
  });

  it("at a hold of 4 the landing's two bars are sung bars and the breath's two are not", () => {
    const bars = barsOf(4);
    expect(bars.slice(-4)).toEqual([true, true, false, false]);
    expect(tuneBarOn(sung, chorus, at(4), START + bars.length - 2)).toEqual([]);
    expect(tuneBarOn(sung, chorus, at(4), START + bars.length - 1)).toEqual([]);
  });

  it('a section that sings nothing has no sung bar, at any hold', () => {
    expect(sectionTune(WORLD, PLACE, song, INTRO)).toBeUndefined();
    for (const hold of [1, 2, 4] as const) {
      for (let k = 0; k < 2 * hold * 2; k++) {
        expect(isSungBar(world, { index: INTRO, start: START, hold }, START + k), `hold ${hold} bar ${k}`).toBe(false);
      }
    }
  });

  it('the gap, a measure before the section and a measure past it have no sung bar', () => {
    const gap = { index: song.sections.length, start: START, hold: 2 as const };
    for (let k = 0; k < 4; k++) expect(isSungBar(world, gap, START + k)).toBe(false);
    expect(isSungBar(world, at(2), START - 1)).toBe(false);
    expect(isSungBar(world, at(2), START + CHORDS * 2 * 3)).toBe(false);
  });

  // The guarantee is the type: isSungBar's `laid` is Pick<'index' | 'start' | 'hold'>, so it cannot read groups,
  // fullness or singers. This pins that a full laid section, whoever it casts, answers as the bare three fields do.
  it("does not move with the group in front's fullness or with who is cast", () => {
    const groups = (start: number, bars: number): LaidGroup[] => [{ ids: ['r5'], from: start, to: start + bars - 1, weight: 3 }];
    const bars = CHORDS * 2 * 3;
    const casts: Casting[] = [
      { drawn: 'one', kind: 'one', join: 'none', singers: { main: 'r1' } },
      { drawn: 'two', kind: 'two', join: 'none', singers: { main: 'r1', chorus: 'r2' } },
    ];
    const laidFor = (casting: Casting): LaidSection => ({
      index: CHORUS_AT,
      start: START,
      bars,
      hold: 2,
      map: [50, 50],
      take: 1,
      groups: groups(START, bars),
      singers: laySingers(casting, song, CHORUS_AT, { start: START, bars, hold: 2, groups: groups(START, bars) }),
    });
    const answers = (laid: Pick<LaidSection, 'index' | 'start' | 'hold'>) =>
      Array.from({ length: bars }, (_, k) => isSungBar(world, laid, START + k));
    expect(answers(laidFor(casts[0]))).toEqual(barsOf(2));
    expect(answers(laidFor(casts[1]))).toEqual(barsOf(2));
    expect(barsOf(2).some(Boolean)).toBe(true);
  });
});

describe('Task 50: partsOn', () => {
  // The Task 49 song: an intro that sings nothing, then a chorus of three passes. A group in front busy enough to be
  // held, one behind it, and a singer out for all of the chorus.
  const song = songWith(sectionOf('intro', written('C', 'I IV'), 2), sectionOf('chorus', CHORUS, 3));
  const world = { worldKey: WORLD, place: PLACE, song };
  const START = 100;
  const HOLD = 2;
  const CHORUS_AT = 1;
  const BARS = CHORUS.roles.length * HOLD * 3;
  const laidAt = (index: number, bars: number): LaidSection => {
    const groups: LaidGroup[] = [
      { ids: ['f1'], from: START, to: START + bars - 1, weight: 2 },
      { ids: ['b1'], from: START, to: START + bars - 1, weight: 1 },
    ];
    return {
      index,
      start: START,
      bars,
      hold: HOLD,
      map: [90, 90],
      take: 1,
      groups,
      singers: [{ id: 's1', cast: 'main', from: START, to: START + bars - 1, sings: true }],
    };
  };
  const chorus = laidAt(CHORUS_AT, BARS);
  const measures = Array.from({ length: BARS }, (_, k) => START + k);

  it('is partsAt held on a sung bar and partsAt as it is on any other', () => {
    for (const measure of measures) {
      const sung = isSungBar(world, chorus, measure);
      expect(partsOn(world, chorus, measure), `m${measure}`).toEqual(partsAt(chorus, measure, sung));
    }
  });

  it("holds the group in front to 25 on a sung bar and leaves the breath's bar as it is", () => {
    const sungBars = measures.filter((measure) => isSungBar(world, chorus, measure));
    const breath = measures.filter((measure) => !isSungBar(world, chorus, measure));
    expect(sungBars.length).toBeGreaterThan(0);
    expect(breath.length).toBeGreaterThan(0);
    for (const measure of sungBars) {
      expect(partsAt(chorus, measure).get('f1')!.fullness, `open m${measure}`).toBeGreaterThan(FULLNESS_AS_WRITTEN);
      expect(partsOn(world, chorus, measure).get('f1')!.fullness, `m${measure}`).toBe(FULLNESS_AS_WRITTEN);
    }
    for (const measure of breath) {
      expect(partsOn(world, chorus, measure).get('f1')!.fullness, `breath m${measure}`).toBe(
        partsAt(chorus, measure).get('f1')!.fullness
      );
    }
  });

  it('leaves the group behind and the singer as they are on a sung bar', () => {
    const measure = measures.find((m) => isSungBar(world, chorus, m))!;
    const open = partsAt(chorus, measure);
    const held = partsOn(world, chorus, measure);
    expect(held.get('b1')).toEqual(open.get('b1'));
    expect(held.get('s1')).toEqual(open.get('s1'));
    expect(held.get('s1')!.fullness).toBe(open.get('f1')!.fullness);
  });

  it('holds nothing in a section that sings nothing, or in the gap', () => {
    const intro = laidAt(0, 4);
    const gap = { ...laidAt(song.sections.length, 4), groups: [], singers: [] };
    for (let k = 0; k < 4; k++) {
      expect(partsOn(world, intro, START + k), `intro m${START + k}`).toEqual(partsAt(intro, START + k));
      expect(partsOn(world, gap, START + k).size, `gap m${START + k}`).toBe(0);
    }
  });
});

describe('Task 51: a section with no roles has no tune', () => {
  // A hand-laid song (the busy run's fixtures) has sections that play no chords: there is nothing to write a tune from, so
  // the section sings nothing and its bars are the band's, rather than the tune maker failing on an empty progression.
  const bare = { key: 'C' as KeyName, roles: [] as string[] };
  const song = songWith(
    { ...sectionOf('verse', bare, 2), chords: [] },
    { ...sectionOf('chorus', bare, 2), chords: [] }
  );

  it('writes no tune for a type whose written progression has no roles, and the others as ever', () => {
    expect(songTunes(WORLD, PLACE, song)).toEqual({});
    const mixed = songWith({ ...sectionOf('verse', bare, 2), chords: [] }, sectionOf('chorus', CHORUS, 2));
    expect(Object.keys(songTunes(WORLD, PLACE, mixed))).toEqual(['chorus']);
  });

  it('has no sung bar', () => {
    expect(sectionTune(WORLD, PLACE, song, 0)).toBeUndefined();
    expect(isSungBar({ worldKey: WORLD, place: PLACE, song }, { index: 0, start: 0, hold: 1 }, 0)).toBe(false);
  });
});

// ---- Task 61: isFullerPass (spec §1.17) ----

describe('Task 61: isFullerPass', () => {
  // A chorus of four chords at a hold of 2: a pass is eight bars. Section 0 is the chorus, section 1 an ending chorus.
  const SONG_61 = songWith(sectionOf('chorus', CHORUS, 3), sectionOf('chorus', CHORUS, 3, { ending: 'thin' }));
  const START_61 = 100;
  const PASS_BARS = 8;
  const laidChorus = (map: number[], bars = 24, index = 0) => ({ index, start: START_61, bars, hold: 2 as const, map });
  /** Whether each pass is fuller, a pass read on all of its bars: a pass whose bars disagree gives `undefined`. */
  const passesOf = (song: Song, section: ReturnType<typeof laidChorus>): (boolean | undefined)[] =>
    Array.from({ length: Math.ceil(section.bars / PASS_BARS) }, (_, pass) => {
      const bars = Array.from(
        { length: Math.min(PASS_BARS, section.bars - pass * PASS_BARS) },
        (_, bar) => isFullerPass(song, section, section.start + pass * PASS_BARS + bar)
      );
      return bars.every((b) => b === bars[0]) ? bars[0] : undefined;
    });

  it('is fuller on every bar of a pass whose first bar rates 67, however its later bars rate', () => {
    // 67 on the first bar, falling to 54 on the pass's last: the pass is fuller all through.
    expect(passesOf(SONG_61, laidChorus([67, 40], 16))[0]).toBe(true);
  });

  it('is plain on every bar of a pass whose first bar rates 66, however its later bars rate', () => {
    // 66 on the first bar, climbing to 77 on the pass's last: the pass is plain all through.
    const pass = passesOf(SONG_61, laidChorus([66, 90], 16));
    expect(pass[0]).toBe(false);
    expect(pass[1]).toBe(true);
  });

  it('has a climbing chorus plain at first and fuller on its last pass', () => {
    // 50 to 90 over three passes: the passes start on 50, 64 and 78.
    expect(passesOf(SONG_61, laidChorus([50, 90]))).toEqual([false, false, true]);
  });

  it('has a thinning ending fuller at first and plain once it falls through 67', () => {
    // 90 to 20 over three passes: the passes start on 90, 66 and 41.
    const ending = laidChorus([90, 20], 24, 1);
    expect(passesOf(SONG_61, ending)).toEqual([true, false, false]);
  });

  it('is in no bar of a section that is not a chorus, a connector or the gap, however high it rates', () => {
    const song = songWith(
      sectionOf('intro', CHORUS, 1, { variant: 'chorus' }),
      sectionOf('verse', VERSE, 2),
      sectionOf('bridge', BRIDGE, 2),
      sectionOf('outro', CHORUS, 1, { variant: 'before' }),
      sectionOf('verseIntro', VERSE, 1, { connector: 'needed' })
    );
    for (let index = 0; index < song.sections.length; index++) {
      for (let bar = 0; bar < 16; bar++) {
        const at = START_61 + bar;
        expect(isFullerPass(song, laidChorus([95, 95], 16, index), at), `${song.sections[index].type} bar ${bar}`).toBe(false);
      }
    }
    const gap = { index: song.sections.length, start: START_61, bars: 5, hold: 2 as const, map: [] };
    for (let bar = 0; bar < 5; bar++) expect(isFullerPass(song, gap, START_61 + bar), `gap bar ${bar}`).toBe(false);
  });

  it('is in no measure outside the chorus', () => {
    const section = laidChorus([90, 90], 16);
    expect(isFullerPass(SONG_61, section, START_61 - 1)).toBe(false);
    expect(isFullerPass(SONG_61, section, START_61)).toBe(true);
    expect(isFullerPass(SONG_61, section, START_61 + 15)).toBe(true);
    expect(isFullerPass(SONG_61, section, START_61 + 16)).toBe(false);
  });
});

// ---- Task 62: the harmony's bar (spec §1.17) ----

describe('Task 62: the harmony', () => {
  // A verse, then a chorus of four chords at a hold of 2 and three passes: 24 bars, a pass eight. Its map climbs 50 to 90,
  // so its passes start on 50, 64 and 78: only the last is fuller (67 and over).
  const song = songWith(sectionOf('verse', VERSE, 2), sectionOf('chorus', CHORUS, 3));
  const HOLD = 2;
  const CHORUS_BARS = 24;
  const PASS_BARS = 8;
  const START = 200;
  const ROSTER = ['r1', 'r2', 'r3', 'r4'].map((id) => ({ id, floor: 1 }));
  // The song drew a harmony (or the pin forced one: castingOf, laySingers). Laid, it is on the main singer as `adds`.
  const TWO: Casting = { drawn: 'two', kind: 'two', join: 'harmony', singers: { main: 'r1', chorus: 'r2' } };
  const ONE: Casting = { drawn: 'one', kind: 'one', join: 'harmony', singers: { main: 'r1' } };
  const worldOf = (): SungWorld => ({ worldKey: WORLD, place: PLACE, song });
  /** Section `index` laid at `start` under `casting`, its map `map` and a group in front of `r4` alone. */
  const laidWith = (casting: Casting, index: number, start: number, map: number[] = [50, 90]): LaidSection => {
    const bars = song.sections[index].chords.length * song.sections[index].passes * HOLD;
    const groups: LaidGroup[] = [{ ids: ['r4'], from: start, to: start + bars - 1, weight: 3 }];
    return { index, start, bars, hold: HOLD, map, take: 1, groups, singers: laySingers(casting, song, index, { start, bars, hold: HOLD, groups }) };
  };
  const heldAt = (fullness: number, ...ids: string[]): ReadonlyMap<string, Part> =>
    new Map(ids.map((id) => [id, { fullness, behind: false, own: true, fade: [1, 1] as const }]));
  const PARTS = heldAt(FULLNESS_AS_WRITTEN, 'r1', 'r2', 'r3');
  const CHORUS_TWO = laidWith(TWO, 1, START);
  // The chord as the engine reads it (chordAt's reader), not counted again here.
  const chordOn = (measure: number) => chordInSection(song.sections[1], { start: START, hold: HOLD }, measure);
  /** The tune's bar the chorus singer sings on `measure`, as the spec reads it (§1.6, §1.7): in octaves 3 to 6. */
  const tuneAt = (laid: LaidSection, measure: number, fullness = FULLNESS_AS_WRITTEN) => {
    const section = song.sections[laid.index];
    const sung = sectionTune(WORLD, PLACE, song, laid.index)!;
    const letter = sung.form[Math.floor((measure - laid.start) / (section.chords.length * laid.hold))];
    const { calm, busy } = letter ? tuneChanges(sung.tune, letter) : { calm: 0, busy: 0 };
    return tuneBarOn(sung, section, laid, measure, { range: TUNE_OCTAVES, position: positionAtFullness(fullness, busy, calm), floor: 1 });
  };
  /** The harmony's bar the main singer sings on `measure`: the tune's bar through the second chair's rule (§1.17). */
  const harmonyAt = (laid: LaidSection, measure: number) => {
    const chord = chordOn(measure);
    return chairEvents(chord.notes, tuneAt(laid, measure), 'second', seatChair(WORLD, 'r1'), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones);
  };
  const partOf = (world: SungWorld, laid: LaidSection, measure: number, id = 'r1') =>
    singerPartOn(world, laid, measure, laid.singers.find((s) => s.id === id)!);
  const bars = (world: SungWorld, laid: LaidSection, measure: number) => sungBarsOn(world, laid, measure, PARTS, ROSTER);

  it("on a fuller pass the main singer's sung bar is chairEvents of the tune's bar at the role second with its own seatChair", () => {
    let differs = 0;
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      const measure = START + k;
      expect(partOf(worldOf(), CHORUS_TWO, measure), `part on bar ${k}`).toBe('harmony');
      const sung = bars(worldOf(), CHORUS_TWO, measure);
      expect(sung.get('r1'), `bar ${k}`).toEqual(harmonyAt(CHORUS_TWO, measure));
      // The chorus singer is still on the tune, beside it.
      expect(sung.get('r2'), `tune on bar ${k}`).toEqual(tuneAt(CHORUS_TWO, measure));
      if (JSON.stringify(harmonyAt(CHORUS_TWO, measure)) !== JSON.stringify(tuneAt(CHORUS_TWO, measure))) differs++;
    }
    // Not vacuous: the harmony is no copy of the tune.
    expect(differs).toBeGreaterThan(0);
  });

  it("Listening board Task 21k: under busiest the harmony is moved from the busiest tune's bar, as the tune singer sings it", () => {
    let busier = 0;
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      const measure = START + k;
      const sung = bars({ ...worldOf(), develop: 'busiest' }, CHORUS_TWO, measure);
      const section = song.sections[1];
      const tuneOf = sectionTune(WORLD, PLACE, song, 1)!;
      const letter = tuneOf.form[Math.floor((measure - START) / (section.chords.length * HOLD))];
      const { busy } = tuneChanges(tuneOf.tune, letter!);
      const tune = tuneBarOn(tuneOf, section, CHORUS_TWO, measure, { range: TUNE_OCTAVES, position: busy, floor: 1 });
      const chord = chordOn(measure);
      expect(sung.get('r2'), `tune on bar ${k}`).toEqual(tune);
      expect(sung.get('r1'), `harmony on bar ${k}`).toEqual(
        chairEvents(chord.notes, tune, 'second', seatChair(WORLD, 'r1'), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones)
      );
      if (JSON.stringify(tune) !== JSON.stringify(tuneAt(CHORUS_TWO, measure))) busier++;
    }
    // Not vacuous: the busiest tune differs from the tune at 25 on some bar of the fuller pass.
    expect(busier).toBeGreaterThan(0);
  });

  it('on any other pass of the chorus the main singer has no bar and plays its own melody', () => {
    for (let k = 0; k < 2 * PASS_BARS; k++) {
      const measure = START + k;
      expect(partOf(worldOf(), CHORUS_TWO, measure), `part on bar ${k}`).toBe('own');
      expect(bars(worldOf(), CHORUS_TWO, measure).has('r1'), `bar ${k}`).toBe(false);
    }
  });

  it('is on from the pass 67 opens on, whatever the pass rates after, and off when it opens on 66', () => {
    // 67 falling to 20: the first pass opens on 67 and is fuller all through; the second opens on 52 and is plain.
    const falling = laidWith(TWO, 1, START, [67, 20]);
    for (let k = 0; k < PASS_BARS; k++) expect(partOf(worldOf(), falling, START + k), `bar ${k}`).toBe('harmony');
    for (let k = PASS_BARS; k < CHORUS_BARS; k++) expect(partOf(worldOf(), falling, START + k), `bar ${k}`).toBe('own');
    const under = laidWith(TWO, 1, START, [66, 66]);
    for (let k = 0; k < CHORUS_BARS; k++) expect(partOf(worldOf(), under, START + k), `bar ${k}`).toBe('own');
  });

  it("every harmony note starts and ends with the tune's note and is a chord tone of its bar's chord; where the tune rests the harmony rests", () => {
    let notes = 0;
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      const measure = START + k;
      const tune = tuneAt(CHORUS_TWO, measure);
      const harmony = bars(worldOf(), CHORUS_TWO, measure).get('r1')!;
      expect(harmony.length, `notes on bar ${k}`).toBe(tune.length);
      harmony.forEach((event, i) => {
        notes++;
        expect(event.startStep, `start, bar ${k} note ${i}`).toBe(tune[i].startStep);
        expect(event.sixteenths, `length, bar ${k} note ${i}`).toBe(tune[i].sixteenths);
        expect(event.length, `length, bar ${k} note ${i}`).toBe(tune[i].length);
        expect(chordOn(measure).tones[event.noteIndex], `chord tone, bar ${k} note ${i}`).toBe(true);
      });
    }
    expect(notes).toBeGreaterThan(0);
    // The breath at the chorus's last bar: the tune rests, so the harmony is there and empty.
    const breath = bars(worldOf(), CHORUS_TWO, START + CHORUS_BARS - 1);
    expect(breath.get('r2')).toEqual([]);
    expect(breath.get('r1')).toEqual([]);
  });

  it('the harmony is the main singer in the range of the tune: octaves 3 to 6', () => {
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      for (const event of bars(worldOf(), CHORUS_TWO, START + k).get('r1')!) {
        expect(event.octave).toBeGreaterThanOrEqual(TUNE_OCTAVES[0]);
        expect(event.octave).toBeLessThanOrEqual(TUNE_OCTAVES[1]);
      }
    }
  });

  it('a song cast one adds nothing: the main singer sings the chorus, and no other singer is on the harmony', () => {
    const one = laidWith(ONE, 1, START);
    for (let k = 0; k < CHORUS_BARS; k++) {
      const measure = START + k;
      expect(partOf(worldOf(), one, measure), `bar ${k}`).toBe('tune');
      expect([...bars(worldOf(), one, measure).keys()], `bar ${k}`).toEqual(['r1']);
    }
  });

  it('a song that drew none adds nothing', () => {
    const chorus = laidWith({ ...TWO, join: 'none' }, 1, START);
    for (let k = 0; k < CHORUS_BARS; k++) {
      expect(partOf(worldOf(), chorus, START + k), `bar ${k}`).toBe('own');
      expect(bars(worldOf(), chorus, START + k).has('r1'), `bar ${k}`).toBe(false);
    }
  });

  it('the part is the one laid with the singers, drawn or pinned: no reader draws it again', () => {
    const last = START + CHORUS_BARS - 2;
    const spell = { start: START, bars: CHORUS_BARS, hold: HOLD as 2, groups: [] as LaidGroup[] };
    const part = (join?: string) => {
      const casting = castingOf(WORLD, PLACE, FREE_THREE, { progressions: {}, cast: 'two', ...(join ? { join } : {}) });
      const section = { ...CHORUS_TWO, singers: laySingers(casting, song, 1, spell) };
      return partOf(worldOf(), section, last);
    };
    expect(part('harmony')).toBe('harmony');
    expect(part('none')).toBe('own');
    expect(part('counter')).toBe('counter');
    const drawn = castingOf(WORLD, PLACE, FREE_THREE, { progressions: {}, cast: 'two' }).join;
    expect(part()).toBe(drawn === 'none' ? 'own' : drawn);
  });

  it('a harmony follows a tune: with nobody singing it on the bar, the main singer is not on a harmony', () => {
    const measure = START + 2 * PASS_BARS;
    const nobody: LaidSection = { ...CHORUS_TWO, singers: CHORUS_TWO.singers.filter((s) => s.id === 'r1') };
    expect(partOf(worldOf(), nobody, measure)).toBe('own');
    expect(bars(worldOf(), nobody, measure).size).toBe(0);
    // The chorus singer's spell is over before the bar: the same.
    const gone: LaidSection = {
      ...CHORUS_TWO,
      singers: CHORUS_TWO.singers.map((s) => (s.id === 'r2' ? { ...s, to: measure - 1 } : s)),
    };
    expect(partOf(worldOf(), gone, measure)).toBe('own');
  });

  it('no section but a chorus has a harmony, and the verse is sung whole by the main singer', () => {
    const verse = laidWith(TWO, 0, START - 16);
    for (let m = verse.start; m < verse.start + verse.bars; m++) {
      expect(partOf(worldOf(), verse, m), `bar ${m - verse.start}`).toBe('tune');
    }
  });

  it('the harmony is read inside the main singer\'s spell: none before it or after it', () => {
    const short: LaidSection = {
      ...CHORUS_TWO,
      singers: CHORUS_TWO.singers.map((s) => (s.id === 'r1' ? { ...s, from: START + 18, to: START + 20 } : s)),
    };
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      const inSpell = k >= 18 && k <= 20;
      expect(bars(worldOf(), short, START + k).has('r1'), `bar ${k}`).toBe(inSpell);
    }
  });

  it('a main singer the roster no longer holds, or with no part on the bar, has no harmony', () => {
    const measure = START + 2 * PASS_BARS;
    expect(sungBarsOn(worldOf(), CHORUS_TWO, measure, PARTS, ROSTER.filter((r) => r.id !== 'r1')).has('r1')).toBe(false);
    expect(sungBarsOn(worldOf(), CHORUS_TWO, measure, heldAt(FULLNESS_AS_WRITTEN, 'r2'), ROSTER).has('r1')).toBe(false);
  });

  it("the harmony follows the tune as the chorus singer's group in front develops it", () => {
    const measure = START + 2 * PASS_BARS;
    for (const fullness of [0, 24, 60, 100]) {
      const parts = heldAt(fullness, 'r1', 'r2');
      const chord = chordOn(measure);
      expect(sungBarsOn(worldOf(), CHORUS_TWO, measure, parts, ROSTER).get('r1'), `at ${fullness}`).toEqual(
        chairEvents(chord.notes, tuneAt(CHORUS_TWO, measure, fullness), 'second', seatChair(WORLD, 'r1'), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones)
      );
    }
  });
});

// ---- Task 68: the counter-melody's bar (spec §1.18) ----

describe('Task 68: the counter-melody', () => {
  // The same chorus as Task 62's: four chords at a hold of 2 and three passes (a pass eight bars), its map 50 to 90, so
  // only the last pass is fuller. The song drew a counter-melody: laid on the main singer as `adds`.
  const song = songWith(sectionOf('verse', VERSE, 2), sectionOf('chorus', CHORUS, 3));
  const HOLD = 2;
  const CHORUS_BARS = 24;
  const PASS_BARS = 8;
  const START = 200;
  const ROSTER = ['r1', 'r2', 'r3', 'r4'].map((id) => ({ id, floor: 1 }));
  const TWO: Casting = { drawn: 'two', kind: 'two', join: 'counter', singers: { main: 'r1', chorus: 'r2' } };
  const ONE: Casting = { drawn: 'one', kind: 'one', join: 'counter', singers: { main: 'r1' } };
  const worldOf = (): SungWorld => ({ worldKey: WORLD, place: PLACE, song });
  const laidWith = (casting: Casting, index: number, start: number, map: number[] = [50, 90]): LaidSection => {
    const bars = song.sections[index].chords.length * song.sections[index].passes * HOLD;
    const groups: LaidGroup[] = [{ ids: ['r4'], from: start, to: start + bars - 1, weight: 3 }];
    return { index, start, bars, hold: HOLD, map, take: 1, groups, singers: laySingers(casting, song, index, { start, bars, hold: HOLD, groups }) };
  };
  const held = (fullness: number, ...ids: string[]): ReadonlyMap<string, Part> =>
    new Map(ids.map((id) => [id, { fullness, behind: false, own: true, fade: [1, 1] as const }]));
  const PARTS = held(FULLNESS_AS_WRITTEN, 'r1', 'r2', 'r3');
  const CHORUS_TWO = laidWith(TWO, 1, START);
  const partOf = (laid: LaidSection, measure: number, id = 'r1') =>
    singerPartOn(worldOf(), laid, measure, laid.singers.find((s) => s.id === id)!);
  const bars = (laid: LaidSection, measure: number, parts = PARTS) => sungBarsOn(worldOf(), laid, measure, parts, ROSTER);
  /** The counter-melody's bar on `measure`, as the spec reads it (§1.18): the pass's letter, undeveloped, in the tune's
   *  octaves 3 to 6 and the main singer's, the same. */
  const counterAt = (laid: LaidSection, measure: number) => {
    const section = song.sections[laid.index];
    const sung = sectionTune(WORLD, PLACE, song, laid.index)!;
    const letter = sung.form[Math.floor((measure - laid.start) / (section.chords.length * laid.hold))];
    // the chord and the bar counted here from the spec (a chord is `hold` bars, round and round), not by the engine's own helper
    const at = {
      chord: Math.floor((measure - laid.start) / laid.hold) % section.chords.length,
      bar: (measure - laid.start) % laid.hold,
      hold: laid.hold as 2,
    };
    return counterBar(sung.tune, sung.style, letter, section, at, TUNE_OCTAVES, TUNE_OCTAVES[1]);
  };
  const tuneAt = (laid: LaidSection, measure: number) => {
    const section = song.sections[laid.index];
    const sung = sectionTune(WORLD, PLACE, song, laid.index)!;
    const letter = sung.form[Math.floor((measure - laid.start) / (section.chords.length * laid.hold))];
    const { calm, busy } = tuneChanges(sung.tune, letter);
    return tuneBarOn(sung, section, laid, measure, { range: TUNE_OCTAVES, position: positionAtFullness(FULLNESS_AS_WRITTEN, busy, calm), floor: 1 });
  };

  it("in a song cast two that drew counter, the main singer's bar on a fuller pass of the chorus is the counter-melody's", () => {
    let differs = 0;
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      const measure = START + k;
      expect(partOf(CHORUS_TWO, measure), `part on bar ${k}`).toBe('counter');
      const sung = bars(CHORUS_TWO, measure);
      expect(sung.get('r1'), `bar ${k}`).toEqual(counterAt(CHORUS_TWO, measure));
      // the chorus singer is still on the tune, beside it
      expect(sung.get('r2'), `tune on bar ${k}`).toEqual(tuneAt(CHORUS_TWO, measure));
      if (JSON.stringify(counterAt(CHORUS_TWO, measure)) !== JSON.stringify(tuneAt(CHORUS_TWO, measure))) differs++;
    }
    // Not vacuous: the counter-melody is no copy of the tune.
    expect(differs).toBeGreaterThan(0);
    expect(counterAt(CHORUS_TWO, START + 2 * PASS_BARS).length).toBeGreaterThan(0);
  });

  it('on any other pass of the chorus the main singer has no bar and plays its own melody', () => {
    for (let k = 0; k < 2 * PASS_BARS; k++) {
      expect(partOf(CHORUS_TWO, START + k), `part on bar ${k}`).toBe('own');
      expect(bars(CHORUS_TWO, START + k).has('r1'), `bar ${k}`).toBe(false);
    }
  });

  it("reads each pass's own letter: with every pass fuller the bar follows the form", () => {
    const fuller = laidWith(TWO, 1, START, [90, 90]);
    const sung = sectionTune(WORLD, PLACE, song, 1)!;
    const passes = [0, 1, 2].map((p) => bars(fuller, START + p * PASS_BARS).get('r1'));
    passes.forEach((bar, p) => {
      expect(bar, `pass ${p + 1}`).toEqual(counterAt(fuller, START + p * PASS_BARS));
    });
    expect(new Set(sung.form).size).toBeGreaterThan(1);
    expect(JSON.stringify(passes[0])).not.toBe(JSON.stringify(passes[1]));
  });

  it('is not developed: the same bar at any fullness of the groups in front', () => {
    const measure = START + 2 * PASS_BARS;
    for (const fullness of [0, 24, 60, 100]) {
      expect(bars(CHORUS_TWO, measure, held(fullness, 'r1', 'r2')).get('r1'), `at ${fullness}`).toEqual(counterAt(CHORUS_TWO, measure));
    }
  });

  it('a song that drew harmony still sings the harmony, and one that drew none adds nothing', () => {
    const measure = START + 2 * PASS_BARS;
    expect(partOf(laidWith({ ...TWO, join: 'harmony' }, 1, START), measure)).toBe('harmony');
    expect(partOf(laidWith({ ...TWO, join: 'none' }, 1, START), measure)).toBe('own');
  });

  it('join:counter forces it, whatever the song drew', () => {
    const measure = START + 2 * PASS_BARS;
    const spell = { start: START, bars: CHORUS_BARS, hold: HOLD as 2, groups: [] as LaidGroup[] };
    const casting = castingOf(WORLD, PLACE, FREE_THREE, { progressions: {}, cast: 'two', join: 'counter' });
    expect(casting.join).toBe('counter');
    const section = { ...CHORUS_TWO, singers: laySingers(casting, song, 1, spell) };
    expect(partOf(section, measure)).toBe('counter');
    expect(bars(section, measure).get('r1')).toEqual(counterAt(section, measure));
  });

  it('a song cast one adds nothing: the main singer sings the chorus', () => {
    const one = laidWith(ONE, 1, START);
    for (let k = 0; k < CHORUS_BARS; k++) {
      expect(partOf(one, START + k), `bar ${k}`).toBe('tune');
      expect([...bars(one, START + k).keys()], `bar ${k}`).toEqual(['r1']);
    }
  });

  it('follows a tune: with nobody singing it on the bar, or the main singer out of its spell, there is no counter-melody', () => {
    const measure = START + 2 * PASS_BARS;
    const nobody: LaidSection = { ...CHORUS_TWO, singers: CHORUS_TWO.singers.filter((s) => s.id === 'r1') };
    expect(partOf(nobody, measure)).toBe('own');
    expect(bars(nobody, measure).size).toBe(0);
    const short: LaidSection = {
      ...CHORUS_TWO,
      singers: CHORUS_TWO.singers.map((s) => (s.id === 'r1' ? { ...s, from: START + 18, to: START + 20 } : s)),
    };
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      expect(bars(short, START + k).has('r1'), `bar ${k}`).toBe(k >= 18 && k <= 20);
    }
  });

  it('a main singer the roster no longer holds, or with no part on the bar, has no counter-melody', () => {
    const measure = START + 2 * PASS_BARS;
    expect(sungBarsOn(worldOf(), CHORUS_TWO, measure, PARTS, ROSTER.filter((r) => r.id !== 'r1')).has('r1')).toBe(false);
    expect(sungBarsOn(worldOf(), CHORUS_TWO, measure, held(FULLNESS_AS_WRITTEN, 'r2'), ROSTER).has('r1')).toBe(false);
  });

  it('no note is over octave 6 or under octave 3, the tune’s range, and in the chorus’s last bar the tune rests and the main singer is still on the counter-melody', () => {
    for (let k = 2 * PASS_BARS; k < CHORUS_BARS; k++) {
      for (const event of bars(CHORUS_TWO, START + k).get('r1')!) {
        expect(event.octave).toBeLessThanOrEqual(TUNE_OCTAVES[1]);
        expect(event.octave).toBeGreaterThanOrEqual(TUNE_OCTAVES[0]);
      }
    }
    // The tune rests in the breath; the main singer is on the counter-melody's bar for it, whose walk down has jumped
    // up an octave where it reached octave 3 (out of the bass).
    const breath = bars(CHORUS_TWO, START + CHORUS_BARS - 1);
    expect(breath.get('r2')).toEqual([]);
    expect(breath.get('r1')).toEqual(counterAt(CHORUS_TWO, START + CHORUS_BARS - 1));
  });

  describe('the main singer is read as in front while it plays the added part (review of Tasks 66 to 71, his word)', () => {
    const measuresOf = (laid: LaidSection) => Array.from({ length: laid.bars }, (_, k) => laid.start + k);
    const behindOf = (laid: LaidSection, measure: number, id: string) => partsOn(worldOf(), laid, measure).get(id)?.behind;

    it('is in front on every bar of a pass it plays the counter-melody, and behind on the bars it plays its own melody', () => {
      // map 50 to 90: only the last pass is fuller, so the first two passes are the main singer's own melody
      const own = measuresOf(CHORUS_TWO).filter((m) => partOf(CHORUS_TWO, m) === 'own');
      const added = measuresOf(CHORUS_TWO).filter((m) => partOf(CHORUS_TWO, m) === 'counter');
      expect(own.length).toBeGreaterThan(0);
      expect(added.length).toBe(PASS_BARS);
      for (const m of own) expect(behindOf(CHORUS_TWO, m, 'r1'), `own m${m}`).toBe(true);
      for (const m of added) expect(behindOf(CHORUS_TWO, m, 'r1'), `counter m${m}`).toBe(false);
    });

    it('does the same for a harmony', () => {
      const laid = laidWith({ ...TWO, join: 'harmony' }, 1, START);
      const added = measuresOf(laid).filter((m) => partOf(laid, m) === 'harmony');
      expect(added.length).toBe(PASS_BARS);
      for (const m of added) expect(behindOf(laid, m, 'r1'), `harmony m${m}`).toBe(false);
      for (const m of measuresOf(laid).filter((n) => partOf(laid, n) === 'own')) expect(behindOf(laid, m, 'r1'), `own m${m}`).toBe(true);
    });

    it('moves nothing else: every other part is partsAt as it is, and the added singer keeps its fullness and own melody', () => {
      for (const m of measuresOf(CHORUS_TWO)) {
        const sung = isSungBar(worldOf(), CHORUS_TWO, m);
        const open = partsAt(CHORUS_TWO, m, sung);
        const read = partsOn(worldOf(), CHORUS_TWO, m);
        expect([...read.keys()], `m${m}`).toEqual([...open.keys()]);
        for (const [id, part] of read) {
          const was = open.get(id)!;
          expect(part, `m${m} ${id}`).toEqual(id === 'r1' && partOf(CHORUS_TWO, m) === 'counter' ? { ...was, behind: false } : was);
        }
      }
    });

    it('is behind when the song drew no added part, and when nobody sings the tune on the bar', () => {
      const none = laidWith({ ...TWO, join: 'none' }, 1, START, [90, 90]);
      for (const m of measuresOf(none)) expect(behindOf(none, m, 'r1'), `none m${m}`).toBe(true);
      const nobody: LaidSection = { ...CHORUS_TWO, singers: CHORUS_TWO.singers.filter((s) => s.id === 'r1') };
      for (const m of measuresOf(nobody)) expect(behindOf(nobody, m, 'r1'), `nobody m${m}`).toBe(true);
    });

    it('the tune singer stays in front and the group in front is as it was', () => {
      for (const m of measuresOf(CHORUS_TWO)) {
        expect(behindOf(CHORUS_TWO, m, 'r2'), `r2 m${m}`).toBe(false);
        expect(behindOf(CHORUS_TWO, m, 'r4'), `r4 m${m}`).toBe(false);
      }
    });
  });
});

// ---- Pitch walk Task 7: sectionNeeds, what a section will sing, before it is built (docs/specs/THE_PITCH_WALK.md §1.6) ----

describe('Pitch walk Task 7: sectionNeeds', () => {
  const where = { worldKey: WORLD, place: PLACE };
  const tunes = tunesFor(where, { verse: VERSE, chorus: CHORUS, bridge: BRIDGE }, HYMN_EACH);
  const writtenByType = { verse: VERSE, chorus: CHORUS, bridge: BRIDGE };
  const none = (section: SongSection, beforeType?: TuneType) =>
    sectionNeeds(section, tunes, writtenByType, HYMN_EACH, beforeType);

  it('a chorus needs its A and B, at its own colours', () => {
    const chorus = sectionOf('chorus', CHORUS, 2, {}, 2);
    expect(none(chorus)).toEqual(tuneNeeds(tunes.chorus!, CHORUS, 2, ['A', 'B']));
  });

  // A written tune walks the step scale, so it sings notes that are not front tones and needs them. This tune has one
  // such note placed by hand: a degree of a chord's step scale, sung first in A.
  const singing = (tune: Tune, chord: number, degree: number): Tune => ({
    ...tune,
    A: {
      ...tune.A,
      notes: [{ chord, slot: 0, slots: 4, tone: { degree, octave: 0 } }, ...tune.A.notes],
    },
  });

  it('a chorus\'s answer follows a tune with a note placed by hand: a note on a chord the written tune does not sing', () => {
    const chorus = sectionOf('chorus', CHORUS, 2, {}, 2);
    // The first chord and degree of its step scale that the written tune does not need and a hand-placed note does (a
    // chord's own tones are never needs; the tune is a seeded walk, so which notes it sings is its own).
    const base = none(chorus)!;
    const found = CHORUS.roles
      .flatMap((role, chord) => stepScale(role, CHORUS.key).map((pc, degree) => ({ chord, degree, pc })))
      .find(
        ({ chord, degree, pc }) =>
          !base[chord].includes(pc) &&
          tuneNeeds(singing(tunes.chorus!, chord, degree), CHORUS, 2, ['A', 'B'])[chord].includes(pc)
      );
    expect(found).toBeDefined();
    const { chord, degree, pc } = found!;
    const placed = singing(tunes.chorus!, chord, degree);
    const answer = sectionNeeds(chorus, { ...tunes, chorus: placed }, writtenByType, HYMN_EACH)!;
    expect(answer).toEqual(tuneNeeds(placed, CHORUS, 2, ['A', 'B']));
    expect(answer[chord]).toContain(pc);
    // The written tune alone does not sing the note that the hand-placed one adds.
    expect(base[chord]).not.toContain(pc);
  });

  it('a doubled chorus needs what a chorus needs: its A and B, at its own colours', () => {
    const doubled = sectionOf('chorus', CHORUS, 4, { doubled: true }, 2);
    expect(none(doubled)).toEqual(tuneNeeds(tunes.chorus!, CHORUS, 2, ['A', 'B']));
  });

  it('the ending chorus (a thinning ending) needs its A and B too', () => {
    const ending = sectionOf('chorus', CHORUS, 2, { ending: 'thin' }, 1);
    expect(none(ending)).toEqual(tuneNeeds(tunes.chorus!, CHORUS, 1, ['A', 'B']));
  });

  it('a verse and a bridge need their own A and B', () => {
    expect(none(sectionOf('verse', VERSE, 2, {}, 2))).toEqual(tuneNeeds(tunes.verse!, VERSE, 2, ['A', 'B']));
    expect(none(sectionOf('bridge', BRIDGE, 1, {}, 1))).toEqual(tuneNeeds(tunes.bridge!, BRIDGE, 1, ['A', 'B']));
  });

  it('an intro that plays the chorus needs the chorus A only, at the intro\'s own colours (one colour counts the second)', () => {
    // The chorus on its own, its A singing the D of the iii7 (degree 3 of its step scale, its second colour) by hand:
    // one colour needs it and two do not, so the two differ.
    const sung = tunesFor(where, { chorus: CHORUS }, HYMN_EACH);
    const alone = { chorus: singing(sung.chorus!, 2, 3) };
    const intro = sectionOf('intro', CHORUS, 1, { variant: 'chorus' }, 1);
    expect(sectionNeeds(intro, alone, { chorus: CHORUS }, HYMN_EACH)).toEqual(tuneNeeds(alone.chorus!, CHORUS, 1, ['A']));
    expect(tuneNeeds(alone.chorus!, CHORUS, 1, ['A'])).not.toEqual(tuneNeeds(alone.chorus!, CHORUS, 2, ['A']));
  });

  it('an outro that plays the section before needs that tune on its chords but the last, the last chord [] (both ideas)', () => {
    const outro = sectionOf('outro', VERSE, 1, { variant: 'before' }, 2);
    const relanded2 = relanded(tunes.verse!, TUNE_STYLES.hymn, VERSE);
    const full = tuneNeeds(relanded2, VERSE, 2, ['A', 'B']);
    expect(none(outro, 'verse')).toEqual([...full.slice(0, -1), []]);
    expect(none(outro, 'verse')![3]).toEqual([]);
  });

  it('answers as many lists as the section has chords, whenever it answers', () => {
    expect(none(sectionOf('chorus', CHORUS, 2))!.length).toBe(CHORUS.roles.length);
    expect(none(sectionOf('outro', VERSE, 1, { variant: 'before' }), 'verse')!.length).toBe(VERSE.roles.length);
  });

  it('an intro or an outro on a walk of its own needs nothing', () => {
    expect(none(sectionOf('intro', CHORUS, 1))).toBeUndefined();
    expect(none(sectionOf('outro', VERSE, 1), 'verse')).toBeUndefined();
  });

  it('an intro whose chord count differs from the chorus\'s needs nothing', () => {
    const short = written('F', 'IV V');
    expect(none(sectionOf('intro', short, 1, { variant: 'chorus' }))).toBeUndefined();
  });

  it('an outro whose chord count differs from the verse\'s needs nothing', () => {
    const short = written('C', 'I V');
    expect(none(sectionOf('outro', short, 1, { variant: 'before' }), 'verse')).toBeUndefined();
  });

  it('a connector needs nothing', () => {
    expect(none({ ...sectionOf('verse', VERSE, 1), connector: 'needed' })).toBeUndefined();
  });

  it('a section whose chord count is not its tune\'s written progression\'s needs nothing', () => {
    const shortVerse = sectionOf('verse', written('C', 'I V'), 1);
    expect(none(shortVerse)).toBeUndefined();
  });

  it('a type with no tune needs nothing', () => {
    expect(
      sectionNeeds(sectionOf('bridge', BRIDGE, 1), { verse: tunes.verse }, writtenByType, HYMN_EACH)
    ).toBeUndefined();
  });
});

// ---- Listening board Task 8a: a tune's style reaches its readers from the song (AUDIO_OVERHAUL_LISTENING_BOARD §1.3) ----

describe("Listening board Task 8a: a tune's style reaches its readers from the song", () => {
  const MADE_UP_CHARACTER = 'made-up' as SongCharacter;
  const MADE_UP = TUNE_STYLES[MADE_UP_CHARACTER];
  /** A style no table holds, not even this file's mock: a window of 2 behind and 9 ahead, landings of 4 slots, every B
   *  the swap. Its tune names it, and reading that name back would find nothing. */
  const UNFILED: TuneStyle = {
    ...TUNE_STYLES.hymn,
    id: 'unfiled' as SongCharacter,
    window: { behind: 2, ahead: 9 },
    landingSlots: 4,
    bSwapOdds: 1,
  };
  // The chorus ends on vi7; an outro plays its chords with the last swapped for one that ends: I.
  const ENDED = written('F', 'IV V iii7 I');

  it("sectionTune's style is songStyles' for the type it sings: a made-up chorus, and the outro that plays it", () => {
    const song = songWith(
      sectionOf('verse', VERSE, 2),
      sectionOf('chorus', CHORUS, 3, { character: MADE_UP_CHARACTER }),
      sectionOf('outro', ENDED, 1, { variant: 'before' })
    );
    expect(sectionTune(WORLD, PLACE, song, 0)?.style).toBe(TUNE_STYLES.hymn);
    expect(sectionTune(WORLD, PLACE, song, 1)?.style).toBe(MADE_UP);
    expect(sectionTune(WORLD, PLACE, song, 1)?.style).toBe(songStyles(song).chorus);
    const outro = sectionTune(WORLD, PLACE, song, 2)!;
    expect(outro.style).toBe(MADE_UP);
    // The outro lands its borrowed tune by the made-up style: landings that long, from the chorus as written.
    const chorus = songTunes(WORLD, PLACE, song).chorus!;
    expect(outro.tune).toEqual(relanded(chorus, MADE_UP, ENDED, CHORUS));
  });

  /** A chorus whose tune is written in UNFILED, as a candidate's is, and what it sings: made by hand. */
  const chorus = sectionOf('chorus', CHORUS, 2);
  const tune = writeTune(CHORUS, UNFILED, streamOf('unfiled'));
  const sung = { type: 'chorus' as const, tune, form: 'aB', style: UNFILED };
  const LAID = { start: 40, hold: 2 } as const;
  const MEASURES = Array.from({ length: CHORUS.roles.length * 2 * 2 }, (_, k) => LAID.start + k);
  const MID = { range: OCTAVE_REGISTERS.mid };

  it('tuneBarOn reads a tune in a style no table holds, as tuneBar handed that style', () => {
    for (const measure of MEASURES) {
      const pass = Math.floor((measure - LAID.start) / (CHORUS.roles.length * LAID.hold));
      const chord = Math.floor((measure - LAID.start) / LAID.hold) % CHORUS.roles.length;
      const at = { chord, bar: (measure - LAID.start) % LAID.hold, hold: LAID.hold };
      expect(tuneBarOn(sung, chorus, LAID, measure, MID)).toEqual(
        tuneBar(tune, UNFILED, sung.form[pass], chorus, at, MID)
      );
    }
  });

  it('counterBarOn reads it too, as counterBar handed that style', () => {
    for (const measure of MEASURES) {
      const pass = Math.floor((measure - LAID.start) / (CHORUS.roles.length * LAID.hold));
      const chord = Math.floor((measure - LAID.start) / LAID.hold) % CHORUS.roles.length;
      const at = { chord, bar: (measure - LAID.start) % LAID.hold, hold: LAID.hold };
      expect(counterBarOn(sung, chorus, LAID, measure, TUNE_OCTAVES, TUNE_OCTAVES[1])).toEqual(
        counterBar(tune, UNFILED, sung.form[pass], chorus, at, TUNE_OCTAVES, TUNE_OCTAVES[1])
      );
    }
  });

  it("sectionNeeds of an outro that plays a chorus in a style no table holds: that tune relanded in it, by the styles handed in", () => {
    const outro = sectionOf('outro', ENDED, 1, { variant: 'before' }, 2);
    const styles = { ...HYMN_EACH, chorus: UNFILED };
    expect(sectionNeeds(outro, { chorus: tune }, { chorus: CHORUS }, styles, 'chorus')).toEqual(
      tuneNeeds(relanded(tune, UNFILED, ENDED, CHORUS), ENDED, 2, ['A', 'B'])
    );
  });
});

// ---- Groundwork Task 20: the singers' pass and bar read the lengths (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.6) ----

describe("Groundwork Task 20: the singers' pass and bar read a long chord", () => {
  const START = 100;
  const HOLDS = [1, 2, 4] as const;
  const MID = { range: OCTAVE_REGISTERS.mid };
  const THREE = written('F', 'IV V vi7');
  /** Its first chord two holds long: a pass is four holds. Nothing in the app writes a length yet. */
  const LONG: Written = { ...THREE, lengths: [2, 1, 1] };
  /** Every bar of a pass of LONG at `hold`, laid out by hand: its chord, and the bar inside it from the chord's first. */
  const layout = (hold: 1 | 2 | 4) =>
    LONG.lengths!.flatMap((length, chord) => Array.from({ length: length * hold }, (_, bar) => ({ chord, bar })));

  describe('passIndexOn', () => {
    it('turns to the next pass on bar 4 × hold, a pass four holds long', () => {
      const section = sectionOf('chorus', LONG, 3);
      for (const hold of HOLDS) {
        const laid = { start: START, hold };
        expect(passIndexOn(section, laid, START - 1), `hold ${hold}`).toBe(-1);
        expect(passIndexOn(section, laid, START), `hold ${hold}`).toBe(0);
        expect(passIndexOn(section, laid, START + 3 * hold), `hold ${hold}`).toBe(0);
        expect(passIndexOn(section, laid, START + 4 * hold - 1), `hold ${hold}`).toBe(0);
        expect(passIndexOn(section, laid, START + 4 * hold), `hold ${hold}`).toBe(1);
        expect(passIndexOn(section, laid, START + 8 * hold), `hold ${hold}`).toBe(2);
      }
    });

    it('with no lengths written, a pass is its chord count × hold, as before', () => {
      const section = sectionOf('chorus', THREE, 3);
      for (const hold of HOLDS) {
        const laid = { start: START, hold };
        expect(passIndexOn(section, laid, START + 3 * hold - 1), `hold ${hold}`).toBe(0);
        expect(passIndexOn(section, laid, START + 3 * hold), `hold ${hold}`).toBe(1);
      }
    });
  });

  describe('isFullerPass', () => {
    it('reads the rating of the first bar of the pass a measure is in, a pass four holds long', () => {
      const song = songWith(sectionOf('chorus', LONG, 3));
      const MAPS = [[20, 100], [100, 20], [50, 90], [30, 95, 30]];
      let fuller = 0;
      let checked = 0;
      for (const hold of HOLDS) {
        const passBars = 4 * hold;
        for (const map of MAPS) {
          const laid = { index: 0, start: START, bars: 3 * passBars, hold, map };
          for (let k = 0; k < laid.bars; k++) {
            const first = START + Math.floor(k / passBars) * passBars;
            const expected = (ratingAt(laid, first) ?? 0) >= FULLER_FROM_RATING;
            expect(isFullerPass(song, laid, START + k), `hold ${hold}, map ${map.join('-')}, bar ${k}`).toBe(expected);
            if (expected) fuller++;
            checked++;
          }
        }
      }
      // Both answers are read, so neither is given by default.
      expect(fuller).toBeGreaterThan(0);
      expect(fuller).toBeLessThan(checked);
    });
  });

  describe('tuneBarOn and counterBarOn', () => {
    const song = songWith(sectionOf('chorus', LONG, 2));
    const section = song.sections[0];
    /** The same chords, each one hold long. */
    const plain = sectionOf('chorus', THREE, 2);
    const sung = sectionTune(WORLD, PLACE, song, 0)!;

    it('sings', () => {
      expect(sung).toBeDefined();
      expect(sung.form).toHaveLength(2);
    });

    /** Over two passes at each hold: each bar of the long section against the bar of the plain one at the same chord
     *  and bar inside it, nothing on the long chord's second hold. */
    const eachBar = (
      barOn: (s: SongSection, laid: { start: number; hold: 1 | 2 | 4 }, measure: number) => MelodyEvent[]
    ) => {
      let firstHold = 0;
      for (const hold of HOLDS) {
        const laid = { start: START, hold };
        for (let pass = 0; pass < 2; pass++) {
          layout(hold).forEach(({ chord, bar }, i) => {
            const got = barOn(section, laid, START + pass * 4 * hold + i);
            const where = `hold ${hold}, pass ${pass}, chord ${chord}, bar ${bar}`;
            if (bar >= hold) {
              expect(got, where).toEqual([]);
              return;
            }
            expect(got, where).toEqual(barOn(plain, laid, START + pass * 3 * hold + chord * hold + bar));
            if (chord === 0) firstHold += got.length;
          });
        }
      }
      return firstHold;
    };

    it("tuneBarOn: the long chord's first hold plays what a chord of one hold plays, and its second hold nothing", () => {
      const firstHold = eachBar((s, laid, measure) => tuneBarOn(sung, s, laid, measure, MID));
      // The long chord's first hold sings, so a second hold that replayed it would show.
      expect(firstHold).toBeGreaterThan(0);
    });

    it("counterBarOn: the long chord's first hold plays what a chord of one hold plays, and its second hold nothing", () => {
      const firstHold = eachBar((s, laid, measure) => counterBarOn(sung, s, laid, measure, TUNE_OCTAVES));
      expect(firstHold).toBeGreaterThan(0);
    });

    // A guard only: the passIndexOn tests above are what tell a pass of four holds from one of three.
    it('a long section sings nothing before its first bar, or past its two passes', () => {
      expect(tuneBarOn(sung, section, { start: START, hold: 2 }, START - 1, MID)).toEqual([]);
      expect(tuneBarOn(sung, section, { start: START, hold: 2 }, START + 2 * 4 * 2, MID)).toEqual([]);
    });
  });
});

// ---- Listening board Task 8: a candidate writes its type (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3) ----

describe('Listening board Task 8: a candidate on the pin writes its type', () => {
  // Kryndara's song 1: a verse, a chorus and a bridge.
  const worldKey = '12:68';
  const place = songPlace(worldKey, 1);
  // A made-up style, filed nowhere: B always the swap, a window of eleven semitones (Hymn's is nineteen).
  const STYLE: TuneStyle = {
    ...TUNE_STYLES.hymn,
    id: 'board-task-8' as SongCharacter,
    bSwapOdds: 1,
    window: { behind: 2, ahead: 9 },
  };
  // On the chorus's own stream, so this case holds whichever stream the candidate is written on.
  const CANDIDATE: TuneCandidate = {
    type: 'chorus',
    style: STYLE,
    stream: `${worldKey}:song:${placeName(place)}:tune:chorus`,
    key: 'board-task-8',
  };
  const PIN: SongPin = { progressions: {}, candidate: CANDIDATE };
  const firstIndexOf = (song: Song, type: TuneType) =>
    song.sections.findIndex((section) => section.type === type && !section.connector);

  it("the chorus sings the candidate's tune: written in its style, B the swap, every note inside its window", () => {
    const song = songOf(worldKey, 1, PIN);
    const index = firstIndexOf(song, 'chorus');
    expect(index).toBeGreaterThanOrEqual(0);
    const { tune } = sectionTune(worldKey, place, song, index)!;
    expect(tune.style).toBe(STYLE.id);
    expect(tune.B.swap).toBe(true);
    const { written } = song.sections[index];
    const frames = written.roles.map((role) => stepScale(role, written.key));
    const first = tune.A.notes[0];
    const window = tuneWindow(heightOf(first, frames[first.chord]), STYLE, directionOf(tune.A.kind));
    const notes = (['A', 'B'] as const).flatMap((idea) => [
      ...tune[idea].notes,
      tune[idea].landing.home,
      tune[idea].landing.air,
    ]);
    for (const note of notes) {
      const height = heightOf(note, frames[note.chord]);
      expect(height).toBeGreaterThanOrEqual(window.low);
      expect(height).toBeLessThanOrEqual(window.high);
    }
  });

  it("the verse sings the unpinned song's verse tune, in Hymn", () => {
    const plain = songOf(worldKey, 1);
    const pinned = songOf(worldKey, 1, PIN);
    const verse = sectionTune(worldKey, place, pinned, firstIndexOf(pinned, 'verse'));
    expect(verse).toBeDefined();
    expect(verse).toEqual(sectionTune(worldKey, place, plain, firstIndexOf(plain, 'verse')));
    expect(verse?.tune.style).toBe('hymn');
  });

  it("the bridge is written in the song's own style, not the candidate's, in every song of the setlist that has one", () => {
    let bridges = 0;
    for (let n = 0; n <= setlistSize(worldKey); n += 1) {
      const pinned = songOf(worldKey, n, PIN);
      const index = firstIndexOf(pinned, 'bridge');
      if (index < 0) continue;
      bridges += 1;
      expect(sectionTune(worldKey, songPlace(worldKey, n), pinned, index)?.tune.style, `song ${n}`).toBe('hymn');
    }
    expect(bridges).toBeGreaterThan(0);
  });

  it("songOf puts the pin's candidate on the song; with none the song has no candidate", () => {
    expect(songOf(worldKey, 1, PIN).candidate).toEqual(CANDIDATE);
    expect(songOf(worldKey, 1)).not.toHaveProperty('candidate');
    expect(songOf(worldKey, 1, { progressions: {}, song: '1' })).not.toHaveProperty('candidate');
  });

  it("songStyles gives the candidate's style for its type and the character's for the other two", () => {
    const song = songWith(sectionOf('verse', VERSE, 2), sectionOf('chorus', CHORUS, 2), sectionOf('bridge', BRIDGE, 1));
    expect(songStyles({ ...song, candidate: CANDIDATE })).toEqual({
      verse: TUNE_STYLES.hymn,
      chorus: STYLE,
      bridge: TUNE_STYLES.hymn,
    });
    expect(songStyles({ ...song, candidate: { ...CANDIDATE, type: 'bridge' } })).toEqual({
      verse: TUNE_STYLES.hymn,
      chorus: TUNE_STYLES.hymn,
      bridge: STYLE,
    });
  });

  it('songTunes after a candidate song writes nothing new: sectionTune reads the tune songOf wrote and reserved for', () => {
    // A world no other case reads, so songOf writes its tunes; songTunes straight after, so no emptying falls between.
    const fresh = 'board:task8';
    const pin: SongPin = { progressions: {}, candidate: { ...CANDIDATE, stream: 'board:task8:stream' } };
    const calls = () => vi.mocked(writeTune).mock.calls.length;
    vi.mocked(writeTune).mockClear();
    for (let n = 0; n <= setlistSize(fresh); n += 1) {
      const song = songOf(fresh, n, pin);
      const written = calls();
      const tunes = songTunes(fresh, songPlace(fresh, n), song);
      expect(calls(), `song ${n}`).toBe(written);
      if (tunes.chorus) expect(tunes.chorus.style, `song ${n}`).toBe(STYLE.id);
    }
    expect(calls()).toBeGreaterThan(0);
  });
});

// ---- Listening board Task 9: the candidate's stream and the memo's key (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md
// §1.3, §1.4) ----

describe("Listening board Task 9: a candidate's tune is written on its stream and memoised on its key", () => {
  const WRITTEN = { verse: VERSE, chorus: CHORUS, bridge: BRIDGE };
  const hymn = TUNE_STYLES.hymn;
  /** A chorus candidate of `style` on `stream`, keyed `key`, and the styles songStyles would hand for it. */
  const chorusOf = (style: TuneStyle, stream: string, key: string) => ({
    candidate: { type: 'chorus', style, stream, key } satisfies TuneCandidate,
    styles: { ...HYMN_EACH, chorus: style },
  });

  it('two candidates of one style on two streams write different chorus tunes in most of fifty worlds', () => {
    let differ = 0;
    for (let n = 0; n < 50; n += 1) {
      const where = { worldKey: `task9:${n}`, place: PLACE };
      const one = chorusOf(hymn, `board:task9:${n}:one`, 'one');
      const two = chorusOf(hymn, `board:task9:${n}:two`, 'two');
      const a = tunesFor(where, WRITTEN, one.styles, one.candidate).chorus;
      const b = tunesFor(where, WRITTEN, two.styles, two.candidate).chorus;
      if (JSON.stringify(a) !== JSON.stringify(b)) differ += 1;
    }
    expect(differ).toBeGreaterThan(40);
  });

  it('the chorus is written on the candidate stream; the verse and the bridge on their own, the chain kept', () => {
    const where = { worldKey: WORLD, place: PLACE };
    const { candidate, styles } = chorusOf(hymn, 'board:task9:chain', 'chain');
    const verse = writeTune(VERSE, hymn, streamOf('verse'));
    const chorus = writeTune(CHORUS, hymn, 'board:task9:chain', [verse.A.cells.busy]);
    const bridge = writeTune(BRIDGE, hymn, streamOf('bridge'), [verse.A.cells.busy, chorus.A.cells.busy]);
    expect(tunesFor(where, WRITTEN, styles, candidate)).toEqual({ verse, chorus, bridge });
  });

  it('two candidates on one stream with different keys and styles (one id) are two writings at one world and place', () => {
    const where = { worldKey: 'task9:memo', place: PLACE };
    // One id, so a memo keyed on the style's id alone would hand the second the first's tunes.
    const swap = chorusOf({ ...hymn, bSwapOdds: 1 }, 'board:task9:memo', 'swap');
    const own = chorusOf({ ...hymn, bSwapOdds: 0 }, 'board:task9:memo', 'own');
    const first = tunesOfMemo(where, WRITTEN, swap.styles, swap.candidate);
    const second = tunesOfMemo(where, WRITTEN, own.styles, own.candidate);
    expect(first).toEqual(tunesFor(where, WRITTEN, swap.styles, swap.candidate));
    expect(second).toEqual(tunesFor(where, WRITTEN, own.styles, own.candidate));
    // A B that is no swap leaves `swap` out.
    expect([first.chorus?.B.swap === true, second.chorus?.B.swap === true]).toEqual([true, false]);
  });

  it('the same key a second time writes nothing new', () => {
    const where = { worldKey: 'task9:again', place: PLACE };
    const { candidate, styles } = chorusOf(hymn, 'board:task9:again', 'again');
    const first = tunesOfMemo(where, WRITTEN, styles, candidate);
    vi.mocked(writeTune).mockClear();
    expect(tunesOfMemo(where, WRITTEN, styles, candidate)).toEqual(first);
    expect(vi.mocked(writeTune)).not.toHaveBeenCalled();
  });

  // Task 11a (from the review of Tasks 3c to 11): the stream is a field the engine reads, so its memo tells streams
  // apart whatever the key says.
  it('one key and one style on two streams are two writings, each on its own stream (Task 11a)', () => {
    const where = { worldKey: 'task11a:streams', place: PLACE };
    const one = chorusOf(hymn, 'board:task11a:one', 'shared');
    const two = chorusOf(hymn, 'board:task11a:two', 'shared');
    const first = tunesOfMemo(where, WRITTEN, one.styles, one.candidate);
    const second = tunesOfMemo(where, WRITTEN, two.styles, two.candidate);
    expect(first).toEqual(tunesFor(where, WRITTEN, one.styles, one.candidate));
    expect(second).toEqual(tunesFor(where, WRITTEN, two.styles, two.candidate));
    expect(second.chorus).not.toEqual(first.chorus);
  });

  it("a candidate keyed as Hymn's id, on the type's own stream, is never handed the unpinned song's tunes", () => {
    let differ = 0;
    for (let n = 0; n < 10; n += 1) {
      const where = { worldKey: `task9:unpinned:${n}`, place: PLACE };
      const plain = tunesOfMemo(where, WRITTEN, HYMN_EACH);
      const stream = `${where.worldKey}:song:${placeName(PLACE)}:tune:chorus`;
      const { candidate, styles } = chorusOf({ ...hymn, bSwapOdds: 1 }, stream, 'hymn');
      const pinned = tunesOfMemo(where, WRITTEN, styles, candidate);
      expect(pinned, `world ${n}`).toEqual(tunesFor(where, WRITTEN, styles, candidate));
      if (JSON.stringify(pinned.chorus) !== JSON.stringify(plain.chorus)) differ += 1;
    }
    expect(differ).toBeGreaterThan(0);
  });

  it("the centre on the world's own stream, in Hymn, sings the unpinned song's chorus (ruling 5a)", () => {
    // Kryndara's song 1, a chorus among its sections.
    const worldKey = '12:68';
    const place = songPlace(worldKey, 1);
    const centre: TuneCandidate = {
      type: 'chorus',
      style: hymn,
      stream: `${worldKey}:song:${placeName(place)}:tune:chorus`,
      key: 'task9-centre',
    };
    const plain = songOf(worldKey, 1);
    const pinned = songOf(worldKey, 1, { progressions: {}, candidate: centre });
    const index = (song: Song) => song.sections.findIndex((s) => s.type === 'chorus' && !s.connector);
    expect(index(pinned)).toBeGreaterThanOrEqual(0);
    expect(sectionTune(worldKey, place, pinned, index(pinned))).toEqual(
      sectionTune(worldKey, place, plain, index(plain))
    );
  });
});

// ---- Listening board Task 11: every sung note is one its chord holds, under a candidate
// (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3, §7.1 Q1) ----

describe('Listening board Task 11: under a candidate, every note its tune writes is sung from a slot its chord holds', () => {
  const hymn = TUNE_STYLES.hymn;
  // Three made-up styles, filed nowhere: each pushes the tune off the notes Hymn's would reserve.
  const STYLES: readonly TuneStyle[] = [
    { ...hymn, id: 'task11-wide' as SongCharacter, window: { behind: 8, ahead: 24 } },
    { ...hymn, id: 'task11-skips' as SongCharacter, moveOdds: [0, 0, 0, 0.5, 0.5] },
    { ...hymn, id: 'task11-own-b' as SongCharacter, bSwapOdds: 0 },
  ];
  const WORLDS = SIM_SEED_COORDS.slice(0, 20).map(({ x, y }) => `${x}:${y}`);
  const SONG = 1;
  const LAID = { start: 0, hold: 1 } as const;

  it('in twenty worlds, each type song 1 plays, three styles: tuneBarOn sings every note on its slot, its pitch in the chord', () => {
    const misses: string[] = [];
    let notes = 0;
    const sectionsByType: Record<TuneType, number> = { verse: 0, chorus: 0, bridge: 0 };
    for (const worldKey of WORLDS) {
      const place = songPlace(worldKey, SONG);
      const types = new Set(songOf(worldKey, SONG).sections.map((section) => section.type));
      for (const style of STYLES) {
        for (const type of (['verse', 'chorus', 'bridge'] as const).filter((t) => types.has(t))) {
          const candidate: TuneCandidate = {
            type,
            style,
            stream: `board:task11:${worldKey}:${type}:${style.id}`,
            key: `${style.id}:${type}`,
          };
          const song = songOf(worldKey, SONG, { progressions: {}, candidate });
          song.sections.forEach((section, index) => {
            const sung = sectionTune(worldKey, place, song, index);
            // Every section that sings the candidate's tune: its own, the ending and doubled chorus, an intro or an
            // outro that borrows it.
            if (!sung || sung.type !== type) return;
            sectionsByType[type] += 1;
            const frames = framesOf(section.written);
            for (let measure = 0; measure < sung.form.length * holdsIn(section); measure += 1) {
              const { chord, bar } = placeIn(section, LAID, measure);
              const letter = sung.form[passIndexOn(section, LAID, measure)];
              // At a hold of 1 a chord's sixteen slots are its first bar's sixteen steps; a long chord's later bars rest.
              const written =
                bar > 0
                  ? []
                  : paperOf(sung.tune, letter)
                      .filter((note) => note.chord === chord)
                      .map((note) => [note.slot + 1, pcOfHeight(heightOf(note, frames[chord]))]);
              const heard = tuneBarOn(sung, section, LAID, measure).map((e) => [
                e.startStep,
                pitchClass(section.chords[chord].notes[e.noteIndex]),
              ]);
              notes += written.length;
              if (JSON.stringify(heard) !== JSON.stringify(written)) {
                misses.push(
                  `${worldKey} ${type} ${style.id} section ${index} bar ${measure}: wrote ${JSON.stringify(written)}, sang ${JSON.stringify(heard)}`
                );
              }
            }
          });
        }
      }
    }
    expect(misses).toEqual([]);
    // Each type is read, and enough notes that a chord missing one would show.
    expect(Object.values(sectionsByType).every((n) => n > 0), JSON.stringify(sectionsByType)).toBe(true);
    expect(notes).toBeGreaterThan(1000);
  }, 120_000);
});
