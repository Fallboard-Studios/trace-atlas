// docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 5 (spec §1.2, §1.6 steps 1 to 4): the board builds the address's
// world once, under the Audio Load Budget, and a listen opens the pinned section on measure 0 with its band already out:
// the running listen torn down, the pin set, the roster cleared and built again under it, the audio and the systems
// started without the off screen's fade or the heard-a-world flag. The real chain, with only the audio context faked
// (src/systems/powerController.world.test.ts's mocks).
// Task 6 (spec §1.6, ruling 7): the listen ends with one pause of the context, BOARD_TAIL_SECONDS after the section's
// last bar line, with the measure driven by hand.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// The measure's listeners in the order they subscribed, each removed by its unsubscribe.
const clock = vi.hoisted(() => ({ listeners: [] as ((measure: number) => void)[] }));
vi.mock('../engine/beatClock', () => ({
  subscribeToMeasure: vi.fn((callback: (measure: number) => void) => {
    clock.listeners.push(callback);
    return () => {
      const at = clock.listeners.indexOf(callback);
      if (at !== -1) clock.listeners.splice(at, 1);
    };
  }),
  getCurrentMeasure: vi.fn(() => 0),
  scheduleRepeat: vi.fn(() => 'schedule-id'),
  cancelSchedule: vi.fn(),
  getCurrentMeasurePrecise: vi.fn(() => 0),
}));

// The real AudioEngine, minus the three calls that need a live AudioContext.
vi.mock('../engine/AudioEngine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/AudioEngine')>();
  return {
    ...actual,
    AudioEngine: Object.assign(Object.create(actual.AudioEngine), {
      start: vi.fn(async () => {}),
      killAll: vi.fn(),
      setBPM: vi.fn(),
      pause: vi.fn(),
    }),
  };
});

// The budget records how many robots the active locale held when it was started: none means before the boot.
const budget = vi.hoisted(() => ({ robotsAtStart: [] as number[] }));
vi.mock('../systems/audioBudgetSystem', () => ({
  startAudioBudget: vi.fn(() => {
    budget.robotsAtStart.push(locale().robots.length);
  }),
}));

// A bare boot with no link: nothing to apply, and the address is left alone.
vi.mock('../utils/sessionShareUtils', () => ({
  consumeSessionSharePayload: () => null,
  getSessionSharePayload: () => null,
  mirrorWorldToUrl: vi.fn(),
}));

import {
  buildBoardWorld,
  playAt,
  stopListen,
  BOARD_TAIL_SECONDS,
  __resetBoardWorldForTest,
} from './boardWorld';
import { startAudioBudget } from '../systems/audioBudgetSystem';
import { powerController, __resetPowerControllerForTest } from '../systems/powerController';
import * as robotSystemsModule from '../systems/robotSystems';
import * as workLoopModule from '../systems/workLoop';
import * as audioSwellsModule from '../systems/audioSwells';
import * as stationFadeModule from '../systems/stationFadeSystem';
import { AudioEngine } from '../engine/AudioEngine';
import { outOn } from '../engine/sectionGroups';
import { setSongPin } from '../utils/debugParams';
import { hasHeardWorld } from '../utils/deviceFlags';
import { getWorldState } from '../systems/worldState';
import { useLocaleStore, DEFAULT_LOCALE, DEFAULT_LOCALE_ID } from '../stores/localeStore';
import { useAttenuationStyleStore, DEFAULT_PELAGOS } from '../stores/attenuationStyleStore';
import { useUIStore } from '../stores/uiStore';
import { DockingState } from '../types/Robot';
import type { SongPin } from '../types/song';
import { MAX_ROBOTS, GAP_SECONDS } from '../constants';

function locale() {
  return useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!;
}

function pinAt(section: string): SongPin {
  return { progressions: {}, song: '1', section, once: true };
}

describe('the board world', () => {
  beforeEach(() => {
    useAttenuationStyleStore.setState({
      attenuationStyles: [{ ...DEFAULT_PELAGOS }],
      currentAttenuationStyleId: DEFAULT_PELAGOS.id,
    });
    useLocaleStore.setState({
      locales: {
        [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots: [], actors: [], companies: [] },
      },
    });
    useUIStore.setState({ isPoweredOn: false });
    localStorage.clear();
    setSongPin(null, true);
    __resetPowerControllerForTest();
    __resetBoardWorldForTest();
    budget.robotsAtStart.length = 0;
    vi.clearAllMocks();
  });

  afterEach(() => {
    stopListen();
    vi.useRealTimers();
    clock.listeners.length = 0;
    robotSystemsModule.stopRobotLifecycle();
    audioSwellsModule.stopAudioSwells();
    workLoopModule.stopWorkLoop();
    stationFadeModule.stopStationFades();
    setSongPin(null, true);
    vi.restoreAllMocks();
  });

  it('buildBoardWorld starts the Audio Load Budget before it boots the world, and does both once', () => {
    buildBoardWorld();
    buildBoardWorld();

    expect(startAudioBudget).toHaveBeenCalledTimes(1);
    expect(budget.robotsAtStart).toEqual([0]);
    expect(locale().robots).toHaveLength(MAX_ROBOTS);
  });

  it("playAt opens song 1's third section on the locale's first measure, its band out on that bar and the rest home", async () => {
    buildBoardWorld();

    const laid = await playAt(pinAt('3'));

    const song = locale().song!;
    expect(song.songIndex).toBe(1);
    expect(song.section.index).toBe(2);
    expect(song.section.start).toBe(locale().createdAtMeasure);
    expect(laid).toEqual(song.section);
    expect(locale().robots).toHaveLength(MAX_ROBOTS);
    const out = new Set(outOn(song.section, song.section.start));
    expect(out.size).toBeGreaterThan(0);
    for (const robot of locale().robots) {
      expect(robot.docking, robot.id).toBe(
        out.has(robot.id) ? DockingState.Active : DockingState.Docked
      );
    }
    expect(AudioEngine.killAll).toHaveBeenCalledTimes(1);
    expect(AudioEngine.start).toHaveBeenCalledTimes(1);
  });

  it('a second playAt with another section leaves the roster whole, none doubled, and lays the new section', async () => {
    buildBoardWorld();
    await playAt(pinAt('3'));
    const companies = locale().companies.length;

    const laid = await playAt(pinAt('2'));

    expect(locale().song!.songIndex).toBe(1);
    expect(locale().song!.section.index).toBe(1);
    expect(laid).toEqual(locale().song!.section);
    expect(locale().robots).toHaveLength(MAX_ROBOTS);
    expect(new Set(locale().robots.map((r) => r.id)).size).toBe(MAX_ROBOTS);
    expect(locale().companies).toHaveLength(companies);
    // Each listen ran the teardown, seen here by its killAll (the transport rewound). Its system stops are not
    // checked: startLocaleSystems stops each system again before it starts it.
    expect(AudioEngine.killAll).toHaveBeenCalledTimes(2);
    expect(AudioEngine.start).toHaveBeenCalledTimes(2);
  });

  it('playAt starts the systems itself: no cold start, no power-on sequence, no power flag and no heard-a-world flag', async () => {
    const coldStart = vi.spyOn(powerController, 'coldStart');
    const powerOn = vi.spyOn(powerController, 'powerOnSequence');
    const lifecycleStart = vi.spyOn(robotSystemsModule, 'startRobotLifecycle');
    const workStart = vi.spyOn(workLoopModule, 'startWorkLoop');
    buildBoardWorld();

    await playAt(pinAt('3'));

    expect(coldStart).not.toHaveBeenCalled();
    expect(powerOn).not.toHaveBeenCalled();
    expect(lifecycleStart).toHaveBeenCalledWith(DEFAULT_LOCALE_ID);
    expect(workStart).toHaveBeenCalledWith(DEFAULT_LOCALE_ID);
    expect(hasHeardWorld()).toBe(false);
    expect(useUIStore.getState().isPoweredOn).toBe(false);
  });

  describe('the end of a listen', () => {
    const TAIL_MS = BOARD_TAIL_SECONDS * 1000;

    // The board's measure listener: the one playAt subscribed last, after startLocaleSystems's lifecycle tick. Only
    // it is driven, so the lifecycle does not run on the hand-driven measures; and, as the clock would, a measure
    // reaches it only while it is still subscribed. `listener` is the raw one, for the subscription checks.
    function boardListener(): ((measure: number) => void) & {
      listener: (measure: number) => void;
    } {
      const listener = clock.listeners[clock.listeners.length - 1];
      return Object.assign(
        (measure: number) => {
          if (clock.listeners.includes(listener)) listener(measure);
        },
        { listener }
      );
    }

    it('the tail is shorter than the break, so the pause lands inside the break', () => {
      expect(BOARD_TAIL_SECONDS).toBeLessThan(GAP_SECONDS);
    });

    it("pauses the context once, BOARD_TAIL_SECONDS after the section's last bar line, then calls onEnd once", async () => {
      const onEnd = vi.fn();
      const scheduleNote = vi.spyOn(AudioEngine, 'scheduleNote');
      buildBoardWorld();
      const laid = (await playAt(pinAt('3'), onEnd))!;
      const tick = boardListener();
      vi.useFakeTimers();
      const killed = vi.mocked(AudioEngine.killAll).mock.calls.length;

      for (let m = laid.start; m < laid.start + laid.bars; m++) tick(m);
      vi.advanceTimersByTime(TAIL_MS * 3);
      expect(AudioEngine.pause).not.toHaveBeenCalled();
      expect(onEnd).not.toHaveBeenCalled();

      tick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS - 1);
      expect(AudioEngine.pause).not.toHaveBeenCalled();
      expect(onEnd).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      expect(onEnd).toHaveBeenCalledTimes(1);

      // The measures go on in the break; nothing more is asked for, and the board scheduled no note.
      tick(laid.start + laid.bars + 1);
      tick(laid.start + laid.bars + 2);
      vi.advanceTimersByTime(TAIL_MS * 3);
      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      expect(onEnd).toHaveBeenCalledTimes(1);
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(killed);
      expect(scheduleNote).not.toHaveBeenCalled();
    });

    // Plan Task 7c: the app's power as a pause, so the next listen replaces a paused world, the case its teardown is for.
    it('the end of a listen is the app\u2019s pause: the world reads paused, and the next playAt starts it running', async () => {
      buildBoardWorld();
      const laid = (await playAt(pinAt('3')))!;
      const tick = boardListener();
      vi.useFakeTimers();
      expect(getWorldState()).toBe('running');

      tick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS);
      expect(getWorldState()).toBe('paused');
      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      expect(useUIStore.getState().isPoweredOn).toBe(false);
      expect(hasHeardWorld()).toBe(false);

      vi.useRealTimers();
      await playAt(pinAt('2'));
      expect(getWorldState()).toBe('running');
      expect(useUIStore.getState().isPoweredOn).toBe(false);
      expect(hasHeardWorld()).toBe(false);
    });

    it('the first measure past the section arranges the pause even when the bar line itself was not seen', async () => {
      const onEnd = vi.fn();
      buildBoardWorld();
      const laid = (await playAt(pinAt('3'), onEnd))!;
      const tick = boardListener();
      vi.useFakeTimers();

      tick(laid.start);
      tick(laid.start + laid.bars + 2);
      vi.advanceTimersByTime(TAIL_MS);

      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      expect(onEnd).toHaveBeenCalledTimes(1);
    });

    it('stopListen inside the tail means no pause and no onEnd, and the board stops listening to the measure', async () => {
      const onEnd = vi.fn();
      buildBoardWorld();
      const laid = (await playAt(pinAt('3'), onEnd))!;
      const tick = boardListener();
      vi.useFakeTimers();
      const killed = vi.mocked(AudioEngine.killAll).mock.calls.length;

      tick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS - 1);
      stopListen();
      vi.advanceTimersByTime(TAIL_MS * 3);

      expect(AudioEngine.pause).not.toHaveBeenCalled();
      expect(onEnd).not.toHaveBeenCalled();
      expect(clock.listeners).not.toContain(tick.listener);
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(killed + 1);
    });

    it("a new playAt during the tail cancels the old pause, and the new listen's end pauses once", async () => {
      const first = vi.fn();
      const second = vi.fn();
      buildBoardWorld();
      const laid = (await playAt(pinAt('3'), first))!;
      const oldTick = boardListener();
      vi.useFakeTimers();

      oldTick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS - 1);
      const next = (await playAt(pinAt('2'), second))!;
      const newTick = boardListener();
      vi.advanceTimersByTime(TAIL_MS * 3);

      expect(AudioEngine.pause).not.toHaveBeenCalled();
      expect(first).not.toHaveBeenCalled();
      expect(clock.listeners).not.toContain(oldTick.listener);

      newTick(next.start + next.bars);
      vi.advanceTimersByTime(TAIL_MS);
      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
      expect(first).not.toHaveBeenCalled();
    });

    it('stopListen inside the section drops the watch, so the bar line after it arranges no pause', async () => {
      const onEnd = vi.fn();
      buildBoardWorld();
      const laid = (await playAt(pinAt('3'), onEnd))!;
      const tick = boardListener();
      vi.useFakeTimers();

      tick(laid.start);
      stopListen();
      tick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS * 3);

      expect(clock.listeners).not.toContain(tick.listener);
      expect(AudioEngine.pause).not.toHaveBeenCalled();
      expect(onEnd).not.toHaveBeenCalled();
    });

    it('a listener subscribed after the board still hears the measure the listen ends on', async () => {
      // Found by Task 7's look: the probe's report, subscribed after playAt returns, missed the break's first measure.
      // The BeatClock tells its listeners by a forEach over the live list, so a listener that unsubscribes inside it
      // skips the one after it. Dispatched here the same way, past the lifecycle's tick (index 0).
      const { subscribeToMeasure } = await import('../engine/beatClock');
      const dispatch = (measure: number) =>
        clock.listeners.forEach((listener, i) => {
          if (i > 0) listener(measure);
        });
      buildBoardWorld();
      const laid = (await playAt(pinAt('3')))!;
      const watch = clock.listeners[clock.listeners.length - 1];
      const after = vi.fn();
      subscribeToMeasure(after);
      vi.useFakeTimers();

      dispatch(laid.start + laid.bars - 1);
      dispatch(laid.start + laid.bars);
      dispatch(laid.start + laid.bars + 1);
      vi.advanceTimersByTime(TAIL_MS);

      expect(after.mock.calls.map(([measure]) => measure)).toEqual([
        laid.start + laid.bars - 1,
        laid.start + laid.bars,
        laid.start + laid.bars + 1,
      ]);
      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      // The watch goes with the pause, outside the dispatch.
      expect(clock.listeners).not.toContain(watch);
      expect(clock.listeners).toContain(after);
    });

    // Plan Task 7b: playAt itself runs one build at a time, so no caller has to keep the rule.
    it('a playAt made while another awaits its start waits for it: no teardown and no start inside the first start', async () => {
      let release!: () => void;
      vi.mocked(AudioEngine.start).mockImplementationOnce(
        () => new Promise<void>((resolve) => (release = resolve))
      );
      const first = vi.fn();
      const second = vi.fn();
      buildBoardWorld();

      const one = playAt(pinAt('3'), first);
      const two = playAt(pinAt('2'), second);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(1);
      expect(AudioEngine.start).toHaveBeenCalledTimes(1);

      release();
      const [, laid] = await Promise.all([one, two]);
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(2);
      expect(AudioEngine.start).toHaveBeenCalledTimes(2);
      expect(locale().song!.section.index).toBe(1);
      expect(laid).toEqual(locale().song!.section);

      const watches = clock.listeners.slice(1);
      vi.useFakeTimers();
      for (const watch of [...watches]) watch(laid!.start + laid!.bars);
      vi.advanceTimersByTime(TAIL_MS);
      expect(watches).toHaveLength(1);
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('a lone playAt tears down and starts at once, inside the press that asked for it', async () => {
      buildBoardWorld();

      const run = playAt(pinAt('3'));

      // Before any await: a browser wakes the audio context only from a gesture's own call.
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(1);
      expect(AudioEngine.start).toHaveBeenCalledTimes(1);
      await run;
    });

    it('a third playAt made while the second still builds waits for the second, though the first is done', async () => {
      let release!: () => void;
      vi.mocked(AudioEngine.start)
        .mockImplementationOnce(async () => {})
        .mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
      buildBoardWorld();

      const one = playAt(pinAt('3'));
      const two = playAt(pinAt('2'));
      await one;
      // Past every microtask the first build's settling queues, its clean-up of the chain among them.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const three = playAt(pinAt('1'));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(2);
      expect(AudioEngine.start).toHaveBeenCalledTimes(2);

      release();
      const [, laid] = await Promise.all([two, three]);
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(3);
      expect(laid!.index).toBe(0);
    });

    it('a build whose start rejects rejects its own caller and leaves the next playAt free to run', async () => {
      vi.mocked(AudioEngine.start).mockImplementationOnce(async () => {
        throw new Error('no context');
      });
      buildBoardWorld();

      const one = playAt(pinAt('3'));
      const two = playAt(pinAt('2'));

      await expect(one).rejects.toThrow('no context');
      const laid = await two;
      expect(AudioEngine.start).toHaveBeenCalledTimes(2);
      expect(laid).toEqual(locale().song!.section);
      expect(laid!.index).toBe(1);
    });

    it('two playAt calls that overlap in the start leave one watch: the first never pauses or ends the second', async () => {
      const first = vi.fn();
      const second = vi.fn();
      buildBoardWorld();

      const [, laid] = await Promise.all([playAt(pinAt('3'), first), playAt(pinAt('2'), second)]);
      // The lifecycle's tick and the board's watches: after the lifecycle, only the second listen's watch stands.
      const watches = clock.listeners.slice(1);
      vi.useFakeTimers();
      for (const watch of [...watches]) watch(laid!.start + laid!.bars);
      vi.advanceTimersByTime(TAIL_MS);

      expect(watches).toHaveLength(1);
      expect(AudioEngine.pause).toHaveBeenCalledTimes(1);
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });
  });
});
