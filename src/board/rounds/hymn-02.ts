// ========================================
// ROUND 2 FOR HYMN (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4, §5.2; plan Task 22)
// ========================================
// Written from Crawford's words at Gate 2 (2026-12-23), not from an export: none was made. What he said of round 1 on
// Kryndara's song 1: the eight differ audibly; the one tune he did not like was the verse's candidate 2, "the
// unsyncopated quarter notes that just did steps ... it's almost ONLY walks on down beats", and "i don't mind walks".
// That tune paired two on-beat-only cells (`walk`, `short-short-long`) in A and B and stepped about 73% of the time.
//
// The rhythm half of that is not a round's to fix: his ruling puts "an idea's two cells include at least one with a note
// off the beat" in phase 3 as tune-maker code (docs/ideas/audio-overhaul/03-tune-styles.md), and a round can only
// replace the cell list whole. The step half is the one part a round can reach, so round 2 moves the moves and nothing
// else: it asks whether fewer steps, on the same cells, are heard as less plain. Every other dial keeps round 1's
// centre and range, since no mark rests on any of them; with no marks there is nothing to narrow around.
//
// Candidate 1 is the centre, so it is no longer the chorus tune a world plays today: its moves are this round's. Hymn's
// record in TUNE_STYLES does not change (intent, Q1).
import type { BoardRound } from '../boardRound';

export const HYMN_02 = {
  style: 'hymn',
  round: 2,
  dials: {
    // As round 1: no mark rests on it.
    startOdds: { centre: [0.5, 0.35, 0.15], range: { spread: 0.15 } },
    // Moved: 0.05 off each step onto each skip (steps 0.7 to 0.6, skips 0.2 to 0.3), the spread narrowed 0.15 to 0.1.
    // Rests on: the one tune he binned, verse #2, stepped 73% of the time beside on-beat-only cells. With the centre at
    // 0.6 and the narrower spread, a draw at round 1's step-heavy end is rarer.
    moveOdds: { centre: [0.3, 0.1, 0.3, 0.15, 0.15], range: { spread: 0.1 } },
    // As round 1: no mark rests on it.
    kindOdds: { centre: [0.35, 0.15, 0.25, 0.25], range: { spread: 0.15 } },
    // As round 1: no mark rests on it.
    leapOdds: { centre: { fourth: 0.8 }, range: { fourth: { min: 0.4, max: 1 } } },
    // As round 1: no mark rests on it.
    againSameOdds: { centre: 0.5, range: { min: 0.1, max: 0.9 } },
    // As round 1: no mark rests on it.
    varyOdds: { centre: { last: 0.5 }, range: { last: { min: 0.1, max: 0.9 } } },
    // As round 1: no mark rests on it.
    bSwapOdds: { centre: 0.4, range: { min: 0.1, max: 0.7 } },
    // As round 1: no mark rests on it. Its three numbers hold together at every end, as round 1's comment shows.
    window: {
      centre: { behind: 4, ahead: 15 },
      range: { behind: { min: 3, max: 7 }, ahead: { min: 13, max: 19 } },
    },
    // As round 1: no mark rests on it.
    aHeadroom: { centre: 2, range: { min: 1, max: 3 } },
    // As round 1: no mark rests on it.
    spanMin: { centre: 5, range: { min: 3, max: 7 } },
  },
} as const satisfies BoardRound;
