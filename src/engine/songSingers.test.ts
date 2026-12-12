import { describe, expect, it } from 'vitest';

import { sectionTune, songTunes } from './songSingers';
import { setlistSize, songOf, songPlace } from './songForm';
import { pitchClass } from './harmonySystem';
import { placeName } from './songMap';
import { chordOf } from './songWalks';
import { coreTones, formFor, heightOf, landingsOf, writeTune } from './tuneMaker';
import type { KeyName } from '../data/chordRoles';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import type { BuiltChord, SectionType, Song, SongSection, Written } from '../types/song';

// What a song's singers sing (docs/specs/THE_SINGER.md §1.8, §5.1; plan docs/tasks/THE_SINGER.md Tasks 12 and 13).

// ---- fixture songs ----

const written = (key: KeyName, roles: string): Written => ({ key, roles: roles.split(' ') });
const chordsFor = (w: Written, colours: 1 | 2): BuiltChord[] => {
  const chords: BuiltChord[] = [];
  w.roles.forEach((role, i) => chords.push(chordOf(role, w.key, colours, chords[i - 1])));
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
  sections,
  ending: 'outro',
});
const WORLD = 'fixture:world';
const PLACE = 1;
const streamOf = (type: string) => `${WORLD}:song:${placeName(PLACE)}:tune:${type}`;

describe('Task 12: songTunes', () => {
  const song = songWith(
    sectionOf('verse', VERSE, 2),
    sectionOf('chorus', CHORUS, 2),
    sectionOf('bridge', BRIDGE, 1),
    sectionOf('chorus', CHORUS, 2)
  );

  it('the verse, chorus and bridge tunes are writeTune on each type written progression and stream, the cells chained', () => {
    const tunes = songTunes(WORLD, PLACE, song);
    const verse = writeTune(VERSE, streamOf('verse'));
    const chorus = writeTune(CHORUS, streamOf('chorus'), [verse.A.cell]);
    const bridge = writeTune(BRIDGE, streamOf('bridge'), [verse.A.cell, chorus.A.cell]);
    expect(tunes).toEqual({ verse, chorus, bridge });
  });

  it('none for a type the song does not play; the chain skips it', () => {
    const tunes = songTunes(
      WORLD,
      PLACE,
      songWith(sectionOf('chorus', CHORUS, 2), sectionOf('bridge', BRIDGE, 1))
    );
    const chorus = writeTune(CHORUS, streamOf('chorus'));
    expect(tunes).toEqual({
      chorus,
      bridge: writeTune(BRIDGE, streamOf('bridge'), [chorus.A.cell]),
    });
  });

  it('a type tune is written from its first section that is no connector', () => {
    const connector = sectionOf('verse', written('C', 'ii7 V'), 1, { connector: 'pinned' });
    const tunes = songTunes(WORLD, PLACE, songWith(connector, sectionOf('verse', VERSE, 2)));
    expect(tunes.verse).toEqual(writeTune(VERSE, streamOf('verse')));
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
    expect(after.verse?.A.cell).toBe(before.verse?.A.cell);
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
          const cells = tunes.map((tune) => tune.A.cell);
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

describe('Task 12: sectionTune, what a section sings', () => {
  const tunesOf = (song: Song) => songTunes(WORLD, PLACE, song);
  const sung = (song: Song, index: number) => sectionTune(WORLD, PLACE, song, index);

  it('a verse of three passes sings its family three letters', () => {
    const song = songWith(sectionOf('verse', VERSE, 3), sectionOf('chorus', CHORUS, 2));
    const verse = tunesOf(song).verse!;
    expect(sung(song, 0)).toEqual({ type: 'verse', tune: verse, form: formFor(verse.family, 3) });
    expect(sung(song, 0)?.form).toHaveLength(3);
  });

  it('a chorus and a bridge sing their own tunes in the form for their passes', () => {
    const song = songWith(sectionOf('chorus', CHORUS, 4), sectionOf('bridge', BRIDGE, 2));
    const tunes = tunesOf(song);
    expect(sung(song, 0)).toEqual({
      type: 'chorus',
      tune: tunes.chorus,
      form: formFor(tunes.chorus!.family, 4),
    });
    expect(sung(song, 1)).toEqual({
      type: 'bridge',
      tune: tunes.bridge,
      form: formFor(tunes.bridge!.family, 2),
    });
  });

  it('a doubled chorus sings the form for half its passes, twice', () => {
    const song = songWith(
      sectionOf('chorus', CHORUS, 2),
      sectionOf('chorus', CHORUS, 6, { doubled: true })
    );
    const chorus = tunesOf(song).chorus!;
    const half = formFor(chorus.family, 3);
    expect(sung(song, 1)).toEqual({ type: 'chorus', tune: chorus, form: half + half });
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
    });
  });

  it('an intro that plays the chorus chords sings the chorus idea A in the answer form: aA at two passes', () => {
    const song = songWith(
      sectionOf('intro', CHORUS, 2, { variant: 'chorus' }, 1),
      sectionOf('chorus', CHORUS, 2)
    );
    expect(sung(song, 0)).toEqual({ type: 'chorus', tune: tunesOf(song).chorus, form: 'aA' });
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
      const cores = ENDED.roles.map((role) => coreTones(role, ENDED.key));
      for (const idea of ['A', 'B'] as const) {
        const borrowed = outro.tune[idea];
        const first = heightOf(borrowed.notes[0], cores[0]);
        const last = borrowed.notes.at(-1)!;
        expect(borrowed.landing).toEqual(
          landingsOf(ENDED, heightOf(last, cores[last.chord]), first)
        );
        expect(borrowed.notes).toEqual(chorus[idea].notes);
        // I in F lands on F.
        expect((heightOf(borrowed.landing.home, cores[3]) + 120) % 12).toBe(pitchClass('F'));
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
