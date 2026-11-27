// ========================================
// THE MELODY JOURNEY (docs/specs/MELODY_JOURNEY.md §1.3)
// ========================================
// A journey is a seeded list of pairs, each an intensity and a time, drawn as shares that each robot scales by its own
// bounds. Pure: a journey is a function of its key, and the memos below only save redrawing it.
import alea from 'alea';
import {
  DEFAULT_JOURNEY,
  DEFAULT_JOURNEY_MAX_INTENSITY,
  JOURNEY_DROP_MIN_MOVE,
  JOURNEY_DROP_ODDS,
  JOURNEY_HOME_ODDS,
  JOURNEY_MIN_MOVE,
  JOURNEY_TIME_LEAN,
  JOURNEY_TIME_MAX,
} from '../constants';
import { developmentFloor, type DevelopmentOptions } from './melodyDevelopment';
import type { Robot } from '../types/Robot';

// ========================================
// TYPES
// ========================================

/** Who travels together (§1.3): a robot alone, every member of one company on Company, or every robot on Fleet. */
export type JourneyScope =
  | { kind: 'own'; compositionSeed: number }
  | { kind: 'company'; companyId: string }
  | { kind: 'fleet' };

// ========================================
// THE KEY
// ========================================

/** The string a journey is drawn from (§1.3's table). `worldKey` is the locale's coordinates, as the rhythm
 *  stream's (melodyWorldKey), so a reloaded world travels the same journeys. */
export function journeyKey(worldKey: string, scope: JourneyScope): string {
  switch (scope.kind) {
    case 'own':
      return `${worldKey}:${scope.compositionSeed}:journey`;
    case 'company':
      return `${worldKey}:${scope.companyId}:journey`;
    case 'fleet':
      return `${worldKey}:fleet:journey`;
  }
}

// ========================================
// THE SHARES (§1.3)
// ========================================

/** One pair of a journey as drawn: `intensity` from −1 to 1 (a share of max intensity, signed: + busier, − calmer),
 *  `time` from 0 to 1 (a share of max time), and whether it is a drop (it lands in one measure, §1.3). */
export interface JourneyShare {
  intensity: number;
  time: number;
  drop: boolean;
}

/** A key's shares as far as they have been drawn, and each pair's trip beside it (tripOfNext). */
const sharesByKey = new Map<string, { rand: () => number; list: JourneyShare[]; trips: number[] }>();

/** The trip of the pair that heads for `share`, after a pair on `tripBefore` that headed for `before` (undefined for
 *  the first pair, trip 0). A trip is one stretch away from home on one side: a pair starts a new one when it heads
 *  for a side the pair before it did not head for (away from home after a pair that headed there, or across home). A
 *  pair that heads home, or further along the same side, stays on the trip. */
function tripOfNext(share: JourneyShare, before: JourneyShare | undefined, tripBefore: number): number {
  if (!before) return 0;
  const heads = Math.sign(share.intensity);
  return tripBefore + (heads !== 0 && heads !== Math.sign(before.intensity) ? 1 : 0);
}

/** The pair after `before` (undefined for the first), by §1.3's table. Takes four draws whatever it uses, so pair i
 *  always reads draws 4i to 4i + 3. */
function drawShare(rand: () => number, before: JourneyShare | undefined): JourneyShare {
  const homeRoll = rand();
  const intensityDraw = rand();
  const timeDraw = rand();
  const dropRoll = rand();
  const p = before?.intensity ?? 0;

  let intensity: number;
  if (Math.abs(p) >= JOURNEY_MIN_MOVE && homeRoll < JOURNEY_HOME_ODDS * Math.abs(p)) {
    intensity = 0;
  } else {
    // An even draw over −1 to 1 less the stretch within the least move of p.
    const lo = Math.max(-1, p - JOURNEY_MIN_MOVE);
    const hi = Math.min(1, p + JOURNEY_MIN_MOVE);
    const x = -1 + intensityDraw * (2 - (hi - lo));
    intensity = x < lo ? x : x + (hi - lo);
  }

  const time = JOURNEY_TIME_LEAN * (1 - Math.abs(intensity)) + (1 - JOURNEY_TIME_LEAN) * timeDraw;
  const drop =
    before !== undefined &&
    !before.drop &&
    dropRoll < JOURNEY_DROP_ODDS &&
    Math.abs(intensity - p) >= JOURNEY_DROP_MIN_MOVE;
  return { intensity, time, drop };
}

/** The first `count` pairs of `key`'s journey, as shares (§1.3). Drawn as far as asked and memoised per key, so the
 *  same key gives the same pairs whichever count is asked for first. Pure. */
export function journeyShares(key: string, count: number): JourneyShare[] {
  return sharesOf(key, count).slice(0, count);
}

/** The memo's own entry for `key`, drawn to at least `count` pairs; not copied, so never handed out. */
function drawnTo(key: string, count: number): { list: readonly JourneyShare[]; trips: readonly number[] } {
  let shares = sharesByKey.get(key);
  if (!shares) {
    shares = { rand: alea(key), list: [], trips: [] };
    sharesByKey.set(key, shares);
  }
  while (shares.list.length < count) {
    const last = shares.list.length - 1;
    const share = drawShare(shares.rand, shares.list[last]);
    shares.trips.push(tripOfNext(share, shares.list[last], shares.trips[last]));
    shares.list.push(share);
  }
  return shares;
}

/** The memo's own list for `key`, drawn to at least `count` pairs; not copied, so never handed out. */
function sharesOf(key: string, count: number): readonly JourneyShare[] {
  return drawnTo(key, count).list;
}

// ========================================
// THE POSITION IN A LIST OF PAIRS (§1.3)
// ========================================

/** One pair of a robot's own journey: the intensity it heads for, in whole changes from home, and the measures it
 *  takes to get there. */
export interface JourneyPair {
  intensity: number;
  time: number;
}

/** What a robot scales its journey's shares by (§1.3): its max intensity, the journey's max time (JOURNEY_TIME_MAX for
 *  every robot, §7.4; an argument here so the shape at other max times can be read) and its calm limit (calmLimit, from
 *  its home melody). */
export interface JourneyBounds {
  maxIntensity: number;
  maxTime: number;
  calmLimit: number;
}

/**
 * A robot's own pairs from its journey's shares (§1.3, "A robot's pairs"). Intensity: a busy share times max
 * intensity, a calm share times the calm range (the smaller of max intensity and the calm limit), each rounded to the
 * nearest whole change the same way on both sides of home. So the calm side is never past the calm limit, and is
 * spread over the calm changes the robot has. Time: the share times max time, rounded to the nearest even number of measures, never
 * under 2. A drop's time is 1, and the pair before a drop is one measure shorter, so the times through a drop sum to
 * an even number. A drop is seen only in the shares handed in: a caller reading pair i hands in share i + 1. Pure.
 */
export function robotPairs(shares: readonly JourneyShare[], bounds: JourneyBounds): JourneyPair[] {
  return shares.map((share, i) => ({
    intensity: pairIntensity(share, bounds),
    time: pairTime(share, shares[i + 1], bounds.maxTime),
  }));
}

/** A share's intensity in a robot's whole changes (robotPairs' rule). */
function pairIntensity(share: JourneyShare, bounds: JourneyBounds): number {
  // The calm side is as deep as the robot has calm changes, so a calm share is spread over those: a full calm share
  // is the floor, and nothing short of one waits there.
  const range = share.intensity < 0 ? Math.min(bounds.maxIntensity, bounds.calmLimit) : bounds.maxIntensity;
  const scaled = share.intensity * range;
  const intensity = Math.sign(scaled) * Math.round(Math.abs(scaled));
  // `intensity === 0` is true of −0 as well: hand back a plain 0.
  return intensity === 0 ? 0 : intensity;
}

/** A share's time in a robot's measures (robotPairs' rule); `next` is the share after it, to see a drop. */
function pairTime(share: JourneyShare, next: JourneyShare | undefined, maxTime: number): number {
  const time = share.drop ? 1 : Math.max(2, 2 * Math.round((share.time * maxTime) / 2));
  return next?.drop ? time - 1 : time;
}

/** Measure `k` of a pair that runs from `from` to `to` over `time` measures (positionInPairs' rule). */
function insidePair(from: number, to: number, k: number, time: number): number {
  return from + Math.sign(to - from) * Math.floor((Math.abs(to - from) * k) / time);
}

/**
 * How many changes from home a robot is at `measure`, on its own pairs (§1.3, "Where a robot is"). The first pair
 * starts at home on measure 0. In a pair from `a` on measure `s` to `b` on `s + T`, measure `s + k` plays
 * `a + sign(b − a) × floor(|b − a| × k ÷ T)`: the floor leaves a turning measure late and arrives on the next one
 * exactly, never early. Past the last pair, the last intensity. 0 at measure 0, at a negative or non-finite measure,
 * and on an empty list. Pure.
 */
export function positionInPairs(pairs: readonly JourneyPair[], measure: number): number {
  if (!Number.isFinite(measure) || measure <= 0) return 0;
  let start = 0;
  let from = 0;
  for (const { intensity, time } of pairs) {
    if (measure < start + time) return insidePair(from, intensity, measure - start, time);
    start += time;
    from = intensity;
  }
  return from;
}

// ========================================
// THE ENGINE'S READ (§1.3, §1.7)
// ========================================

/** One key's turning measures at one max time, drawn as far as asked: `ends[i]` is pair i's turning measure. They
 *  depend on the key and max time alone (never on max intensity or the calm limit), so that pair is the memo's key. */
const turnsByKeyAndTime = new Map<string, number[]>();

/** The index of the pair `measure` falls in (the first whose turning measure is after it), drawing as needed, and the
 *  turning measures it was found in. */
function pairAt(key: string, maxTime: number, measure: number): { i: number; ends: readonly number[] } {
  const memoKey = `${maxTime}|${key}`;
  let ends = turnsByKeyAndTime.get(memoKey);
  if (!ends) {
    ends = [];
    turnsByKeyAndTime.set(memoKey, ends);
  }
  while (ends.length === 0 || ends[ends.length - 1] <= measure) {
    const i = ends.length;
    // Pair i reads the share after it to see a drop.
    const shares = sharesOf(key, i + 2);
    ends.push((i === 0 ? 0 : ends[i - 1]) + pairTime(shares[i], shares[i + 1], maxTime));
  }
  // Binary search: turning measures rise strictly.
  let lo = 0;
  let hi = ends.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ends[mid] <= measure) lo = mid + 1;
    else hi = mid;
  }
  return { i: lo, ends };
}

/** One turn of a journey (roadmap 94, spec §1.4): the measure pair `index` ends on, how far the pair travelled in
 *  shares, and whether it is a drop. */
export interface JourneyTurn {
  /** The turning measure. */
  measure: number;
  /** The pair's index, which a group's shift draws are read by. */
  index: number;
  /** |share[i].intensity − share[i−1].intensity|, from 0 to 2 (the first pair from home): the shares' distance, which
   *  every robot on the key shares, never one robot's scaled pairs. */
  move: number;
  /** Whether the pair is a drop (it turns one measure after the turn before it). */
  drop: boolean;
}

/**
 * The turning measures of `key`'s journey from `fromMeasure` to `toMeasure`, both included, at JOURNEY_TIME_MAX (the
 * max time every robot travels at), in order (roadmap 94, spec §1.4). Reads the memo pairAt keeps; draws nothing a
 * journey would not. Empty for a range with no turn. Pure.
 */
export function journeyTurns(key: string, fromMeasure: number, toMeasure: number): JourneyTurn[] {
  if (!(toMeasure >= fromMeasure) || !Number.isFinite(toMeasure)) return [];
  const { ends } = pairAt(key, JOURNEY_TIME_MAX, toMeasure);
  const shares = sharesOf(key, ends.length);
  // The first pair turning at or after fromMeasure: the pair measure fromMeasure − 1 falls in.
  const first = Number.isFinite(fromMeasure) ? pairAt(key, JOURNEY_TIME_MAX, fromMeasure - 1).i : 0;
  const turns: JourneyTurn[] = [];
  for (let i = first; i < ends.length && ends[i] <= toMeasure; i++) {
    const before = i === 0 ? 0 : shares[i - 1].intensity;
    turns.push({ measure: ends[i], index: i, move: Math.abs(shares[i].intensity - before), drop: shares[i].drop });
  }
  return turns;
}

/** Where a robot is on its journey at one measure: its position, its trip and its level. */
export interface JourneyRead {
  /** Whole changes from home: busier above 0, calmer below it. */
  position: number;
  /** Which stretch away from home this is, counted from 0 on the journey's shares (tripOfNext), so robots on one
   *  journey count alike. While a robot is still on the side it is leaving, it is on the trip of the pair before. */
  trip: number;
  /** How far out the journey is, from −1 (as calm as it goes) to 1 (as busy), for the performance to follow: the
   *  shares in a straight line across the pair, unrounded, so it moves every measure. It reads neither max intensity
   *  (Crawford, 2026-11-19: the performance swing is the journey's, whatever the depth; 0 at a max intensity of 0,
   *  off the journey) nor the calm limit: a one-note robot has a calm level too. */
  level: number;
}

/**
 * A robot's read of `key`'s journey at `measure`, scaled by its bounds (§1.3, §1.7): the position (positionInPairs
 * over robotPairs, read without walking there), the trip and the level. All 0 at a max intensity of 0, at measure 0
 * and at a negative or non-finite measure, so every world starts at home. Pure.
 */
export function journeyAt(key: string, bounds: JourneyBounds, measure: number): JourneyRead {
  if (!(bounds.maxIntensity > 0) || !Number.isFinite(measure) || measure <= 0) return { position: 0, trip: 0, level: 0 };
  const { i, ends } = pairAt(key, bounds.maxTime, measure);
  const { list: shares, trips } = drawnTo(key, i + 1);
  const start = i === 0 ? 0 : ends[i - 1];
  const from = i === 0 ? 0 : pairIntensity(shares[i - 1], bounds);
  const position = insidePair(from, pairIntensity(shares[i], bounds), measure - start, ends[i] - start);
  // Still on the side it is leaving: the pair before's trip, until the robot is home or across.
  const crossed = position === 0 || i === 0 || Math.sign(position) === Math.sign(shares[i].intensity);
  const fromShare = i === 0 ? 0 : shares[i - 1].intensity;
  const level = fromShare + ((shares[i].intensity - fromShare) * (measure - start)) / (ends[i] - start);
  return { position, trip: crossed ? trips[i] : trips[i - 1], level: level === 0 ? 0 : level };
}

/** One trip of a journey and the measures it runs over (docs/specs/WORLD_MELODY.md §1.9). */
export interface JourneyTrip {
  /** Which stretch away from home this is, counted from 0 on the journey's shares (tripOfNext): the count
   *  JourneyRead.trip reads once a robot has crossed, never one robot's lagging read. */
  index: number;
  /** Its first measure: 0, or the turning measure its first pair sets out from. */
  start: number;
  /** The turning measure its last pair ends on, which is the next trip's first measure: it runs over [start, end). */
  end: number;
}

/**
 * The trip of `key`'s journey that `measure` falls in (docs/specs/WORLD_MELODY.md §1.9), at JOURNEY_TIME_MAX (the max
 * time every robot travels at, as journeyTurns reads). A trip runs over every pair the shares count on it, so it
 * starts on an odd measure when it opens with a drop. Draws as far ahead as the trip's end needs, on the memos the
 * shares and pairAt keep, so every other read of the key is what it was. The first trip at a negative or non-finite
 * measure. Pure.
 */
export function journeyTripAt(key: string, measure: number): JourneyTrip {
  let { i: last, ends } = pairAt(key, JOURNEY_TIME_MAX, Number.isFinite(measure) ? measure : 0);
  const { trips } = drawnTo(key, last + 1);
  const index = trips[last];
  // Back to the trip's first pair.
  let first = last;
  while (first > 0 && trips[first - 1] === index) first--;
  // On to its last pair: the turning measure a pair ends on is the first measure of the pair after it.
  while (drawnTo(key, last + 2).trips[last + 1] === index) {
    ({ i: last, ends } = pairAt(key, JOURNEY_TIME_MAX, ends[last]));
  }
  return { index, start: first === 0 ? 0 : ends[first - 1], end: ends[last] };
}

// ========================================
// THE ROBOT'S JOURNEY (§1.7, §1.9)
// ========================================

/** A world's key: its coordinates, `${x}:${y}`, the same input its noise map hashes, so a world reloaded from a save
 *  or a link keys its rhythms and journeys as it did (melodyWorldKey). */
export function worldKeyOf(coordinates: { x: number; y: number }): string {
  return `${coordinates.x}:${coordinates.y}`;
}

/** What robotJourney reads from a stored robot; the settings absent read as their defaults. */
export type RobotJourneyInputs = Pick<Robot, 'compositionSeed' | 'companyId' | 'journeyMaxIntensity' | 'journey'> & {
  audioAttributes?: { adsr?: { attack?: number } };
  octaveRange?: Robot['octaveRange'];
};

/** A robot's journey as the engine plays it: the journey's key, the robot's max intensity, the journey's max time, and
 *  the things the changes read (developMelody's options): the floor, the seed and the octave range. The calm limit is
 *  the home melody's (calmLimit). */
export interface RobotJourney extends DevelopmentOptions {
  key: string;
  maxIntensity: number;
  maxTime: number;
}

/**
 * The stored robot's journey (§1.7, §1.9): the key its Journey setting names (a robot on Company with no company
 * travels on Fleet), its max intensity, the journey's max time (JOURNEY_TIME_MAX for every robot, so robots on one
 * journey turn together, §7.4), its attack's floor at `bpmTop` (the top of the theme's bpm band, handed in by the
 * caller), its composition seed and its octave range (absent when the robot has none). Absent settings read as
 * DEFAULT_JOURNEY_MAX_INTENSITY and DEFAULT_JOURNEY. Pure.
 */
export function robotJourney(robot: RobotJourneyInputs, worldKey: string, bpmTop: number): RobotJourney {
  const setting = robot.journey ?? DEFAULT_JOURNEY;
  // A robot on Company with no company travels with the fleet, where the freelancers spawn (Crawford, 2026-11-19).
  const scope: JourneyScope =
    setting === 'own'
      ? { kind: 'own', compositionSeed: robot.compositionSeed }
      : setting === 'company' && robot.companyId
        ? { kind: 'company', companyId: robot.companyId }
        : { kind: 'fleet' };
  return {
    key: journeyKey(worldKey, scope),
    maxIntensity: robot.journeyMaxIntensity ?? DEFAULT_JOURNEY_MAX_INTENSITY,
    maxTime: JOURNEY_TIME_MAX,
    floor: developmentFloor(robot.audioAttributes?.adsr?.attack ?? 0, bpmTop),
    seed: robot.compositionSeed,
    ...(robot.octaveRange ? { octaveRange: robot.octaveRange } : {}),
  };
}
