import { describe, expect, it } from 'vitest';

import { formatBusyReport, simPlayersOf, tallyBusyRun, type BusyPlayer } from './busyRun';
import { percentile, simNoiseMap, type SongSimFrame, type SongSimWorld } from './lifecycleSim';
import { generateCompositionSeed, generateRobotRosterBaseline } from './spawnSystem';
import { songMapOf } from '../engine/songMap';
import { partsAt } from '../engine/sectionGroups';
import { songOf, songPlace } from '../engine/songForm';
import { isSungBar, partsOn, sungBarsOn } from '../engine/songSingers';
import { FULLNESS_AS_WRITTEN } from '../constants';
import { developmentFloor } from '../engine/melodyDevelopment';
import { composeRobotMelody } from '../engine/regenerateMelody';
import { getBand } from '../data/bands/loadingContext';
import type { SongBands } from '../data/bands/bandKeys';
import type { MelodyEvent } from '../types/Robot';
import type { LaidGroup, LaidSection, LaidSinger, SectionType, Song } from '../types/song';

// The busy run's tallies (docs/specs/HOW_BUSY.md §5.3): two small worlds laid by hand, each row worked by hand from
// their laid sections. Pure: the frames' laid sections and the songs, the bands for the song maps, and the robots'
// melodies for the notes.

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

const laid = (index: number, start: number, bars: number, map: number[], take: number, groups: LaidGroup[], singers: LaidSinger[] = []): LaidSection => ({
  index,
  start,
  bars,
  hold: 1,
  map,
  take,
  groups,
  singers,
});

const singer = (id: string, cast: LaidSinger['cast'], from: number, to: number, sings = false): LaidSinger => ({ id, cast, from, to, ...(sings ? { sings: true as const } : {}) });

const gap = (index: number, start: number, bars: number): LaidSection => laid(index, start, bars, [], 0, []);

/** The dial reading a hand-laid section carries: the plainest (the run reads no band and no colours). */
const PLAIN_DIAL = { dial: 0, band: 'low', colours: 1 } as const;

const song = (shapeId: string, types: SectionType[]): Song => ({
  shapeId,
  character: 'hymn',
  sections: types.map((type) => ({ type, written: { key: 'C', roles: [] }, chords: [], passes: 1, ...PLAIN_DIAL })),
  ending: 'outro',
});

/** The companies of the hand-laid worlds' robots; every robot not named is a freelancer. */
const COMPANY_OF: Record<string, string> = {
  a1: 'co-a',
  a2: 'co-a',
  c1: 'co-c',
  c2: 'co-c',
  c3: 'co-c',
  q1: 'co-q',
  q2: 'co-q',
  r1: 'co-r',
  m1: 'co-m',
  f1: 'co-f',
  f2: 'co-f',
  f3: 'co-f',
  f4: 'co-f',
  f5: 'co-f',
  f6: 'co-f',
  k1: 'co-k',
  g1: 'co-g',
  g2: 'co-g',
  h1: 'co-h',
  h2: 'co-h',
};

/** A sim world from its songs' laid sections in order (gaps in), one frame a measure, then the first bar of the song
 *  after: songs 0 and 1 are whole. Its robots in the order they first come out, with their companies. Docking is not
 *  read by the busy tallies. */
function worldOf(x: number, y: number, songs: Song[], bySong: LaidSection[][], trailing: LaidSection): SongSimWorld {
  const frames: SongSimFrame[] = [];
  bySong.forEach((sections, songIndex) => {
    for (const section of sections) {
      for (let m = section.start; m < section.start + section.bars; m++) frames.push({ measure: m, song: { songIndex, section }, docking: [] });
    }
  });
  frames.push({ measure: trailing.start, song: { songIndex: bySong.length, section: trailing }, docking: [] });
  const sections = bySong.flat();
  const ids = [...new Set([...sections.flatMap((s) => s.groups.flatMap((g) => g.ids)), ...sections.flatMap((s) => s.singers.map((x) => x.id))])];
  return { x, y, bpm: BPM, robots: ids.map((id) => (COMPANY_OF[id] ? { id, companyId: COMPANY_OF[id] } : { id })), songs, frames };
}

/** Four quarter notes: a calm limit of 3, and 4 + p notes at a busy position p up to 4 (8, the eighths, at most). */
const QUARTERS: MelodyEvent[] = [1, 5, 9, 13].map((startStep, i) => ({ id: `q${i}`, startStep, length: '4n', noteIndex: i, octave: 4 }));

/** Every hand-laid robot plays the four quarters, at Max Intensity 4; p1 at 8. A robot's notes on a bar: at a fullness
 *  under 25, 4 − round((25 − f) ÷ 25 × 3), so 2 at 12.5 or under, 3 to 20.8, 4 above it; from 25, 4 + round((f − 25) ÷
 *  75 × its Max Intensity). */
const playerFor = (id: string): BusyPlayer => ({ home: QUARTERS, maxIntensity: id === 'p1' ? 8 : 4, options: { floor: 1, seed: 0.5 } });
const PLAYERS = (world: SongSimWorld): ReadonlyMap<string, BusyPlayer> => new Map(world.robots.map((r) => [r.id, playerFor(r.id)]));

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
 *
 * a and c are companies, b1 a freelancer. In song 1's verse a is on its own melodies, and so is b1, a freelancer's
 * spell, which the own row does not count.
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
    laid(1, 43, 20, [40, 40], 1, [group(c, 43, 62, 2), group(a, 43, 53, 1, { own: true }), group(['b1'], 50, 62, 1.5, { fadeBars: 3, own: true })]),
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
 *
 * q and r1 are companies (r1 a company of one), p1 a freelancer. r1 in song 0's chorus and q in song 1's last chorus
 * are on their own melodies.
 */
const B = (() => {
  const q = ['q1', 'q2'];
  const song0 = [
    laid(0, 0, 4, [30, 30], 1, [group(['p1'], 0, 3, 1.5)]),
    laid(1, 4, 8, [56, 56], 1, [group(['p1'], 4, 11, 2), group(q, 4, 11, 1), group(['r1'], 4, 11, 1, { own: true })]),
    laid(2, 12, 4, [60, 60], 1, [group(['p1'], 12, 15, 2)]),
    gap(3, 16, 2),
  ];
  const song1 = [
    laid(0, 18, 16, [62, 62], 1, [group(['p1'], 18, 33, 2)]),
    laid(1, 34, 15, [36, 36], 1, [group(q, 34, 48, 2), group(['r1'], 40, 48, 1)]),
    laid(2, 49, 16, [50, 50], 1, [group(['p1'], 49, 64, 2), group(q, 49, 64, 2, { own: true })]),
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
  const row = tallyBusyRun([A, B], BANDS, PLAYERS);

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
  const row = tallyBusyRun([A, B], BANDS, PLAYERS);

  it('of the songs with two choruses, shares those whose last chorus is higher, and those whose last is fuller', () => {
    // A song 1: 50 then 60; 50 (one group) then 78.75 (60 shared by two at a take of 1: 60 x 1.3125). Higher, fuller.
    // B song 0: 56 then 60; 66.5 (56 shared by three: 56 x 1.1875) then 60 (one group). Higher, not fuller.
    // B song 1: 62 then 50; 62 then 50 by the groups (75 by the robots). Neither.
    expect(row.chorusesRise).toEqual({ songs: 3, higherRating: 2 / 3, fuller: 1 / 3, fullerAsWritten: 1 / 3 });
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
    const c = tallyBusyRun([C], BANDS, PLAYERS);
    expect(c.chorusesRise).toEqual({ songs: 1, higherRating: 0, fuller: 0, fullerAsWritten: 0 });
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

/**
 * World E, key 5:7: two songs of shape-f (chorus, verse, chorus, then the ending chorus), each the same up to its
 * ending. The first chorus is 55, the verse 40 with e2 joining partway on its fifth bar (in at full, for 8 bars, 32 s),
 * the last real chorus 60; e1 alone in every chorus. Song 0 ends thinning (50, three groups, e2 and e3 leaving partway
 * after 6 and 4 bars), song 1 fading (70, three groups out to its last bar).
 */
const E = (() => {
  const shapeF = (ending: 'thin' | 'fade'): Song => ({
    shapeId: 'shape-f',
    character: 'hymn',
    sections: [
      { type: 'chorus', written: { key: 'C', roles: [] }, chords: [], passes: 1, ...PLAIN_DIAL },
      { type: 'verse', written: { key: 'C', roles: [] }, chords: [], passes: 1, ...PLAIN_DIAL },
      { type: 'chorus', written: { key: 'C', roles: [] }, chords: [], passes: 1, ...PLAIN_DIAL },
      { type: 'chorus', written: { key: 'C', roles: [] }, chords: [], passes: 1, ending, ...PLAIN_DIAL },
    ],
    ending,
  });
  const songAt = (start: number, ending: LaidSection): LaidSection[] => [
    laid(0, start, 8, [55, 55], 1, [group(['e1'], start, start + 7, 1)]),
    laid(1, start + 8, 12, [40, 40], 1, [group(['e1'], start + 8, start + 19, 2), group(['e2'], start + 12, start + 19, 1)]),
    laid(2, start + 20, 8, [60, 60], 1, [group(['e1'], start + 20, start + 27, 1)]),
    ending,
    gap(4, start + 36, 2),
  ];
  const song0 = songAt(0, { ...laid(3, 28, 8, [50, 50], 1, [group(['e1'], 28, 35, 2), group(['e2'], 28, 33, 1.5), group(['e3'], 28, 31, 1)]), ending: 'thin' });
  const song1 = songAt(38, { ...laid(3, 66, 8, [70, 70], 1, [group(['e1'], 66, 73, 2), group(['e2'], 66, 73, 1.5), group(['e3'], 66, 73, 1)]), ending: 'fade' });
  const trailing = laid(0, 76, 8, [10, 10], 1, [group(['e1'], 76, 83, 1)]);
  return worldOf(5, 7, [shapeF('thin'), shapeF('fade'), song('shape-c', ['verse'])], [song0, song1], trailing);
})();

describe('tallyBusyRun: an ending chorus read apart (THE_CATALOGUE Task 22)', () => {
  const row = tallyBusyRun([E], BANDS, PLAYERS);

  it('compares a song s first chorus with its last real chorus, never its ending', () => {
    // Both songs: 55 then 60, one group each. Song 0's thinning ending (50) is lower than the first chorus.
    expect(row.chorusesRise).toEqual({ songs: 2, higherRating: 1, fuller: 1, fullerAsWritten: 1 });
  });

  it('places a song s highest rating outside its ending', () => {
    // Song 1's fading ending is 70, its highest bar; the last real chorus (60) holds the song's highest rating.
    expect(row.peaks).toEqual([{ shapeId: 'shape-f', songs: 2, places: [{ index: 2, type: 'chorus', songs: 2 }] }]);
  });

  it('counts no leave of a thinning ending as a leave partway, and no ending as a chorus long enough', () => {
    expect(row.partway.joins).toEqual({ count: 2, least: 1, median: 1, most: 1 });
    expect(row.partway.leaves).toEqual({ count: 2, least: 0, median: 0, most: 0 });
    expect(row.partway.longEnough.sections).toBe(6);
    expect(row.partway.shortestSeconds).toBe(32);
    expect([row.partway.fades, row.partway.inAtFull]).toEqual([0, 2]);
  });

  it('counts the endings it read by kind', () => {
    expect(row.endings).toEqual({ thin: 1, fade: 1 });
    expect(tallyBusyRun([A, B], BANDS, PLAYERS).endings).toEqual({ thin: 0, fade: 0 });
  });

  it('still reads an ending s bars for who is out', () => {
    // 8 + 12 + 8 + 8 bars a song; the thinning ending has 3 groups out on 4 bars, the fading one on 8.
    expect(row.out.bars).toBe(72);
    expect(row.out.groups.three).toBeCloseTo(12 / 72, 12);
  });
});

describe('tallyBusyRun: who is out (HOW_BUSY §5.3)', () => {
  const row = tallyBusyRun([A, B], BANDS, PLAYERS);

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
    expect(tallyBusyRun([A], BANDS, PLAYERS).out.groups).toEqual({ one: 26 / 76, two: 46 / 76, three: 4 / 76, four: 0 });
  });
});

describe('tallyBusyRun: joins and leaves partway (HOW_BUSY §5.3)', () => {
  const row = tallyBusyRun([A, B], BANDS, PLAYERS);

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
    expect(tallyBusyRun([still], BANDS, PLAYERS).partway.shortestSeconds).toBeNull();
  });
});

// ========================================
// THREE SMALL WORLDS FOR ONE ROW EACH
// ========================================

/**
 * World D, key 6:7, one song (shape-h): a chorus of 8 bars (40) with d1 in front and two groups behind on their own
 * melodies from its first bar, m1 with n1 (a company's robot and a freelancer) and o1 (a freelancer), then an outro of
 * 4 (30), a borrower, with the same three. Shared 2, 1, 1: 20, 10, 10 at 40, and 15, 7.5, 7.5 at 30. No group ever
 * plays as written.
 */
const D = (() => {
  const mn = ['m1', 'n1'];
  const sections = [
    laid(0, 0, 8, [40, 40], 1, [group(['d1'], 0, 7, 2), group(mn, 0, 7, 1, { own: true }), group(['o1'], 0, 7, 1, { own: true })]),
    laid(1, 8, 4, [30, 30], 1, [group(['d1'], 8, 11, 2), group(mn, 8, 11, 1, { own: true }), group(['o1'], 8, 11, 1, { own: true })]),
    gap(2, 12, 2),
  ];
  return worldOf(6, 7, [song('shape-h', ['chorus', 'outro']), song('shape-c', ['verse'])], [sections], laid(0, 14, 4, [10, 10], 1, [group(['d1'], 14, 17, 1)]));
})();

/**
 * World F, key 5:7, one song (shape-f): a verse of five bars whose map puts a bar in each bracket (20, 40, 60, 70, 90),
 * x1 in front throughout, y1 from bar 2 and z1 from bar 3, weights 2, 1, 1, a take of 1. Fullness: x1 20; x1 40; x1
 * 52.5 and y1 26.25; x1 56.4, y1 and z1 28.2; x1 86.25, y1 and z1 73.1. Notes: 3; 5; 5 + 4; 6 + 4 + 4; 7 + 7 + 7.
 */
const F = (() => {
  const sections = [
    laid(0, 0, 5, [20, 40, 60, 70, 90], 1, [group(['x1'], 0, 4, 2), group(['y1'], 2, 4, 1), group(['z1'], 3, 4, 1)]),
    gap(1, 5, 2),
  ];
  return worldOf(5, 7, [song('shape-f', ['verse']), song('shape-c', ['verse'])], [sections], laid(0, 7, 4, [10, 10], 1, [group(['x1'], 7, 10, 1)]));
})();

/**
 * World G, key 4:7, one song (shape-g) of three 4-bar sections: a verse (40) with g1 and g2 in front and h1 and h2
 * behind; a chorus (50) with f1 to f6 in front and h1 and h2 still out behind; a chorus (50) with h1 and h2 in front
 * and f1 to f6 behind. At a cap of 4, robots arriving g, h, f: on bar 4 f1 and f2 take the slots g left, f3 and f4 put
 * out h2 and h1, and f5 and f6 wait the chorus through; on bar 8 h1 and h2 put out f4 and f3. At 8 everyone sounds.
 */
const G = (() => {
  const g = ['g1', 'g2'];
  const h = ['h1', 'h2'];
  const f = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'];
  const sections = [
    laid(0, 0, 4, [40, 40], 1, [group(g, 0, 3, 2), group(h, 0, 3, 1)]),
    laid(1, 4, 4, [50, 50], 1, [group(f, 4, 7, 2), group(h, 4, 7, 1)]),
    laid(2, 8, 4, [50, 50], 1, [group(h, 8, 11, 2), group(f, 8, 11, 1)]),
    gap(3, 12, 2),
  ];
  return worldOf(4, 7, [song('shape-g', ['verse', 'chorus', 'chorus']), song('shape-c', ['verse'])], [sections], laid(0, 14, 4, [10, 10], 1, [group(g, 14, 17, 1)]));
})();

/**
 * World H, key 7:7, one song (shape-k): a verse of five bars climbing 36 to 50 (36, 40, 43, 47, 50), e1 in front and
 * k1, a company of one, joining on its last bar on its own melodies: at 50, the top of its bracket, where the
 * section's first bar is at 36, near the floor of the same one.
 */
const H = (() => {
  const sections = [laid(0, 0, 5, [36, 50], 1, [group(['e1'], 0, 4, 2), group(['k1'], 4, 4, 1, { own: true })]), gap(1, 5, 2)];
  return worldOf(7, 7, [song('shape-k', ['verse']), song('shape-c', ['verse'])], [sections], laid(0, 7, 4, [10, 10], 1, [group(['e1'], 7, 10, 1)]));
})();

/**
 * World K, key 8:7, one song (shape-m), robots listed u1 to u3, v1, t1, w1: a verse of 8 bars (40) with u1 to u3 in
 * front, v1 joining on bar 2, t1 out to bar 3 and w1 out throughout; then a chorus of 4 (50) with v1 in front and u1 to
 * u3 and w1 behind. At a cap of 4: u1 to u3 and t1 sound from bar 0 and w1 waits; v1 waits from bar 2; t1's slot on bar
 * 4 goes to w1, which waited longer, though v1 is listed first; so on bar 8 v1 puts w1 out.
 */
const K = (() => {
  const u = ['u1', 'u2', 'u3'];
  const sections = [
    laid(0, 0, 8, [40, 40], 1, [group(u, 0, 7, 2), group(['v1'], 2, 7, 1), group(['t1'], 0, 3, 1), group(['w1'], 0, 7, 1)]),
    laid(1, 8, 4, [50, 50], 1, [group(['v1'], 8, 11, 2), group(u, 8, 11, 1), group(['w1'], 8, 11, 1)]),
    gap(2, 12, 2),
  ];
  return worldOf(8, 7, [song('shape-m', ['verse', 'chorus']), song('shape-c', ['verse'])], [sections], laid(0, 14, 4, [10, 10], 1, [group(u, 14, 17, 1)]));
})();

/**
 * World S, key 6:7, one song (shape-s), the singers laid beside the groups (THE_SINGER Task 45): a verse of 4 bars
 * (s1 and s2 in front, x1 the tune's singer out throughout), then a chorus of 4 (s1 to s4 in front, x1 still the tune's
 * singer to its third bar, x2 the chorus singer and x3 the bridge singer on its last two). Singers out: one on bars 0
 * to 5, three on bar 6, two on bar 7. At a cap of 4 the singers rank over the group in front (Task 54): x1 sounds
 * through its spell, so s4 waits on bars 4 and 5; on bar 6 x2 and x3 put out s3 and s2; on bar 7 s2 and s3 wait. At 8
 * everyone sounds.
 */
const S = (() => {
  const sections = [
    laid(0, 0, 4, [40, 40], 1, [group(['s1', 's2'], 0, 3, 2)], [singer('x1', 'main', 0, 3, true)]),
    laid(1, 4, 4, [60, 60], 1, [group(['s1', 's2', 's3', 's4'], 4, 7, 2)], [singer('x1', 'main', 4, 6, true), singer('x2', 'chorus', 6, 7), singer('x3', 'bridge', 6, 7)]),
    gap(2, 8, 2),
  ];
  // Song 0 is a real one's first verse and first chorus: the tune's singer reads a real tune (sungBarsOn), which a
  // hand-made song with no roles has none of.
  const real = Array.from({ length: 6 }, (_, i) => songOf('6:7', i)).find((s) => s.sections.some((x) => x.type === 'verse' && !x.connector) && s.sections.some((x) => x.type === 'chorus' && !x.connector))!;
  const [verse, chorus] = (['verse', 'chorus'] as const).map((type) => real.sections.find((x) => x.type === type && !x.connector)!);
  return worldOf(6, 7, [{ ...real, shapeId: 'shape-s', sections: [verse, chorus] }, song('shape-c', ['verse'])], [sections], laid(0, 10, 4, [10, 10], 1, [group(['s1'], 10, 13, 1)]));
})();

/** `world` with every laid section's singers changed by `change`: the same groups, the same song. */
const resung = (world: SongSimWorld, change: (section: LaidSection) => LaidSinger[]): SongSimWorld => ({
  ...world,
  frames: world.frames.map((frame) => ({ ...frame, song: { ...frame.song, section: { ...frame.song.section, singers: change(frame.song.section) } } })),
});

/** `world` with every section's singers taken off. */
const withoutSingers = (world: SongSimWorld): SongSimWorld => resung(world, () => []);

describe('tallyBusyRun: the singers (THE_SINGER Task 45)', () => {
  it('counts the bars with one, two and three singers out, as shares of the bars, gaps out', () => {
    expect(tallyBusyRun([S], BANDS, PLAYERS).out.singers).toEqual({ one: 6 / 8, two: 1 / 8, three: 1 / 8 });
    expect(tallyBusyRun([S], BANDS, PLAYERS).out.bars).toBe(8);
  });

  it('counts a robot laid for two casts once, and a world with no singers as none', () => {
    const twice = resung(S, (section) => (section.index === 1 ? [...section.singers, singer('x1', 'chorus', 4, 6)] : section.singers));
    expect(tallyBusyRun([twice], BANDS, PLAYERS).out.singers).toEqual({ one: 6 / 8, two: 1 / 8, three: 1 / 8 });
    expect(tallyBusyRun([A, B], BANDS, PLAYERS).out.singers).toEqual({ one: 0, two: 0, three: 0 });
  });

  it('counts the singers among the robots out on a bar, as the phone admits them', () => {
    // Without singers S has two robots out on the verse's four bars and four on the chorus's. With them: x1 on bars 0 to
    // 5 (3 on the verse, 5 on bars 4 and 5), x1, x2 and x3 on bar 6 (7), x2 and x3 on bar 7 (6).
    expect(tallyBusyRun([withoutSingers(S)], BANDS, PLAYERS).out.robots).toEqual({ count: 8, least: 2, median: 2, most: 4 });
    expect(tallyBusyRun([S], BANDS, PLAYERS).out.robots).toEqual({ count: 8, least: 3, median: 3, most: 7 });
  });

  const notesOfBrackets = (world: SongSimWorld) =>
    tallyBusyRun([world], BANDS, PLAYERS).notes.flatMap((bracket) => (bracket.notes.count > 0 ? [[bracket.notes.count, bracket.notes.least, bracket.notes.most]] : []));

  it('counts a singer on its own melody as the group in front s fullness plays it, with its group s notes', () => {
    // Every hand-laid robot plays the four quarters (Max Intensity 4): 5 notes at the verse's 40, 6 at the chorus's 60,
    // and 4 at 25, as written. With no singer tune-singing, x1, x2 and x3 play their own melodies at the group in front's
    // fullness, not held (THE_SINGER Task 51, Open Question 26). The verse's bars 0 to 2 and the chorus's 4 to 6 are sung
    // bars, on which the group in front is held to 25: s1 and s2 play 4 each, s1 to s4 4 each. The verse's bars: s1 and
    // s2 and x1, 13 on a sung bar, 15 on bar 3; the chorus's bars 4 and 5: s1 to s4 and x1, 22; bar 6: s1 to s4, x1, x2
    // and x3, 34; bar 7, not sung: s1 to s4, x2 and x3, 36.
    // Re-pinned (Task 51), the group in front held on a sung bar: without singers [4, 10, 10] and [4, 24, 24] are now
    // [4, 8, 10] and [4, 16, 24] (4 notes each on a sung bar, where it was 5 and 6); on their own [4, 15, 15] and
    // [4, 30, 42] are now [4, 13, 15] and [4, 22, 36].
    const own = resung(S, (section) => section.singers.map(({ sings: _sings, ...rest }) => rest));
    expect(notesOfBrackets(withoutSingers(S))).toEqual([
      [4, 8, 10],
      [4, 16, 24],
    ]);
    expect(notesOfBrackets(own)).toEqual([
      [4, 13, 15],
      [4, 22, 36],
    ]);
  });

  it('counts the tune s singer by the tune s bar it plays, not by its own melody', () => {
    // The verse's bars: s1 and s2 at 4 each on a sung bar (bars 0 to 2, held to 25: THE_SINGER Task 51) and at 5 each on
    // bar 3, and the tune's bar for x1 as sungBarsOn reads it, the oracle here: the tune follows the group in front's
    // fullness from before the hold, so it reads partsAt as it is written.
    const world = { worldKey: '6:7', place: songPlace('6:7', 0), song: S.songs[0] };
    const section = S.frames[0].song.section;
    const sung = [0, 1, 2, 3].map((m) => sungBarsOn(world, section, m, partsAt(section, m), [{ id: 'x1', floor: 1 }]).get('x1')?.length);
    expect(sung.every((n) => n !== undefined && n > 0)).toBe(true);
    const bar = (m: number) => (isSungBar(world, section, m) ? 2 * 4 : 2 * 5) + sung[m]!;
    expect([0, 1, 2].every((m) => isSungBar(world, section, m)) && !isSungBar(world, section, 3), 'precondition: bars 0 to 2 are sung, bar 3 is not').toBe(true);
    const [verse] = notesOfBrackets(S);
    expect(verse).toEqual([4, Math.min(...[0, 1, 2, 3].map(bar)), Math.max(...[0, 1, 2, 3].map(bar))]);
  });

  it('has no bar on the phone without the tune s singer, at 4 and at 8 (THE_SINGER Task 54)', () => {
    // The singers rank over the group in front, the tune s singer first: x1 keeps its slot through bar 6, so s4 waits on
    // bars 4 and 5 (x1 and s1 to s3 fill the four), and on bar 6 x2 and x3 put out s3 and s2, the newest of the group in
    // front. On bar 7 x1 is home and s2 and s3 still wait behind s1, x2 and x3: the group in front waits on bars 4 to 7,
    // 4 of 8, and the tune s singer never. Before the rank x1 was put out on bar 4 and waited to bar 6, 3 of 8.
    expect(tallyBusyRun([S], BANDS, PLAYERS).phone).toEqual([
      { cap: 4, putOut: { count: 1, least: 2, median: 2, most: 2 }, startsPuttingOut: 0, frontWaits: 4 / 8, singerWaits: 0 },
      { cap: 8, putOut: { count: 1, least: 0, median: 0, most: 0 }, startsPuttingOut: 0, frontWaits: 0, singerWaits: 0 },
    ]);
  });

  it('counts none where no section has a tune s singer', () => {
    const none = withoutSingers(S);
    expect(tallyBusyRun([none], BANDS, PLAYERS).phone.map((p) => p.singerWaits)).toEqual([0, 0]);
  });

  it('reads the group in front s fullness, and every group s, as it was with a singer s part beside it', () => {
    const row = tallyBusyRun([S], BANDS, PLAYERS);
    const bare = tallyBusyRun([withoutSingers(S)], BANDS, PLAYERS);
    expect(row.thin).toEqual(bare.thin);
    expect(row.chorusesRise).toEqual(bare.chorusesRise);
  });

  it('prints the singers under who is out, and the singer s waits beside the group in front s', () => {
    const blocks = formatBusyReport([tallyBusyRun([S], BANDS, PLAYERS)])
      .split('\n\n')
      .map((block) => block.split('\n'));
    const phone = blocks[9];
    expect(phone[0]).toBe('| BPM | Cap | Put out for the group in front, a song (least, median, most) | Section starts putting one out | Bars a robot in front waits | Bars the tune singer waits |');
    expect(phone[2]).toBe('| 60 | 4 | 2, 2, 2 | 0.0 % | 50.0 % | 0.0 % |');
    expect(phone[3]).toBe('| 60 | 8 | 0, 0, 0 | 0.0 % | 0.0 % | 0.0 % |');
    expect(blocks[10]).toEqual(['| BPM | Bars | One, two, three singers out (never three: spec §1.11) |', '|---|---|---|', '| 60 | 8 | 75.0 %, 12.5 %, 12.5 % |']);
  });
});

describe('tallyBusyRun: how thin it is (HOW_BUSY §5.3, §1.6, Q7)', () => {
  const row = tallyBusyRun([A, B], BANDS, PLAYERS);

  it('spreads each group s fullness over the bars it is out', () => {
    // 234 group-bars (A 130, B 104). The thinnest is b1 on the first bar of its fade in A's verse: 40 shared by 2, 1
    // and 1.5 x 1/3, so 40 x 0.5 / 3.5. The 117th is a 25: 93 group-bars are under it, and B's last chorus has p1 and
    // q at 25 each for 16 bars. The fullest is p1 alone at 62.
    const { fullness } = row.thin;
    expect([fullness.count, fullness.median, fullness.most]).toEqual([234, 25, 62]);
    expect(fullness.least).toBeCloseTo((40 * 0.5) / 3.5, 9);
  });

  it('shares the group-bars at as written or over, over all and a song, 25 itself counted', () => {
    // A song 0: 16 of 38 (a at 45, 36 and 30 in the chorus). A song 1: 55 of 92 (b1 alone at 50; c at 26.7 for 7 bars
    // of the verse; the last chorus's 52.5 and 26.25). B song 0: 16 of 32 (p1 at 30, 33.25 and 60). B song 1: 54 of 72
    // (p1 at 62; q alone at 36; the last chorus's two groups at 25 exactly).
    expect(row.thin.asWritten).toEqual({ at: 25, overAll: 141 / 234, bySong: { count: 4, least: 16 / 38, median: 16 / 32, most: 54 / 72 } });
  });

  it('spreads each group s fullness on a song s first bar, and shares the songs never at as written', () => {
    // A: a at 20, b1 at 50. B: p1 at 30, p1 at 62. Every song has a group at as written somewhere.
    expect(row.thin.firstBar).toEqual({ count: 4, least: 20, median: 30, most: 62 });
    expect(row.thin.neverAsWritten).toBe(0);
  });

  it('reads every group out on a first bar, not the group in front alone, and finds a song never at as written', () => {
    const d = tallyBusyRun([D], BANDS, PLAYERS);
    expect(d.thin.firstBar).toEqual({ count: 3, least: 10, median: 10, most: 20 });
    expect([d.thin.neverAsWritten, d.thin.asWritten.overAll]).toEqual([1, 0]);
    expect(tallyBusyRun([A, B, D], BANDS, PLAYERS).thin.neverAsWritten).toBe(1 / 5);
  });
});

describe('tallyBusyRun: notes a bar, by bracket (HOW_BUSY §5.3, §1.7)', () => {
  it('spreads the notes every robot out plays on a bar, by the bracket of the bar s rating', () => {
    // 0 to 33, 12 bars: A's intro (a at 20: 3 + 3), A's outro (a at 20, b1 at 10: 3 + 3 + 2), B's intro (p1 at 30, at
    // Max Intensity 8: 5). 34 to 50, 83 bars: 5 on 16 (b1 alone at 50), 10 on 21, 11 on 9, 12 on 17, 15 on 10, 16 on
    // 2, 18 on 8. 51 to 66, 44 bars: 8 on 20 (p1 alone at 60 and 62), 14 on 8 (B's three groups at 56: 5 + 3 + 3 + 3),
    // 17 on 16 (A's last chorus: 5 + 4 + 4 + 4). Nothing higher.
    expect(tallyBusyRun([A, B], BANDS, PLAYERS).notes).toEqual([
      { from: 0, to: 33, notes: { count: 12, least: 5, median: 6, most: 8 } },
      { from: 34, to: 50, notes: { count: 83, least: 5, median: 11, most: 18 } },
      { from: 51, to: 66, notes: { count: 44, least: 8, median: 14, most: 17 } },
      { from: 67, to: 75, notes: { count: 0, least: 0, median: 0, most: 0 } },
      { from: 76, to: 100, notes: { count: 0, least: 0, median: 0, most: 0 } },
    ]);
  });

  it('rises from each bracket to the next on a section that climbs through them all', () => {
    expect(tallyBusyRun([F], BANDS, PLAYERS).notes.map((b) => [b.notes.count, b.notes.median])).toEqual([
      [1, 3],
      [1, 5],
      [1, 9],
      [1, 14],
      [1, 21],
    ]);
  });

  it('throws on a robot out with no player', () => {
    expect(() => tallyBusyRun([A], BANDS, () => new Map())).toThrow(/no player for a1/);
  });
});

describe('tallyBusyRun: a join s thinning (HOW_BUSY §5.3, §1.6, A12)', () => {
  it('spreads how far each group already out falls on the bar a group joins partway, fades and in at full apart', () => {
    // Fades: A song 0, a from 45 to 36 as b1 comes in at half its weight; A song 1, c from 80/3 to 80/3.5 and a from
    // 40/3 to 40/3.5 as b1 comes in at a third of 1.5. In at full: B song 1, q from 36 to 24 as r1 comes in.
    const { joinThinning } = tallyBusyRun([A, B], BANDS, PLAYERS);
    expect([joinThinning.fades.count, joinThinning.fades.most]).toEqual([3, 9]);
    expect(joinThinning.fades.least).toBeCloseTo(40 / 3 - 40 / 3.5, 9);
    expect(joinThinning.fades.median).toBeCloseTo(80 / 3 - 80 / 3.5, 9);
    expect(joinThinning.inAtFull).toEqual({ count: 1, least: 12, median: 12, most: 12 });
  });
});

describe('tallyBusyRun: by seat or own (HOW_BUSY §5.3, §1.8)', () => {
  const thirds = (low: [number, number], middle: [number, number], top: [number, number]) => [
    { from: 0, to: 1 / 3, spells: low[0], share: low[1] },
    { from: 1 / 3, to: 2 / 3, spells: middle[0], share: middle[1] },
    { from: 2 / 3, to: 1, spells: top[0], share: top[1] },
  ];

  it('shares the spells of a company behind on its own melodies, by where its first bar s rating sits in its bracket', () => {
    // Six spells of a company behind. The low third: r1 in B's verse at 36 (2 of 16 up 34 to 50). The middle: a in A's
    // verse at 40 (6 of 16), c in A's last chorus at 60 (9 of 15), q and r1 in B's first chorus at 56 (5 of 15, a third
    // exactly). The top: q in B's last chorus at 50. Own: a, r1 at 56, q at 50. b1's spells are a freelancer's, and
    // A's outro borrows.
    expect(tallyBusyRun([A, B], BANDS, PLAYERS).own).toEqual({ spells: 6, share: 0.5, byPlace: thirds([1, 0], [4, 0.5], [1, 1]) });
  });

  it('counts a group with a company in it, a freelancer beside it, and leaves out a freelancers group and a borrower', () => {
    // World D: m1 with n1 in its chorus at 40, on their own melodies; o1 a freelancer; the outro borrows all three.
    expect(tallyBusyRun([D], BANDS, PLAYERS).own).toEqual({ spells: 1, share: 1, byPlace: thirds([0, 0], [1, 1], [0, 0]) });
  });

  it('reads the rating on the spell s own first bar, not the section s', () => {
    // World H: k1 joins at 50, the top of 34 to 50; the section starts at 36, in its low third.
    expect(tallyBusyRun([H], BANDS, PLAYERS).own).toEqual({ spells: 1, share: 1, byPlace: thirds([0, 0], [0, 0], [1, 1]) });
  });
});

describe('tallyBusyRun: the phone (HOW_BUSY §5.3, §1.12, Q5)', () => {
  it('puts nobody out and keeps nobody in front waiting where each section s groups fit, at 4 and at 8', () => {
    // A and B: no group in front is over four, and where more than four are out (A's verse) the group in front came in
    // on a section start with the slots free.
    const none = { putOut: { count: 4, least: 0, median: 0, most: 0 }, startsPuttingOut: 0, frontWaits: 0, singerWaits: 0 };
    expect(tallyBusyRun([A, B], BANDS, PLAYERS).phone).toEqual([
      { cap: 4, ...none },
      { cap: 8, ...none },
    ]);
  });

  it('counts the robots put out for the group in front, a song and by section start, and the bars one of it waits', () => {
    // G at 4: two put out on bar 4 and two on bar 8, so 4 in its song and 2 of its 3 section starts; f5 and f6 wait on
    // bars 4 to 7, 4 bars. With A and B: 2 of 15 section starts, 4 of 151 bars.
    expect(tallyBusyRun([G], BANDS, PLAYERS).phone[0]).toEqual({ cap: 4, putOut: { count: 1, least: 4, median: 4, most: 4 }, startsPuttingOut: 2 / 3, frontWaits: 4 / 12, singerWaits: 0 });
    expect(tallyBusyRun([A, B, G], BANDS, PLAYERS).phone).toEqual([
      { cap: 4, putOut: { count: 5, least: 0, median: 0, most: 4 }, startsPuttingOut: 2 / 15, frontWaits: 4 / 151, singerWaits: 0 },
      { cap: 8, putOut: { count: 5, least: 0, median: 0, most: 0 }, startsPuttingOut: 0, frontWaits: 0, singerWaits: 0 },
    ]);
  });

  it('admits first come first served, so a freed slot goes to the robot that waited longest', () => {
    // World K at 4: w1 takes t1's slot on bar 4, so v1, in front on bar 8, puts it out: 1 in its song, 1 of 2 starts.
    expect(tallyBusyRun([K], BANDS, PLAYERS).phone[0]).toEqual({ cap: 4, putOut: { count: 1, least: 1, median: 1, most: 1 }, startsPuttingOut: 1 / 2, frontWaits: 0, singerWaits: 0 });
  });
});

describe('simPlayersOf (HOW_BUSY §5.3)', () => {
  it('plays each robot of a sim world as spawn composes it, as melodyDevelopment.worlds.test.ts does', () => {
    const world: SongSimWorld = { x: 12, y: 68, bpm: BPM, robots: Array.from({ length: 12 }, (_, i) => ({ id: `sim-${i}` })), songs: [], frames: [] };
    const players = simPlayersOf(world);
    const noiseMap = simNoiseMap(12, 68);
    // A home event's id is a fresh UUID each time it is composed: compare everything else.
    const unnamed = (events: MelodyEvent[]) => events.map((e) => ({ ...e, id: '' }));
    expect([...players.keys()]).toEqual(world.robots.map((r) => r.id));
    generateRobotRosterBaseline(noiseMap, 12).forEach((b, i) => {
      const seed = generateCompositionSeed(noiseMap, i);
      const player = players.get(`sim-${i}`)!;
      expect({ ...player, home: unnamed(player.home) }).toEqual({
        home: unnamed(composeRobotMelody({ ...b, compositionSeed: seed }, '12:68')),
        maxIntensity: b.journeyMaxIntensity,
        options: { floor: developmentFloor(b.audioAttributes.adsr.attack, getBand('bpm').max), seed, octaveRange: b.octaveRange },
      });
    });
  });
});

describe('formatBusyReport (HOW_BUSY §5.3)', () => {
  const row = tallyBusyRun([A, B], BANDS, PLAYERS);
  const blocks = formatBusyReport([row, { ...row, bpm: 100 }])
    .split('\n\n')
    .map((block) => block.split('\n'));

  it('prints a table a row group, each a line a tempo (a tempo and shape for the peaks, a tempo and cap for the phone)', () => {
    expect(blocks.map((lines) => lines.length)).toEqual([4, 4, 2 + 6, 4, 4, 4, 4, 4, 4, 2 + 4, 4, 4]);
    expect(blocks.every((lines) => lines[1].startsWith('|---'))).toBe(true);
    expect(blocks.map((lines) => lines[2].split(' | ')[0])).toEqual(Array(12).fill('| 60'));
  });

  it('prints what the rows hold', () => {
    const [maps, rise, peaks, out, partway, thin, notes, thinning, own, phone, singers, room] = blocks;
    expect(maps[2]).toBe('| 60 | 4 | 50.0 %, 25.0 %, 25.0 % | 50.0 %, 25.0 %, 25.0 % | 30.0, 30.0, 80.0 | 30.0, 55.0, 80.0 |');
    expect(rise[2]).toBe('| 60 | 3 | 66.7 % | 33.3 % | 33.3 % |');
    expect(room[2]).toBe('| 60 | 0 | – | 0 | – |');
    expect(peaks[3]).toBe('| 60 | shape-b | 2 | #0 chorus: 1, #2 chorus: 1 |');
    expect(out[2]).toBe('| 60 | 139 | 40.3 %, 51.1 %, 8.6 %, 0.0 % | 1, 3, 6 | 7.9 % | 0.0 % | 0.0 % |');
    expect(partway[2]).toBe('| 60 | 0, 1, 1 | 0, 0, 1 | 9: 77.8 % | 36 | 2, 1 |');
    expect(thin[2]).toBe('| 60 | 5.7, 25.0, 62.0 | 60.3 % | 42.1 %, 50.0 %, 75.0 % | 0.0 % | 20.0, 30.0, 62.0 |');
    expect(notes[0]).toBe('| BPM | 0–33 | 34–50 | 51–66 | 67–75 | 76–100 |');
    expect(notes[2]).toBe('| 60 | 12: 5, 6, 8 | 83: 5, 11, 18 | 44: 8, 14, 17 | – | – |');
    expect(thinning[2]).toBe('| 60 | 3: 1.9, 3.8, 9.0 | 1: 12.0, 12.0, 12.0 |');
    expect(own[0]).toBe('| BPM | Spells | On their own melodies | 0–33 % up the bracket | 33–67 % | 67–100 % |');
    expect(own[2]).toBe('| 60 | 6 | 50.0 % | 1: 0.0 % | 4: 50.0 % | 1: 100.0 % |');
    expect(phone[2]).toBe('| 60 | 4 | 0, 0, 0 | 0.0 % | 0.0 % | 0.0 % |');
    expect(phone[4]).toBe('| 100 | 4 | 0, 0, 0 | 0.0 % | 0.0 % | 0.0 % |');
    expect(singers[2]).toBe('| 60 | 139 | 0.0 %, 0.0 %, 0.0 % |');
  });

  it('prints none for a shortest spell the rows do not have', () => {
    const still = { ...B, frames: B.frames.filter((f) => f.song.songIndex !== 1 || f.song.section.index !== 1) };
    const lines = formatBusyReport([tallyBusyRun([still], BANDS, PLAYERS)]).split('\n\n')[4].split('\n');
    expect(lines[2].split(' | ')[4]).toBe('–');
  });
});

describe('tallyBusyRun: the shares and the tempo', () => {
  it('keeps every share from 0 to 1, each set adding to 1', () => {
    const row = tallyBusyRun([A, B], BANDS, PLAYERS);
    const sets = [row.maps.direction, row.maps.points, row.out.groups].map((set) => Object.values(set));
    for (const set of sets) {
      expect(set.every((share) => share >= 0 && share <= 1)).toBe(true);
      expect(set.reduce((total, share) => total + share, 0)).toBeCloseTo(1, 12);
    }
  });

  it('throws on worlds at two tempos, and on none, as tallySongRun does', () => {
    expect(() => tallyBusyRun([A, { ...B, bpm: 100 }], BANDS, PLAYERS)).toThrow(/tempo/);
    expect(() => tallyBusyRun([], BANDS, PLAYERS)).toThrow(/no worlds/);
  });
});

// THE_SINGER Task 51 (docs/specs/THE_SINGER.md §1.15): the run reads a bar's parts through partsOn, as the engine does,
// so on a sung bar the group in front is at 25 at the most in the run too. World S's song is a real verse and chorus,
// so it has a tune and sung bars; its group in front is alone, so its fullness is the bar's rating (40, then 60).
describe('tallyBusyRun: the room rule (THE_SINGER Task 51)', () => {
  const world = { worldKey: '6:7', place: songPlace('6:7', 0), song: S.songs[0] };
  const bars = [0, 1, 2, 3, 4, 5, 6, 7];
  const sectionOn = (m: number) => S.frames.find((frame) => frame.measure === m)!.song.section;
  const front = (m: number) => partsOn(world, sectionOn(m), m).get('s1')!.fullness;
  const written = (m: number) => partsAt(sectionOn(m), m).get('s1')!.fullness;

  it('has bars held to as written and bars not, so that what follows is not vacuous', () => {
    const held = bars.filter((m) => isSungBar(world, sectionOn(m), m));
    expect(held.length).toBeGreaterThan(0);
    expect(held.length).toBeLessThan(bars.length);
    for (const m of held) expect(written(m), `m${m} is busier than as written`).toBeGreaterThan(FULLNESS_AS_WRITTEN);
  });

  it("spreads the group in front's fullness as the engine reads it: held on a sung bar, its own on any other", () => {
    const values = bars.map(front);
    expect(values.some((v, m) => v !== written(m)), 'precondition: the rule moves a bar').toBe(true);
    expect(tallyBusyRun([S], BANDS, PLAYERS).thin.fullness).toEqual({
      count: 8,
      least: percentile(values, 0),
      median: percentile(values, 50),
      most: percentile(values, 100),
    });
  });

  it('counts the first bar of a song at the fullness it is held to, when it is a sung bar', () => {
    const first = tallyBusyRun([S], BANDS, PLAYERS).thin.firstBar;
    expect(first).toEqual({ count: 1, least: front(0), median: front(0), most: front(0) });
  });
});

// THE_SINGER Task 56 (docs/specs/THE_SINGER.md §5.3, §5.5): the busy run's sung rows. The group in front's fullness is
// a mean over the sung bars and a mean over the band's (every other bar of a section that sings), and the share of
// songs whose last chorus is fuller than the first is worked out with the room rule (partsOn) and without it (partsAt).
describe('tallyBusyRun: the sung rows (THE_SINGER Task 56)', () => {
  // World R, key 9:7, one song (shape-r) of two choruses of a real song, each only its first two bars (both sung, which
  // the first test checks), r1 and r2 in front throughout: the first chorus at 40, the last at 70. Held to 25 on a sung
  // bar, both choruses are at 25 on both bars: the last is no fuller. As written, 40 then 70: it is.
  const R = (() => {
    const real = Array.from({ length: 6 }, (_, i) => songOf('9:7', i)).find((s) => s.sections.some((x) => x.type === 'chorus' && !x.connector))!;
    const chorus = real.sections.find((x) => x.type === 'chorus' && !x.connector)!;
    const sections = [laid(0, 0, 2, [40, 40], 1, [group(['r1', 'r2'], 0, 1, 2)]), laid(1, 2, 2, [70, 70], 1, [group(['r1', 'r2'], 2, 3, 2)])];
    return worldOf(9, 7, [{ ...real, shapeId: 'shape-r', sections: [chorus, chorus] }, song('shape-c', ['verse'])], [sections], laid(0, 4, 4, [10, 10], 1, [group(['r1'], 4, 7, 1)]));
  })();

  it('has sung bars in R, so that what follows is not vacuous', () => {
    const world = { worldKey: '9:7', place: songPlace('9:7', 0), song: R.songs[0] };
    for (const frame of R.frames.slice(0, 4)) expect(isSungBar(world, frame.song.section, frame.measure), `m${frame.measure}`).toBe(true);
  });

  it('means the group in front s fullness over the sung bars and over the band s, held to 25 on the first', () => {
    // S: its bars 0 to 2 and 4 to 6 are sung (Task 51's test), the group in front alone at the bar's rating (40, 60),
    // held to 25 on each: 6 bars at 25. The band's bars are 3 and 7, at 40 and at 60: 2 bars at 50. The gap's two bars
    // are no section of the song and no bar of either.
    const { room } = tallyBusyRun([S], BANDS, PLAYERS);
    expect(room.sung.bars).toBe(6);
    expect(room.sung.mean).toBeCloseTo(25, 9);
    expect(room.band.bars).toBe(2);
    expect(room.band.mean).toBeCloseTo(50, 9);
    expect(room.sung.mean).toBeLessThanOrEqual(FULLNESS_AS_WRITTEN);
  });

  it('pools the bars of every world, a mean over the bars and not over the worlds', () => {
    // R: 4 sung bars at 25. With S: 10 sung bars at 25; the band's bars are S's alone.
    const { room } = tallyBusyRun([S, R], BANDS, PLAYERS);
    expect([room.sung.bars, room.band.bars]).toEqual([10, 2]);
    expect(room.sung.mean).toBeCloseTo(25, 9);
    expect(room.band.mean).toBeCloseTo(50, 9);
  });

  it('counts no bar of a section that sings nothing, a world with no tune holding none of either', () => {
    const { room } = tallyBusyRun([A, B], BANDS, PLAYERS);
    expect(room).toEqual({ sung: { bars: 0, mean: 0 }, band: { bars: 0, mean: 0 } });
  });

  it('gives the last-chorus-fuller share with the rule and without it, which differ where the rule flattens the last', () => {
    const { chorusesRise } = tallyBusyRun([R], BANDS, PLAYERS);
    expect(chorusesRise).toEqual({ songs: 1, higherRating: 1, fuller: 0, fullerAsWritten: 1 });
  });

  it('gives the two shares as one where no bar is held, a world with no tune among them', () => {
    const { chorusesRise } = tallyBusyRun([A, B], BANDS, PLAYERS);
    expect(chorusesRise.fullerAsWritten).toBe(chorusesRise.fuller);
    expect(chorusesRise.fuller).toBe(1 / 3);
  });

  it('prints both pairs: the two shares side by side, and the two means with their bars', () => {
    const blocks = formatBusyReport([tallyBusyRun([R], BANDS, PLAYERS), tallyBusyRun([S], BANDS, PLAYERS)].map((row, i) => ({ ...row, bpm: 60 + i * 40 })))
      .split('\n\n')
      .map((block) => block.split('\n'));
    const rise = blocks[1];
    expect(rise[0]).toBe('| BPM | Songs with two choruses | Last chorus higher | Last chorus fuller | Last chorus fuller, no room rule |');
    expect(rise[2]).toBe('| 60 | 1 | 100.0 % | 0.0 % | 100.0 % |');
    expect(blocks[11]).toEqual([
      "| BPM | Sung bars | Group in front on a sung bar (mean) | The band's bars | Group in front on the band's bar (mean) |",
      '|---|---|---|---|---|',
      '| 60 | 4 | 25.0 | 0 | – |',
      '| 100 | 6 | 25.0 | 2 | 50.0 |',
    ]);
  });
});

describe('tallyBusyRun: the group in front, not the first group out (THE_SINGER Task 56)', () => {
  it('counts no bar on which the group in front is home, a group behind it still out', () => {
    // R's first chorus with its group in front leaving after bar 0 and a group behind staying to bar 1: bar 1 is a sung
    // bar with nobody in front, so it is no bar of either mean. The sung bars are bar 0 and the last chorus's two.
    const R = (() => {
      const real = Array.from({ length: 6 }, (_, i) => songOf('9:7', i)).find((s) => s.sections.some((x) => x.type === 'chorus' && !x.connector))!;
      const chorus = real.sections.find((x) => x.type === 'chorus' && !x.connector)!;
      const sections = [
        laid(0, 0, 2, [40, 40], 1, [group(['r1'], 0, 0, 2), group(['r2'], 0, 1, 1)]),
        laid(1, 2, 2, [70, 70], 1, [group(['r1', 'r2'], 2, 3, 2)]),
      ];
      return worldOf(9, 7, [{ ...real, shapeId: 'shape-r', sections: [chorus, chorus] }, song('shape-c', ['verse'])], [sections], laid(0, 4, 4, [10, 10], 1, [group(['r1'], 4, 7, 1)]));
    })();
    const { room } = tallyBusyRun([R], BANDS, PLAYERS);
    expect(room.sung.bars).toBe(3);
    expect(room.band.bars).toBe(0);
  });
});
