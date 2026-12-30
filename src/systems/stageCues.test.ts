// ========================================
// IMPORTS
// ========================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Alea from 'alea';

import { goHomePause, leaveTo, leavesOtherWay, startStageCues, stopStageCues } from './stageCues';
import { emergeOnBar, goHome, goingHome } from './workLoop';
import { AudioEngine } from '../engine/AudioEngine';
import { cancelSchedule, getTickSeconds, positionAt, scheduleRepeat } from '../engine/beatClock';
import { DEFAULT_LOCALE_ID } from '../stores/attenuationStyleStore';
import { DEFAULT_LOCALE, useLocaleStore } from '../stores/localeStore';
import {
  BEATS_PER_MEASURE, EXIT_FADE_MIN_STEPS, EXIT_FADE_ODDS, GO_HOME_PAUSE_MAX_SECONDS, LEAVE_OTHER_WAY_ODDS,
} from '../constants';
import { DockingState } from '../types/Robot';
import type { Robot, RobotActivity } from '../types/Robot';

// ========================================
// MOCKS
// ========================================

// The grid: scheduleRepeat hands back its callback (tickIn() below runs it); the position and the tick length are
// whatever each test sets, so a tick's step is chosen, not counted.
vi.mock('../engine/beatClock', () => ({
  scheduleRepeat: vi.fn(() => 'fade-schedule'),
  cancelSchedule: vi.fn(),
  positionAt: vi.fn(),
  getTickSeconds: vi.fn(),
}));

// The loop's side is its own suite's (workLoop.test.ts). Here goHome's call is read, and goingHome answers from `homeward`
// (below), which goHome fills. emergeOnBar's call is read too; its default is a no-op, and the slide out's tests give it
// the loop's write of 'emerging'.
vi.mock('./workLoop', () => ({
  emergeOnBar: vi.fn(),
  goHome: vi.fn(),
  goingHome: vi.fn(),
}));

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
    activity: 'offstage',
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

// The engine's fade record, faked where it is kept: set by the schedule, deleted by the cancel.
const fades = new Set<string>();
const fade = vi.spyOn(AudioEngine, 'scheduleExitFade').mockImplementation((id) => void fades.add(id));
const cancel = vi.spyOn(AudioEngine, 'cancelExitFade').mockImplementation((id) => void fades.delete(id));
vi.spyOn(AudioEngine, 'hasExitFade').mockImplementation((id) => fades.has(id));
/** The lead from the context clock to a tick's time leaving the speakers; 0 unless a test sets one. */
const heard = vi.spyOn(AudioEngine, 'secondsUntilHeard');

// The loop's record of who is going home, faked: goHome adds, goingHome reads.
const homeward = new Set<string>();

/** Run the system's '16n' callback for a tick on `step` (1..16) of `measure`, at audio time `time`. */
function tickIn(measure: number, step: number, time = 100 + measure * SIXTEENTHS * TICK + step * TICK): number {
  vi.mocked(positionAt).mockReturnValue({ step, sixteenth: measure * SIXTEENTHS + step - 1, measure });
  vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](time);
  return time;
}

/** The exit's roll for a hold (spec §1.13 step 1): one draw per bar line, shared by every robot leaving on it. */
const roll = (hold: number, localeId = DEFAULT_LOCALE_ID): number => Alea(`${localeId}:exit-fade:${hold}`)();
/** The first hold from 12 whose roll `pick`s (within a thousand bar lines). */
const holdWhere = (pick: (r: number) => boolean): number => {
  for (let hold = 12; hold < 1012; hold++) if (pick(roll(hold))) return hold;
  throw new Error('no hold rolls that way');
};
/** A hold whose exit fades, and one whose exit plays to the end. */
const FADES = holdWhere((r) => r < EXIT_FADE_ODDS);
const PLAYS = holdWhere((r) => r >= EXIT_FADE_ODDS);

/** A going home's seeded pause (spec §1.13 step 3), keyed by the robot and the bar line it was due to dock on. */
const pauseOf = (id: string, measure: number): number =>
  Alea(`${DEFAULT_LOCALE_ID}:go-home:${id}:${measure}`)() * GO_HOME_PAUSE_MAX_SECONDS;

/** A going home's other-way draw (spec §1.14 step 4), keyed as the pause is, with its own key. */
const wayOf = (id: string, measure: number, localeId = DEFAULT_LOCALE_ID): boolean =>
  Alea(`${localeId}:leave-way:${id}:${measure}`)() < LEAVE_OTHER_WAY_ODDS;

/** A going home's band spot draw (spec §1.17 step 1): `along` then `depth`, from a key of its own. */
const toOf = (id: string, measure: number, localeId = DEFAULT_LOCALE_ID) => {
  const draw = Alea(`${localeId}:leave-to:${id}:${measure}`);
  const along = draw();
  return { along, depth: draw() };
};

/** A slide out's spread (spec §1.14 step 1): `wait` then `reach`, drawn in order from the robot's and the hold's key;
 *  and its stop-off's `to` (spec §1.16 step 1), `x` then `y`, from a key of its own. */
const spreadOf = (id: string, hold: number, localeId = DEFAULT_LOCALE_ID) => {
  const draw = Alea(`${localeId}:slide-out:${id}:${hold}`);
  const wait = draw();
  const reach = draw();
  const drawTo = Alea(`${localeId}:slide-to:${id}:${hold}`);
  const x = drawTo();
  return { wait, reach, to: { x, y: drawTo() } };
};

// ========================================
// SETUP
// ========================================

beforeEach(() => {
  vi.clearAllMocks();
  fades.clear();
  homeward.clear();
  vi.mocked(goHome).mockImplementation((id) => void homeward.add(id));
  vi.mocked(goingHome).mockImplementation((id) => homeward.has(id));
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

describe('stageCues — the grid', () => {
  it("runs on the sixteenth grid: one '16n' repeat", () => {
    startStageCues(DEFAULT_LOCALE_ID);
    expect(scheduleRepeat).toHaveBeenCalledTimes(1);
    expect(vi.mocked(scheduleRepeat).mock.calls[0][0]).toBe('16n');
  });

  it('half a measure is eight sixteenths; the exit fades on even odds', () => {
    expect(EXIT_FADE_MIN_STEPS).toBe(8);
    expect(SIXTEENTHS).toBe(16);
    expect(EXIT_FADE_ODDS).toBe(0.5);
  });

  it('no position (no transport) does nothing', () => {
    setRoster([makeRobot('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: FADES }), makeRobot('r2', { activity: 'working' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    vi.mocked(positionAt).mockReturnValue(undefined);
    vi.mocked(scheduleRepeat).mock.calls[0][1](10);
    expect(fade).not.toHaveBeenCalled();
    expect(goHome).not.toHaveBeenCalled();
  });

  it('no tick length does nothing, and the robot is seen on the first tick that has one', () => {
    setRoster([makeRobot('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: FADES })]);
    startStageCues(DEFAULT_LOCALE_ID);
    vi.mocked(getTickSeconds).mockReturnValue(undefined);
    tickIn(FADES - 1, 1);
    expect(fade).not.toHaveBeenCalled();
    vi.mocked(getTickSeconds).mockReturnValue(TICK);
    tickIn(FADES - 1, 2);
    expect(fade).toHaveBeenCalledTimes(1);
  });

  it('another locale, or an unknown one, is not read', () => {
    setRoster([makeRobot('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: FADES }), makeRobot('r2', { activity: 'working' })]);
    startStageCues('elsewhere');
    tickIn(FADES - 1, 1);
    expect(fade).not.toHaveBeenCalled();
    expect(goHome).not.toHaveBeenCalled();
  });

  it('stop cancels the repeat and is idempotent; a restart does not fade again an exit whose fade still runs', () => {
    setRoster([makeRobot('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: FADES })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 1);
    stopStageCues();
    expect(cancelSchedule).toHaveBeenCalledTimes(1);
    expect(cancelSchedule).toHaveBeenCalledWith('fade-schedule');
    stopStageCues();
    expect(cancelSchedule).toHaveBeenCalledTimes(1);

    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 2);
    expect(fade).toHaveBeenCalledTimes(1); // the roll record goes with the stop; the engine's fade record still runs
  });

  it('start while running does not schedule a second repeat', () => {
    startStageCues(DEFAULT_LOCALE_ID);
    startStageCues(DEFAULT_LOCALE_ID);
    expect(scheduleRepeat).toHaveBeenCalledTimes(1);
  });
});

// Roadmap 107 Task 24j (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 1): on the first tick the cue sees of a Recalled
// robot's last bar (measure hold − 1) with at least EXIT_FADE_MIN_STEPS left, the exit is rolled, once per bar line:
// under EXIT_FADE_ODDS it fades to the bar line, otherwise it plays to the end. No slide goes with it.
describe("stageCues — the exit's roll (roadmap 107 Task 24j, spec §1.13 step 1)", () => {
  const recalled = (id: string, hold: number, overrides: Partial<Robot> = {}) =>
    makeRobot(id, { docking: DockingState.Recalled, dockingHoldUntilMeasure: hold, activity: 'working', ...overrides });

  it('the two holds the suite uses roll apart', () => {
    expect(roll(FADES)).toBeLessThan(EXIT_FADE_ODDS);
    expect(roll(PLAYS)).toBeGreaterThanOrEqual(EXIT_FADE_ODDS);
  });

  it('a roll under the odds fades over the whole last bar from its bar line, ending on the hold', () => {
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(FADES - 1, 1);
    expect(fade).toHaveBeenCalledTimes(1);
    expect(fade).toHaveBeenCalledWith('r1', time, SIXTEENTHS * TICK);
  });

  it.each([
    [5, 12],
    [9, 8], // exactly half a measure left: inclusive
  ])('first seen on step %i of the last bar, it fades over the %i sixteenths left', (step, left) => {
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(FADES - 1, step);
    expect(fade).toHaveBeenCalledWith('r1', time, left * TICK);
  });

  it.each([10, 12, 16])('first seen on step %i (under half a measure left) it plays to the end: no fade on any later tick', (step) => {
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = step; s <= SIXTEENTHS; s++) tickIn(FADES - 1, s);
    expect(fade).not.toHaveBeenCalled();
  });

  it('a roll over the odds plays to the end: no fade on any tick of the last bar', () => {
    setRoster([recalled('r1', PLAYS)]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = 1; s <= SIXTEENTHS; s++) tickIn(PLAYS - 1, s);
    expect(fade).not.toHaveBeenCalled();
  });

  it('before the last bar nothing fades', () => {
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (const measure of [FADES - 3, FADES - 2]) for (let s = 1; s <= SIXTEENTHS; s++) tickIn(measure, s);
    expect(fade).not.toHaveBeenCalled();
  });

  it('robots with one hold share one roll: all fade together, or all play out together', () => {
    const ids = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];
    setRoster(ids.map((id) => recalled(id, FADES)));
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 1);
    expect(fade.mock.calls.map(([id]) => id)).toEqual(ids);

    fade.mockClear();
    fades.clear(); // the first group's fades over: the engine's records gone
    setRoster(ids.map((id) => recalled(id, PLAYS)));
    tickIn(PLAYS - 1, 1);
    expect(fade).not.toHaveBeenCalled();
  });

  it('two holds can roll apart: a thinning fade\'s groups leave on different bar lines', () => {
    setRoster([recalled('r1', FADES), recalled('r2', PLAYS)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 1);
    tickIn(PLAYS - 1, 1);
    expect(fade.mock.calls.map(([id]) => id)).toEqual(['r1']);
  });

  it('the roll is the locale\'s own: keyed by its id', () => {
    const elsewhere = 'another-world';
    const fadesIn = (localeId: string, hold: number) => roll(hold, localeId) < EXIT_FADE_ODDS;
    let hold = 12;
    while (hold < 1012 && fadesIn(DEFAULT_LOCALE_ID, hold) === fadesIn(elsewhere, hold)) hold++; // a bar line the two worlds roll apart
    useLocaleStore.setState({ locales: { [elsewhere]: { ...DEFAULT_LOCALE, id: elsewhere, robots: [recalled('r1', hold)] } } });
    startStageCues(elsewhere);
    tickIn(hold - 1, 1);
    expect(fade).toHaveBeenCalledTimes(fadesIn(elsewhere, hold) ? 1 : 0);
  });

  it('a started fade is not started again on later ticks', () => {
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = 3; s <= SIXTEENTHS; s++) tickIn(FADES - 1, s);
    expect(fade).toHaveBeenCalledTimes(1);
  });

  it("the fade's length is read at the tick that starts it (a tempo change reaches the next fade)", () => {
    vi.mocked(getTickSeconds).mockReturnValue(0.2);
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(FADES - 1, 5);
    expect(getTickSeconds).toHaveBeenCalledWith(time);
    expect(fade).toHaveBeenCalledWith('r1', time, 12 * 0.2);
  });

  it('the fade ends on the bar line as the tick has it: no lead is added to the ramp', () => {
    heard.mockReturnValue(0.09);
    setRoster([recalled('r1', FADES)]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(FADES - 1, 1);
    expect(fade).toHaveBeenCalledWith('r1', time, SIXTEENTHS * TICK);
  });

  it.each([
    ['Active', DockingState.Active],
    ['Docked', DockingState.Docked],
    ['Undocking', DockingState.Undocking],
  ] as const)('only a Recalled robot rolls: a %s one with the same hold gets no fade', (_name, docking) => {
    setRoster([recalled('r1', FADES, { docking })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 1);
    expect(fade).not.toHaveBeenCalled();
  });

  it('a Recalled robot with no hold gets no fade', () => {
    setRoster([recalled('r1', FADES, { dockingHoldUntilMeasure: undefined })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 1);
    expect(fade).not.toHaveBeenCalled();
  });

  it.each<RobotActivity>(['transit', 'working', 'waiting'])('the roll is the same whatever the robot is doing: %s', (a) => {
    setRoster([recalled('r1', FADES, { activity: a })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(FADES - 1, 1);
    expect(fade).toHaveBeenCalledTimes(1);
  });

  describe('Solo beats the fade', () => {
    it('a soloed robot gets no fade', () => {
      setRoster([recalled('r1', FADES, { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      for (let s = 1; s <= SIXTEENTHS; s++) tickIn(FADES - 1, s);
      expect(fade).not.toHaveBeenCalled();
      expect(cancel).not.toHaveBeenCalled();
    });

    it.each(['mute', 'highlight'] as const)('a %s robot still fades', (audioMode) => {
      setRoster([recalled('r1', FADES, { audioMode })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      expect(fade).toHaveBeenCalledTimes(1);
    });

    it('a Solo mid-fade cancels it on the next tick, once, timed at the tick', () => {
      setRoster([recalled('r1', FADES)]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      tickIn(FADES - 1, 2);
      expect(cancel).not.toHaveBeenCalled();
      update('r1', { audioMode: 'solo' });
      const at = tickIn(FADES - 1, 3);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(cancel).toHaveBeenCalledWith('r1', at); // no untimed ramp inside a Transport callback
      tickIn(FADES - 1, 4);
      tickIn(FADES - 1, 5);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(fade).toHaveBeenCalledTimes(1);
    });

    // The roll is made on the first tick the cue sees of the last bar (spec §1.13 step 1), so a Solo that comes off later
    // in the bar does not start a fade: the exit was rolled while soloed, or its fade was cancelled, and it plays out.
    it('soloed on the first tick of its last bar, then un-soloed with half a bar left: it plays to the end', () => {
      setRoster([recalled('r1', FADES, { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      tickIn(FADES - 1, 2);
      update('r1', { audioMode: 'none' });
      for (let s = 3; s <= SIXTEENTHS; s++) tickIn(FADES - 1, s);
      expect(fade).not.toHaveBeenCalled();
    });

    it('a fade a Solo cancelled is not started again when the Solo comes off', () => {
      setRoster([recalled('r1', FADES)]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      update('r1', { audioMode: 'solo' });
      tickIn(FADES - 1, 3);
      update('r1', { audioMode: 'none' });
      for (let s = 5; s <= SIXTEENTHS; s++) tickIn(FADES - 1, s);
      expect(fade).toHaveBeenCalledTimes(1);
      expect(cancel).toHaveBeenCalledTimes(1);
    });

    // Solo beats the dock (spec §1.7): a robot soloed once its faded exit is over is heard, so the record goes then too.
    it.each([
      ['Docked', DockingState.Docked],
      ['Undocking', DockingState.Undocking],
    ] as const)('a Solo on a %s robot whose exit faded cancels the fade on the next tick, once, timed at the tick', (_name, docking) => {
      setRoster([recalled('r1', FADES), recalled('r2', FADES)]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      for (const id of ['r1', 'r2']) update(id, { docking, activity: 'offstage' });
      tickIn(FADES, 1);
      expect(cancel).not.toHaveBeenCalled();
      update('r1', { audioMode: 'solo' });
      const at = tickIn(FADES, 2);
      tickIn(FADES, 3);
      expect(cancel.mock.calls).toEqual([['r1', at]]); // r2, not soloed, keeps its fade
      expect(fades).toEqual(new Set(['r2']));
    });

    it('a Solo cancels a recorded fade on a docked robot that has no hold', () => {
      fades.add('r1');
      setRoster([makeRobot('r1', { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      const at = tickIn(FADES, 1);
      expect(cancel.mock.calls).toEqual([['r1', at]]);
    });

    it.each(['none', 'mute', 'highlight'] as const)('a docked robot on %s keeps its fade', (audioMode) => {
      fades.add('r1');
      setRoster([makeRobot('r1', { audioMode })]);
      startStageCues(DEFAULT_LOCALE_ID);
      for (let step = 1; step <= SIXTEENTHS; step++) tickIn(FADES, step);
      expect(cancel).not.toHaveBeenCalled();
    });

    it('each bar line is rolled afresh: a robot recalled again to a later hold rolls that hold', () => {
      setRoster([recalled('r1', PLAYS)]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(PLAYS - 1, 1);
      update('r1', { dockingHoldUntilMeasure: FADES });
      tickIn(FADES - 1, 1);
      expect(fade).toHaveBeenCalledTimes(1);
    });

    it('a restarted tick rolls afresh: a world run again is not held to the last run\'s rolls', () => {
      setRoster([recalled('r1', FADES, { audioMode: 'solo' })]);
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      stopStageCues();
      update('r1', { audioMode: 'none' });
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(FADES - 1, 1);
      expect(fade).toHaveBeenCalledTimes(1);
    });
  });
});

// Roadmap 107 Task 24j (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 3): the first tick that sees a Docked robot in view
// (not 'offstage', not already going home) calls goHome with the seconds until its hold's bar line is heard, at least 0,
// and its seeded pause keyed by that hold. A Docked robot keeps its hold, the bar line it was due to dock on (Task 24j1,
// ruled 2026-12-26); one with none is timed from the bar line the tick's measure began on.
describe('stageCues — going home (roadmap 107 Task 24j, spec §1.13 step 3)', () => {
  /** A Docked robot in view, docked on bar line 12 unless told otherwise. */
  const docked = (id: string, overrides: Partial<Robot> = {}) =>
    makeRobot(id, { docking: DockingState.Docked, dockingHoldUntilMeasure: 12, activity: 'working', ...overrides });

  it('on its bar line\'s tick a Docked robot in view goes home, with the seconds until that bar line is heard and its seeded pause', () => {
    heard.mockReturnValue(0.09);
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    const time = tickIn(12, 1);
    expect(heard).toHaveBeenCalledWith(time);
    expect(goHome).toHaveBeenCalledTimes(1);
    expect(goHome).toHaveBeenCalledWith('r1', 0.09, pauseOf('r1', 12), wayOf('r1', 12), toOf('r1', 12));
  });

  it('seen a tick late, the seconds are a tick less: at least 0', () => {
    heard.mockReturnValue(0.09);
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 2);
    expect(goHome).toHaveBeenCalledWith('r1', 0, pauseOf('r1', 12), wayOf('r1', 12), toOf('r1', 12));
  });

  it('with a longer lead, a tick late still waits out the rest of it', () => {
    heard.mockReturnValue(0.3);
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 2);
    const [, seconds] = vi.mocked(goHome).mock.calls[0];
    expect(seconds).toBeCloseTo(0.3 - TICK, 9);
  });

  // Task 24j1: timed from its hold, so a robot first seen in a later bar (a restart, a re-mount) goes at once, its pause
  // the one its docking bar line draws.
  it('first seen a bar after its hold, it goes at once, whatever the lead, with its hold\'s pause', () => {
    heard.mockReturnValue(0.3);
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(13, 1);
    expect(goHome).toHaveBeenCalledWith('r1', 0, pauseOf('r1', 12), wayOf('r1', 12), toOf('r1', 12));
  });

  it('first seen bars after its hold, its pause is still its hold\'s', () => {
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(15, 6);
    expect(goHome).toHaveBeenCalledWith('r1', 0, pauseOf('r1', 12), wayOf('r1', 12), toOf('r1', 12));
  });

  it.each([
    [12, 1, 0.09],
    [14, 1, 0.09],
    [14, 5, 0],
  ])('with no hold, it is timed from its tick\'s bar line: measure %i step %i, %s s', (measure, step, seconds) => {
    heard.mockReturnValue(0.09);
    setRoster([docked('r1', { dockingHoldUntilMeasure: undefined })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(measure, step);
    expect(goHome).toHaveBeenCalledWith('r1', seconds, pauseOf('r1', measure), wayOf('r1', measure), toOf('r1', measure));
  });

  it('the pause is each robot\'s own, under GO_HOME_PAUSE_MAX_SECONDS', () => {
    const ids = ['r1', 'r2', 'r3', 'r4'];
    setRoster(ids.map((id) => docked(id)));
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 1);
    const pauses = vi.mocked(goHome).mock.calls.map(([, , pause]) => pause);
    expect(pauses).toEqual(ids.map((id) => pauseOf(id, 12)));
    expect(new Set(pauses).size).toBe(ids.length);
    for (const pause of pauses) {
      expect(pause).toBeGreaterThanOrEqual(0);
      expect(pause).toBeLessThan(GO_HOME_PAUSE_MAX_SECONDS);
    }
  });

  // Task 24r (spec §1.14 step 4): beside the pause, the cue draws whether the robot leaves the other way, from its own
  // key, and passes it as goHome's fourth argument.
  it('the other-way flag is each robot\'s own draw, under LEAVE_OTHER_WAY_ODDS, from its own key', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `r${i + 1}`);
    setRoster(ids.map((id) => docked(id)));
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 1);
    const flags = vi.mocked(goHome).mock.calls.map(([, , , otherWay]) => otherWay);
    expect(flags).toEqual(ids.map((id) => wayOf(id, 12)));
    expect(new Set(flags)).toEqual(new Set([true, false])); // the fixture draws both ways
  });

  it('the flag is keyed by the locale', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `r${i + 1}`);
    const other = 'another-locale';
    useLocaleStore.setState({ locales: { [other]: { ...DEFAULT_LOCALE, id: other, robots: ids.map((id) => docked(id)) } } });
    startStageCues(other);
    tickIn(12, 1);
    const flags = vi.mocked(goHome).mock.calls.map(([, , , otherWay]) => otherWay);
    expect(flags).toEqual(ids.map((id) => wayOf(id, 12, other)));
    expect(flags).not.toEqual(ids.map((id) => wayOf(id, 12)));
  });

  it('it is drawn once per hold: a later hold draws afresh', () => {
    const later = Array.from({ length: 100 }, (_, i) => 13 + i).find((h) => wayOf('r1', h) !== wayOf('r1', 12))!;
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 1);
    tickIn(12, 2);
    homeward.delete('r1'); // home, then out again and docked on a later bar line
    update('r1', { dockingHoldUntilMeasure: later });
    tickIn(later, 1);
    expect(vi.mocked(goHome).mock.calls.map(([, , , otherWay]) => otherWay)).toEqual([wayOf('r1', 12), wayOf('r1', later)]);
  });

  it('it is called once: not again once the robot is going home', () => {
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = 1; s <= SIXTEENTHS; s++) tickIn(12, s);
    activity('r1', 'powering-down');
    tickIn(13, 1);
    activity('r1', 'leaving');
    tickIn(13, 2);
    expect(goHome).toHaveBeenCalledTimes(1);
  });

  it("an 'offstage' robot is not sent", () => {
    setRoster([docked('r1', { activity: 'offstage' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 1);
    expect(goHome).not.toHaveBeenCalled();
  });

  it.each<RobotActivity>(['working', 'transit', 'waiting', 'emerging'])('a Docked robot in view that is %s is sent', (a) => {
    setRoster([docked('r1', { activity: a })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 1);
    expect(goHome).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Active', DockingState.Active],
    ['Recalled', DockingState.Recalled],
    ['Undocking', DockingState.Undocking],
  ] as const)('a %s robot in view is not sent: going home waits for the dock', (_name, docking) => {
    setRoster([docked('r1', { docking, dockingHoldUntilMeasure: 13 })]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = 1; s <= SIXTEENTHS; s++) tickIn(12, s);
    expect(goHome).not.toHaveBeenCalled();
  });

  it('a Recalled robot is sent on the first tick after its dock, timed from the hold it keeps', () => {
    heard.mockReturnValue(0.09);
    setRoster([docked('r1', { docking: DockingState.Recalled, dockingHoldUntilMeasure: 13 })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 16);
    update('r1', { docking: DockingState.Docked }); // the landing keeps the hold (Task 24j1)
    tickIn(13, 1);
    expect(goHome).toHaveBeenCalledWith('r1', 0.09, pauseOf('r1', 13), wayOf('r1', 13), toOf('r1', 13));
  });

  it('a soloed robot is sent the same: going home is the picture\'s', () => {
    setRoster([docked('r1', { audioMode: 'solo' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(12, 1);
    expect(goHome).toHaveBeenCalledTimes(1);
  });

  it('nothing here fades or cancels for a robot going home', () => {
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let s = 1; s <= SIXTEENTHS; s++) tickIn(12, s);
    expect(fade).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('with no position or no tick length nobody is sent', () => {
    setRoster([docked('r1')]);
    startStageCues(DEFAULT_LOCALE_ID);
    vi.mocked(getTickSeconds).mockReturnValue(undefined);
    tickIn(12, 1);
    vi.mocked(getTickSeconds).mockReturnValue(TICK);
    vi.mocked(positionAt).mockReturnValue(undefined);
    vi.mocked(scheduleRepeat).mock.calls.at(-1)![1](10);
    expect(goHome).not.toHaveBeenCalled();
  });
});

// Roadmap 107 Task 27o (spec §1.17 step 1): a going home's band spot draw, `along` then `depth`, from a key of its own,
// so the pause and the other way draw as they did.
describe("stageCues — the leave's band spot draw (roadmap 107 Task 27o, spec §1.17 step 1)", () => {
  it("is its own key's two draws, each in [0, 1)", () => {
    const draw = Alea(`${DEFAULT_LOCALE_ID}:leave-to:r1:12`);
    const along = draw();
    const to = leaveTo(DEFAULT_LOCALE_ID, 'r1', 12);
    expect(to).toEqual({ along, depth: draw() });
    for (const f of [to.along, to.depth]) {
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
    expect(to.along).not.toBe(to.depth);
  });

  it('draws apart for two robots, and for two holds', () => {
    expect(leaveTo(DEFAULT_LOCALE_ID, 'r1', 12)).not.toEqual(leaveTo(DEFAULT_LOCALE_ID, 'r2', 12));
    expect(leaveTo(DEFAULT_LOCALE_ID, 'r1', 12)).not.toEqual(leaveTo(DEFAULT_LOCALE_ID, 'r1', 13));
  });

  it('leaves the pause and the other way as they were', () => {
    expect(goHomePause(DEFAULT_LOCALE_ID, 'r1', 12)).toBe(pauseOf('r1', 12));
    expect(leavesOtherWay(DEFAULT_LOCALE_ID, 'r1', 12)).toBe(wayOf('r1', 12));
  });
});

// Roadmap 107 Task 20 (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.5 step 3, §1.6): each Undocking robot still 'offstage' is
// told the seconds until its entrance is heard, (hold × 16 − at.sixteenth) × tick plus the lead to the speakers, and the
// loop slides it out over them. A hold of H enters on bar line H, so the Undocking bar is measure H − 1. Seen on that
// bar's own tick or the one after (§1.1): the seconds count from the tick that sees it, so the slide ends on the
// entrance as heard either way.
describe('stageCues — the slide out\'s cue (roadmap 107 Task 20)', () => {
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
    expect(emergeOnBar).toHaveBeenCalledWith('r1', SIXTEENTHS * TICK + 0.09, spreadOf('r1', 12));
  });

  it('first seen a tick late it is told one tick less, so the slide still ends as the entrance is heard; the same spread', () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 2);
    expect(emergeOnBar).toHaveBeenCalledWith('r1', (SIXTEENTHS - 1) * TICK + 0.09, spreadOf('r1', 12));
  });

  it('a hold set further ahead counts to its own bar line, and draws its own spread', () => {
    setRoster([undocking('r1', 13)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).toHaveBeenCalledWith('r1', 2 * SIXTEENTHS * TICK + 0.09, spreadOf('r1', 13));
  });

  // Roadmap 107 Task 24o (spec §1.14 step 1): the spread is the cue's draw, `wait` then `reach` from its own key.
  it('the spread is the two draws its key gives, each in [0, 1), and the two differ', () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    const [, , spread] = vi.mocked(emergeOnBar).mock.calls[0];
    expect(spread).toEqual(spreadOf('r1', 12));
    for (const f of [spread!.wait, spread!.reach]) {
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
    expect(spread!.wait).not.toBe(spread!.reach); // drawn in turn, not one draw twice
  });

  // Roadmap 107 Task 27l (spec §1.16 step 1): the stop-off's `to` is two more draws from a key of its own, so `wait`
  // and `reach` draw as they did.
  it("the stop-off's to is its own key's two draws, each in [0, 1); wait and reach are unchanged", () => {
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    const [, , spread] = vi.mocked(emergeOnBar).mock.calls[0];
    const old = Alea(`${DEFAULT_LOCALE_ID}:slide-out:r1:12`);
    expect(spread!.wait).toBe(old());
    expect(spread!.reach).toBe(old());
    const to = Alea(`${DEFAULT_LOCALE_ID}:slide-to:r1:12`);
    expect(spread!.to).toEqual({ x: to(), y: to() });
    for (const f of [spread!.to!.x, spread!.to!.y]) {
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
    expect(spread!.to!.x).not.toBe(spread!.to!.y);
  });

  it('two robots on one hold draw apart', () => {
    setRoster([undocking('r1', 12), undocking('r2', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    const [[, , a], [, , b]] = vi.mocked(emergeOnBar).mock.calls;
    expect(a).toEqual(spreadOf('r1', 12));
    expect(b).toEqual(spreadOf('r2', 12));
    expect(a!.wait).not.toBe(b!.wait);
    expect(a!.reach).not.toBe(b!.reach);
  });

  it('the spread is keyed by the locale', () => {
    const other = 'locale-b';
    useLocaleStore.setState({
      locales: { [other]: { ...DEFAULT_LOCALE, id: other, robots: [undocking('r1', 12)] } },
    });
    startStageCues(other);
    tickIn(11, 1);
    const [, , spread] = vi.mocked(emergeOnBar).mock.calls[0];
    expect(spread).toEqual(spreadOf('r1', 12, other));
    expect(spread).not.toEqual(spreadOf('r1', 12));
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
    expect(emergeOnBar).toHaveBeenCalledWith('r1', (SIXTEENTHS - 2) * 0.2 + 0.09, spreadOf('r1', 12));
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

  it.each<RobotActivity>(['leaving', 'transit', 'working', 'waiting'])('an Undocking robot that is %s is told nothing', (a) => {
    setRoster([undocking('r1', 12, { activity: a })]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    expect(emergeOnBar).not.toHaveBeenCalled();
  });

  // Roadmap 107 Task 24k (spec §1.13 step 6): the branch widened to an Undocking robot still in view, going home. The
  // loop's side of the cue there: the robot stops going home (workLoop's call back).
  it.each<RobotActivity>(['working', 'powering-down', 'leaving'])(
    'an Undocking robot in view going home (%s) is sent one cue, the seconds until its entrance is heard, and no spread',
    (a) => {
      vi.mocked(emergeOnBar).mockImplementation((id) => void homeward.delete(id));
      setRoster([undocking('r1', 12, { activity: a })]);
      homeward.add('r1');
      startStageCues(DEFAULT_LOCALE_ID);
      tickIn(11, 3);
      for (let step = 4; step <= SIXTEENTHS; step++) tickIn(11, step);
      expect(vi.mocked(emergeOnBar).mock.calls).toEqual([['r1', (SIXTEENTHS - 2) * TICK + 0.09]]);
      expect(vi.mocked(emergeOnBar).mock.calls[0]).toHaveLength(2); // a call back has no slide (Task 24o)
      expect(goHome).not.toHaveBeenCalled();
    },
  );

  it('an Undocking robot going home with no hold is told nothing', () => {
    setRoster([undocking('r1', undefined, { activity: 'leaving' })]);
    homeward.add('r1');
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
      ['r1', SIXTEENTHS * TICK + 0.09, spreadOf('r1', 12)],
      ['r2', 2 * SIXTEENTHS * TICK + 0.09, spreadOf('r2', 13)],
    ]);
  });

  it('the system keeps no record of its own: a robot the loop left offstage (no site in the world) is told again on the next tick', () => {
    vi.mocked(emergeOnBar).mockImplementation(() => {});
    setRoster([undocking('r1', 12)]);
    startStageCues(DEFAULT_LOCALE_ID);
    tickIn(11, 1);
    tickIn(11, 2);
    expect(vi.mocked(emergeOnBar).mock.calls).toEqual([
      ['r1', SIXTEENTHS * TICK + 0.09, spreadOf('r1', 12)],
      ['r1', (SIXTEENTHS - 1) * TICK + 0.09, spreadOf('r1', 12)],
    ]);
  });

  it('it is silent: nothing here fades or cancels', () => {
    setRoster([undocking('r1', 12), undocking('r2', 12, { audioMode: 'solo' })]);
    startStageCues(DEFAULT_LOCALE_ID);
    for (let step = 1; step <= SIXTEENTHS; step++) tickIn(11, step);
    expect(emergeOnBar).toHaveBeenCalledTimes(2);
    expect(fade).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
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
