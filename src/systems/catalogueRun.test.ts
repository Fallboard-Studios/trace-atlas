// ========================================
// THE CATALOGUE'S RUN (docs/specs/THE_CATALOGUE.md §5.3; docs/tasks/THE_CATALOGUE.md Tasks 20, 21)
// ========================================
import { describe, expect, it, vi } from 'vitest';
import { formatCatalogueReport, tallyCatalogueRun } from './catalogueRun';
import { BEATS_PER_MEASURE } from '../constants';
import { useLocaleStore } from '../stores/localeStore';
import { DockingState } from '../types/Robot';
import type { SongSimWorld } from './lifecycleSim';
import type { SectionType, Song, SongSection, SongState } from '../types/song';

/**
 * A hand-built trace at 4 BPM, so a bar is 60 seconds: three whole songs and the first bar of a fourth, on the real
 * progressions' ids. Three robots: r0 and r1 company A, r2 a freelancer, each out for every section it is laid in.
 *
 *   measure  0     1      2      3    4-5      6       7-8             9-11    12   13-14    15     16-19        20   21
 *   song 0   intro chorus outro  gap
 *            open  lift   close
 *   song 1                           verse    chorus  chorus doubled  outro   gap
 *                                    home-walk flat-side flat-side    close
 *   song 2                                                                         verse    chorus ending fade   gap  verse
 *                                                                                  home-walk lift  lift       (faded) long-climb
 *
 * Song 0 is the opener, 3 bars (180 s); song 1 rolls a doubled chorus, 8 bars (480 s, over 7 minutes); song 2 a master
 * fade, 7 bars (420 s). The setlist is songs 1 and 2; song 3 is not whole.
 */
function handTrace(): SongSimWorld {
  const sec = (type: SectionType, progressionId: string, more: Partial<SongSection> = {}): SongSection => ({ type, progressionId, passes: 1, ...more });
  const songs: Song[] = [
    { shapeId: 'opener', sections: [sec('intro', 'open'), sec('chorus', 'lift'), sec('outro', 'close')], ending: 'outro' },
    {
      shapeId: 'two-verses',
      sections: [sec('verse', 'home-walk'), sec('chorus', 'flat-side'), sec('chorus', 'flat-side', { passes: 2, doubled: true }), sec('outro', 'close')],
      ending: 'outro',
    },
    { shapeId: 'bridge', sections: [sec('verse', 'home-walk'), sec('chorus', 'lift'), sec('chorus', 'lift', { passes: 4, ending: 'fade' })], ending: 'fade' },
    { shapeId: 'back-to-verse', sections: [sec('verse', 'long-climb')], ending: 'outro' },
  ];
  const everyone = ['r0', 'r1', 'r2'];
  const laid = (songIndex: number, index: number, start: number, bars: number, more: Partial<SongState['section']> = {}): SongState => {
    const gap = index >= songs[songIndex].sections.length;
    return {
      songIndex,
      section: {
        index,
        start,
        bars,
        hold: 1,
        map: gap ? [] : [50, 50],
        take: gap ? 0 : 1,
        groups: gap ? [] : [{ ids: everyone, from: start, to: start + bars - 1, weight: 1 }],
        ...more,
      },
    };
  };
  const plan = [
    laid(0, 0, 0, 1),
    laid(0, 1, 1, 1),
    laid(0, 2, 2, 1),
    laid(0, 3, 3, 1),
    laid(1, 0, 4, 2),
    laid(1, 1, 6, 1),
    laid(1, 2, 7, 2),
    laid(1, 3, 9, 3),
    laid(1, 4, 12, 1),
    laid(2, 0, 13, 2),
    laid(2, 1, 15, 1),
    laid(2, 2, 16, 4, { ending: 'fade' }),
    laid(2, 3, 20, 1, { faded: true }),
    laid(3, 0, 21, 1),
  ];
  return {
    x: 0,
    y: 0,
    bpm: BEATS_PER_MEASURE,
    robots: [{ id: 'r0', companyId: 'A' }, { id: 'r1', companyId: 'A' }, { id: 'r2' }],
    songs,
    frames: Array.from({ length: 22 }, (_, measure) => {
      const song = plan.find((s) => measure >= s.section.start && measure < s.section.start + s.section.bars)!;
      const inGap = song.section.groups.length === 0;
      return { measure, song, docking: everyone.map(() => (inGap ? DockingState.Docked : DockingState.Active)) };
    }),
  };
}

const spread = (count: number, least: number, median: number, most: number) => ({ count, least, median, most });

describe("the catalogue's run: the deal, the roll and the lengths (THE_CATALOGUE Task 20)", () => {
  it('a hand-built trace of a plain song, a doubled one and one with a master fade gives the rows worked out by hand', () => {
    const row = tallyCatalogueRun([handTrace()]);
    expect(row).toMatchObject({ bpm: BEATS_PER_MEASURE, worlds: 1, songs: 3 });
    // The deal, by section type in the tables' order. The setlist is songs 1 and 2. Both play home-walk as their verse:
    // two songs sharing, and early, since one of the two verses tagged was still unplayed when song 2 took it again.
    // flat-side and lift: none sharing. Only song 1 has an outro: song 2's is its ending chorus. A world plays, the
    // opener in: one intro, one verse, two choruses, one outro.
    expect(row.deal.types).toEqual([
      { type: 'intro', tagged: 1, songs: 0, sharing: 0, early: 0, played: spread(1, 1, 1, 1) },
      { type: 'verse', tagged: 2, songs: 2, sharing: 2, early: 1, played: spread(1, 1, 1, 1) },
      { type: 'chorus', tagged: 2, songs: 2, sharing: 0, early: 0, played: spread(1, 2, 2, 2) },
      { type: 'outro', tagged: 1, songs: 1, sharing: 0, early: 0, played: spread(1, 1, 1, 1) },
    ]);
    // No song has one progression as two of verse, chorus and bridge.
    expect(row.deal.twoOfThree).toBe(0);
    // The roll, over the setlist's two songs: one plain (doubled), one master fade; the world plays a fade.
    expect(row.roll).toEqual({ songs: 2, outro: 0.5, thin: 0, fade: 0.5, doubled: 0.5, worldsWithNoFade: 0 });
    // The lengths, of the three whole songs: 180, 480 and 420 seconds.
    expect(row.lengths).toEqual({
      byShape: [
        { shapeId: 'opener', seconds: spread(1, 180, 180, 180) },
        { shapeId: 'two-verses', seconds: spread(1, 480, 480, 480) },
        { shapeId: 'bridge', seconds: spread(1, 420, 420, 420) },
      ],
      byKind: [
        { kind: 'outro', seconds: spread(1, 180, 180, 180) },
        { kind: 'doubled', seconds: spread(1, 480, 480, 480) },
        { kind: 'thin', seconds: spread(0, 0, 0, 0) },
        { kind: 'fade', seconds: spread(1, 420, 420, 420) },
      ],
      // 180 and 420 are inside 2 to 7 minutes, both ends in; 480 is over.
      twoToSevenShare: 2 / 3,
      overSeven: 1,
    });
  });

  it('counts a song that has one progression as two of verse, chorus and bridge', () => {
    const w = handTrace();
    const songs = w.songs.map((song, i) =>
      i === 2 ? { ...song, sections: song.sections.map((s) => (s.type === 'verse' ? { ...s, progressionId: 'lift' } : s)) } : song,
    );
    expect(tallyCatalogueRun([{ ...w, songs }]).deal.twoOfThree).toBe(1);
  });

  it('a world with no master fade is counted, and two worlds pool every row', () => {
    const w = handTrace();
    const plain = { ...w, songs: w.songs.map((song) => ({ ...song, ending: 'outro' as const })) };
    expect(tallyCatalogueRun([plain]).roll).toMatchObject({ fade: 0, worldsWithNoFade: 1 });
    const two = tallyCatalogueRun([w, plain]);
    expect(two).toMatchObject({ worlds: 2, songs: 6 });
    expect(two.roll).toMatchObject({ songs: 4, fade: 0.25, worldsWithNoFade: 0.5 });
    expect(two.deal.types.find((t) => t.type === 'verse')).toMatchObject({ songs: 4, sharing: 4, early: 2, played: spread(2, 1, 1, 1) });
  });

  it('a repeat once the type s tagged progressions are all played is sharing and not early; a song of 2 minutes is inside the range', () => {
    // An opener of two one-bar sections (120 s), then three one-bar songs on the verses long-climb, home-walk and
    // long-climb again, each with a one-bar break, then a song not whole. Verse is tagged twice: the third song's
    // repeat comes after both were played.
    const sec = (type: SectionType, progressionId: string): SongSection => ({ type, progressionId, passes: 1 });
    const songs: Song[] = [
      { shapeId: 'opener', sections: [sec('intro', 'open'), sec('chorus', 'lift')], ending: 'outro' },
      ...['long-climb', 'home-walk', 'long-climb', 'home-walk'].map((id): Song => ({ shapeId: 'back-to-verse', sections: [sec('verse', id)], ending: 'outro' })),
    ];
    const plan: SongState[] = [];
    let start = 0;
    songs.forEach((song, songIndex) => {
      for (let index = 0; index <= song.sections.length; index++) {
        const gap = index === song.sections.length;
        plan.push({ songIndex, section: { index, start, bars: 1, hold: 1, map: gap ? [] : [50, 50], take: gap ? 0 : 1, groups: [] } });
        start++;
      }
    });
    const last = plan.findIndex((s) => s.songIndex === 4);
    const world: SongSimWorld = {
      x: 0,
      y: 0,
      bpm: BEATS_PER_MEASURE,
      robots: [{ id: 'r0' }],
      songs,
      frames: plan.slice(0, last + 1).map((song, measure) => ({ measure, song, docking: [DockingState.Docked] })),
    };
    const row = tallyCatalogueRun([world]);
    expect(row.deal.types.find((t) => t.type === 'verse')).toEqual({ type: 'verse', tagged: 2, songs: 3, sharing: 2, early: 0, played: spread(1, 2, 2, 2) });
    // 120 s for the opener, 60 s for each verse song: one of four inside 2 to 7 minutes.
    expect(row.lengths.twoToSevenShare).toBe(1 / 4);
  });

  it('refuses no worlds, and worlds at two tempos', () => {
    expect(() => tallyCatalogueRun([])).toThrow();
    expect(() => tallyCatalogueRun([handTrace(), { ...handTrace(), bpm: 60 }])).toThrow();
  });

  it('reads no store', () => {
    const getState = vi.spyOn(useLocaleStore, 'getState');
    try {
      tallyCatalogueRun([handTrace()]);
      formatCatalogueReport([tallyCatalogueRun([handTrace()])]);
      expect(getState).not.toHaveBeenCalled();
    } finally {
      getState.mockRestore();
    }
  });

  it('formatCatalogueReport prints the deal (a line a tempo and type), the roll and the lengths (a line a tempo)', () => {
    const blocks = formatCatalogueReport([tallyCatalogueRun([handTrace()])]).split('\n\n');
    expect(blocks).toHaveLength(3);
    const [deal, roll, lengths] = blocks.map((b) => b.split('\n'));
    expect(deal).toEqual([
      '| BPM | Section | Tagged | Setlist songs with it | Sharing a progression | Early (before the type is used up) | Played a world (least, median, most) |',
      '|---|---|---|---|---|---|---|',
      '| 4 | intro | 1 | 0 | 0 | 0 | 1, 1, 1 |',
      '| 4 | verse | 2 | 2 | 2 | 1 | 1, 1, 1 |',
      '| 4 | chorus | 2 | 2 | 0 | 0 | 2, 2, 2 |',
      '| 4 | outro | 1 | 1 | 0 | 0 | 1, 1, 1 |',
      '| 4 | one progression as two of verse, chorus and bridge | – | 0 songs | – | – | – |',
    ]);
    expect(roll).toEqual([
      '| BPM | Setlist songs | Outro | Thinning | Master fade | Doubled chorus | Worlds with no master fade |',
      '|---|---|---|---|---|---|---|',
      '| 4 | 2 | 50.0 % | 0.0 % | 50.0 % | 50.0 % | 0.0 % |',
    ]);
    expect(lengths).toEqual([
      '| BPM | opener | two-verses | bridge | outro | doubled | thin | fade | 2–7 min | Over 7 min |',
      '|---|---|---|---|---|---|---|---|---|---|',
      '| 4 | 1: 3:00, 3:00, 3:00 | 1: 8:00, 8:00, 8:00 | 1: 7:00, 7:00, 7:00 | 1: 3:00, 3:00, 3:00 | 1: 8:00, 8:00, 8:00 | – | 1: 7:00, 7:00, 7:00 | 66.7 % | 1 |',
    ]);
  });
});
