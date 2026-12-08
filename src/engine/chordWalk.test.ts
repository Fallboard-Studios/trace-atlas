import alea from 'alea';
import { describe, expect, it } from 'vitest';

import {
  breathOf,
  concrete,
  connectorOf,
  connectorTypeOf,
  fifthsBetween,
  keyMove,
  labelOf,
  movesDirect,
  parseWritten,
  pinFormOf,
  roleIn,
  sharesChord,
  stoneChord,
  transposeRow,
  walkOf,
  whereOf,
} from './chordWalk';
import { chordRow, pitchClass } from './harmonySystem';
import { BREATH_ODDS_BY_BAND, DISTANCE_BY_BAND, KEY_KEPT_ODDS, WALK_CHORDS, WALK_REDRAWS_MAX } from '../constants';
import { KEYS, ROLES, roleOf } from '../data/chordRoles';
import type { DialBand, DrawnType, KeyName, Quality, Role } from '../data/chordRoles';

// The chord grammar's walk, keys and joins (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7), pure.

/** A fixture table of one role, `I`: a key's only chord is its own major triad, so no two keys share one. */
const ONLY_I: readonly Role[] = [ROLES.find((r) => r.name === 'I')!];

/** The key `steps` fifths above `key` round the circle (7 semitones a step), read off KEYS by pitch class. */
const fifthsUp = (key: KeyName, steps: number): KeyName =>
  KEYS[(KEYS.indexOf(key) + 7 * steps + 120) % 12];

describe('sharesChord', () => {
  it('finds a chord two keys share: C major is I in C and IV in G', () => {
    expect(sharesChord('C', 'G')).toBe(true);
  });

  it('is symmetric over every pair of keys', () => {
    for (const a of KEYS) for (const b of KEYS) expect(sharesChord(a, b), `${a} ${b}`).toBe(sharesChord(b, a));
  });

  it('holds for every key and its neighbours a fifth away either side, and for the key itself', () => {
    for (const key of KEYS) {
      expect(sharesChord(key, key), key).toBe(true);
      expect(sharesChord(key, fifthsUp(key, 1)), key).toBe(true);
      expect(sharesChord(key, fifthsUp(key, -1)), key).toBe(true);
    }
  });

  it('compares the root and the third, so a major chord and a minor 7 on one root are not shared', () => {
    // On a table of I and vi7: C holds C major and Am7, Eb holds Eb major and Cm7. C major and Cm7 share a root and
    // not a third, and no other pair shares a root.
    const iAndVi7 = ROLES.filter((r) => r.name === 'I' || r.name === 'vi7');
    expect(sharesChord('C', 'Eb', iAndVi7)).toBe(false);
    expect(sharesChord('C', 'C', iAndVi7)).toBe(true);
  });

  it('shares nothing between two different keys on a table of one role', () => {
    for (const a of KEYS) for (const b of KEYS) if (a !== b) expect(sharesChord(a, b, ONLY_I), `${a} ${b}`).toBe(false);
  });
});

describe('fifthsBetween', () => {
  it('counts the shortest way round the circle of fifths', () => {
    expect(fifthsBetween('C', 'G')).toBe(1);
    expect(fifthsBetween('C', 'F')).toBe(1);
    expect(fifthsBetween('C', 'Gb')).toBe(6);
    expect(fifthsBetween('A', 'A')).toBe(0);
    expect(fifthsBetween('C', 'D')).toBe(2);
    expect(fifthsBetween('C', 'Eb')).toBe(3);
    expect(fifthsBetween('C', 'B')).toBe(5);
    expect(fifthsBetween('Db', 'B')).toBe(2);
  });

  it('is symmetric and never over six', () => {
    for (const a of KEYS)
      for (const b of KEYS) {
        expect(fifthsBetween(a, b)).toBe(fifthsBetween(b, a));
        expect(fifthsBetween(a, b)).toBeLessThanOrEqual(6);
      }
  });
});

describe('keyMove', () => {
  it('keeps the key at the low band on any draw, taking one draw', () => {
    for (const before of KEYS) {
      for (const draw of [0, 0.3, 0.7, 0.999]) {
        let taken = 0;
        const rand = () => {
          taken++;
          return draw;
        };
        expect(keyMove(before, 'low', rand)).toBe(before);
        expect(taken).toBe(1);
      }
    }
  });

  it('keeps the key on a draw under the kept odds, and moves on one over them', () => {
    expect(keyMove('C', 'mid', () => 0)).toBe('C');
    expect(keyMove('C', 'mid', () => KEY_KEPT_ODDS - 0.001)).toBe('C');
    expect(keyMove('C', 'mid', () => KEY_KEPT_ODDS + 0.001)).not.toBe('C');
  });

  it('moves at most one step round the circle at mid, and three at high, always to a key that shares a chord', () => {
    for (const band of ['mid', 'high'] as const) {
      const limit = band === 'mid' ? 1 : 3;
      const reached = new Set<KeyName>();
      for (const before of KEYS) {
        const rand = alea(`keyMove:${band}:${before}`);
        for (let i = 0; i < 300; i++) {
          const after = keyMove(before, band, rand);
          expect(fifthsBetween(before, after), `${band} ${before} → ${after}`).toBeLessThanOrEqual(limit);
          expect(sharesChord(before, after), `${band} ${before} → ${after}`).toBe(true);
          if (before === 'C') reached.add(after);
        }
      }
      // Every key within the band's steps is reached from C (all share a chord with it on the live table).
      expect(reached.size, band).toBe(band === 'mid' ? 3 : 7);
    }
  });

  it('takes two draws when a move is possible, so a later draw on the stream stays in step', () => {
    for (const draw of [0, 0.9]) {
      let taken = 0;
      const rand = () => {
        taken++;
        return draw;
      };
      keyMove('C', 'mid', rand);
      expect(taken).toBe(2);
    }
  });

  it('keeps the key about two times in three over 3,000 draws at mid', () => {
    const rand = alea('keyMove:kept');
    let kept = 0;
    for (let i = 0; i < 3000; i++) if (keyMove(KEYS[i % 12], 'mid', rand) === KEYS[i % 12]) kept++;
    expect(kept / 3000).toBeGreaterThan(0.6);
    expect(kept / 3000).toBeLessThan(0.73);
  });

  it('keeps the key, in one draw, when no key in reach shares a chord with it', () => {
    let taken = 0;
    const rand = () => {
      taken++;
      return 0.99;
    };
    expect(keyMove('C', 'high', rand, ONLY_I)).toBe('C');
    expect(taken).toBe(1);
  });
});

describe('walkOf', () => {
  const BANDS: readonly DialBand[] = ['low', 'mid', 'high'];
  const DRAWN: readonly DrawnType[] = ['intro', 'verse', 'chorus', 'bridge', 'outro'];

  /** A live row with its next list replaced: a fixture table's row. */
  const withNext = (name: string, next: readonly string[]): Role => ({ ...roleOf(name)!, next });

  it('moves only along the table, every chord tagged for the type and within the band, over a thousand walks', () => {
    const faults: string[] = [];
    let walks = 0;
    for (const type of DRAWN) {
      const tagged = (r: Role) => r.sections.includes(type);
      const [min, max] = WALK_CHORDS[type];
      for (const band of BANDS) {
        const rand = alea(`walkOf:${type}:${band}`);
        for (let i = 0; i < 1000; i++) {
          const count = min + (i % (max - min + 1));
          const cycle = i % 2 === 0;
          const written = walkOf(type, 'A', band, count, cycle, rand);
          walks++;
          const where = `${type} ${band} #${i}: ${written.roles.join(' ')}`;
          if (written.key !== 'A') faults.push(`${where}: key ${written.key}`);
          if (written.fallback) faults.push(`${where}: fallback`);
          if (written.roles.length !== count) faults.push(`${where}: ${written.roles.length} of ${count}`);
          written.roles.forEach((name, k) => {
            const role = roleOf(name);
            if (!role) return faults.push(`${where}: ${name} not a role`);
            if (!tagged(role)) faults.push(`${where}: ${name} not tagged`);
            if (role.distance > DISTANCE_BY_BAND[band]) faults.push(`${where}: ${name} out of band`);
            if (k > 0 && !roleOf(written.roles[k - 1])?.next.includes(name)) faults.push(`${where}: move ${k} off the table`);
            if (k > 0 && name === written.roles[k - 1]) faults.push(`${where}: ${name} repeated`);
          });
          if (cycle && !roleOf(written.roles[count - 1])?.next.includes(written.roles[0])) faults.push(`${where}: no cycle`);
        }
      }
    }
    expect(walks).toBe(5 * 3 * 1000);
    expect(faults.slice(0, 10)).toEqual([]);
  });

  it('reaches the far roles at the high band and never past distance 1 at the low', () => {
    const seen = { low: new Set<string>(), high: new Set<string>() };
    for (const band of ['low', 'high'] as const) {
      const rand = alea(`walkOf:reach:${band}`);
      for (let i = 0; i < 1000; i++) for (const name of walkOf('bridge', 'C', band, 4, true, rand).roles) seen[band].add(name);
    }
    expect([...seen.low].every((name) => roleOf(name)!.distance <= 1)).toBe(true);
    expect(seen.high).toContain('bVI');
    expect(seen.high).toContain('bIII');
    expect(seen.high).toContain('VI');
  });

  it('does not require a cycle when none is asked for', () => {
    // On a chain I → IV → V → I…, a three-chord walk without a cycle is any run of the chain; with one, none exists.
    const chain = [withNext('I', ['IV']), withNext('IV', ['V']), withNext('V', ['I'])];
    const open = walkOf('verse', 'C', 'high', 2, false, alea('walkOf:open'), chain);
    expect(open.fallback).toBeUndefined();
    expect(open.roles).toHaveLength(2);
  });

  it('falls back to I IV V I in the key after WALK_REDRAWS_MAX redraws when no walk can cycle', () => {
    // I ↔ IV: a three-chord walk is I IV I or IV I IV, and neither's last chord leads back to its first.
    const table = [withNext('I', ['IV']), withNext('IV', ['I'])];
    let taken = 0;
    const rand = () => {
      taken++;
      return 0.5;
    };
    const written = walkOf('verse', 'Eb', 'high', 3, true, rand, table);
    expect(written).toEqual({ key: 'Eb', roles: ['I', 'IV', 'V', 'I'], fallback: true });
    // Each try draws its first and second chords and finds no last: the first try and WALK_REDRAWS_MAX more.
    expect(taken).toBe((1 + WALK_REDRAWS_MAX) * 2);
  });

  it('draws again when a walk reaches a role with nowhere to go inside the band', () => {
    // At the low band I, IV and ii7 are in reach; IV may go only to bVI (distance 3), so a walk at IV is redrawn and
    // the walks that stand are I ii7 and ii7 I.
    const table = [withNext('I', ['IV', 'ii7']), withNext('IV', ['bVI']), withNext('ii7', ['I']), withNext('bVI', ['I'])];
    const rand = alea('walkOf:deadEnd');
    for (let i = 0; i < 100; i++) {
      const written = walkOf('verse', 'C', 'low', 2, true, rand, table);
      expect(written.fallback).toBeUndefined();
      expect(['I ii7', 'ii7 I']).toContain(written.roles.join(' '));
    }
  });

  it('never repeats the chord before, even on a table that lists a role as its own next', () => {
    const table = [withNext('I', ['I', 'IV']), withNext('IV', ['IV', 'I'])];
    const rand = alea('walkOf:repeat');
    for (let i = 0; i < 200; i++) {
      const { roles } = walkOf('verse', 'C', 'high', 4, true, rand, table);
      for (let k = 1; k < roles.length; k++) expect(roles[k]).not.toBe(roles[k - 1]);
    }
  });

  it('gives the same walk on the same seed, and other walks on other seeds', () => {
    const a = walkOf('chorus', 'D', 'high', 6, true, alea('walkOf:same'));
    const b = walkOf('chorus', 'D', 'high', 6, true, alea('walkOf:same'));
    expect(a).toEqual(b);
    const labels = new Set<string>();
    for (let i = 0; i < 1000; i++) labels.add(walkOf('chorus', 'D', 'high', 6, true, alea(`walkOf:seed:${i}`)).roles.join(' '));
    expect(labels.size).toBeGreaterThan(100);
  });
});

describe('the written form', () => {
  it('reads a pin form back into the written progression it came from, for every key', () => {
    const samples: string[][] = [['I'], ['I', 'ii7', 'V', 'I'], ['vi7', 'IV', 'bVII', 'bVI', 'bIII', 'Isus'], ['II7', 'V7']];
    for (const key of KEYS) {
      for (const roles of samples) {
        for (const type of ['verse', 'chorusIntro'] as const) {
          const written = { key, roles };
          const pin = pinFormOf(type, written);
          expect(parseWritten(pin.slice(type.length + 1)), pin).toEqual(written);
        }
      }
    }
  });

  it('reads A:I-ii7-V-I as A and four roles', () => {
    expect(parseWritten('A:I-ii7-V-I')).toEqual({ key: 'A', roles: ['I', 'ii7', 'V', 'I'] });
  });

  it('is undefined for an unknown key or role, empty roles, an empty role, no colon, or a lower-case key', () => {
    for (const text of ['H:I-V', 'A:I-ix', 'A:', 'A', ':I', 'a:I-V', 'A:I--V', 'A:-I', 'C#:I', '', 'A:constructor'])
      expect(parseWritten(text), text).toBeUndefined();
  });

  it('labels a section by its type, key and roles', () => {
    expect(labelOf('chorus', { key: 'Eb', roles: ['vi7', 'IV'] })).toBe('chorus in Eb · vi7 IV');
    expect(labelOf('verse', { key: 'A', roles: ['I', 'ii7', 'V', 'I'] })).toBe('verse in A · I ii7 V I');
  });

  it('labels a connector switched between two keys by both, leaving then arriving, even at a switch on its first chord', () => {
    const written = { key: 'D' as const, roles: ['ii7', 'V7'] };
    expect(labelOf('verseOutro', written, { from: 'A', at: 1 })).toBe('verseOutro A→D · ii7 V7');
    expect(whereOf('verseOutro', written, { from: 'A', at: 0 })).toBe('verseOutro A→D');
    expect(whereOf('verse', written)).toBe('verse in D');
    expect(labelOf('verse', written, undefined)).toBe('verse in D · ii7 V7');
  });

  it('writes the pin form the overlay can be typed back from', () => {
    expect(pinFormOf('verse', { key: 'A', roles: ['I', 'ii7', 'V', 'I'] })).toBe('verse:A:I-ii7-V-I');
  });
});

describe('connectorOf', () => {
  // An oracle of its own, read off the table by pitch class (KEYS rises a semitone a key from C).
  type Chord = { root: number; quality: Quality };
  const chordIn = (name: string, key: KeyName, table: readonly Role[] = ROLES): Chord => {
    const role = table.find((r) => r.name === name)!;
    return { root: (KEYS.indexOf(key) + role.degree) % 12, quality: role.quality };
  };
  const nameIn = (chord: Chord, key: KeyName, table: readonly Role[] = ROLES): Role | undefined =>
    table.find((r) => (KEYS.indexOf(key) + r.degree) % 12 === chord.root && r.quality === chord.quality);
  /** A table move from `a` to `b`, both read as roles of `key`. */
  const movesIn = (a: Chord, b: Chord, key: KeyName, table: readonly Role[] = ROLES): boolean => {
    const ra = nameIn(a, key, table);
    const rb = nameIn(b, key, table);
    return !!ra && !!rb && ra.next.includes(rb.name);
  };
  const withNext = (name: string, next: readonly string[]): Role => ({ ...roleOf(name)!, next });

  it('names a chord as the role of a key it is, over every role and pair of keys', () => {
    let named = 0;
    let unnamed = 0;
    for (const from of KEYS) {
      for (const to of KEYS) {
        for (const role of ROLES) {
          const chord = chordIn(role.name, from);
          const expected = nameIn(chord, to);
          expect(roleIn(chord, to)?.name, `${role.name} of ${from} in ${to}`).toBe(expected?.name);
          if (expected) named += 1;
          else unnamed += 1;
        }
      }
    }
    expect(named).toBeGreaterThan(0);
    expect(unnamed).toBeGreaterThan(0);
  });

  it('finds a direct move where the table has it read in the arriving key or in the leaving one', () => {
    const seen = { arriving: 0, leaving: 0, none: 0 };
    for (const [from, to] of [['A', 'A'], ['A', 'D'], ['C', 'Eb'], ['G', 'E']] as const) {
      for (const a of ROLES) {
        for (const b of ROLES) {
          const leaving = chordIn(a.name, from);
          const arriving = chordIn(b.name, to);
          const inTo = movesIn(leaving, arriving, to);
          const inFrom = movesIn(leaving, arriving, from);
          expect(movesDirect(leaving, from, arriving, to), `${a.name} of ${from} → ${b.name} of ${to}`).toBe(inTo || inFrom);
          if (inTo) seen.arriving += 1;
          else if (inFrom) seen.leaving += 1;
          else seen.none += 1;
        }
      }
    }
    expect(Object.values(seen).every((count) => count > 0), JSON.stringify(seen)).toBe(true);
  });

  it('reads a role in a key as its root and quality', () => {
    expect(concrete('V', 'A')).toEqual({ root: 4, quality: 'major' });
    expect(concrete('ii7', 'Bb')).toEqual({ root: 0, quality: 'minor7' });
    expect(concrete('bVII', 'D')).toEqual({ root: 0, quality: 'major' });
  });

  it('writes nothing for V in A into I in A', () => {
    expect(connectorOf(concrete('V', 'A'), 'A', concrete('I', 'A'), 'A', 'low', () => 0.5, ['V', 'I'])).toBeUndefined();
  });

  it('writes nothing when the move reads in the arriving key, or in the leaving key alone', () => {
    // E major into A major: V → I in A.
    expect(connectorOf(concrete('V', 'E'), 'E', concrete('I', 'A'), 'A', 'low', () => 0.5, ['V', 'I'])).toBeUndefined();
    // G major (V in C) into C major (V in F): V → I in C. G major is no role of F (its degree 2 is ii7 or II7).
    expect(nameIn(chordIn('V', 'C'), 'F')).toBeUndefined();
    expect(connectorOf(concrete('V', 'C'), 'C', concrete('V', 'F'), 'F', 'low', () => 0.5, ['I', 'V'])).toBeUndefined();
  });

  it('joins every pair of chords between C and each key, directly or by a path of 2 to 4 chords that lands on F', () => {
    const faults: string[] = [];
    const tally = { direct: 0, needed: 0, lifted: 0, borrowed: 0, breath: 0, switched: 0, lengths: [0, 0, 0, 0, 0] };
    const from: KeyName = 'C';
    for (const to of KEYS) {
      for (const band of ['low', 'mid', 'high'] as const) {
        for (const l of ROLES) {
          for (const f of ROLES) {
            const L = chordIn(l.name, from);
            const F = chordIn(f.name, to);
            const where = `${l.name} in ${from} → ${f.name} in ${to} at ${band}`;
            const direct = movesIn(L, F, to) || movesIn(L, F, from);
            const got = connectorOf(L, from, F, to, band, alea(where), ['vi7', f.name]);
            if (!got) {
              tally.direct++;
              if (!direct) faults.push(`${where}: nothing written, and no move`);
              continue;
            }
            if (direct) faults.push(`${where}: written on a direct join`);
            tally[got.why]++;
            const { roles, key } = got.written;
            if (key !== to) faults.push(`${where}: ends in ${key}`);
            if (got.why === 'borrowed') {
              const want = f.name === 'I' ? ['V7'] : ['vi7', f.name];
              if (roles.join(' ') !== want.join(' ')) faults.push(`${where}: borrowed ${roles.join(' ')}`);
              continue;
            }
            tally.lengths[roles.length]++;
            if (roles.length < 2 || roles.length > 4) faults.push(`${where}: ${roles.length} chords`);
            const inFrom = got.switchAt ?? 0;
            if (inFrom > 0 && inFrom < roles.length) tally.switched++;
            const chords = roles.map((name, i) => chordIn(name, i < inFrom ? from : to));
            const seq = [L, ...chords];
            const limit = got.why === 'lifted' ? 3 : DISTANCE_BY_BAND[band];
            roles.forEach((name, i) => {
              if (roleOf(name)!.distance > limit) faults.push(`${where}: ${name} out of band`);
              if (!movesIn(seq[i], seq[i + 1], i < inFrom ? from : to)) faults.push(`${where}: move into ${name} off the table`);
            });
            if (!movesIn(chords[chords.length - 1], F, to)) faults.push(`${where}: last chord does not lead to F`);
          }
        }
      }
    }
    expect(tally.needed + tally.lifted).toBeGreaterThan(0);
    expect(tally.breath).toBe(0);
    expect(faults.slice(0, 10)).toEqual([]);
  });

  it('switches its reading on a chord both keys own', () => {
    const table = [
      withNext('I', ['IV', 'ii7']),
      withNext('IV', ['V']),
      withNext('V', ['vi7']),
      withNext('ii7', ['I']),
      withNext('vi7', ['IV']),
    ];
    // L = C major, F = C major read in G (its IV). In G only G major (I) and Em7 (vi7) lead to IV. Two paths of two:
    // F and G major in C's reading, G major re-read as G's I (switchAt 2); or C major re-read at once as G's IV,
    // then D major and Em7 in G (switchAt 0). The stay-in-the-leaving-key reading is tried first.
    const L = chordIn('I', 'C', table);
    const F = chordIn('IV', 'G', table);
    const first = connectorOf(L, 'C', F, 'G', 'high', () => 0, ['vi7', 'IV'], table);
    expect(first).toEqual({ written: { key: 'G', roles: ['IV', 'V'] }, why: 'needed', switchAt: 2 });
    const last = connectorOf(L, 'C', F, 'G', 'high', () => 0.999, ['vi7', 'IV'], table);
    expect(last).toEqual({ written: { key: 'G', roles: ['V', 'vi7'] }, why: 'needed', switchAt: 0 });
  });

  it('lifts the band to 3 when no path lies inside it', () => {
    // I can only go to bVI (distance 3); bVI → IV → V. At the low band no path; lifted, I → bVI → IV → V.
    const table = [withNext('I', ['bVI']), withNext('bVI', ['IV']), withNext('IV', ['V']), withNext('V', ['I'])];
    const got = connectorOf(chordIn('I', 'C', table), 'C', chordIn('V', 'C', table), 'C', 'low', () => 0, ['IV', 'V'], table);
    expect(got).toEqual({ written: { key: 'C', roles: ['bVI', 'IV'] }, why: 'lifted' });
    const high = connectorOf(chordIn('I', 'C', table), 'C', chordIn('V', 'C', table), 'C', 'high', () => 0, ['IV', 'V'], table);
    expect(high).toEqual({ written: { key: 'C', roles: ['bVI', 'IV'] }, why: 'needed' });
  });

  it('borrows V7 of the arriving key when F is its I, else the arriving section’s last two roles', () => {
    // IV and ii7 only lead to each other: nothing ever reaches a chord that leads to I or to V.
    const table = [withNext('I', ['IV']), withNext('IV', ['ii7']), withNext('ii7', ['IV']), withNext('V', ['I'])];
    const toI = connectorOf(chordIn('IV', 'D', table), 'D', chordIn('I', 'D', table), 'D', 'high', () => 0, ['ii7', 'IV'], table);
    expect(toI).toEqual({ written: { key: 'D', roles: ['V7'] }, why: 'borrowed' });
    const toV = connectorOf(chordIn('IV', 'D', table), 'D', chordIn('V', 'D', table), 'D', 'high', () => 0, ['IV', 'ii7'], table);
    expect(toV).toEqual({ written: { key: 'D', roles: ['IV', 'ii7'] }, why: 'borrowed' });
  });

  it('picks the same path on the same seed, and evenly among the shortest', () => {
    const L = concrete('iii7', 'C');
    const F = concrete('bVI', 'C');
    const a = connectorOf(L, 'C', F, 'C', 'high', alea('same'), ['V', 'bVI']);
    expect(connectorOf(L, 'C', F, 'C', 'high', alea('same'), ['V', 'bVI'])).toEqual(a);
    const paths = new Set<string>();
    for (const draw of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) {
      const got = connectorOf(L, 'C', F, 'C', 'high', () => draw, ['V', 'bVI']);
      expect(got?.written.roles.length).toBe(2);
      paths.add(got!.written.roles.join(' '));
    }
    expect(paths.size).toBeGreaterThan(1);
  });
});

describe('breathOf', () => {
  const BANDS: readonly DialBand[] = ['low', 'mid', 'high'];

  it('breathes at about the band’s odds into I, and only on a draw under them', () => {
    for (const band of BANDS) {
      const rand = alea(`breath:${band}`);
      let breaths = 0;
      for (let i = 0; i < 1000; i++) if (breathOf(concrete('I', KEYS[i % 12]), KEYS[i % 12], band, rand)) breaths++;
      expect(Math.abs(breaths / 1000 - BREATH_ODDS_BY_BAND[band]), band).toBeLessThan(0.05);
    }
    expect(breathOf(concrete('I', 'C'), 'C', 'low', () => BREATH_ODDS_BY_BAND.low + 0.001)).toBeUndefined();
    expect(breathOf(concrete('I', 'C'), 'C', 'low', () => 0)).toBeDefined();
  });

  it('writes two roles in the arriving key, within the band, the first moving to the second and the second to F', () => {
    const faults: string[] = [];
    for (const band of BANDS) {
      for (const key of KEYS) {
        for (const f of ROLES) {
          for (const draw of [0, 0.37, 0.71, 0.999]) {
            let first = true;
            const rand = () => (first ? ((first = false), 0) : draw);
            const got = breathOf(concrete(f.name, key), key, band, rand);
            if (!got) continue;
            const [a, b] = got.written.roles;
            const where = `${f.name} in ${key} at ${band}: ${a} ${b}`;
            if (got.why !== 'breath' || got.written.key !== key || got.written.roles.length !== 2) faults.push(where);
            if (roleOf(a)!.distance > DISTANCE_BY_BAND[band] || roleOf(b)!.distance > DISTANCE_BY_BAND[band])
              faults.push(`${where}: out of band`);
            if (!roleOf(a)!.next.includes(b)) faults.push(`${where}: no move`);
            if (!roleOf(b)!.next.includes(f.name)) faults.push(`${where}: does not lead to F`);
          }
        }
      }
    }
    expect(faults.slice(0, 10)).toEqual([]);
  });

  it('writes no breath when nothing inside the band leads to F, still taking its one draw', () => {
    // Only bVII and bVI move to bIII, and both lie past the low band.
    let taken = 0;
    const rand = () => {
      taken++;
      return 0;
    };
    expect(breathOf(concrete('bIII', 'G'), 'G', 'low', rand)).toBeUndefined();
    expect(taken).toBe(1);
    expect(breathOf(concrete('bIII', 'G'), 'G', 'high', () => 0)).toBeDefined();
  });

  it('takes one draw when it does not breathe and three when it does', () => {
    for (const [draw, want] of [
      [0.99, 1],
      [0, 3],
    ] as const) {
      let taken = 0;
      breathOf(concrete('I', 'C'), 'C', 'high', () => {
        taken++;
        return draw;
      });
      expect(taken).toBe(want);
    }
  });
});

describe('connectorTypeOf', () => {
  it('names a connector after a verse or a chorus by the section it leaves', () => {
    expect(connectorTypeOf('verse', 'chorus')).toBe('verseOutro');
    expect(connectorTypeOf('verse', 'outro')).toBe('verseOutro');
    expect(connectorTypeOf('chorus', 'verse')).toBe('chorusOutro');
    expect(connectorTypeOf('chorus', 'bridge')).toBe('chorusOutro');
    expect(connectorTypeOf('chorus', 'outro')).toBe('chorusOutro');
  });

  it('names a connector after an intro or a bridge by the section it arrives at', () => {
    expect(connectorTypeOf('intro', 'verse')).toBe('verseIntro');
    expect(connectorTypeOf('intro', 'chorus')).toBe('chorusIntro');
    expect(connectorTypeOf('bridge', 'chorus')).toBe('chorusIntro');
    expect(connectorTypeOf('bridge', 'verse')).toBe('verseIntro');
  });

  it('names none for a pair that never joins', () => {
    expect(connectorTypeOf('chorus', 'chorus')).toBeUndefined();
    expect(connectorTypeOf('outro', 'outro')).toBeUndefined();
    expect(connectorTypeOf('outro', 'verse')).toBeUndefined();
    expect(connectorTypeOf('intro', 'bridge')).toBeUndefined();
    expect(connectorTypeOf('bridge', 'outro')).toBeUndefined();
    expect(connectorTypeOf('verseIntro', 'verse')).toBeUndefined();
  });
});

describe('the stepping stone', () => {
  /** The kinds of accidental a row holds: '#', 'b', both or none. */
  const accidentals = (row: readonly string[]) => new Set(row.flatMap((n) => [...n.slice(1)]));

  it('moves a row by semitones and spells it by the key’s side', () => {
    expect(transposeRow(chordRow(2), 9, 'A')).toEqual(['B', 'F#', 'D', 'B', 'F#', 'A', 'D', 'B']);
    expect(transposeRow(chordRow(0), 6, 'Gb')).toEqual(['Gb', 'Db', 'Bb', 'Ab', 'F', 'Gb', 'Bb', 'Db']);
    expect(transposeRow(chordRow(10), 0, 'C')).toEqual(['B', 'Gb', 'Eb', 'Db', 'A', 'B', 'Eb', 'Gb']);
  });

  it('gives eight names of one kind of accidental, each a semitone count above its source, in every key', () => {
    for (let row = 0; row < 12; row++) {
      for (const key of KEYS) {
        for (let semitones = 0; semitones < 12; semitones++) {
          const moved = transposeRow(chordRow(row), semitones, key);
          expect(moved).toHaveLength(8);
          expect(accidentals(moved).size).toBeLessThanOrEqual(1);
          moved.forEach((name, slot) =>
            expect(pitchClass(name)).toBe((pitchClass(chordRow(row)[slot]) + semitones) % 12)
          );
        }
      }
    }
  });

  it('builds ii7 in A as Bm7: row 2 moved up nine semitones, spelt with sharps', () => {
    const chord = stoneChord('ii7', 'A');
    expect(chord.role).toBe('ii7');
    expect(chord.name).toBe('Bm7');
    expect(chord.notes).toEqual(['B', 'F#', 'D', 'B', 'F#', 'A', 'D', 'B']);
    expect(chord.tones).toEqual([true, true, true, true, true, true, true, true]);
    expect(chord.from).toBe('first pick · row 2 transposed +9');
  });

  // The plan's Task 12: a built chord and a written progression are plain JSON, as a song's section must be.
  it('gives a built chord and a written progression that survive a JSON round trip unchanged', () => {
    const chord = stoneChord('V7', 'Eb', stoneChord('ii7', 'Eb'));
    expect(JSON.parse(JSON.stringify(chord))).toEqual(chord);
    const written = parseWritten('Eb:ii7-V7-I');
    expect(JSON.parse(JSON.stringify(written))).toEqual(written);
  });

  it('builds I in C as row 0 unchanged', () => {
    expect(stoneChord('I', 'C').notes).toEqual(chordRow(0));
  });

  it('builds every role in every key on its root, four to six notes, one kind of accidental', () => {
    for (const role of ROLES) {
      for (const key of KEYS) {
        const chord = stoneChord(role.name, key);
        const where = `${role.name} in ${key}: ${chord.notes.join(' ')}`;
        expect(chord.notes, where).toHaveLength(8);
        const root = (pitchClass(key) + role.degree) % 12;
        expect(pitchClass(chord.notes[0]), where).toBe(root);
        expect(pitchClass(chord.name.match(/^[A-G][#b]?/)![0]), where).toBe(root);
        const distinct = new Set(chord.notes.map(pitchClass)).size;
        expect(distinct, where).toBeGreaterThanOrEqual(4);
        expect(distinct, where).toBeLessThanOrEqual(6);
        expect(accidentals(chord.notes).size, where).toBeLessThanOrEqual(1);
      }
    }
  });

  it('holds each role’s own third, and V7 its seventh', () => {
    const third = { major: 4, major7: 4, dominant7: 4, minor7: 3, sus: 5 } as const;
    for (const role of ROLES) {
      for (const key of KEYS) {
        const chord = stoneChord(role.name, key);
        const root = pitchClass(chord.notes[0]);
        const pcs = chord.notes.map(pitchClass);
        expect(pcs, `${role.name} in ${key}`).toContain((root + third[role.quality]) % 12);
      }
    }
    expect(stoneChord('V7', 'C').notes).toContain('F');
    expect(stoneChord('bVI', 'C').notes).toContain('G');
  });

  it('names a chord by its root, spelt by the key’s side, and its quality', () => {
    expect(stoneChord('I', 'Eb').name).toBe('Eb');
    expect(stoneChord('vi7', 'C').name).toBe('Am7');
    expect(stoneChord('V7', 'D').name).toBe('A7');
    expect(stoneChord('Isus', 'G').name).toBe('Gsus');
    expect(stoneChord('bVI', 'C').name).toBe('Abmaj7');
    expect(stoneChord('bVII', 'A').name).toBe('G');
    expect(stoneChord('bV7', 'C').name).toBe('Gb7');
    expect(stoneChord('III7', 'C').name).toBe('E7');
    expect(stoneChord('III7', 'A').name).toBe('C#7');
  });

  it('builds the tritone substitution as II7 on its root, and the secondary dominant with its flat nine last', () => {
    expect(stoneChord('bV7', 'C').notes).toEqual(['Gb', 'Db', 'Bb', 'E', 'Ab', 'Gb', 'Bb', 'Db']);
    // III7's row is a flat nine for now (Crawford, Gate R2): root, fifth, third, seventh, root, third, fifth, ♭9.
    expect(stoneChord('III7', 'C').notes).toEqual(['E', 'B', 'Ab', 'D', 'E', 'Ab', 'B', 'F']);
    expect(stoneChord('III7', 'G').notes).toEqual(['B', 'F#', 'D#', 'A', 'B', 'D#', 'F#', 'C']);
  });

  it('names the move it came from, and the row it was cut from', () => {
    const before = stoneChord('vi7', 'C');
    expect(stoneChord('IV', 'C', before).from).toBe('vi7 → IV · row 4 transposed +10');
    expect(stoneChord('bIII', 'C').from).toBe('first pick · row 9 transposed +2');
    expect(stoneChord('iii7', 'D').from).toBe('first pick · row iii7 transposed +2');
  });
});
