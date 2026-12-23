// ========================================
// IMPORTS
// ========================================
import type { TuneIdeaReading } from './tuneReading';
import { BOARD_WORDS } from './boardWords';
import './RhythmStrip.css';

// ========================================
// COMPONENT
// ========================================

export interface RhythmStripProps {
  /** The idea the strip draws, for its text alternative. */
  readonly idea: 'A' | 'B';
  /** The idea's chords, each its name and eight positions (tuneReading's, from the sweep's paper). */
  readonly chords: TuneIdeaReading['chords'];
}

/**
 * One idea's rhythm (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.5; plan Task 18): a group a chord, eight
 * positions each, a note's start, a held position and a rest each told apart by its class and its glyph (a shape, not
 * colour alone), and the whole strip one image whose name says the pattern chord by chord. Stateless; every word from
 * boardWords.ts.
 */
export function RhythmStrip({ idea, chords }: RhythmStripProps) {
  const label = BOARD_WORDS.strip.label(
    idea,
    chords.map((chord) => ({
      name: chord.name,
      kinds: chord.positions.map((position) => position.kind),
    }))
  );
  return (
    <div className="rhythm-strip" role="img" aria-label={label}>
      {chords.map((chord, c) => (
        <span className="rhythm-strip-chord" key={c}>
          {chord.positions.map((position, p) => (
            <span className={`rhythm-strip-position rhythm-strip-${position.kind}`} key={p}>
              {BOARD_WORDS.strip.glyphs[position.kind]}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
