// ========================================
// useGlowPulse — the glow swells with the robot's own notes (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4, Task 27c)
// ========================================
// Real GSAP. The pulse's timeline is driven by hand through its registered key (`glow-pulse-${id}`), so no test waits
// on a frame. What is read is the level the timeline writes on the body's root as `--gem-glow-pulse`.
import { useRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

vi.unmock('gsap');
// One GSAP, as in the built app (the real-GSAP useGSAP recipe).
gsap.registerPlugin(useGSAP);

import { useGlowPulse, GLOW_PULSE_VAR } from './useGlowPulse';
import { POWER_GLOW_VAR } from './usePowerMotion';
import { GLOW_PULSE_FALL_SECONDS, GLOW_PULSE_FLOOR, GLOW_PULSE_RISE_SECONDS } from '../../../constants';
import {
  getTimeline,
  getTimelineScope,
  killAllTimelines,
  pauseWorldTimelines,
  resumeWorldTimelines,
  timelineMap,
} from '../../../animation/timelineMap';
import { emitRobotNote, hasRobotNoteListener } from '../../../engine/noteEvents';

// ========================================
// FIXTURES
// ========================================
const KEY = 'glow-pulse-r1';
const RISE = GLOW_PULSE_RISE_SECONDS;
const FALL = GLOW_PULSE_FALL_SECONDS;
const FLOOR = GLOW_PULSE_FLOOR;

function Harness({ robotId = 'r1', enabled = true }: { robotId?: string; enabled?: boolean }) {
  const ref = useRef<SVGGElement>(null);
  useGlowPulse({ root: ref, robotId, enabled });
  return (
    <svg>
      <g className="gem" ref={ref} />
    </svg>
  );
}

function root(container: HTMLElement): SVGGElement {
  const el = container.querySelector<SVGGElement>('g.gem');
  if (!el) throw new Error('no gem root');
  return el;
}

/** The raw value written, '' when nothing has been. */
const raw = (container: HTMLElement) => root(container).style.getPropertyValue(GLOW_PULSE_VAR);
const pulse = (container: HTMLElement) => Number(raw(container));

/** The registered pulse timeline, moved to `seconds` from its start and held there (paused), so the ticker does not
 *  carry it on before the next read or note. */
function pulseTo(seconds: number): void {
  const tl = getTimeline(KEY);
  if (!tl) throw new Error('no pulse timeline registered');
  act(() => {
    // `pause(seconds)` would suppress the onUpdate that writes the level; pause, then seek.
    tl.pause();
    tl.time(seconds);
  });
}

function note(lead: number, robotId = 'r1'): void {
  act(() => emitRobotNote(robotId, { lead, duration: 0.2, at: 1, note: 'C4' }));
}

const reduceMotion = () =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));

// ========================================
// TESTS
// ========================================
describe('useGlowPulse — the glow swells with its robot’s own notes (§1.15 step 4)', () => {
  beforeEach(() => {
    killAllTimelines();
  });

  afterEach(() => {
    cleanup();
    resumeWorldTimelines();
    killAllTimelines();
    vi.unstubAllGlobals();
  });

  it('mounting writes the floor and listens to its robot’s notes', () => {
    const { container } = render(<Harness />);
    expect(pulse(container)).toBeCloseTo(FLOOR, 10);
    expect(hasRobotNoteListener('r1')).toBe(true);
  });

  it('a note swells the level at its lead: the floor until then, 1 by lead + rise, the floor again by lead + rise + fall', () => {
    const { container } = render(<Harness />);
    const lead = 0.2;
    note(lead);
    expect(getTimelineScope(KEY)).toBe('world');
    pulseTo(0);
    expect(pulse(container)).toBeCloseTo(FLOOR, 5);
    pulseTo(lead - 0.01);
    expect(pulse(container)).toBeCloseTo(FLOOR, 5);
    pulseTo(lead + RISE / 2);
    expect(pulse(container)).toBeGreaterThan(FLOOR);
    pulseTo(lead + RISE);
    expect(pulse(container)).toBeCloseTo(1, 5);
    pulseTo(lead + RISE + FALL / 2);
    const mid = pulse(container);
    expect(mid).toBeGreaterThan(FLOOR);
    expect(mid).toBeLessThan(1);
    pulseTo(lead + RISE + FALL);
    expect(pulse(container)).toBeCloseTo(FLOOR, 5);
  });

  it('the level never goes above 1 or below the floor through a swell', () => {
    const { container } = render(<Harness />);
    note(0.15);
    const end = 0.15 + RISE + FALL;
    for (let i = 0; i <= 200; i += 1) {
      pulseTo((end * i) / 200);
      expect(pulse(container)).toBeLessThanOrEqual(1 + 1e-9);
      expect(pulse(container)).toBeGreaterThanOrEqual(FLOOR - 1e-9);
    }
  });

  it('a second note landing mid-fall rises from the level it finds, never dropping to the floor first', () => {
    const { container } = render(<Harness />);
    note(0.1);
    pulseTo(0.1 + RISE + FALL / 3);
    const found = pulse(container);
    expect(found).toBeGreaterThan(FLOOR + 0.05);
    expect(found).toBeLessThan(1 - 0.05);
    note(0.1);
    // Until the second note lands the first one's fall carries on from where it was found, smoothly.
    pulseTo(0);
    expect(pulse(container)).toBeCloseTo(found, 10);
    pulseTo(0.1);
    const landed = pulse(container);
    expect(landed).toBeLessThanOrEqual(found);
    expect(landed).toBeGreaterThan(FLOOR + 0.05);
    // From the level it finds when it lands it rises to 1, never dropping first.
    let last = landed;
    for (let i = 1; i <= 40; i += 1) {
      pulseTo(0.1 + (RISE * i) / 40);
      const v = pulse(container);
      expect(v).toBeGreaterThanOrEqual(last - 1e-9);
      last = v;
    }
    expect(pulse(container)).toBeCloseTo(1, 5);
  });

  it('a note announced before the last one lands does not cancel its swell', () => {
    const { container } = render(<Harness />);
    note(0.2);
    pulseTo(0.1);
    // The second is told of now, 0.1 s before the first sounds, and sounds 0.3 s from now.
    note(0.3);
    pulseTo(0.1 + RISE);
    expect(pulse(container)).toBeCloseTo(1, 5);
    // Mid-fall of the first, the second lands and rises from there.
    pulseTo(0.3 - 0.01);
    const before = pulse(container);
    expect(before).toBeLessThan(1);
    pulseTo(0.3 + RISE);
    expect(pulse(container)).toBeCloseTo(1, 5);
    pulseTo(0.3 + RISE + FALL);
    expect(pulse(container)).toBeCloseTo(FLOOR, 5);
  });

  it('another robot’s note moves nothing', () => {
    const { container } = render(<Harness />);
    note(0.1, 'r2');
    expect(getTimeline(KEY)).toBeUndefined();
    expect(pulse(container)).toBeCloseTo(FLOOR, 10);
  });

  it('writes only its own level, never the power level', () => {
    const { container } = render(<Harness />);
    note(0.1);
    pulseTo(0.1 + RISE);
    expect(root(container).style.getPropertyValue(POWER_GLOW_VAR)).toBe('');
  });

  it('under reduced motion it writes 1 and never listens', () => {
    reduceMotion();
    const { container } = render(<Harness />);
    expect(pulse(container)).toBe(1);
    expect(hasRobotNoteListener('r1')).toBe(false);
    note(0.1);
    expect(getTimeline(KEY)).toBeUndefined();
  });

  it('disabled, it writes nothing and never listens', () => {
    const { container } = render(<Harness enabled={false} />);
    expect(raw(container)).toBe('');
    expect(hasRobotNoteListener('r1')).toBe(false);
  });

  it('unmount unsubscribes and leaves no glow-pulse timeline', () => {
    const { unmount } = render(<Harness />);
    note(0.1);
    expect(getTimeline(KEY)).toBeDefined();
    unmount();
    expect(hasRobotNoteListener('r1')).toBe(false);
    expect([...timelineMap.keys()].filter((k) => k.startsWith('glow-pulse-'))).toEqual([]);
  });

  it('the world’s power-off pause holds the level where it stands', () => {
    const { container } = render(<Harness />);
    note(0.1);
    const tl = getTimeline(KEY)!;
    // A plain seek, left playing, so the pause below is the world's.
    act(() => {
      tl.time(0.1 + RISE + FALL / 4);
    });
    expect(tl.paused()).toBe(false);
    act(() => pauseWorldTimelines());
    expect(tl.paused()).toBe(true);
    const held = pulse(container);
    // A note told of while the world is paused rebuilds the timeline paused, and the level stays.
    note(0.1);
    expect(getTimeline(KEY)?.paused()).toBe(true);
    expect(pulse(container)).toBe(held);
  });
});
