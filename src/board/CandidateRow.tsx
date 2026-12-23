// ========================================
// IMPORTS
// ========================================
import type { BoardCandidate, DialName, DialValue } from './boardRound';
import type { Mark } from './boardMarks';
import type { TuneReading } from './tuneReading';
import { BOARD_WORDS } from './boardWords';
import { RhythmStrip } from './RhythmStrip';
import './CandidateRow.css';

// ========================================
// HELPERS
// ========================================

/** The marks in the order their buttons stand. */
const MARK_ORDER: readonly Mark[] = ['keep', 'bin', 'love'];

/** `value` of `dial` as the board says it (boardWords.ts). */
function sayDial(dial: DialName, value: DialValue): string {
  return (BOARD_WORDS.dials[dial].say as (v: DialValue) => string)(value);
}

// ========================================
// COMPONENT
// ========================================

export interface CandidateRowProps {
  /** The candidate the row shows (candidatesOf's). */
  readonly candidate: BoardCandidate;
  /** The centre's values of the dials the round moves, shown beside this candidate's. */
  readonly centreDials: BoardCandidate['dials'];
  /** What the candidate's tune did (tuneReading's); none when no tune was written for it. */
  readonly reading?: TuneReading;
  /** The row's mark, if it has one. */
  readonly mark?: Mark;
  /** The row's note, empty when it has none. */
  readonly note: string;
  /** Whether this candidate is the one playing. */
  readonly playing: boolean;
  /** A mark button pressed, with its mark (the board clears a mark pressed again). */
  readonly onMark: (mark: Mark) => void;
  /** The note box typed in, with its whole text. */
  readonly onNote: (note: string) => void;
  /** Play pressed. */
  readonly onPlay: () => void;
}

/**
 * One candidate's row (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7, §1.4; plan Task 19): its number, the centre
 * named as such; Play, disabled where the candidate has a fault, and whether it is playing; each dial the round moves
 * with this candidate's value in words and the centre's beside it (none beside on the centre's own row); the family
 * and, for A and B, the cells its tune drew, `flat`, `low`, the redraws and B's swap where kept so (the plan's guard on a
 * style the maker writes badly from), and the rhythm strip; its
 * faults; the three marks, the pressed one by `aria-pressed`; and the note box. Stateless: props in, callbacks out; no
 * store, no engine. Every word from boardWords.ts; every control a native button or input, so a keyboard reaches it.
 */
export function CandidateRow({
  candidate,
  centreDials,
  reading,
  mark,
  note,
  playing,
  onMark,
  onNote,
  onPlay,
}: CandidateRowProps) {
  const words = BOARD_WORDS.row;
  const dials = Object.keys(candidate.dials) as DialName[];
  const faulty = candidate.faults.length > 0;

  return (
    <section
      className={`candidate-row${playing ? ' candidate-row-playing' : ''}`}
      aria-label={words.candidate(candidate.number)}
    >
      <div className="candidate-row-head">
        <h2 className="candidate-row-number">
          {words.candidate(candidate.number)}
          {candidate.centre && <span className="candidate-row-centre-name"> {words.centre}</span>}
        </h2>
        <button type="button" className="candidate-row-play" disabled={faulty} onClick={onPlay}>
          {BOARD_WORDS.buttons.play}
        </button>
        {playing && <span className="candidate-row-status">{words.playing}</span>}
      </div>

      <ul className="candidate-row-dials">
        {dials.map((dial) => (
          <li className="candidate-row-dial" key={dial}>
            <span className="candidate-row-dial-name">{BOARD_WORDS.dials[dial].name}</span>{' '}
            <span className="candidate-row-dial-value">
              {sayDial(dial, candidate.dials[dial]!)}
            </span>
            {!candidate.centre && centreDials[dial] !== undefined && (
              <>
                {' '}
                <span className="candidate-row-dial-centre">
                  {words.centreValue(sayDial(dial, centreDials[dial]))}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>

      {reading ? (
        <div className="candidate-row-reading">
          <p className="candidate-row-family">
            {words.family} <span>{reading.family}</span>
          </p>
          {(['A', 'B'] as const).map((idea) => {
            const read = reading[idea];
            return (
              <div className={`candidate-row-idea candidate-row-idea-${idea}`} key={idea}>
                <span className="candidate-row-idea-name">{words.idea[idea]}</span>{' '}
                <span className="candidate-row-cells">
                  {words.cells(read.cells.busy, read.cells.plain)}
                </span>
                {read.swap && <span className="candidate-row-flag"> {words.swap}</span>}
                {read.flat && <span className="candidate-row-flag"> {words.flat}</span>}
                {read.low && <span className="candidate-row-flag"> {words.low}</span>}
                {read.redraws !== undefined && (
                  <span className="candidate-row-flag"> {words.redraws(read.redraws)}</span>
                )}
                <RhythmStrip idea={idea} chords={read.chords} />
              </div>
            );
          })}
        </div>
      ) : (
        <p className="candidate-row-empty">{BOARD_WORDS.empty.noReading}</p>
      )}

      {faulty && (
        <div className="candidate-row-faults">
          <span>{words.faults}</span>
          <ul>
            {candidate.faults.map((fault, i) => (
              <li key={i}>{fault}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="candidate-row-marks">
        {MARK_ORDER.map((each) => (
          <button
            type="button"
            key={each}
            className="candidate-row-mark"
            aria-pressed={mark === each}
            onClick={() => onMark(each)}
          >
            {BOARD_WORDS.marks[each]}
          </button>
        ))}
      </div>

      <input
        type="text"
        className="candidate-row-note"
        aria-label={words.note(candidate.number)}
        value={note}
        onChange={(event) => onNote(event.target.value)}
      />
    </section>
  );
}
