// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import gsap from 'gsap';

import {
  registerDeckScroller,
  deckCameraTargetFor,
  moveCameraTo,
  undockedRobotIds,
  pick,
  getFollowedRobotId,
  subscribeFollowedRobot,
  __deckCameraStateForTest,
  __resetDeckCameraForTest,
} from './deckCamera';
import { getTimeline, getTimelineScope, timelineMap, killAllTimelines } from './timelineMap';
import { setRef, getRef, clearRefs } from '../utils/refs';
import {
  DECK_CAMERA_COOLDOWN_MS,
  DECK_CAMERA_FOLLOW_MS,
  DECK_CAMERA_MIN_BATTERY_PCT,
  DECK_CAMERA_PAN_S,
  DECK_CAMERA_TIMELINE_ID,
} from '../constants/deckCamera';
import { useLocaleStore } from '../stores/localeStore';
import { useUIStore } from '../stores/uiStore';
import { goHome, selectEntity } from '../components/panels/screen/nav/navActions';
import { useAttenuationStyleStore } from '../stores/attenuationStyleStore';
import { DockingState, type Robot, type RobotActivity } from '../types/Robot';
import * as deckCameraModule from './deckCamera';
import { setWorldState } from '../systems/worldState';

// ----------------------------------------
// RECORDING GSAP MOCK
// ----------------------------------------
// Overrides the global mock in vitest.setup.ts: that one discards every tween's vars and has no
// getProperty, and this file needs both — `deckCameraTargetFor` reads a seeded x back via
// gsap.getProperty (Task 6), and the pan/cut tests need to see exactly what config reached
// gsap.to (Task 7, the BubbleStream.test.tsx pattern). `timeline`/`to` are vi.fn so a test can
// read `.mock.results`/`.mock.calls`; `set`/`getProperty` share a WeakMap-backed prop store so
// gsap.set(el, { x }) is readable back as the same x.
interface RecordingTimeline {
  kill: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  to: ReturnType<typeof vi.fn>;
}

// The handlers currently on the fake ticker; `tick()` below runs them like one frame.
const tickers = vi.hoisted(() => new Set<() => void>());

vi.mock('gsap', () => {
  const props = new WeakMap<object, Record<string, number>>();
  const propsOf = (target: object): Record<string, number> => {
    let p = props.get(target);
    if (!p) {
      p = {};
      props.set(target, p);
    }
    return p;
  };

  const timeline = vi.fn((): RecordingTimeline => {
    const tl: RecordingTimeline = {
      kill: vi.fn(),
      play: vi.fn(() => tl),
      to: vi.fn(() => tl),
    };
    return tl;
  });

  const mocked = {
    timeline,
    set: vi.fn((target: object, vars: Record<string, number>) => Object.assign(propsOf(target), vars)),
    getProperty: vi.fn((target: object, prop: string) => propsOf(target)[prop] ?? 0),
    registerPlugin: vi.fn(),
    ticker: {
      add: vi.fn((fn: () => void) => tickers.add(fn)),
      remove: vi.fn((fn: () => void) => tickers.delete(fn)),
    },
  };
  return { default: mocked, ...mocked };
});

// ========================================
// FIXTURES
// ========================================
const SVG_NS = 'http://www.w3.org/2000/svg';

interface FakeScroller {
  scrollWidth: number;
  clientWidth: number;
  scrollLeft: number;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  dispatchEvent: ReturnType<typeof vi.fn>;
}

/** The fake scroller object Task 6's spec calls for: `{ scrollWidth, clientWidth, scrollLeft,
 *  addEventListener, removeEventListener, dispatchEvent }`, with a working listener registry so
 *  `dispatchEvent` actually reaches what `registerDeckScroller` attached. */
function makeFakeScroller(scrollWidth = 3840, clientWidth = 375, scrollLeft = 0): FakeScroller {
  const listeners = new Map<string, Set<(e: { type: string }) => void>>();
  return {
    scrollWidth,
    clientWidth,
    scrollLeft,
    addEventListener: vi.fn((type: string, fn: (e: { type: string }) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (e: { type: string }) => void) => {
      listeners.get(type)?.delete(fn);
    }),
    dispatchEvent: vi.fn((event: { type: string }) => {
      listeners.get(event.type)?.forEach((fn) => fn(event));
    }),
  };
}

/** A stub `<g>` ref at scene x, the way Robot.tsx registers its own (`robot-<id>`). Seeded with a
 *  non-default x (the parity-fixture rule): a target computed from x = 0 proves nothing. */
function makeRobotRef(id: string, x: number): SVGGElement {
  const g = document.createElementNS(SVG_NS, 'g') as unknown as SVGGElement;
  gsap.set(g, { x });
  setRef(`robot-${id}`, g);
  return g;
}

const LOCALE = 'deck-camera-test';

/** Distinct battery, docking and (via makeRobotRef) position on every robot. Its activity is
 *  `'transit'` (out and swimming) unless one is given. */
function seedLocale(
  robots: Array<[id: string, docking: DockingState, battery: number, activity?: RobotActivity]>,
): void {
  useLocaleStore.setState({
    locales: {
      [LOCALE]: {
        id: LOCALE, attenuationStyleId: 'pelagos', name: LOCALE, coordinates: { x: 3, y: 7 },
        dayStartTimestamp: 0, createdAtMeasure: 0, companies: [], actors: [],
        robots: robots.map(
          ([id, docking, batteryLevel, activity = 'transit']) => ({ id, docking, batteryLevel, activity }) as Robot,
        ),
      },
    },
  });
  useAttenuationStyleStore.getState().setCurrentLocale('pelagos', LOCALE);
}

/** Changes one seeded robot's docking state, the way the lifecycle does. */
function setDocking(id: string, docking: DockingState): void {
  useLocaleStore.getState().updateRobot(LOCALE, id, { docking });
}

/** Changes one seeded robot's activity, the way the work loop does. */
function setActivity(id: string, activity: RobotActivity): void {
  useLocaleStore.getState().updateRobot(LOCALE, id, { activity });
}

/** Runs one frame of the fake ticker. */
function tick(): void {
  [...tickers].forEach((fn) => fn());
}

/** The single timeline the mock's `gsap.timeline()` most recently created. */
function lastCreatedTimeline(): RecordingTimeline {
  const results = vi.mocked(gsap.timeline).mock.results;
  return results[results.length - 1].value as RecordingTimeline;
}

/** The `vars` object a timeline's `.to()` was last called with. */
function lastToVars(tl: RecordingTimeline): Record<string, unknown> {
  const calls = tl.to.mock.calls;
  return calls[calls.length - 1][1] as Record<string, unknown>;
}

// ========================================
// ========================================
// TESTS
// ========================================
describe('deckCamera', () => {
  beforeEach(() => {
    __resetDeckCameraForTest();
  });

  afterEach(() => {
    registerDeckScroller(null);
    clearRefs();
    killAllTimelines();
    vi.restoreAllMocks();
  });

  describe('listeners (deck-camera follow, Task 5)', () => {
    it('attaches the hold, release and cancel listeners plus wheel, and no scroll listener', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);

      const types = fake.addEventListener.mock.calls.map(([type]) => type).sort();
      expect(types).toEqual([
        'pointercancel',
        'pointerdown',
        'pointerup',
        'touchcancel',
        'touchend',
        'touchstart',
        'wheel',
      ]);
    });

    it('detaches exactly the listeners it attached when the scroller is unregistered', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      const attached = fake.addEventListener.mock.calls.map(([type]) => type).sort();

      registerDeckScroller(null);

      const detached = fake.removeEventListener.mock.calls.map(([type]) => type).sort();
      expect(detached).toEqual(attached);
    });

    it('moves its listeners when a different scroller is registered', () => {
      const first = makeFakeScroller();
      const second = makeFakeScroller();
      registerDeckScroller(first as unknown as HTMLElement);
      registerDeckScroller(second as unknown as HTMLElement);

      expect(first.removeEventListener).toHaveBeenCalledTimes(7);
      expect(second.addEventListener).toHaveBeenCalledTimes(7);
    });

    it('registerDeckScroller(null) kills the registered deck-camera timeline', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 960);
      moveCameraTo('alpha');
      const tl = getTimeline(DECK_CAMERA_TIMELINE_ID);
      expect(tl).toBeDefined();
      expect(getTimelineScope(DECK_CAMERA_TIMELINE_ID)).toBe('world'); // the camera follows the world, so it pauses with it

      registerDeckScroller(null);

      expect(tl!.kill).toHaveBeenCalled();
      expect(timelineMap.has(DECK_CAMERA_TIMELINE_ID)).toBe(false);
    });
  });

  describe('touch and release (deck-camera follow, Task 5)', () => {
    /** A camera float in flight, so a gesture has something to kill. */
    function floatInFlight(fake: FakeScroller) {
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 960);
      moveCameraTo('alpha');
      return getTimeline(DECK_CAMERA_TIMELINE_ID)!;
    }

    it('starts not held, with the boot cooldown sentinel', () => {
      expect(__deckCameraStateForTest()).toEqual({ held: false, cooldownStartedAt: -Infinity });
    });

    it.each(['pointerdown', 'touchstart'])('%s holds the camera and kills the running float', (type) => {
      const fake = makeFakeScroller();
      const tl = floatInFlight(fake);

      fake.dispatchEvent({ type });

      expect(__deckCameraStateForTest().held).toBe(true);
      expect(tl.kill).toHaveBeenCalled();
      expect(timelineMap.has(DECK_CAMERA_TIMELINE_ID)).toBe(false);
    });

    it.each(['pointerdown', 'touchstart'])('%s with no float running holds without throwing', (type) => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);

      expect(() => fake.dispatchEvent({ type })).not.toThrow();
      expect(__deckCameraStateForTest().held).toBe(true);
    });

    it.each(['pointerdown', 'touchstart'])('%s does not start the cooldown, only letting go does', (type) => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      vi.spyOn(performance, 'now').mockReturnValue(4000);

      fake.dispatchEvent({ type });

      expect(__deckCameraStateForTest().cooldownStartedAt).toBe(-Infinity);
    });

    it.each([
      ['pointerdown', 'pointerup'],
      ['touchstart', 'touchend'],
      ['pointerdown', 'pointercancel'],
      ['touchstart', 'touchcancel'],
    ])('%s then %s releases the hold and stamps the cooldown at the release time', (down, up) => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      const now = vi.spyOn(performance, 'now');
      now.mockReturnValue(4000);
      fake.dispatchEvent({ type: down });
      now.mockReturnValue(6500);

      fake.dispatchEvent({ type: up });

      expect(__deckCameraStateForTest()).toEqual({ held: false, cooldownStartedAt: 6500 });
    });

    it('a second touch restamps the cooldown from the latest release', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      const now = vi.spyOn(performance, 'now');
      now.mockReturnValue(1000);
      fake.dispatchEvent({ type: 'pointerdown' });
      fake.dispatchEvent({ type: 'pointerup' });
      now.mockReturnValue(9000);
      fake.dispatchEvent({ type: 'touchstart' });
      fake.dispatchEvent({ type: 'touchend' });

      expect(__deckCameraStateForTest().cooldownStartedAt).toBe(9000);
    });

    it('wheel kills the float and stamps the cooldown in one go, never leaving the camera held', () => {
      const fake = makeFakeScroller();
      const tl = floatInFlight(fake);
      vi.spyOn(performance, 'now').mockReturnValue(7200);

      fake.dispatchEvent({ type: 'wheel' });

      expect(tl.kill).toHaveBeenCalled();
      expect(timelineMap.has(DECK_CAMERA_TIMELINE_ID)).toBe(false);
      expect(__deckCameraStateForTest()).toEqual({ held: false, cooldownStartedAt: 7200 });
    });

    it('wheel with no float running still stamps the cooldown', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      vi.spyOn(performance, 'now').mockReturnValue(3300);

      fake.dispatchEvent({ type: 'wheel' });

      expect(__deckCameraStateForTest().cooldownStartedAt).toBe(3300);
    });

    it('a scroll event does nothing now, so the camera cannot mistake its own writes for the user', () => {
      const fake = makeFakeScroller();
      const tl = floatInFlight(fake);
      vi.spyOn(performance, 'now').mockReturnValue(5000);

      fake.dispatchEvent({ type: 'scroll' });

      expect(__deckCameraStateForTest()).toEqual({ held: false, cooldownStartedAt: -Infinity });
      expect(tl.kill).not.toHaveBeenCalled();
    });

    it('unregistering while held lets go, so a lost pointerup cannot freeze the next scroller', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      fake.dispatchEvent({ type: 'pointerdown' });
      expect(__deckCameraStateForTest().held).toBe(true);

      registerDeckScroller(null);

      expect(__deckCameraStateForTest().held).toBe(false);
    });

    it('swapping scrollers while held lets go too', () => {
      const first = makeFakeScroller();
      registerDeckScroller(first as unknown as HTMLElement);
      first.dispatchEvent({ type: 'touchstart' });

      registerDeckScroller(makeFakeScroller() as unknown as HTMLElement);

      expect(__deckCameraStateForTest().held).toBe(false);
    });

    it('the reset helper restores the boot state', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);
      fake.dispatchEvent({ type: 'pointerdown' });
      fake.dispatchEvent({ type: 'pointerup' });

      __resetDeckCameraForTest();

      expect(__deckCameraStateForTest()).toEqual({ held: false, cooldownStartedAt: -Infinity });
    });
  });

  describe('the superseded idle-cut model is gone (deck-camera follow, Task 5)', () => {
    it.each(['panDeckCameraTo', 'cutDeckCameraTo', 'noteDeckUserInput', 'isDeckCameraIdle', '__setDeckCameraScrolling'])(
      'no longer exports %s',
      (name) => {
        expect(deckCameraModule).not.toHaveProperty(name);
      },
    );
  });

  describe('deckCameraTargetFor', () => {
    it('scales the robot x to the stage pixel width and centres it in the viewport', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 960);

      expect(deckCameraTargetFor('alpha')).toBeCloseTo(1732.5, 3);
    });

    it('clamps to 0 near the left edge', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 10);

      expect(deckCameraTargetFor('alpha')).toBe(0);
    });

    it('clamps to scrollWidth - clientWidth near the right edge', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 1910);

      expect(deckCameraTargetFor('alpha')).toBe(3465);
    });

    it('is null when the robot has no ref', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);

      expect(deckCameraTargetFor('nobody')).toBeNull();
    });

    it('is null when there is no scroller', () => {
      makeRobotRef('alpha', 960);

      expect(deckCameraTargetFor('alpha')).toBeNull();
    });
  });

  // The float itself (Task 7 wires it to pick() and the ticker); these are the shipped tween's
  // behaviours, carried over from the old pan tests.
  describe('moveCameraTo', () => {
    it('does nothing and reports false when the robot has no ref', () => {
      const fake = makeFakeScroller();
      registerDeckScroller(fake as unknown as HTMLElement);

      expect(moveCameraTo('nobody')).toBe(false);
      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('does nothing when there is no scroller', () => {
      makeRobotRef('alpha', 960);

      expect(moveCameraTo('alpha')).toBe(false);
      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('tweens a progress proxy to 1, not the scroller itself, and reports true', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 960);

      expect(moveCameraTo('alpha')).toBe(true);

      const tl = lastCreatedTimeline();
      const [target, vars] = tl.to.mock.calls[0];
      expect(target).not.toBe(fake);
      expect((target as { p: number }).p).toBe(0);
      expect(vars.p).toBe(1);
      expect(vars.scrollTo).toBeUndefined();
      expect(tl.play).toHaveBeenCalled();
    });

    /** The float chases the robot's live position (the stale-target fix, 2026-10-12): each update
     *  writes start + progress × (live target − start), so a robot that moves during the float is
     *  still centred when the float lands, and the first follow write is no jump. */
    describe('chasing a moving robot', () => {
      function floatTo(id: string, from: number): { fake: FakeScroller; proxy: { p: number }; onUpdate: () => void } {
        const fake = makeFakeScroller(3840, 375, from);
        registerDeckScroller(fake as unknown as HTMLElement);
        moveCameraTo(id);
        const tl = lastCreatedTimeline();
        const [proxy, vars] = tl.to.mock.calls[0] as [{ p: number }, Record<string, unknown>];
        return { fake, proxy, onUpdate: vars.onUpdate as () => void };
      }

      it('writes the blend of the start and the live target at each progress', () => {
        const alpha = makeRobotRef('alpha', 960); // target 1732.5
        const { fake, proxy, onUpdate } = floatTo('alpha', 2000);

        proxy.p = 0.5;
        onUpdate();
        expect(fake.scrollLeft).toBeCloseTo(2000 + 0.5 * (1732.5 - 2000));

        // The robot moves right mid-float: the blend aims at where it is now, not where it was.
        gsap.set(alpha, { x: 1100 }); // target 2012.5
        proxy.p = 0.75;
        onUpdate();
        expect(fake.scrollLeft).toBeCloseTo(2000 + 0.75 * (2012.5 - 2000));
      });

      it('lands exactly on the live target, so the follow\'s first write is no jump', () => {
        const alpha = makeRobotRef('alpha', 960);
        const { fake, proxy, onUpdate } = floatTo('alpha', 2000);

        gsap.set(alpha, { x: 1200 });
        proxy.p = 1;
        onUpdate();

        expect(fake.scrollLeft).toBeCloseTo(deckCameraTargetFor('alpha')!);
      });

      it('holds the last known target when the robot\'s ref vanishes mid-float', () => {
        makeRobotRef('alpha', 960);
        const { fake, proxy, onUpdate } = floatTo('alpha', 2000);

        proxy.p = 0.5;
        onUpdate();
        clearRefs();
        proxy.p = 1;
        onUpdate();

        expect(fake.scrollLeft).toBeCloseTo(1732.5);
      });

      it('writes the landing position on completion even if no update ran (reduced motion)', () => {
        makeRobotRef('alpha', 960);
        const fake = makeFakeScroller(3840, 375, 2000);
        registerDeckScroller(fake as unknown as HTMLElement);
        moveCameraTo('alpha');

        (lastToVars(lastCreatedTimeline()).onComplete as () => void)();

        expect(fake.scrollLeft).toBeCloseTo(1732.5);
      });
    });

    it('full duration without reduced motion, 0 under prefers-reduced-motion', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 960);

      moveCameraTo('alpha');
      expect(lastToVars(lastCreatedTimeline()).duration).toBe(DECK_CAMERA_PAN_S);

      const original = window.matchMedia;
      window.matchMedia = vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
      })) as unknown as typeof window.matchMedia;

      moveCameraTo('alpha');
      expect(lastToVars(lastCreatedTimeline()).duration).toBe(0);

      window.matchMedia = original;
    });

    it('registers the tween as deck-camera and a second move kills and replaces the first', () => {
      const fake = makeFakeScroller(3840, 375);
      registerDeckScroller(fake as unknown as HTMLElement);
      makeRobotRef('alpha', 960);
      makeRobotRef('beta', 100);

      moveCameraTo('alpha');
      const first = getTimeline(DECK_CAMERA_TIMELINE_ID);

      moveCameraTo('beta');
      const second = getTimeline(DECK_CAMERA_TIMELINE_ID);

      expect(second).not.toBe(first);
      expect(first!.kill).toHaveBeenCalled();
      expect(getTimeline(DECK_CAMERA_TIMELINE_ID)).toBe(second);
    });
  });

  describe('undockedRobotIds and pick (deck-camera follow, Task 6)', () => {
    afterEach(() => {
      useLocaleStore.setState({ locales: {} });
    });

    describe('undockedRobotIds', () => {
      it('includes Active and Recalled robots and excludes Docked and Undocking ones', () => {
        seedLocale([
          ['docked', DockingState.Docked, 11],
          ['undocking', DockingState.Undocking, 22],
          ['active', DockingState.Active, 33],
          ['recalled', DockingState.Recalled, 44],
        ]);

        expect(undockedRobotIds()).toEqual(['active', 'recalled']);
      });

      // Spec §1.13 step 8: a robot going home (powering down or leaving), gone, or coming out is
      // not out for the camera; a Recalled robot still at work is.
      it('leaves out powering-down, leaving, offstage and emerging robots, and keeps a Recalled working one', () => {
        seedLocale([
          ['powering', DockingState.Recalled, 11, 'powering-down'],
          ['offstage', DockingState.Recalled, 22, 'offstage'],
          ['emerging', DockingState.Active, 33, 'emerging'],
          ['leaving', DockingState.Recalled, 44, 'leaving'],
          ['working', DockingState.Active, 55, 'working'],
          ['recalledWorking', DockingState.Recalled, 66, 'working'],
          ['leavingActive', DockingState.Active, 77, 'leaving'],
        ]);

        expect(undockedRobotIds()).toEqual(['working', 'recalledWorking']);
      });

      it('is empty when the current locale has no robots or does not exist', () => {
        seedLocale([]);
        expect(undockedRobotIds()).toEqual([]);

        useLocaleStore.setState({ locales: {} });
        expect(undockedRobotIds()).toEqual([]);
      });
    });

    describe('pick', () => {
      beforeEach(() => {
        registerDeckScroller(makeFakeScroller(3840, 375, 0) as unknown as HTMLElement);
      });

      it('prefers the lowest battery among robots above the threshold', () => {
        seedLocale([['a', 'active', 90], ['b', 'active', 61], ['c', 'active', 75]]);
        ['a', 'b', 'c'].forEach((id, i) => makeRobotRef(id, 300 + i * 400));

        expect(pick(['a', 'b', 'c'])).toBe('b');
      });

      it('ignores a robot at or below the threshold while any robot is above it', () => {
        seedLocale([['low', 'active', 8], ['mid', 'active', 50], ['high', 'active', 83]]);
        ['low', 'mid', 'high'].forEach((id, i) => makeRobotRef(id, 300 + i * 400));

        expect(pick(['low', 'mid', 'high'])).toBe('high');
      });

      it('treats a battery of exactly the threshold as not above it', () => {
        seedLocale([['edge', 'active', DECK_CAMERA_MIN_BATTERY_PCT], ['just', 'active', DECK_CAMERA_MIN_BATTERY_PCT + 1]]);
        makeRobotRef('edge', 300);
        makeRobotRef('just', 700);

        expect(pick(['edge', 'just'])).toBe('just');
      });

      it('falls back to the lowest battery overall when none is above the threshold', () => {
        seedLocale([['a', 'active', 37], ['b', 'active', 12], ['c', 'active', DECK_CAMERA_MIN_BATTERY_PCT]]);
        ['a', 'b', 'c'].forEach((id, i) => makeRobotRef(id, 300 + i * 400));

        expect(pick(['a', 'b', 'c'])).toBe('b');
      });

      it('breaks a battery tie toward the robot closer to the viewport centre', () => {
        const fake = makeFakeScroller(3840, 375, 1700);
        registerDeckScroller(fake as unknown as HTMLElement);
        seedLocale([['far', 'active', 64], ['near', 'active', 64], ['farther', 'active', 64]]);
        makeRobotRef('far', 200);
        makeRobotRef('near', 880); // target 1560: 140 px from the scroll position
        makeRobotRef('farther', 1500);

        expect(pick(['far', 'near', 'farther'])).toBe('near');
      });

      it('measures a tie by robot centre against viewport centre, not by raw scroll target', () => {
        // Viewport 1700..2075, centre 1887.5. Robot centres: near 1760 (127.5 away), far 2280
        // (392.5 away), so near wins. Their scroll targets are 1572.5 and 2092.5; compared raw
        // against the viewport centre (315 vs 205) far would win, so this pins the centre reading.
        const fake = makeFakeScroller(3840, 375, 1700);
        registerDeckScroller(fake as unknown as HTMLElement);
        seedLocale([['far', 'active', 64], ['near', 'active', 64]]);
        makeRobotRef('far', 1140);
        makeRobotRef('near', 880);

        expect(pick(['far', 'near'])).toBe('near');
      });

      it('breaks a fallback-pool tie by position too', () => {
        const fake = makeFakeScroller(3840, 375, 100);
        registerDeckScroller(fake as unknown as HTMLElement);
        seedLocale([['right', 'active', 20], ['left', 'active', 20]]);
        makeRobotRef('right', 1500);
        makeRobotRef('left', 150);

        expect(pick(['right', 'left'])).toBe('left');
      });

      it('ranks a robot with no ref last in a tie, but can still pick it when it is the only one', () => {
        seedLocale([['ghost', 'active', 64], ['seen', 'active', 64]]);
        makeRobotRef('seen', 900);

        expect(pick(['ghost', 'seen'])).toBe('seen');
        expect(pick(['ghost'])).toBe('ghost');
      });

      it('returns the sole candidate whatever its battery', () => {
        seedLocale([['only', 'active', 3]]);
        makeRobotRef('only', 500);

        expect(pick(['only'])).toBe('only');
      });

      it('skips an id that is not in the current locale', () => {
        seedLocale([['here', 'active', 70]]);
        makeRobotRef('here', 500);

        expect(pick(['stranger', 'here'])).toBe('here');
      });

      it('an empty list picks nothing and restarts the cooldown at the current time', () => {
        vi.spyOn(performance, 'now').mockReturnValue(12345);

        expect(pick([])).toBeNull();
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(12345);
      });

      it('a non-empty list leaves the cooldown stamp alone', () => {
        seedLocale([['a', 'active', 70]]);
        makeRobotRef('a', 500);
        vi.spyOn(performance, 'now').mockReturnValue(999);

        pick(['a']);

        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(-Infinity);
      });

      it('starts no float yet — Task 7 wires the winner into motion', () => {
        seedLocale([['a', 'active', 70]]);
        makeRobotRef('a', 500);

        pick(['a']);

        expect(gsap.timeline).not.toHaveBeenCalled();
      });
    });
  });

  describe('the ticker (deck-camera follow, Task 7)', () => {
    const FOLLOW = DECK_CAMERA_FOLLOW_MS;
    const COOLDOWN = DECK_CAMERA_COOLDOWN_MS;
    let now: ReturnType<typeof vi.spyOn>;
    let fake: FakeScroller;

    /** `alpha` (x 960, battery 40) and `beta` (x 300, battery 70) out on the deck. With beta above
     *  the threshold, beta is the first pick; alpha is the second. */
    beforeEach(() => {
      now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      fake = makeFakeScroller(3840, 375, 0);
      registerDeckScroller(fake as unknown as HTMLElement);
      seedLocale([['alpha', DockingState.Active, 40], ['beta', DockingState.Recalled, 70]]);
      makeRobotRef('alpha', 960);
      makeRobotRef('beta', 300);
    });

    afterEach(() => {
      useLocaleStore.setState({ locales: {} });
    });

    /** The first tick picks beta; completing its float starts the follow at the current time. */
    function startFollowingBeta(): void {
      tick();
      (lastToVars(lastCreatedTimeline()).onComplete as () => void)();
    }

    // docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R26 item 1: gsap's ticker runs while the world is paused, and a float
    // is built paused and played after it is registered, so it slipped past timelineMap's paused-on-arrival guard.
    // Measured headless on the phone shell: behind the off screen a follow timed out, a pick floated, and its 'world'
    // timeline played from 0 to 1 under the pause. The tick stands still while the world is paused.
    describe('while the world is paused (review R26)', () => {
      afterEach(() => setWorldState('cold'));

      it('picks nothing and floats nothing, however long the rest has run', () => {
        setWorldState('paused');
        now.mockReturnValue(1000 + COOLDOWN * 10);
        tick();
        tick();
        expect(gsap.timeline).not.toHaveBeenCalled();
      });

      it('neither follows nor ends a follow, and the follow runs out only once the world runs again', () => {
        startFollowingBeta();
        setWorldState('paused');
        fake.scrollLeft = -1;
        now.mockReturnValue(1000 + FOLLOW + COOLDOWN);
        tick();
        tick();
        expect(fake.scrollLeft).toBe(-1);
        expect(getFollowedRobotId()).toBe('beta');
        expect(gsap.timeline).toHaveBeenCalledTimes(1);
        setWorldState('running');
        tick();
        expect(getFollowedRobotId()).toBeNull();
      });

      it('runs as before on a cold world, a fresh page before any power-on', () => {
        setWorldState('cold');
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(1);
      });
    });

    describe('the handler', () => {
      it('is on the ticker once a scroller is registered and off it after unregistering', () => {
        expect(tickers.size).toBe(1);

        registerDeckScroller(null);

        expect(tickers.size).toBe(0);
      });

      it('stays a single handler when the scroller is swapped', () => {
        registerDeckScroller(makeFakeScroller() as unknown as HTMLElement);

        expect(tickers.size).toBe(1);
      });

      it('does nothing once removed, even if its frame still runs', () => {
        const [handler] = [...tickers];
        registerDeckScroller(null);

        handler();

        expect(gsap.timeline).not.toHaveBeenCalled();
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(-Infinity);
      });
    });

    describe('picking', () => {
      it('picks and floats on the very first tick at boot, with no wait', () => {
        tick();

        // beta's target is 412.5; the float lands there (its onUpdate at progress 1 writes it).
        const [proxy, vars] = lastCreatedTimeline().to.mock.calls[0] as [{ p: number }, Record<string, unknown>];
        proxy.p = 1;
        (vars.onUpdate as () => void)();
        expect(fake.scrollLeft).toBeCloseTo(412.5);
      });

      it('does not pick again while its float is in flight, even once the cooldown has passed', () => {
        tick();
        now.mockReturnValue(1000 + COOLDOWN * 3);
        tick();
        tick();

        expect(gsap.timeline).toHaveBeenCalledTimes(1);
      });

      it('picks again once a follow has ended and the cooldown has passed', () => {
        startFollowingBeta();
        now.mockReturnValue(1000 + FOLLOW);
        tick(); // follow ends
        now.mockReturnValue(1000 + FOLLOW + COOLDOWN);
        tick();

        expect(gsap.timeline).toHaveBeenCalledTimes(2);
      });

      it('waits the full cooldown after a pick finds nobody, then tries again', () => {
        seedLocale([['alpha', DockingState.Docked, 40], ['beta', DockingState.Undocking, 70]]);

        tick();
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(1000);
        now.mockReturnValue(1000 + COOLDOWN - 1);
        tick();
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(1000);

        setDocking('beta', DockingState.Active);
        now.mockReturnValue(1000 + COOLDOWN);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(1);
      });

      it('restarts the cooldown instead of retrying every frame when the winner cannot be targeted', () => {
        clearRefs(); // both robots lose their ref: pick still names one, the float cannot start

        tick();
        now.mockReturnValue(1000 + COOLDOWN - 1);
        tick();

        expect(gsap.timeline).not.toHaveBeenCalled();
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(1000);
      });
    });

    describe('following', () => {
      it('writes the subject\'s live position into scrollLeft every tick', () => {
        startFollowingBeta();
        fake.scrollLeft = -1;

        tick();
        expect(fake.scrollLeft).toBe(412.5); // beta x 300 → 300·2 − 187.5

        gsap.set((getRef('robot-beta') as SVGGElement), { x: 700 });
        tick();
        expect(fake.scrollLeft).toBe(1212.5);
      });

      it('clamps the written position to the scroller\'s range', () => {
        startFollowingBeta();
        gsap.set((getRef('robot-beta') as SVGGElement), { x: 1910 });

        tick();

        expect(fake.scrollLeft).toBe(3465);
      });

      it('keeps the last position when the subject\'s ref disappears mid-follow, without throwing', () => {
        startFollowingBeta();
        tick();
        const before = fake.scrollLeft;
        clearRefs();

        expect(() => tick()).not.toThrow();
        expect(fake.scrollLeft).toBe(before);
      });

      it('does not write scrollLeft before the float lands (the tween owns it until then)', () => {
        tick();
        fake.scrollLeft = 77;
        tick();

        expect(fake.scrollLeft).toBe(77);
      });

      it('ends the follow on the tick where exactly FOLLOW_MS have passed, not one ms before', () => {
        startFollowingBeta();

        now.mockReturnValue(1000 + FOLLOW - 1);
        fake.scrollLeft = -1;
        tick();
        expect(fake.scrollLeft).toBe(412.5);

        now.mockReturnValue(1000 + FOLLOW);
        fake.scrollLeft = -1;
        tick();
        expect(fake.scrollLeft).toBe(-1);
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(1000 + FOLLOW);
      });

      it('times the follow from when the float landed, not from when it began', () => {
        tick(); // float begins at 1000
        now.mockReturnValue(1500);
        (lastToVars(lastCreatedTimeline()).onComplete as () => void)(); // lands at 1500

        now.mockReturnValue(1000 + FOLLOW); // 20 s after the float began, 19.5 s after it landed
        fake.scrollLeft = -1;
        tick();

        expect(fake.scrollLeft).toBe(412.5);
      });

      // Spec §1.13 step 8: the camera lets go as the robot powers down, not when it docks.
      it.each<RobotActivity>(['powering-down', 'leaving', 'offstage'])(
        'ends the follow on the tick after its subject turns %s, however briefly it was followed',
        (activity) => {
          startFollowingBeta();
          tick();
          setActivity('beta', activity);
          now.mockReturnValue(1001);
          fake.scrollLeft = -1;

          tick();

          expect(fake.scrollLeft).toBe(-1);
          expect(__deckCameraStateForTest().cooldownStartedAt).toBe(1001);
        },
      );

      it('keeps following a subject still working (finishing its job) when it lands Docked', () => {
        startFollowingBeta();
        setActivity('beta', 'working');
        setDocking('beta', DockingState.Docked);
        now.mockReturnValue(1001);
        fake.scrollLeft = -1;

        tick();

        expect(fake.scrollLeft).toBe(412.5);
        expect(getFollowedRobotId()).toBe('beta');
      });

      it('keeps following a subject that is recalled', () => {
        startFollowingBeta();
        setDocking('beta', DockingState.Recalled);
        now.mockReturnValue(1000 + FOLLOW - 1);
        fake.scrollLeft = -1;

        tick();

        expect(fake.scrollLeft).toBe(412.5);
      });

      it('ends the follow when the subject has left the locale altogether', () => {
        startFollowingBeta();
        seedLocale([['alpha', DockingState.Active, 40]]);
        now.mockReturnValue(2000);
        fake.scrollLeft = -1;

        tick();

        expect(fake.scrollLeft).toBe(-1);
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(2000);
      });

      it('kills a deck-camera timeline still registered when the follow ends', () => {
        startFollowingBeta();
        const tl = getTimeline(DECK_CAMERA_TIMELINE_ID)!;
        now.mockReturnValue(1000 + FOLLOW);

        tick();

        expect(tl.kill).toHaveBeenCalled();
        expect(timelineMap.has(DECK_CAMERA_TIMELINE_ID)).toBe(false);
      });

      it('does not pick again until the cooldown has fully elapsed after a follow ends', () => {
        startFollowingBeta();
        now.mockReturnValue(1000 + FOLLOW);
        tick(); // follow ends; cooldown starts here

        now.mockReturnValue(1000 + FOLLOW + COOLDOWN - 1);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(1);

        now.mockReturnValue(1000 + FOLLOW + COOLDOWN);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(2);
      });
    });

    describe('the followed robot (the world-view indicator reads it)', () => {
      it('is null at boot', () => {
        expect(getFollowedRobotId()).toBeNull();
      });

      it('names the picked robot as soon as the float to it begins, and keeps naming it once it lands', () => {
        tick();
        expect(getFollowedRobotId()).toBe('beta');

        (lastToVars(lastCreatedTimeline()).onComplete as () => void)();
        expect(getFollowedRobotId()).toBe('beta');
      });

      it('notifies subscribers once when the float begins and not again when it lands', () => {
        const listener = vi.fn();
        subscribeFollowedRobot(listener);

        tick();
        (lastToVars(lastCreatedTimeline()).onComplete as () => void)();

        expect(listener).toHaveBeenCalledTimes(1);
      });

      it('reads the new value from inside the notification', () => {
        const seen: Array<string | null> = [];
        subscribeFollowedRobot(() => seen.push(getFollowedRobotId()));

        startFollowingBeta();
        now.mockReturnValue(1000 + FOLLOW);
        tick();

        expect(seen).toEqual(['beta', null]);
      });

      it('clears when the follow times out', () => {
        startFollowingBeta();
        now.mockReturnValue(1000 + FOLLOW - 1);
        tick();
        expect(getFollowedRobotId()).toBe('beta');

        now.mockReturnValue(1000 + FOLLOW);
        tick();
        expect(getFollowedRobotId()).toBeNull();
      });

      it('clears when the subject turns powering-down', () => {
        startFollowingBeta();
        setActivity('beta', 'powering-down');

        tick();

        expect(getFollowedRobotId()).toBeNull();
      });

      it.each(['pointerdown', 'touchstart', 'wheel'])('clears on %s, mid-float or mid-follow', (type) => {
        tick();
        fake.dispatchEvent({ type });
        expect(getFollowedRobotId()).toBeNull();

        fake.dispatchEvent({ type: 'pointerup' });
        now.mockReturnValue(1000 + COOLDOWN);
        startFollowingBeta();
        expect(getFollowedRobotId()).toBe('beta');
        fake.dispatchEvent({ type });
        expect(getFollowedRobotId()).toBeNull();
      });

      it('clears when the float is interrupted', () => {
        tick();

        (lastToVars(lastCreatedTimeline()).onInterrupt as () => void)();

        expect(getFollowedRobotId()).toBeNull();
      });

      it('clears when the scroller is unregistered or swapped', () => {
        tick();
        registerDeckScroller(makeFakeScroller() as unknown as HTMLElement);
        expect(getFollowedRobotId()).toBeNull();

        tick();
        expect(getFollowedRobotId()).toBe('beta');
        registerDeckScroller(null);
        expect(getFollowedRobotId()).toBeNull();
      });

      it('does not notify when nothing changes', () => {
        const listener = vi.fn();
        subscribeFollowedRobot(listener);

        fake.dispatchEvent({ type: 'pointerdown' });
        fake.dispatchEvent({ type: 'pointerup' });
        fake.dispatchEvent({ type: 'wheel' });

        expect(listener).not.toHaveBeenCalled();
      });

      it('stops notifying a subscriber once it unsubscribes, leaving the others', () => {
        const gone = vi.fn();
        const kept = vi.fn();
        const unsubscribe = subscribeFollowedRobot(gone);
        subscribeFollowedRobot(kept);
        unsubscribe();

        tick();

        expect(gone).not.toHaveBeenCalled();
        expect(kept).toHaveBeenCalledTimes(1);
      });

      it('the reset helper clears the followed robot and every subscriber', () => {
        const listener = vi.fn();
        subscribeFollowedRobot(listener);
        tick();
        listener.mockClear();

        __resetDeckCameraForTest();
        expect(getFollowedRobotId()).toBeNull();

        tick(); // handler is still on the fake ticker; the reset must have dropped the subscriber
        expect(listener).not.toHaveBeenCalled();
      });
    });

    describe('the user taking over', () => {
      it('does nothing while held: no write, no pick', () => {
        fake.dispatchEvent({ type: 'pointerdown' });
        now.mockReturnValue(1000 + COOLDOWN * 5);

        tick();

        expect(gsap.timeline).not.toHaveBeenCalled();
      });

      it('freezes a follow on touch, and releasing waits a full cooldown before anything moves', () => {
        startFollowingBeta();
        fake.dispatchEvent({ type: 'touchstart' });
        now.mockReturnValue(5000);
        fake.dispatchEvent({ type: 'touchend' });
        fake.scrollLeft = -1;

        tick(); // released, but the follow is gone and the cooldown has only just begun
        expect(fake.scrollLeft).toBe(-1);
        expect(gsap.timeline).toHaveBeenCalledTimes(1);

        now.mockReturnValue(5000 + COOLDOWN - 1);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(1);

        now.mockReturnValue(5000 + COOLDOWN);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(2);
      });

      it('a wheel ends a follow the same way', () => {
        startFollowingBeta();
        now.mockReturnValue(5000);
        fake.dispatchEvent({ type: 'wheel' });
        fake.scrollLeft = -1;

        tick();

        expect(fake.scrollLeft).toBe(-1);
      });

      it('a touch during the float cancels it, so the float landing later cannot start a follow', () => {
        tick();
        const landed = lastToVars(lastCreatedTimeline()).onComplete as () => void;
        fake.dispatchEvent({ type: 'pointerdown' });
        fake.dispatchEvent({ type: 'pointerup' });
        landed();
        fake.scrollLeft = -1;

        tick();

        expect(fake.scrollLeft).toBe(-1);
      });

      it('picks again after a cancelled float once the cooldown passes (the float guard is released)', () => {
        tick();
        fake.dispatchEvent({ type: 'pointerdown' });
        now.mockReturnValue(3000);
        fake.dispatchEvent({ type: 'pointerup' });
        now.mockReturnValue(3000 + COOLDOWN);

        tick();

        expect(gsap.timeline).toHaveBeenCalledTimes(2);
      });

      it('an interrupted float (the tween auto-killed by a scroll) rests a full cooldown, then picks again', () => {
        tick();
        now.mockReturnValue(2000);
        (lastToVars(lastCreatedTimeline()).onInterrupt as () => void)();

        now.mockReturnValue(2000 + COOLDOWN - 1);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(1);

        now.mockReturnValue(2000 + COOLDOWN);
        tick();
        expect(gsap.timeline).toHaveBeenCalledTimes(2);
      });

      it('a float cancelled by touch ignores its late interrupt callback', () => {
        tick();
        const interrupted = lastToVars(lastCreatedTimeline()).onInterrupt as () => void;
        fake.dispatchEvent({ type: 'pointerdown' });
        now.mockReturnValue(4000);
        fake.dispatchEvent({ type: 'pointerup' });

        now.mockReturnValue(9000);
        interrupted();

        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(4000);
      });

      it('unregistering mid-follow drops the subject, so a new scroller does not resume it', () => {
        startFollowingBeta();
        registerDeckScroller(null);
        const next = makeFakeScroller(3840, 375, 0);
        registerDeckScroller(next as unknown as HTMLElement);
        next.scrollLeft = -1;
        now.mockReturnValue(1000 + 1); // still inside the old follow window

        tick();

        expect(next.scrollLeft).toBe(-1);
      });
    });
  });

  describe('robot edit-return (deck-camera follow, Task 8)', () => {
    let now: ReturnType<typeof vi.spyOn>;
    let fake: FakeScroller;

    /** `alpha` (x 960, battery 40) and `beta` (x 300, battery 70) out on the deck; `gamma` (x 1500)
     *  docked. With beta above the threshold, beta is the loop's own first pick. */
    beforeEach(() => {
      now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      fake = makeFakeScroller(3840, 375, 0);
      registerDeckScroller(fake as unknown as HTMLElement);
      seedLocale([
        ['alpha', DockingState.Active, 40],
        ['beta', DockingState.Recalled, 70],
        ['gamma', DockingState.Docked, 20],
      ]);
      makeRobotRef('alpha', 960);
      makeRobotRef('beta', 300);
      makeRobotRef('gamma', 1500);
      useUIStore.setState({ selectedRobotId: null, selectedCompanyId: null, activeHubTile: null });
    });

    afterEach(() => {
      useLocaleStore.setState({ locales: {} });
      useUIStore.setState({ selectedRobotId: null, selectedCompanyId: null, activeHubTile: null });
    });

    /** Opens a robot's screen from the Deck and comes back, the way the hub does. */
    function openRobotAndReturn(id: string): void {
      useUIStore.getState().selectRobot(id);
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);
    }

    /** Where the latest float lands: runs its update at progress 1 and reads the scroller. */
    const floatTarget = () => {
      const [proxy, vars] = lastCreatedTimeline().to.mock.calls[0] as [{ p: number }, Record<string, unknown>];
      proxy.p = 1;
      (vars.onUpdate as () => void)();
      return fake.scrollLeft;
    };

    it('floats straight to the robot whose screen was open, with no cooldown wait', () => {
      // The user has only just let go: a normal pick is a full cooldown away.
      fake.dispatchEvent({ type: 'pointerup' });
      tick();
      expect(gsap.timeline).not.toHaveBeenCalled();

      openRobotAndReturn('alpha');

      expect(floatTarget()).toBe(deckCameraTargetFor('alpha'));
      expect(getFollowedRobotId()).toBe('alpha');
    });

    it('works for a Recalled robot too', () => {
      openRobotAndReturn('beta');

      expect(getFollowedRobotId()).toBe('beta');
    });

    it('interrupts a follow already running: the old subject is no longer tracked', () => {
      tickPickAndLand();
      expect(getFollowedRobotId()).toBe('beta');
      vi.mocked(gsap.timeline).mockClear();

      openRobotAndReturn('alpha');
      fake.scrollLeft = -1;
      tick();

      expect(getFollowedRobotId()).toBe('alpha');
      expect(fake.scrollLeft).toBe(-1); // mid-float: the ticker does not also write beta's target
      expect(floatTarget()).toBe(deckCameraTargetFor('alpha'));
    });

    it('lands the forced float into a follow of that robot', () => {
      openRobotAndReturn('alpha');
      (lastToVars(lastCreatedTimeline()).onComplete as () => void)();
      fake.scrollLeft = -1;

      tick();

      expect(fake.scrollLeft).toBe(deckCameraTargetFor('alpha'));
    });

    it('does nothing for a Docked robot, leaving a running follow exactly as it was', () => {
      tickPickAndLand();
      vi.mocked(gsap.timeline).mockClear();

      openRobotAndReturn('gamma');

      expect(gsap.timeline).not.toHaveBeenCalled();
      expect(getFollowedRobotId()).toBe('beta');
    });

    it('does nothing for an Undocking robot', () => {
      setDocking('alpha', DockingState.Undocking);

      openRobotAndReturn('alpha');

      expect(gsap.timeline).not.toHaveBeenCalled();
      expect(getFollowedRobotId()).toBeNull();
    });

    it('does not disturb a cooldown in progress when the robot is ineligible', () => {
      tickPickAndLand();
      setDocking('beta', DockingState.Docked);
      tick(); // the dock ends the follow and starts the rest
      const rest = __deckCameraStateForTest().cooldownStartedAt;
      now.mockReturnValue(1000 + 500);

      openRobotAndReturn('gamma');

      expect(__deckCameraStateForTest().cooldownStartedAt).toBe(rest);
    });

    it('acts on the most recently selected robot only', () => {
      useUIStore.getState().selectRobot('beta');
      useUIStore.getState().selectRobot('alpha');
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(getFollowedRobotId()).toBe('alpha');
      expect(vi.mocked(gsap.timeline)).toHaveBeenCalledTimes(1);
    });

    it('triggers nothing while browsing within the hub, with no return to the Deck', () => {
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().selectRobot('alpha');
      useUIStore.getState().setActiveHubTile('audioRig');
      useUIStore.getState().selectRobot('beta');

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('triggers nothing on returning to the Deck when no robot was ever selected', () => {
      useUIStore.getState().setActiveHubTile('audioRig');
      useUIStore.getState().setActiveHubTile(null);

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('fires once per return: a second null write is not a second edge', () => {
      openRobotAndReturn('alpha');
      vi.mocked(gsap.timeline).mockClear();

      useUIStore.getState().setActiveHubTile(null);

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('still knows the robot when goHome clears the live selection before the tile closes', () => {
      selectEntity({ robotId: 'alpha' });
      expect(useUIStore.getState().selectedRobotId).toBe('alpha');

      goHome();

      expect(useUIStore.getState().selectedRobotId).toBeNull();
      expect(getFollowedRobotId()).toBe('alpha');
    });

    it('does nothing when the robot has no ref to float to', () => {
      clearRefs();

      openRobotAndReturn('alpha');

      expect(gsap.timeline).not.toHaveBeenCalled();
      expect(getFollowedRobotId()).toBeNull();
    });

    it('does nothing when the robot has left the locale', () => {
      useUIStore.getState().selectRobot('ghost');
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('stops listening once the scroller is unregistered', () => {
      registerDeckScroller(null);

      openRobotAndReturn('alpha');

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('forgets a selection made before the scroller was registered (fresh module state)', () => {
      registerDeckScroller(null);
      useUIStore.getState().selectRobot('alpha');
      registerDeckScroller(fake as unknown as HTMLElement);

      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    /** The loop's own first tick picks beta; landing starts its follow. */
    function tickPickAndLand(): void {
      tick();
      (lastToVars(lastCreatedTimeline()).onComplete as () => void)();
    }
  });

  describe('company edit-return (deck-camera follow, Task 9)', () => {
    let fake: FakeScroller;

    /** Company c1: alpha (out, 40), beta (out, 70), gamma (docked, 60). Company c2: epsilon (out, 55)
     *  and delta (out, 10). Company c3: only omega, docked. Company c4: zeta and eta, out and tied at
     *  45, far from and near the viewport. Globally epsilon is the loop's own pick (lowest above 50),
     *  so a company pick that lands anywhere else was narrowed by the company. */
    beforeEach(() => {
      vi.spyOn(performance, 'now').mockReturnValue(1000);
      fake = makeFakeScroller(3840, 375, 0);
      registerDeckScroller(fake as unknown as HTMLElement);
      seedLocale([
        ['alpha', DockingState.Active, 40],
        ['beta', DockingState.Recalled, 70],
        ['gamma', DockingState.Docked, 60],
        ['epsilon', DockingState.Active, 55],
        ['delta', DockingState.Active, 10],
        ['omega', DockingState.Docked, 30],
        ['zeta', DockingState.Active, 45],
        ['eta', DockingState.Active, 45],
      ]);
      const companies: Record<string, string> = {
        alpha: 'c1', beta: 'c1', gamma: 'c1', epsilon: 'c2', delta: 'c2', omega: 'c3', zeta: 'c4', eta: 'c4',
      };
      for (const [id, companyId] of Object.entries(companies)) {
        useLocaleStore.getState().updateRobot(LOCALE, id, { companyId });
      }
      const xs: Record<string, number> = {
        alpha: 960, beta: 300, gamma: 1500, epsilon: 2200, delta: 2600, omega: 100, zeta: 3000, eta: 500,
      };
      for (const [id, x] of Object.entries(xs)) makeRobotRef(id, x);
      useUIStore.setState({ selectedRobotId: null, selectedCompanyId: null, activeHubTile: null });
    });

    afterEach(() => {
      useLocaleStore.setState({ locales: {} });
      useUIStore.setState({ selectedRobotId: null, selectedCompanyId: null, activeHubTile: null });
    });

    function openCompanyAndReturn(id: string): void {
      useUIStore.getState().selectCompany(id);
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);
    }

    it('floats to the lowest-battery undocked member above the threshold, never a non-member', () => {
      openCompanyAndReturn('c1');

      // Globally epsilon (55) would win; docked gamma (60) is a member but not out.
      expect(getFollowedRobotId()).toBe('beta');
    });

    it('with no member above the threshold, takes the lowest member overall', () => {
      useLocaleStore.getState().updateRobot(LOCALE, 'beta', { batteryLevel: 20 });

      openCompanyAndReturn('c1');

      expect(getFollowedRobotId()).toBe('beta');
    });

    it('breaks a tie inside the pool by nearness to the viewport', () => {
      openCompanyAndReturn('c4');

      expect(getFollowedRobotId()).toBe('eta');
    });

    it('falls back to the whole undocked locale when every member is docked', () => {
      openCompanyAndReturn('c3');

      expect(getFollowedRobotId()).toBe('epsilon');
    });

    it('does nothing when nothing in the locale is undocked at all', () => {
      for (const id of ['alpha', 'beta', 'epsilon', 'delta', 'zeta', 'eta']) {
        setDocking(id, DockingState.Docked);
      }

      openCompanyAndReturn('c3');

      expect(gsap.timeline).not.toHaveBeenCalled();
      expect(getFollowedRobotId()).toBeNull();
    });

    it('goes at once, without waiting out the cooldown', () => {
      fake.dispatchEvent({ type: 'pointerup' });
      tick();
      expect(gsap.timeline).not.toHaveBeenCalled();

      openCompanyAndReturn('c1');

      expect(getFollowedRobotId()).toBe('beta');
    });

    it('acts on the most recently selected company only', () => {
      useUIStore.getState().selectCompany('c1');
      useUIStore.getState().selectCompany('c4');
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(getFollowedRobotId()).toBe('eta');
      expect(gsap.timeline).toHaveBeenCalledTimes(1);
    });

    it('acts on the company when it came after a robot', () => {
      useUIStore.getState().selectRobot('delta');
      useUIStore.getState().selectCompany('c1');
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(getFollowedRobotId()).toBe('beta');
    });

    it('acts on the robot when it came after a company', () => {
      useUIStore.getState().selectCompany('c1');
      useUIStore.getState().selectRobot('delta');
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(getFollowedRobotId()).toBe('delta');
    });

    it('triggers nothing while browsing within the hub', () => {
      useUIStore.getState().setActiveHubTile('audioRig');
      useUIStore.getState().selectCompany('c1');
      useUIStore.getState().setActiveHubTile('robots');

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('selecting all robots is not a company selection', () => {
      useUIStore.getState().selectAllRobots();
      useUIStore.getState().setActiveHubTile('robots');
      useUIStore.getState().setActiveHubTile(null);

      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('still knows the company when goHome clears the live selection before the tile closes', () => {
      selectEntity({ companyId: 'c1' });
      expect(useUIStore.getState().selectedCompanyId).toBe('c1');

      goHome();

      expect(useUIStore.getState().selectedCompanyId).toBeNull();
      expect(getFollowedRobotId()).toBe('beta');
    });

    it('replaces a follow already running', () => {
      tick();
      (lastToVars(lastCreatedTimeline()).onComplete as () => void)();
      expect(getFollowedRobotId()).toBe('epsilon');

      openCompanyAndReturn('c1');

      expect(getFollowedRobotId()).toBe('beta');
    });
  });

  // Backlog item 26, candidate 2 (docs/PERFORMANCE.md "Desktop full-screen underruns are raster-bound"):
  // the ticker ran on every viewport with a scroller, scroll range 0 or not, and `targetFor` read
  // `scrollWidth`/`clientWidth` every frame — a forced layout right after GSAP's writes — to write a
  // `scrollLeft` that was always 0. The two dimensions are measured at registration and on a resize,
  // and with nothing to scroll the camera stands down.
  describe('no scroll range (backlog 26, candidate 2)', () => {
    /** A ResizeObserver stub that records what it observes and lets a test fire a resize. */
    class RecordingResizeObserver {
      static instances: RecordingResizeObserver[] = [];
      callback: ResizeObserverCallback;
      observed: unknown[] = [];
      disconnected = false;

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
        RecordingResizeObserver.instances.push(this);
      }

      observe(target: Element) {
        this.observed.push(target);
      }

      unobserve() {}

      disconnect() {
        this.disconnected = true;
      }

      fire() {
        this.callback([], this as unknown as ResizeObserver);
      }
    }

    /** A scroller whose two dimensions count every read, so a per-frame layout read shows up as a
     *  number; `dims` is what the next read reports (a resize the module has not been told about). */
    function makeCountingScroller(scrollWidth: number, clientWidth: number) {
      const fake = makeFakeScroller(scrollWidth, clientWidth, 0);
      const reads = { scrollWidth: 0, clientWidth: 0 };
      const dims = { scrollWidth, clientWidth };
      Object.defineProperty(fake, 'scrollWidth', { get: () => { reads.scrollWidth++; return dims.scrollWidth; }, configurable: true });
      Object.defineProperty(fake, 'clientWidth', { get: () => { reads.clientWidth++; return dims.clientWidth; }, configurable: true });
      return { fake, reads, dims };
    }

    const observerOf = (fake: FakeScroller): RecordingResizeObserver => {
      const found = RecordingResizeObserver.instances.find((o) => o.observed.includes(fake));
      if (!found) throw new Error('no ResizeObserver observed the scroller');
      return found;
    };

    const register = (fake: FakeScroller) => registerDeckScroller(fake as unknown as HTMLElement);

    let now: ReturnType<typeof vi.spyOn>;

    /** `alpha` (x 960, battery 40) and `beta` (x 300, battery 70): beta is the first pick. */
    beforeEach(() => {
      RecordingResizeObserver.instances = [];
      vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
      now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      seedLocale([['alpha', DockingState.Active, 40], ['beta', DockingState.Recalled, 70]]);
      makeRobotRef('alpha', 960);
      makeRobotRef('beta', 300);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      useLocaleStore.setState({ locales: {} });
    });

    describe('the dimensions are measured, never read per frame', () => {
      it('reads scrollWidth and clientWidth at registration, and not again on any tick, float update or follow', () => {
        const { fake, reads } = makeCountingScroller(3840, 375);
        register(fake);
        expect(reads.scrollWidth).toBeGreaterThan(0);
        expect(reads.clientWidth).toBeGreaterThan(0);
        const atRegistration = { ...reads };

        tick(); // picks beta and starts its float
        const vars = lastToVars(lastCreatedTimeline());
        (vars.onUpdate as () => void)(); // one float frame
        (vars.onComplete as () => void)(); // lands: the follow begins
        for (let i = 0; i < 5; i++) tick(); // five follow frames, each writing scrollLeft

        expect(getFollowedRobotId()).toBe('beta');
        expect(reads).toEqual(atRegistration);
      });

      it('a resize re-measures: the target follows the new scroll width', () => {
        const { fake, dims } = makeCountingScroller(3840, 375);
        register(fake);
        expect(deckCameraTargetFor('alpha')).toBeCloseTo(1732.5, 3);

        dims.scrollWidth = 1920; // the box narrowed; no resize reported yet
        expect(deckCameraTargetFor('alpha')).toBeCloseTo(1732.5, 3);

        observerOf(fake).fire();
        expect(deckCameraTargetFor('alpha')).toBeCloseTo(960 - 187.5, 3);
      });

      it('observes the scroller on registration and disconnects it on unregistration', () => {
        const { fake } = makeCountingScroller(3840, 375);
        register(fake);
        const observer = observerOf(fake);
        expect(observer.disconnected).toBe(false);

        registerDeckScroller(null);

        expect(observer.disconnected).toBe(true);
      });

      it('swapping scrollers disconnects the old observer and observes the new scroller', () => {
        const { fake: first } = makeCountingScroller(3840, 375);
        const { fake: second } = makeCountingScroller(2560, 375);
        register(first);
        register(second);

        expect(observerOf(first).disconnected).toBe(true);
        expect(observerOf(second).disconnected).toBe(false);
      });

      it('measures once and still works where there is no ResizeObserver', () => {
        vi.stubGlobal('ResizeObserver', undefined);
        const { fake } = makeCountingScroller(3840, 375);

        expect(() => register(fake)).not.toThrow();
        expect(deckCameraTargetFor('alpha')).toBeCloseTo(1732.5, 3);
      });
    });

    describe('with nothing to scroll (scrollWidth equals clientWidth)', () => {
      it('deckCameraTargetFor is null', () => {
        const { fake } = makeCountingScroller(1920, 1920);
        register(fake);

        expect(deckCameraTargetFor('alpha')).toBeNull();
      });

      it('the ticker neither picks nor floats, however long it waits — it does no work at all', () => {
        const { fake } = makeCountingScroller(1920, 1920);
        register(fake);

        tick();
        now.mockReturnValue(1000 + 100 * DECK_CAMERA_COOLDOWN_MS);
        tick();

        expect(gsap.timeline).not.toHaveBeenCalled();
        expect(getFollowedRobotId()).toBeNull();
        // A tick that reached pick() would find a winner it cannot float to and restamp the
        // cooldown; the boot sentinel surviving shows the tick returned before any of that.
        expect(__deckCameraStateForTest().cooldownStartedAt).toBe(-Infinity);
      });

      it('moveCameraTo starts nothing and reports false', () => {
        const { fake } = makeCountingScroller(1920, 1920);
        register(fake);

        expect(moveCameraTo('alpha')).toBe(false);
        expect(gsap.timeline).not.toHaveBeenCalled();
        expect(getFollowedRobotId()).toBeNull();
      });

      it('a robot edit-return starts nothing', () => {
        const { fake } = makeCountingScroller(1920, 1920);
        register(fake);

        useUIStore.getState().selectRobot('alpha');
        useUIStore.getState().setActiveHubTile('robots');
        useUIStore.getState().setActiveHubTile(null);

        expect(gsap.timeline).not.toHaveBeenCalled();
        expect(getFollowedRobotId()).toBeNull();
      });

      it('a resize that opens a range lets the next tick pick', () => {
        const { fake, dims } = makeCountingScroller(1920, 1920);
        register(fake);
        tick();
        expect(gsap.timeline).not.toHaveBeenCalled();

        dims.scrollWidth = 3840;
        observerOf(fake).fire();
        tick();

        expect(gsap.timeline).toHaveBeenCalledTimes(1);
        expect(getFollowedRobotId()).toBe('beta');
      });

      it('a resize that closes the range stands the camera down: the follow ends, the marker goes, scrollLeft is left alone', () => {
        const { fake, dims } = makeCountingScroller(3840, 375);
        register(fake);
        tick();
        (lastToVars(lastCreatedTimeline()).onComplete as () => void)();
        expect(getFollowedRobotId()).toBe('beta');
        fake.scrollLeft = 100;

        dims.scrollWidth = 375;
        observerOf(fake).fire();

        expect(getFollowedRobotId()).toBeNull();
        expect(getTimeline(DECK_CAMERA_TIMELINE_ID)).toBeUndefined();
        tick();
        expect(fake.scrollLeft).toBe(100);
      });

      it('a resize that closes the range mid-float kills the float', () => {
        const { fake, dims } = makeCountingScroller(3840, 375);
        register(fake);
        tick();
        const float = lastCreatedTimeline();
        expect(getFollowedRobotId()).toBe('beta');

        dims.scrollWidth = 375;
        observerOf(fake).fire();

        expect(float.kill).toHaveBeenCalled();
        expect(getFollowedRobotId()).toBeNull();
      });
    });
  });
});
