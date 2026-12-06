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

/**
 * A second hand-built trace at 4 BPM (a bar is 60 seconds), for the endings in seconds and the break (Task 21): a
 * thinning ending of three groups, and one-bar breaks before songs whose first group is late. Five robots: r0 and r1
 * company A, r2 and r3 company B, r4 a freelancer. Each docking is written by hand (D docked, U undocking, A active, R
 * recalled), apart from the laid spells, as a run's would be.
 *
 *   measure  0     1      2      3    4-5    6-7     8-13             14   15
 *   song 0   intro chorus outro  gap
 *            [r4]  [A]    [A]
 *   song 1                           verse  chorus  chorus ending thin  gap
 *                                    [A B r4] [A B r4] A 8-13, B 8-11, r4 8-9
 *   song 2                                                                  verse [B]
 *
 * Song 1's first bar, 4, after the one-bar break: company A is still Undocking, B and r4 are Active, so it is thin and not
 * empty. Song 2's first bar, 15: company B is Undocking and nobody is Active, so it is thin and empty.
 */
function endingsTrace(): SongSimWorld {
  const sec = (type: SectionType, progressionId: string, more: Partial<SongSection> = {}): SongSection => ({ type, progressionId, passes: 1, ...more });
  const songs: Song[] = [
    { shapeId: 'opener', sections: [sec('intro', 'open'), sec('chorus', 'lift'), sec('outro', 'close')], ending: 'outro' },
    { shapeId: 'bridge', sections: [sec('verse', 'home-walk'), sec('chorus', 'flat-side'), sec('chorus', 'flat-side', { passes: 3, ending: 'thin' })], ending: 'thin' },
    { shapeId: 'back-to-verse', sections: [sec('verse', 'long-climb')], ending: 'outro' },
  ];
  const A = ['r0', 'r1'];
  const B = ['r2', 'r3'];
  const whole = (ids: string[], start: number, bars: number) => ({ ids, from: start, to: start + bars - 1, weight: 1 });
  const laid = (songIndex: number, index: number, start: number, bars: number, groups: SongState['section']['groups'], more: Partial<SongState['section']> = {}): SongState => ({
    songIndex,
    section: { index, start, bars, hold: 1, map: groups.length > 0 ? [50, 50] : [], take: groups.length > 0 ? 1 : 0, groups, ...more },
  });
  const plan = [
    laid(0, 0, 0, 1, [whole(['r4'], 0, 1)]),
    laid(0, 1, 1, 1, [whole(A, 1, 1)]),
    laid(0, 2, 2, 1, [whole(A, 2, 1)]),
    laid(0, 3, 3, 1, []),
    laid(1, 0, 4, 2, [whole(A, 4, 2), whole(B, 4, 2), whole(['r4'], 4, 2)]),
    laid(1, 1, 6, 2, [whole(A, 6, 2), whole(B, 6, 2), whole(['r4'], 6, 2)]),
    laid(1, 2, 8, 6, [whole(A, 8, 6), whole(B, 8, 4), whole(['r4'], 8, 2)], { ending: 'thin' }),
    laid(1, 3, 14, 1, []),
    laid(2, 0, 15, 1, [whole(B, 15, 1)]),
  ];
  const letters: Record<string, DockingState> = { D: DockingState.Docked, U: DockingState.Undocking, A: DockingState.Active, R: DockingState.Recalled };
  const timelines: Record<string, string> = {
    r0: 'DAADUAAAAAAAARDD',
    r1: 'DAADUAAAAAAAARDD',
    r2: 'DDDDAAAAARRRDDDU',
    r3: 'DDDDAAAAARRRDDDU',
    r4: 'AAADAAAARRDDDDDD',
  };
  const ids = Object.keys(timelines);
  return {
    x: 0,
    y: 0,
    bpm: BEATS_PER_MEASURE,
    robots: ids.map((id) => ({ id, ...(id === 'r4' ? {} : { companyId: A.includes(id) ? 'A' : 'B' }) })),
    songs,
    frames: Array.from({ length: 16 }, (_, measure) => ({
      measure,
      song: plan.find((s) => measure >= s.section.start && measure < s.section.start + s.section.bars)!,
      docking: ids.map((id) => letters[timelines[id][measure]]),
    })),
  };
}

const spread = (count: number, least: number, median: number, most: number) => ({ count, least, median, most });
const none = spread(0, 0, 0, 0);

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
    expect(blocks).toHaveLength(5);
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

describe("the catalogue's run: the endings in seconds, and the break (THE_CATALOGUE Task 21)", () => {
  it('a thinning ending of three groups gives a stage a leave, the seconds between leaves and the robots out at each stage', () => {
    // The ending 8-13, six bars: 360 s. Its groups leave on the bar lines 10 (r4), 12 (company B) and 14 (company A, in
    // front, the song's end): 120 s between each. Out (Active or Recalled) on each stage's first bar: on 8 all five
    // (r4 Recalled), on 10 the four of A and B (B Recalled), on 12 company A's two.
    expect(tallyCatalogueRun([endingsTrace()]).endings).toEqual({
      thin: { seconds: spread(1, 360, 360, 360), between: spread(2, 120, 120, 120), stages: [spread(1, 5, 5, 5), spread(1, 4, 4, 4), spread(1, 2, 2, 2)] },
      fade: { seconds: none, atWork: none },
    });
  });

  it('a master fade gives its seconds and the seconds everyone is at work before the first of them is not Active', () => {
    // The first trace's master fade, 16-19: everyone Active to its last bar, so at work the whole of it, 240 s.
    expect(tallyCatalogueRun([handTrace()]).endings).toEqual({
      thin: { seconds: none, between: none, stages: [] },
      fade: { seconds: spread(1, 240, 240, 240), atWork: spread(1, 240, 240, 240) },
    });
    // With one robot Recalled from its third bar, the others still at work: 120 s.
    const w = handTrace();
    const frames = w.frames.map((f) => (f.measure >= 18 && f.measure <= 19 ? { ...f, docking: [DockingState.Active, DockingState.Recalled, DockingState.Active] } : f));
    expect(tallyCatalogueRun([{ ...w, frames }]).endings.fade.atWork).toEqual(spread(1, 120, 120, 120));
  });

  it('a first bar with a robot late is thin and not empty, and one with nobody Active is both', () => {
    // Breaks of one bar on 3 and 14. Song 1's first bar, 4: of the five out, company A's two Undocking. Song 2's, 15:
    // company B's two Undocking, and nobody Active.
    expect(tallyCatalogueRun([endingsTrace()]).break).toEqual({
      bars: spread(2, 1, 1, 1),
      seconds: spread(2, 60, 60, 60),
      firstBars: 2,
      thin: 2,
      empty: 1,
      out: 5 + 2,
      late: 2 + 2,
    });
    // The first trace: breaks of one bar on 3, 12 and 20, and three first bars after them, everyone Active.
    expect(tallyCatalogueRun([handTrace()]).break).toEqual({
      bars: spread(3, 1, 1, 1),
      seconds: spread(3, 60, 60, 60),
      firstBars: 3,
      thin: 0,
      empty: 0,
      out: 9,
      late: 0,
    });
  });

  it('a break of two bars is read once, its bars and seconds whole', () => {
    // One-bar songs, each followed by a two-bar break: 0 the opener, 1-2 its break, 3 song 1, 4-5 its break, 6 song 2.
    const verse = (id: string): Song => ({ shapeId: 'back-to-verse', sections: [{ type: 'verse', progressionId: id, passes: 1 }], ending: 'outro' });
    const songs = [verse('home-walk'), verse('long-climb'), verse('home-walk')];
    const section = (songIndex: number, index: number, start: number, bars: number): SongState => ({
      songIndex,
      section: { index, start, bars, hold: 1, map: index === 0 ? [50, 50] : [], take: index === 0 ? 1 : 0, groups: index === 0 ? [{ ids: ['r0'], from: start, to: start + bars - 1, weight: 1 }] : [] },
    });
    const plan = [section(0, 0, 0, 1), section(0, 1, 1, 2), section(1, 0, 3, 1), section(1, 1, 4, 2), section(2, 0, 6, 1)];
    const world: SongSimWorld = {
      x: 0,
      y: 0,
      bpm: BEATS_PER_MEASURE,
      robots: [{ id: 'r0' }],
      songs,
      frames: Array.from({ length: 7 }, (_, measure) => ({
        measure,
        song: plan.find((s) => measure >= s.section.start && measure < s.section.start + s.section.bars)!,
        docking: [DockingState.Active],
      })),
    };
    expect(tallyCatalogueRun([world]).break).toEqual({ bars: spread(2, 2, 2, 2), seconds: spread(2, 120, 120, 120), firstBars: 2, thin: 0, empty: 0, out: 2, late: 0 });
  });

  it('the report prints the endings and the break under the first three tables', () => {
    const blocks = formatCatalogueReport([tallyCatalogueRun([endingsTrace()])]).split('\n\n');
    expect(blocks).toHaveLength(5);
    const [endings, gaps] = blocks.slice(3).map((b) => b.split('\n'));
    expect(endings).toEqual([
      '| BPM | Thinning, s (count: least, median, most) | Between leaves, s | Robots out by stage, median (least–most) | Master fade, s | At work before the first leaves, s |',
      '|---|---|---|---|---|---|',
      '| 4 | 1: 360, 360, 360 | 2: 120, 120, 120 | 5 (5–5) → 4 (4–4) → 2 (2–2) | – | – |',
    ]);
    expect(gaps).toEqual([
      "| BPM | Breaks | Bars (least, median, most) | Seconds | Songs' first bars after one | Thin | Empty | Robots out on them | Not yet Active |",
      '|---|---|---|---|---|---|---|---|---|',
      '| 4 | 2 | 1, 1, 1 | 60, 60, 60 | 2 | 2 | 1 | 7 | 4 |',
    ]);
  });
});
