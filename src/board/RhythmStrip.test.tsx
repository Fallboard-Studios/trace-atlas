import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RhythmStrip } from './RhythmStrip';
import { BOARD_WORDS, type StripKind } from './boardWords';
import type { TunePosition } from '../systems/tuneSweep';

/** A chord's eight positions from their kinds, a start named E4. */
const positionsOf = (kinds: readonly StripKind[]): TunePosition[] =>
  kinds.map((kind) => (kind === 'note' ? { kind, note: 'E4' } : { kind }));

const FIRST: StripKind[] = ['note', 'held', 'held', 'note', 'note', 'held', 'rest', 'rest'];
const SECOND: StripKind[] = ['note', 'note', 'held', 'held', 'held', 'held', 'held', 'rest'];
const CHORDS = [
  { name: 'Am', positions: positionsOf(FIRST) },
  { name: 'F', positions: positionsOf(SECOND) },
];

/** The kind each drawn position shows by its class, group by group. */
const drawnKinds = (strip: HTMLElement): string[][] =>
  [...strip.querySelectorAll('.rhythm-strip-chord')].map((group) =>
    [...group.querySelectorAll('.rhythm-strip-position')].map(
      (position) =>
        ['note', 'held', 'rest'].find((kind) =>
          position.classList.contains(`rhythm-strip-${kind}`)
        ) ?? 'none'
    )
  );

describe('RhythmStrip', () => {
  it('draws every chord of the idea as a group of eight positions', () => {
    render(<RhythmStrip idea="A" chords={CHORDS} />);
    const groups = drawnKinds(screen.getByRole('img'));
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.length)).toEqual([8, 8]);
  });

  it('draws the starts, helds and rests by class, in the given order', () => {
    render(<RhythmStrip idea="A" chords={CHORDS} />);
    expect(drawnKinds(screen.getByRole('img'))).toEqual([FIRST, SECOND]);
  });

  it('gives a start, a held position and a rest each its own glyph, so shape tells them apart, not colour', () => {
    render(<RhythmStrip idea="A" chords={CHORDS} />);
    const groups = [...screen.getByRole('img').querySelectorAll('.rhythm-strip-chord')];
    const glyphs = [...groups[0].querySelectorAll('.rhythm-strip-position')].map(
      (p) => p.textContent
    );
    expect(glyphs).toEqual(FIRST.map((kind) => BOARD_WORDS.strip.glyphs[kind]));
    expect(new Set(Object.values(BOARD_WORDS.strip.glyphs)).size).toBe(3);
  });

  it('has one accessible name that says the pattern, chord by chord', () => {
    render(<RhythmStrip idea="B" chords={CHORDS} />);
    const expected = BOARD_WORDS.strip.label('B', [
      { name: 'Am', kinds: FIRST },
      { name: 'F', kinds: SECOND },
    ]);
    expect(screen.getByRole('img', { name: expected })).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('says the pattern position by position, in order, in its name', () => {
    const kinds: StripKind[] = ['note', 'held', 'rest', 'rest', 'note', 'held', 'held', 'rest'];
    render(<RhythmStrip idea="A" chords={[{ name: 'C', positions: positionsOf(kinds) }]} />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'A\u2019s rhythm: C, start held rest rest start held held rest'
    );
  });
});
