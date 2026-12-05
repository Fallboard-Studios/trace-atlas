// ========================================
// THE MELODY JOURNEY: THE CHANGES (docs/specs/MELODY_JOURNEY.md §1.4–§1.8)
// ========================================
// The home melody at a position: busier changes above 0, calmer below it, home at 0. Pure: everything it reads is an
// argument, as composeRobotMelody's is.
import alea from 'alea';
import { ATTACK_REACH_SHARE, DEFAULT_JOURNEY_MAX_INTENSITY, DEFAULT_NOTE_OCTAVE, FULLNESS_AS_WRITTEN } from '../constants';
import { DEFAULT_SUBDIVISIONS } from './melodyGenerator';
import type { MelodyEvent, NoteDuration, Robot } from '../types/Robot';

// ========================================
// LENGTHS
// ========================================

/** Sixteenths per note name. Home events are 16n to 2n; anything a bar or longer is the whole bar, and a thirty-second
 *  (never generated) counts as the one sixteenth it sounds within. */
const NOTE_NAME_SIXTEENTHS: Record<NoteDuration, number> = {
  '32n': 1,
  '16n': 1,
  '8n': 2,
  '4n': 4,
  '2n': 8,
  '1n': 16,
  '2m': 16,
  '4m': 16,
};

/** An event's length in sixteenths (§1.4): its `sixteenths` when present, else its note name's. */
export function eventSixteenths(event: MelodyEvent): number {
  return event.sixteenths ?? NOTE_NAME_SIXTEENTHS[event.length];
}

// ========================================
// THE FLOOR
// ========================================

/** Absorbs float error in the floor's division, so an attack that reaches a whole number of sixteenths exactly is not
 *  rounded up past it. */
const FLOOR_EPSILON = 1e-9;

/**
 * The shortest note development may make, in sixteenths (§1.8): the attack rail's arithmetic (audibleDensityBand), so
 * a slow attack is never split into notes too short for it to climb. `ceil(ATTACK_REACH_SHARE × attack ÷ one
 * sixteenth at bpmTop)`, never below 1. `bpmTop` is the top of the theme's bpm band, handed in by the caller so this
 * module stays free of the loading context.
 */
export function developmentFloor(attackSeconds: number, bpmTop: number): number {
  if (!(attackSeconds > 0) || !(bpmTop > 0)) return 1;
  const sixteenthSeconds = 15 / bpmTop;
  return Math.max(1, Math.ceil((ATTACK_REACH_SHARE * attackSeconds) / sixteenthSeconds - FLOOR_EPSILON));
}

// ========================================
// THE WORKING BAR
// ========================================

/** Which path a robot's changes take (groupPath, HOW_BUSY §1.7): what makes one song's path differ from the next. */
export interface DevelopmentVariation {
  /** The path's key: the robot's company in this world, or the fleet's for a freelancer, so a company's members
   *  share it. */
  key: string;
  /** The song's place in the setlist (songPlace), so a song keeps its path each time it comes round. */
  trip: number;
}

/** What a robot's changes read besides its home melody (§1.8): its floor (developmentFloor), its composition seed,
 *  whose `${seed}:development` stream gives each change's direction, its octave range, which the octave jumps stay
 *  inside (none handed in, no jumps), and the trip it is on (none handed in, the orders as written, every time). */
export interface DevelopmentOptions {
  floor: number;
  seed: number;
  octaveRange?: readonly [number, number];
  variation?: DevelopmentVariation;
}

/**
 * A trip's order draws: where each visiting order starts on this trip. They come from the journey's key and the trip
 * and from nothing of the robot's, so robots that share a journey and a rhythm make the same changes to it. With no
 * variation every draw is 0: the orders as written.
 */
function orderDraws(variation: DevelopmentVariation | undefined): () => number {
  return variation ? alea(`${variation.key}:${variation.trip}:order`) : () => 0;
}

/** A visiting order started `draw` (0 to 1) of the way round it: the same round, another first note. */
function turned<T>(order: T[], draw: number): T[] {
  const r = Math.floor(draw * order.length);
  return r > 0 ? [...order.slice(r), ...order.slice(0, r)] : order;
}

/** One note of the bar as the changes see it. `src` is the home event it came from, or, for a note a change added,
 *  the note it was made from (its slot and octave). `octaveJump` is the octaves an octave jump moved it, 0 for none. */
interface Note {
  src: MelodyEvent;
  id: string;
  start: number;
  len: number;
  pitchStep: number;
  octaveJump: number;
  added: boolean;
}

function homeNotes(home: MelodyEvent[]): Note[] {
  return [...home]
    .sort((a, b) => a.startStep - b.startStep)
    .map((e) => ({ src: e, id: e.id, start: e.startStep, len: eventSixteenths(e), pitchStep: 0, octaveJump: 0, added: false }));
}

/** Sorted by length, then by start (§1.5): the sort fixes the order and changes nothing. */
function byLengthThenStart(a: Note, b: Note): number {
  return a.len - b.len || a.start - b.start;
}

/** A sorted list visited from alternating ends: the first, the last, the second, the second last... */
function fromAlternatingEnds<T>(sorted: T[]): T[] {
  const out: T[] = [];
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo <= hi) {
    out.push(sorted[lo++]);
    if (lo <= hi) out.push(sorted[hi--]);
  }
  return out;
}

/** The longest note name not over `sixteenths`: a placeholder `length` for a note a change added, whose `sixteenths`
 *  is its real length (§1.4). */
function nameAtMost(sixteenths: number): NoteDuration {
  if (sixteenths >= 16) return '1n';
  if (sixteenths >= 8) return '2n';
  if (sixteenths >= 4) return '4n';
  if (sixteenths >= 2) return '8n';
  return '16n';
}

/** The working bar back as events, in start order. A home note no change touched is its own home event (the same
 *  object); a changed one is a new object keeping its id, slot, octave, rest and mark. A note a change added carries
 *  its source's slot and octave and nothing else of it: no rest, mark or pitch lock (A10). A note an octave jump moved
 *  carries the octave it landed in. */
function toEvents(notes: Note[]): MelodyEvent[] {
  return notes.map((n) => {
    const homeLength = n.len === eventSixteenths(n.src);
    if (!n.added && homeLength && n.pitchStep === 0 && n.octaveJump === 0) return n.src;
    const event: MelodyEvent = n.added
      ? { id: n.id, startStep: n.start, length: nameAtMost(n.len), noteIndex: n.src.noteIndex, octave: n.src.octave, sixteenths: n.len }
      : { ...n.src };
    if (!n.added && !homeLength) event.sixteenths = n.len;
    if (n.pitchStep !== 0) event.pitchStep = n.pitchStep;
    if (n.octaveJump !== 0) event.octave = (n.src.octave ?? DEFAULT_NOTE_OCTAVE) + n.octaveJump;
    return event;
  });
}

// ========================================
// CALMER (§1.6)
// ========================================

/** `steps` ties on the home melody. A tie removes a note and the note before it sounds on through to the removed
 *  note's end, any silence between them covered. The candidates are every home note but the bar's first, by length
 *  then start, visited from alternating ends, the round started where the trip's order draw puts it. The floor is the
 *  bar's first note alone. */
function calmer(home: MelodyEvent[], steps: number, variation: DevelopmentVariation | undefined): MelodyEvent[] {
  if (home.length <= 1) return home;
  const notes = homeNotes(home);
  const order = turned(fromAlternatingEnds(notes.slice(1).sort(byLengthThenStart)), orderDraws(variation)());
  const ties = Math.min(steps, order.length);
  for (let k = 0; k < ties; k++) {
    const i = notes.indexOf(order[k]);
    const tied = notes[i];
    const before = notes[i - 1];
    before.len = tied.start + tied.len - before.start;
    notes.splice(i, 1);
  }
  return toEvents(notes);
}

// ========================================
// BUSIER (§1.5)
// ========================================

/** One busy phase: makes change `k` on the bar in the direction `dir` (+1 up, −1 down a palette step) and says so, or
 *  says it has nothing left to do. A phase holds its own progress, so it is built fresh for each call. */
type Phase = (notes: Note[], k: number, dir: number) => boolean;

/** Splits `note` at `t` (§1.5): it keeps `L − t`, and a new `t`-long note starts where it now ends, one palette step
 *  from it, with the id `${note.id}:d${k}`. Only called on a note at least `2t` long. */
function split(notes: Note[], note: Note, t: number, k: number, dir: number): void {
  note.len -= t;
  const added: Note = { src: note.src, id: `${note.id}:d${k}`, start: note.start + note.len, len: t, pitchStep: note.pitchStep + dir, octaveJump: 0, added: true };
  notes.splice(notes.indexOf(note) + 1, 0, added);
}

/** Phase 1, the first pass of splits: the home notes at least `2T` long, by length then start, visited from
 *  alternating ends (the round started at `turn`, a trip's order draw), each split at `T`, until half of them
 *  (rounded up) are split. */
function firstPass(notes: Note[], T: number, turn: number): Phase {
  const order = turned(fromAlternatingEnds(notes.filter((n) => n.len >= 2 * T).sort(byLengthThenStart)), turn);
  const limit = Math.ceil(order.length / 2);
  let i = 0;
  return (bar, k, dir) => {
    if (i >= limit) return false;
    split(bar, order[i++], T, k, dir);
    return true;
  };
}

/** Phase 2, two thresholds: changes alternate between the subdivision `sub` and `T`, the subdivision first, and the
 *  pick between the shortest and the longest note at least twice the change's threshold (pieces made earlier
 *  included), change by change. A threshold with no candidate hands its turn to the other; the phase ends when
 *  neither has one. With `sub` not under `T` (a `T` of 1, or a floor at or above `T`) there is the one threshold.
 *  `first` is 0 as written; a trip's order draw may make it 1, and the alternation then starts on `T` and the longest. */
function twoThresholds(T: number, sub: number, first: 0 | 1): Phase {
  let j: number = first;
  return (bar, k, dir) => {
    const nominal = j % 2 === 0 ? [sub, T] : [T, sub];
    const thresholds = sub < T ? nominal : [T];
    for (const t of thresholds) {
      const candidates = bar.filter((n) => n.len >= 2 * t).sort(byLengthThenStart);
      if (candidates.length === 0) continue;
      split(bar, j % 2 === 0 ? candidates[0] : candidates[candidates.length - 1], t, k, dir);
      j++;
      return true;
    }
    return false;
  };
}

/** Phase 3, the fills: while some gap of silence inside the bar (on written lengths: before the first note, between
 *  two notes, after the last) is at least `fill` long, a change adds one `fill`-long note at the end of the longest gap
 *  (the earliest on a tie), on the slot and octave of the note it leads into and one palette step from it. The gap
 *  after the last note leads into the bar's first note. */
function fills(fill: number): Phase {
  return (bar, k, dir) => {
    let best: { start: number; end: number; into: Note; at: number } | null = null;
    for (let i = 0; i <= bar.length; i++) {
      const start = i === 0 ? 1 : bar[i - 1].start + bar[i - 1].len;
      const end = i === bar.length ? DEFAULT_SUBDIVISIONS + 1 : bar[i].start;
      if (end - start < fill || (best && end - start <= best.end - best.start)) continue;
      best = { start, end, into: bar[i === bar.length ? 0 : i], at: i };
    }
    if (!best) return false;
    const { into } = best;
    bar.splice(best.at, 0, { src: into.src, id: `${into.id}:d${k}`, start: best.end - fill, len: fill, pitchStep: into.pitchStep + dir, octaveJump: 0, added: true });
    return true;
  };
}

/** The octaves a jump goes up from (Crawford, 2026-11-18): a note in octave 1, 4 or 5 jumps up one, a note in any
 *  other octave jumps down one. */
const OCTAVES_THAT_JUMP_UP: ReadonlySet<number> = new Set([1, 4, 5]);

/** Phase 4, the octave jumps: a change moves one note an octave, up from octave 1, 4 or 5 and down from any other. The
 *  notes that can jump are those whose jump lands inside `octaveRange`; they are visited by length then start, from
 *  alternating ends (the round started at `turn`, a trip's order draw), until half of them (rounded up) have jumped. A
 *  note jumps once. With no range, no note jumps. Built when the fills are done (the phase before never runs again),
 *  so the bar it reads is the one it walks. */
function octaveJumps(octaveRange: readonly [number, number] | undefined, turn: number): Phase {
  let order: Note[] | null = null;
  let i = 0;
  const jumpOf = (n: Note) => (OCTAVES_THAT_JUMP_UP.has(n.src.octave ?? DEFAULT_NOTE_OCTAVE) ? 1 : -1);
  return (bar) => {
    if (!octaveRange) return false;
    if (!order) {
      const able = bar.filter((n) => {
        const to = (n.src.octave ?? DEFAULT_NOTE_OCTAVE) + jumpOf(n);
        return to >= octaveRange[0] && to <= octaveRange[1];
      });
      const round = turned(fromAlternatingEnds(able.sort(byLengthThenStart)), turn);
      order = round.slice(0, Math.ceil(round.length / 2));
    }
    if (i >= order.length) return false;
    const note = order[i++];
    note.octaveJump = jumpOf(note);
    return true;
  };
}

/** Phase 5, the shifts: a change moves one note one palette step, the notes visited in start order, round and round.
 *  A note keeps the way it first went: a note a split or a fill added goes on the way that change sent it, and any
 *  other takes its first shift's draw and holds it. So the shifts add up to a line, and no shift undoes another. It
 *  never runs out, so the busy side has no limit; the journey's max intensity bounds it. Nothing adds a note after the
 *  fills, so the bar it walks is fixed. The round starts at the bar's first note as written, or `turn` (a trip's order
 *  draw) of the way round it. */
function shifts(turn: number): Phase {
  let j = -1;
  const held: number[] = [];
  return (bar, _k, dir) => {
    if (bar.length === 0) return false;
    if (j < 0) j = Math.floor(turn * bar.length);
    const i = j++ % bar.length;
    held[i] ??= Math.sign(bar[i].pitchStep) || dir;
    bar[i].pitchStep += held[i];
    return true;
  };
}

/** `steps` busy changes on the home melody, phase after phase, each phase running until it has nothing left. Change k
 *  reads draw k of the seed's development stream, one draw per change (§1.8). A position past the last change any
 *  phase can make plays that last change. */
function busier(home: MelodyEvent[], steps: number, options: DevelopmentOptions): MelodyEvent[] {
  if (home.length === 0) return home;
  const notes = homeNotes(home);
  const floor = Math.max(1, options.floor);
  // T is measured once, on the home melody; neither threshold is under the floor. An odd T (only a raised floor or a
  // hand-made length gives one) subdivides at its whole half.
  const T = Math.max(Math.min(...notes.map((n) => n.len)), floor);
  const sub = Math.max(floor, Math.floor(T / 2));
  // The fill length is the smaller threshold in use: the subdivision, which is T itself when there is one threshold.
  // Four order draws a trip, always in this order, whatever the phases go on to use.
  const draw = orderDraws(options.variation);
  const [splitTurn, thresholdDraw, jumpTurn, shiftTurn] = [draw(), draw(), draw(), draw()];
  const phases: Phase[] = [
    firstPass(notes, T, splitTurn),
    twoThresholds(T, sub, thresholdDraw < 0.5 ? 0 : 1),
    fills(sub),
    octaveJumps(options.octaveRange, jumpTurn),
    shifts(shiftTurn),
  ];
  // The directions are the robot's own, drawn afresh each trip.
  const rand = alea(options.variation ? `${options.seed}:development:${options.variation.trip}` : `${options.seed}:development`);
  let phase = 0;
  let made = 0;
  for (let k = 1; k <= steps; k++) {
    const dir = rand() < 0.5 ? 1 : -1;
    while (phase < phases.length && !phases[phase](notes, k, dir)) phase++;
    if (phase >= phases.length) break;
    made++;
  }
  return made === 0 ? home : toEvents(notes);
}

// ========================================
// THE MELODY AT A POSITION
// ========================================

/** How many calm changes `calmer` can make on `home` (§1.3, §1.6): its notes less one, never below 0. A robot's
 *  journey is brought in to minus this on the calm side, so it reaches its floor on a turning measure. Pure. */
export function calmLimit(home: readonly MelodyEvent[]): number {
  return Math.max(0, home.length - 1);
}

// ========================================
// FULLNESS TO A POSITION AND A LEVEL (docs/specs/HOW_BUSY.md §1.7)
// ========================================

/**
 * A robot's position at its group's `fullness`, 0 to 100 (HOW_BUSY §1.7): 0 at FULLNESS_AS_WRITTEN, the melody as
 * written; under it, minus `calmLimit` scaled by how far under, so the bar's first note alone at 0; over it,
 * `maxIntensity` scaled by how far over, so its Max Intensity at 100. Rounded half away from as written on both sides,
 * a whole number, never −0. The calm side is the song's: Max Intensity does not cap it. Pure.
 */
export function positionAtFullness(fullness: number, maxIntensity: number, calmLimit: number): number {
  if (fullness < FULLNESS_AS_WRITTEN) return 0 - Math.round(((FULLNESS_AS_WRITTEN - fullness) / FULLNESS_AS_WRITTEN) * calmLimit);
  return Math.round(((fullness - FULLNESS_AS_WRITTEN) / (100 - FULLNESS_AS_WRITTEN)) * maxIntensity);
}

/** The performance level at a group's `fullness` (HOW_BUSY §1.7, A13): −1 at 0, 0 at FULLNESS_AS_WRITTEN and 1 at 100,
 *  a straight line on each side. The group's, whatever a robot's Max Intensity. Pure. */
export function levelAtFullness(fullness: number): number {
  if (fullness < FULLNESS_AS_WRITTEN) return (fullness - FULLNESS_AS_WRITTEN) / FULLNESS_AS_WRITTEN;
  return (fullness - FULLNESS_AS_WRITTEN) / (100 - FULLNESS_AS_WRITTEN);
}

// ========================================
// A ROBOT'S OPTIONS AND A GROUP'S PATH (docs/specs/HOW_BUSY.md §1.7, §1.13)
// ========================================

/** What developmentOptionsOf reads from a stored robot; the fields absent read as their defaults. */
export type DevelopmentInputs = Pick<Robot, 'compositionSeed' | 'journeyMaxIntensity'> & {
  audioAttributes?: { adsr?: { attack?: number } };
  octaveRange?: Robot['octaveRange'];
};

/** A robot's development options and its Max Intensity: what the registry reads besides its part and its path. */
export interface RobotDevelopment extends DevelopmentOptions {
  maxIntensity: number;
}

/**
 * What is left of a robot's journey (HOW_BUSY §1.13): its floor from its attack at `bpmTop` (the top of the theme's
 * bpm band, handed in by the caller), its composition seed, its octave range (absent when it has none) and its Max
 * Intensity (absent reads as DEFAULT_JOURNEY_MAX_INTENSITY). No variation: the path is its group's (groupPath). Pure.
 */
export function developmentOptionsOf(robot: DevelopmentInputs, bpmTop: number): RobotDevelopment {
  return {
    floor: developmentFloor(robot.audioAttributes?.adsr?.attack ?? 0, bpmTop),
    seed: robot.compositionSeed,
    ...(robot.octaveRange ? { octaveRange: robot.octaveRange } : {}),
    maxIntensity: robot.journeyMaxIntensity ?? DEFAULT_JOURNEY_MAX_INTENSITY,
  };
}

/**
 * The path a robot's changes take in a song (HOW_BUSY §1.7): keyed on its company in this world (the fleet's for a
 * freelancer, `companyId` undefined), with the song's `place` (songPlace) as its trip. So a company's members make
 * the same changes to one rhythm, the same order each time a section of the song comes round, and another order in
 * the next song. Pure.
 */
export function groupPath(worldKey: string, companyId: string | undefined, place: number): DevelopmentVariation {
  return { key: `${worldKey}:${companyId ?? 'fleet'}`, trip: place };
}

/** The home melody at `position` (§1.5, §1.6): that many busy changes above 0, calm changes below it, home itself at
 *  0. Change k+1 is always one change on top of change k. Pure. */
export function developMelody(home: MelodyEvent[], position: number, options: DevelopmentOptions): MelodyEvent[] {
  if (position < 0) return calmer(home, -position, options.variation);
  if (position > 0) return busier(home, position, options);
  return home;
}
