import { describe, expect, it } from 'vitest';

import { CAST_ROWS, MAP_ROWS, OPENER, PROGRESSIONS, SHAPES } from './songTables';
import { CHORD_ROW_COUNT } from '../engine/harmonySystem';
import type { SectionType, SongShape } from '../types/song';

// The song form's tables are whole (docs/specs/SONG_FORM.md §1.3, §1.5, §1.7): every row a progression names is in
// the chord table, every section a shape plays has a progression and a cast, and every borrower lands on a section
// with players of its own.

const SECTION_TYPES: readonly SectionType[] = [
  'intro',
  'verseIntro',
  'verse',
  'verseOutro',
  'chorusIntro',
  'chorus',
  'chorusOutro',
  'bridge',
  'outro',
];

const ALL_SHAPES: readonly SongShape[] = [OPENER, ...SHAPES];

/** The four small section types, which only a connector plays (docs/specs/CHORD_GRAMMAR.md §1.7). */
const SMALL_TYPES: readonly SectionType[] = ['verseIntro', 'verseOutro', 'chorusIntro', 'chorusOutro'];

describe('PROGRESSIONS', () => {
  it('holds at least one progression, each with an id of its own', () => {
    expect(PROGRESSIONS.length).toBeGreaterThan(0);
    const ids = PROGRESSIONS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).not.toBe('');
  });

  it('names only whole rows of the chord table, from 0 to CHORD_ROW_COUNT - 1', () => {
    for (const p of PROGRESSIONS) {
      expect(p.chords.length, p.id).toBeGreaterThan(0);
      for (const row of p.chords) {
        expect(Number.isInteger(row), `${p.id} row ${row}`).toBe(true);
        expect(row, p.id).toBeGreaterThanOrEqual(0);
        expect(row, p.id).toBeLessThan(CHORD_ROW_COUNT);
      }
    }
  });

  it('tags each progression with at least one section type, each a real one', () => {
    for (const p of PROGRESSIONS) {
      expect(p.sections.length, p.id).toBeGreaterThan(0);
      for (const type of p.sections) expect(SECTION_TYPES, p.id).toContain(type);
    }
  });

  it('has a progression tagged for every section type a shape plays', () => {
    for (const shape of ALL_SHAPES) {
      for (const type of shape.sections) {
        expect(
          PROGRESSIONS.some((p) => p.sections.includes(type)),
          `${shape.id}: ${type}`,
        ).toBe(true);
      }
    }
  });

  it.each(['verse', 'chorus', 'bridge'] as const)('has at least two progressions for a %s, so songs can differ', (type) => {
    expect(PROGRESSIONS.filter((p) => p.sections.includes(type)).length).toBeGreaterThanOrEqual(2);
  });

  // The catalogue, Task 7 (docs/specs/THE_CATALOGUE.md §1.5, §5.1): a song's verse, chorus and bridge take different
  // progressions, a chorus or a bridge stepping on past one the song already has, so the tags must always leave one.
  it('has a bridge other than both for every verse and every chorus other than it', () => {
    const tagged = (type: SectionType) => PROGRESSIONS.filter((p) => p.sections.includes(type)).map((p) => p.id);
    let pairs = 0;
    for (const verse of tagged('verse')) {
      for (const chorus of tagged('chorus')) {
        if (chorus === verse) continue;
        pairs++;
        expect(tagged('bridge').some((bridge) => bridge !== verse && bridge !== chorus), `${verse} + ${chorus}`).toBe(true);
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });
});

describe('OPENER and SHAPES', () => {
  it('has the opener and three shapes, each id its own', () => {
    expect(SHAPES).toHaveLength(3);
    const ids = ALL_SHAPES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('starts the opener on its intro (Q2)', () => {
    expect(OPENER.sections[0]).toBe('intro');
  });

  it('plays only real section types, and every shape has a section', () => {
    for (const shape of ALL_SHAPES) {
      expect(shape.sections.length, shape.id).toBeGreaterThan(0);
      for (const type of shape.sections) expect(SECTION_TYPES, shape.id).toContain(type);
    }
  });

  // The chord grammar, Task 12 (docs/specs/CHORD_GRAMMAR.md §1.7): the four small section types are connectors,
  // written at a join only as needed, so no shape plays one.
  it('holds no small section type in any shape, the opener included', () => {
    for (const shape of ALL_SHAPES) {
      for (const type of SMALL_TYPES) expect(shape.sections, `${shape.id}: ${type}`).not.toContain(type);
    }
  });

  it('keeps the ids of the opener and the three shapes', () => {
    expect(ALL_SHAPES.map((s) => s.id)).toEqual(['opener', 'two-verses', 'bridge', 'back-to-verse']);
  });

  it('gives every type a shape plays a cast row with players of its own and a map row', () => {
    for (const shape of ALL_SHAPES) {
      for (const type of shape.sections) {
        expect('out' in CAST_ROWS[type], `${shape.id}: ${type}`).toBe(type !== 'outro');
        expect(MAP_ROWS[type], `${shape.id}: ${type}`).toBeDefined();
      }
    }
  });
});

describe('CAST_ROWS', () => {
  it('has a row for each of the nine section types and for nothing else', () => {
    expect(Object.keys(CAST_ROWS).sort()).toEqual([...SECTION_TYPES].sort());
  });

  // A connector is laid as a small section was (docs/specs/CHORD_GRAMMAR.md §1.7): it borrows its neighbour's
  // players, the outros the section before and the intros the section after.
  it('has each small section type borrow: the intros the next, the outros the one before', () => {
    expect(CAST_ROWS.verseIntro).toEqual({ borrows: 'next' });
    expect(CAST_ROWS.chorusIntro).toEqual({ borrows: 'next' });
    expect(CAST_ROWS.verseOutro).toEqual({ borrows: 'before' });
    expect(CAST_ROWS.chorusOutro).toEqual({ borrows: 'before' });
  });

  it('gives a row of its own at least one group, each a real one', () => {
    for (const type of SECTION_TYPES) {
      const row = CAST_ROWS[type];
      if ('out' in row) {
        expect(row.out.length, type).toBeGreaterThan(0);
        for (const role of row.out) expect(['verse', 'chorus', 'bridge', 'elsewhere'], type).toContain(role);
      } else {
        expect(['next', 'before'], type).toContain(row.borrows);
      }
    }
  });

  it.each(ALL_SHAPES.map((s) => [s.id, s] as const))(
    'in %s no next borrower is last, no before borrower is first, and every chain of borrowers ends on players of its own',
    (_id, shape) => {
      const last = shape.sections.length - 1;
      shape.sections.forEach((type, start) => {
        // Follow the borrows from `start`; a chain longer than the shape is a cycle.
        let at = start;
        for (let hops = 0; hops <= shape.sections.length; hops += 1) {
          const row = CAST_ROWS[shape.sections[at]];
          if ('out' in row) return;
          if (row.borrows === 'next') expect(at, `${type} at ${start} borrows past the end`).toBeLessThan(last);
          else expect(at, `${type} at ${start} borrows before the start`).toBeGreaterThan(0);
          at += row.borrows === 'next' ? 1 : -1;
        }
        expect.fail(`${shape.id}: the borrowers from ${start} never reach a section with players of its own`);
      });
    },
  );
});
