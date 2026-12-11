// ========================================
// THE DIAL (docs/specs/CHORD_GRAMMAR.md §1.6)
// ========================================
// Where a section stands between plain and rich: the song map read at its place plus its type's lean, and the band
// that reading falls in. Pure: songForm.ts reads it for every section it lays.
import { DIAL_BANDS } from '../constants';
import { MAP_ROWS } from '../data/songTables';
import type { DialBand } from '../data/chordRoles';
import type { SongBands } from '../data/bands/bandKeys';
import { songMapOf } from './songMap';
import type { SongShape } from '../types/song';

/**
 * The dial of section `index` of `shape`, the song at `place` in the world `worldKey` (CHORD_GRAMMAR §1.6): the song
 * map in `bands` (songMapOf) read at the section's centre, the sections spaced evenly along the song by count (section
 * i of n at (i + 0.5) ÷ n of its length; the walk has not happened, so not by chords), its points read on the straight
 * lines between them as ratingAt reads a section's; plus the type's lean (MAP_ROWS), kept inside 0 to 100 and rounded.
 * The ending chorus stands in the shape's outro and reads the outro's place and lean: it winds the song down.
 */
export function dialOf(worldKey: string, place: number, shape: SongShape, index: number, bands: SongBands): number {
  const map = songMapOf(worldKey, place, bands);
  const at = ((index + 0.5) / shape.sections.length) * (map.length - 1);
  const from = Math.min(map.length - 2, Math.floor(at));
  const onMap = map[from] + (map[from + 1] - map[from]) * (at - from);
  const lean = MAP_ROWS[shape.sections[index]]?.lean ?? 0;
  return Math.round(Math.min(100, Math.max(0, onMap + lean)));
}

/** The band a dial falls in (CHORD_GRAMMAR §1.6): low to DIAL_BANDS.low's top, mid to mid's, high above. */
export function bandOf(dial: number): DialBand {
  if (dial <= DIAL_BANDS.low[1]) return 'low';
  return dial <= DIAL_BANDS.mid[1] ? 'mid' : 'high';
}
