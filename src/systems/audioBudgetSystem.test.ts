// ========================================
// IMPORTS
// ========================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startAudioBudget, stopAudioBudget } from './audioBudgetSystem';
import { landOnActive, landOnDocked, tickRobotLifecycle } from './robotSystems';
import { AudioEngine } from '../engine/AudioEngine';
import { lfoEngine } from '../engine/lfoEngine';
import { useAudioStore } from '../stores/audioStore';
import { DEFAULT_LOCALE_ID, useAttenuationStyleStore } from '../stores/attenuationStyleStore';
import { useLocaleStore, DEFAULT_LOCALE } from '../stores/localeStore';
import { DockingState } from '../types/Robot';
import type { Robot } from '../types/Robot';
import type { SongState } from '../types/song';
import { MAX_POLYPHONY } from '../constants';
import { resolveInitialAudioLoad, resolveInitialEffectsLoad } from '../utils/audioBudget';
import { isRobotAudible } from '../utils/robotAudibility';

// ========================================
// MOCKS
// ========================================

// The real lifecycle tick runs without GSAP/SVG side effects: its seam reaches the work loop, which
// does nothing while no loop is started, and swims are stubbed regardless.
vi.mock('../animation/swimAnimation', () => ({ createSwimTimeline: vi.fn() }));
vi.mock('../engine/beatClock', () => ({
  subscribeToMeasure: vi.fn(() => vi.fn()),
  getCurrentMeasure: vi.fn(() => 42),
  resetBeatClock: vi.fn(),
}));

// Call-through spy: counts how often the system re-evaluates eligibility, without changing what it does.
vi.mock('../utils/robotAudibility', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/robotAudibility')>();
  return { ...actual, isRobotAudible: vi.fn(actual.isRobotAudible) };
});

// ========================================
// HELPERS
// ========================================

function makeRobot(id: string, overrides: Partial<Robot> = {}): Robot {
  return {
    id,
    compositionSeed: 0.5,
    name: id,
    identityColor: '#428d95',
    gemSeed: 1,
    position: { x: 100, y: 100 },
    melody: [{ id: `${id}-e1`, startStep: 1, length: '16n', noteIndex: 0, octave: 4 }],
    audioAttributes: {
      adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 },
      filterFreq: 800,
      waveform: 'sine',
      layers: [{ type: 'sine', gain: 1, detune: 0, phase: 0 }],
    },
    octaveRange: [3, 4],
    masterVolume: 0.7,
    pan: 0,
    panAuto: true,
    reverbSend: 0,
    delaySend: 0,
    gritSend: 0,
    shimmerSend: 0,
    doubleSend: 0,
    docking: DockingState.Active,
    activity: 'emerging',
    batteryLevel: 100,
    audioMode: 'none',
    ...overrides,
  };
}

/** r1..rN, all audible, in roster order. */
const roster = (n: number): Robot[] => Array.from({ length: n }, (_, i) => makeRobot(`r${i + 1}`));

const setRoster = (robots: Robot[]): void =>
  useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots } } });

const update = (id: string, patch: Partial<Robot>): void =>
  useLocaleStore.getState().updateRobot(DEFAULT_LOCALE_ID, id, patch);

const sounding = (): string[] => useAudioStore.getState().soundingRobotIds;

const engineSet = vi.spyOn(AudioEngine, 'setSoundingRobots');
const engineStandBy = vi.spyOn(AudioEngine, 'setStandingByRobots');
const enginePoly = vi.spyOn(AudioEngine, 'setPolyphonyCap');
const engineHighlight = vi.spyOn(AudioEngine, 'setHighlightedRobots');

// ========================================
// TESTS
// ========================================

describe('audioBudgetSystem', () => {
  beforeEach(() => {
    stopAudioBudget();
    useAudioStore.setState({ robotLoad: 1, effectsLoad: 1, soundingRobotIds: [], filterLinksHeldOff: false, busFilterLinksHeldOff: false, driftHeldOff: false, effectsHeldOff: false, reverbHeldOff: false });
    setRoster([]);
    AudioEngine.setSoundingRobots(null);
    AudioEngine.setPolyphonyCap(MAX_POLYPHONY);
    vi.clearAllMocks();
  });

  afterEach(() => {
    stopAudioBudget();
    AudioEngine.setSoundingRobots(null);
    AudioEngine.setPolyphonyCap(MAX_POLYPHONY);
  });

  describe('admission under a budget (Light robot load: 4 robots, 8 notes)', () => {
    beforeEach(() => {
      useAudioStore.setState({ robotLoad: 0.2 });
    });

    it('lets exactly 4 of 6 eligible robots sound, the other 2 waiting in arrival order', () => {
      setRoster(roster(6));
      startAudioBudget();

      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);
      expect(engineSet).toHaveBeenLastCalledWith(['r1', 'r2', 'r3', 'r4']);
    });

    it('applies the budget to robots as they arrive, first come first served', () => {
      startAudioBudget();
      for (let i = 1; i <= 6; i++) setRoster(roster(i));

      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);
    });

    it('gives a departing robot’s slot to the earliest waiter (a robot docking goes muted)', () => {
      setRoster(roster(6));
      startAudioBudget();

      update('r1', { audioMode: 'mute', docking: DockingState.Docked });

      expect(sounding()).toEqual(['r2', 'r3', 'r4', 'r5']); // r5 waited longest; r6 still waits
    });

    it('does not let an explicit unmute jump the queue (decision B)', () => {
      setRoster(roster(6));
      startAudioBudget();
      update('r1', { audioMode: 'mute' }); // slot goes to r5
      update('r1', { audioMode: 'none' }); // r1 is back, but the set is full: it queues behind r6

      expect(sounding()).toEqual(['r2', 'r3', 'r4', 'r5']);

      update('r2', { audioMode: 'mute' });
      expect(sounding()).toEqual(['r3', 'r4', 'r5', 'r6']); // r6 arrived before r1's return

      update('r3', { audioMode: 'mute' });
      expect(sounding()).toEqual(['r4', 'r5', 'r6', 'r1']);
    });

    it('lets a soloed robot sound immediately, even though it was standing by (decision A)', () => {
      setRoster(roster(6));
      startAudioBudget();
      expect(sounding()).not.toContain('r6');

      update('r6', { audioMode: 'solo' });

      expect(sounding()).toEqual(['r6']);
    });

    it('re-queues everyone behind the soloed robot when solo ends, still within the budget', () => {
      setRoster(roster(6));
      startAudioBudget();
      update('r6', { audioMode: 'solo' });
      update('r6', { audioMode: 'none' });

      expect(sounding()).toEqual(['r6', 'r1', 'r2', 'r3']);
    });

    it('treats an unset audioMode as audible and highlight as audible, muted as not', () => {
      setRoster([
        makeRobot('a', { audioMode: undefined }),
        makeRobot('b', { audioMode: 'highlight' }),
        makeRobot('c', { audioMode: 'mute' }),
        makeRobot('d'),
      ]);
      startAudioBudget();

      // The Highlight is admitted ahead of the Autos, as a Solo is (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.4 step 4).
      expect(sounding()).toEqual(['b', 'a', 'd']);
    });
  });

  describe('changing the dial (robotLoad — maxAudibleRobots/maxPolyphony are robot-axis only)', () => {
    it('lowering robotLoad evicts the newest robots first and raising it admits waiters in order', () => {
      setRoster(roster(6));
      startAudioBudget();
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4', 'r5', 'r6']); // Full: everyone sounds

      useAudioStore.getState().setRobotLoad(0.2);
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);

      useAudioStore.getState().setRobotLoad(0.6); // 8 robots
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4', 'r5', 'r6']);
    });

    it('pushes the dial’s polyphony ceiling to the engine and keeps it in step', () => {
      startAudioBudget();
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(16);

      useAudioStore.getState().setRobotLoad(0.2);
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(8);

      useAudioStore.getState().setRobotLoad(0.6);
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(12);

      useAudioStore.getState().setRobotLoad(1);
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(16);
    });

    it('only tells the engine about the ceiling when it actually changes', () => {
      startAudioBudget();
      enginePoly.mockClear();

      useAudioStore.getState().setRobotLoad(0.2);
      useAudioStore.getState().setRobotLoad(0.21); // still 8 notes
      useAudioStore.getState().setRobotLoad(0.19); // still 8 notes

      expect(enginePoly).toHaveBeenCalledTimes(1);
    });

    it('does not affect admission or polyphony — only effectsLoad moving does not either', () => {
      setRoster(roster(6));
      startAudioBudget();
      useAudioStore.getState().setRobotLoad(0.2);
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);

      useAudioStore.getState().setEffectsLoad(0);

      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']); // unchanged: effectsLoad doesn't touch admission
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(8); // unchanged: effectsLoad doesn't touch polyphony
    });
  });

  describe('Full (robotLoad = effectsLoad = 1) is unchanged behavior', () => {
    it('lets every eligible robot sound and the ceiling stay at MAX_POLYPHONY', () => {
      setRoster(roster(12));
      startAudioBudget();

      expect(sounding()).toEqual(roster(12).map((r) => r.id));
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(MAX_POLYPHONY);
    });

    it('still leaves muted robots out and follows mute changes', () => {
      setRoster(roster(12));
      startAudioBudget();

      update('r3', { audioMode: 'mute' });

      expect(sounding()).toHaveLength(11);
      expect(sounding()).not.toContain('r3');
    });
  });

  describe('roster and locale changes', () => {
    it('follows a brand-new roster (a world transition) and drops robots that no longer exist', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();

      setRoster([makeRobot('x1'), makeRobot('x2')]);

      expect(sounding()).toEqual(['x1', 'x2']);
    });

    it('ignores robots in locales other than the active one', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      useLocaleStore.setState({
        locales: {
          [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots: roster(2) },
          elsewhere: { ...DEFAULT_LOCALE, id: 'elsewhere', robots: [makeRobot('far1'), makeRobot('far2')] },
        },
      });
      startAudioBudget();

      expect(sounding()).toEqual(['r1', 'r2']);
    });

    it('follows a change of the active locale itself, which the locale store never sees', () => {
      useLocaleStore.setState({
        locales: {
          [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots: roster(2) },
          elsewhere: { ...DEFAULT_LOCALE, id: 'elsewhere', robots: [makeRobot('far1'), makeRobot('far2'), makeRobot('far3')] },
        },
      });
      startAudioBudget();
      expect(sounding()).toEqual(['r1', 'r2']);

      const styleId = useAttenuationStyleStore.getState().currentAttenuationStyleId;
      try {
        useAttenuationStyleStore.getState().setCurrentLocale(styleId, 'elsewhere');
        expect(sounding()).toEqual(['far1', 'far2', 'far3']);
      } finally {
        useAttenuationStyleStore.getState().setCurrentLocale(styleId, DEFAULT_LOCALE_ID);
      }
      expect(sounding()).toEqual(['r1', 'r2']);
    });

    it('does nothing (and nothing throws) when the active locale has no robots yet', () => {
      startAudioBudget();
      expect(sounding()).toEqual([]);
      expect(engineSet).toHaveBeenLastCalledWith([]);
    });
  });

  describe('no re-render storm', () => {
    it('does not even re-evaluate eligibility for churn that cannot change it (battery, position, melody)', () => {
      setRoster(roster(6));
      startAudioBudget();
      vi.mocked(isRobotAudible).mockClear();
      engineSet.mockClear();
      const listener = vi.fn();
      const unsubscribe = useAudioStore.subscribe(listener);

      for (let i = 0; i < 100; i++) {
        update('r1', { batteryLevel: 100 - i, position: { x: i, y: i } });
        update('r2', { masterVolume: 0.5 });
      }

      expect(isRobotAudible).not.toHaveBeenCalled();
      expect(engineSet).not.toHaveBeenCalled();
      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it('writes the store only for real set changes across a simulated 200-measure lifecycle run', () => {
      useAudioStore.setState({ robotLoad: 0.2 }); // Light: at most 4 sound
      vi.spyOn(AudioEngine, 'registerRobotMelody').mockImplementation(() => {});

      // A mixed roster with staggered batteries so robots depart, dock and land across the run.
      const batteries = [95, 80, 60, 45, 20, 35, 50, 65, 80, 90, 25, 70];
      setRoster(
        batteries.map((batteryLevel, i) =>
          i < 4
            ? makeRobot(`r${i + 1}`, { batteryLevel })
            : makeRobot(`r${i + 1}`, { batteryLevel, docking: DockingState.Docked, activity: 'offstage', audioMode: 'mute' }),
        ),
      );
      startAudioBudget();
      // The work loop's part, which this test does not run (backlog 84: the dock mutes at 'offstage', not at the
      // Docked landing): a robot that lands Docked is put in its station, and one that lands Active leaves it.
      const arriveAndLeave = (): void => {
        for (const r of useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!.robots) {
          if (r.docking === DockingState.Docked && r.activity !== 'offstage') update(r.id, { activity: 'offstage' });
          if (r.docking === DockingState.Active && r.activity === 'offstage') update(r.id, { activity: 'emerging' });
        }
      };

      const writes: string[][] = [];
      let localeNotifications = 0;
      const unsubscribeAudio = useAudioStore.subscribe((state, prev) => {
        if (state.soundingRobotIds !== prev.soundingRobotIds) writes.push(state.soundingRobotIds);
      });
      const unsubscribeLocale = useLocaleStore.subscribe(() => localeNotifications++);
      engineSet.mockClear();

      for (let measure = 1; measure <= 200; measure++) {
        tickRobotLifecycle(DEFAULT_LOCALE_ID, measure);
        arriveAndLeave();
      }

      unsubscribeAudio();
      unsubscribeLocale();

      expect(writes.length).toBeGreaterThan(3); // the run really did move robots around
      // Every write is a genuine change: none repeats the one before it, and the engine heard exactly the same number.
      writes.forEach((set, i) => {
        if (i > 0) expect(set).not.toEqual(writes[i - 1]);
        expect(set.length).toBeLessThanOrEqual(4); // never over the budget
      });
      expect(engineSet).toHaveBeenCalledTimes(writes.length);
      // …while the locale store was written far more often (battery, docking, position…): the subscription is not 1:1.
      expect(localeNotifications).toBeGreaterThan(writes.length * 5);
      // The final set is exactly what a from-scratch evaluation would give: only audible robots, within budget.
      const finalRobots = useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!.robots;
      sounding().forEach((id) => {
        const robot = finalRobots.find((r) => r.id === id)!;
        expect(isRobotAudible(robot.audioMode, false, robot.docking, robot.activity)).toBe(true);
      });
    });
  });

  // docs/specs/LIGHT_TIER_STANDING_COST.md H2 (Task 14): the eligible robots outside the sounding set stand by and
  // carry no voice. The system names them to the engine; the engine releases and rebuilds, and hands back the robots it
  // rebuilt so their links are primed here, before any trigger.
  describe('standing-by voices (Light tier standing cost T14)', () => {
    const LINK = { lane: 'b' as const, depth: 40 };

    it('names the eligible robots outside the sounding set as standing by, in arrival order', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();

      expect(engineStandBy).toHaveBeenLastCalledWith(['r5', 'r6']);
    });

    it('names a robot arriving over the budget even though the sounding set did not change', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(4));
      startAudioBudget();
      engineSet.mockClear();

      setRoster(roster(5));

      expect(engineSet).not.toHaveBeenCalled();
      expect(engineStandBy).toHaveBeenLastCalledWith(['r5']);
    });

    it('names them again on a restart after a stop, though the list is the same (null stood everyone back)', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();
      stopAudioBudget();
      engineStandBy.mockClear();

      startAudioBudget();

      expect(engineStandBy).toHaveBeenLastCalledWith(['r5', 'r6']);
    });

    it('names a muted robot after the robots over the budget, and never one silenced by a solo', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();

      update('r6', { audioMode: 'mute' });
      expect(engineStandBy).toHaveBeenLastCalledWith(['r5', 'r6']);

      update('r2', { audioMode: 'solo' });
      expect(engineStandBy).toHaveBeenLastCalledWith(['r6']);
    });

    it('stands a solo by when every slot already holds a solo', () => {
      useAudioStore.setState({ robotLoad: 0 }); // 2 slots
      setRoster([makeRobot('a', { audioMode: 'solo' }), makeRobot('b', { audioMode: 'solo' }), makeRobot('c', { audioMode: 'solo' }), makeRobot('d')]);
      startAudioBudget();

      expect(sounding()).toEqual(['a', 'b']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['c']);
    });

    it('names only the muted robots at Full', () => {
      setRoster([...roster(5), makeRobot('m', { audioMode: 'mute' })]);
      startAudioBudget();

      expect(engineStandBy).toHaveBeenLastCalledWith(['m']);
    });

    it('names nobody again for churn that cannot change who stands by', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();
      engineStandBy.mockClear();

      update('r5', { batteryLevel: 10, position: { x: 3, y: 4 } });
      useAudioStore.getState().setRobotLoad(0.21); // still 4 robots

      expect(engineStandBy).not.toHaveBeenCalled();
    });

    it('primes the links of every robot the engine rebuilt on admission, from the store', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster([...roster(4), makeRobot('r5', { lfoLinks: { 'layer0.gain': LINK } as Robot['lfoLinks'] })]);
      startAudioBudget();
      const link = vi.spyOn(lfoEngine, 'linkTarget');
      engineSet.mockReturnValueOnce(['r5']);

      update('r1', { audioMode: 'mute' });

      expect(sounding()).toEqual(['r2', 'r3', 'r4', 'r5']);
      expect(link).toHaveBeenCalledWith('layer0.gain', LINK, 'r5');
      expect(link.mock.calls.every((call) => call[2] === 'r5')).toBe(true);
    });

    it('primes nothing when the engine rebuilt nothing', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6).map((r) => ({ ...r, lfoLinks: { 'layer0.gain': LINK } as Robot['lfoLinks'] })));
      startAudioBudget();
      const link = vi.spyOn(lfoEngine, 'linkTarget');

      update('r1', { audioMode: 'mute' }); // r5 admitted, but this engine had no voice to take from it

      expect(link).not.toHaveBeenCalled();
    });

    it('stopAudioBudget primes every robot the engine rebuilt when the budget lifted', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6).map((r) => ({ ...r, lfoLinks: { 'layer0.detune': LINK } as Robot['lfoLinks'] })));
      startAudioBudget();
      const link = vi.spyOn(lfoEngine, 'linkTarget');
      engineSet.mockReturnValueOnce(['r5', 'r6']);

      stopAudioBudget();

      expect(engineSet).toHaveBeenLastCalledWith(null);
      expect(link.mock.calls.map((call) => call[2])).toEqual(['r5', 'r6']);
    });
  });

  // docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G1 (Task 9): a muted robot (docked, or muted by the user) stands by
  // too, at every tier, so its voice is released once its last note rings out. Solo-silenced robots keep their voices.
  describe('muted robots stand down (backlog 67 G1)', () => {
    const ids12 = roster(12).map((r) => r.id);

    beforeEach(() => {
      vi.spyOn(AudioEngine, 'registerRobotMelody').mockImplementation(() => {});
    });

    it('at Full, docking a robot names it on the next reconcile where nothing stood by before', () => {
      // r4 is out at work when it docks ('transit'); the fixture's 'emerging' is now inside the dock's silence.
      setRoster(roster(12).map((r) => (r.id === 'r4' ? { ...r, activity: 'transit' as const } : r)));
      startAudioBudget();
      expect(engineStandBy).toHaveBeenLastCalledWith([]);

      landOnDocked(DEFAULT_LOCALE_ID, 'r4');
      expect(engineStandBy).toHaveBeenLastCalledWith([]); // still swimming home (backlog 84)
      update('r4', { activity: 'offstage' }); // the work loop puts it in its station

      expect(engineStandBy).toHaveBeenLastCalledWith(['r4']);
      expect(engineSet).toHaveBeenLastCalledWith(ids12.filter((id) => id !== 'r4'));
    });

    it('undocking takes it off the list and admits it to the sounding set', () => {
      setRoster(roster(12));
      startAudioBudget();
      landOnDocked(DEFAULT_LOCALE_ID, 'r4');
      update('r4', { activity: 'offstage' }); // in its station (backlog 84)
      engineSet.mockClear();

      landOnActive(DEFAULT_LOCALE_ID, 'r4');

      expect(engineStandBy).toHaveBeenLastCalledWith([]);
      expect(engineSet).toHaveBeenCalledTimes(1);
      expect(engineSet.mock.lastCall?.[0]).toContain('r4');
      expect(sounding()).toContain('r4');
    });

    it('names a robot docked at boot, and every docked robot in roster order', () => {
      setRoster(roster(12).map((r, i) => (i % 3 === 0 ? { ...r, docking: DockingState.Docked, audioMode: 'mute' as const } : r)));
      startAudioBudget();

      expect(engineStandBy).toHaveBeenLastCalledWith(['r1', 'r4', 'r7', 'r10']);
    });

    it('a user mute and unmute go the same way', () => {
      setRoster(roster(12));
      startAudioBudget();

      update('r9', { audioMode: 'mute' });
      expect(engineStandBy).toHaveBeenLastCalledWith(['r9']);

      update('r9', { audioMode: 'none' });
      expect(engineStandBy).toHaveBeenLastCalledWith([]);
      expect(sounding()).toContain('r9');
    });

    it('with one robot soloed, the eleven others are not named', () => {
      setRoster(roster(12));
      startAudioBudget();

      update('r1', { audioMode: 'solo' });

      expect(sounding()).toEqual(['r1']);
      expect(engineStandBy).toHaveBeenLastCalledWith([]);
    });

    // The dock mutes on its own, not through audioMode, and a Solo beats it (Crawford, 2026-11-11).
    it('a Docked or Undocking robot with no mute set is named and never sounds', () => {
      setRoster(
        roster(12).map((r, i) =>
          i === 0
            ? { ...r, docking: DockingState.Docked, activity: 'offstage' as const }
            : i === 1
              ? { ...r, docking: DockingState.Undocking, activity: 'offstage' as const }
              : r,
        ),
      );
      startAudioBudget();

      expect(engineStandBy).toHaveBeenLastCalledWith(['r1', 'r2']);
      expect(sounding()).not.toContain('r1');
      expect(sounding()).not.toContain('r2');
    });

    it('a soloed robot in the station sounds alone; the other docked robots are named, the solo-silenced ones are not', () => {
      setRoster(roster(12).map((r, i) => (i < 3 ? { ...r, docking: DockingState.Docked, activity: 'offstage' as const } : r)));
      startAudioBudget();

      update('r2', { audioMode: 'solo' });

      expect(sounding()).toEqual(['r2']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['r1', 'r3']);
    });

    it('a Solo survives the dock cycle: the soloed robot sounds alone through landOnDocked and landOnActive', () => {
      setRoster(roster(12));
      startAudioBudget();
      update('r4', { audioMode: 'solo' });

      landOnDocked(DEFAULT_LOCALE_ID, 'r4');
      expect(sounding()).toEqual(['r4']);

      landOnActive(DEFAULT_LOCALE_ID, 'r4');
      expect(sounding()).toEqual(['r4']);
      expect(useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, 'r4')?.audioMode).toBe('solo');
    });

    it('a Mute survives the dock cycle: the muted robot stays named after it comes back out', () => {
      setRoster(roster(12));
      startAudioBudget();
      update('r4', { audioMode: 'mute' });

      landOnDocked(DEFAULT_LOCALE_ID, 'r4');
      landOnActive(DEFAULT_LOCALE_ID, 'r4');

      expect(engineStandBy).toHaveBeenLastCalledWith(['r4']);
      expect(sounding()).not.toContain('r4');
    });

    it('under a solo, a muted robot is still named and the solo-silenced ones are not', () => {
      setRoster(roster(12));
      startAudioBudget();

      update('r1', { audioMode: 'solo' });
      update('r5', { audioMode: 'mute' });

      expect(engineStandBy).toHaveBeenLastCalledWith(['r5']);
    });

    it('an unmuted robot with the set full stands by as a robot over the budget', () => {
      useAudioStore.setState({ robotLoad: 0.2 }); // 4 slots
      setRoster(roster(5));
      startAudioBudget();
      expect(engineStandBy).toHaveBeenLastCalledWith(['r5']);

      update('r2', { audioMode: 'mute' }); // r5 takes the free slot
      expect(sounding()).toEqual(['r1', 'r3', 'r4', 'r5']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['r2']);

      update('r2', { audioMode: 'none' }); // no slot: over the budget now, still standing by
      expect(sounding()).toEqual(['r1', 'r3', 'r4', 'r5']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['r2']);
    });

    it('stopAudioBudget stands every muted robot back (null)', () => {
      setRoster([...roster(5), makeRobot('m', { audioMode: 'mute' })]);
      startAudioBudget();

      stopAudioBudget();

      expect(engineSet).toHaveBeenLastCalledWith(null);
    });
  });

  // Backlog 84 (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.3): the battery lands a robot on Docked while it is still
  // swimming home; the dock's silence begins when it is in its station ('offstage'). The key reads one bit of activity.
  describe('a homebound Docked robot sounds until it is in its station (backlog 84)', () => {
    const homebound = (activity: Robot['activity']): Robot[] =>
      roster(12).map((r) => (r.id === 'r4' ? { ...r, docking: DockingState.Docked, activity } : r));

    it('a Docked robot that is returning or entering is in the sounding set and not stood by', () => {
      for (const activity of ['leaving', 'hiding'] as const) {
        stopAudioBudget();
        setRoster(homebound(activity));
        startAudioBudget();

        expect(sounding(), activity).toContain('r4');
        expect(engineStandBy, activity).toHaveBeenLastCalledWith([]);
      }
    });

    it('its charging write stands it by and takes it out of the sounding set', () => {
      setRoster(homebound('leaving'));
      startAudioBudget();
      update('r4', { activity: 'hiding' });
      expect(sounding()).toContain('r4');

      update('r4', { activity: 'offstage' });

      expect(engineStandBy).toHaveBeenLastCalledWith(['r4']);
      expect(sounding()).not.toContain('r4');
    });

    it('leaving the dock\'s silence recomputes too: past emerging, the robot sounds again', () => {
      setRoster(homebound('emerging'));
      startAudioBudget();
      expect(engineStandBy).toHaveBeenLastCalledWith(['r4']);

      update('r4', { activity: 'transit' });

      expect(engineStandBy).toHaveBeenLastCalledWith([]);
      expect(sounding()).toContain('r4');
    });

    it('a change of activity that is not in or out of the station does not re-evaluate (transit to working)', () => {
      setRoster(roster(12).map((r) => ({ ...r, activity: 'transit' as const })));
      startAudioBudget();
      vi.mocked(isRobotAudible).mockClear();
      engineSet.mockClear();
      engineStandBy.mockClear();

      update('r1', { activity: 'working' });
      update('r2', { activity: 'waiting' });
      update('r1', { activity: 'leaving' });

      expect(isRobotAudible).not.toHaveBeenCalled();
      expect(engineSet).not.toHaveBeenCalled();
      expect(engineStandBy).not.toHaveBeenCalled();
    });
  });

  // Roadmap 107 (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.7): the dock's silence covers the slide out, so the key's bit is
  // "offstage or emerging" and the move between the two recomputes nothing.
  describe("the dock's silence covers the slide out (roadmap 107)", () => {
    const undocking = (activity: Robot['activity']): Robot[] =>
      roster(12).map((r) => (r.id === 'r4' ? { ...r, docking: DockingState.Undocking, activity } : r));

    it('an Undocking robot that is emerging is stood by and out of the sounding set', () => {
      setRoster(undocking('emerging'));
      startAudioBudget();

      expect(engineStandBy).toHaveBeenLastCalledWith(['r4']);
      expect(sounding()).not.toContain('r4');
    });

    it('a soloed Undocking robot that is emerging sounds alone', () => {
      setRoster(undocking('emerging').map((r) => (r.id === 'r4' ? { ...r, audioMode: 'solo' as const } : r)));
      startAudioBudget();

      expect(sounding()).toEqual(['r4']);
    });

    it('the move offstage to emerging does not re-evaluate', () => {
      setRoster(undocking('offstage'));
      startAudioBudget();
      vi.mocked(isRobotAudible).mockClear();
      engineSet.mockClear();
      engineStandBy.mockClear();

      update('r4', { activity: 'emerging' });

      expect(isRobotAudible).not.toHaveBeenCalled();
      expect(engineSet).not.toHaveBeenCalled();
      expect(engineStandBy).not.toHaveBeenCalled();
    });

    it('the move hiding to offstage does re-evaluate', () => {
      setRoster(roster(12).map((r) => (r.id === 'r4' ? { ...r, docking: DockingState.Docked, activity: 'hiding' as const } : r)));
      startAudioBudget();
      vi.mocked(isRobotAudible).mockClear();
      engineStandBy.mockClear();

      update('r4', { activity: 'offstage' });

      expect(isRobotAudible).toHaveBeenCalled();
      expect(engineStandBy).toHaveBeenLastCalledWith(['r4']);
    });
  });

  // docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.3–§1.4 (Task 4): the live Highlight set is the highlighted robots in the
  // sounding set, pushed to the engine before the sounding set and only when it changes.
  describe('the live Highlight set', () => {
    const lastHighlight = (): unknown => engineHighlight.mock.calls.at(-1)?.[0];

    it('pushes a highlighted robot that is out and sounding', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' }), makeRobot('b')]);
      startAudioBudget();

      expect(lastHighlight()).toEqual(['h']);
    });

    it('pushes every live Highlight, in sounding order', () => {
      setRoster([makeRobot('h1', { audioMode: 'highlight' }), makeRobot('a'), makeRobot('h2', { audioMode: 'highlight' })]);
      startAudioBudget();

      expect(lastHighlight()).toEqual(['h1', 'h2']);
    });

    it('does not push a highlighted robot in its station', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight', docking: DockingState.Docked, activity: 'offstage' })]);
      startAudioBudget();

      expect(lastHighlight()).toEqual([]);
    });

    it('drops a Highlight whose robot docks, and pushes it again when it comes back out', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();

      update('h', { docking: DockingState.Docked, activity: 'offstage' });
      expect(lastHighlight()).toEqual([]);

      update('h', { docking: DockingState.Active });
      expect(lastHighlight()).toEqual(['h']);
    });

    it('does not push a Highlight silenced by another robot\'s Solo', () => {
      setRoster([makeRobot('s', { audioMode: 'solo' }), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();

      expect(lastHighlight()).toEqual([]);
    });

    it('releases the Highlight when a Solo starts, and restores it when the Solo lifts', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();

      update('a', { audioMode: 'solo' });
      expect(lastHighlight()).toEqual([]);

      update('a', { audioMode: 'none' });
      expect(lastHighlight()).toEqual(['h']);
    });

    it('does not push a highlighted robot that stands by when every slot holds a Highlight', () => {
      useAudioStore.setState({ robotLoad: 0.2 }); // 4 slots
      setRoster(['h1', 'h2', 'h3', 'h4', 'h5'].map((id) => makeRobot(id, { audioMode: 'highlight' })));
      startAudioBudget();

      expect(lastHighlight()).toEqual(['h1', 'h2', 'h3', 'h4']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['h5']);
    });

    it('on a Light tier, a Highlight on a standing-by robot admits it, pushes it, and the newest Auto stands by', () => {
      useAudioStore.setState({ robotLoad: 0.2 }); // 4 slots
      setRoster(roster(6));
      startAudioBudget();
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);

      update('r6', { audioMode: 'highlight' });

      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r6']);
      expect(lastHighlight()).toEqual(['r6']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['r4', 'r5']);
    });

    it('at the floor (2 slots), a Highlight still takes the newest Auto slot', () => {
      useAudioStore.setState({ robotLoad: 0 });
      setRoster(roster(4));
      startAudioBudget();
      expect(sounding()).toEqual(['r1', 'r2']);

      update('r4', { audioMode: 'highlight' });

      expect(sounding()).toEqual(['r1', 'r4']);
      expect(lastHighlight()).toEqual(['r4']);
    });

    it('pushes the Highlight before the sounding set in the same reconcile', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();
      engineHighlight.mockClear();
      engineSet.mockClear();

      update('r6', { audioMode: 'highlight' });

      expect(engineHighlight).toHaveBeenCalledTimes(1);
      expect(engineSet).toHaveBeenCalledTimes(1);
      expect(engineHighlight.mock.invocationCallOrder[0]).toBeLessThan(engineSet.mock.invocationCallOrder[0]);
    });

    it('does not push an unchanged set: a dial nudge or an unrelated roster change writes nothing', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();
      engineHighlight.mockClear();

      useAudioStore.getState().setRobotLoad(0.9);
      update('a', { audioMode: 'mute' });
      setRoster([makeRobot('a', { audioMode: 'mute' }), makeRobot('h', { audioMode: 'highlight' }), makeRobot('c')]);

      expect(engineHighlight).not.toHaveBeenCalled();
    });

    it('pushes the empty set when the Highlight is removed', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();

      update('h', { audioMode: 'none' });

      expect(lastHighlight()).toEqual([]);
    });

    it('stopAudioBudget pushes the empty set, before it lifts the sounding set', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();
      engineHighlight.mockClear();
      engineSet.mockClear();

      stopAudioBudget();

      expect(engineHighlight.mock.calls).toEqual([[[]]]);
      expect(engineHighlight.mock.invocationCallOrder[0]).toBeLessThan(engineSet.mock.invocationCallOrder[0]);
    });

    it('a restart after a stop pushes the live set again (the forced reconcile)', () => {
      setRoster([makeRobot('a'), makeRobot('h', { audioMode: 'highlight' })]);
      startAudioBudget();
      stopAudioBudget();
      engineHighlight.mockClear();

      startAudioBudget();

      expect(engineHighlight.mock.calls).toEqual([[['h']]]);
    });
  });

  // HOW_BUSY Task 30b (docs/specs/HOW_BUSY.md §1.12, Q5, A22): the system reads the active locale's laid section and
  // admits the robots of its group in front before the rest; its signature carries their ids, so the tick that lays a
  // new section reconciles even when no robot's docking changes.
  describe('the group in front is admitted first (HOW_BUSY Task 30b)', () => {
    /** A section of 32 bars from measure 0 with `groups` out for all of it, the group in front first; none is a gap. */
    const sectionOf = (...groups: string[][]): SongState => ({
      songIndex: 0,
      section: { index: 0, start: 0, bars: 32, hold: 2, map: [50, 50], take: 1, groups: groups.map((ids) => ({ ids, from: 0, to: 31, weight: 1 })), singers: [] },
    });
    const setWorld = (robots: Robot[], song?: SongState): void =>
      useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots, ...(song ? { song } : {}) } } });
    const setSong = (song: SongState): void => useLocaleStore.getState().setLocaleData(DEFAULT_LOCALE_ID, { song });
    const HOME = { docking: DockingState.Docked, activity: 'offstage' as const };

    beforeEach(() => {
      useAudioStore.setState({ robotLoad: 0.2 }); // 4 slots
    });

    it("a group in front of three arriving on a section's first bar sounds, and three of a group of four that stays out behind stand by", () => {
      const behind = ['b1', 'b2', 'b3', 'b4'];
      const front = ['f1', 'f2', 'f3'];
      setWorld([...behind.map((id) => makeRobot(id)), ...front.map((id) => makeRobot(id, HOME))], sectionOf(behind));
      startAudioBudget();
      expect(sounding()).toEqual(behind);

      // The bar line as the tick writes it: the new section, then the group in front landing Active and leaving its
      // stations, one robot at a time.
      setSong(sectionOf(front, behind));
      for (const id of front) update(id, { docking: DockingState.Active, activity: 'emerging' });

      expect(sounding()).toEqual(['b1', ...front]);
      expect(engineStandBy).toHaveBeenLastCalledWith(['b2', 'b3', 'b4']);
    });

    it('a new section with the same robots out and a new group in front reconciles, though no docking changes', () => {
      const a = ['a1', 'a2', 'a3'];
      const b = ['b1', 'b2', 'b3'];
      setWorld([...a, ...b].map((id) => makeRobot(id)), sectionOf(a, b));
      startAudioBudget();
      expect(sounding()).toEqual([...a, 'b1']);

      setSong(sectionOf(b, a));

      expect(sounding()).toEqual(['a1', ...b]);
      expect(engineStandBy).toHaveBeenLastCalledWith(['a2', 'a3']);
    });

    it('a Highlight keeps its slot over the group in front, and a Solo still silences the group in front', () => {
      const front = ['f1', 'f2', 'f3', 'f4'];
      setWorld([makeRobot('h', { audioMode: 'highlight' }), makeRobot('a'), ...front.map((id) => makeRobot(id))], sectionOf(front, ['h', 'a']));
      startAudioBudget();
      expect(sounding()).toEqual(['h', 'f1', 'f2', 'f3']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['a', 'f4']);

      update('a', { audioMode: 'solo' });

      expect(sounding()).toEqual(['a']);
    });

    it("with no song, or in a gap, nobody is in front: the order is today's", () => {
      setWorld(roster(6));
      startAudioBudget();
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);

      setSong(sectionOf());

      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);
    });

    it('a write that changes no front id does not reconcile: a battery tick, or a new section with the same group in front', () => {
      setWorld(['f1', 'f2', 'b1'].map((id) => makeRobot(id)), sectionOf(['f1', 'f2'], ['b1']));
      startAudioBudget();
      vi.mocked(isRobotAudible).mockClear();
      engineSet.mockClear();

      update('f1', { batteryLevel: 60 });
      setSong({ songIndex: 0, section: { ...sectionOf(['f1', 'f2'], ['b1']).section, index: 1, start: 32 } });
      setSong({ songIndex: 1, section: sectionOf(['f1', 'f2']).section });

      expect(isRobotAudible).not.toHaveBeenCalled();
      expect(engineSet).not.toHaveBeenCalled();
    });
  });

  // THE_SINGER Task 54 (spec §1.16, Open Question 22): the laid section's singers rank over the group in front, the
  // one that sings first; the signature carries them, so the tick that lays a new section reconciles on them alone.
  describe("the singers are admitted before the group in front (THE_SINGER Task 54)", () => {
    /** A section of 32 bars from measure 0: `front` out as the group in front and `singers` laid beside it, the one at
     *  `tune` singing the tune. */
    const sectionWith = (front: string[], singers: string[], tune: string | null): SongState => ({
      songIndex: 0,
      section: {
        index: 0,
        start: 0,
        bars: 32,
        hold: 2,
        map: [50, 50],
        take: 1,
        groups: front.length > 0 ? [{ ids: front, from: 0, to: 31, weight: 1 }] : [],
        singers: singers.map((id) => ({ id, cast: 'main' as const, from: 0, to: 31, ...(id === tune ? { sings: true as const } : {}) })),
      },
    });
    const setWorld = (robots: Robot[], song?: SongState): void =>
      useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots, ...(song ? { song } : {}) } } });
    const setSong = (song: SongState): void => useLocaleStore.getState().setLocaleData(DEFAULT_LOCALE_ID, { song });
    const HOME = { docking: DockingState.Docked, activity: 'offstage' as const };

    beforeEach(() => {
      useAudioStore.setState({ robotLoad: 0.2 }); // 4 slots
    });

    it("with four allowed, the tune's singer is admitted first, then the other singers out, then the group in front", () => {
      const front = ['f1', 'f2', 'f3', 'f4'];
      // The singers sit last in the roster, so arrival order alone would leave them out.
      setWorld([...front, 'x', 'y'].map((id) => makeRobot(id)), sectionWith(front, ['x', 'y'], 'y'));

      startAudioBudget();

      expect(sounding()).toEqual(['y', 'x', 'f1', 'f2']);
      expect(engineStandBy).toHaveBeenLastCalledWith(['f3', 'f4']);
    });

    it('a tune\'s singer arriving when four sound takes the newest Auto robot\'s place on that measure', () => {
      const auto = ['a1', 'a2', 'a3', 'a4'];
      setWorld([...auto.map((id) => makeRobot(id)), makeRobot('t', HOME)], sectionWith([], ['t'], 't'));
      startAudioBudget();
      expect(sounding()).toEqual(auto);

      update('t', { docking: DockingState.Active, activity: 'emerging' });

      expect(sounding()).toEqual(['a1', 'a2', 'a3', 't']);
    });

    it('Solo and Highlight still come before all three', () => {
      const front = ['f1', 'f2'];
      setWorld(
        [makeRobot('h', { audioMode: 'highlight' }), ...front.map((id) => makeRobot(id)), makeRobot('x'), makeRobot('t')],
        sectionWith(front, ['x', 't'], 't'),
      );
      startAudioBudget();
      expect(sounding()).toEqual(['h', 't', 'x', 'f1']);

      update('f1', { audioMode: 'solo' });

      expect(sounding()).toEqual(['f1']);
    });

    it('a singer that is not out stands by, and does not take a slot from one that is', () => {
      setWorld([makeRobot('a1'), makeRobot('a2'), makeRobot('t', HOME)], sectionWith([], ['t'], 't'));

      startAudioBudget();

      expect(sounding()).toEqual(['a1', 'a2']);
    });

    it('with no singer laid, the front rank is the group in front, as today', () => {
      const front = ['f1', 'f2'];
      setWorld([...['a1', 'a2', 'a3'].map((id) => makeRobot(id)), ...front.map((id) => makeRobot(id))], sectionWith(front, [], null));

      startAudioBudget();

      expect(sounding()).toEqual(['f1', 'f2', 'a1', 'a2']);
    });

    it('a new section with the same group in front and a new singer reconciles, though no docking changes', () => {
      const front = ['f1', 'f2'];
      setWorld([...front, 'a1', 'a2', 'x'].map((id) => makeRobot(id)), sectionWith(front, [], null));
      startAudioBudget();
      expect(sounding()).toEqual(['f1', 'f2', 'a1', 'a2']);

      setSong(sectionWith(front, ['x'], 'x'));

      expect(sounding()).toEqual(['f1', 'f2', 'a1', 'x']);
    });

    it('a write that changes no singer id does not reconcile', () => {
      setWorld(['f1', 'x'].map((id) => makeRobot(id)), sectionWith(['f1'], ['x'], 'x'));
      startAudioBudget();
      vi.mocked(isRobotAudible).mockClear();
      engineSet.mockClear();

      update('x', { batteryLevel: 60 });
      setSong({ songIndex: 0, section: { ...sectionWith(['f1'], ['x'], 'x').section, index: 1, start: 32 } });

      expect(isRobotAudible).not.toHaveBeenCalled();
      expect(engineSet).not.toHaveBeenCalled();
    });
  });

  describe('lifecycle of the system itself', () => {
    it('is idempotent to start twice: one roster change is handled once', () => {
      setRoster(roster(2));
      startAudioBudget();
      startAudioBudget();
      engineSet.mockClear();

      setRoster(roster(3));

      expect(engineSet).toHaveBeenCalledTimes(1);
    });

    it('stopAudioBudget unsubscribes everything and releases the restrictions', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();
      expect(sounding()).toHaveLength(4);

      stopAudioBudget();

      expect(sounding()).toEqual([]);
      expect(engineSet).toHaveBeenLastCalledWith(null);
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(MAX_POLYPHONY);
      engineSet.mockClear();
      enginePoly.mockClear();
      setRoster(roster(8)); // roster change after stop
      useAudioStore.getState().setRobotLoad(0.5); // dial change after stop
      expect(engineSet).not.toHaveBeenCalled();
      expect(enginePoly).not.toHaveBeenCalled();
      expect(sounding()).toEqual([]);
    });

    it('is harmless to stop when never started, or twice', () => {
      expect(() => {
        stopAudioBudget();
        stopAudioBudget();
      }).not.toThrow();
    });

    it('can be started again after a stop', () => {
      setRoster(roster(2));
      startAudioBudget();
      stopAudioBudget();
      startAudioBudget();

      expect(sounding()).toEqual(['r1', 'r2']);
      setRoster(roster(3));
      expect(sounding()).toEqual(['r1', 'r2', 'r3']);
    });

    it('is not torn down by a power cycle: AudioEngine.killAll() leaves the set and the ceiling alone', () => {
      useAudioStore.setState({ robotLoad: 0.2 });
      setRoster(roster(6));
      startAudioBudget();
      const before = sounding();

      AudioEngine.killAll();

      expect(sounding()).toBe(before);
      expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(8);
      setRoster(roster(7)); // and it keeps reacting afterwards
      expect(sounding()).toEqual(['r1', 'r2', 'r3', 'r4']);
    });
  });

  // docs/tasks/LFO_BANK.md Task 4/10: the dial also drives the LFO tiers — drift on/off, the filter
  // (LPF/HPF) link flag the bank engine now owns directly, and the held-off state the UI greys out from.
  // Real bank engine, spied call-through: nothing here connects an LFO, so no Tone context is needed.
  describe('LFO tiers', () => {
    const setDrift = vi.spyOn(lfoEngine, 'setDriftEnabled');
    const setFilterLinksEnabled = vi.spyOn(lfoEngine, 'setFilterLinksEnabled');
    const setBusFilterLinksEnabled = vi.spyOn(lfoEngine, 'setBusFilterLinksEnabled');
    const store = () => useAudioStore.getState();

    it('at boot on Light: filter LFOs and drift both off, before anything can connect (?fxLoad=light)', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();

      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(false);
      expect(setDrift).toHaveBeenLastCalledWith(false);
      expect(store().filterLinksHeldOff).toBe(true);
    });

    it('at Full: filter LFOs and drift both unrestricted', () => {
      startAudioBudget();

      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(true);
      expect(setDrift).toHaveBeenLastCalledWith(true);
      expect(store().driftHeldOff).toBe(false);
      expect(store().filterLinksHeldOff).toBe(false);
    });

    it('Full → Standard turns off drift only, leaving filter LFOs unrestricted (LOAD_FILTER_LFOS_MIN sits below Standard)', () => {
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setEffectsLoad(0.6); // Standard: drift off, filter LFOs still on

      expect(setDrift).toHaveBeenLastCalledWith(false);
      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(true);
      expect(store().filterLinksHeldOff).toBe(false);
    });

    it('Standard → Light turns off filter LFOs too and marks them held off', () => {
      useAudioStore.setState({ effectsLoad: 0.6 });
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setEffectsLoad(0.2); // Light

      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(false);
      expect(store().filterLinksHeldOff).toBe(true);
    });

    it('moving the dial across each threshold flips exactly that tier', () => {
      startAudioBudget();
      const set = (load: number) => useAudioStore.getState().setEffectsLoad(load);

      set(0.6); // Standard
      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(true);
      expect(setDrift).toHaveBeenLastCalledWith(false);

      set(0.39); // just under the filter threshold
      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(false);

      set(0.79); // just under the drift threshold
      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(true);
      expect(setDrift).toHaveBeenLastCalledWith(false);

      set(0.8);
      expect(setDrift).toHaveBeenLastCalledWith(true);
    });

    it('sets drift, then the filter flag — in that order — on every tier change', () => {
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setEffectsLoad(0.2);

      const order = (fn: { mock: { invocationCallOrder: number[] } }) => fn.mock.invocationCallOrder[0];
      expect(setDrift).toHaveBeenCalled();
      expect(setFilterLinksEnabled).toHaveBeenCalled();
      expect(order(setDrift)).toBeLessThan(order(setFilterLinksEnabled));
    });

    it('does not re-run the tiers for a dial change that leaves every tier limit where it was (Standard → Standard)', () => {
      useAudioStore.setState({ effectsLoad: 0.5 });
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setEffectsLoad(0.51); // same filter/drift state
      useAudioStore.getState().setEffectsLoad(0.52);

      expect(setDrift).not.toHaveBeenCalled();
      expect(setFilterLinksEnabled).not.toHaveBeenCalled();
    });

    it('does not re-run the tiers for roster churn (only the dial changes them)', () => {
      setRoster(roster(4));
      startAudioBudget();
      vi.clearAllMocks();

      update('r1', { audioMode: 'mute' });
      update('r1', { audioMode: 'none' });

      expect(setDrift).not.toHaveBeenCalled();
      expect(setFilterLinksEnabled).not.toHaveBeenCalled();
    });

    it('does not re-run the tiers when robotLoad changes — only effectsLoad drives them', () => {
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setRobotLoad(0.2);

      expect(setDrift).not.toHaveBeenCalled();
      expect(setFilterLinksEnabled).not.toHaveBeenCalled();
    });

    it('marks drift held off exactly while the dial keeps it off, writing the flag only on a real change', () => {
      startAudioBudget();
      // Count real value transitions. (The system sets driftHeldOff from inside the effectsLoad notification, so Zustand hands an
      // outside observer the same change twice — once with the nested `prev`, once with the outer one — hence tracking the last value seen.)
      let writes = 0;
      let last = store().driftHeldOff;
      const unsubscribe = useAudioStore.subscribe((state) => {
        if (state.driftHeldOff !== last) {
          writes++;
          last = state.driftHeldOff;
        }
      });

      for (let percent = 100; percent >= 0; percent--) useAudioStore.getState().setEffectsLoad(percent / 100);
      expect(store().driftHeldOff).toBe(true);
      expect(writes).toBe(1);

      for (let percent = 0; percent <= 100; percent++) useAudioStore.getState().setEffectsLoad(percent / 100);
      expect(store().driftHeldOff).toBe(false);
      expect(writes).toBe(2);
      unsubscribe();
    });

    it('marks filter links held off exactly while the dial keeps them off, writing the flag only on a real change', () => {
      startAudioBudget();
      let writes = 0;
      let last = store().filterLinksHeldOff;
      const unsubscribe = useAudioStore.subscribe((state) => {
        if (state.filterLinksHeldOff !== last) {
          writes++;
          last = state.filterLinksHeldOff;
        }
      });

      for (let percent = 100; percent >= 0; percent--) useAudioStore.getState().setEffectsLoad(percent / 100);
      expect(store().filterLinksHeldOff).toBe(true);
      expect(writes).toBe(1);

      for (let percent = 0; percent <= 100; percent++) useAudioStore.getState().setEffectsLoad(percent / 100);
      expect(store().filterLinksHeldOff).toBe(false);
      expect(writes).toBe(2);
      unsubscribe();
    });

    // Robot Articulation T14b: each robot's own bus-filter cutoff link has its own tier, LOAD_BUS_FILTER_LFOS_MIN
    // (0.8), on top of the global filter tier. Standard holds it off while the global filter links still run.
    describe('the robot bus-filter tier (LOAD_BUS_FILTER_LFOS_MIN)', () => {
      it('at boot on Light: bus links off and marked held off, before anything can connect', () => {
        useAudioStore.setState({ effectsLoad: 0.2 });
        startAudioBudget();

        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(false);
        expect(store().busFilterLinksHeldOff).toBe(true);
      });

      it('at boot on Standard: bus links off and held off while the global filter links are on', () => {
        useAudioStore.setState({ effectsLoad: 0.6 });
        startAudioBudget();

        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(false);
        expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(true);
        expect(store().busFilterLinksHeldOff).toBe(true);
        expect(store().filterLinksHeldOff).toBe(false);
      });

      it('at Full: bus links unrestricted and not held off', () => {
        startAudioBudget();

        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(true);
        expect(store().busFilterLinksHeldOff).toBe(false);
      });

      it('Full → Standard holds the bus links off and leaves the global filter links on; Standard → Full lets them back', () => {
        startAudioBudget();
        vi.clearAllMocks();

        useAudioStore.getState().setEffectsLoad(0.6);
        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(false);
        expect(store().busFilterLinksHeldOff).toBe(true);
        expect(store().filterLinksHeldOff).toBe(false);

        useAudioStore.getState().setEffectsLoad(1);
        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(true);
        expect(store().busFilterLinksHeldOff).toBe(false);
      });

      it('flips exactly at the threshold: 0.79 is held off, 0.8 is running', () => {
        startAudioBudget();
        const set = (load: number) => useAudioStore.getState().setEffectsLoad(load);

        set(0.79);
        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(false);
        expect(store().busFilterLinksHeldOff).toBe(true);

        set(0.8);
        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(true);
        expect(store().busFilterLinksHeldOff).toBe(false);
      });

      it('is held off for the whole range below the threshold, including below the global filter threshold', () => {
        startAudioBudget();
        for (const load of [0, 0.2, 0.39, 0.4, 0.6, 0.79]) {
          useAudioStore.getState().setEffectsLoad(load);
          expect(store().busFilterLinksHeldOff, `${load}`).toBe(true);
        }
      });

      it('sets drift, then the filter flag, then the bus flag — in that order — on a tier change', () => {
        startAudioBudget();
        vi.clearAllMocks();

        useAudioStore.getState().setEffectsLoad(0.2);

        const order = (fn: { mock: { invocationCallOrder: number[] } }) => fn.mock.invocationCallOrder[0];
        expect(setBusFilterLinksEnabled).toHaveBeenCalled();
        expect(order(setFilterLinksEnabled)).toBeLessThan(order(setBusFilterLinksEnabled));
      });

      it('does not re-run for a dial change that leaves the bus tier where it was (inside Standard, or inside Full)', () => {
        useAudioStore.setState({ effectsLoad: 0.5 });
        startAudioBudget();
        vi.clearAllMocks();

        useAudioStore.getState().setEffectsLoad(0.55);
        useAudioStore.getState().setEffectsLoad(0.79);
        expect(setBusFilterLinksEnabled).not.toHaveBeenCalled();

        useAudioStore.getState().setEffectsLoad(0.9);
        vi.clearAllMocks();
        useAudioStore.getState().setEffectsLoad(0.95);
        expect(setBusFilterLinksEnabled).not.toHaveBeenCalled();
      });

      it('does not re-run for roster churn or for a robotLoad change', () => {
        setRoster(roster(4));
        startAudioBudget();
        vi.clearAllMocks();

        update('r1', { audioMode: 'mute' });
        update('r1', { audioMode: 'none' });
        useAudioStore.getState().setRobotLoad(0.2);

        expect(setBusFilterLinksEnabled).not.toHaveBeenCalled();
      });

      it('writes the held-off flag only on a real change across a full sweep of the dial', () => {
        startAudioBudget();
        let writes = 0;
        let last = store().busFilterLinksHeldOff;
        const unsubscribe = useAudioStore.subscribe((state) => {
          if (state.busFilterLinksHeldOff !== last) {
            writes++;
            last = state.busFilterLinksHeldOff;
          }
        });

        for (let percent = 100; percent >= 0; percent--) useAudioStore.getState().setEffectsLoad(percent / 100);
        expect(store().busFilterLinksHeldOff).toBe(true);
        expect(writes).toBe(1);

        for (let percent = 0; percent <= 100; percent++) useAudioStore.getState().setEffectsLoad(percent / 100);
        expect(store().busFilterLinksHeldOff).toBe(false);
        expect(writes).toBe(2);
        unsubscribe();
      });

      it('re-runs the tiers when only the bus threshold is crossed (a bus threshold apart from drift and the filter tier)', async () => {
        vi.resetModules();
        vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), LOAD_BUS_FILTER_LFOS_MIN: 0.9 }));
        try {
          const system = await import('./audioBudgetSystem');
          const { lfoEngine: freshLfoEngine } = await import('../engine/lfoEngine');
          const { useAudioStore: freshStore } = await import('../stores/audioStore');
          const freshSpy = vi.spyOn(freshLfoEngine, 'setBusFilterLinksEnabled');
          freshStore.setState({ robotLoad: 1, effectsLoad: 0.85 });
          system.startAudioBudget();
          expect(freshSpy).toHaveBeenLastCalledWith(false);
          expect(freshStore.getState().busFilterLinksHeldOff).toBe(true);
          freshSpy.mockClear();

          freshStore.getState().setEffectsLoad(0.95); // drift and the filter tier stay on; only the bus threshold is crossed

          expect(freshSpy).toHaveBeenLastCalledWith(true);
          expect(freshStore.getState().busFilterLinksHeldOff).toBe(false);
          system.stopAudioBudget();
        } finally {
          vi.doUnmock('../constants');
          vi.resetModules();
        }
      });

      it('stopAudioBudget lifts the bus tier: links reconnected and the held-off state cleared', () => {
        useAudioStore.setState({ effectsLoad: 0.6 });
        startAudioBudget();
        expect(store().busFilterLinksHeldOff).toBe(true);
        vi.clearAllMocks();

        stopAudioBudget();

        expect(setBusFilterLinksEnabled).toHaveBeenLastCalledWith(true);
        expect(store().busFilterLinksHeldOff).toBe(false);
      });
    });

    it('stopAudioBudget lifts every tier: drift back on, every suspended filter link reconnected, held-off state cleared', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      expect(store().driftHeldOff).toBe(true);
      expect(store().filterLinksHeldOff).toBe(true);
      vi.clearAllMocks();

      stopAudioBudget();

      expect(setDrift).toHaveBeenLastCalledWith(true);
      expect(setFilterLinksEnabled).toHaveBeenLastCalledWith(true);
      expect(store().filterLinksHeldOff).toBe(false);
      expect(store().driftHeldOff).toBe(false);
    });
  });

  describe('the Reverb tier (Light tier standing cost T19)', () => {
    const engineReverb = vi.spyOn(AudioEngine, 'setReverbHeldOff');
    const store = () => useAudioStore.getState();

    it('at boot on Light pushes held off once, the engine before the store', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      let engineCallsAtStoreWrite = -1;
      const unsubscribe = useAudioStore.subscribe((state, prev) => {
        if (state.reverbHeldOff !== prev.reverbHeldOff) engineCallsAtStoreWrite = engineReverb.mock.calls.length;
      });
      startAudioBudget();
      unsubscribe();
      expect(engineReverb.mock.calls).toEqual([[true]]);
      expect(store().reverbHeldOff).toBe(true);
      expect(engineCallsAtStoreWrite).toBe(1);
    });

    it('at Full the Reverb runs; crossing 0.4 pushes once each way; a nudge inside pushes nothing', () => {
      startAudioBudget();
      expect(engineReverb).toHaveBeenLastCalledWith(false);
      expect(store().reverbHeldOff).toBe(false);
      vi.clearAllMocks();
      useAudioStore.getState().setEffectsLoad(0.39);
      useAudioStore.getState().setEffectsLoad(0.3);
      expect(engineReverb.mock.calls).toEqual([[true]]);
      expect(store().reverbHeldOff).toBe(true);
      useAudioStore.getState().setEffectsLoad(0.4);
      expect(engineReverb.mock.calls).toEqual([[true], [false]]);
      expect(store().reverbHeldOff).toBe(false);
    });

    it('stopAudioBudget lifts it on both sides', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      vi.clearAllMocks();
      stopAudioBudget();
      expect(engineReverb.mock.calls).toEqual([[false]]);
      expect(store().reverbHeldOff).toBe(false);
    });

    it('follows its own threshold, not the effects tier it shares 0.4 with today', async () => {
      vi.resetModules();
      vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), LOAD_REVERB_MIN: 0.5 }));
      try {
        const system = await import('./audioBudgetSystem');
        const { AudioEngine: engine } = await import('../engine/AudioEngine');
        const { useAudioStore: freshStore } = await import('../stores/audioStore');
        const pushed = vi.spyOn(engine, 'setReverbHeldOff');
        freshStore.setState({ effectsLoad: 0.45 });
        system.startAudioBudget();
        expect(pushed).toHaveBeenLastCalledWith(true);
        expect(freshStore.getState().effectsHeldOff).toBe(false);
        pushed.mockClear();
        freshStore.getState().setEffectsLoad(0.5);
        expect(pushed.mock.calls).toEqual([[false]]);
        expect(freshStore.getState().reverbHeldOff).toBe(false);
        system.stopAudioBudget();
      } finally {
        vi.doUnmock('../constants');
        vi.resetModules();
      }
    });
  });

  describe('the effects tier (Light tier standing cost T11, H1)', () => {
    const engineFx = vi.spyOn(AudioEngine, 'setEffectsHeldOff');
    const store = () => useAudioStore.getState();

    it('at boot on Light pushes held off once, the engine before the store', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      let engineCallsAtStoreWrite = -1;
      const unsubscribe = useAudioStore.subscribe((state, prev) => {
        if (state.effectsHeldOff !== prev.effectsHeldOff) engineCallsAtStoreWrite = engineFx.mock.calls.length;
      });
      startAudioBudget();
      unsubscribe();

      expect(engineFx.mock.calls).toEqual([[true]]);
      expect(store().effectsHeldOff).toBe(true);
      expect(engineCallsAtStoreWrite).toBe(1);
    });

    it('at Standard and Full the effects run', () => {
      useAudioStore.setState({ effectsLoad: 0.6 });
      startAudioBudget();
      expect(engineFx).toHaveBeenLastCalledWith(false);
      expect(store().effectsHeldOff).toBe(false);
      stopAudioBudget();
      useAudioStore.setState({ effectsLoad: 1 });
      vi.clearAllMocks();
      startAudioBudget();
      expect(engineFx).toHaveBeenLastCalledWith(false);
      expect(store().effectsHeldOff).toBe(false);
    });

    it('a nudge inside the tier pushes nothing', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setEffectsLoad(0.25);
      useAudioStore.getState().setEffectsLoad(0.1);

      expect(engineFx).not.toHaveBeenCalled();
      expect(store().effectsHeldOff).toBe(true);
    });

    it('crossing 0.4 up pushes the lift once, and back down the hold-off once', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setEffectsLoad(0.39);
      useAudioStore.getState().setEffectsLoad(0.4);
      useAudioStore.getState().setEffectsLoad(0.45);
      expect(engineFx.mock.calls).toEqual([[false]]);
      expect(store().effectsHeldOff).toBe(false);

      useAudioStore.getState().setEffectsLoad(0.39);
      expect(engineFx.mock.calls).toEqual([[false], [true]]);
      expect(store().effectsHeldOff).toBe(true);
    });

    it('Robot Load changes and roster churn never touch it', () => {
      setRoster(roster(4));
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      vi.clearAllMocks();

      useAudioStore.getState().setRobotLoad(1);
      useAudioStore.getState().setRobotLoad(0.2);
      update('r1', { audioMode: 'mute' });

      expect(engineFx).not.toHaveBeenCalled();
      expect(store().effectsHeldOff).toBe(true);
    });

    it('stopAudioBudget lifts it on both sides', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      vi.clearAllMocks();

      stopAudioBudget();

      expect(engineFx.mock.calls).toEqual([[false]]);
      expect(store().effectsHeldOff).toBe(false);
    });

    it('follows its own threshold, not the filter tier it shares 0.4 with today', async () => {
      vi.resetModules();
      vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), LOAD_EFFECTS_MIN: 0.5 }));
      try {
        const system = await import('./audioBudgetSystem');
        const { AudioEngine: engine } = await import('../engine/AudioEngine');
        const { useAudioStore: freshStore } = await import('../stores/audioStore');
        const pushed = vi.spyOn(engine, 'setEffectsHeldOff');
        freshStore.setState({ effectsLoad: 0.45 });
        system.startAudioBudget();
        expect(pushed).toHaveBeenLastCalledWith(true);
        pushed.mockClear();

        freshStore.getState().setEffectsLoad(0.5);

        expect(pushed.mock.calls).toEqual([[false]]);
        expect(freshStore.getState().effectsHeldOff).toBe(false);
        system.stopAudioBudget();
      } finally {
        vi.doUnmock('../constants');
        vi.resetModules();
      }
    });

    it('a restart (force) pushes it again even though nothing changed', () => {
      useAudioStore.setState({ effectsLoad: 0.2 });
      startAudioBudget();
      stopAudioBudget();
      vi.clearAllMocks();

      startAudioBudget();

      expect(engineFx.mock.calls).toEqual([[true]]);
      expect(store().effectsHeldOff).toBe(true);
    });
  });

  // Decision H: the chosen preset is mirrored into the URL (replaceState, other params kept) so a reload keeps it.
  describe('URL mirror', () => {
    const originalMatchMedia = window.matchMedia;
    const setUrl = (search: string, hash = '') => window.history.replaceState({}, '', `/trace-atlas/${search}${hash}`);
    const phone = () => {
      window.matchMedia = vi.fn((q: string) => ({ matches: q === '(pointer: coarse)' })) as unknown as typeof window.matchMedia;
    };

    beforeEach(() => {
      setUrl('');
    });

    afterEach(() => {
      window.history.replaceState({}, '', '/');
      window.matchMedia = originalMatchMedia;
    });

    it('writes ?load= when robotLoad changes, leaving seed, x, y, debug and latency intact', () => {
      setUrl('?debug&seed=bravo&x=-150&y=90&latency=playback');
      startAudioBudget();

      useAudioStore.getState().setRobotLoad(0.2);

      expect(window.location.search).toBe('?debug&seed=bravo&x=-150&y=90&latency=playback&load=light');
    });

    it('keeps the path and the hash, and adds no history entries', () => {
      setUrl('?debug', '#section');
      startAudioBudget();
      const entries = window.history.length;
      const push = vi.spyOn(window.history, 'pushState');

      useAudioStore.getState().setRobotLoad(0.6);
      useAudioStore.getState().setRobotLoad(0.45);

      expect(window.location.pathname).toBe('/trace-atlas/');
      expect(window.location.hash).toBe('#section');
      expect(window.location.search).toBe('?debug&load=45');
      expect(window.history.length).toBe(entries);
      expect(push).not.toHaveBeenCalled();
      push.mockRestore();
    });

    it('writes the preset name at a preset and a whole percent between presets', () => {
      startAudioBudget();
      const at = (load: number) => {
        useAudioStore.getState().setRobotLoad(load);
        return window.location.search;
      };
      expect(at(0.2)).toBe('?load=light');
      expect(at(0.6)).toBe('?load=standard');
      expect(at(0.37)).toBe('?load=37');
      expect(at(1)).toBe(''); // Full is the desktop default and ?load= was absent at boot, so it is removed
    });

    it('removes ?load= when set back to Full on a desktop, if it was absent at boot', () => {
      startAudioBudget();
      useAudioStore.getState().setRobotLoad(0.2);
      expect(window.location.search).toBe('?load=light');

      useAudioStore.getState().setRobotLoad(1);

      expect(window.location.search).toBe('');
    });

    it('keeps ?load=full explicit when ?load= was present at boot', () => {
      setUrl('?load=light');
      useAudioStore.setState({ robotLoad: 0.2 });
      startAudioBudget();

      useAudioStore.getState().setRobotLoad(1);

      expect(window.location.search).toBe('?load=full');
    });

    it('on a phone (auto-default Light), Full is NOT the default so it stays explicit, and Light is removed', () => {
      phone();
      // effectsLoad also starts at the phone's own default (Light) and is never touched below, so it stays
      // at its default throughout and never needs mirroring — isolating this test to robotLoad/?load= alone.
      useAudioStore.setState({ robotLoad: 0.2, effectsLoad: 0.2 });
      startAudioBudget();

      useAudioStore.getState().setRobotLoad(1);
      expect(window.location.search).toBe('?load=full');

      useAudioStore.getState().setRobotLoad(0.2);
      expect(window.location.search).toBe(''); // a reload gives Light again, so no param is needed
    });

    it('does not touch the URL merely by starting', () => {
      setUrl('?debug&load=standard');
      const replace = vi.spyOn(window.history, 'replaceState');
      startAudioBudget();
      expect(replace).not.toHaveBeenCalled();
      replace.mockRestore();
    });

    it('does not rewrite the URL when the value it would write is already there', () => {
      setUrl('?load=light');
      useAudioStore.setState({ robotLoad: 0.2 });
      startAudioBudget();
      const replace = vi.spyOn(window.history, 'replaceState');

      useAudioStore.getState().setRobotLoad(0.2004); // still "light" at whole-percent resolution
      useAudioStore.getState().setRobotLoad(0.2);

      expect(replace).not.toHaveBeenCalled();
      replace.mockRestore();
    });

    it('a reload reads back exactly the robotLoad that was left, for every whole percent, on desktop and phone', () => {
      for (const isPhone of [false, true]) {
        window.matchMedia = originalMatchMedia;
        if (isPhone) phone();
        setUrl('?debug');
        startAudioBudget();
        for (let percent = 0; percent <= 100; percent++) {
          useAudioStore.getState().setRobotLoad(percent / 100);
          expect(
            resolveInitialAudioLoad({ search: window.location.search, coarsePointer: isPhone }),
            `${isPhone ? 'phone' : 'desktop'} ${percent}%`,
          ).toBe(percent / 100);
        }
        stopAudioBudget();
      }
    });

    it('stops mirroring after stopAudioBudget', () => {
      startAudioBudget();
      stopAudioBudget();
      useAudioStore.getState().setRobotLoad(0.2);
      expect(window.location.search).toBe('');
    });

    it('survives replaceState throwing (a sandboxed frame): the dial and the budget still update', () => {
      const replace = vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      setRoster(roster(6));
      startAudioBudget();

      expect(() => useAudioStore.getState().setRobotLoad(0.2)).not.toThrow();

      expect(useAudioStore.getState().robotLoad).toBe(0.2);
      expect(sounding()).toHaveLength(4);
      replace.mockRestore();
    });

    describe('?fxLoad= mirrors effectsLoad independently, the same way ?load= mirrors robotLoad', () => {
      it('does not add fxLoad while effectsLoad stays at its own default (Full on desktop), even as robotLoad moves', () => {
        startAudioBudget();

        useAudioStore.getState().setRobotLoad(0.2);

        expect(window.location.search).toBe('?load=light'); // effectsLoad untouched, still Full: no fxLoad
      });

      it('adds ?fxLoad= once effectsLoad moves off its own default, even while robotLoad stays put', () => {
        startAudioBudget();

        useAudioStore.getState().setEffectsLoad(0.2);

        expect(window.location.search).toBe('?fxLoad=light'); // robotLoad untouched, still Full: no load
      });

      it('removes ?fxLoad= again once effectsLoad returns to its own default', () => {
        startAudioBudget();
        useAudioStore.getState().setEffectsLoad(0.2);
        expect(window.location.search).toBe('?fxLoad=light');

        useAudioStore.getState().setEffectsLoad(1);

        expect(window.location.search).toBe('');
      });

      it('keeps ?load= and ?fxLoad= both explicit when both move off default, alongside other params', () => {
        setUrl('?debug');
        startAudioBudget();

        useAudioStore.getState().setRobotLoad(0.6);
        useAudioStore.getState().setEffectsLoad(0.2);

        expect(window.location.search).toBe('?debug&load=standard&fxLoad=light');
      });

      it('reads back independently on reload, for robotLoad via ?load= and effectsLoad via ?fxLoad=', () => {
        startAudioBudget();
        useAudioStore.getState().setRobotLoad(0.6);
        useAudioStore.getState().setEffectsLoad(0.2);

        expect(resolveInitialAudioLoad({ search: window.location.search, coarsePointer: false })).toBe(0.6);
        expect(resolveInitialEffectsLoad({ search: window.location.search, coarsePointer: false })).toBe(0.2);
      });
    });
  });
});
