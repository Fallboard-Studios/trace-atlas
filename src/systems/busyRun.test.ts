import { describe, expect, it } from 'vitest';

import { tallyBusyRun } from './busyRun';
import type { SongSimFrame, SongSimWorld } from './lifecycleSim';
import { songMapOf } from '../engine/songMap';
import type { SongBands } from '../data/bands/bandKeys';
import type { LaidGroup, LaidSection, SectionType, Song } from '../types/song';

// The busy run's tallies (docs/specs/HOW_BUSY.md §5.3): two small worlds laid by hand, each row worked by hand from
// their laid sections. Pure: the frames' laid sections and the songs, and the bands for the song maps.

// ========================================
// TWO WORLDS, LAID BY HAND
// ========================================

/** Bands whose song maps have exact ends: a climb runs 30 to 80, a fall 80 to 30, a level song holds 55. */
const BANDS: SongBands = {
  direction: { weights: { climb: 1, level: 1, fall: 1 } },
  low: { min: 30, max: 30 },
  high: { min: 80, max: 80 },
};

const BPM = 60;

const group = (ids: string[], from: number, to: number, weight: number, extra: Partial<LaidGroup> = {}): LaidGroup => ({
  ids,
  from,
  to,
  weight,
  ...extra,
});

const laid = (index: number, start: number, bars: number, map: number[], take: number, groups: LaidGroup[]): LaidSection => ({
  index,
  start,
  bars,
  hold: 1,
  map,
  take,
  groups,
});

const gap = (index: number, start: number, bars: number): LaidSection => laid(index, start, bars, [], 0, []);

const song = (shapeId: string, types: SectionType[]): Song => ({
  shapeId,
  sections: types.map((type) => ({ type, progressionId: 'p', passes: 1 })),
  gapSeconds: 12,
});

/** A sim world from its songs' laid sections in order (gaps in), one frame a measure, then the first bar of the song
 *  after: songs 0 and 1 are whole. Docking is not read by the busy tallies. */
function worldOf(x: number, y: number, songs: Song[], bySong: LaidSection[][], trailing: LaidSection): SongSimWorld {
  const frames: SongSimFrame[] = [];
  bySong.forEach((sections, songIndex) => {
    for (const section of sections) {
      for (let m = section.start; m < section.start + section.bars; m++) frames.push({ measure: m, song: { songIndex, section }, docking: [] });
    }
  });
  frames.push({ measure: trailing.start, song: { songIndex: bySong.length, section: trailing }, docking: [] });
  const ids = [...new Set(bySong.flat().flatMap((s) => s.groups.flatMap((g) => g.ids)))];
  return { x, y, bpm: BPM, robots: ids.map((id) => ({ id })), songs, frames };
}

/**
 * World A, key 2:7. Song 0 climbs (two points), song 1 falls (four).
 * - Song 0, shape-a: an intro (20), a chorus of 16 bars (45) that b1 joins partway on bar 10, fading over 2, and an
 *   outro (30) that keeps both out. Its highest rating is the chorus's.
 * - Song 1, shape-b: a chorus (50, b1 alone), a verse of 20 bars (40) that a1 and a2 leave partway after bar 53 and b1
 *   joins partway on bar 50, fading over 3, and a chorus (60, b1 with c1 to c3). The last chorus is higher (60 on 50)
 *   and fuller (78.75 on 50); its highest rating is the last chorus's.
 *
 * Per bar: one group on 26 bars, two on 46, three on 4 (76); robots 1 on 16 bars, 2 on 10, 3 on 14, 4 on 25, 5 on 7,
 * 6 on 4.
 */
const A = (() => {
  const a = ['a1', 'a2'];
  const c = ['c1', 'c2', 'c3'];
  const song0 = [
    laid(0, 0, 4, [20, 20], 0.5, [group(a, 0, 3, 2)]),
    laid(1, 4, 16, [45, 45], 1, [group(a, 4, 19, 2), group(['b1'], 10, 19, 1, { fadeBars: 2 })]),
    laid(2, 20, 4, [30, 30], 1, [group(a, 20, 23, 2), group(['b1'], 20, 23, 1)]),
    gap(3, 24, 3),
  ];
  const song1 = [
    laid(0, 27, 16, [50, 50], 1, [group(['b1'], 27, 42, 2)]),
    laid(1, 43, 20, [40, 40], 1, [group(c, 43, 62, 2), group(a, 43, 53, 1), group(['b1'], 50, 62, 1.5, { fadeBars: 3 })]),
    laid(2, 63, 16, [60, 60], 1, [group(['b1'], 63, 78, 2), group(c, 63, 78, 1)]),
    gap(3, 79, 3),
  ];
  const trailing = laid(0, 82, 8, [10, 10], 1, [group(['a1'], 82, 89, 1)]);
  const songs = [song('shape-a', ['intro', 'chorus', 'outro']), song('shape-b', ['chorus', 'verse', 'chorus']), song('shape-c', ['verse'])];
  return worldOf(2, 7, songs, [song0, song1], trailing);
})();

/**
 * World B, key 3:7. Song 0 climbs (two points), song 1 holds level (three).
 * - Song 0, shape-d: an intro (30, p1 alone), a chorus of 8 bars (56) with three groups out, too short for a spell
 *   partway, and a chorus of 4 (60, p1 alone). The last chorus is higher (60 on 56) but thinner (60 on 66.5, which is
 *   56 shared by three at a take of 1); its highest rating is the last chorus's.
 * - Song 1, shape-b: a chorus (62, p1 alone), a verse of 15 bars (36), just long enough at 60 BPM, that r1 joins
 *   partway on bar 40, in at full, for 9 bars, and a chorus (50, p1 with q1 and q2). The last chorus is lower and
 *   thinner by the groups (50 on 62), though its three robots add up to 75; its highest rating is the first chorus's.
 *
 * Per bar: one group on 30 bars, two on 25, three on 8 (63); robots 1 on 24 bars, 2 on 6, 3 on 25, 4 on 8.
 */
const B = (() => {
  const q = ['q1', 'q2'];
  const song0 = [
    laid(0, 0, 4, [30, 30], 1, [group(['p1'], 0, 3, 1.5)]),
    laid(1, 4, 8, [56, 56], 1, [group(['p1'], 4, 11, 2), group(q, 4, 11, 1), group(['r1'], 4, 11, 1)]),
    laid(2, 12, 4, [60, 60], 1, [group(['p1'], 12, 15, 2)]),
    gap(3, 16, 2),
  ];
  const song1 = [
    laid(0, 18, 16, [62, 62], 1, [group(['p1'], 18, 33, 2)]),
    laid(1, 34, 15, [36, 36], 1, [group(q, 34, 48, 2), group(['r1'], 40, 48, 1)]),
    laid(2, 49, 16, [50, 50], 1, [group(['p1'], 49, 64, 2), group(q, 49, 64, 2)]),
    gap(3, 65, 2),
  ];
  const trailing = laid(0, 67, 8, [10, 10], 1, [group(['p1'], 67, 74, 1)]);
  const songs = [song('shape-d', ['intro', 'chorus', 'chorus']), song('shape-b', ['chorus', 'verse', 'chorus']), song('shape-c', ['verse'])];
  return worldOf(3, 7, songs, [song0, song1], trailing);
})();

// ========================================
// TESTS
// ========================================
describe('the two hand-laid worlds (preconditions)', () => {
  it('have the song maps the rows below are worked from', () => {
    expect(songMapOf('2:7', 0, BANDS)).toEqual([30, 80]);
    const fall = songMapOf('2:7', 1, BANDS);
    expect([fall.length, fall[0], fall[3]]).toEqual([4, 80, 30]);
    expect(songMapOf('3:7', 0, BANDS)).toEqual([30, 80]);
    const level = songMapOf('3:7', 1, BANDS);
    expect([level.length, level[0], level[2]]).toEqual([3, 55, 55]);
  });

  it('are one frame a measure, through the first bar of song 2', () => {
    expect(A.frames.map((f) => f.measure)).toEqual(Array.from({ length: 83 }, (_, m) => m));
    expect(B.frames.map((f) => f.measure)).toEqual(Array.from({ length: 68 }, (_, m) => m));
  });
});

describe('tallyBusyRun: the song maps (HOW_BUSY §5.3)', () => {
  const row = tallyBusyRun([A, B], BANDS);

  it('counts the whole songs, at one tempo, over the worlds handed in', () => {
    expect([row.bpm, row.worlds, row.songs]).toEqual([60, 2, 4]);
  });

  it('shares the songs by where their maps end against where they start: climb, level, fall', () => {
    expect(row.maps.direction).toEqual({ climb: 0.5, level: 0.25, fall: 0.25 });
  });

  it('shares the songs by their maps points: two, three, four', () => {
    expect(row.maps.points).toEqual({ two: 0.5, three: 0.25, four: 0.25 });
  });

  it('spreads the maps first and last ratings', () => {
    expect(row.maps.first).toEqual({ count: 4, least: 30, median: 30, most: 80 });
    expect(row.maps.last).toEqual({ count: 4, least: 30, median: 55, most: 80 });
  });
});

describe('tallyBusyRun: the done-when, in numbers (HOW_BUSY §5.3, §5.5)', () => {
  const row = tallyBusyRun([A, B], BANDS);

  it('of the songs with two choruses, shares those whose last chorus is higher, and those whose last is fuller', () => {
    // A song 1: 50 then 60; 50 (one group) then 78.75 (60 shared by two at a take of 1: 60 x 1.3125). Higher, fuller.
    // B song 0: 56 then 60; 66.5 (56 shared by three: 56 x 1.1875) then 60 (one group). Higher, not fuller.
    // B song 1: 62 then 50; 62 then 50 by the groups (75 by the robots). Neither.
    expect(row.chorusesRise).toEqual({ songs: 3, higherRating: 2 / 3, fuller: 1 / 3 });
  });

  it('reads a song of three choruses by its first and last, and a tie for the highest rating at its first place', () => {
    // World C, key 1:7: one song, chorus 60, verse 70, chorus 70, chorus 55. The last chorus is lower than the first
    // (the second is higher); the verse and the second chorus tie for the highest rating, and the verse is first.
    const x = ['x1'];
    const sections = [
      laid(0, 0, 4, [60, 60], 1, [group(x, 0, 3, 1)]),
      laid(1, 4, 4, [70, 70], 1, [group(x, 4, 7, 1)]),
      laid(2, 8, 4, [70, 70], 1, [group(x, 8, 11, 1)]),
      laid(3, 12, 4, [55, 55], 1, [group(x, 12, 15, 1)]),
      gap(4, 16, 2),
    ];
    const C = worldOf(1, 7, [song('shape-e', ['chorus', 'verse', 'chorus', 'chorus']), song('shape-c', ['verse'])], [sections], laid(0, 18, 4, [10, 10], 1, [group(x, 18, 21, 1)]));
    const c = tallyBusyRun([C], BANDS);
    expect(c.chorusesRise).toEqual({ songs: 1, higherRating: 0, fuller: 0 });
    expect(c.peaks).toEqual([{ shapeId: 'shape-e', songs: 1, places: [{ index: 1, type: 'verse', songs: 1 }] }]);
  });

  it('spreads the place in each shape that holds the song s highest rating', () => {
    expect(row.peaks).toEqual([
      { shapeId: 'shape-a', songs: 1, places: [{ index: 1, type: 'chorus', songs: 1 }] },
      {
        shapeId: 'shape-b',
        songs: 2,
        places: [
          { index: 0, type: 'chorus', songs: 1 },
          { index: 2, type: 'chorus', songs: 1 },
        ],
      },
      { shapeId: 'shape-d', songs: 1, places: [{ index: 2, type: 'chorus', songs: 1 }] },
    ]);
  });
});

describe('tallyBusyRun: who is out (HOW_BUSY §5.3)', () => {
  const row = tallyBusyRun([A, B], BANDS);

  it('shares the sections bars by the groups out on them, gaps out', () => {
    // A: 26 bars with one group, 46 with two, 4 with three (76). B: 30 with one, 25 with two, 8 with three (63).
    expect(row.out.bars).toBe(139);
    expect(row.out.groups).toEqual({ one: 56 / 139, two: 71 / 139, three: 12 / 139, four: 0 });
  });

  it('spreads the robots out on a bar', () => {
    // 40 bars with one robot, 16 with two, 39 with three, 33 with four, 7 with five, 4 with six: the 70th is a three.
    expect(row.out.robots).toEqual({ count: 139, least: 1, median: 3, most: 6 });
  });

  it('shares the bars with more robots out than each preset s cap sounds: Light 4, Standard 8, Full 12', () => {
    expect(row.out.overCaps).toEqual([
      { cap: 4, share: 11 / 139 },
      { cap: 8, share: 0 },
      { cap: 12, share: 0 },
    ]);
  });

  it('reads one world alone as its own', () => {
    expect(tallyBusyRun([A], BANDS).out.groups).toEqual({ one: 26 / 76, two: 46 / 76, three: 4 / 76, four: 0 });
  });
});

describe('tallyBusyRun: joins and leaves partway (HOW_BUSY §5.3)', () => {
  const row = tallyBusyRun([A, B], BANDS);

  it('spreads the joins and the leaves partway a song', () => {
    // Joins: A song 0 (b1), A song 1 (b1), B song 1 (r1). Leaves: A song 1 (a1 and a2).
    expect(row.partway.joins).toEqual({ count: 4, least: 0, median: 1, most: 1 });
    expect(row.partway.leaves).toEqual({ count: 4, least: 0, median: 0, most: 1 });
  });

  it('shares the verses and choruses long enough to have one: the lead and the least, 15 bars at 60 BPM', () => {
    // Nine verses and choruses; World B's 8- and 4-bar choruses are too short, its 15-bar verse just long enough.
    expect(row.partway.longEnough).toEqual({ sections: 9, share: 7 / 9 });
  });

  it('finds the shortest spell partway in seconds, and counts the joins that fade against those in at full', () => {
    // Spells partway at 4 s a bar: 10 bars (A's b1 in song 0), 11 (A's a1 and a2), 13 (A's b1 in song 1), 9 (B's r1).
    expect(row.partway.shortestSeconds).toBe(36);
    // A's two joins fade; B's is in at full.
    expect([row.partway.fades, row.partway.inAtFull]).toEqual([2, 1]);
  });

  it('has no shortest spell where no spell is partway', () => {
    const still = { ...B, frames: B.frames.filter((f) => f.song.songIndex !== 1 || f.song.section.index !== 1) };
    expect(tallyBusyRun([still], BANDS).partway.shortestSeconds).toBeNull();
  });
});

describe('tallyBusyRun: the shares and the tempo', () => {
  it('keeps every share from 0 to 1, each set adding to 1', () => {
    const row = tallyBusyRun([A, B], BANDS);
    const sets = [row.maps.direction, row.maps.points, row.out.groups].map((set) => Object.values(set));
    for (const set of sets) {
      expect(set.every((share) => share >= 0 && share <= 1)).toBe(true);
      expect(set.reduce((total, share) => total + share, 0)).toBeCloseTo(1, 12);
    }
  });

  it('throws on worlds at two tempos, and on none, as tallySongRun does', () => {
    expect(() => tallyBusyRun([A, { ...B, bpm: 100 }], BANDS)).toThrow(/tempo/);
    expect(() => tallyBusyRun([], BANDS)).toThrow(/no worlds/);
  });
});
