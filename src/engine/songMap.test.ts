import alea from 'alea';
import { describe, expect, it, vi } from 'vitest';

import { placeName, songMapOf } from './songMap';
import { SONG_MAP_BEND, SONG_MAP_POINT_ODDS } from '../constants';
import { CLASSIC } from '../data/bands/classic';
import { overlayBands, songBandsOf } from '../data/bands/resolveBands';
import { THEME_IDS, THEMES, type ThemeId } from '../data/bands/themes';
import type { SongBands } from '../data/bands/bandKeys';
import type { SongDirection } from '../types/song';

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
