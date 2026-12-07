// ========================================
// THE CHORD GRAMMAR'S WALK (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7)
// ========================================
// Pure: the keys' arithmetic, a section's walk, the written form and the joins, read off chordRoles.ts's table. No
// store, no clock, no Tone. Every draw comes from a `rand` the caller hands in, so a song's stream owns its order.
import { pitchClass } from './harmonySystem';
import { DISTANCE_BY_BAND, KEY_KEPT_ODDS, KEY_STEPS_BY_BAND, WALK_REDRAWS_MAX } from '../constants';
import { KEYS, ROLES, roleOf } from '../data/chordRoles';
import type { DialBand, DrawnType, KeyName, Quality, Role } from '../data/chordRoles';
import type { SectionType, Written } from '../types/song';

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

/** The section types a walk is drawn for; any other type is a connector's, which may use any role (spec §1.4). */
const DRAWN_TYPES: readonly string[] = ['intro', 'verse', 'chorus', 'bridge', 'outro'];

/** The fallback when no walk cycles (spec §1.5, step 4). */
const FALLBACK_ROLES: readonly string[] = ['I', 'IV', 'V', 'I'];

/** One try at a walk: its roles, or undefined where a chord has nowhere to go (the caller draws again). */
function tryWalk(
  pool: readonly Role[],
  count: number,
  cycle: boolean,
  rand: () => number
): string[] | undefined {
  const inPool = new Map(pool.map((r) => [r.name, r]));
  const first = pool[pickOf(pool.length, rand())];
  const roles = [first];
  for (let k = 1; k < count; k++) {
    const before = roles[k - 1];
    let options = before.next
      .filter((name) => name !== before.name)
      .map((name) => inPool.get(name))
      .filter((r): r is Role => r !== undefined);
    if (cycle && k === count - 1) options = options.filter((r) => r.next.includes(first.name));
    if (options.length === 0) return undefined;
    roles.push(options[pickOf(options.length, rand())]);
  }
  return roles.map((r) => r.name);
}

/**
 * A section's walk (spec §1.5): `count` roles in `key`, the first an even pick among the roles tagged for `type` (a
 * connector's type: any role) within DISTANCE_BY_BAND[band], each next an even pick among the previous role's `next`
 * that are tagged and within the band, never the previous role itself. With `cycle` (a section of more than one
 * pass) the last chord also lists the first, so a pass can restart. A try that finds no chord is drawn again from the
 * same `rand`, up to WALK_REDRAWS_MAX times, then `I IV V I` is returned with `fallback`. The table is a parameter so
 * a fixture can stand in for ROLES.
 */
export function walkOf(
  type: SectionType,
  key: KeyName,
  band: DialBand,
  count: number,
  cycle: boolean,
  rand: () => number,
  table: readonly Role[] = ROLES
): Written & { fallback?: true } {
  const drawn = DRAWN_TYPES.includes(type);
  const pool = table.filter(
    (r) => r.distance <= DISTANCE_BY_BAND[band] && (!drawn || r.sections.includes(type as DrawnType))
  );
  for (let tries = 0; tries <= WALK_REDRAWS_MAX && pool.length > 0; tries++) {
    const roles = tryWalk(pool, count, cycle, rand);
    if (roles) return { key, roles };
  }
  return { key, roles: [...FALLBACK_ROLES], fallback: true };
}

/**
 * A written progression from its pin form's tail (spec §1.13): `A:I-ii7-V-I` is A and four roles. Undefined when
 * there is no colon, the key is not one of KEYS as written (`a`, `C#`), or the roles are empty or name one the table
 * lacks.
 */
export function parseWritten(text: string): Written | undefined {
  const colon = text.indexOf(':');
  if (colon < 0) return undefined;
  const key = KEYS.find((k) => k === text.slice(0, colon));
  const roles = text.slice(colon + 1).split('-');
  if (!key || roles.some((name) => !roleOf(name))) return undefined;
  return { key, roles };
}

/** A section's label (spec §1.3): `verse in A · I ii7 V I`. What the alike rules compare and the sweep prints. */
export function labelOf(type: SectionType, written: Written): string {
  return `${type} in ${written.key} · ${written.roles.join(' ')}`;
}

/** A section's pin form (spec §1.13): `verse:A:I-ii7-V-I`, so a label on the overlay can be typed back as a pin. */
export function pinFormOf(type: SectionType, written: Written): string {
  return `${type}:${written.key}:${written.roles.join('-')}`;
}
