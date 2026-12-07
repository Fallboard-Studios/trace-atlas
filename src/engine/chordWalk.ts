// ========================================
// THE CHORD GRAMMAR'S WALK (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7)
// ========================================
// Pure: the keys' arithmetic, a section's walk, the written form and the joins, read off chordRoles.ts's table. No
// store, no clock, no Tone. Every draw comes from a `rand` the caller hands in, so a song's stream owns its order.
import { pitchClass } from './harmonySystem';
import { KEY_KEPT_ODDS, KEY_STEPS_BY_BAND } from '../constants';
import { KEYS, ROLES } from '../data/chordRoles';
import type { DialBand, KeyName, Quality, Role } from '../data/chordRoles';

/** Semitones from a chord's root to its third (spec §1.7: a sus chord's "third" is its fourth). */
const THIRD_OF: Record<Quality, number> = { major: 4, major7: 4, dominant7: 4, minor7: 3, sus: 5 };

/** An even pick of `count` on one draw: 0 to count − 1. */
const pickOf = (count: number, draw: number): number => Math.min(count - 1, Math.floor(draw * count));

/** The chords of `key` by the table's roles, as root and third pitch classes (spec §1.7). */
export function chordsOf(key: KeyName, table: readonly Role[] = ROLES): { root: number; third: number }[] {
  const tonic = pitchClass(key);
  return table.map((role) => {
    const root = (tonic + role.degree) % 12;
    return { root, third: (root + THIRD_OF[role.quality]) % 12 };
  });
}

/** Whether some chord of `a` has the root and third of some chord of `b`, by the table's roles (spec §1.7, A9). */
export function sharesChord(a: KeyName, b: KeyName, table: readonly Role[] = ROLES): boolean {
  const ofB = new Set(chordsOf(b, table).map((c) => c.root * 12 + c.third));
  return chordsOf(a, table).some((c) => ofB.has(c.root * 12 + c.third));
}

/** The shortest way round the circle of fifths from `a` to `b`, 0 to 6 steps. */
export function fifthsBetween(a: KeyName, b: KeyName): number {
  // A fifth is 7 semitones and 7 × 7 = 49 ≡ 1 (mod 12), so k semitones up is 7k fifths up.
  const up = (((pitchClass(b) - pitchClass(a)) * 7) % 12 + 12) % 12;
  return Math.min(up, 12 - up);
}

/**
 * The key a section takes from `before` (spec §1.6's table, §1.7): the low band keeps it; mid and high keep it on a
 * draw under KEY_KEPT_ODDS, else pick evenly among the keys within KEY_STEPS_BY_BAND[band] steps round the circle of
 * fifths that share a chord with `before`, `before` itself left out. With none in reach, kept. One draw always, and a
 * second when a move is possible, so the stream's later draws stay in step.
 */
export function keyMove(
  before: KeyName,
  band: DialBand,
  rand: () => number,
  table: readonly Role[] = ROLES
): KeyName {
  const keep = rand();
  const steps = KEY_STEPS_BY_BAND[band];
  const reach = KEYS.filter(
    (key) => key !== before && fifthsBetween(before, key) <= steps && sharesChord(before, key, table)
  );
  if (reach.length === 0) return before;
  const pick = rand();
  return keep < KEY_KEPT_ODDS ? before : reach[pickOf(reach.length, pick)];
}
