// ========================================
// WHAT A TUNE DID (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.5; plan Task 15)
// ========================================
// A candidate's tune read as plain data for the board's row and its export, from the tune sweep's own readers (tuneRow
// and readIdea) and nothing else: no sweep check, no style looked up here. Pure; no React, no store.
import { readIdea, tuneRow } from '../systems/tuneSweep';
import type {
  IdeaReading,
  LandingTone,
  TuneSweepIdea,
  TuneSweepNote,
  TuneSweepTune,
} from '../systems/tuneSweep';
import type { TuneSection } from '../engine/tuneBars';
import type { IdeaCells, Tune, TuneKind } from '../engine/tuneMaker';
import type { TuneType } from '../engine/songSingers';
import type { TuneFamily } from '../data/tuneTables';

/** What one idea did: its two cells and its kind; its moves by size, the heard leap, the shift, an `again` idea's start
 *  and the variation's kind (readIdea's, each absent where the idea has no such place); its span in semitones, its
 *  lowest and highest note and where the highest falls (`peak`, its chord and first slot, the first where two tie, its
 *  landings counted); both landings' tones; `flat`, `low`, `redraws` and `swap` where the row has them; and each
 *  chord's name and eight positions, for the rhythm strip. */
export interface TuneIdeaReading extends IdeaReading {
  cells: IdeaCells;
  kind: TuneKind;
  span: number;
  lowest: string;
  highest: string;
  peak: { chord: number; slot: number };
  landings: { home: LandingTone; air: LandingTone };
  flat?: true;
  low?: true;
  redraws?: number;
  swap?: true;
  chords: TuneSweepIdea['chords'];
}

/** What a tune did: its family and both ideas. Plain JSON. */
export interface TuneReading {
  family: TuneFamily;
  A: TuneIdeaReading;
  B: TuneIdeaReading;
}

/** The first of `idea`'s highest notes, its body then its home landing then its air landing (tuneRow's own order). */
function peakOf(idea: TuneSweepIdea): TuneSweepNote {
  const sounded = [...idea.notes, idea.landings.home, idea.landings.air];
  return sounded.reduce((a, b) => (b.height > a.height ? b : a));
}

/** Idea `letter` of `row`, read. */
function ideaReading(row: TuneSweepTune, letter: 'A' | 'B'): TuneIdeaReading {
  const idea = row.ideas[letter];
  const peak = peakOf(idea);
  return {
    cells: { ...idea.cells },
    kind: idea.kind,
    ...readIdea(row, letter),
    span: idea.span,
    lowest: idea.lowest,
    highest: idea.highest,
    peak: { chord: peak.chord, slot: peak.slot },
    landings: { home: idea.landings.home.tone, air: idea.landings.air.tone },
    ...(idea.flat ? { flat: true as const } : {}),
    ...(idea.low ? { low: true as const } : {}),
    ...(idea.redraws !== undefined ? { redraws: idea.redraws } : {}),
    ...(idea.swap ? { swap: true as const } : {}),
    chords: idea.chords,
  };
}

/** What `tune`, the tune of `type`, did on `section` (tuneRow's section: the type's written progression and its built
 *  chords). Notes are named as tuneRow names them, A's first note in octave 4. */
export function tuneReading(type: TuneType, tune: Tune, section: TuneSection): TuneReading {
  const row = tuneRow(type, tune, section);
  return { family: row.family, A: ideaReading(row, 'A'), B: ideaReading(row, 'B') };
}
