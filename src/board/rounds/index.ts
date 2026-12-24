// ========================================
// THE ROUNDS (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4; plan Task 14)
// ========================================
// Every round file, in the order they were written; each kept when the next lands.
import type { BoardRound } from '../boardRound';
import type { SongCharacter } from '../../types/song';
import { HYMN_01 } from './hymn-01';
import { HYMN_02 } from './hymn-02';

/** The rounds in order (§1.4). */
export const ROUNDS: readonly BoardRound[] = [HYMN_01, HYMN_02];

/** The round of `style` in `rounds` with the highest number, wherever it sits in the list. A style with no round is
 *  an error. */
export function newestOf(rounds: readonly BoardRound[], style: SongCharacter): BoardRound {
  const own = rounds.filter((round) => round.style === style);
  if (own.length === 0) throw new Error(`no round for the style ${style}`);
  return own.reduce((newest, round) => (round.round > newest.round ? round : newest));
}

/** The newest round of `style` in ROUNDS (newestOf). */
export function newestRound(style: SongCharacter): BoardRound {
  return newestOf(ROUNDS, style);
}
