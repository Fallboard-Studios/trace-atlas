// docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 5 (spec §1.2, §1.6 steps 1 to 4): the board builds the address's
// world once, under the Audio Load Budget, and a listen opens the pinned section on measure 0 with its band already out:
// the running listen torn down, the pin set, the roster cleared and built again under it, the audio and the systems
// started without the off screen's fade or the heard-a-world flag. The real chain, with only the audio context faked
// (src/systems/powerController.world.test.ts's mocks).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../engine/beatClock', () => ({
  subscribeToMeasure: vi.fn(() => vi.fn()),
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

import { buildBoardWorld, playAt, __resetBoardWorldForTest } from './boardWorld';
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
import { useLocaleStore, DEFAULT_LOCALE, DEFAULT_LOCALE_ID } from '../stores/localeStore';
import { useAttenuationStyleStore, DEFAULT_PELAGOS } from '../stores/attenuationStyleStore';
import { useUIStore } from '../stores/uiStore';
import { DockingState } from '../types/Robot';
import type { SongPin } from '../types/song';
import { MAX_ROBOTS } from '../constants';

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
});
