import { afterEach, vi } from 'vitest';

// Hand the event loop one turn after every test (backlog 108). Vitest awaits synchronous tests on microtasks alone, so
// a file of them never reads its messages: the main process's answer to a progress report waits unread, and once 60 s
// have gone the report's timer fires first, as an unhandled 'Timeout calling "onTaskUpdate"' and exit code 1 with every
// test passing. The turn lets the answer in. It can't help inside a test: keep any one test well under 60 s in a full
// run, splitting it (`it.each`) if it nears that. The real setImmediate, taken before a test can fake it.
const realSetImmediate = setImmediate;
afterEach(() => new Promise<void>((done) => { realSetImmediate(done); }));

// randomCoordinate() (src/utils/seedUtils.ts) drives useLocaleStore's default
// locale coordinates (localeStore.ts) so a real page load lands somewhere
// different each time, rather than always the same fixed plot. The whole
// suite predates that change and widely assumes the default locale sits at a
// fixed, reproducible coordinate pair — spawnSystem/factoryPlacementSystem/
// audioSwells etc. all derive seeded (noise-map) generation from it and
// assert determinism across repeated calls. Rather than pin coordinates in
// every one of those test files individually, mock randomCoordinate() back
// to a fixed (12, 68)-equivalent sequence (alternating on each call) for the
// whole suite — restoring the exact pre-randomization default. Individual
// test files that want to verify the *real* random behavior (seedUtils.test.ts)
// call vi.unmock('@/utils/seedUtils') to opt back out of this.
vi.mock('@/utils/seedUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./src/utils/seedUtils')>();
  let call = 0;
  return {
    ...actual,
    randomCoordinate: () => (call++ % 2 === 0 ? 12 : 68),
  };
});

// Minimal GSAP mock for unit tests to avoid DOM queries and timing issues.
vi.mock('gsap', () => {
  type TimelineConfig = { onComplete?: () => void; paused?: boolean } | undefined;
  interface TimelineObj {
    set(target?: unknown, vars?: unknown): TimelineObj;
    to(target?: unknown, config?: TimelineConfig): TimelineObj;
    fromTo(a?: unknown, b?: unknown, config?: TimelineConfig): TimelineObj;
    call(fn?: () => void): TimelineObj;
    eventCallback(): TimelineObj;
    kill(): void;
    play(): TimelineObj;
    add(child?: unknown, position?: unknown): TimelineObj;
    pause(time?: number): TimelineObj;
    paused(): boolean;
    progress(value?: number): number | TimelineObj;
  }

  const noop = (startPaused = false): TimelineObj => {
    // The two pieces of state this stub keeps: whether the timeline is paused, as real GSAP's
    // paused() getter reports it — set by `{ paused: true }` at creation, pause() and play().
    // timelineMap.ts's pauseWorldTimelines() / resumeWorldTimelines() (docs/specs/OFF_SCREEN.md
    // assumption 3) read it to pause only the world timelines that are playing and to play
    // only those again; missing until 2026-10-30, the same masking pattern as .kill() and
    // .play() below — no consumer read paused() before the power rocker became a pause. And its
    // progress, as a plain 0–1 number: the off screen's boot theatre jumps to ready with
    // progress(1) on a tap or under reduced motion (docs/tasks/OFF_SCREEN.md Task 16b), and its
    // tests read the value back. Never advanced by a clock here.
    let paused = startPaused;
    let progress = 0;
    const obj = {
      // No onComplete on tl.set() (real GSAP's .set() vars don't take one
      // either) — it's an immediate, synchronous step, unlike .to()/.fromTo()
      // below. Missing until 2026-09-10, same class of gap as .kill() below:
      // masked because no prior consumer called tl.set() until
      // AccordionContainer's overflow-visibility fix needed a same-timeline
      // step that runs before the height tween rather than a separate
      // pre-timeline style mutation.
      set: (_target?: unknown, _vars?: unknown) => obj as TimelineObj,
      to: (_target?: unknown, config?: TimelineConfig) => {
        if (config && typeof config.onComplete === 'function') {
          Promise.resolve().then(() => config.onComplete && config.onComplete());
        }
        return obj as TimelineObj;
      },
      fromTo: (_a?: unknown, _b?: unknown, config?: TimelineConfig) => {
        if (config && typeof config.onComplete === 'function') {
          Promise.resolve().then(() => config.onComplete && config.onComplete());
        }
        return obj as TimelineObj;
      },
      call: (fn?: () => void) => {
        if (typeof fn === 'function') Promise.resolve().then(() => fn());
        return obj as TimelineObj;
      },
      eventCallback: () => obj as TimelineObj,
      // Every real consumer stores a gsap.timeline() result via
      // timelineMap.ts's setTimeline() and later calls .kill() on it via
      // killTimeline() (on unmount, or at the top of any re-run of the
      // effect that created it) — this mock's own timeline object needs a
      // matching no-op, same as delayedCall's below already has. Missing
      // until 2026-09-09: masked for a long time because most consumers'
      // own tests either supply a local gsap mock with its own .kill(), or
      // (CabinetBox specifically, before its width-gate fix) never
      // actually got far enough to register a real timeline in tests that
      // don't drive a ResizeObserver — found live once that gate was
      // removed and CabinetBox's timeline started registering (and later
      // getting killed) unconditionally on mount, in every test file that
      // renders a Button/Toggle without a local gsap mock of its own.
      kill: () => { },
      // swimAnimation.ts's createSwimTimeline() builds its timeline `paused:
      // true` (so it can register the timeline via setTimeline() before
      // anything plays) and calls tl.play() itself right before returning —
      // missing until 2026-09-27, same masking pattern as .kill()'s own gap
      // above: no consumer's test exercised this call path until
      // swimAnimation.test.ts (docs/tasks/TEST_COVERAGE_CORE_MODULES.md
      // Task 8) became the first test to invoke createSwimTimeline for real
      // rather than mocking swimAnimation.ts itself.
      play: () => { paused = false; return obj as TimelineObj; },
      // timelineMap.ts's resumeWorldTimelines() unpauses with resume(), which keeps a reversed timeline reversed
      // (backlog 84's turn-back arc); this stub has no direction, so it is play() here.
      resume: () => { paused = false; return obj as TimelineObj; },
      // BubbleStream.tsx nests one child timeline per bubble via tl.add() and rewinds with
      // tl.pause(0) when its building is inactive. Its own test file swaps in a recording
      // mock, but any file that renders a real Factory without stubbing BubbleStream (see
      // FactoryBubbleStream.test.tsx for the stub) hits these through this mock.
      add: (_child?: unknown, _position?: unknown) => obj as TimelineObj,
      pause: (_time?: number) => { paused = true; return obj as TimelineObj; },
      paused: () => paused,
      progress: (value?: number) => {
        if (value === undefined) return progress;
        progress = value;
        return obj as TimelineObj;
      },
    };
    return obj as TimelineObj;
  };
  // A module-level tween (gsap.to / gsap.fromTo): the chainable shape callers use at once, and whether it is paused,
  // kept as the timeline stub keeps it.
  const tweenStub = () => {
    let paused = false;
    return {
      progress: () => 0,
      kill: () => { },
      pause: () => { paused = true; },
      play: () => { paused = false; },
      resume: () => { paused = false; },
      paused: () => paused,
    };
  };
  const mocked = {
    // timeline accepts an optional config; if onComplete provided, call it synchronously
    timeline: (config?: TimelineConfig) => {
      if (config && typeof config.onComplete === 'function') {
        // call on next microtask to emulate async completion
        Promise.resolve().then(() => config.onComplete && config.onComplete());
      }
      return noop(config?.paused === true);
    },
    set: () => { },
    // The ticker's clock and its frame listeners, as a shape only: workLoop.ts reads `gsap.ticker.time`
    // for its default clock (now also at pauseWorkLoop(), docs/specs/OFF_SCREEN.md assumption 4 — the
    // first read any test reached without injecting `now`, 2026-10-30) and adds/removes a dissolve
    // copy's follow listener. Time never advances here; tests that care about the clock inject one.
    ticker: { time: 0, add: () => { }, remove: () => { } },
    // Module-level to()/fromTo() (distinct from a timeline instance's own .to()/.fromTo() above)
    // return a real GSAP Tween whose .progress()/.kill()/.pause()/.play() callers may chain off
    // immediately and synchronously — useOrbiterMotion.ts's drift setup does exactly this
    // (`gsap.to(el, {...}).progress(phase)`) at mount, for every real RobotBody render in any
    // test file that doesn't supply its own gsap mock. No onUpdate/onComplete auto-fire, same as
    // every other mock in this file — only a shape safe to chain off, not real tween behavior.
    // `paused()` too, as the timeline stub has it: timelineMap's setTimeline and pauseWorldTimelines read it from
    // anything registered (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R30).
    to: () => tweenStub(),
    fromTo: () => tweenStub(),
    // Minimal delayedCall mock — does NOT auto-fire fn (unlike .timeline's
    // onComplete above): idleSystem.ts uses delayedCall to throttle repeated
    // self-scheduling (handleRobotIdle -> handleRobotArrival -> delayedCall ->
    // handleRobotIdle again), and firing it eagerly on a microtask would
    // recurse without the real timer's delay ever elapsing. Returns an object
    // with a no-op kill(), since callers store the result and may cancel it.
    delayedCall: (_delay?: number, _fn?: () => void) => ({ kill: () => { } }),
    // quickTo mock (useEasedControlValue.ts's own retargetable-tween ease, added alongside the
    // slider-ease feature) — returns a callable that emulates real quickTo's own "retarget
    // toward a new value" call shape: mutates the target's own property (so onComplete's
    // `proxyRef.current.v` read isn't stale — a real bug found live, this mock originally fired
    // onComplete without ever writing the value it reads back), then fires vars.onComplete on a
    // microtask, same timing convention as .timeline's own onComplete above. Never calls
    // onUpdate (like every other mock in this file) — useEasedControlValue relies on onComplete
    // alone to reach the exact target in a test environment, documented on its own module.
    quickTo: (target: Record<string, number>, prop: string, vars?: { onComplete?: () => void }) => {
      return (value: number) => {
        target[prop] = value;
        if (vars && typeof vars.onComplete === 'function') {
          Promise.resolve().then(() => vars.onComplete && vars.onComplete());
        }
      };
    },
    // No-op — killTweensOf targets a real Tween's internal registry this mock never populates.
    killTweensOf: () => { },
    // No-op — RosterBoard registers gsap's Flip plugin at module load (docs/tasks/LAYOUT_REWORK.md
    // Task 22), so every test that imports the board, or a screen that renders it, reaches this. A test
    // that drives the glide mocks 'gsap/dist/Flip' itself (RosterBoard.test.tsx).
    registerPlugin: () => { },
    utils: { selector: () => () => [] },
    // gsap.matchMedia(), as a shape: `add(query, fn)` runs fn at once when the page's own matchMedia says the
    // query matches (jsdom has none, so a test stubs `window.matchMedia` to drive it) and never again; `revert()`
    // is a no-op. The off screen's boot theatre jumps to ready under `(prefers-reduced-motion: reduce)` through
    // it (docs/tasks/OFF_SCREEN.md Task 16b). Not a real MatchMedia: no listeners, no context revert.
    matchMedia: () => {
      const mm = {
        add: (query: string, fn: () => void) => {
          const page = (globalThis as unknown as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
          if (page?.(query).matches) fn();
          return mm;
        },
        revert: () => { },
      };
      return mm;
    },
  };
  return { default: mocked, ...mocked };
});

// Polyfill ResizeObserver for test environment (Radix use-size expects it).
if ((globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver === undefined) {
  // Minimal no-op ResizeObserver mock sufficient for tests
  class MockResizeObserver {
    observe(_target: Element) {}
    unobserve(_target: Element) {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver?: typeof MockResizeObserver }).ResizeObserver = MockResizeObserver;
}
