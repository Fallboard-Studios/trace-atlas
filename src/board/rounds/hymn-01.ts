// ========================================
// ROUND 1 FOR HYMN (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4; plan Task 14)
// ========================================
// Kept when round 2 is written: an export names the round its marks were made on. Centred on TUNE_STYLES.hymn, value
// for value, so candidate 1 is the chorus tune the world plays today. It moves the seven sets of odds and three
// numbers, `window`, `aHeadroom` and `spanMin`; not `leapSteps`, `halfCloseSlots` or `landingSlots`, which other code
// reads as structure (§7.1, Q2). It gives no cells or families of its own, so each tune draws from Hymn's lists.
//
// Every range is Claude's first cut, wide on purpose so the eight differ audibly (§7.2); the first export tunes them.
// The window's three numbers hold together at every end: `ahead`'s low less `aHeadroom`'s high leaves the 10 semitones
// a fifth's leap and a step take (13 - 3), and `behind`'s low holds `aHeadroom`'s high (3 against 3).
import type { BoardRound } from '../boardRound';

export const HYMN_01 = {
  style: 'hymn',
  round: 1,
  dials: {
    // Claude's first cut: each first note's weight 0.15 either way, so the root can drop out or rise to a third.
    startOdds: { centre: [0.5, 0.35, 0.15], range: { spread: 0.15 } },
    // Claude's first cut: each move's weight 0.15 either way, from a figure all steps to one of skips and repeats.
    moveOdds: { centre: [0.35, 0.1, 0.35, 0.1, 0.1], range: { spread: 0.15 } },
    // Claude's first cut: each kind's weight 0.15 either way, so moved down can drop out or rise to the others.
    kindOdds: { centre: [0.35, 0.15, 0.25, 0.25], range: { spread: 0.15 } },
    // Claude's first cut: a moved idea's fourth from under half the time to every time.
    leapOdds: { centre: { fourth: 0.8 }, range: { fourth: { min: 0.4, max: 1 } } },
    // Claude's first cut: an idea played again starting on the same note from seldom to nearly always.
    againSameOdds: { centre: 0.5, range: { min: 0.1, max: 0.9 } },
    // Claude's first cut: the variation on the last note from seldom to nearly always.
    varyOdds: { centre: { last: 0.5 }, range: { last: { min: 0.1, max: 0.9 } } },
    // Claude's first cut: B the swap from seldom to most of the time.
    bSwapOdds: { centre: 0.4, range: { min: 0.1, max: 0.7 } },
    // Claude's first cut: the window from 16 semitones to 26, each side moved apart (Hymn's 4 and 15, nineteen in all).
    window: {
      centre: { behind: 4, ahead: 15 },
      range: { behind: { min: 3, max: 7 }, ahead: { min: 13, max: 19 } },
    },
    // Claude's first cut: A's room under the window's top from one semitone to three.
    aHeadroom: { centre: 2, range: { min: 1, max: 3 } },
    // Claude's first cut: a flat idea's line from three semitones to seven, so few or many ideas are drawn again.
    spanMin: { centre: 5, range: { min: 3, max: 7 } },
  },
} as const satisfies BoardRound;
