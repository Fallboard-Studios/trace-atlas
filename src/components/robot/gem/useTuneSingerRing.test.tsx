// ========================================
// IMPORTS
// ========================================
import { useRef } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

// A recording gsap mock (overrides vitest.setup.ts's global no-op): the module-level `to()` this hook calls applies
// its `opacity` var to the target's style at once, synchronously — enough to see what the hook asked for without a
// real GSAP runtime (same recipe useHaloMotion.test.tsx uses for its own timeline).
const toCalls: Array<{ target: SVGElement; vars: Record<string, unknown> }> = [];
vi.mock('gsap', () => {
  const to = (target: SVGElement, vars: Record<string, unknown>) => {
    toCalls.push({ target, vars });
    target.style.opacity = String(vars.opacity);
    return { kill: vi.fn() };
  };
  return { default: { to }, to };
});

import { useTuneSingerRing } from './useTuneSingerRing';
import { onTuneSinging } from '../../../engine/tuneSingerEvents';

vi.mock('../../../engine/tuneSingerEvents', () => ({ onTuneSinging: vi.fn() }));

afterEach(() => {
  cleanup();
  toCalls.length = 0;
  vi.mocked(onTuneSinging).mockReset();
});

/** A `g.gem` with one `.gem__tune-ring` child, and the hook wired to it. */
function Harness({ robotId, enabled }: { robotId: string; enabled: boolean }) {
  const root = useRef<SVGGElement>(null);
  useTuneSingerRing({ root, robotId, enabled });
  return (
    <svg>
      <g ref={root} className="gem">
        <ellipse className="gem__tune-ring" opacity={0} />
      </g>
    </svg>
  );
}

describe('useTuneSingerRing', () => {
  it('subscribes under the robot id when enabled, and fades the ring to visible once told it is singing', () => {
    let notify: ((singing: boolean) => void) | undefined;
    vi.mocked(onTuneSinging).mockImplementation((robotId, listener) => {
      expect(robotId).toBe('r1');
      notify = listener;
      return vi.fn();
    });
    const { container } = render(<Harness robotId="r1" enabled />);
    const ring = container.querySelector<SVGElement>('.gem__tune-ring')!;
    // Before any notify, the gsap mock has not run: the ring's own `opacity={0}` attribute (React's) is what shows.
    expect(ring.style.opacity).toBe('');
    expect(ring.getAttribute('opacity')).toBe('0');
    notify!(true);
    expect(ring.style.opacity).toBe('1');
    notify!(false);
    expect(ring.style.opacity).toBe('0');
  });

  it('registers nothing when disabled (the avatar, a card)', () => {
    render(<Harness robotId="r1" enabled={false} />);
    expect(onTuneSinging).not.toHaveBeenCalled();
  });

  it('unsubscribes on unmount', () => {
    const unsubscribe = vi.fn();
    vi.mocked(onTuneSinging).mockReturnValue(unsubscribe);
    const { unmount } = render(<Harness robotId="r1" enabled />);
    expect(unsubscribe).not.toHaveBeenCalled();
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('re-subscribes under the new id on a robotId change, leaving the old subscription behind', () => {
    const unsubscribeA = vi.fn();
    vi.mocked(onTuneSinging).mockReturnValueOnce(unsubscribeA);
    const { rerender } = render(<Harness robotId="a" enabled />);
    expect(onTuneSinging).toHaveBeenCalledTimes(1);
    expect(vi.mocked(onTuneSinging).mock.calls[0]![0]).toBe('a');

    const unsubscribeB = vi.fn();
    vi.mocked(onTuneSinging).mockReturnValueOnce(unsubscribeB);
    rerender(<Harness robotId="b" enabled />);
    expect(unsubscribeA).toHaveBeenCalledTimes(1);
    expect(onTuneSinging).toHaveBeenCalledTimes(2);
    expect(vi.mocked(onTuneSinging).mock.calls[1]![0]).toBe('b');
  });
});
