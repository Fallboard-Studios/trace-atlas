import { beforeEach, describe, expect, it } from 'vitest';
import { BEHIND_VOLUME, LOUDNESS_LIFT_MAX_DB, SINGER_MARGIN_DB, SINGER_ROOM_DIP_DB, SINGER_ROOM_DIP_GAIN } from './headroom';
import {
  clearBusLifts,
  dropGroupLevels,
  dropSingerLifts,
  groupLevelOf,
  liftOf,
  singerRoomOf,
  songShareOf,
  takeFloorLifts,
  takeGroupLevels,
  takeSeatLifts,
  takeSingerLifts,
  takeSingerRoom,
  takeSongShare,
} from './busLifts';
import { floorLiftDb } from '../loudnessFloor';
import { ownVoiceLevel } from '../voiceLevel';
import type { Part } from '../sectionGroups';
import type { Robot } from '../../types/Robot';

// ========================================
// THE GROUP LEVELS (docs/specs/HOW_BUSY.md §1.9, §1.10; Task 28)
// ========================================
// Beside the two lifts, each robot's level from its part on the step: its volume (BEHIND_VOLUME for a group behind,
// else 1) and its share (the fade's share at the step's end, 1 with no fade). Kept by robot id; the engine writes the
// buses that moved.

/** A part: in front at a fullness of 40, no fade, unless told otherwise. */
const part = (extra: Partial<Part> = {}): Part => ({ fullness: 40, behind: false, own: false, fade: [1, 1], ...extra });
/** Step `step` (1..16) of `measure`, as the melody tick reads it. */
const at = (measure: number, step: number) => ({ sixteenth: measure * 16 + step - 1, measure, step });
const partsOf = (...entries: Array<[string, Part]>): ReadonlyMap<string, Part> => new Map(entries);
/** Bar `bar` (0-based) of a fade of `bars` bars: its share at the bar's start and at its end, as partsAt gives it. */
const fadeBar = (bar: number, bars: number): readonly [number, number] => (bar < bars ? [bar / bars, (bar + 1) / bars] : [1, 1]);

beforeEach(() => {
  clearBusLifts();
});

describe('takeGroupLevels (HOW_BUSY Task 28)', () => {
  it('a robot behind is at a volume of BEHIND_VOLUME (three quarters) and one in front at 1, each at a share of 1', () => {
    takeGroupLevels(at(0, 1), partsOf(['front', part()], ['back', part({ behind: true })]));
    expect(BEHIND_VOLUME).toBe(0.75);
    expect(groupLevelOf('front')).toEqual({ volume: 1, share: 1 });
    expect(groupLevelOf('back')).toEqual({ volume: 0.75, share: 1 });
  });

  it('a robot in no part, and one never taken, is at 1 and 1', () => {
    takeGroupLevels(at(0, 1), partsOf(['back', part({ behind: true })]));
    expect(groupLevelOf('elsewhere')).toEqual({ volume: 1, share: 1 });
  });

  it('across the sixteen steps of each bar of a three-bar fade the share rises from 0 to 1 in 48 even steps, then holds; the volume does not move', () => {
    const shares: number[] = [];
    for (let bar = 0; bar < 5; bar++) {
      for (let step = 1; step <= 16; step++) {
        takeGroupLevels(at(10 + bar, step), partsOf(['r', part({ behind: true, fade: fadeBar(bar, 3) })]));
        const level = groupLevelOf('r');
        expect(level.volume, `bar ${bar} step ${step}`).toBe(BEHIND_VOLUME);
        shares.push(level.share);
      }
    }
    shares.slice(0, 48).forEach((share, i) => expect(share, `step ${i + 1} of the fade`).toBeCloseTo((i + 1) / 48, 12));
    expect(shares[47]).toBe(1);
    for (const share of shares.slice(48)) expect(share).toBe(1);
  });

  it('hands back each robot whose level moved, a fade\'s first write flagged: the first step of its first bar', () => {
    const fading = (bar: number) => part({ behind: true, fade: fadeBar(bar, 3) });
    expect([...takeGroupLevels(at(10, 1), partsOf(['r', fading(0)]))]).toEqual([['r', true]]);
    expect([...takeGroupLevels(at(10, 2), partsOf(['r', fading(0)]))]).toEqual([['r', false]]);
    // The first step of the fade's second bar starts from a share over 0: no first write.
    expect([...takeGroupLevels(at(11, 1), partsOf(['r', fading(1)]))]).toEqual([['r', false]]);
  });

  it('a robot behind with no fade is handed back once, unflagged, on its first step; a robot in front at 1 and 1 is not', () => {
    const parts = partsOf(['front', part()], ['back', part({ behind: true })]);
    expect([...takeGroupLevels(at(0, 1), parts)]).toEqual([['back', false]]);
  });

  it('a level that did not move is not handed back', () => {
    const parts = partsOf(['back', part({ behind: true })]);
    takeGroupLevels(at(0, 1), parts);
    expect(takeGroupLevels(at(0, 2), parts).size).toBe(0);
    expect(takeGroupLevels(at(1, 1), parts).size).toBe(0);
    // A fade's last bar ends at 1; the bar after it holds there and writes nothing.
    takeGroupLevels(at(12, 16), partsOf(['f', part({ behind: true, fade: fadeBar(2, 3) })]));
    expect(takeGroupLevels(at(13, 1), partsOf(['f', part({ behind: true, fade: fadeBar(3, 3) })])).has('f')).toBe(false);
  });

  it('a robot behind that becomes the group in front is handed back at a volume of 1', () => {
    takeGroupLevels(at(0, 16), partsOf(['r', part({ behind: true })]));
    expect([...takeGroupLevels(at(1, 1), partsOf(['r', part()]))]).toEqual([['r', false]]);
    expect(groupLevelOf('r')).toEqual({ volume: 1, share: 1 });
  });

  it('a robot that leaves the parts is handed back at 1 and 1', () => {
    takeGroupLevels(at(0, 1), partsOf(['r', part({ behind: true, fade: fadeBar(0, 2) })]));
    expect(groupLevelOf('r').share).toBeLessThan(1);
    expect([...takeGroupLevels(at(0, 2), partsOf())]).toEqual([['r', false]]);
    expect(groupLevelOf('r')).toEqual({ volume: 1, share: 1 });
    expect(takeGroupLevels(at(0, 3), partsOf()).size).toBe(0);
  });

  it('is a function of the parts and the step alone: a jump into a fade reads the same level as playing to it', () => {
    const fading = part({ behind: true, fade: fadeBar(1, 3) });
    takeGroupLevels(at(11, 8), partsOf(['r', fading]));
    const jumped = groupLevelOf('r');
    clearBusLifts();
    for (let step = 1; step <= 8; step++) takeGroupLevels(at(11, step), partsOf(['r', fading]));
    expect(groupLevelOf('r')).toEqual(jumped);
    expect(jumped.share).toBeCloseTo(24 / 48, 12);
  });
});

describe('dropGroupLevels and clearBusLifts (HOW_BUSY Task 28)', () => {
  it('dropGroupLevels puts every robot at 1 and 1 and hands back those that moved', () => {
    takeGroupLevels(at(0, 1), partsOf(['front', part()], ['back', part({ behind: true })], ['fading', part({ behind: true, fade: fadeBar(0, 2) })]));
    expect([...dropGroupLevels()].sort()).toEqual(['back', 'fading']);
    for (const id of ['front', 'back', 'fading']) expect(groupLevelOf(id), id).toEqual({ volume: 1, share: 1 });
    expect(dropGroupLevels().size).toBe(0);
  });

  it('clearBusLifts leaves every robot at 1 and 1', () => {
    takeGroupLevels(at(0, 1), partsOf(['back', part({ behind: true, fade: fadeBar(0, 2) })]));
    clearBusLifts();
    expect(groupLevelOf('back')).toEqual({ volume: 1, share: 1 });
  });
});

// ========================================
// THE SONG'S SHARE (docs/specs/THE_CATALOGUE.md §1.12, A14, A15; Task 25)
// ========================================
// One number for the world: the bar's two shares (songShareOn) read at the step's end, as a group's fade is read.

describe('takeSongShare and songShareOf (THE_CATALOGUE Task 25)', () => {
  it('is 1 until a share is taken', () => {
    expect(songShareOf()).toBe(1);
  });

  it('across a bar of 1 to 0.75 the share falls step by step to 0.75 on step 16, each step handed back as a fall', () => {
    const shares: number[] = [];
    for (let step = 1; step <= 16; step++) {
      expect(takeSongShare(at(40, step), [1, 0.75]), `step ${step}`).toBe('fell');
      shares.push(songShareOf());
    }
    shares.forEach((share, i) => expect(share, `step ${i + 1}`).toBeCloseTo(1 - (0.25 * (i + 1)) / 16, 12));
    expect(shares[15]).toBe(0.75);
  });

  it('a bar of 1 and 1 after a bar of 1 and 1 moves nothing', () => {
    for (let step = 1; step <= 16; step++) expect(takeSongShare(at(0, step), [1, 1]), `bar 0 step ${step}`).toBe('held');
    for (let step = 1; step <= 16; step++) expect(takeSongShare(at(1, step), [1, 1]), `bar 1 step ${step}`).toBe('held');
    expect(songShareOf()).toBe(1);
  });

  it('a bar of 0 and 0 holds 0: the first step falls to it, the rest move nothing', () => {
    expect(takeSongShare(at(60, 1), [0, 0])).toBe('fell');
    expect(songShareOf()).toBe(0);
    for (let step = 2; step <= 16; step++) expect(takeSongShare(at(60, step), [0, 0]), `step ${step}`).toBe('held');
    expect(takeSongShare(at(61, 1), [0, 0])).toBe('held');
    expect(songShareOf()).toBe(0);
  });

  it('1 after 0 is a rise: the next song first step after a faded break', () => {
    takeSongShare(at(61, 16), [0, 0]);
    expect(takeSongShare(at(62, 1), [1, 1])).toBe('rose');
    expect(songShareOf()).toBe(1);
    expect(takeSongShare(at(62, 2), [1, 1])).toBe('held');
  });

  it('the last step of a fade ending bar reaches its end share, and the next bar starts from it with no move', () => {
    takeSongShare(at(50, 16), [0.5, 0.25]);
    expect(songShareOf()).toBe(0.25);
    // A bar that starts where the last ended moves on its first step, by a sixteenth of its fall.
    expect(takeSongShare(at(51, 1), [0.25, 0.09])).toBe('fell');
    expect(songShareOf()).toBeCloseTo(0.25 - 0.16 / 16, 12);
  });

  it('is a function of the shares and the step alone: a jump reads what playing to it reads', () => {
    takeSongShare(at(70, 9), [0.5, 0.25]);
    const jumped = songShareOf();
    clearBusLifts();
    takeSongShare(at(69, 16), [1, 0.5]);
    for (let step = 1; step <= 9; step++) takeSongShare(at(70, step), [0.5, 0.25]);
    expect(songShareOf()).toBe(jumped);
    expect(jumped).toBeCloseTo(0.5 - (0.25 * 9) / 16, 12);
  });

  it('clearBusLifts puts it back to 1', () => {
    takeSongShare(at(60, 1), [0, 0]);
    clearBusLifts();
    expect(songShareOf()).toBe(1);
    expect(takeSongShare(at(0, 1), [1, 1])).toBe('held');
  });
});

// ========================================
// THE TUNE'S SINGER'S LIFT (docs/specs/THE_SINGER.md §1.16; roadmap 103 Task 53)
// ========================================
// Beside the floor's lift and the lead's, the tune's singer is lifted over the loudest other robot out, once a measure,
// each other robot read by its voice and the lift it has. Volume is not read.

const ADSR = { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 };
const sawLayer = (gain: number) => ({ type: 'sawtooth', gain, detune: 0, phase: 0 });
const sineLayer = (gain: number) => ({ type: 'sine', gain, detune: 0, phase: 0 });
/** A stored robot with a voice the level reads; `volume` is its Volume, which no lift may read. */
const voiced = (id: string, layers: unknown[], volume = 0.8): Robot =>
  ({
    id,
    masterVolume: volume,
    octaveRange: [3, 5],
    audioAttributes: { adsr: ADSR, waveform: 'sine', filterFreq: 0, filterType: 'lowpass', layers },
  }) as unknown as Robot;
/** A voice level, in dB, as the app works it out. */
const levelOf = (robot: Robot): number =>
  ownVoiceLevel({
    layers: robot.audioAttributes!.layers!.map((l) => ({ type: l.type, gain: l.gain ?? 1, pulseWidth: l.pulseWidth })),
    adsr: robot.audioAttributes!.adsr,
    filterFreq: robot.audioAttributes!.filterFreq,
    filterQ: robot.audioAttributes!.filterQ,
    filterType: robot.audioAttributes!.filterType,
    octaveRange: robot.octaveRange ?? [3, 5],
  });
const dbOf = (gain: number) => 20 * Math.log10(gain);
const everyone = () => true;

describe("takeSingerLifts and liftOf: the tune's singer over the loudest other robot out (Task 53)", () => {
  // A singer well over the floor (no floor lift), a louder voice and a quieter one out with it.
  const singer = voiced('s', [sawLayer(0.4)]);
  const loud = voiced('l', [sawLayer(0.7)]);
  const soft = voiced('p', [sawLayer(0.2)]);
  const roster = [singer, loud, soft];

  /** The singer's level as the bus carries it: its voice level and its lift, in dB. */
  const carried = (robot: Robot) => levelOf(robot) + dbOf(liftOf(robot.id));
  const take = (measure: number, ids: readonly string[], singerId: string | null = 's', among = roster) => {
    takeFloorLifts(ids, among);
    return takeSingerLifts(measure, among, singerId ?? undefined, ids, everyone);
  };

  it('puts the singer SINGER_MARGIN_DB over the loudest other robot out, each read with the lift it has', () => {
    take(0, ['s', 'l', 'p']);
    expect(SINGER_MARGIN_DB).toBe(3);
    expect(carried(singer)).toBeCloseTo(carried(loud) + SINGER_MARGIN_DB, 10);
    // Precondition: the lift is a real one, short of the cap and over the singer's floor lift.
    expect(dbOf(liftOf('s'))).toBeGreaterThan(0.5);
    expect(dbOf(liftOf('s'))).toBeLessThan(LOUDNESS_LIFT_MAX_DB);
  });

  it('reads a robot not out as no robot: the singer is lifted over the loudest of those out', () => {
    take(0, ['s', 'p']);
    expect(carried(singer)).toBeCloseTo(carried(soft) + SINGER_MARGIN_DB, 10);
  });

  it('reads a lifted lead with its lift: the singer sits over the lead as raised over its chairs', () => {
    const lead = voiced('a', [sawLayer(0.3)]);
    const chair = voiced('b', [sawLayer(0.5)]);
    const among = [singer, lead, chair];
    takeFloorLifts(['s', 'a', 'b'], among);
    takeSeatLifts(0, among, new Map([['a', { role: 'lead', leadId: 'a' }], ['b', { role: 'second', leadId: 'a' }]] as never), everyone);
    expect(dbOf(liftOf('a')), 'precondition: the lead is lifted over its chair').toBeGreaterThan(dbOf(liftOf('b')) + 1);
    takeSingerLifts(0, among, 's', ['s', 'a', 'b'], everyone);
    const loudest = Math.max(carried(lead), carried(chair));
    expect(carried(singer)).toBeCloseTo(loudest + SINGER_MARGIN_DB, 10);
    // Read without the lead's lift the loudest would be the chair, 3 dB under where it is.
    expect(carried(lead)).toBeGreaterThan(carried(chair));
  });

  it("reads the others without the last singer's lift: a new singer sits 3 dB over the old one as it stands now", () => {
    const mid = voiced('m', [sawLayer(0.5)]);
    const among = [singer, loud, mid];
    take(0, ['s', 'l', 'm'], 's', among);
    expect(carried(singer), 'precondition: s sang the tune over l').toBeCloseTo(carried(loud) + SINGER_MARGIN_DB, 10);
    // Measure 1: m sings, s is still out. s is read at its floor lift again, not at the lift it had as the singer.
    takeSingerLifts(1, among, 'm', ['s', 'l', 'm'], everyone);
    expect(carried(mid)).toBeCloseTo(Math.max(carried(loud), levelOf(singer) + floorLiftDb(levelOf(singer))) + SINGER_MARGIN_DB, 10);
    expect(dbOf(liftOf('m')), 'precondition: a real lift, short of the cap').toBeLessThan(LOUDNESS_LIFT_MAX_DB);
    expect(liftOf('s')).toBe(10 ** (floorLiftDb(levelOf(singer)) / 20));
  });

  it('does not count the singer among the others: alone out it keeps its floor lift', () => {
    take(0, ['s']);
    expect(liftOf('s')).toBe(10 ** (floorLiftDb(levelOf(singer)) / 20));
  });

  it('a singer already 3 dB over the others keeps its floor lift', () => {
    const roar = voiced('r', [sawLayer(0.9), sawLayer(0.9)]);
    const hush = voiced('h', [sawLayer(0.05)]);
    take(0, ['r', 'h'], 'r', [roar, hush]);
    expect(liftOf('r')).toBe(10 ** (floorLiftDb(levelOf(roar)) / 20));
  });

  it('is never over LOUDNESS_LIFT_MAX_DB', () => {
    const buried = voiced('u', [sineLayer(0.05)]);
    take(0, ['u', 'l'], 'u', [buried, loud]);
    expect(dbOf(liftOf('u'))).toBeCloseTo(LOUDNESS_LIFT_MAX_DB, 10);
  });

  it('reads voices alone: a change of Volume on the singer or on another robot moves nothing', () => {
    take(0, ['s', 'l']);
    const first = liftOf('s');
    clearBusLifts();
    take(0, ['s', 'l'], 's', [voiced('s', [sawLayer(0.4)], 0.1), voiced('l', [sawLayer(0.7)], 1)]);
    expect(liftOf('s')).toBe(first);
  });

  it('gives a robot that sings a part but the tune, or no singer, its floor lift alone', () => {
    take(0, ['s', 'l'], null);
    expect(liftOf('s')).toBe(10 ** (floorLiftDb(levelOf(singer)) / 20));
    expect(liftOf('l')).toBe(10 ** (floorLiftDb(levelOf(loud)) / 20));
  });

  it('is taken once a measure: a second call on the same measure hands back nothing and moves nothing', () => {
    expect(take(4, ['s', 'l'])).toEqual(new Set(['s']));
    const lift = liftOf('s');
    expect(takeSingerLifts(4, roster, undefined, ['s', 'l'], everyone)).toEqual(new Set());
    expect(liftOf('s')).toBe(lift);
  });

  it('hands back the singer whose lift moved, and loses the lift on the next measure when it no longer sings', () => {
    const floor = 10 ** (floorLiftDb(levelOf(singer)) / 20);
    expect(take(0, ['s', 'l'])).toEqual(new Set(['s']));
    expect(liftOf('s')).toBeGreaterThan(floor);
    expect(takeSingerLifts(1, roster, undefined, ['s', 'l'], everyone)).toEqual(new Set(['s']));
    expect(liftOf('s')).toBe(floor);
  });

  it('answers the singer\'s lift before the lead\'s and the floor\'s, and drops it under dropSingerLifts', () => {
    take(0, ['s', 'l']);
    const lifted = liftOf('s');
    expect(dropSingerLifts()).toEqual(new Set(['s']));
    expect(liftOf('s')).toBeLessThan(lifted);
    expect(liftOf('s')).toBe(10 ** (floorLiftDb(levelOf(singer)) / 20));
  });

  it('a singer with no voice is not lifted, and clearBusLifts drops the lift with the world', () => {
    expect(takeSingerLifts(0, roster, 's', ['s', 'l'], (id) => id !== 's')).toEqual(new Set());
    expect(liftOf('s')).toBe(1);
    take(1, ['s', 'l']);
    clearBusLifts();
    expect(liftOf('s')).toBe(1);
  });
});

describe("takeSingerRoom and singerRoomOf: every robot but the tune's singer, while it sings (Task 53)", () => {
  it('is 1 for everyone until a singer is taken', () => {
    expect(singerRoomOf('s')).toBe(1);
    expect(singerRoomOf('l')).toBe(1);
  });

  const ALL = ['s', 't', 'l'];

  it('dips every robot but the singer by SINGER_ROOM_DIP_GAIN while it sings the tune', () => {
    takeSingerRoom('s', ALL);
    expect(singerRoomOf('s')).toBe(1);
    expect(singerRoomOf('l')).toBe(SINGER_ROOM_DIP_GAIN);
    expect(singerRoomOf('anyone else, out or not')).toBe(SINGER_ROOM_DIP_GAIN);
    expect(dbOf(SINGER_ROOM_DIP_GAIN)).toBeCloseTo(SINGER_ROOM_DIP_DB, 10);
  });

  it('dips nobody when no singer sings the tune, and hands back the robots whose share moved', () => {
    expect(takeSingerRoom(undefined, ALL)).toEqual(new Set());
    expect(takeSingerRoom('s', ALL), 'every robot but the singer comes down').toEqual(new Set(['t', 'l']));
    expect(takeSingerRoom('s', ALL), 'the same singer moves nothing').toEqual(new Set());
    expect(takeSingerRoom('t', ALL), 'one singer for another: the two swap, the rest stay down').toEqual(new Set(['s', 't']));
    expect(singerRoomOf('s')).toBe(SINGER_ROOM_DIP_GAIN);
    expect(singerRoomOf('t')).toBe(1);
    expect(takeSingerRoom(undefined, ALL), 'nobody singing: every robot but the old singer comes back').toEqual(new Set(['s', 'l']));
    expect(singerRoomOf('s')).toBe(1);
  });

  it('is not a lift: liftOf does not read it, and clearBusLifts drops it with the world', () => {
    takeSingerRoom('s', ALL);
    expect(liftOf('l')).toBe(1);
    clearBusLifts();
    expect(singerRoomOf('l')).toBe(1);
  });
});
