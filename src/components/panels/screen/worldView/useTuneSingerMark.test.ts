import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const marked = vi.hoisted(() => ({ on: true }));
vi.mock('@/utils/debugParams', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/debugParams')>()),
  isSingerMarked: () => marked.on,
}));

import { useTuneSingerMark } from './useTuneSingerMark';

import { setTuneSinger } from '@/engine/tuneSingerEvents';
import { deleteRef, setRef } from '@/utils/refs';

const ATTR = 'data-tune-singer';

describe('useTuneSingerMark: the dev-only ?showlead mark on the robot singing the world tune', () => {
  let movers: Record<string, HTMLDivElement>;

  beforeEach(() => {
    marked.on = true;
    movers = { a: document.createElement('div'), b: document.createElement('div') };
    for (const [id, el] of Object.entries(movers)) setRef(`robot-${id}`, el);
  });

  afterEach(() => {
    setTuneSinger(null);
    for (const id of Object.keys(movers)) deleteRef(`robot-${id}`);
  });

  it('marks the singer mover, moves the mark to the next singer, and takes it off when nobody sings', () => {
    renderHook(() => useTuneSingerMark());
    setTuneSinger('a');
    expect(movers.a.hasAttribute(ATTR)).toBe(true);
    expect(movers.b.hasAttribute(ATTR)).toBe(false);
    setTuneSinger('b');
    expect(movers.a.hasAttribute(ATTR)).toBe(false);
    expect(movers.b.hasAttribute(ATTR)).toBe(true);
    setTuneSinger(null);
    expect(movers.b.hasAttribute(ATTR)).toBe(false);
  });

  it('marks a robot already singing when it mounts, and takes the mark off when it unmounts', () => {
    setTuneSinger('a');
    const { unmount } = renderHook(() => useTuneSingerMark());
    expect(movers.a.hasAttribute(ATTR)).toBe(true);
    unmount();
    expect(movers.a.hasAttribute(ATTR)).toBe(false);
    setTuneSinger('b');
    expect(movers.b.hasAttribute(ATTR)).toBe(false);
  });

  it('a singer with no mover is no error, and its mover is not marked later by mistake', () => {
    renderHook(() => useTuneSingerMark());
    expect(() => setTuneSinger('not-in-the-water')).not.toThrow();
    setTuneSinger('a');
    expect(movers.a.hasAttribute(ATTR)).toBe(true);
  });

  it('marks nothing without ?showlead', () => {
    marked.on = false;
    renderHook(() => useTuneSingerMark());
    setTuneSinger('a');
    expect(movers.a.hasAttribute(ATTR)).toBe(false);
  });
});
