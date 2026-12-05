// ========================================
// THE SONG MAP AND THE SECTION MAPS (docs/specs/HOW_BUSY.md §1.3, §1.4)
// ========================================
// How busy a song is along its length, and each of its sections along its own. Pure: a map is worked out from the
// world's key, the song's place in the setlist, its sections' types and chords and the theme's three bands, all handed
// in. No store, no clock, no Tone, no GSAP, and no songForm.ts (which reads this module); the memos only save
// redrawing.
import alea from 'alea';
import { SECTION_BEND, SECTION_DRIFT, SECTION_LONG_CHORDS, SONG_MAP_BEND, SONG_MAP_POINT_ODDS } from '../constants';
import { MAP_ROWS } from '../data/songTables';
import type { SongBands } from '../data/bands/bandKeys';
import type { SectionType, SongDirection } from '../types/song';

/** The directions in the pick's own order (bandKeys.ts's PickBand): the first whose running weight the draw is under. */
const DIRECTIONS: readonly SongDirection[] = ['climb', 'level', 'fall'];

/** A rating kept inside 0 to 100. */
const inRange = (rating: number): number => Math.min(100, Math.max(0, rating));

/**
 * A song's place in the names of its streams (§1.3, A2): the opener for place 0, its setlist slot for places 1 and on.
 * A song keeps its place when it comes round again, so it keeps its map.
 */
export function placeName(place: number): string {
  return place < 1 ? 'opener' : `slot:${place - 1}`;
}

/** The direction a draw from 0 to 1 picks from the band's weights. A weight of 0 is never drawn. */
function directionOn(draw: number, weights: Readonly<Record<SongDirection, number>>): SongDirection {
  const at = draw * DIRECTIONS.reduce((total, direction) => total + weights[direction], 0);
  let edge = 0;
  let picked = DIRECTIONS[0];
  for (const direction of DIRECTIONS) {
    if (weights[direction] <= 0) continue;
    edge += weights[direction];
    picked = direction;
    if (at < edge) break;
  }
  return picked;
}

/** How many points a draw from 0 to 1 gives a song map: two, three or four, on SONG_MAP_POINT_ODDS laid end to end. */
function pointCountOn(draw: number): number {
  const [two, three] = SONG_MAP_POINT_ODDS;
  if (draw < two) return 2;
  return draw < two + three ? 3 : 4;
}

const songMaps = new Map<string, readonly number[]>();

/**
 * The song map of the song at `place` in the world `worldKey` (§1.3): two to four ratings, 0 to 100, evenly spaced
 * along the song's length in chords. Six draws from the song's own stream, taken whatever is used: its direction (a
 * weighted pick from the theme's band), its point count, its low end and its high end (each an even draw in its band),
 * and two bends. A climb runs from the low end to the high, a fall the other way, and a level song holds the midpoint
 * of the two at both ends. A middle point sits on the straight line between the ends, moved either way by its bend, up
 * to SONG_MAP_BEND, and kept inside 0 to 100. Unrounded: a rating is made whole where it is read on a bar (ratingAt).
 * Memoised on the key, the place and the bands' values; the list is frozen.
 */
export function songMapOf(worldKey: string, place: number, bands: SongBands): readonly number[] {
  const { low, high } = bands;
  const weights = bands.direction.weights;
  const stream = `${worldKey}:busy:${placeName(place)}:map`;
  const memoKey = JSON.stringify([stream, weights.climb, weights.level, weights.fall, low.min, low.max, high.min, high.max]);
  const memo = songMaps.get(memoKey);
  if (memo) return memo;

  const rand = alea(stream);
  const directionDraw = rand();
  const countDraw = rand();
  const lowDraw = rand();
  const highDraw = rand();
  const bendDraws = [rand(), rand()];

  const lowEnd = low.min + lowDraw * (low.max - low.min);
  const highEnd = high.min + highDraw * (high.max - high.min);
  const direction = directionOn(directionDraw, weights);
  const held = (lowEnd + highEnd) / 2;
  const first = direction === 'climb' ? lowEnd : direction === 'fall' ? highEnd : held;
  const last = direction === 'climb' ? highEnd : direction === 'fall' ? lowEnd : held;

  const count = pointCountOn(countDraw);
  const points = Array.from({ length: count }, (_, i) => {
    if (i === 0) return first;
    if (i === count - 1) return last;
    const onLine = first + ((last - first) * i) / (count - 1);
    return inRange(onLine + (bendDraws[i - 1] * 2 - 1) * SONG_MAP_BEND);
  });
  const map = Object.freeze(points);
  songMaps.set(memoKey, map);
  return map;
}

// ========================================
// THE SECTION MAPS (§1.4)
// ========================================

/** A section as the maps read it: its type and its chords (its progression's chords times its passes, 1 or more). */
export interface MapSection {
  type: SectionType;
  chords: number;
}

const sectionDrawsByStream = new Map<string, readonly number[]>();

/**
 * The nine draws of section `index` of the song at `place`, in order, from the section's own stream (§4's table): its
 * drift (0), its tilt (1) and its bend (2), which its map reads, then six for its groups behind, a fade roll and an
 * own roll each (sectionGroups.ts). All nine are taken whatever is used. Memoised; the list is frozen.
 */
export function sectionDraws(worldKey: string, place: number, index: number): readonly number[] {
  const stream = `${worldKey}:busy:${placeName(place)}:section:${index}`;
  const memo = sectionDrawsByStream.get(stream);
  if (memo) return memo;
  const rand = alea(stream);
  const draws = Object.freeze(Array.from({ length: 9 }, () => rand()));
  sectionDrawsByStream.set(stream, draws);
  return draws;
}

/** The area under a song map from the song's start to `share` of its length, the whole length being 1: the map is
 *  straight lines between its evenly spaced points. */
function areaTo(map: readonly number[], share: number): number {
  const spans = map.length - 1;
  const at = Math.min(1, Math.max(0, share)) * spans;
  const whole = Math.min(spans - 1, Math.floor(at));
  const part = at - whole;
  const here = map[whole] + (map[whole + 1] - map[whole]) * part;
  let area = ((map[whole] + here) / 2) * part;
  for (let i = 0; i < whole; i += 1) area += (map[i] + map[i + 1]) / 2;
  return area / spans;
}

/** A song map's average rating over a stretch of the song, `from` and `to` each a share of its length (§1.4). */
const averageOver = (map: readonly number[], from: number, to: number): number => (areaTo(map, to) - areaTo(map, from)) / (to - from);

/** The maps of a run of small sections (§1.4, A4): one line from `from` to `to`, each section its share of it by
 *  chords. */
function lineOver(run: readonly MapSection[], from: number, to: number): number[][] {
  const chords = run.reduce((total, section) => total + section.chords, 0);
  let before = 0;
  return run.map((section) => {
    const start = before / chords;
    before += section.chords;
    const stop = before / chords;
    return [from * (1 - start) + to * start, from * (1 - stop) + to * stop];
  });
}

/**
 * The map of every section of the song at `place`, in order (§1.4); `sections` is each section's type and chords. All
 * of a song's at once, since the centring is over the whole song.
 *
 * A section with a row in MAP_ROWS is drawn. Its centre is the song map's average over its share of the song's chords
 * (A1), plus its type's lean, plus its drift (up to SECTION_DRIFT either way); the leans and drifts of the drawn
 * sections are shifted by their average, weighted by chords, so over the song they cancel (A3). Its tilt, drawn in its
 * type's band, is how far its last point sits above its first: the two are half the tilt either side of the centre,
 * each kept inside 0 to 100. A section of SECTION_LONG_CHORDS or more takes a third point: the middle of its line,
 * moved by its bend (up to SECTION_BEND either way) and kept inside 0 to 100.
 *
 * A small section draws nothing (A4): a run of them is one line from the last point of the drawn section before it to
 * the first point of the drawn section after it, each its share by chords. With no drawn section before it the line
 * starts on the song map's first point, and with none after it ends on its last.
 *
 * Unrounded, as the song map is. New lists each call.
 */
export function sectionMapsOf(worldKey: string, place: number, sections: readonly MapSection[], bands: SongBands): number[][] {
  const songMap = songMapOf(worldKey, place, bands);
  const songChords = sections.reduce((total, section) => total + section.chords, 0);

  let chordsBefore = 0;
  const drawn = sections.map((section, index) => {
    const from = chordsBefore / songChords;
    chordsBefore += section.chords;
    const row = MAP_ROWS[section.type];
    if (!row) return undefined;
    const [drift, tilt, bend] = sectionDraws(worldKey, place, index);
    return {
      chords: section.chords,
      onSongMap: averageOver(songMap, from, chordsBefore / songChords),
      offset: row.lean + (drift * 2 - 1) * SECTION_DRIFT,
      tilt: row.tilt[0] + tilt * (row.tilt[1] - row.tilt[0]),
      bend: (bend * 2 - 1) * SECTION_BEND,
    };
  });

  let offsets = 0;
  let drawnChords = 0;
  for (const section of drawn) {
    if (!section) continue;
    offsets += section.offset * section.chords;
    drawnChords += section.chords;
  }
  const shift = drawnChords > 0 ? offsets / drawnChords : 0;

  const drawnMaps = drawn.map((section) => {
    if (!section) return undefined;
    const centre = section.onSongMap + section.offset - shift;
    const first = inRange(centre - section.tilt / 2);
    const last = inRange(centre + section.tilt / 2);
    return section.chords < SECTION_LONG_CHORDS ? [first, last] : [first, inRange((first + last) / 2 + section.bend), last];
  });

  // The small sections, a run at a time, between the drawn maps either side.
  const maps: number[][] = [];
  while (maps.length < sections.length) {
    const start = maps.length;
    const own = drawnMaps[start];
    if (own) {
      maps.push(own);
      continue;
    }
    let end = start + 1;
    while (end < sections.length && !drawnMaps[end]) end += 1;
    const before = start > 0 ? maps[start - 1] : undefined;
    const after = drawnMaps[end];
    const from = before ? before[before.length - 1] : songMap[0];
    const to = after ? after[0] : songMap[songMap.length - 1];
    maps.push(...lineOver(sections.slice(start, end), from, to));
  }
  return maps;
}

// ========================================
// THE RATING ON A BAR (§1.4)
// ========================================

/**
 * The rating on `measure` of a laid section (§1.4): its map read bar by bar, a whole number. The first bar plays the
 * first point and the last bar the last; a third point falls halfway; the bars between are on the straight lines,
 * rounded. A one-bar section plays its first point. A measure outside the section reads the nearer end. An empty map
 * is a gap, which has no rating: `undefined`. Reads the section's `start`, `bars` and `map` and nothing else.
 */
export function ratingAt(section: { start: number; bars: number; map: readonly number[] }, measure: number): number | undefined {
  const { start, bars, map } = section;
  if (map.length === 0) return undefined;
  if (map.length === 1 || bars <= 1) return Math.round(map[0]);
  const spans = map.length - 1;
  const bar = Math.min(bars - 1, Math.max(0, measure - start));
  const at = (bar / (bars - 1)) * spans;
  const from = Math.min(spans - 1, Math.floor(at));
  const along = at - from;
  // Weighted both ways, so a bar that sits on a point plays that point to the last digit.
  return Math.round(map[from] * (1 - along) + map[from + 1] * along);
}
