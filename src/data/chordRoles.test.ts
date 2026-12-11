import { describe, expect, it } from 'vitest';

import { BRIDGE_NOTES, KEYS, ROLES, roleOf } from './chordRoles';
import type { DrawnType, Role } from './chordRoles';

// The roles table is whole (docs/specs/CHORD_GRAMMAR.md §1.4, §5.1). The rows are a first cut (spec §7.1); these cases
// hold what every table must, run on the live table, so a struck or added row is checked as it lands.

const DRAWN_TYPES: readonly DrawnType[] = ['intro', 'verse', 'chorus', 'bridge', 'outro'];

/** The roles `from` reaches in at most `moves` moves along the table's `next` lists. */
function reachedFrom(from: Role, moves: number): Set<string> {
  const reached = new Set<string>([from.name]);
  let edge = [from.name];
  for (let m = 0; m < moves; m++) {
    const next: string[] = [];
    for (const name of edge) {
      for (const to of ROLES.find((r) => r.name === name)?.next ?? []) {
        if (!reached.has(to)) {
          reached.add(to);
          next.push(to);
        }
      }
    }
    edge = next;
  }
  return reached;
}

describe('ROLES', () => {
  it('holds rows, each named once', () => {
    expect(ROLES.length).toBeGreaterThan(0);
    const names = ROLES.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).not.toBe('');
  });

  it('names a role in every next list and in every bridge-note key, each bridge key a move the table allows', () => {
    const names = new Set(ROLES.map((r) => r.name));
    for (const role of ROLES) for (const to of role.next) expect(names, `${role.name} → ${to}`).toContain(to);
    const keys = Object.keys(BRIDGE_NOTES);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const [from, to] = key.split('>');
      expect(names, key).toContain(from);
      expect(names, key).toContain(to);
      expect(roleOf(from)?.next, key).toContain(to);
      expect(BRIDGE_NOTES[key as keyof typeof BRIDGE_NOTES].length, key).toBeGreaterThan(0);
    }
  });

  it('lists no role as its own next', () => {
    for (const role of ROLES) expect(role.next, role.name).not.toContain(role.name);
  });

  it('reaches every role from every other within three moves, so a connector search can always finish', () => {
    for (const role of ROLES) {
      const reached = reachedFrom(role, 3);
      for (const other of ROLES) expect(reached.has(other.name), `${role.name} → ${other.name}`).toBe(true);
    }
  });

  it('lets a low-band walk start and move in every drawn section type', () => {
    for (const type of DRAWN_TYPES) {
      const low = ROLES.filter((r) => r.sections.includes(type) && r.distance <= 1);
      expect(low.length, type).toBeGreaterThan(0);
      const lowNames = new Set(low.map((r) => r.name));
      expect(
        low.some((r) => r.next.some((to) => lowNames.has(to))),
        type,
      ).toBe(true);
    }
  });

  it('marks five roles that may end a song, I among them', () => {
    const ends = ROLES.filter((r) => r.ends).map((r) => r.name);
    expect(ends).toHaveLength(5);
    expect(ends).toContain('I');
  });

  it('keeps every degree inside the octave and no two roles on one degree and quality as the walk hears it', () => {
    const seen = new Set<string>();
    for (const role of ROLES) {
      expect(Number.isInteger(role.degree), role.name).toBe(true);
      expect(role.degree, role.name).toBeGreaterThanOrEqual(0);
      expect(role.degree, role.name).toBeLessThanOrEqual(11);
      // A dominant 7 flat 9 is heard as a dominant 7 (chordWalk.ts heardAs; Task 31).
      const id = `${role.degree}:${role.quality === 'dominant7b9' ? 'dominant7' : role.quality}`;
      expect(seen.has(id), role.name).toBe(false);
      seen.add(id);
    }
  });

  it('tags every role for at least one drawn section type and gives it a distance of 0 to 3', () => {
    for (const role of ROLES) {
      expect(role.sections.length, role.name).toBeGreaterThan(0);
      for (const type of role.sections) expect(DRAWN_TYPES, role.name).toContain(type);
      expect([0, 1, 2, 3], role.name).toContain(role.distance);
    }
  });
});

describe('KEYS', () => {
  it('holds the twelve major keys, rising from C, none named with a sharp', () => {
    expect(KEYS).toEqual(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']);
    for (const key of KEYS) expect(key).not.toContain('#');
  });
});

describe('roleOf', () => {
  it('reads a row by name', () => {
    expect(roleOf('ii7')).toBe(ROLES.find((r) => r.name === 'ii7'));
    expect(roleOf('ii7')?.degree).toBe(2);
  });

  it('is undefined for a name the table lacks, an inherited property name included', () => {
    expect(roleOf('ix')).toBeUndefined();
    expect(roleOf('')).toBeUndefined();
    expect(roleOf('constructor')).toBeUndefined();
    expect(roleOf('toString')).toBeUndefined();
  });
});
