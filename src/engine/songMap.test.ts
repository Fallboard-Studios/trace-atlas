import alea from 'alea';
import { describe, expect, it, vi } from 'vitest';

import { placeName, ratingAt, sectionDraws, sectionMapsOf, songMapOf, type MapSection } from './songMap';
import { songOf } from './songForm';
import { connectorTypeOf } from './chordWalk';
import { SECTION_BEND, SECTION_DRIFT, SECTION_LONG_CHORDS, SONG_MAP_BEND, SONG_MAP_POINT_ODDS } from '../constants';
import { CLASSIC } from '../data/bands/classic';
import { overlayBands, songBandsOf } from '../data/bands/resolveBands';
import { THEME_IDS, THEMES, type ThemeId } from '../data/bands/themes';
import { MAP_ROWS, PROGRESSIONS } from '../data/songTables';
import type { SongBands } from '../data/bands/bandKeys';
import type { SectionType, SongDirection } from '../types/song';

// How Busy (docs/specs/HOW_BUSY.md §1.3, §1.4): the song map, the section maps and the rating on a bar. Pure: the
// world's key, a song's place in the setlist and the theme's three bands, all handed in.

// ========================================
// HELPERS
// ========================================

const CLASSIC_SONG = songBandsOf(CLASSIC);

/** A theme's three song bands as its real column resolves them over Classic. */
const bandsOf = (theme: ThemeId): SongBands => songBandsOf(overlayBands(CLASSIC, THEMES[theme]));

/** Keys for the sweeps: any string is a world's key to these functions. */
const keys = (count: number, prefix = 'map-probe'): string[] => Array.from({ length: count }, (_, i) => `${prefix}:${i}`);

/** The stream name of a place, as spec §4 writes it: the opener, or the slot. Spelled out here, not read from the
 *  module, so a stream keyed on anything else fails. */
const streamPlace = (place: number): string => (place < 1 ? 'opener' : 'slot:' + (place - 1));

/**
 * The six draws of a song map's stream in the order spec §4's table gives them: its direction, its point count, its
 * low end, its high end, two bends. Read with alea itself, so the cases hold the module to the spec's stream and
 * order and not to its own reading of them.
 */
function drawsOf(key: string, place: number) {
  const rand = alea(key + ':busy:' + streamPlace(place) + ':map');
  return { direction: rand(), count: rand(), low: rand(), high: rand(), bends: [rand(), rand()] };
}

/** The direction a draw picks from a band's weights: the first of climb, level, fall whose running weight it is under. */
function directionOn(draw: number, bands: SongBands): SongDirection {
  const { climb, level, fall } = bands.direction.weights;
  const at = draw * (climb + level + fall);
  if (at < climb) return 'climb';
  return at < climb + level ? 'level' : 'fall';
}

/** How many points a draw gives: two, three or four on SONG_MAP_POINT_ODDS laid end to end. */
function countOn(draw: number): number {
  const [two, three] = SONG_MAP_POINT_ODDS;
  if (draw < two) return 2;
  return draw < two + three ? 3 : 4;
}

/** A song map worked out from the spec's words and the six draws (§1.3), beside the module's own. */
function expectedMap(key: string, place: number, bands: SongBands): number[] {
  const draws = drawsOf(key, place);
  const low = bands.low.min + draws.low * (bands.low.max - bands.low.min);
  const high = bands.high.min + draws.high * (bands.high.max - bands.high.min);
  const way = directionOn(draws.direction, bands);
  const held = (low + high) / 2;
  const first = way === 'climb' ? low : way === 'fall' ? high : held;
  const last = way === 'climb' ? high : way === 'fall' ? low : held;
  const count = countOn(draws.count);
  return Array.from({ length: count }, (_, i) => {
    if (i === 0) return first;
    if (i === count - 1) return last;
    const onLine = first + ((last - first) * i) / (count - 1);
    return Math.min(100, Math.max(0, onLine + (draws.bends[i - 1] * 2 - 1) * SONG_MAP_BEND));
  });
}

/** Two maps alike point for point, to nine places (the two are worked out apart, so a last digit may differ). */
function expectMaps(actual: readonly number[], expected: readonly number[], label: string): void {
  expect(actual.length, label).toBe(expected.length);
  actual.forEach((point, i) => expect(point, `${label} point ${i}`).toBeCloseTo(expected[i], 9));
}

/** The straight line between a map's ends, read at point `i`. */
const onLineAt = (map: readonly number[], i: number): number => map[0] + ((map[map.length - 1] - map[0]) * i) / (map.length - 1);

/** A share of `list` that passes `test`. */
const shareOf = <T>(list: readonly T[], test: (item: T) => boolean): number => list.filter(test).length / list.length;

// ========================================
// THE SONG MAP (§1.3)
// ========================================

describe('placeName (spec §1.3 A2, the streams of a song)', () => {
  it('names the opener for place 0 and the slot for each place after it', () => {
    expect(placeName(0)).toBe('opener');
    expect(placeName(1)).toBe('slot:0');
    expect(placeName(2)).toBe('slot:1');
    expect(placeName(4)).toBe('slot:3');
  });
});

describe('songMapOf (spec §1.3, the song map)', () => {
  const SWEEP = keys(6000);

  it('gives the same map for a key, a place and bands whichever place is asked first (two fresh copies of the module)', async () => {
    vi.resetModules();
    const forward = await import('./songMap');
    vi.resetModules();
    const backward = await import('./songMap');
    for (const key of keys(24, 'order-probe')) {
      const ahead = [0, 1, 2, 3, 4].map((place) => forward.songMapOf(key, place, CLASSIC_SONG));
      const behind = [4, 3, 2, 1, 0].map((place) => backward.songMapOf(key, place, CLASSIC_SONG)).reverse();
      expect(behind, key).toEqual(ahead);
    }
  });

  it('is the map the six draws of its stream give, in the order direction, count, low, high, two bends', () => {
    for (const key of SWEEP.slice(0, 1500)) {
      for (const place of [0, 1, 4]) expectMaps(songMapOf(key, place, CLASSIC_SONG), expectedMap(key, place, CLASSIC_SONG), `${key} place ${place}`);
    }
  });

  it('has two, three or four points, each a rating from 0 to 100, under every theme and at every place', () => {
    for (const theme of THEME_IDS) {
      const bands = bandsOf(theme);
      for (const key of SWEEP.slice(0, 300)) {
        for (const place of [0, 1, 2, 3, 4]) {
          const map = songMapOf(key, place, bands);
          expect([2, 3, 4], `${theme} ${key} ${place}`).toContain(map.length);
          for (const point of map) {
            expect(Number.isFinite(point), `${theme} ${key} ${place}`).toBe(true);
            expect(point, `${theme} ${key} ${place}`).toBeGreaterThanOrEqual(0);
            expect(point, `${theme} ${key} ${place}`).toBeLessThanOrEqual(100);
          }
        }
      }
    }
  });

  it('draws two points 70 % of the time, three 20 % and four 10 %, over 6,000 keys', () => {
    const counts = SWEEP.map((key) => songMapOf(key, 0, CLASSIC_SONG).length);
    expect(shareOf(counts, (n) => n === 2)).toBeCloseTo(SONG_MAP_POINT_ODDS[0], 1);
    expect(shareOf(counts, (n) => n === 3)).toBeGreaterThan(SONG_MAP_POINT_ODDS[1] - 0.03);
    expect(shareOf(counts, (n) => n === 3)).toBeLessThan(SONG_MAP_POINT_ODDS[1] + 0.03);
    expect(shareOf(counts, (n) => n === 4)).toBeGreaterThan(SONG_MAP_POINT_ODDS[2] - 0.03);
    expect(shareOf(counts, (n) => n === 4)).toBeLessThan(SONG_MAP_POINT_ODDS[2] + 0.03);
  });

  it('reads the point count off the second draw of the stream, whatever the direction drew', () => {
    for (const key of SWEEP.slice(0, 2000)) expect(songMapOf(key, 0, CLASSIC_SONG).length, key).toBe(countOn(drawsOf(key, 0).count));
  });

  // Classic's low band ends under its high band, so a map's two ends tell its direction.
  const wayOf = (map: readonly number[]): SongDirection => {
    const first = map[0];
    const last = map[map.length - 1];
    if (first === last) return 'level';
    return first < last ? 'climb' : 'fall';
  };

  it('under Classic climbs seven songs in ten, holds level two and falls one, over 6,000 keys', () => {
    const ways = SWEEP.map((key) => wayOf(songMapOf(key, 0, CLASSIC_SONG)));
    expect(Math.abs(shareOf(ways, (way) => way === 'climb') - 0.7)).toBeLessThan(0.03);
    expect(Math.abs(shareOf(ways, (way) => way === 'level') - 0.2)).toBeLessThan(0.03);
    expect(Math.abs(shareOf(ways, (way) => way === 'fall') - 0.1)).toBeLessThan(0.03);
  });

  it('follows the theme band for its direction: Beacon holds level seven in ten, Wreck falls four in ten', () => {
    const waysUnder = (theme: ThemeId) => SWEEP.map((key) => wayOf(songMapOf(key, 0, bandsOf(theme))));
    const beacon = waysUnder('beacon');
    expect(Math.abs(shareOf(beacon, (way) => way === 'level') - 0.7)).toBeLessThan(0.03);
    expect(Math.abs(shareOf(beacon, (way) => way === 'climb') - 0.2)).toBeLessThan(0.03);
    const wreck = waysUnder('wreck');
    expect(Math.abs(shareOf(wreck, (way) => way === 'fall') - 0.4)).toBeLessThan(0.03);
    expect(Math.abs(shareOf(wreck, (way) => way === 'climb') - 0.3)).toBeLessThan(0.03);
  });

  it('never draws a direction whose weight is 0: Polar Low never holds level', () => {
    const polar = bandsOf('polarLow');
    expect(polar.direction.weights.level).toBe(0);
    const ways = SWEEP.map((key) => wayOf(songMapOf(key, 0, polar)));
    expect(ways.filter((way) => way === 'level')).toHaveLength(0);
    expect(Math.abs(shareOf(ways, (way) => way === 'climb') - 0.5)).toBeLessThan(0.03);
  });

  it.each([
    ['climb', { climb: 1, level: 0, fall: 0 }],
    ['level', { climb: 0, level: 1, fall: 0 }],
    ['fall', { climb: 0, level: 0, fall: 1 }],
    ['fall', { climb: 0, level: 0, fall: 0.001 }],
  ] as const)('draws %s alone when it is the one direction weighted (%j)', (only, weights) => {
    const bands: SongBands = { ...CLASSIC_SONG, direction: { weights } };
    for (const key of SWEEP.slice(0, 1000)) expect(wayOf(songMapOf(key, 0, bands)), key).toBe(only);
  });

  it('a climb starts in the low band and ends in the high band; a fall is the other way', () => {
    const { low, high } = CLASSIC_SONG;
    let climbs = 0;
    let falls = 0;
    for (const key of SWEEP) {
      const map = songMapOf(key, 0, CLASSIC_SONG);
      const way = directionOn(drawsOf(key, 0).direction, CLASSIC_SONG);
      const [first, last] = [map[0], map[map.length - 1]];
      if (way === 'climb') {
        climbs += 1;
        expect(first >= low.min && first <= low.max, `${key} first ${first}`).toBe(true);
        expect(last >= high.min && last <= high.max, `${key} last ${last}`).toBe(true);
      } else if (way === 'fall') {
        falls += 1;
        expect(first >= high.min && first <= high.max, `${key} first ${first}`).toBe(true);
        expect(last >= low.min && last <= low.max, `${key} last ${last}`).toBe(true);
      }
    }
    expect(climbs).toBeGreaterThan(3000);
    expect(falls).toBeGreaterThan(300);
  });

  it('draws each end evenly across its band: the lowest and highest ends reach both edges of each band', () => {
    const { low, high } = CLASSIC_SONG;
    const climbs = SWEEP.map((key) => songMapOf(key, 0, CLASSIC_SONG)).filter((map) => map[0] < map[map.length - 1]);
    const firsts = climbs.map((map) => map[0]);
    const lasts = climbs.map((map) => map[map.length - 1]);
    expect(Math.min(...firsts)).toBeLessThan(low.min + 0.5);
    expect(Math.max(...firsts)).toBeGreaterThan(low.max - 0.5);
    expect(Math.min(...lasts)).toBeLessThan(high.min + 0.5);
    expect(Math.max(...lasts)).toBeGreaterThan(high.max - 0.5);
    // Even, not bunched: about a quarter of the ends sit in the band's bottom quarter.
    expect(Math.abs(shareOf(firsts, (x) => x < low.min + (low.max - low.min) / 4) - 0.25)).toBeLessThan(0.03);
    expect(Math.abs(shareOf(lasts, (x) => x < high.min + (high.max - high.min) / 4) - 0.25)).toBeLessThan(0.03);
  });

  it('a level song holds one number at both ends: the midpoint of its low draw and its high draw', () => {
    const { low, high } = CLASSIC_SONG;
    let levels = 0;
    for (const key of SWEEP) {
      const draws = drawsOf(key, 0);
      if (directionOn(draws.direction, CLASSIC_SONG) !== 'level') continue;
      levels += 1;
      const map = songMapOf(key, 0, CLASSIC_SONG);
      const lowEnd = low.min + draws.low * (low.max - low.min);
      const highEnd = high.min + draws.high * (high.max - high.min);
      expect(map[0], key).toBe(map[map.length - 1]);
      expect(map[0], key).toBeCloseTo((lowEnd + highEnd) / 2, 9);
    }
    expect(levels).toBeGreaterThan(900);
  });

  it('keeps a middle point within the bend of the straight line between the ends, and inside 0 to 100', () => {
    let middles = 0;
    let furthest = 0;
    for (const key of SWEEP) {
      const map = songMapOf(key, 0, CLASSIC_SONG);
      for (let i = 1; i < map.length - 1; i += 1) {
        middles += 1;
        const off = Math.abs(map[i] - onLineAt(map, i));
        furthest = Math.max(furthest, off);
        expect(off, `${key} point ${i}`).toBeLessThanOrEqual(SONG_MAP_BEND + 1e-9);
        expect(map[i], `${key} point ${i}`).toBeGreaterThanOrEqual(0);
        expect(map[i], `${key} point ${i}`).toBeLessThanOrEqual(100);
      }
    }
    expect(middles).toBeGreaterThan(2000);
    // The bend is used, not a fraction of it: some middle point sits nearly the whole bend off its line.
    expect(furthest).toBeGreaterThan(SONG_MAP_BEND - 1);
  });

  it('bends a middle point either way, about half above the line and half below', () => {
    const offs: number[] = [];
    for (const key of SWEEP) {
      const map = songMapOf(key, 0, CLASSIC_SONG);
      if (map.length === 3) offs.push(map[1] - onLineAt(map, 1));
    }
    expect(offs.length).toBeGreaterThan(1000);
    expect(Math.abs(shareOf(offs, (off) => off > 0) - 0.5)).toBeLessThan(0.05);
  });

  it('gives the two middle points of a four-point map their own bends, each on its own third of the line', () => {
    let fours = 0;
    let apart = 0;
    for (const key of SWEEP) {
      const map = songMapOf(key, 0, CLASSIC_SONG);
      if (map.length !== 4) continue;
      fours += 1;
      const draws = drawsOf(key, 0);
      const bent = [1, 2].map((i) => Math.min(100, Math.max(0, onLineAt(map, i) + (draws.bends[i - 1] * 2 - 1) * SONG_MAP_BEND)));
      expect(map[1], `${key} point 1`).toBeCloseTo(bent[0], 9);
      expect(map[2], `${key} point 2`).toBeCloseTo(bent[1], 9);
      if (Math.abs(map[1] - onLineAt(map, 1) - (map[2] - onLineAt(map, 2))) > 1) apart += 1;
    }
    expect(fours).toBeGreaterThan(400);
    expect(apart).toBeGreaterThan(fours * 0.8);
  });

  it('holds a bent point at 100 or at 0 when the bend would carry it past: a song near an edge', () => {
    const top: SongBands = { direction: { weights: { climb: 0, level: 1, fall: 0 } }, low: { min: 94, max: 96 }, high: { min: 98, max: 100 } };
    const bottom: SongBands = { direction: { weights: { climb: 0, level: 1, fall: 0 } }, low: { min: 0, max: 2 }, high: { min: 4, max: 6 } };
    let atTop = 0;
    let atBottom = 0;
    for (const key of SWEEP.slice(0, 2000)) {
      const high = songMapOf(key, 0, top);
      const low = songMapOf(key, 0, bottom);
      for (const point of [...high, ...low]) {
        expect(point, key).toBeGreaterThanOrEqual(0);
        expect(point, key).toBeLessThanOrEqual(100);
      }
      expectMaps(high, expectedMap(key, 0, top), `${key} top`);
      expectMaps(low, expectedMap(key, 0, bottom), `${key} bottom`);
      atTop += high.slice(1, -1).filter((point) => point === 100).length;
      atBottom += low.slice(1, -1).filter((point) => point === 0).length;
    }
    expect(atTop).toBeGreaterThan(100);
    expect(atBottom).toBeGreaterThan(100);
  });

  it('gives another theme another map from the same draws: Anchor has the direction and the point count of Classic, and its own ends', () => {
    const anchor = bandsOf('anchor');
    expect(anchor.direction).toStrictEqual(CLASSIC_SONG.direction);
    let differing = 0;
    for (const key of SWEEP.slice(0, 1500)) {
      const classicMap = songMapOf(key, 0, CLASSIC_SONG);
      const anchorMap = songMapOf(key, 0, anchor);
      expectMaps(anchorMap, expectedMap(key, 0, anchor), `${key} anchor`);
      expect(anchorMap.length, key).toBe(classicMap.length);
      expect(wayOf(anchorMap), key).toBe(wayOf(classicMap));
      if (wayOf(classicMap) === 'climb') {
        // The same low draw lands the same share of the way along each theme's own low band.
        const along = (map: readonly number[], bands: SongBands) => (map[0] - bands.low.min) / (bands.low.max - bands.low.min);
        expect(along(anchorMap, anchor), key).toBeCloseTo(along(classicMap, CLASSIC_SONG), 9);
      }
      if (JSON.stringify(anchorMap) !== JSON.stringify(classicMap)) differing += 1;
    }
    expect(differing).toBe(1500);
  });

  it('is the map of its theme under every theme: each of the fourteen agrees with its own bands and the six draws', () => {
    for (const theme of THEME_IDS) {
      const bands = bandsOf(theme);
      for (const key of SWEEP.slice(0, 200)) expectMaps(songMapOf(key, 2, bands), expectedMap(key, 2, bands), `${theme} ${key}`);
    }
  });

  it('gives each place of a world its own map, and each world its own', () => {
    const sample = SWEEP.slice(0, 400);
    const sameAsOpener = sample.filter((key) => JSON.stringify(songMapOf(key, 0, CLASSIC_SONG)) === JSON.stringify(songMapOf(key, 1, CLASSIC_SONG)));
    expect(sameAsOpener).toHaveLength(0);
    const sameAsNextSlot = sample.filter((key) => JSON.stringify(songMapOf(key, 1, CLASSIC_SONG)) === JSON.stringify(songMapOf(key, 2, CLASSIC_SONG)));
    expect(sameAsNextSlot).toHaveLength(0);
    const maps = new Set(sample.map((key) => JSON.stringify(songMapOf(key, 0, CLASSIC_SONG))));
    expect(maps.size).toBe(sample.length);
  });

  it('keeps a map by the values of its bands, not the object: a band moved in place gives the new map, never a stale one', () => {
    const bands: SongBands = {
      direction: { weights: { climb: 7, level: 2, fall: 1 } },
      low: { min: 20, max: 40 },
      high: { min: 70, max: 100 },
    };
    const key = 'memo-probe:0';
    const before = [...songMapOf(key, 0, bands)];
    expectMaps(before, expectedMap(key, 0, CLASSIC_SONG), 'before');

    bands.low.min = 0;
    bands.low.max = 10;
    expectMaps(songMapOf(key, 0, bands), expectedMap(key, 0, bands), 'low moved');
    expect(songMapOf(key, 0, bands)).not.toEqual(before);

    bands.high.max = 80;
    expectMaps(songMapOf(key, 0, bands), expectedMap(key, 0, bands), 'high moved');

    bands.direction.weights.climb = 0;
    bands.direction.weights.fall = 7;
    expectMaps(songMapOf(key, 0, bands), expectedMap(key, 0, bands), 'direction moved');

    // And bands of the first values, in a new object, give the first map again.
    expect(songMapOf(key, 0, songBandsOf(CLASSIC))).toEqual(before);
  });

  it('hands back a map the caller cannot use to change the next answer', () => {
    const key = 'memo-probe:1';
    const first = songMapOf(key, 0, CLASSIC_SONG);
    const copy = [...first];
    try {
      (first as number[])[0] = -1;
      (first as number[]).push(999);
    } catch {
      // A frozen list is fine too.
    }
    expect([...songMapOf(key, 0, CLASSIC_SONG)]).toEqual(copy);
  });

  it('reads a place under 1 as the opener', () => {
    expect([...songMapOf('place-probe', -1, CLASSIC_SONG)]).toEqual([...songMapOf('place-probe', 0, CLASSIC_SONG)]);
  });
});

// ========================================
// THE SECTION MAPS (§1.4)
// ========================================

/** Spec §1.4's table, typed in: a drawn type, its lean, and the least and the most of its tilt (its last point less
 *  its first). */
const MAP_TABLE: readonly (readonly [SectionType, number, number, number])[] = [
  ['intro', -10, 0, 20],
  ['verse', -5, -5, 20],
  ['chorus', 10, -5, 10],
  ['bridge', -5, -20, 20],
  ['outro', -10, -25, 0],
];
const SMALL_TYPES: readonly SectionType[] = ['verseIntro', 'verseOutro', 'chorusIntro', 'chorusOutro'];

const clamp = (rating: number): number => Math.min(100, Math.max(0, rating));
const sum = (list: readonly number[]): number => list.reduce((total, x) => total + x, 0);
const isDrawn = (section: MapSection): boolean => MAP_ROWS[section.type] !== undefined;
const centreOf = (map: readonly number[]): number => (map[0] + map[map.length - 1]) / 2;

/** Bands that keep a climbing song well inside 0 to 100: nothing a section adds to it reaches an edge. */
const MID_CLIMB: SongBands = {
  direction: { weights: { climb: 1, level: 0, fall: 0 } },
  low: { min: 35, max: 45 },
  high: { min: 55, max: 65 },
};

/** The nine draws of a section's own stream, read with alea itself in the order spec §4's table gives them: its
 *  drift, its tilt, its bend, then six for the groups behind. */
function sectionStream(key: string, place: number, index: number): number[] {
  const rand = alea(key + ':busy:' + streamPlace(place) + ':section:' + index);
  return Array.from({ length: 9 }, () => rand());
}

/** A song map read at a share of the song's length, 0 to 1: straight lines between its evenly spaced points. */
function songMapAt(map: readonly number[], share: number): number {
  const at = Math.min(1, Math.max(0, share)) * (map.length - 1);
  const i = Math.min(map.length - 2, Math.floor(at));
  return map[i] + (map[i + 1] - map[i]) * (at - i);
}

/** A song map's average over a stretch of the song, by reading it at 1,000 places: slow and plain, beside the
 *  module's own sum. Good to within 0.0002. */
function averageOver(map: readonly number[], from: number, to: number): number {
  const READS = 1000;
  let total = 0;
  for (let i = 0; i < READS; i += 1) total += songMapAt(map, from + ((to - from) * (i + 0.5)) / READS);
  return total / READS;
}

/** Each section's stretch of the song, as shares of the song's chords (A1). */
function stretches(sections: readonly MapSection[]): [number, number][] {
  const total = sum(sections.map((section) => section.chords));
  let before = 0;
  return sections.map((section) => {
    const from = before / total;
    before += section.chords;
    return [from, before / total];
  });
}

/** Every section map of a song, worked out from the spec's words (§1.4), the song map and each section's own stream. */
function expectedSectionMaps(key: string, place: number, sections: readonly MapSection[], bands: SongBands): number[][] {
  const songMap = expectedMap(key, place, bands);
  const spans = stretches(sections);
  const draws = sections.map((_, i) => sectionStream(key, place, i));

  // A drawn section's lean and drift; the shift is their average over the drawn sections, weighted by chords (A3).
  const offsets = sections.map((section, i) => {
    const row = MAP_ROWS[section.type];
    return row ? row.lean + (draws[i][0] * 2 - 1) * SECTION_DRIFT : undefined;
  });
  let weighed = 0;
  let chords = 0;
  sections.forEach((section, i) => {
    const offset = offsets[i];
    if (offset === undefined) return;
    weighed += offset * section.chords;
    chords += section.chords;
  });
  const shift = chords > 0 ? weighed / chords : 0;

  const drawn = sections.map((section, i) => {
    const row = MAP_ROWS[section.type];
    const offset = offsets[i];
    if (!row || offset === undefined) return undefined;
    const centre = averageOver(songMap, spans[i][0], spans[i][1]) + offset - shift;
    const tilt = row.tilt[0] + draws[i][1] * (row.tilt[1] - row.tilt[0]);
    const first = clamp(centre - tilt / 2);
    const last = clamp(centre + tilt / 2);
    if (section.chords < SECTION_LONG_CHORDS) return [first, last];
    return [first, clamp((first + last) / 2 + (draws[i][2] * 2 - 1) * SECTION_BEND), last];
  });

  // A run of small sections is one line between the drawn sections either side of it, shared by chords.
  return sections.map((section, i) => {
    const own = drawn[i];
    if (own) return own;
    let start = i;
    while (start > 0 && !drawn[start - 1]) start -= 1;
    let end = i;
    while (end < sections.length - 1 && !drawn[end + 1]) end += 1;
    const before = start > 0 ? drawn[start - 1] : undefined;
    const after = end < sections.length - 1 ? drawn[end + 1] : undefined;
    const from = before ? before[before.length - 1] : songMap[0];
    const to = after ? after[0] : songMap[songMap.length - 1];
    const run = sum(sections.slice(start, end + 1).map((s) => s.chords));
    const lead = sum(sections.slice(start, i).map((s) => s.chords));
    return [from + ((to - from) * lead) / run, from + ((to - from) * (lead + section.chords)) / run];
  });
}

/** Two songs' section maps alike, point for point, to three places (the average is read two ways). */
function expectSectionMaps(actual: readonly (readonly number[])[], expected: readonly (readonly number[])[], label: string): void {
  expect(actual.length, label).toBe(expected.length);
  actual.forEach((map, i) => {
    expect(map.length, `${label} section ${i}`).toBe(expected[i].length);
    map.forEach((point, p) => expect(point, `${label} section ${i} point ${p}`).toBeCloseTo(expected[i][p], 3));
  });
}

const chordsOf = (progressionId: string): number => {
  const progression = PROGRESSIONS.find((p) => p.id === progressionId);
  if (!progression) throw new Error('songMap.test: no progression ' + progressionId);
  return progression.chords.length;
};

interface ProbeSong {
  key: string;
  place: number;
  sections: MapSection[];
}

/** A connector of two chords at every join that can take one (docs/specs/CHORD_GRAMMAR.md §1.7, connectorTypeOf):
 *  a stand-in for the joins the plan's Task 14 lays into the song, so the small sections' maps are read on real
 *  songs before the form writes its own. */
function withConnectors(sections: readonly MapSection[]): MapSection[] {
  return sections.flatMap((section, i) => {
    const next = sections[i + 1];
    const type = next && connectorTypeOf(section.type, next.type);
    return type ? [section, { type, chords: 2 }] : [section];
  });
}

/** Real songs: the opener and the first three slots of each key as songForm.ts draws them, each section as its type
 *  and its chords (its progression's chords times its passes), with a connector at each join (withConnectors). */
const songsOf = (count: number): ProbeSong[] =>
  keys(count, 'section-probe').flatMap((key) =>
    [0, 1, 2, 3].map((place) => ({
      key,
      place,
      sections: withConnectors(
        songOf(key, place).sections.map((s) => ({ type: s.type, chords: chordsOf(s.progressionId) * s.passes })),
      ),
    })),
  );

describe('MAP_ROWS (spec §1.4, the lean and the tilt of each section type)', () => {
  it('holds the five rows of the table: intro, verse, chorus, bridge and outro', () => {
    for (const [type, lean, tiltMin, tiltMax] of MAP_TABLE) expect(MAP_ROWS[type], type).toStrictEqual({ lean, tilt: [tiltMin, tiltMax] });
  });

  it('has no row for the four small sections, and a row for nothing else', () => {
    for (const type of SMALL_TYPES) expect(MAP_ROWS[type], type).toBeUndefined();
    expect(Object.keys(MAP_ROWS).sort()).toEqual(MAP_TABLE.map(([type]) => type).sort());
  });
});

describe('sectionDraws (spec §4, a section and its own stream)', () => {
  it('is the nine draws of the stream of the section, in order', () => {
    for (const key of keys(40, 'draws-probe')) {
      for (const place of [0, 1, 3]) {
        for (const index of [0, 3, 7]) expect([...sectionDraws(key, place, index)], `${key} ${place} ${index}`).toEqual(sectionStream(key, place, index));
      }
    }
  });

  it('gives each section, each place and each world its own nine', () => {
    const nine = (key: string, place: number, index: number) => JSON.stringify([...sectionDraws(key, place, index)]);
    for (const key of keys(40, 'draws-probe')) {
      expect(nine(key, 1, 3), key).not.toBe(nine(key, 1, 5));
      expect(nine(key, 1, 3), key).not.toBe(nine(key, 2, 3));
      expect(nine(key, 0, 3), key).not.toBe(nine(key, 1, 3));
    }
    expect(nine('draws-probe:0', 1, 3)).not.toBe(nine('draws-probe:1', 1, 3));
  });

  it('reads one section the same whichever section is asked first (two fresh copies of the module)', async () => {
    vi.resetModules();
    const forward = await import('./songMap');
    vi.resetModules();
    const backward = await import('./songMap');
    for (const key of keys(12, 'draws-order')) {
      const ahead = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => [...forward.sectionDraws(key, 2, index)]);
      const behind = [7, 6, 5, 4, 3, 2, 1, 0].map((index) => [...backward.sectionDraws(key, 2, index)]).reverse();
      expect(behind, key).toEqual(ahead);
    }
  });

  it('hands back a list the caller cannot use to change the next answer', () => {
    const first = sectionDraws('draws-memo', 1, 2);
    const copy = [...first];
    try {
      (first as number[])[0] = -1;
      (first as number[]).push(999);
    } catch {
      // A frozen list is fine too.
    }
    expect([...sectionDraws('draws-memo', 1, 2)]).toEqual(copy);
    expect(copy).toHaveLength(9);
  });
});

describe('sectionMapsOf (spec §1.4, the section maps)', () => {
  const SONGS = songsOf(300);

  /** Keys whose song map at place 0 has two points: one straight line, so an average over a stretch is its middle. */
  const twoPoint = (prefix: string, count = 500): string[] => keys(count, prefix).filter((key) => countOn(drawsOf(key, 0).count) === 2);
  const driftOf = (key: string, index: number): number => (sectionStream(key, 0, index)[0] * 2 - 1) * SECTION_DRIFT;

  it('gives every section of a song a map, in order: two points, or three for a drawn section of 14 chords or more', () => {
    expect(SECTION_LONG_CHORDS).toBe(14);
    let longs = 0;
    let shorts = 0;
    let smalls = 0;
    for (const { key, place, sections } of SONGS) {
      const maps = sectionMapsOf(key, place, sections, CLASSIC_SONG);
      expect(maps.length, `${key} place ${place}`).toBe(sections.length);
      sections.forEach((section, i) => {
        const long = isDrawn(section) && section.chords >= SECTION_LONG_CHORDS;
        expect(maps[i].length, `${key} place ${place} section ${i} (${section.type}, ${section.chords} chords)`).toBe(long ? 3 : 2);
        if (long) longs += 1;
        else if (isDrawn(section)) shorts += 1;
        else smalls += 1;
      });
    }
    expect(longs).toBeGreaterThan(500);
    expect(shorts).toBeGreaterThan(2000);
    expect(smalls).toBeGreaterThan(1000);
  });

  it('takes the third point at 14 chords and never under: a verse of 13 has two points, a verse of 14 three, a small section two whatever its length', () => {
    for (const key of keys(60, 'long-probe')) {
      expect(sectionMapsOf(key, 0, [{ type: 'verse', chords: 13 }], MID_CLIMB)[0], key).toHaveLength(2);
      expect(sectionMapsOf(key, 0, [{ type: 'verse', chords: 14 }], MID_CLIMB)[0], key).toHaveLength(3);
      const withLongSmall: MapSection[] = [
        { type: 'chorus', chords: 8 },
        { type: 'verseOutro', chords: 14 },
        { type: 'chorus', chords: 8 },
      ];
      expect(sectionMapsOf(key, 0, withLongSmall, MID_CLIMB)[1], key).toHaveLength(2);
    }
  });

  it('keeps every point of every map from 0 to 100, under every theme', () => {
    for (const theme of THEME_IDS) {
      const bands = bandsOf(theme);
      for (const { key, place, sections } of SONGS.slice(0, 320)) {
        for (const map of sectionMapsOf(key, place, sections, bands)) {
          for (const point of map) {
            expect(Number.isFinite(point), `${theme} ${key} ${place}`).toBe(true);
            expect(point, `${theme} ${key} ${place}`).toBeGreaterThanOrEqual(0);
            expect(point, `${theme} ${key} ${place}`).toBeLessThanOrEqual(100);
          }
        }
      }
    }
  });

  it('is the maps the song map and each drawn section give from its own stream (drift, tilt, bend), under every theme', () => {
    for (const theme of THEME_IDS) {
      const bands = bandsOf(theme);
      for (const { key, place, sections } of SONGS.slice(0, 160)) {
        expectSectionMaps(sectionMapsOf(key, place, sections, bands), expectedSectionMaps(key, place, sections, bands), `${theme} ${key} place ${place}`);
      }
    }
  });

  it('places a section on the song map by its share of the chords, leans it by its type and drifts it by its first draw, the shift weighted by chords', () => {
    // A verse of 4 chords then a chorus of 12, on a straight song map from L to H. The verse covers the first quarter
    // (its middle an eighth of the way along) and the chorus the rest (its middle five eighths along). The leans are
    // -5 and +10; with the drifts they are shifted by their average, the chorus counting three times the verse.
    const sections: MapSection[] = [
      { type: 'verse', chords: 4 },
      { type: 'chorus', chords: 12 },
    ];
    const probed = twoPoint('share-probe');
    expect(probed.length).toBeGreaterThan(250);
    for (const key of probed) {
      const [low, high] = songMapOf(key, 0, MID_CLIMB);
      const [verse, chorus] = sectionMapsOf(key, 0, sections, MID_CLIMB);
      const apart = 10 + driftOf(key, 1) - (-5 + driftOf(key, 0));
      expect(centreOf(verse), `${key} verse`).toBeCloseTo(low + (high - low) * 0.125 - 0.75 * apart, 9);
      expect(centreOf(chorus), `${key} chorus`).toBeCloseTo(low + (high - low) * 0.625 + 0.25 * apart, 9);
    }
  });

  it.each(MAP_TABLE.map(([type, , tiltMin, tiltMax]) => [type, tiltMin, tiltMax] as const))(
    'a song of one %s sits on the song map, its lean and drift cancelled, and tilts inside its band of %d to %d by its second draw',
    (type, tiltMin, tiltMax) => {
      const tilts: number[] = [];
      for (const key of twoPoint('tilt-probe')) {
        const [map] = sectionMapsOf(key, 0, [{ type, chords: 8 }], MID_CLIMB);
        const [low, high] = songMapOf(key, 0, MID_CLIMB);
        expect(centreOf(map), key).toBeCloseTo((low + high) / 2, 9);
        const tilt = map[1] - map[0];
        expect(tilt, key).toBeGreaterThanOrEqual(tiltMin - 1e-9);
        expect(tilt, key).toBeLessThanOrEqual(tiltMax + 1e-9);
        expect(tilt, key).toBeCloseTo(tiltMin + sectionStream(key, 0, 0)[1] * (tiltMax - tiltMin), 9);
        tilts.push(tilt);
      }
      expect(tilts.length).toBeGreaterThan(250);
      // The whole band is used: some tilt sits in its bottom twentieth and some in its top.
      expect(Math.min(...tilts)).toBeLessThan(tiltMin + (tiltMax - tiltMin) * 0.05);
      expect(Math.max(...tilts)).toBeGreaterThan(tiltMax - (tiltMax - tiltMin) * 0.05);
    },
  );

  /** How a song's drawn sections sit on its song map: the average of their centres less the song map's average over
   *  their own chords, each weighted by chords, and whether any of their points is held at an edge. */
  function centringOf({ key, place, sections }: ProbeSong, bands: SongBands) {
    const maps = sectionMapsOf(key, place, sections, bands);
    const songMap = songMapOf(key, place, bands);
    const spans = stretches(sections);
    const drawn = sections.map((_, i) => i).filter((i) => isDrawn(sections[i]));
    const chords = sum(drawn.map((i) => sections[i].chords));
    const ofSections = sum(drawn.map((i) => centreOf(maps[i]) * sections[i].chords)) / chords;
    const ofSongMap = sum(drawn.map((i) => averageOver(songMap, spans[i][0], spans[i][1]) * sections[i].chords)) / chords;
    return {
      off: ofSections - ofSongMap,
      atTop: drawn.some((i) => maps[i].some((point) => point >= 100)),
      atBottom: drawn.some((i) => maps[i].some((point) => point <= 0)),
    };
  }

  /** The first 400 songs under each of the fourteen themes, read once for the two cases below. */
  let centrings: { theme: ThemeId; label: string; off: number; atTop: boolean; atBottom: boolean }[] | undefined;
  const allCentrings = () =>
    (centrings ??= THEME_IDS.flatMap((theme) =>
      SONGS.slice(0, 400).map((song) => ({ theme, label: `${theme} ${song.key} place ${song.place}`, ...centringOf(song, bandsOf(theme)) })),
    ));

  it('centres a song (A3): its drawn sections, weighted by chords, average to the song map over their own chords, exactly when no point is held at an edge', () => {
    const unheld = allCentrings().filter((song) => !song.atTop && !song.atBottom);
    for (const song of unheld) expect(Math.abs(song.off), song.label).toBeLessThan(1e-3);
    expect(unheld.length).toBeGreaterThan(4000);
  });

  it('is pulled inward, never outward, by a point held at an edge, and stays within 2 of the song map on 99 songs in 100 under every theme', () => {
    const songs = allCentrings();
    // Held at 100 and nowhere at 0, a song sits no higher than its song map; held at 0 alone, no lower.
    const top = songs.filter((song) => song.atTop && !song.atBottom);
    const bottom = songs.filter((song) => song.atBottom && !song.atTop);
    for (const song of top) expect(song.off, song.label).toBeLessThan(1e-3);
    for (const song of bottom) expect(song.off, song.label).toBeGreaterThan(-1e-3);
    expect(top.length).toBeGreaterThan(100);
    expect(bottom.length).toBeGreaterThan(100);

    // Measured 2026-12-04 over 2,000 songs a theme: 22 of 28,000 further than 2 off, the worst 3.45 (Shatter).
    for (const theme of THEME_IDS) {
      const ofTheme = songs.filter((song) => song.theme === theme);
      expect(ofTheme.filter((song) => Math.abs(song.off) > 2).length, theme).toBeLessThanOrEqual(ofTheme.length / 100);
    }
  });

  it('bends the middle of a long section by its third draw, up to SECTION_BEND either way', () => {
    const offs: number[] = [];
    for (const key of twoPoint('bend-probe')) {
      const [map] = sectionMapsOf(key, 0, [{ type: 'verse', chords: 15 }], MID_CLIMB);
      expect(map, key).toHaveLength(3);
      const off = map[1] - (map[0] + map[2]) / 2;
      expect(Math.abs(off), key).toBeLessThanOrEqual(SECTION_BEND + 1e-9);
      expect(off, key).toBeCloseTo((sectionStream(key, 0, 0)[2] * 2 - 1) * SECTION_BEND, 9);
      offs.push(off);
    }
    expect(offs.length).toBeGreaterThan(250);
    expect(Math.max(...offs.map(Math.abs))).toBeGreaterThan(SECTION_BEND - 1);
    expect(Math.abs(shareOf(offs, (off) => off > 0) - 0.5)).toBeLessThan(0.1);
  });

  it('holds a point at 100 or at 0 when its lean, tilt or bend would carry it past: a song near an edge', () => {
    const level = { weights: { climb: 0, level: 1, fall: 0 } };
    const top: SongBands = { direction: level, low: { min: 94, max: 96 }, high: { min: 98, max: 100 } };
    const bottom: SongBands = { direction: level, low: { min: 0, max: 2 }, high: { min: 4, max: 6 } };
    const rising: MapSection[] = [
      { type: 'intro', chords: 6 },
      { type: 'chorus', chords: 16 },
    ];
    const winding: MapSection[] = [
      { type: 'chorus', chords: 16 },
      { type: 'outro', chords: 4 },
    ];
    let atTop = 0;
    let atBottom = 0;
    for (const key of keys(600, 'edge-probe')) {
      const high = sectionMapsOf(key, 0, rising, top);
      const low = sectionMapsOf(key, 0, winding, bottom);
      for (const point of [...high.flat(), ...low.flat()]) {
        expect(point, key).toBeGreaterThanOrEqual(0);
        expect(point, key).toBeLessThanOrEqual(100);
      }
      expectSectionMaps(high, expectedSectionMaps(key, 0, rising, top), `${key} top`);
      expectSectionMaps(low, expectedSectionMaps(key, 0, winding, bottom), `${key} bottom`);
      atTop += high[1].filter((point) => point === 100).length;
      atBottom += low[1].filter((point) => point === 0).length;
    }
    expect(atTop).toBeGreaterThan(300);
    expect(atBottom).toBeGreaterThan(300);
  });

  it('runs a small section from the last point of the section before it to the first point of the section after it', () => {
    let seen = 0;
    for (const { key, place, sections } of SONGS) {
      const maps = sectionMapsOf(key, place, sections, CLASSIC_SONG);
      sections.forEach((section, i) => {
        if (isDrawn(section) || i === 0 || i === sections.length - 1) return;
        if (!isDrawn(sections[i - 1]) || !isDrawn(sections[i + 1])) return;
        seen += 1;
        const before = maps[i - 1];
        expect(maps[i][0], `${key} place ${place} section ${i}`).toBeCloseTo(before[before.length - 1], 9);
        expect(maps[i][1], `${key} place ${place} section ${i}`).toBeCloseTo(maps[i + 1][0], 9);
      });
    }
    expect(seen).toBeGreaterThan(500);
  });

  // No song opens on a small section or has two in a row since the chord grammar (CHORD_GRAMMAR §1.7: a connector
  // sits at a join, one a join), so these two are read on songs written by hand.
  it('starts a small section that opens a song on the first point of the song map', () => {
    const opening: MapSection[] = [
      { type: 'verseIntro', chords: 2 },
      { type: 'verse', chords: 8 },
      { type: 'chorus', chords: 12 },
    ];
    for (const key of keys(120, 'open-probe')) {
      for (const place of [0, 2]) {
        const maps = sectionMapsOf(key, place, opening, CLASSIC_SONG);
        expect(maps[0][0], `${key} place ${place}`).toBeCloseTo(songMapOf(key, place, CLASSIC_SONG)[0], 9);
        expect(maps[0][1], `${key} place ${place}`).toBeCloseTo(maps[1][0], 9);
      }
    }
  });

  it('gives two small sections in a row one line between their neighbours, each its share of it by chords', () => {
    // Two chords each, so they meet halfway.
    const even: MapSection[] = [
      { type: 'chorus', chords: 8 },
      { type: 'chorusOutro', chords: 2 },
      { type: 'verseIntro', chords: 2 },
      { type: 'verse', chords: 8 },
    ];
    for (const key of keys(60, 'meet-probe')) {
      const [chorus, outro, intro, verse] = sectionMapsOf(key, 1, even, CLASSIC_SONG);
      const meet = (chorus[chorus.length - 1] + verse[0]) / 2;
      expect(outro[0], key).toBeCloseTo(chorus[chorus.length - 1], 9);
      expect(outro[1], key).toBeCloseTo(meet, 9);
      expect(intro[0], key).toBeCloseTo(meet, 9);
      expect(intro[1], key).toBeCloseTo(verse[0], 9);
    }

    // And by hand, with unequal chords: 2 then 6, so they meet a quarter of the way along.
    const uneven: MapSection[] = [
      { type: 'chorus', chords: 8 },
      { type: 'chorusOutro', chords: 2 },
      { type: 'verseIntro', chords: 6 },
      { type: 'verse', chords: 8 },
    ];
    for (const key of keys(60, 'run-probe')) {
      const [chorus, outro, intro, verse] = sectionMapsOf(key, 0, uneven, MID_CLIMB);
      const meet = chorus[1] + (verse[0] - chorus[1]) * 0.25;
      expect(outro[0], key).toBeCloseTo(chorus[1], 9);
      expect(outro[1], key).toBeCloseTo(meet, 9);
      expect(intro[0], key).toBeCloseTo(meet, 9);
      expect(intro[1], key).toBeCloseTo(verse[0], 9);
    }
  });

  it('ends a small section that closes a song on the last point of the song map, and runs a song of small sections alone along the song map from end to end', () => {
    for (const key of keys(60, 'close-probe')) {
      const songMap = songMapOf(key, 0, MID_CLIMB);
      const [verse, outro] = sectionMapsOf(key, 0, [{ type: 'verse', chords: 8 }, { type: 'verseOutro', chords: 2 }], MID_CLIMB);
      expect(outro[0], key).toBeCloseTo(verse[verse.length - 1], 9);
      expect(outro[1], key).toBeCloseTo(songMap[songMap.length - 1], 9);

      const [first, second] = sectionMapsOf(key, 0, [{ type: 'verseIntro', chords: 2 }, { type: 'chorusIntro', chords: 2 }], MID_CLIMB);
      const [from, to] = [songMap[0], songMap[songMap.length - 1]];
      expect(first[0], key).toBeCloseTo(from, 9);
      expect(first[1], key).toBeCloseTo((from + to) / 2, 9);
      expect(second[0], key).toBeCloseTo((from + to) / 2, 9);
      expect(second[1], key).toBeCloseTo(to, 9);
    }
  });

  it('reads no draw for a small section: the sections either side of it sit where the song map and their own two streams put them', () => {
    // A verse and a chorus of 8 chords with a verse outro of 2 between, on a straight song map from L to H. The verse
    // is the first 8 of 18 chords (its middle 4/18 along) and the chorus the last 8 (its middle 14/18 along). Only the
    // two drawn sections are in the shift, so each moves by half of how far apart their leans and drifts are.
    const sections: MapSection[] = [
      { type: 'verse', chords: 8 },
      { type: 'verseOutro', chords: 2 },
      { type: 'chorus', chords: 8 },
    ];
    const probed = twoPoint('small-probe');
    expect(probed.length).toBeGreaterThan(250);
    for (const key of probed) {
      const [low, high] = songMapOf(key, 0, MID_CLIMB);
      const [verse, small, chorus] = sectionMapsOf(key, 0, sections, MID_CLIMB);
      const apart = 10 + driftOf(key, 2) - (-5 + driftOf(key, 0));
      expect(centreOf(verse), `${key} verse`).toBeCloseTo(low + ((high - low) * 4) / 18 - apart / 2, 9);
      expect(centreOf(chorus), `${key} chorus`).toBeCloseTo(low + ((high - low) * 14) / 18 + apart / 2, 9);
      expect(small, `${key} small`).toHaveLength(2);
      expect(small[0], `${key} small`).toBeCloseTo(verse[1], 9);
      expect(small[1], `${key} small`).toBeCloseTo(chorus[0], 9);
    }
  });

  it('gives both choruses of a song their own maps: on a level song they differ by their own drifts and tilts', () => {
    const level: SongBands = { ...MID_CLIMB, direction: { weights: { climb: 0, level: 1, fall: 0 } } };
    const sections: MapSection[] = [
      { type: 'chorus', chords: 8 },
      { type: 'chorus', chords: 8 },
    ];
    const probed = twoPoint('chorus-probe');
    let differing = 0;
    for (const key of probed) {
      const [first, second] = sectionMapsOf(key, 0, sections, level);
      // One song map height, one lean: the two centres are apart by their two drifts and nothing else.
      expect(centreOf(first) - centreOf(second), key).toBeCloseTo(driftOf(key, 0) - driftOf(key, 1), 9);
      if (JSON.stringify(first) !== JSON.stringify(second)) differing += 1;
    }
    expect(probed.length).toBeGreaterThan(250);
    expect(differing).toBe(probed.length);
  });

  it('gives a song the same maps whichever song is asked first (two fresh copies of the module)', async () => {
    vi.resetModules();
    const forward = await import('./songMap');
    vi.resetModules();
    const backward = await import('./songMap');
    const songs = SONGS.slice(0, 48);
    const ahead = songs.map(({ key, place, sections }) => forward.sectionMapsOf(key, place, sections, CLASSIC_SONG));
    const behind = [...songs].reverse().map(({ key, place, sections }) => backward.sectionMapsOf(key, place, sections, CLASSIC_SONG)).reverse();
    expect(behind).toEqual(ahead);
  });

  it('gives each place and each world its own section maps, and another theme its own from the same draws', () => {
    const { sections } = SONGS[0];
    const maps = (key: string, place: number, bands: SongBands) => JSON.stringify(sectionMapsOf(key, place, sections, bands));
    for (const key of keys(40, 'own-probe')) {
      expect(maps(key, 1, CLASSIC_SONG), key).not.toBe(maps(key, 2, CLASSIC_SONG));
      expect(maps(key, 1, CLASSIC_SONG), key).not.toBe(maps(key, 1, bandsOf('trench')));
    }
    expect(maps('own-probe:0', 1, CLASSIC_SONG)).not.toBe(maps('own-probe:1', 1, CLASSIC_SONG));
  });

  it('hands back lists of its own: writing to one changes no later answer, and a song of no sections has no maps', () => {
    const { key, place, sections } = SONGS[1];
    const first = sectionMapsOf(key, place, sections, CLASSIC_SONG);
    const copy = first.map((map) => [...map]);
    try {
      first[0][0] = -1;
      first[0].push(999);
      first.push([1, 2]);
    } catch {
      // Frozen lists are fine too.
    }
    expect(sectionMapsOf(key, place, sections, CLASSIC_SONG).map((map) => [...map])).toEqual(copy);
    expect(sectionMapsOf(key, place, [], CLASSIC_SONG)).toEqual([]);
  });
});

// ========================================
// THE RATING ON A BAR (§1.4)
// ========================================

describe('ratingAt (spec §1.4, the rating on a bar)', () => {
  /** The chorus of spec §1.5: 32 bars, its map 44 · 60 · 70. It starts on measure 200 here. */
  const CHORUS = { start: 200, bars: 32, map: [44, 60, 70] };
  const barsOf = (section: { start: number; bars: number; map: readonly number[] }) =>
    Array.from({ length: section.bars }, (_, bar) => ratingAt(section, section.start + bar));

  it('reads the chorus of the spec: 44 on bar 1, 57 on bar 14, 58 on bar 15 and 70 on bar 32', () => {
    expect(ratingAt(CHORUS, 200)).toBe(44);
    expect(ratingAt(CHORUS, 213)).toBe(57);
    expect(ratingAt(CHORUS, 214)).toBe(58);
    expect(ratingAt(CHORUS, 231)).toBe(70);
  });

  it('reads that chorus bar by bar along its two straight lines, each rating rounded to the nearest whole number', () => {
    // Worked by hand: bar k (from 0) is 2k/31 of the way through the two spans; 16 a span up to 60, then 10.
    expect(barsOf(CHORUS)).toEqual([
      44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 62, 63, 64, 64, 65, 65, 66, 67, 67, 68, 69, 69, 70,
    ]);
  });

  it('plays the first point on the first bar and the last point on the last, wherever the section starts', () => {
    for (const start of [0, 1, 17, 200, 4096]) {
      for (const map of [[31.4, 68.6], [68.6, 31.4], [12.2, 90.9, 40.3]]) {
        for (const bars of [2, 3, 8, 32, 33, 64]) {
          const section = { start, bars, map };
          expect(ratingAt(section, start), `${start} ${bars} ${map}`).toBe(Math.round(map[0]));
          expect(ratingAt(section, start + bars - 1), `${start} ${bars} ${map}`).toBe(Math.round(map[map.length - 1]));
        }
      }
    }
  });

  it('is one straight line on a two-point map: the same step from each bar to the next, up or down', () => {
    // 62 over 31 steps is 2 a bar.
    expect(barsOf({ start: 9, bars: 32, map: [20, 82] })).toEqual(Array.from({ length: 32 }, (_, bar) => 20 + 2 * bar));
    expect(barsOf({ start: 9, bars: 32, map: [82, 20] })).toEqual(Array.from({ length: 32 }, (_, bar) => 82 - 2 * bar));
    // A level section plays one rating on every bar.
    expect(new Set(barsOf({ start: 0, bars: 24, map: [57.3, 57.3] }))).toEqual(new Set([57]));
  });

  it('turns on the middle bar of a three-point map: the third point plays halfway, with a straight line either side', () => {
    // 33 bars: bar 17 is the middle one. 80 over 16 steps is 5 a bar up; 32 over 16 steps is 2 a bar down.
    const turning = barsOf({ start: 40, bars: 33, map: [10, 90, 58] });
    expect(turning[16]).toBe(90);
    expect(turning.slice(0, 17)).toEqual(Array.from({ length: 17 }, (_, bar) => 10 + 5 * bar));
    expect(turning.slice(16)).toEqual(Array.from({ length: 17 }, (_, bar) => 90 - 2 * bar));
  });

  it('with an even number of bars the third point falls between the two middle bars: they play alike and neither plays the point', () => {
    const peaked = barsOf({ start: 0, bars: 32, map: [10, 90, 10] });
    expect(peaked[15]).toBe(peaked[16]);
    expect(peaked[15]).toBe(87);
    expect(Math.max(...(peaked as number[]))).toBe(87);
    // And the line is the same read from either end.
    expect([...peaked].reverse()).toEqual(peaked);
  });

  it('plays its first point on every measure of a one-bar section, and a one-point map plays that point', () => {
    const oneBar = { start: 5, bars: 1, map: [30.2, 99, 80] };
    for (const measure of [4, 5, 6, 50]) expect(ratingAt(oneBar, measure), `measure ${measure}`).toBe(30);
    for (const measure of [7, 8, 12, 99]) expect(ratingAt({ start: 8, bars: 4, map: [61.7] }, measure), `measure ${measure}`).toBe(62);
  });

  it('reads the nearer end on a measure outside the section', () => {
    for (const measure of [199, 100, 0, -5]) expect(ratingAt(CHORUS, measure), `measure ${measure}`).toBe(44);
    for (const measure of [232, 233, 500]) expect(ratingAt(CHORUS, measure), `measure ${measure}`).toBe(70);
  });

  it('has no rating in a gap: an empty map gives undefined on every measure', () => {
    const gap = { start: 300, bars: 6, map: [] };
    for (const measure of [299, 300, 303, 305, 306]) expect(ratingAt(gap, measure), `measure ${measure}`).toBeUndefined();
  });

  it('reads a laid section by its start, bars and map alone, and does not write to it', () => {
    const laid = { index: 3, start: 200, bars: 32, hold: 2 as const, map: [44, 60, 70], take: 1, groups: [{ ids: ['a', 'b'], from: 200, to: 231, weight: 1 }] };
    const before = JSON.stringify(laid);
    expect(ratingAt(laid, 214)).toBe(58);
    expect(JSON.stringify(laid)).toBe(before);
  });

  it('is a whole number from 0 to 100 on every bar of every section of real songs, on its lines to within the rounding', () => {
    /** The line of a two- or three-point map at bar `bar` (from 0) of `bars`, written out for each. */
    const lineAt = (map: readonly number[], bar: number, bars: number): number => {
      if (bars === 1) return map[0];
      if (map.length === 2) return map[0] + ((map[1] - map[0]) * bar) / (bars - 1);
      const half = (bars - 1) / 2;
      return bar <= half ? map[0] + ((map[1] - map[0]) * bar) / half : map[1] + ((map[2] - map[1]) * (bar - half)) / half;
    };
    // Every bar is checked and the ones that fail are listed: one expect, not one a bar, so the sweep stays quick.
    let read = 0;
    const wrong: string[] = [];
    for (const theme of ['classic', 'polarLow', 'trench'] as const) {
      const bands = bandsOf(theme);
      for (const { key, place, sections } of songsOf(40)) {
        const maps = sectionMapsOf(key, place, sections, bands);
        sections.forEach((section, i) => {
          for (const hold of [1, 2, 4]) {
            const laid = { start: 1000 + i, bars: section.chords * hold, map: maps[i] };
            for (let bar = 0; bar < laid.bars; bar += 1) {
              const rating = ratingAt(laid, laid.start + bar);
              read += 1;
              const whole = rating !== undefined && Number.isInteger(rating) && rating >= 0 && rating <= 100;
              const onLine = rating !== undefined && Math.abs(rating - lineAt(maps[i], bar, laid.bars)) <= 0.5 + 1e-9;
              if (!whole || !onLine) wrong.push(`${theme} ${key} place ${place} section ${i} hold ${hold} bar ${bar}: ${rating}`);
            }
          }
        });
      }
    }
    expect(wrong).toEqual([]);
    expect(read).toBeGreaterThan(50000);
  });
});
