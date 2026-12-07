import alea from 'alea';
import { describe, expect, it } from 'vitest';

import { fifthsBetween, keyMove, sharesChord } from './chordWalk';
import { KEY_KEPT_ODDS } from '../constants';
import { KEYS, ROLES } from '../data/chordRoles';
import type { KeyName, Role } from '../data/chordRoles';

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
