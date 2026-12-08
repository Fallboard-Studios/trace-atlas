// ========================================
// THE CHORD GRAMMAR'S WALK (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7)
// ========================================
// Pure: the keys' arithmetic, a section's walk, the written form and the joins, read off chordRoles.ts's table. No
// store, no clock, no Tone. Every draw comes from a `rand` the caller hands in, so a song's stream owns its order.
import { chordRow, pitchClass } from './harmonySystem';
import type { EighthNotes } from './harmonySystem';
import {
  BREATH_ODDS_BY_BAND,
  DISTANCE_BY_BAND,
  KEY_KEPT_ODDS,
  KEY_STEPS_BY_BAND,
  WALK_REDRAWS_MAX,
} from '../constants';
import { KEYS, ROLES, roleOf } from '../data/chordRoles';
import type { DialBand, DrawnType, KeyName, Quality, Role } from '../data/chordRoles';
import type { BuiltChord, SectionType, SongSection, Written } from '../types/song';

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
 * A section's walk (spec §1.5): `count` roles in `key`, the first an even pick among the roles tagged for `type`
 * within DISTANCE_BY_BAND[band], each next an even pick among the previous role's `next` that are tagged and within
 * the band, never the previous role itself. Only the drawn types walk: a connector is searched (connectorOf, breathOf). With `cycle` (a section of more than one
 * pass) the last chord also lists the first, so a pass can restart. A try that finds no chord is drawn again from the
 * same `rand`, up to WALK_REDRAWS_MAX times, then `I IV V I` is returned with `fallback`. The table is a parameter so
 * a fixture can stand in for ROLES.
 */
export function walkOf(
  type: DrawnType,
  key: KeyName,
  band: DialBand,
  count: number,
  cycle: boolean,
  rand: () => number,
  table: readonly Role[] = ROLES
): Written & { fallback?: true } {
  const pool = table.filter((r) => r.distance <= DISTANCE_BY_BAND[band] && r.sections.includes(type));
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

/** Where a section plays (spec §1.3, §1.14): `verse in A`; a connector switched between two keys names both, leaving
 *  then arriving, `verseOutro A→D` (even at `switched.at` 0, every role read in D). The HUD's chord line reads it. */
export function whereOf(type: SectionType, written: Written, switched?: SongSection['switched']): string {
  return switched ? `${type} ${switched.from}→${written.key}` : `${type} in ${written.key}`;
}

/** A section's label (spec §1.3): `verse in A · I ii7 V I`, a switched connector `verseOutro A→D · ii7 V7` (whereOf).
 *  What the alike rules compare and the sweep prints. */
export function labelOf(type: SectionType, written: Written, switched?: SongSection['switched']): string {
  return `${whereOf(type, written, switched)} · ${written.roles.join(' ')}`;
}

/** A section's pin form (spec §1.13): `verse:A:I-ii7-V-I`, so a label on the overlay can be typed back as a pin. */
export function pinFormOf(type: SectionType, written: Written): string {
  return `${type}:${written.key}:${written.roles.join('-')}`;
}

/** A chord as heard: its root's pitch class and its quality (spec §1.7's "concrete chord"). */
export interface Concrete {
  root: number;
  quality: Quality;
}

/** Role `name` in `key` as a concrete chord. A name the table lacks is a caller's error. */
export function concrete(name: string, key: KeyName, table: readonly Role[] = ROLES): Concrete {
  const role = table.find((r) => r.name === name);
  if (!role) throw new Error(`concrete: no role ${name}`);
  return { root: (pitchClass(key) + role.degree) % 12, quality: role.quality };
}

/** The role of `key` that is `chord`, if any (no two roles share a degree and a quality, chordRoles.test.ts). */
export function roleIn(chord: Concrete, key: KeyName, table: readonly Role[] = ROLES): Role | undefined {
  const degree = (chord.root - pitchClass(key) + 12) % 12;
  return table.find((r) => r.degree === degree && r.quality === chord.quality);
}

/** Whether `leaving` (of `from`) moves straight to `arriving` (of `to`), spec §1.7's direct join: the table has the
 *  move with both chords read as roles of `to`, or both as roles of `from`. */
export function movesDirect(
  leaving: Concrete,
  from: KeyName,
  arriving: Concrete,
  to: KeyName,
  table: readonly Role[] = ROLES
): boolean {
  return [to, from].some((key) => {
    const l = roleIn(leaving, key, table);
    const f = roleIn(arriving, key, table);
    return !!l && !!f && l.next.includes(f.name);
  });
}

/** A join's connector (spec §1.7): its roles, read in the leaving key up to `switchAt` and in the arriving key from
 *  there (`written.key` is the arriving key), and why it was written (`breath`: at a direct join, breathOf).
 *  `switchAt` is present on a searched path between two keys: the number of roles read in the leaving key, the last
 *  of them a chord both keys own. It is 0 where the path switches on the leaving chord itself: every role is read in
 *  the arriving key, and the song still marks the connector `switched` (SongSection.switched). */
export interface Connector {
  written: Written;
  why: 'needed' | 'lifted' | 'borrowed' | 'breath';
  switchAt?: number;
}

/** The connector chords of the shortest paths from `leaving` into a chord that moves to `arriving` in `to`, as
 *  written roles with their switch point; empty when no path of 2 to 4 chords exists within `distance`. */
function shortestPaths(
  leaving: Concrete,
  from: KeyName,
  arriving: Role,
  to: KeyName,
  distance: number,
  table: readonly Role[]
): { roles: string[]; switchAt: number }[] {
  const leavingRole = roleIn(leaving, from, table);
  for (let length = 2; length <= 4; length++) {
    const found = new Map<string, { roles: string[]; switchAt: number }>();
    /** `at` is the last chord so far as a role of `key`; `switched` once it is read in `to`. */
    const walk = (at: Role, key: KeyName, switched: boolean, roles: string[], chords: string[], switchAt: number) => {
      if (roles.length === length) {
        const end = switched || from === to ? at : roleIn(concrete(at.name, key, table), to, table);
        if (!end || !end.next.includes(arriving.name)) return;
        const id = chords.join(' ');
        if (!found.has(id)) found.set(id, { roles: [...roles], switchAt: switched ? switchAt : roles.length });
        return;
      }
      for (const name of at.next) {
        const next = table.find((r) => r.name === name);
        if (!next || next.distance > distance) continue;
        const chord = concrete(name, key, table);
        walk(next, key, switched, [...roles, name], [...chords, `${chord.root}${chord.quality}`], switchAt);
      }
      if (!switched && from !== to) {
        const reread = roleIn(concrete(at.name, key, table), to, table);
        if (reread) walk(reread, to, true, roles, chords, roles.length);
      }
    };
    if (leavingRole) walk(leavingRole, from, false, [], [], 0);
    if (found.size > 0) return [...found.values()];
  }
  return [];
}

/**
 * The join between two sections (spec §1.7), `leaving` the last chord of the section before in `from` and
 * `arriving` the first of the next in `to`. Undefined when direct: the table has the move read in `to` (the leaving
 * chord named as a role of `to`) or in `from` (the arriving chord named as a role of `from`). Else needed: the
 * shortest paths of 2 to 4 chords, searched from the leaving chord in `from`, each move within the band, the reading
 * switching once to `to` on a chord both keys own, ending on a chord that moves to the arriving one in `to`; an even
 * pick among them on one draw. None inside the band: the band lifted to 3 (`lifted`). None at four chords: `V7` of
 * `to` when the arriving chord is its `I`, else `arrivingTail`, the arriving section's last two roles (`borrowed`).
 */
export function connectorOf(
  leaving: Concrete,
  from: KeyName,
  arriving: Concrete,
  to: KeyName,
  band: DialBand,
  rand: () => number,
  arrivingTail: readonly string[],
  table: readonly Role[] = ROLES
): Connector | undefined {
  const arrivingRole = roleIn(arriving, to, table);
  if (!arrivingRole) throw new Error('connectorOf: the arriving chord is no role of its key');
  if (movesDirect(leaving, from, arriving, to, table)) return undefined;
  const withSwitch = (path: { roles: string[]; switchAt: number }) =>
    from === to ? {} : { switchAt: path.switchAt };
  for (const [distance, why] of [
    [DISTANCE_BY_BAND[band], 'needed'],
    [3, 'lifted'],
  ] as const) {
    if (why === 'lifted' && distance <= DISTANCE_BY_BAND[band]) break;
    const paths = shortestPaths(leaving, from, arrivingRole, to, distance, table);
    if (paths.length > 0) {
      const path = paths[pickOf(paths.length, rand())];
      return { written: { key: to, roles: path.roles }, why, ...withSwitch(path) };
    }
  }
  return { written: { key: to, roles: arrivingRole.name === 'I' ? ['V7'] : [...arrivingTail] }, why: 'borrowed' };
}

/**
 * A breath at a direct join (spec §1.7, step 3): on a draw under BREATH_ODDS_BY_BAND[band], a two-role walk in `to`,
 * both roles within the band, the first moving to the second and the second to the arriving chord's role; an even
 * pick of the first among the roles that have such a second, then of the second. None when nothing inside the band
 * leads to the arriving chord. The odds draw is always taken; a breath takes two more.
 */
export function breathOf(
  arriving: Concrete,
  to: KeyName,
  band: DialBand,
  rand: () => number,
  table: readonly Role[] = ROLES
): Connector | undefined {
  const breathes = rand() < BREATH_ODDS_BY_BAND[band];
  const target = roleIn(arriving, to, table);
  if (!breathes || !target) return undefined;
  const inBand = table.filter((r) => r.distance <= DISTANCE_BY_BAND[band]);
  const seconds = (first: Role) =>
    inBand.filter((r) => first.next.includes(r.name) && r.next.includes(target.name));
  const firsts = inBand.filter((r) => seconds(r).length > 0);
  if (firsts.length === 0) return undefined;
  const first = firsts[pickOf(firsts.length, rand())];
  const options = seconds(first);
  const second = options[pickOf(options.length, rand())];
  return { written: { key: to, roles: [first.name, second.name] }, why: 'breath' };
}

/**
 * A connector's section type (spec §1.7): after a verse a `verseOutro`, after a chorus a `chorusOutro` (both borrow
 * the section before); after an intro or a bridge the arriving section's intro, `verseIntro` or `chorusIntro`
 * (borrowing next). None for a pair that never takes one: two choruses in a row (one section's loop), anything
 * after an outro or a connector, an intro or a bridge into anything but a verse or a chorus.
 */
export function connectorTypeOf(fromType: SectionType, toType: SectionType): SectionType | undefined {
  if (fromType === 'verse') return 'verseOutro';
  if (fromType === 'chorus') return toType === 'chorus' ? undefined : 'chorusOutro';
  if (fromType !== 'intro' && fromType !== 'bridge') return undefined;
  if (toType === 'verse') return 'verseIntro';
  if (toType === 'chorus') return 'chorusIntro';
  return undefined;
}

/** The keys that spell sharps on the stone (spec §1.10's sides; the full spelling rule is the recipe's, Task 24). */
const SHARP_SIDE: readonly KeyName[] = ['G', 'D', 'A', 'E', 'B'];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/** Pitch class `pc` spelt by `key`'s side: sharps in G, D, A, E and B, flats in the rest and in C. */
const spellBySide = (pc: number, key: KeyName): string =>
  (SHARP_SIDE.includes(key) ? SHARP_NAMES : FLAT_NAMES)[((pc % 12) + 12) % 12];

/**
 * A row moved by `semitones` and spelt by `key`'s side (the walk slice's stepping stone, spec §0), so it holds one
 * kind of accidental. Removed with the stone at the plan's Task 26.
 */
export function transposeRow(row: readonly string[], semitones: number, key: KeyName): EighthNotes {
  return row.map((name) => spellBySide(pitchClass(name) + semitones, key)) as EighthNotes;
}

/** A chord name's ending by its quality. */
const SUFFIX: Record<Quality, string> = { major: '', major7: 'maj7', minor7: 'm7', dominant7: '7', sus: 'sus' };

/** Each role's row on the stone, as cut in C: a row of today's chord table, or one written here by the catalogue
 *  sheet's voicing rule for a role the table lacks. `stoneChord` moves a row so its slot 0 is the role's root. */
const STONE_ROWS: Readonly<Record<string, { label: string; notes: readonly string[] }>> = {
  I: { label: '0', notes: chordRow(0) },
  Isus: { label: '1', notes: chordRow(1) },
  ii7: { label: '2', notes: chordRow(2) },
  // G7 over F, its first two slots swapped so G is the root and the F, its seventh, stays.
  V7: { label: '3', notes: ((r) => [r[1], r[0], ...r.slice(2)])(chordRow(3)) },
  V: { label: '4', notes: chordRow(4) },
  // V's shape, a major chord with its ninth, moved down to F (the table has no F major).
  IV: { label: '4', notes: chordRow(4) },
  vi7: { label: '5', notes: chordRow(5) },
  bVII: { label: '6', notes: chordRow(6) },
  bVI: { label: '8', notes: chordRow(8) },
  // D♭ maj7 with its sixth, moved up to E♭.
  bIII: { label: '9', notes: chordRow(9) },
  iii7: { label: 'iii7', notes: ['E', 'B', 'G', 'D', 'A', 'E', 'G', 'B'] },
  VI: { label: 'VI', notes: ['A', 'E', 'C#', 'B', 'C#', 'A', 'C#', 'E'] },
  II7: { label: 'II7', notes: ['D', 'A', 'F#', 'C', 'E', 'D', 'F#', 'A'] },
  // G♭7 takes II7's shape (root, fifth, third, seventh, ninth, root, third, fifth), moved to its root.
  bV7: { label: 'bV7', notes: ['F#', 'C#', 'A#', 'E', 'G#', 'F#', 'A#', 'C#'] },
  // E7 is a flat nine for now (root, fifth, third, seventh, root, third, fifth, ♭9), but might be changed.
  III7: { label: 'III7', notes: ['E', 'B', 'G#', 'D', 'E', 'G#', 'B', 'F'] },
};

/**
 * The walk slice's stepping stone (spec §0, the plan's Task 11): `role` in `key` as eight notes cut from today's
 * table, moved to the role's root in `key` and spelt by the key's side, every slot a chord tone. `from` names the
 * move from `before` (or 'first pick'; only its role is read) and the row it was cut from. **Removed whole at the plan's Task 26**, when
 * every chord is built by the recipe.
 */
export function stoneChord(role: string, key: KeyName, before?: Pick<BuiltChord, 'role'>): BuiltChord {
  const row = STONE_ROWS[role];
  const r = roleOf(role);
  if (!row || !r) throw new Error(`stoneChord: no role ${role}`);
  const root = pitchClass(key) + r.degree;
  const semitones = (((root - pitchClass(row.notes[0])) % 12) + 12) % 12;
  return {
    role,
    name: `${spellBySide(root, key)}${SUFFIX[r.quality]}`,
    notes: transposeRow(row.notes, semitones, key),
    tones: row.notes.map(() => true),
    from: `${before ? `${before.role} → ${role}` : 'first pick'} · row ${row.label} transposed +${semitones}`,
  };
}
