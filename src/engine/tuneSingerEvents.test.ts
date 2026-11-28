import { afterEach, describe, expect, it, vi } from 'vitest';

import { getTuneSinger, onTuneSinger, setTuneSinger } from './tuneSingerEvents';

describe('tuneSingerEvents: who sings the world tune, engine to picture (the dev-only ?showlead mark)', () => {
  afterEach(() => setTuneSinger(null));

  it('starts with nobody singing', () => {
    expect(getTuneSinger()).toBeNull();
  });

  it('tells each listener of a change, and reads it back', () => {
    const one = vi.fn();
    const two = vi.fn();
    onTuneSinger(one);
    onTuneSinger(two);
    setTuneSinger('robot-3');
    expect(getTuneSinger()).toBe('robot-3');
    setTuneSinger(null);
    expect(one.mock.calls).toEqual([['robot-3'], [null]]);
    expect(two.mock.calls).toEqual([['robot-3'], [null]]);
  });

  it('tells nobody when the singer has not changed', () => {
    const listener = vi.fn();
    onTuneSinger(listener);
    setTuneSinger('robot-3');
    setTuneSinger('robot-3');
    setTuneSinger(null);
    setTuneSinger(null);
    expect(listener.mock.calls).toEqual([['robot-3'], [null]]);
  });

  it('stops telling a listener once it unsubscribes, and leaves the others', () => {
    const gone = vi.fn();
    const stays = vi.fn();
    const off = onTuneSinger(gone);
    onTuneSinger(stays);
    off();
    setTuneSinger('robot-1');
    expect(gone).not.toHaveBeenCalled();
    expect(stays).toHaveBeenCalledWith('robot-1');
  });

  it('a listener that throws costs neither the caller nor the next listener', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const next = vi.fn();
    onTuneSinger(() => {
      throw new Error('boom');
    });
    onTuneSinger(next);
    expect(() => setTuneSinger('robot-2')).not.toThrow();
    expect(next).toHaveBeenCalledWith('robot-2');
    quiet.mockRestore();
  });
});
