// ========================================
// IMPORTS
// ========================================
import { BEATS_PER_MEASURE, HOLD_FAST_FROM_BPM, HOLD_SLOW_BELOW_BPM, TUNE_SLOTS_PER_CHORD } from '../../constants';
import { cellNotes } from '../tuneCells';
import { TUNE_CELLS } from '../tuneTables';
import type { TuneCellName } from '../tuneTables';
import type { BandTable, PickBand, RangeBand, SendBand } from './bandKeys';
import type { OctaveRegisterId } from '../octaveRegisters';

// ========================================
// TYPES
// ========================================

/** The three keys a singer's draw is narrowed on (docs/specs/THE_SINGER.md §1.9): the attack, its shaped twin and the
 *  octave register's pick. A table of any of them is narrowed, so the Envelope table and the Voice table both read. */
export type SingerDrawBands = Pick<BandTable, 'robot.attack' | 'robot.shapedAttack' | 'robot.octaveRegister'>;

// ========================================
// THE SINGER BAND
// ========================================

/** A hold's stretch of tempo: a chord holds `hold` bars from `from` up to, not including, `to` (songForm.ts's holdFor,
 *  read from the same two constants; this file imports nothing from the engine, as songForm.ts imports the band tables). */
const HOLDS = [
  { from: 0, to: HOLD_SLOW_BELOW_BPM, hold: 1 },
  { from: HOLD_SLOW_BELOW_BPM, to: HOLD_FAST_FROM_BPM, hold: 2 },
  { from: HOLD_FAST_FROM_BPM, to: Infinity, hold: 4 },
] as const;

/** The tune's shortest note in slots (spec §1.9), read off every cell of the table, whatever style may draw it: the
 *  longest attack that still reaches its peak. */
const SHORTEST_NOTE_SLOTS = Math.min(
  ...(Object.keys(TUNE_CELLS) as TuneCellName[]).flatMap((cell) => cellNotes(cell).map((note) => note.slots))
);

/** Seconds a slot lasts at `bpm` over a hold of `hold` bars: a chord is `hold` measures and a slot a sixteenth of it
 *  (15 × hold ÷ bpm, §1.3). */
function slotSeconds(hold: number, bpm: number): number {
  return (BEATS_PER_MEASURE * 60 * hold) / (TUNE_SLOTS_PER_CHORD * bpm);
}

/**
 * The longest attack a singer may draw under the tempo band `bpm` (spec §1.9): the tune's shortest note, two slots, at
 * the band's shortest slot, so the note reaches its peak whatever tempo the band gives. A slot is shortest at the top of
 * a hold's stretch of the band, so each stretch the band touches is read at its top: the band's own top, or just under
 * the edge where the band crosses one (a top at the edge crosses it; a bottom at the edge does not). Under Classic
 * (40 to 100 BPM) that is 0.1875 s just under 80, and the cap is 0.375 s. Pure.
 */
export function singerAttackCap(bpm: RangeBand): number {
  let shortest = Infinity;
  for (const { from, to, hold } of HOLDS) {
    if (bpm.min < to && bpm.max >= from) shortest = Math.min(shortest, slotSeconds(hold, Math.min(bpm.max, to)));
  }
  return SHORTEST_NOTE_SLOTS * shortest;
}

/** A band held under `cap`: as it stands when it is already under, its bottom kept and the cap its top where it
 *  crosses, and the cap alone where its bottom is over it. The singer wins, the reverse of the founder rule. */
function cappedAt<B extends RangeBand | SendBand>(band: B, cap: number): B {
  if (band.max <= cap) return band;
  return { ...band, min: Math.min(band.min, cap), max: cap };
}

/** A register pick without the bass: its weight 0, the others as they were; low alone where bass was all it weighed. */
function withoutBass(pick: PickBand<OctaveRegisterId>): PickBand<OctaveRegisterId> {
  if (pick.weights.bass === 0) return pick;
  const { low, mid, high, treble } = pick.weights;
  const rest = low + mid + high + treble;
  return { weights: { bass: 0, low: rest > 0 ? low : 1, mid, high, treble } };
}

/**
 * `bands` with the attack bands held under the cap of the tempo band `bpm` and the bass register never picked (spec
 * §1.9, A13 and A14): `robot.attack` and `robot.shapedAttack` through cappedAt, `robot.octaveRegister` through
 * withoutBass. A table that holds only some of the three keys has those narrowed; every other key passes through as the
 * same object, so a whole band table comes back whole (the deal's) and an Envelope or Voice table as it came (spawn's).
 * The tempo band is handed in, since an Envelope table holds none. Pure.
 */
export function singerBands<T extends Partial<SingerDrawBands>>(bands: T, bpm: RangeBand): T {
  const cap = singerAttackCap(bpm);
  const narrowed: Partial<SingerDrawBands> = {};
  const attack = bands['robot.attack'];
  if (attack) narrowed['robot.attack'] = cappedAt(attack, cap);
  const shapedAttack = bands['robot.shapedAttack'];
  if (shapedAttack) narrowed['robot.shapedAttack'] = cappedAt(shapedAttack, cap);
  const register = bands['robot.octaveRegister'];
  if (register) narrowed['robot.octaveRegister'] = withoutBass(register);
  return { ...bands, ...narrowed };
}
