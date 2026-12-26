// docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 5 (spec §1.2, §1.6 steps 1 to 4): the board builds the address's
// world once, under the Audio Load Budget, and a listen opens the pinned section on measure 0 with its band already out:
// the running listen torn down, the pin set, the roster cleared and built again under it, the audio and the systems
// started without the off screen's fade or the heard-a-world flag. The real chain, with only the audio context faked
// (src/systems/powerController.world.test.ts's mocks).
// Task 6 (spec §1.6, ruling 7): the listen ends with one pause of the context, BOARD_TAIL_SECONDS after the section's
// last bar line, with the measure driven by hand.
// Task 7e (ruling 6): the listen's own '16n' tick fades each robot sent home on its bar line, driven by hand.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// The measure's listeners in the order they subscribed, each removed by its unsubscribe. The repeats in the order they
// were asked for, each with its own id, for a test to drive (plan Task 7e); `position` and `tickSeconds` are what
// positionAt and getTickSeconds read, set by a test.
const clock = vi.hoisted(() => ({
  listeners: [] as ((measure: number) => void)[],
  repeats: [] as { id: string; interval: string; callback: (time: number) => void }[],
  position: undefined as { sixteenth: number; measure: number; step: number } | undefined,
  tickSeconds: undefined as number | undefined,
}));
vi.mock('../engine/beatClock', () => ({
  subscribeToMeasure: vi.fn((callback: (measure: number) => void) => {
    clock.listeners.push(callback);
    return () => {
      const at = clock.listeners.indexOf(callback);
      if (at !== -1) clock.listeners.splice(at, 1);
    };
  }),
  getCurrentMeasure: vi.fn(() => 0),
  scheduleRepeat: vi.fn((interval: string, callback: (time: number) => void) => {
    const id = `schedule-${clock.repeats.length}`;
    clock.repeats.push({ id, interval, callback });
    return id;
  }),
  cancelSchedule: vi.fn(),
  getCurrentMeasurePrecise: vi.fn(() => 0),
  positionAt: vi.fn(() => clock.position),
  getTickSeconds: vi.fn(() => clock.tickSeconds),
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
  firstSectionOf,
  playAt,
  stopListen,
  BOARD_TAIL_SECONDS,
  BOARD_BAND_CUT_DB,
  castJoinOf,
  __resetBoardWorldForTest,
  BOARD_WORLD,
} from './boardWorld';
import {
  clearBusLifts,
  liftOf,
  singerRoomOf,
  takeFloorLifts,
  takeSingerLifts,
  takeSingerRoom,
} from '../engine/audioEngine/busLifts';
import { SINGER_MARGIN_DB, singerRoomDipDb } from '../engine/audioEngine/headroom';
import { ownVoiceLevel } from '../engine/voiceLevel';
import { holdFor, songOf, songPlace } from '../engine/songForm';
import { sectionTune } from '../engine/songSingers';
import { melodyWorldKey } from '../engine/regenerateMelody';
import { currentSongBands } from '../data/bands/loadingContext';
import { useAudioStore } from '../stores/audioStore';
import { useLoadingStore, DEFAULT_LOADING } from '../stores/loadingStore';
import { startAudioBudget } from '../systems/audioBudgetSystem';
import { powerController, __resetPowerControllerForTest } from '../systems/powerController';
import * as robotSystemsModule from '../systems/robotSystems';
import * as workLoopModule from '../systems/workLoop';
import * as audioSwellsModule from '../systems/audioSwells';
import * as stageCuesModule from '../systems/stageCues';
import { AudioEngine } from '../engine/AudioEngine';
import { outOn } from '../engine/sectionGroups';
import { setSongPin } from '../utils/debugParams';
import { hasHeardWorld } from '../utils/deviceFlags';
import { getWorldState } from '../systems/worldState';
import { cancelSchedule } from '../engine/beatClock';
import { killTimeline, setTimeline } from '../animation/timelineMap';
import { useLocaleStore, DEFAULT_LOCALE, DEFAULT_LOCALE_ID } from '../stores/localeStore';
import { useAttenuationStyleStore, DEFAULT_PELAGOS } from '../stores/attenuationStyleStore';
import { useUIStore } from '../stores/uiStore';
import { DockingState, type Robot } from '../types/Robot';
import type { SongBands } from '../data/bands/bandKeys';
import type { SongPin } from '../types/song';
import { MAX_ROBOTS, GAP_SECONDS } from '../constants';

function locale() {
  return useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!;
}

/** The stand-in world timeline's id (Task 7c's review test); afterEach kills it, so a failed assertion leaves none. */
const STAND_IN_TIMELINE = 'board-test-world';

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
    useAudioStore.getState().setSoundingRobotIds([]);
    vi.clearAllMocks();
  });

  afterEach(() => {
    stopListen();
    vi.useRealTimers();
    clock.listeners.length = 0;
    clock.repeats.length = 0;
    clock.position = undefined;
    clock.tickSeconds = undefined;
    robotSystemsModule.stopRobotLifecycle();
    audioSwellsModule.stopAudioSwells();
    workLoopModule.stopWorkLoop();
    stageCuesModule.stopStageCues();
    setSongPin(null, true);
    killTimeline(STAND_IN_TIMELINE);
    clearBusLifts();
    vi.restoreAllMocks();
  });

  it('buildBoardWorld starts the Audio Load Budget before it boots the world, and does both once', () => {
    buildBoardWorld();
    buildBoardWorld();

    expect(startAudioBudget).toHaveBeenCalledTimes(1);
    expect(budget.robotsAtStart).toEqual([0]);
    expect(locale().robots).toHaveLength(MAX_ROBOTS);
  });

  // Task 21h (spec §7.1, ruling 12): 15% quieter to the ear, loudness doubling every 10 dB.
  it("BOARD_BAND_CUT_DB is 15% quieter to the ear, and buildBoardWorld takes the room's dip that much further down", () => {
    expect(BOARD_BAND_CUT_DB).toBeCloseTo(-2.34, 2);
    expect(2 ** (BOARD_BAND_CUT_DB / 10)).toBeCloseTo(0.85, 10);

    buildBoardWorld();
    takeSingerRoom('s', ['s', 't'], [], ['s', 't']);

    expect(20 * Math.log10(singerRoomOf('t'))).toBeCloseTo(singerRoomDipDb(1) + BOARD_BAND_CUT_DB, 10);
    expect(singerRoomOf('s'), 'the singer is not cut').toBe(1);
  });

  // Task 21j (spec §7.1, ruling 14): the address pin's cast and join, as typed, and nothing else of it.
  it('castJoinOf keeps a pin’s cast and join as typed, and nothing else; none for a pin without them or no pin', () => {
    const pin: SongPin = {
      progressions: { verse: 'A:I-IV-V-I' },
      song: '2',
      section: '3',
      sing: '4',
      cast: 'two',
      join: 'harmony',
    };
    expect(castJoinOf(pin)).toEqual({ cast: 'two', join: 'harmony' });
    expect(castJoinOf({ progressions: {}, join: 'duet' })).toEqual({ join: 'duet' });
    expect(castJoinOf({ progressions: {}, song: '1' })).toEqual({});
    expect(castJoinOf(null)).toEqual({});
  });

  it("BOARD_WORLD.castJoin reads the address's ?pin=", () => {
    const was = window.location.href;
    window.history.replaceState(null, '', '/?seed=kr1nd4ra&x=12&y=68&pin=section:3,cast:two,join:harmony');
    try {
      expect(BOARD_WORLD.castJoin()).toEqual({ cast: 'two', join: 'harmony' });
    } finally {
      window.history.replaceState(null, '', was);
    }
  });

  // Task 21i (spec §7.1, ruling 13): singer B (the added part) takes singer A's raise over the band, not half of it.
  it('buildBoardWorld lifts the added part SINGER_MARGIN_DB over the loudest band robot, as the singer is lifted', () => {
    const saw = (gain: number) => ({ type: 'sawtooth', gain, detune: 0, phase: 0 });
    const voice = (id: string, gain: number): Robot =>
      ({
        id,
        octaveRange: [3, 5],
        audioAttributes: {
          adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 },
          waveform: 'sine',
          filterFreq: 0,
          filterType: 'lowpass',
          layers: [saw(gain)],
        },
      }) as unknown as Robot;
    const levelOf = (robot: Robot) => {
      const audio = robot.audioAttributes!;
      return ownVoiceLevel({
        layers: audio.layers!.map((l) => ({ type: l.type, gain: l.gain ?? 1, pulseWidth: l.pulseWidth })),
        adsr: audio.adsr,
        filterFreq: audio.filterFreq,
        filterQ: audio.filterQ,
        filterType: audio.filterType,
        octaveRange: robot.octaveRange ?? [3, 5],
      });
    };
    const roster = [voice('s', 0.4), voice('l', 0.7), voice('m', 0.5)];
    const [, loud, mid] = roster;
    const carried = (robot: Robot) => levelOf(robot) + 20 * Math.log10(liftOf(robot.id));

    buildBoardWorld();
    takeFloorLifts(['s', 'l', 'm'], roster);
    takeSingerLifts(0, roster, 's', ['s', 'l', 'm'], () => true, ['m']);

    expect(carried(mid)).toBeCloseTo(carried(loud) + SINGER_MARGIN_DB, 10);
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

  // Plan Task 7d: Board picks its section through the world, not through songOf itself (spec §4).
  it("firstSectionOf gives each song's first section of a type, counted from 1, or undefined when it plays none", () => {
    buildBoardWorld();
    const worldKey = melodyWorldKey(DEFAULT_LOCALE_ID);
    let absent = 0;

    for (let song = 0; song < 6; song++) {
      const sections = songOf(worldKey, song, null, currentSongBands()).sections;
      for (const type of ['verse', 'chorus', 'bridge'] as const) {
        const index = sections.findIndex((s) => s.type === type);
        if (index < 0) absent++;
        expect(firstSectionOf(song, type), `song ${song} ${type}`).toBe(
          index < 0 ? undefined : index + 1
        );
      }
    }
    expect(firstSectionOf(1, 'chorus')).toBeGreaterThan(1);
    expect(absent).toBeGreaterThan(0);
  });

  // Plan Task 7i: under the installed theme's bands, not Classic's; Trench moves some song's first section of a type.
  it("firstSectionOf reads the installed theme's song bands, as a theme= link installs them", () => {
    buildBoardWorld();
    const worldKey = melodyWorldKey(DEFAULT_LOCALE_ID);
    const firstOf = (song: number, type: 'verse' | 'chorus' | 'bridge', bands?: SongBands) => {
      const index = songOf(worldKey, song, null, bands).sections.findIndex((s) => s.type === type);
      return index < 0 ? undefined : index + 1;
    };
    useLoadingStore.getState().setLoading({ theme: 'trench', aspects: {} });
    try {
      let moved = 0;
      for (let song = 0; song < 6; song++) {
        for (const type of ['verse', 'chorus', 'bridge'] as const) {
          const own = firstOf(song, type, currentSongBands());
          if (own !== firstOf(song, type)) moved++;
          expect(firstSectionOf(song, type), `song ${song} ${type}`).toBe(own);
        }
      }
      // Trench's bands move at least one first section from where Classic's put it, so the case can tell them apart.
      expect(moved).toBeGreaterThan(0);
    } finally {
      useLoadingStore.getState().setLoading({ ...DEFAULT_LOADING });
    }
  });

  // Plan Task 20: Board reads the world, its song and its tunes through BOARD_WORLD, never the stores or songOf itself
  // (spec §4).
  it("BOARD_WORLD names the address's world, its key and its hold", () => {
    buildBoardWorld();
    useLoadingStore.getState().setLoading({ theme: 'trench', aspects: {} });
    try {
      const { coordinates } = locale();
      expect(BOARD_WORLD.identity()).toEqual({
        seed: DEFAULT_PELAGOS.name,
        x: coordinates.x,
        y: coordinates.y,
        theme: 'trench',
        worldKey: melodyWorldKey(DEFAULT_LOCALE_ID),
      });
      useAudioStore.setState({ bpm: 150 });
      expect(BOARD_WORLD.hold()).toBe(holdFor(150));
      useAudioStore.setState({ bpm: 70 });
      expect(BOARD_WORLD.hold()).toBe(holdFor(70));
      expect(holdFor(150)).not.toBe(holdFor(70));
    } finally {
      useLoadingStore.getState().setLoading({ ...DEFAULT_LOADING });
    }
  });

  it("BOARD_WORLD's song is songOf's under the pin and the installed theme's bands, and its tune sectionTune's at the song's place", () => {
    buildBoardWorld();
    const worldKey = melodyWorldKey(DEFAULT_LOCALE_ID);
    useLoadingStore.getState().setLoading({ theme: 'trench', aspects: {} });
    try {
      for (const song of [1, 2, 3]) {
        const pin: SongPin = { progressions: {}, song: String(song), section: '2', once: true };
        const sung = BOARD_WORLD.songOf(song, pin);
        expect(sung).toEqual(songOf(worldKey, song, pin, currentSongBands()));
        expect(BOARD_WORLD.songPlace(song)).toBe(songPlace(worldKey, song));
        sung.sections.forEach((_, index) => {
          expect(
            BOARD_WORLD.sectionTune(song, sung, index),
            `song ${song} section ${index}`
          ).toEqual(sectionTune(worldKey, songPlace(worldKey, song), sung, index));
        });
      }
      // Trench's bands lay some song otherwise than Classic's, so the case can tell the bands were handed.
      const moved = [1, 2, 3].some(
        (song) =>
          JSON.stringify(BOARD_WORLD.songOf(song, pinAt('2'))) !==
          JSON.stringify(songOf(worldKey, song, pinAt('2')))
      );
      expect(moved).toBe(true);
    } finally {
      useLoadingStore.getState().setLoading({ ...DEFAULT_LOADING });
    }
  });

  it('BOARD_WORLD plays, stops, builds and picks through the functions the board already had', () => {
    expect(BOARD_WORLD.build).toBe(buildBoardWorld);
    expect(BOARD_WORLD.playAt).toBe(playAt);
    expect(BOARD_WORLD.stopListen).toBe(stopListen);
    expect(BOARD_WORLD.firstSectionOf).toBe(firstSectionOf);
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

    // Every listener but the lifecycle's tick (index 0), in order, as the BeatClock tells them (the report's tests).
    const dispatch = (measure: number) =>
      clock.listeners.forEach((listener, i) => {
        if (i > 0) listener(measure);
      });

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

    // From the review of Task 7c: the next listen ends the paused span, so its world's timelines play.
    it('a world timeline the pause froze plays again once the next playAt replaces the paused world', async () => {
      buildBoardWorld();
      const laid = (await playAt(pinAt('3')))!;
      const tick = boardListener();
      // A stand-in with the three calls timelineMap's world pause makes (gsap is mocked in the suite).
      let paused = false;
      const timeline = {
        paused: () => paused,
        pause: () => void (paused = true),
        resume: () => void (paused = false),
        kill: () => {},
      };
      setTimeline(
        STAND_IN_TIMELINE,
        timeline as unknown as Parameters<typeof setTimeline>[1],
        'world'
      );
      vi.useFakeTimers();

      tick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS);
      expect(timeline.paused()).toBe(true);

      vi.useRealTimers();
      await playAt(pinAt('2'));
      expect(timeline.paused()).toBe(false);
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
      // The first build's clean-up of the chain ran before `await one` resumed (plan Task 7g); the wait is a margin, so
      // the third call is made with the first wholly done.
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

    // Plan Task 7g: stopListen waits for the builds queued, so no teardown lands inside a start.
    it('a stopListen made while builds are queued waits for the last of them, then stops it', async () => {
      let release!: () => void;
      vi.mocked(AudioEngine.start).mockImplementationOnce(
        () => new Promise<void>((resolve) => (release = resolve))
      );
      const first = vi.fn();
      const second = vi.fn();
      buildBoardWorld();

      const one = playAt(pinAt('3'), first);
      const two = playAt(pinAt('2'), second);
      const stopped = stopListen();
      await new Promise((resolve) => setTimeout(resolve, 0));
      // Read while the start is held, asserted after its release, so a failure leaves no build held for later tests.
      const killedInsideStart = vi.mocked(AudioEngine.killAll).mock.calls.length;

      release();
      const [, laid] = await Promise.all([one, two, stopped]);
      expect(killedInsideStart).toBe(1);
      // The first build's teardown, the second's, then the stop's: none inside a start, and the stop after the last.
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(3);
      expect(clock.listeners.slice(1)).toEqual([]);

      vi.useFakeTimers();
      clock.listeners.forEach((listener) => listener(laid!.start + laid!.bars));
      vi.advanceTimersByTime(TAIL_MS);
      expect(first).not.toHaveBeenCalled();
      expect(second).not.toHaveBeenCalled();
    });

    it('a stopListen made right after a build resolves stops at once', async () => {
      const onEnd = vi.fn();
      buildBoardWorld();
      const laid = (await playAt(pinAt('3'), onEnd))!;
      const tick = boardListener();

      stopListen();

      expect(clock.listeners).not.toContain(tick.listener);
      expect(AudioEngine.killAll).toHaveBeenCalledTimes(2);
      vi.useFakeTimers();
      tick(laid.start + laid.bars);
      vi.advanceTimersByTime(TAIL_MS);
      expect(onEnd).not.toHaveBeenCalled();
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

    // Plan Task 7d: the report rulings 6 and 8 are answered from, moved out of Board (spec §4).
    describe('the report', () => {
      it('hands one line a measure, each naming every robot, the dock\u2019s silence and the budget\u2019s', async () => {
        const report = vi.fn();
        buildBoardWorld();
        const laid = (await playAt(pinAt('3'), undefined, report))!;
        const [docked, left, ...rest] = locale().robots;
        useLocaleStore.getState().updateRobot(DEFAULT_LOCALE_ID, docked.id, {
          docking: DockingState.Docked,
          activity: 'offstage',
        });
        // As the budget writes it: a robot the dock silences is never in the sounding set (it is not eligible).
        useAudioStore.getState().setSoundingRobotIds(rest.map((r) => r.id));

        dispatch(laid.start);
        dispatch(laid.start + 1);

        const lines = report.mock.calls.map(([line]) => line as string);
        expect(lines).toHaveLength(2);
        expect(lines[0].startsWith(`measure ${laid.start} \u00b7 `)).toBe(true);
        expect(lines[1].startsWith(`measure ${laid.start + 1} \u00b7 `)).toBe(true);
        const parts = lines[0].split(' \u00b7 ').slice(1);
        expect(parts).toHaveLength(MAX_ROBOTS);
        // From the review of Task 7d: `standing by` names only a robot the dock lets through, so a dock-silenced robot
        // out of the set does not read as the budget's.
        expect(parts[0]).toBe('1 docked/offstage muted');
        expect(parts[1]).toBe(`2 ${left.docking}/${left.activity} standing by`);
        // The rest sound; a robot the roster starts in the dock is muted by the dock alone, whatever it is doing (roadmap
        // 107, §1.13 step 2).
        rest.forEach((robot, i) => {
          const muted = robot.docking === DockingState.Docked || robot.docking === DockingState.Undocking;
          expect(parts[i + 2]).toBe(
            `${i + 3} ${robot.docking}/${robot.activity}${muted ? ' muted' : ''}`
          );
        });
      });

      it('marks nobody standing by while the budget names no sounding set', async () => {
        const report = vi.fn();
        buildBoardWorld();
        const laid = (await playAt(pinAt('3'), undefined, report))!;
        useAudioStore.getState().setSoundingRobotIds([]);

        dispatch(laid.start);

        expect(report.mock.calls[0][0]).not.toMatch(/standing by/);
      });

      it('is told each measure after the lifecycle\u2019s step: subscribed after its tick', async () => {
        const report = vi.fn();
        buildBoardWorld();
        await playAt(pinAt('3'), undefined, report);

        const last = clock.listeners[clock.listeners.length - 1];
        last(0);
        expect(report).toHaveBeenCalledTimes(1);
        expect(clock.listeners.indexOf(last)).toBeGreaterThan(0);
      });

      it('stops with the pause, and with stopListen', async () => {
        const report = vi.fn();
        buildBoardWorld();
        const laid = (await playAt(pinAt('3'), undefined, report))!;
        vi.useFakeTimers();

        dispatch(laid.start + laid.bars);
        dispatch(laid.start + laid.bars + 1);
        expect(report).toHaveBeenCalledTimes(2);
        vi.advanceTimersByTime(TAIL_MS);
        dispatch(laid.start + laid.bars + 2);
        expect(report).toHaveBeenCalledTimes(2);

        vi.useRealTimers();
        const again = (await playAt(pinAt('3'), undefined, report))!;
        stopListen();
        dispatch(again.start);
        expect(report).toHaveBeenCalledTimes(2);
      });

      it('without a report, nothing more listens to the measure than the watch', async () => {
        buildBoardWorld();
        await playAt(pinAt('3'));
        const without = clock.listeners.length;
        await playAt(pinAt('3'), undefined, vi.fn());

        expect(clock.listeners.length).toBe(without + 1);
      });
    });

    // Plan Task 7e (ruling 6): with no scene nobody reaches 'hiding', so the board fades each robot sent home itself,
    // on the bar line after its exit.
    describe('the fade home', () => {
      const TICK = 0.125;

      // The engine's fade record, kept here: AudioEngine.killAll is mocked, so the real record would outlive a test.
      function recordFades(): { fades: Set<string>; fade: ReturnType<typeof vi.spyOn> } {
        const fades = new Set<string>();
        const fade = vi
          .spyOn(AudioEngine, 'scheduleExitFade')
          .mockImplementation((robotId: string) => void fades.add(robotId));
        vi.spyOn(AudioEngine, 'hasExitFade').mockImplementation((robotId: string) =>
          fades.has(robotId)
        );
        return { fades, fade };
      }

      /** The repeat playAt asked for last: the listen's own, asked for after startLocaleSystems's. */
      function boardRepeat() {
        return clock.repeats[clock.repeats.length - 1];
      }

      /** Drives the board's tick at `time`, on step `step` of `measure`. */
      function tickAt(measure: number, step: number, time: number): void {
        clock.tickSeconds = TICK;
        clock.position = { sixteenth: measure * 16 + step - 1, measure, step };
        boardRepeat().callback(time);
      }

      function setRobot(
        id: string,
        patch: Parameters<ReturnType<typeof useLocaleStore.getState>['updateRobot']>[2]
      ) {
        useLocaleStore.getState().updateRobot(DEFAULT_LOCALE_ID, id, patch);
      }

      // Plan Task 7f (his ruling, 2026-12-22): the bar at full volume, the fade on its last sixteenth.
      it("fades a robot sent home on its hold's last sixteenth to the bar line, once, whatever its activity", async () => {
        const { fade } = recordFades();
        buildBoardWorld();
        await playAt(pinAt('3'));
        const [home, late, active, docked] = locale().robots;
        // Still on its way out, as Task 7's lines show the eleven: the app's system, waiting for 'hiding', fades none.
        setRobot(home.id, {
          docking: DockingState.Recalled,
          dockingHoldUntilMeasure: 20,
          activity: 'emerging',
        });
        // The guard's state, not one the lifecycle makes: still Recalled on its hold's own measure, past the last
        // sixteenth (a recall lands on a measure tick, a bar before its hold at the least). Faded at once, over one tick.
        setRobot(late.id, {
          docking: DockingState.Recalled,
          dockingHoldUntilMeasure: 18,
          activity: 'transit',
        });
        // The same hold, not sent home: never faded.
        setRobot(active.id, {
          docking: DockingState.Active,
          dockingHoldUntilMeasure: 20,
          activity: 'working',
        });
        setRobot(docked.id, {
          docking: DockingState.Docked,
          dockingHoldUntilMeasure: 20,
          activity: 'leaving',
        });
        const fadesOf = (id: string) => fade.mock.calls.filter(([robotId]) => robotId === id);
        expect(boardRepeat().interval).toBe('16n');

        tickAt(18, 1, 10);
        expect(fadesOf(home.id)).toEqual([]);
        expect(fadesOf(late.id)).toEqual([[late.id, 10, TICK]]);

        tickAt(18, 16, 11.875);
        tickAt(19, 1, 12);
        tickAt(19, 15, 13.75);
        expect(fadesOf(home.id)).toEqual([]);

        tickAt(19, 16, 13.875);
        expect(fadesOf(home.id)).toEqual([[home.id, 13.875, TICK]]);

        tickAt(20, 1, 14);
        tickAt(20, 2, 14.125);
        expect(fadesOf(home.id)).toHaveLength(1);
        expect(fadesOf(late.id)).toHaveLength(1);
        expect(fadesOf(active.id)).toEqual([]);
        expect(fadesOf(docked.id)).toEqual([]);
      });

      it('the tick goes with the listen: cancelled by the pause, by stopListen and by the next playAt', async () => {
        buildBoardWorld();
        const laid = (await playAt(pinAt('3')))!;
        const first = boardRepeat();
        const tick = boardListener();
        vi.useFakeTimers();

        tick(laid.start + laid.bars);
        expect(cancelSchedule).not.toHaveBeenCalledWith(first.id);
        vi.advanceTimersByTime(TAIL_MS);
        expect(cancelSchedule).toHaveBeenCalledWith(first.id);

        vi.useRealTimers();
        await playAt(pinAt('3'));
        const second = boardRepeat();
        expect(second.id).not.toBe(first.id);
        await playAt(pinAt('2'));
        expect(cancelSchedule).toHaveBeenCalledWith(second.id);

        const third = boardRepeat();
        expect(third.id).not.toBe(second.id);
        stopListen();
        expect(cancelSchedule).toHaveBeenCalledWith(third.id);
      });

      it('the report marks a faded robot `faded`, after the dock\u2019s `muted` and before the budget\u2019s `standing by`', async () => {
        const { fades } = recordFades();
        const report = vi.fn();
        buildBoardWorld();
        const laid = (await playAt(pinAt('3'), undefined, report))!;
        const [home, docked, ...rest] = locale().robots;
        setRobot(home.id, {
          docking: DockingState.Recalled,
          dockingHoldUntilMeasure: 20,
          activity: 'emerging',
        });
        setRobot(docked.id, { docking: DockingState.Docked, activity: 'offstage' });
        fades.add(docked.id);
        // The faded robot is out of a non-empty sounding set too: the fade is named, as the silence the board wrote.
        useAudioStore.getState().setSoundingRobotIds(rest.map((r) => r.id));

        tickAt(19, 16, 13.875);
        dispatch(laid.start);

        const parts = (report.mock.calls[0][0] as string).split(' \u00b7 ').slice(1);
        expect(parts[0]).toBe('1 recalled/emerging faded');
        expect(parts[1]).toBe('2 docked/offstage muted');
      });
    });
  });
});
