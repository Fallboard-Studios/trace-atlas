import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

vi.mock('@/utils/localeHelpers', () => ({ useActiveLocaleId: () => 'loc' }));

import { useIsChair } from './useIsChair';
import { useLocaleStore } from '@/stores/localeStore';
import type { LaidGroup, SongState } from '@/types/song';

// ========================================
// useIsChair READS THE SECTION'S OWN GROUPS (docs/specs/HOW_BUSY.md §1.8; Task 27)
// ========================================
// The screen's dim and the sound read one function with one set: seatsAt over the active locale's roster, with ownIds
// of the locale's playing section. A company behind laid on its members' own melodies has no seats, so none of its
// members is a chair; the company in front sings by seat.

const OUT = { docking: 'active', activity: 'working' } as const;
/** A company member out, of company c1 unless given. */
const member = (id: string, companyId = 'c1', extra: Record<string, unknown> = {}) => ({ id, companyId, batteryLevel: 100, ...OUT, ...extra });
const group = (ids: string[], extra: Partial<LaidGroup> = {}): LaidGroup => ({ ids, from: 0, to: 15, weight: 1, ...extra });
/** The section playing: laid on measure 0 for 16 bars, its groups the group in front first. */
const songWith = (groups: LaidGroup[], start = 0): SongState => ({
  songIndex: 0,
  section: { index: 0, start, bars: 16, hold: 2, map: [50, 50], take: 1, groups, singers: [] },
});

/** The active locale with `robots` and, if given, `song`. */
function seed(robots: Array<ReturnType<typeof member>>, song?: SongState) {
  useLocaleStore.setState({ locales: { loc: { id: 'loc', robots, ...(song ? { song } : {}) } } } as never);
}

/** The hook for `robotId`, and how many times it has rendered. */
function chairOf(robotId: string) {
  let renders = 0;
  const hook = renderHook(() => {
    renders += 1;
    return useIsChair(robotId);
  });
  return { hook, renders: () => renders };
}

/** A company c1 of two out behind a front company f1 of two, c1 laid on its own melodies or not. */
const FOUR = () => [member('f1', 'f'), member('f2', 'f'), member('m1'), member('m2')];
const ownBehind = () => songWith([group(['f1', 'f2']), group(['m1', 'm2'], { own: true })]);
const seatedBehind = () => songWith([group(['f1', 'f2']), group(['m1', 'm2'])]);
const inFront = (start = 0) => songWith([group(['m1', 'm2']), group(['f1', 'f2'])], start);

describe('useIsChair (HOW_BUSY Task 27)', () => {
  beforeEach(() => {
    useLocaleStore.setState({ locales: {} } as never);
  });

  it('a member of a company behind on its own melodies is no chair', () => {
    seed(FOUR(), ownBehind());
    expect(chairOf('m2').hook.result.current).toBe(false);
  });

  it('a second member of a company behind that sings by seat is a chair', () => {
    seed(FOUR(), seatedBehind());
    expect(chairOf('m2').hook.result.current).toBe(true);
  });

  it('a second member of the company in front is a chair', () => {
    seed(FOUR(), inFront());
    expect(chairOf('m2').hook.result.current).toBe(true);
    expect(chairOf('f2').hook.result.current).toBe(true);
  });

  it('with no song on the locale the seats are today\'s: the second member out is a chair', () => {
    seed(FOUR());
    expect(chairOf('m2').hook.result.current).toBe(true);
  });

  it('a robot moved into a company on its own melodies mid-section is a lead alone, no chair', () => {
    // m3 joined c1 after the section's first bar, so it is in none of its groups: seated among the members not on
    // their own melodies, alone.
    seed([...FOUR(), member('m3')], ownBehind());
    expect(chairOf('m3').hook.result.current).toBe(false);
  });

  it('the answer flips on the section\'s first bar, both ways, and the hook renders once for each flip', () => {
    seed(FOUR(), ownBehind());
    const { hook, renders } = chairOf('m2');
    expect(hook.result.current).toBe(false);
    const before = renders();
    act(() => useLocaleStore.getState().setLocaleData('loc', { song: inFront(16) }));
    expect(hook.result.current).toBe(true);
    expect(renders()).toBe(before + 1);
    act(() => useLocaleStore.getState().setLocaleData('loc', { song: { ...ownBehind(), section: { ...ownBehind().section, start: 32 } } }));
    expect(hook.result.current).toBe(false);
    expect(renders()).toBe(before + 2);
  });

  it('a new section that changes no answer, and a battery tick, do not re-render it', () => {
    seed(FOUR(), ownBehind());
    const { hook, renders } = chairOf('m1');
    expect(hook.result.current).toBe(false);
    const before = renders();
    // m1 would lead in either section: no flip.
    act(() => useLocaleStore.getState().setLocaleData('loc', { song: inFront(16) }));
    act(() => useLocaleStore.getState().updateRobot('loc', 'm2', { batteryLevel: 40 }));
    expect(hook.result.current).toBe(false);
    expect(renders()).toBe(before);
  });
});
