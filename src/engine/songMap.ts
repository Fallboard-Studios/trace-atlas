// ========================================
// THE SONG MAP (docs/specs/HOW_BUSY.md §1.3, §1.4)
// ========================================
// How busy a song is along its length. Pure: a map is worked out from the world's key, the song's place in the setlist
// and the theme's three bands, all handed in. No store, no clock, no Tone, no GSAP, and no songForm.ts (which reads
// this module); the memos only save redrawing.
import alea from 'alea';
import { SONG_MAP_BEND, SONG_MAP_POINT_ODDS } from '../constants';
import type { SongBands } from '../data/bands/bandKeys';
import type { SongDirection } from '../types/song';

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
