// ========================================
// IMPORTS
// ========================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startStageCues, stopStageCues } from './stageCues';
import { slideRunning, hideOnBar, lastBarIn, emergeOnBar } from './workLoop';
import { AudioEngine } from '../engine/AudioEngine';
import { cancelSchedule, getTickSeconds, positionAt, scheduleRepeat } from '../engine/beatClock';
import { DEFAULT_LOCALE_ID } from '../stores/attenuationStyleStore';
import { DEFAULT_LOCALE, useLocaleStore } from '../stores/localeStore';
import { BEATS_PER_MEASURE, EXIT_FADE_MIN_STEPS } from '../constants';
import { DockingState } from '../types/Robot';
import type { Robot, RobotActivity } from '../types/Robot';

// ========================================
// MOCKS
// ========================================

// The grid: scheduleRepeat hands back its callback (tick() below runs it); the position and the tick length are
// whatever each test sets, so a tick's step is chosen, not counted.
vi.mock('../engine/beatClock', () => ({
  scheduleRepeat: vi.fn(() => 'fade-schedule'),
  cancelSchedule: vi.fn(),
  positionAt: vi.fn(),
  getTickSeconds: vi.fn(),
}));

// The loop's side is its own suite's (workLoop.test.ts); here hideOnBar's call is read, and slideRunning answers from
// `slides` (below), which hideOnBar fills and a test empties when the slide ends. emergeOnBar's call is read too; its
// default is a no-op, and the slide out's tests give it the loop's write of 'emerging'.
vi.mock('./workLoop', () => ({ hideOnBar: vi.fn(), slideRunning: vi.fn(), lastBarIn: vi.fn(), emergeOnBar: vi.fn() }));

// ========================================
// HELPERS
// ========================================

/** One sixteenth's length at the mocked tempo: 0.125 s is 120 BPM. */
const TICK = 0.125;
const SIXTEENTHS = BEATS_PER_MEASURE * 4;

function makeRobot(id: string, overrides: Partial<Robot> = {}): Robot {
  return {
    id,
    name: id,
    identityColor: '#428d95',
    gemSeed: 1,
    position: { x: 100, y: 100 },
    docking: DockingState.Docked,
    activity: 'hiding',
    batteryLevel: 10,
    audioMode: 'none',
    ...overrides,
  } as Robot;
}

const setRoster = (robots: Robot[]): void =>
  useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots } } });

const update = (id: string, patch: Partial<Robot>): void =>
  useLocaleStore.getState().updateRobot(DEFAULT_LOCALE_ID, id, patch);

const activity = (id: string, a: RobotActivity) => update(id, { activity: a });

// The two records the system reads an entry's start from, faked where they are kept: the engine's fade record (set by
// the schedule, deleted by the cancel) and the loop's running slide (set by hideOnBar, gone when a test ends it).
const fades = new Set<string>();
const slides = new Set<string>();
const fade = vi.spyOn(AudioEngine, 'scheduleExitFade').mockImplementation((id) => void fades.add(id));
const cancel = vi.spyOn(AudioEngine, 'cancelExitFade').mockImplementation((id) => void fades.delete(id));
vi.spyOn(AudioEngine, 'hasExitFade').mockImplementation((id) => fades.has(id));
/** The lead from the context clock to a tick's time leaving the speakers; 0 unless a test sets one. */
const heard = vi.spyOn(AudioEngine, 'secondsUntilHeard');

/** The slide reached its end ('offstage' written) or was reversed and killed: the loop no longer runs one. */
const slideEnds = (id: string): void => void slides.delete(id);
/** The engine's side of an Active landing: landOnActive's cancelExitFade, without counting as this system's cancel. */
const landedActive = (id: string): void => void fades.delete(id);

/** Run the system's '16n' callback for a tick on `step` (1..16) at audio time `time`. */
function tick(step: number, time = 10 + step * TICK): number {
  vi.mocked(positionAt).mockReturnValue({ step, sixteenth: 64 + step - 1, measure: 4 });
  const onTick = vi.mocked(scheduleRepeat).mock.calls.at(-1)![1];
  onTick(time);
  return time;
}

// ========================================
// SETUP
// ========================================

beforeEach(() => {
  vi.clearAllMocks();
  fades.clear();
  slides.clear();
  vi.mocked(hideOnBar).mockImplementation((id) => void slides.add(id));
  vi.mocked(slideRunning).mockImplementation((id) => slides.has(id));
  vi.mocked(getTickSeconds).mockReturnValue(TICK);
  heard.mockReturnValue(0);
  setRoster([makeRobot('r1')]);
});

afterEach(() => {
  stopStageCues();
});

// ========================================
// TESTS
// ========================================

describe('stageCues — the grid starts each entry on the half-measure rule (backlog 84 Task 11, spec §1.4)', () => {
  it("runs on the sixteenth grid: one '16n' repeat", () => {
    startStageCues(DEFAULT_LOCALE_ID);
    expect(scheduleRepeat).toHaveBeenCalledTimes(1);
    expect(vi.mocked(scheduleRepeat).mock.calls[0][0]).toBe('16n');
  });

  it('half a measure is eight sixteenths', () => {
    expect(EXIT_FADE_MIN_STEPS).toBe(8);
    expect(SIXTEENTHS).toBe(16);
  });

  it.each([
    [1, 16],
    [5, 12],
    [9, 8], // exactly half a measure left: inclusive, it fades at once
  ])("a 'hiding' robot seen on step %i fades at once over the %i sixteenths to the bar, the slide with it", (step, left) => {
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tick(step);
    expect(fade).toHaveBeenCalledTimes(1);
    expect(fade).toHaveBeenCalledWith('r1', time, left * TICK);
    expect(hideOnBar).toHaveBeenCalledTimes(1);
    expect(hideOnBar).toHaveBeenCalledWith('r1', left * TICK);
  });

  it.each([10, 12, 16])('on step %i (under half a measure left) it holds until the bar-line tick, then takes the whole measure', (step) => {
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = step; s <= SIXTEENTHS; s += 1) tick(s);
    expect(fade).not.toHaveBeenCalled();
    expect(hideOnBar).not.toHaveBeenCalled();

    const bar = tick(1, 42);
    expect(fade).toHaveBeenCalledTimes(1);
    expect(fade).toHaveBeenCalledWith('r1', bar, SIXTEENTHS * TICK);
    expect(hideOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK);
  });

  it('the slide ends when the fade is heard: longer by the lead from the context clock to the tick, the fade unchanged', () => {
    heard.mockReturnValue(0.09); // the tick runs a lookahead ahead of the audio, plus the output latency
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tick(5);
    expect(heard).toHaveBeenCalledWith(time);
    expect(fade).toHaveBeenCalledWith('r1', time, 12 * TICK);
    expect(hideOnBar).toHaveBeenCalledWith('r1', 12 * TICK + 0.09);
  });

  it('a soloed robot (a slide, no fade) gets the same lead', () => {
    heard.mockReturnValue(0.09);
    setRoster([makeRobot('r1', { audioMode: 'solo' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tick(1);
    expect(hideOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK + 0.09);
  });

  it("the fade's length is read at the tick that starts it (a tempo change reaches the next fade)", () => {
    vi.mocked(getTickSeconds).mockReturnValue(0.2);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tick(5);
    expect(getTickSeconds).toHaveBeenCalledWith(time);
    expect(fade).toHaveBeenCalledWith('r1', time, 12 * 0.2);
  });

  it('a started robot is not started again on later ticks', () => {
    startStageCues(DEFAULT_LOCALE_ID);
    tick(3);
    for (let s = 4; s <= SIXTEENTHS; s += 1) tick(s);
    tick(1);
    tick(2);
    expect(fade).toHaveBeenCalledTimes(1);
    expect(hideOnBar).toHaveBeenCalledTimes(1);
  });

  it.each(['leaving', 'offstage', 'emerging', 'transit', 'working', 'waiting'] as const)('a %s robot gets nothing', (a) => {
    setRoster([makeRobot('r1', { activity: a })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tick(1);
    expect(fade).not.toHaveBeenCalled();
    expect(hideOnBar).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("each 'hiding' robot is started once, on its own tick", () => {
    setRoster([makeRobot('r1'), makeRobot('r2', { activity: 'leaving' }), makeRobot('r3')]);
    startStageCues(DEFAULT_LOCALE_ID);
    const first = tick(2);
    activity('r2', 'hiding');
    const second = tick(3);
    expect(fade.mock.calls).toEqual([
      ['r1', first, 15 * TICK],
      ['r3', first, 15 * TICK],
      ['r2', second, 14 * TICK],
    ]);
  });

  it('a robot that left entering and comes back later is started again', () => {
    startStageCues(DEFAULT_LOCALE_ID);
    tick(1);
    slideEnds('r1'); // the slide's end wrote 'offstage'
    activity('r1', 'offstage');
    tick(2);
    landedActive('r1'); // Active again: landOnActive cancelled the fade, then the exit
    activity('r1', 'emerging');
    tick(3);
    activity('r1', 'hiding');
    const again = tick(4);
    expect(fade).toHaveBeenCalledTimes(2);
    expect(fade).toHaveBeenLastCalledWith('r1', again, 13 * TICK);
    expect(hideOnBar).toHaveBeenCalledTimes(2);
  });

  describe('the system keeps no record of its own: an entry has started while the engine holds its fade or the loop runs its slide (review R1)', () => {
    it("a robot that leaves 'hiding' and re-enters between two ticks is started again (a turn-back's reverse ending at its spot while recalled again)", () => {
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      landedActive('r1'); // the turn-back: the fade cancelled, the slide reversing
      slideEnds('r1'); // the reverse reached its start and the slide was killed; recalled meanwhile, the robot heads home
      activity('r1', 'leaving'); // ... and the zero-length swim lands at once, within one GSAP tick:
      activity('r1', 'hiding'); // no sixteenth saw the gap
      const again = tick(2);
      expect(fade).toHaveBeenCalledTimes(2);
      expect(fade).toHaveBeenLastCalledWith('r1', again, 15 * TICK);
      expect(hideOnBar).toHaveBeenCalledTimes(2);
    });

    it('a turn-back mid-slide (the fade cancelled, the slide still reversing) is not started again while the slide runs', () => {
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      landedActive('r1');
      tick(2);
      tick(3);
      expect(fade).toHaveBeenCalledTimes(1);
      expect(hideOnBar).toHaveBeenCalledTimes(1);
    });

    it('a soloed entry (a slide, no fade) is not started again while its slide runs', () => {
      setRoster([makeRobot('r1', { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      tick(2);
      expect(hideOnBar).toHaveBeenCalledTimes(1);
    });
  });

  describe('Solo beats the fade (spec §1.5, A8)', () => {
    it("a soloed 'hiding' robot gets the slide on the same timing and no fade", () => {
      setRoster([makeRobot('r1', { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tick(12);
      expect(hideOnBar).not.toHaveBeenCalled();
      tick(1);
      expect(fade).not.toHaveBeenCalled();
      expect(hideOnBar).toHaveBeenCalledTimes(1);
      expect(hideOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK);
    });

    it.each(['mute', 'highlight'] as const)('a %s robot still fades', (audioMode) => {
      setRoster([makeRobot('r1', { audioMode })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      expect(fade).toHaveBeenCalledTimes(1);
    });

    it('a started robot that becomes soloed is cancelled on the next tick, once', () => {
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      tick(2);
      expect(cancel).not.toHaveBeenCalled();
      update('r1', { audioMode: 'solo' });
      const at = tick(3);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(cancel).toHaveBeenCalledWith('r1', at); // timed at the tick: no untimed ramp inside a Transport callback
      tick(4);
      tick(5);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(fade).toHaveBeenCalledTimes(1);
      expect(hideOnBar).toHaveBeenCalledTimes(1);
    });

    it('a robot started soloed is never cancelled (it has no fade)', () => {
      setRoster([makeRobot('r1', { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      tick(2);
      expect(cancel).not.toHaveBeenCalled();
    });
  });

  describe('the edges', () => {
    it('no position (no transport) does nothing', () => {
      startStageCues(DEFAULT_LOCALE_ID);
      vi.mocked(positionAt).mockReturnValue(undefined);
      vi.mocked(scheduleRepeat).mock.calls[0][1](10);
      expect(fade).not.toHaveBeenCalled();
      expect(hideOnBar).not.toHaveBeenCalled();
    });

    it('no tick length does nothing, and the robot is started on the first tick that has one', () => {
      startStageCues(DEFAULT_LOCALE_ID);
      vi.mocked(getTickSeconds).mockReturnValue(undefined);
      tick(1);
      expect(fade).not.toHaveBeenCalled();
      expect(hideOnBar).not.toHaveBeenCalled();
      vi.mocked(getTickSeconds).mockReturnValue(TICK);
      tick(2);
      expect(fade).toHaveBeenCalledTimes(1);
    });

    it('another locale, or an unknown one, is not read', () => {
      startStageCues('elsewhere');
      tick(1);
      expect(fade).not.toHaveBeenCalled();
      expect(hideOnBar).not.toHaveBeenCalled();
    });

    it('stop cancels the repeat and is idempotent; a restart does not start again an entry whose fade and slide still run', () => {
      startStageCues(DEFAULT_LOCALE_ID);
      tick(1);
      stopStageCues();
      expect(cancelSchedule).toHaveBeenCalledTimes(1);
      expect(cancelSchedule).toHaveBeenCalledWith('fade-schedule');
      stopStageCues();
      expect(cancelSchedule).toHaveBeenCalledTimes(1);

      startStageCues(DEFAULT_LOCALE_ID);
      tick(2);
      expect(fade).toHaveBeenCalledTimes(1); // nothing of its own to forget: the records are the engine's and the loop's
    });

    it('start while running does not schedule a second repeat', () => {
      startStageCues(DEFAULT_LOCALE_ID);
      startStageCues(DEFAULT_LOCALE_ID);
      expect(scheduleRepeat).toHaveBeenCalledTimes(1);
    });
  });
});

// Roadmap 94 Task 24 (docs/specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md §1.11): a Recalled robot at its port waits for
// its hold, the bar line after its exit turn, and its fade ends there. Measure m runs from bar line m to bar line m + 1,
// so a hold of H fades over measure H − 1, the exit turn's own bar.
describe('stageCues — a Recalled robot waits at its port for its hold (roadmap 94 Task 24)', () => {
  /** A tick on `step` of `measure`. */
  const tickIn = (measure: number, step: number, time = 100 + measure * SIXTEENTHS * TICK + step * TICK): number => {
    vi.mocked(positionAt).mockReturnValue({ step, sixteenth: measure * SIXTEENTHS + step - 1, measure });
    vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](time);
    return time;
  };
  const recalled = (hold: number) => setRoster([makeRobot('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: hold, exitsAtMeasure: hold - 1 })]);

  it('a hold two or more bars ahead gets nothing on any tick', () => {
    recalled(12);
    startStageCues(DEFAULT_LOCALE_ID);
    for (const measure of [9, 10]) for (let step = 1; step <= SIXTEENTHS; step++) tickIn(measure, step);
    expect(fade).not.toHaveBeenCalled();
    expect(hideOnBar).not.toHaveBeenCalled();
  });

  it('on the bar line of the hold\'s last bar it gets the fade and the slide over the whole measure', () => {
    recalled(12);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let step = 1; step <= SIXTEENTHS; step++) tickIn(10, step);
    const time = tickIn(11, 1);
    expect(fade).toHaveBeenCalledTimes(1);
    expect(fade).toHaveBeenCalledWith('r1', time, SIXTEENTHS * TICK);
    expect(hideOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK);
  });

  it.each([
    [5, 12],
    [9, 8],
  ])('arriving in the last bar on step %i (half a measure or more left) it gets both over the %i sixteenths left', (step, left) => {
    recalled(12);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(11, step);
    expect(fade).toHaveBeenCalledWith('r1', time, left * TICK);
    expect(hideOnBar).toHaveBeenCalledWith('r1', left * TICK);
  });

  it('arriving in the last bar with under half a measure left gets nothing until it is Docked, then today\'s rule', () => {
    recalled(12);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let step = 10; step <= SIXTEENTHS; step++) tickIn(11, step);
    expect(fade).not.toHaveBeenCalled();
    // The hold lands: Docked on bar line 12, and the whole of measure 12 is its fade.
    update('r1', { docking: DockingState.Docked, dockingHoldUntilMeasure: undefined });
    const bar = tickIn(12, 1);
    expect(fade).toHaveBeenCalledWith('r1', bar, SIXTEENTHS * TICK);
  });

  it('on the hold\'s own bar line, still Recalled (the lifecycle tick not run yet), it takes today\'s rule: the whole measure', () => {
    recalled(12);
    startStageCues(DEFAULT_LOCALE_ID);
    const bar = tickIn(12, 1);
    expect(fade).toHaveBeenCalledWith('r1', bar, SIXTEENTHS * TICK);
  });

  it('only a Recalled robot waits: one already Undocking while still entering (a hidden tab) keeps today\'s rule', () => {
    setRoster([makeRobot('r1', { docking: DockingState.Undocking, dockingHoldUntilMeasure: 12 })]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(9, 1);
    expect(fade).toHaveBeenCalledWith('r1', time, SIXTEENTHS * TICK);
  });

  it('a soloed Recalled robot waits the same and then gets the slide alone', () => {
    setRoster([makeRobot('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: 12, audioMode: 'solo' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    expect(hideOnBar).not.toHaveBeenCalled();
    tickIn(11, 1);
    expect(fade).not.toHaveBeenCalled();
    expect(hideOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK);
  });
});

// Roadmap 107 Tasks 12 and 15a (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, §1.5 step 1): every sixteenth, each Recalled
// robot with a hold is told the seconds until the cue tick before its hold's last bar (measure hold − 1) runs, whatever
// it is doing: a robot just short of cover by then is 'hiding' when the last bar's own tick starts its whole-bar fade.
describe('stageCues — the last bar\'s time reaches the loop (roadmap 107 Tasks 12, 15a)', () => {
  const tickIn = (measure: number, step: number, time = 100 + measure * SIXTEENTHS * TICK + step * TICK): number => {
    vi.mocked(positionAt).mockReturnValue({ step, sixteenth: measure * SIXTEENTHS + step - 1, measure });
    vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](time);
    return time;
  };
  const recalled = (id: string, hold: number, overrides: Partial<Robot> = {}) =>
    makeRobot(id, { docking: DockingState.Recalled, dockingHoldUntilMeasure: hold, activity: 'transit', ...overrides });

  it('a Recalled robot with a hold gets the seconds to the tick before its last bar on the tick that sees it', () => {
    setRoster([recalled('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(9, 5); // sixteenth 148; the last bar (measure 11) starts on sixteenth 176, the tick before it is 175
    expect(lastBarIn).toHaveBeenCalledTimes(1);
    expect(lastBarIn).toHaveBeenCalledWith('r1', 27 * TICK);
  });

  it('it is told again on every tick, the value counting down: zero on the tick before the last bar, one tick below on its own', () => {
    setRoster([recalled('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    tickIn(10, 2);
    tickIn(10, 16);
    tickIn(11, 1);
    expect(vi.mocked(lastBarIn).mock.calls).toEqual([
      ['r1', 15 * TICK],
      ['r1', 14 * TICK],
      ['r1', 0],
      ['r1', -TICK],
    ]);
  });

  it('a tempo change reaches it on the next tick: the seconds are the tick\'s own length', () => {
    setRoster([recalled('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    vi.mocked(getTickSeconds).mockReturnValue(0.25);
    tickIn(10, 2);
    expect(lastBarIn).toHaveBeenLastCalledWith('r1', 14 * 0.25);
  });

  it('the seconds are as the tick runs: the lead from the tick\'s time to the speakers is not added', () => {
    heard.mockReturnValue(0.09);
    setRoster([recalled('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    expect(lastBarIn).toHaveBeenCalledWith('r1', 15 * TICK);
  });

  it('past the tick before the last bar the seconds go below zero', () => {
    setRoster([recalled('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 5);
    expect(lastBarIn).toHaveBeenCalledWith('r1', -5 * TICK);
  });

  it.each<RobotActivity>(['transit', 'working', 'waiting', 'leaving', 'hiding'])('it is told whatever it is doing: %s', (a) => {
    setRoster([recalled('r1', 12, { activity: a })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    expect(lastBarIn).toHaveBeenCalledWith('r1', 15 * TICK);
  });

  it('a Recalled robot with no hold, an Active one, a Docked one and an Undocking one are not told', () => {
    setRoster([
      recalled('r1', 12, { dockingHoldUntilMeasure: undefined }),
      makeRobot('r2', { docking: DockingState.Active, activity: 'transit', dockingHoldUntilMeasure: 12 }),
      makeRobot('r3', { docking: DockingState.Docked, activity: 'offstage', dockingHoldUntilMeasure: 12 }),
      makeRobot('r4', { docking: DockingState.Undocking, activity: 'offstage', dockingHoldUntilMeasure: 12 }),
    ]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    expect(lastBarIn).not.toHaveBeenCalled();
  });

  it('each Recalled robot is told its own', () => {
    setRoster([recalled('r1', 12), recalled('r2', 14)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(10, 1);
    expect(lastBarIn).toHaveBeenCalledWith('r1', 15 * TICK);
    expect(lastBarIn).toHaveBeenCalledWith('r2', 47 * TICK);
  });

  it('with no position or no tick length nobody is told', () => {
    setRoster([recalled('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    vi.mocked(getTickSeconds).mockReturnValue(undefined);
    tickIn(10, 1);
    vi.mocked(getTickSeconds).mockReturnValue(TICK);
    vi.mocked(positionAt).mockReturnValue(undefined);
    vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](10);
    expect(lastBarIn).not.toHaveBeenCalled();
  });
});

// Roadmap 107 Task 20 (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.5 step 3, §1.6): each Undocking robot still 'offstage' is
// told the seconds until its entrance is heard, (hold × 16 − at.sixteenth) × tick plus the lead to the speakers, and the
// loop slides it out over them. A hold of H enters on bar line H, so the Undocking bar is measure H − 1. Seen on that
// bar's own tick or the one after (§1.1): the seconds count from the tick that sees it, so the slide ends on the
// entrance as heard either way.
describe('stageCues — the slide out\'s cue (roadmap 107 Task 20)', () => {
  const tickIn = (measure: number, step: number, time = 100 + measure * SIXTEENTHS * TICK + step * TICK): number => {
    vi.mocked(positionAt).mockReturnValue({ step, sixteenth: measure * SIXTEENTHS + step - 1, measure });
    vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](time);
    return time;
  };
  const undocking = (id: string, hold: number | undefined, overrides: Partial<Robot> = {}) =>
    makeRobot(id, { docking: DockingState.Undocking, dockingHoldUntilMeasure: hold, activity: 'offstage', ...overrides });

  // The loop's side of the cue: the slide starts at once and writes 'emerging' (workLoop.slideOut).
  beforeEach(() => {
    vi.mocked(emergeOnBar).mockImplementation((id) => activity(id, 'emerging'));
    heard.mockReturnValue(0.09);
  });

  it('on the Undocking bar\'s own tick it is told the whole bar plus the lead to the speakers', () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(11, 1);
    expect(heard).toHaveBeenCalledWith(time);
    expect(emergeOnBar).toHaveBeenCalledTimes(1);
    expect(emergeOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK + 0.09);
  });

  it('first seen a tick late it is told one tick less, so the slide still ends as the entrance is heard', () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 2);
    expect(emergeOnBar).toHaveBeenCalledWith('r1', (SIXTEENTHS - 1) * TICK + 0.09);
  });

  it('a hold set further ahead counts to its own bar line', () => {
    setRoster([undocking('r1', 13)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).toHaveBeenCalledWith('r1', 2 * SIXTEENTHS * TICK + 0.09);
  });

  it('once it is emerging it is told nothing more', () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let step = 1; step <= SIXTEENTHS; step++) tickIn(11, step);
    expect(emergeOnBar).toHaveBeenCalledTimes(1);
  });

  it('an emerging robot is told nothing', () => {
    setRoster([undocking('r1', 12, { activity: 'emerging' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).not.toHaveBeenCalled();
  });

  it('the seconds are the tick\'s own length: a tempo change reaches the cue', () => {
    vi.mocked(getTickSeconds).mockReturnValue(0.2);
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(11, 3);
    expect(getTickSeconds).toHaveBeenCalledWith(time);
    expect(emergeOnBar).toHaveBeenCalledWith('r1', (SIXTEENTHS - 2) * 0.2 + 0.09);
  });

  it.each([
    ['Docked', DockingState.Docked],
    ['Active', DockingState.Active],
    ['Recalled', DockingState.Recalled],
  ] as const)('a %s robot that is offstage is told nothing', (_name, docking) => {
    setRoster([undocking('r1', 12, { docking })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).not.toHaveBeenCalled();
  });

  it.each<RobotActivity>(['leaving', 'hiding', 'transit', 'working', 'waiting'])('an Undocking robot that is %s is told nothing', (a) => {
    setRoster([undocking('r1', 12, { activity: a })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).not.toHaveBeenCalled();
  });

  it('an Undocking robot with no hold is told nothing', () => {
    setRoster([undocking('r1', undefined)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).not.toHaveBeenCalled();
  });

  it('each Undocking robot is told its own', () => {
    setRoster([undocking('r1', 12), undocking('r2', 13), undocking('r3', 12, { docking: DockingState.Docked })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(vi.mocked(emergeOnBar).mock.calls).toEqual([
      ['r1', SIXTEENTHS * TICK + 0.09],
      ['r2', 2 * SIXTEENTHS * TICK + 0.09],
    ]);
  });

  it('the system keeps no record of its own: a robot the loop left offstage (no site in the world) is told again on the next tick', () => {
    vi.mocked(emergeOnBar).mockImplementation(() => {});
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    tickIn(11, 2);
    expect(vi.mocked(emergeOnBar).mock.calls).toEqual([
      ['r1', SIXTEENTHS * TICK + 0.09],
      ['r1', (SIXTEENTHS - 1) * TICK + 0.09],
    ]);
  });

  it('it is silent: nothing here fades, cancels or slides it in', () => {
    setRoster([undocking('r1', 12), undocking('r2', 12, { audioMode: 'solo' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let step = 1; step <= SIXTEENTHS; step++) tickIn(11, step);
    expect(emergeOnBar).toHaveBeenCalledTimes(2);
    expect(fade).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
    expect(hideOnBar).not.toHaveBeenCalled();
  });

  it('with no position or no tick length nobody is told', () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    vi.mocked(getTickSeconds).mockReturnValue(undefined);
    tickIn(11, 1);
    vi.mocked(getTickSeconds).mockReturnValue(TICK);
    vi.mocked(positionAt).mockReturnValue(undefined);
    vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](10);
    expect(emergeOnBar).not.toHaveBeenCalled();
  });
});
