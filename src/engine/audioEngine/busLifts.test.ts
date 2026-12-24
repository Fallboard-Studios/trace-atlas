import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BEHIND_VOLUME,
  LOUDNESS_LIFT_MAX_DB,
  SINGER_MARGIN_DB,
  SINGER_ROOM_DIP_DB,
  SINGER_ROOM_DIP_GAIN,
  SINGER_ROOM_DIP_STEP_DB,
  singerRoomDipDb,
} from './headroom';
import {
  clearBusLifts,
  deepenSingerRoom,
  dropGroupLevels,
  dropSingerLifts,
  groupLevelOf,
  liftAddedAsSinger,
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

  describe('the added part gets half the singer’s lift (his, 2026-12-17, "half that boost")', () => {
    const mid = voiced('m', [sawLayer(0.5)]);
    const among = [singer, loud, mid];
    const ids = ['s', 'l', 'm'];
    const takeAdded = (measure: number, added: readonly string[], singerId: string | null = 's', pool = among, out = ids) => {
      takeFloorLifts(out, pool);
      return takeSingerLifts(measure, pool, singerId ?? undefined, out, everyone, added);
    };
    const floorOf = (robot: Robot) => floorLiftDb(levelOf(robot));

    it('is half the singer’s lift in dB: a robot on an added part sits halfway between its floor lift and the singer’s', () => {
      takeAdded(0, ['m']);
      const lift = dbOf(liftOf('s'));
      // preconditions: the singer has a real lift, and half of it is over the added part's own floor lift
      expect(lift).toBeGreaterThan(1);
      expect(lift).toBeLessThan(LOUDNESS_LIFT_MAX_DB);
      expect(lift / 2).toBeGreaterThan(floorOf(mid));
      expect(dbOf(liftOf('m'))).toBeCloseTo(lift / 2, 10);
    });

    it('is not the singer’s lift and not the floor lift alone', () => {
      takeAdded(0, ['m']);
      expect(liftOf('m')).toBeLessThan(liftOf('s'));
      expect(liftOf('m')).toBeGreaterThan(10 ** (floorOf(mid) / 20));
    });

    it('leaves the singer as it was: 3 dB over the loudest other robot, read without the added part’s lift', () => {
      takeAdded(0, ['m']);
      const alone = liftOf('s');
      clearBusLifts();
      takeAdded(0, []);
      expect(liftOf('s')).toBe(alone);
    });

    it('never puts it within half the margin of the singer: a voice as loud as the others is held half the margin under it', () => {
      // a quiet singer over two loud voices: its lift puts it 3 dB over them, and half of that would put the added part
      // (a loud voice itself) nearly level with it
      const quiet = voiced('q', [sawLayer(0.25)]);
      const added = voiced('a', [sawLayer(0.7)]);
      const other = voiced('o', [sawLayer(0.7)]);
      takeAdded(0, ['a'], 'q', [quiet, added, other], ['q', 'a', 'o']);
      const carriedOf = (robot: Robot) => levelOf(robot) + dbOf(liftOf(robot.id));
      expect(dbOf(liftOf('q')) / 2, 'precondition: half the lift alone would be over the cap').toBeGreaterThan(
        carriedOf(quiet) - SINGER_MARGIN_DB / 2 - levelOf(added) + 0.5
      );
      expect(carriedOf(added)).toBeCloseTo(carriedOf(quiet) - SINGER_MARGIN_DB / 2, 10);
    });

    it('keeps its floor lift where the singer needs no lift of its own', () => {
      const roar = voiced('r', [sawLayer(0.9), sawLayer(0.9)]);
      const hush = voiced('h', [sawLayer(0.05)]);
      takeAdded(0, ['h'], 'r', [roar, hush], ['r', 'h']);
      expect(liftOf('r')).toBe(10 ** (floorLiftDb(levelOf(roar)) / 20));
      expect(liftOf('h')).toBe(10 ** (floorLiftDb(levelOf(hush)) / 20));
    });

    it('hands back the added part with the robots whose lift moved, and loses it on the measure it is not added', () => {
      expect(takeAdded(0, ['m'])).toEqual(new Set(['s', 'm']));
      const lifted = liftOf('m');
      expect(takeAdded(0, ['m']), 'taken once a measure').toEqual(new Set());
      expect(takeAdded(1, [])).toEqual(new Set(['m']));
      expect(liftOf('m')).toBeLessThan(lifted);
      expect(liftOf('m')).toBe(10 ** (floorOf(mid) / 20));
    });

    it('is nothing where nobody sings the tune, for a robot with no voice, or for the singer itself', () => {
      takeAdded(0, ['m'], null);
      expect(liftOf('m')).toBe(10 ** (floorOf(mid) / 20));
      clearBusLifts();
      takeFloorLifts(ids, among);
      takeSingerLifts(0, among, 's', ids, (id) => id !== 'm', ['m']);
      expect(liftOf('m'), 'with no voice taken here it has the floor lift alone, no half of the singer\'s').toBe(10 ** (floorOf(mid) / 20));
      clearBusLifts();
      takeAdded(0, ['s']);
      expect(dbOf(liftOf('s')), 'the singer is not halved by being named').toBeGreaterThan(1);
      expect(carried(singer)).toBeCloseTo(carried(loud) + SINGER_MARGIN_DB, 10);
    });

    it('is dropped with the singer’s lift under dropSingerLifts', () => {
      takeAdded(0, ['m']);
      expect(dropSingerLifts()).toEqual(new Set(['s', 'm']));
      expect(liftOf('m')).toBe(10 ** (floorOf(mid) / 20));
    });

    // docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 21i (spec §7.1, ruling 13): on the listening board, singer B
    // (the added part) takes singer A's raise, over the band out: not half of it, and not held under singer A.
    describe('liftAddedAsSinger: singer A’s raise for the added part, dev only (listening board Task 21i)', () => {
      afterEach(() => {
        liftAddedAsSinger(false, true);
      });

      const carriedOf = (robot: Robot) => levelOf(robot) + dbOf(liftOf(robot.id));

      it('lifts the added part SINGER_MARGIN_DB over the loudest robot of the band out, as the singer is', () => {
        liftAddedAsSinger(true, true);
        takeAdded(0, ['m']);
        expect(dbOf(liftOf('m')), 'precondition: a real lift, over its floor lift').toBeGreaterThan(floorOf(mid) + 0.5);
        expect(dbOf(liftOf('m')), 'precondition: short of the cap').toBeLessThan(LOUDNESS_LIFT_MAX_DB);
        expect(carriedOf(mid)).toBeCloseTo(carriedOf(loud) + SINGER_MARGIN_DB, 10);
      });

      it('does not count the singer among the band: beside a loud singer it sits over the band, not over the singer', () => {
        const roar = voiced('r', [sawLayer(0.9), sawLayer(0.9)]);
        const band = voiced('b', [sawLayer(0.45)]);
        const pool = [roar, band, mid];
        liftAddedAsSinger(true, true);
        takeAdded(0, ['m'], 'r', pool, ['r', 'b', 'm']);
        expect(dbOf(liftOf('m')), 'precondition: a real lift, over its floor lift').toBeGreaterThan(floorOf(mid) + 0.5);
        expect(carriedOf(mid)).toBeCloseTo(carriedOf(band) + SINGER_MARGIN_DB, 10);
      });

      it('is not held under the singer: a voice as loud as the band sits level with singer A', () => {
        const added = voiced('a', [sawLayer(0.7)]);
        const pool = [singer, loud, added];
        liftAddedAsSinger(true, true);
        takeAdded(0, ['a'], 's', pool, ['s', 'l', 'a']);
        expect(carriedOf(added)).toBeCloseTo(carriedOf(loud) + SINGER_MARGIN_DB, 10);
        expect(carriedOf(added), 'the app would hold it half the margin under').toBeGreaterThan(carriedOf(singer) - SINGER_MARGIN_DB / 2 + 0.5);
      });

      it('leaves singer A’s lift as it is without it', () => {
        takeAdded(0, ['m']);
        const half = liftOf('s');
        clearBusLifts();
        liftAddedAsSinger(true, true);
        takeAdded(0, ['m']);
        expect(liftOf('s')).toBe(half);
      });

      it('keeps the floor lift for an added voice already SINGER_MARGIN_DB over the band', () => {
        const roar = voiced('r', [sawLayer(0.9), sawLayer(0.9)]);
        const hush = voiced('h', [sawLayer(0.05)]);
        liftAddedAsSinger(true, true);
        takeAdded(0, ['r'], 's', [singer, roar, hush], ['s', 'r', 'h']);
        expect(liftOf('r')).toBe(10 ** (floorLiftDb(levelOf(roar)) / 20));
      });

      it('turned off, or set with the dev flag off, the half lift stands', () => {
        takeAdded(0, ['m']);
        const half = liftOf('m');
        clearBusLifts();
        liftAddedAsSinger(true, false);
        takeAdded(0, ['m']);
        expect(liftOf('m'), 'dev flag off').toBe(half);
        clearBusLifts();
        liftAddedAsSinger(true, true);
        liftAddedAsSinger(false, true);
        takeAdded(0, ['m']);
        expect(liftOf('m'), 'turned off again').toBe(half);
      });

      it('is the page’s, not the world’s: clearBusLifts keeps it on', () => {
        liftAddedAsSinger(true, true);
        clearBusLifts();
        takeAdded(0, ['m']);
        expect(carriedOf(mid)).toBeCloseTo(carriedOf(loud) + SINGER_MARGIN_DB, 10);
      });
    });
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

  it('leaves the robots on an added part out of the dip: they sit at their own level beside the tune', () => {
    expect(takeSingerRoom('s', ALL, ['t']), 'only the one not on the added part comes down').toEqual(new Set(['l']));
    expect(singerRoomOf('s')).toBe(1);
    expect(singerRoomOf('t')).toBe(1);
    expect(singerRoomOf('l')).toBe(SINGER_ROOM_DIP_GAIN);
  });

  it('moves the robots whose share moved when the added part comes in and goes: the same singer, a different part', () => {
    takeSingerRoom('s', ALL);
    expect(takeSingerRoom('s', ALL, ['t']), 'the added part comes in: it comes back up').toEqual(new Set(['t']));
    expect(takeSingerRoom('s', ALL, ['t']), 'the same added part moves nothing').toEqual(new Set());
    expect(takeSingerRoom('s', ALL, ['l']), 'one added part for another: the two swap').toEqual(new Set(['t', 'l']));
    expect(takeSingerRoom('s', ALL), 'the added part goes: it goes back down').toEqual(new Set(['l']));
  });

  it('dips nobody while no singer sings the tune, whoever is on an added part, and drops the added part with the singer', () => {
    expect(takeSingerRoom(undefined, ALL, ['t'])).toEqual(new Set());
    expect(singerRoomOf('t')).toBe(1);
    takeSingerRoom('s', ALL, ['t']);
    expect(takeSingerRoom(undefined, ALL, ['t']), 'the singer goes: all but the singer and the added part come back').toEqual(new Set(['l']));
    expect(singerRoomOf('l')).toBe(1);
  });

  it('is not a lift: liftOf does not read it, and clearBusLifts drops it with the world', () => {
    takeSingerRoom('s', ALL);
    expect(liftOf('l')).toBe(1);
    clearBusLifts();
    expect(singerRoomOf('l')).toBe(1);
  });
});

// docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 21h (spec §7.1, ruling 12): the listening board's band cut, a
// further dB on the room's dip, kept under the dev flag only, for the page and not the world.
describe("deepenSingerRoom: a further dip on the robots the singer's room dips, dev only (listening board Task 21h)", () => {
  const ALL = ['s', 't', 'l', 'u', 'v'];

  afterEach(() => {
    deepenSingerRoom(0, true);
  });

  it("takes the room's dip for the band out a further dB down, for one robot out and for three", () => {
    deepenSingerRoom(-2, true);
    takeSingerRoom('s', ALL, [], ['s', 't']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(singerRoomDipDb(1) - 2, 10);
    takeSingerRoom('s', ALL, [], ['s', 't', 'l', 'v']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(singerRoomDipDb(3) - 2, 10);
    expect(dbOf(singerRoomOf('anyone else, out or not'))).toBeCloseTo(singerRoomDipDb(3) - 2, 10);
  });

  it('leaves the singer, an added part, and everyone while nobody sings, at 1', () => {
    deepenSingerRoom(-2, true);
    expect(singerRoomOf('t'), 'nobody sings yet').toBe(1);
    takeSingerRoom('s', ALL, ['u'], ['s', 't', 'u']);
    expect(singerRoomOf('s'), 'the singer').toBe(1);
    expect(singerRoomOf('u'), 'the added part').toBe(1);
    takeSingerRoom(undefined, ALL);
    expect(singerRoomOf('t'), 'nobody sings').toBe(1);
  });

  it('changes nothing with the dev flag off', () => {
    deepenSingerRoom(-2, false);
    takeSingerRoom('s', ALL, [], ['s', 't']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(singerRoomDipDb(1), 10);
  });

  it('reads a dB over 0 or not finite as 0: it never lifts the band, nor silences it', () => {
    takeSingerRoom('s', ALL, [], ['s', 't']);
    for (const db of [3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      deepenSingerRoom(-2, true);
      deepenSingerRoom(db, true);
      expect(dbOf(singerRoomOf('t')), String(db)).toBeCloseTo(singerRoomDipDb(1), 10);
    }
  });

  it("is the page's, not the world's: clearBusLifts keeps it, and 0 sets it back", () => {
    deepenSingerRoom(-2, true);
    clearBusLifts();
    takeSingerRoom('s', ALL, [], ['s', 't']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(singerRoomDipDb(1) - 2, 10);
    deepenSingerRoom(0, true);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(singerRoomDipDb(1), 10);
  });
});

describe('the dip by the band out: SINGER_ROOM_DIP_DB for one robot, one more dB for each further robot (Crawford, 2026-12-17)', () => {
  const ALL = ['s', 't', 'l', 'u', 'v'];

  it('singerRoomDipDb is the base dip for one robot out and a step more for each further one', () => {
    expect(singerRoomDipDb(1)).toBe(SINGER_ROOM_DIP_DB);
    expect(singerRoomDipDb(2)).toBe(SINGER_ROOM_DIP_DB - SINGER_ROOM_DIP_STEP_DB);
    expect(singerRoomDipDb(3)).toBe(SINGER_ROOM_DIP_DB - 2 * SINGER_ROOM_DIP_STEP_DB);
    expect(singerRoomDipDb(11)).toBe(SINGER_ROOM_DIP_DB - 10 * SINGER_ROOM_DIP_STEP_DB);
    expect(singerRoomDipDb(0), 'nobody out beside the singer: the base dip, as when no count is handed in').toBe(SINGER_ROOM_DIP_DB);
  });

  it('is 1 dB a robot in the example Crawford gave: -3, -4, -5 for one, two and three out', () => {
    expect(SINGER_ROOM_DIP_STEP_DB).toBe(1);
    expect([1, 2, 3].map(singerRoomDipDb)).toEqual([-3, -4, -5]);
  });

  it('dips each robot of the band by the dip for the band out, the singer and the added part not counted', () => {
    takeSingerRoom('s', ALL, [], ['s', 't']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(-3, 10);
    takeSingerRoom('s', ALL, [], ['s', 't', 'l']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(-4, 10);
    expect(dbOf(singerRoomOf('anyone else, out or not'))).toBeCloseTo(-4, 10);
    expect(singerRoomOf('s'), 'the singer is never dipped').toBe(1);
    takeSingerRoom('s', ALL, ['u'], ['s', 't', 'l', 'u', 'v']);
    expect(dbOf(singerRoomOf('t')), 'out: t, l, v beside the singer and the added part u').toBeCloseTo(-5, 10);
    expect(singerRoomOf('u'), 'the added part is not dipped, and not counted').toBe(1);
  });

  it('counts a robot once however many times it is named, and a robot not out not at all', () => {
    takeSingerRoom('s', ALL, [], ['s', 't', 't', 'l']);
    expect(dbOf(singerRoomOf('t'))).toBeCloseTo(-4, 10);
    takeSingerRoom('s', ALL, [], ['t']);
    expect(dbOf(singerRoomOf('v')), 'v is dipped for the one robot out, though it is not out itself').toBeCloseTo(-3, 10);
  });

  it('hands back every dipped robot when the band out grows or shrinks under the same singer, and nothing when it stays', () => {
    expect(takeSingerRoom('s', ALL, [], ['s', 't']), 'the singer comes: every other comes down').toEqual(new Set(['t', 'l', 'u', 'v']));
    expect(takeSingerRoom('s', ALL, [], ['s', 't']), 'the same band moves nothing').toEqual(new Set());
    expect(takeSingerRoom('s', ALL, [], ['s', 't', 'l']), 'one more out: every dipped robot goes a step down').toEqual(new Set(['t', 'l', 'u', 'v']));
    expect(takeSingerRoom('s', ALL, [], ['s', 'l', 't']), 'the same robots in another order move nothing').toEqual(new Set());
    expect(takeSingerRoom('s', ALL, [], ['s', 'l']), 'one fewer: every dipped robot comes up a step').toEqual(new Set(['t', 'l', 'u', 'v']));
  });

  it('leaves the added part and the singer out of a count change, and moves nobody for a count with no singer', () => {
    takeSingerRoom('s', ALL, ['u'], ['s', 't']);
    expect(takeSingerRoom('s', ALL, ['u'], ['s', 't', 'l']), 'the added part stays at 1').toEqual(new Set(['t', 'l', 'v']));
    expect(takeSingerRoom(undefined, ALL, [], ['t', 'l', 'u']), 'nobody sings: every dipped robot comes back').toEqual(new Set(['t', 'l', 'v']));
    expect(takeSingerRoom(undefined, ALL, [], ['t', 'l', 'u', 'v']), 'no singer: the count moves nobody').toEqual(new Set());
    expect(singerRoomOf('t')).toBe(1);
  });

  it('is cleared with the world: the count goes with the singer', () => {
    takeSingerRoom('s', ALL, [], ['s', 't', 'l', 'u']);
    clearBusLifts();
    takeSingerRoom('s', ALL, [], ['s', 't']);
    expect(dbOf(singerRoomOf('t')), 'a count left over from before would read -5').toBeCloseTo(-3, 10);
  });
});
