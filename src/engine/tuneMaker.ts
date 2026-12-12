// ========================================
// THE TUNE MAKER (docs/specs/THE_SINGER.md §1.3 to §1.7, §4)
// ========================================
// Pure: a tune written from a written progression (a key and roles) and its own stream, and read into bars. It knows
// no song, no robot, no store and no clock, and never reads a section's built chords to write: every section of a type
// gets the same tune. A note on paper is a place in its chord's four core tones and an octave, never a pitch string
// (CLAUDE.md, Melody Logic). A height is semitones over C of the tune's octave 0: the octave is the note name's own
// (C to B), so a place and an octave are a pitch.
import alea from 'alea';

import { concrete, pick } from './chordWalk';
import { chordTones } from './harmonySystem';
import { roleOf } from '../data/chordRoles';
import type { KeyName } from '../data/chordRoles';
import { TUNE_CELLS, TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';

// ========================================
// THE CORE TONES AND THE RUNGS
// ========================================

/**
 * The four pitch classes every voicing of a chord holds (spec §1.4), in the recipe's order: its root, its fifth, its
 * third (or fourth), its first colour. The first four of `chordTones`. A role the table lacks is a caller's error.
 */
export function coreTones(role: string, key: KeyName): number[] {
  const quality = roleOf(role)?.quality;
  if (!quality) throw new Error(`coreTones: no role ${role}`);
  return chordTones(quality, concrete(role, key).root)
    .slice(0, 4)
    .map((tone) => tone.pc);
}

/** The ladder notes of `core` in the octave of `height` and the one either side, low to high. */
function ladderAround(core: readonly number[], height: number): number[] {
  const base = 12 * Math.floor(height / 12);
  return [-12, 0, 12].flatMap((o) => core.map((pc) => base + o + pc)).sort((a, b) => a - b);
}

/**
 * The note `n` rungs up (or, negative, down) from `height` on `core`'s ladder: its four core tones laid octave on
 * octave by pitch (spec §1.4). Each rung is the next ladder note that way, so from a note off the ladder one rung up
 * is the first ladder note over it. At 0, `height` itself.
 */
export function stepRungs(core: readonly number[], height: number, n: number): number {
  let at = height;
  for (let k = 0; k < Math.abs(n); k++) {
    const ladder = ladderAround(core, at);
    const from = at;
    at = n > 0 ? ladder.find((h) => h > from)! : ladder.filter((h) => h < from).at(-1)!;
  }
  return at;
}

/** The core tone of `core` nearest `height`, a tie to the lower (spec §1.4, rule 3). */
export function nearestCore(core: readonly number[], height: number): number {
  let best = Number.NaN;
  for (const h of ladderAround(core, height)) {
    if (Number.isNaN(best) || Math.abs(h - height) < Math.abs(best - height)) best = h;
  }
  return best;
}

/** A ladder note's place on the ladder, counted in rungs from the lowest tone of octave 0. */
function rungIndex(core: readonly number[], height: number): number {
  const sorted = [...core].sort((a, b) => a - b);
  const octave = Math.floor(height / 12);
  return 4 * octave + sorted.indexOf(height - 12 * octave);
}

/** The rungs from `from` to `to` on `core`'s ladder, signed: up is positive. A note the chord does not hold counts
 *  from its nearest core tone (spec §1.4's moves; the sweep's `step` check counts the same way). */
export function rungsBetween(core: readonly number[], from: number, to: number): number {
  return rungIndex(core, nearestCore(core, to)) - rungIndex(core, nearestCore(core, from));
}

// ========================================
// THE TUNE'S THREE DRAWS
// ========================================

const FAMILIES = Object.keys(TUNE_FORMS) as TuneFamily[];
const CELLS = Object.keys(TUNE_CELLS) as TuneCellName[];

/**
 * A tune's three draws on its stream (spec §4): its family, even over the four; A's cell, even over the cells not in
 * `taken` (so a song's verse, chorus and bridge sing three cells); B's cell, even over the cells other than A's. Three
 * draws whatever is used.
 */
export function tuneCells(
  stream: string,
  taken: readonly TuneCellName[] = []
): { family: TuneFamily; A: TuneCellName; B: TuneCellName } {
  const rand = alea(stream);
  const family = pick(FAMILIES, rand());
  const free = CELLS.filter((cell) => !taken.includes(cell));
  const A = pick(free.length > 0 ? free : CELLS, rand());
  const B = pick(
    CELLS.filter((cell) => cell !== A),
    rand()
  );
  return { family, A, B };
}
