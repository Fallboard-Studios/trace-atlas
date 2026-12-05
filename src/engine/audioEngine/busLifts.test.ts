import { beforeEach, describe, expect, it } from 'vitest';
import { BEHIND_VOLUME } from './headroom';
import { clearBusLifts, dropGroupLevels, groupLevelOf, takeGroupLevels } from './busLifts';
import type { Part } from '../sectionGroups';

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
