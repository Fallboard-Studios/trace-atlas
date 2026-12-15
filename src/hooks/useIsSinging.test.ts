import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

vi.mock('@/utils/localeHelpers', () => ({ useActiveLocaleId: () => 'loc' }));

import { useIsSinging } from './useIsSinging';
import { useLocaleStore } from '@/stores/localeStore';
import type { LaidSinger, SongState } from '@/types/song';

// ========================================
// useIsSinging READS THE LAID SECTION ALONE (docs/specs/THE_SINGER.md §1.12; Task 42)
// ========================================
// True while the section playing has the robot as the singer that `sings` (the one whose voice carries the tune). A
// singer out on its own melody is not; neither is the lead that sings in a world with no freelancer (Open Question
// 29), which nothing lays.

const singer = (id: string, extra: Partial<LaidSinger> = {}): LaidSinger => ({ id, cast: 'main', from: 0, to: 15, ...extra });
/** The section playing, its singers as given. */
const songWith = (singers: LaidSinger[], start = 0): SongState => ({
  songIndex: 0,
  section: { index: 0, start, bars: 16, hold: 2, map: [50, 50], take: 1, groups: [], singers },
});

/** The active locale with robots `ids` and, if given, `song`. */
function seed(ids: string[], song?: SongState) {
  const robots = ids.map((id) => ({ id, batteryLevel: 100, docking: 'active', activity: 'working' }));
  useLocaleStore.setState({ locales: { loc: { id: 'loc', robots, ...(song ? { song } : {}) } } } as never);
}

/** The hook for `robotId`, and how many times it has rendered. */
function singingOf(robotId: string) {
  let renders = 0;
  const hook = renderHook(() => {
    renders += 1;
    return useIsSinging(robotId);
  });
  return { hook, renders: () => renders };
}

describe('useIsSinging (THE_SINGER Task 42)', () => {
  beforeEach(() => {
    useLocaleStore.setState({ locales: {} } as never);
  });

  it('is true for the robot cast for the tune of the section playing', () => {
    seed(['a', 'b'], songWith([singer('a', { sings: true }), singer('b', { cast: 'chorus' })]));
    expect(singingOf('a').hook.result.current).toBe(true);
  });

  it('is false for a singer out on its own melody, and for a robot that is no singer', () => {
    seed(['a', 'b', 'c'], songWith([singer('a', { sings: true }), singer('b', { cast: 'chorus' })]));
    expect(singingOf('b').hook.result.current).toBe(false);
    expect(singingOf('c').hook.result.current).toBe(false);
  });

  it('is false in a section that sings nothing, and with no song', () => {
    seed(['a'], songWith([singer('a')]));
    expect(singingOf('a').hook.result.current).toBe(false);
    seed(['a']);
    expect(singingOf('a').hook.result.current).toBe(false);
    seed(['a'], songWith([]));
    expect(singingOf('a').hook.result.current).toBe(false);
  });

  it('is false with no locale at all', () => {
    expect(singingOf('a').hook.result.current).toBe(false);
  });

  it('follows the store: the next section laid with another singer changes the answer, one render each way', () => {
    seed(['a', 'b'], songWith([singer('a', { sings: true }), singer('b', { cast: 'chorus' })]));
    const a = singingOf('a');
    const b = singingOf('b');
    expect(a.hook.result.current).toBe(true);
    expect(b.hook.result.current).toBe(false);
    const aBefore = a.renders();
    const bBefore = b.renders();
    act(() =>
      useLocaleStore
        .getState()
        .setLocaleData('loc', { song: songWith([singer('a', { cast: 'chorus' }), singer('b', { sings: true })], 16) }),
    );
    expect(a.hook.result.current).toBe(false);
    expect(b.hook.result.current).toBe(true);
    expect(a.renders()).toBe(aBefore + 1);
    expect(b.renders()).toBe(bBefore + 1);
  });

  it('a battery tick does not re-render it', () => {
    seed(['a'], songWith([singer('a', { sings: true })]));
    const { hook, renders } = singingOf('a');
    const before = renders();
    act(() => useLocaleStore.getState().updateRobot('loc', 'a', { batteryLevel: 40 }));
    expect(hook.result.current).toBe(true);
    expect(renders()).toBe(before);
  });
});
