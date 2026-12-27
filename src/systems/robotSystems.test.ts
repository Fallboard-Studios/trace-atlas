// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  tickRobotLifecycle,
  startRobotLifecycle,
  stopRobotLifecycle,
  landOnActive,
  landOnDocked,
  recallLeadBars,
  replayLifecycle,
  stepSongLifecycle,
} from './robotSystems';
import type { SongLifecycleSnapshot } from './robotSystems';
import { forecast, openSong, songOf, stepSong, type SongEnv } from '../engine/songForm';
import { outOn } from '../engine/sectionGroups';
import { spawnInitialCompanies, spawnInitialRoster } from './spawnSystem';
import { resolveBands, songBandsOf } from '../data/bands/resolveBands';
import { withLoading } from '../data/bands/loadingContext';
import * as debugParams from '../utils/debugParams';
import type { LaidSection, SongPin, SongState } from '../types/song';
import { useLocaleStore, DEFAULT_LOCALE } from '../stores/localeStore';
import { useAudioStore } from '../stores/audioStore';
import { DEFAULT_LOCALE_ID } from '../stores/attenuationStyleStore';
import { AudioEngine } from '../engine/AudioEngine';
import { buildClickTrackMelody } from '../engine/clickTrack';
import { DockingState, JobType } from '../types/Robot';
import type { Robot } from '../types/Robot';
import {
  BATTERY_CRITICAL_THRESHOLD,
  BATTERY_FULL_THRESHOLD,
  BATTERY_EASE_SHARE,
  MAX_ROBOTS,
} from '../constants';

// ========================================
// MOCKS
// ========================================

// The tick reaches anything visual only through the onLifecycleChange seam (Phase 43 Task 5).
// Mock it so these tests assert "was the seam called, with which `to`, after which writes" —
// the work loop behind it (Task 24) has its own tests in workLoop.test.ts, and
// workLoop.integration.test.ts runs it end to end under the real tick.
vi.mock('./workLoop', () => ({
  onLifecycleChange: vi.fn(),
}));
import { onLifecycleChange } from './workLoop';
const seam = onLifecycleChange as ReturnType<typeof vi.fn>;

vi.mock('../engine/beatClock', () => ({
  subscribeToMeasure: vi.fn(() => vi.fn()),
  getCurrentMeasure: vi.fn(() => 42),
}));
import { subscribeToMeasure, getCurrentMeasure } from '../engine/beatClock';

// ========================================
// HELPERS
// ========================================

function makeRobot(overrides: Partial<Robot> = {}): Robot {
  return {
    id: overrides.id ?? 'robot-1',
    compositionSeed: 0.5,
    name: 'Test Robot',
    identityColor: '#428d95',
    gemSeed: 1,
    position: { x: 100, y: 100 },
    melody: [
      { id: 'e1', startStep: 1, length: '16n', noteIndex: 0, octave: 4 },
      { id: 'e2', startStep: 5, length: '16n', noteIndex: 1, octave: 4 },
      { id: 'e3', startStep: 9, length: '16n', noteIndex: 2, octave: 4 },
      { id: 'e4', startStep: 13, length: '16n', noteIndex: 3, octave: 4 },
    ],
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
    ...overrides,
  };
}

function setupLocaleWithRobots(robots: Robot[]): void {
  useLocaleStore.setState({
    locales: {
      // Pinned coordinates (the default locale's are random per process): the tick keys the journeys on them.
      [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, coordinates: { x: 0, y: 0 }, robots },
    },
  });
}

// The tick on the song step (roadmap 97 Task 30). World '376:-446' at 80 BPM (a hold of 2), the opener laid out from
// measure 100 on the seven robots below, as the stepSongLifecycle fixture pins it: the intro 100-115 has the
// freelancers out, the chorus 116-139 company A in front of them, the chorusOutro 140-143 borrows them both, the verse
// 144-167 company B in front of the freelancers and the verseOutro 168-171 borrows them, each group out for the whole
// section (HOW_BUSY Task 13: the freelancers' run is the whole opener). The recall lead at 80 BPM is 8 bars.
// (Re-pinned on the walks, CHORD_GRAMMAR Task 13, on the joins, Task 14: the chorusOutro is the connector the join
// after the chorus lays, and on Gate R2's shorter walks, which laid the verseOutro.)
const SONG_ENV: SongEnv = { bpm: 80, worldKey: '376:-446' };
const SONG_COMPANY_OF: Record<string, string | undefined> = { a1: 'A', a2: 'A', b1: 'B', b2: 'B', c1: 'C', f1: undefined, f2: undefined };
const SONG_ROSTER = Object.keys(SONG_COMPANY_OF).map((id) => ({ id, companyId: SONG_COMPANY_OF[id] }));
// Laid by the form, so each holds its map, take and groups too (HOW_BUSY Task 12); the fixture case pins the rest.
const SONG_INTRO: SongState = openSong(100, SONG_ENV, SONG_ROSTER);
const SONG_CHORUS: SongState = stepSong(SONG_INTRO, 116, SONG_ENV, SONG_ROSTER);

/** A laid section's group in front: its own group, first of its groups (HOW_BUSY §1.5); none in a gap. */
const inFront = (section: Pick<LaidSection, 'groups'>): string[] => section.groups[0]?.ids ?? [];

/** The seven robots of the song fixture in roster order, Docked at 50 unless `overrides` says otherwise, on a locale at
 *  `coordinates` ((376, -446) unless given) created on `createdAtMeasure` that carries `song` (no `song` key at all when
 *  null). */
function setupSongWorld(
  overrides: Record<string, Partial<Robot>> = {},
  song: SongState | null = SONG_INTRO,
  createdAtMeasure = 100,
  coordinates = { x: 376, y: -446 },
): Robot[] {
  const robots = Object.keys(SONG_COMPANY_OF).map((id, i) =>
    makeRobot({ id, companyId: SONG_COMPANY_OF[id], compositionSeed: (i + 1) / 17, docking: DockingState.Docked, batteryLevel: 50, ...overrides[id] }),
  );
  const locale = { ...DEFAULT_LOCALE, coordinates, createdAtMeasure, robots, ...(song ? { song } : {}) };
  useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: locale } });
  return robots;
}

/** What the song step reads and writes of a robot. */
const songSnapshotOf = (r: Robot): SongLifecycleSnapshot => ({
  id: r.id,
  docking: r.docking,
  batteryLevel: r.batteryLevel,
  dockingHoldUntilMeasure: r.dockingHoldUntilMeasure,
  companyId: r.companyId,
  entersAtMeasure: r.entersAtMeasure,
  exitsAtMeasure: r.exitsAtMeasure,
});

// ========================================
// TESTS
// ========================================

describe('robotSystems', () => {
  beforeEach(() => {
    useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: DEFAULT_LOCALE } });
    vi.clearAllMocks();
  });

  // Roadmap 97 Task 30 (docs/specs/SONG_FORM.md §1.8, §1.9, §1.11): the tick runs the song step. The shift step's tick
  // cases that stood here were re-pinned onto the song fixture above (setupSongWorld); the stay's six cases and the
  // tempo drag's aims went, as the song step has neither (§1.9: "the stay goes", no rescale).
  describe('tickRobotLifecycle — the song step (roadmap 97 Task 30)', () => {
    const robotIn = (id: string) => useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, id)!;
    const docking = (id: string) => robotIn(id).docking;
    const localeSong = () => useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!.song;

    beforeEach(() => {
      useAudioStore.setState({ bpm: 80 });
    });

    it('the fixture: the locale is the world the song was laid out for, its opener from 100 the song it carries', () => {
      const robots = setupSongWorld();
      expect(openSong(100, SONG_ENV, robots)).toEqual(SONG_INTRO);
      expect(stepSong(SONG_INTRO, 116, SONG_ENV, robots)).toEqual(SONG_CHORUS);
      expect(SONG_INTRO).toMatchObject({ songIndex: 0, section: { index: 0, start: 100, bars: 16, hold: 2 } });
      expect(SONG_CHORUS).toMatchObject({ songIndex: 0, section: { index: 1, start: 116, bars: 24, hold: 2 } });
      // f1 is the song's main singer (THE_SINGER Task 37, kind one): out of the groups, so the intro's group in front is
      // f2 alone (was f1 and f2).
      expect([inFront(SONG_INTRO.section), inFront(SONG_CHORUS.section)]).toEqual([['f2'], ['a1', 'a2']]);
    });

    it("writes each robot's docking, hold, battery and two moves as stepSongLifecycle gives them, at the store tempo and the locale key", () => {
      const robots = setupSongWorld({
        f1: { docking: DockingState.Active, batteryLevel: 70 },
        f2: { docking: DockingState.Recalled, dockingHoldUntilMeasure: 108, exitsAtMeasure: 107, batteryLevel: 20 },
        a1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 116, entersAtMeasure: 116, batteryLevel: 90 },
        b1: { docking: DockingState.Active, batteryLevel: 60 },
      });
      const want = stepSongLifecycle(robots.map(songSnapshotOf), SONG_INTRO, 105, SONG_ENV).roster;

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 105);

      for (const w of want) expect(songSnapshotOf(robotIn(w.id)), w.id).toEqual(w);
      // Not vacuous: the battery moved for every robot, the form wrote both moves, and b1, out of any spell, was
      // recalled. The freelancers are out whole in every section of the opener: one run, to the outro's last bar.
      robots.forEach((r) => expect(robotIn(r.id).batteryLevel, r.id).not.toBe(r.batteryLevel));
      expect(robotIn('f1').exitsAtMeasure).toBe(203);
      expect(robotIn('b2').entersAtMeasure).toBe(144);
      expect(docking('b1')).toBe(DockingState.Recalled);
    });

    it('writes Locale.song on the measure a section begins and on no other', () => {
      const robots = setupSongWorld({ f1: { docking: DockingState.Active }, f2: { docking: DockingState.Active } });
      const setLocaleData = vi.spyOn(useLocaleStore.getState(), 'setLocaleData');
      const written: number[] = [];
      try {
        for (let m = 100; m <= 150; m++) {
          setLocaleData.mockClear();
          tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
          if (setLocaleData.mock.calls.some(([, partial]) => 'song' in partial)) written.push(m);
          if (m === 115) expect(localeSong()).toBe(SONG_INTRO);
          if (m === 116) expect(localeSong()).toEqual(stepSong(SONG_INTRO, 116, SONG_ENV, robots));
        }
      } finally {
        setLocaleData.mockRestore();
      }
      expect(written).toEqual([116, 140, 144]);
      expect(localeSong()!.section).toMatchObject({ index: 3, start: 144, bars: 24, hold: 2 });
      expect(inFront(localeSong()!.section)).toEqual(['b1', 'b2']);
    });

    it('fires the landing effects exactly where a robot changed state, in roster order, each after its write', () => {
      const robots = setupSongWorld({ f1: { docking: DockingState.Active }, f2: { docking: DockingState.Active } });
      // The transitions the pure step makes, measure by measure, from the same start.
      const want: [number, string, string][] = [];
      let roster = robots.map(songSnapshotOf);
      let song = SONG_INTRO;
      const LANDING: Record<string, string> = {
        [`${DockingState.Active}>${DockingState.Recalled}`]: 'recalled',
        [`${DockingState.Undocking}>${DockingState.Active}`]: 'active',
        [`${DockingState.Recalled}>${DockingState.Docked}`]: 'docked',
      };
      const got: [number, string, string][] = [];
      let measure = 0;
      seam.mockImplementation((_l: string, id: string, to: string) => {
        got.push([measure, id, to]);
        // Each after its robot's write: the store already holds the state the seam names.
        expect(docking(id), `${id} at ${measure}`).toBe(
          { recalled: DockingState.Recalled, active: DockingState.Active, docked: DockingState.Docked }[to],
        );
      });
      try {
        for (measure = 100; measure <= 150; measure++) {
          const next = stepSongLifecycle(roster, song, measure, SONG_ENV);
          next.roster.forEach((r, i) => {
            const to = LANDING[`${roster[i].docking}>${r.docking}`];
            if (to) want.push([measure, r.id, to]);
          });
          ({ roster, song } = next);
          tickRobotLifecycle(DEFAULT_LOCALE_ID, measure);
        }
      } finally {
        seam.mockReset();
      }
      expect(got).toEqual(want);
      // Read off the fixture: company A lands on the chorus's bar line, plays on through the chorusOutro that borrows
      // it, and goes as B lands on the verse's. The freelancers, out behind both, play on and never land.
      expect(got).toEqual(
        expect.arrayContaining([
          [116, 'a1', 'active'], [135, 'a1', 'recalled'], [144, 'a1', 'docked'], [144, 'b1', 'active'],
        ]),
      );
      expect(got.filter(([, id]) => id === 'f1' || id === 'f2')).toEqual([]);
    });

    it('a locale with no song is given its opener on the first tick, opened on its createdAtMeasure and caught up', () => {
      const robots = setupSongWorld({}, null, 100);
      expect(localeSong()).toBeUndefined();
      const opened = openSong(100, SONG_ENV, robots);
      const want = stepSongLifecycle(robots.map(songSnapshotOf), opened, 130, SONG_ENV);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 130);

      expect(localeSong()).toEqual(want.song);
      expect(localeSong()!.section.start).toBe(116);
      for (const w of want.roster) expect(songSnapshotOf(robotIn(w.id)), w.id).toEqual(w);
      // On its first bar it is the opener itself.
      setupSongWorld({}, null, 100);
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 100);
      expect(localeSong()).toEqual(SONG_INTRO);
    });

    it('lays each section in the installed theme s bands: the song it writes holds that theme s section maps (HOW_BUSY Task 12)', () => {
      const robots = setupSongWorld({}, null, 100);
      const trench: SongEnv = { ...SONG_ENV, bands: songBandsOf(resolveBands('trench', {})) };
      const songs: SongState[] = [];
      withLoading({ theme: 'trench', aspects: {} }, () => {
        for (const m of [100, 115, 116]) {
          tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
          songs.push(localeSong()!);
        }
      });
      // The opener, opened on the first tick, and the chorus laid on its bar line, each as the form lays them in Trench.
      const opened = openSong(100, trench, robots);
      expect(songs[0]).toEqual(opened);
      expect(songs[2]).toEqual(stepSong(opened, 116, trench, robots));
      // Not Classic's: the theme moved the maps.
      expect(songs[0].section.map).not.toEqual(openSong(100, SONG_ENV, robots).section.map);
      expect(songs[2].section.map).not.toEqual(stepSong(SONG_INTRO, 116, SONG_ENV, robots).section.map);
    });

    // The catalogue, Task 5 (docs/specs/THE_CATALOGUE.md §1.6): the tick hands the pin read at boot to the form.
    it('with a pin read at boot, opens and steps the pinned song: the Locale.song it writes is the form s under the pin', () => {
      // A written chorus of five chords in place of the opener's: other bars from the chorus on.
      const pin: SongPin = { progressions: { chorus: 'D:I-vi7-IV-ii7-V' }, opensOn: 'chorus' };
      const spy = vi.spyOn(debugParams, 'getSongPin').mockReturnValue(pin);
      try {
        const robots = setupSongWorld({}, null, 100);
        const pinned: SongEnv = { ...SONG_ENV, pin };
        const opened = openSong(100, pinned, robots);
        tickRobotLifecycle(DEFAULT_LOCALE_ID, 100);
        expect(localeSong()).toEqual(opened);
        // The world opens on the pinned chorus, not the intro the unpinned world opens on (nor the chorusIntro the
        // join lays before it).
        expect(localeSong()!.section.index).toBe(2);
        expect(songOf(SONG_ENV.worldKey, 0, pin).sections[2].written).toEqual({ key: 'D', roles: ['I', 'vi7', 'IV', 'ii7', 'V'] });
        // Stepped to the section after it: laid under the pin.
        const next = opened.section.start + opened.section.bars;
        for (let m = 101; m <= next; m++) tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
        expect(localeSong()).toEqual(stepSong(opened, next, pinned, robots));
        expect(localeSong()!.section.start).toBe(next);
      } finally {
        spy.mockRestore();
      }
    });

    it('the song on the locale is plain JSON', () => {
      setupSongWorld({}, null, 100);
      for (let m = 100; m <= 140; m++) tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
      const song = localeSong();
      expect(song).toBeDefined();
      expect(JSON.parse(JSON.stringify(song))).toEqual(song);
      expect(structuredClone(song)).toEqual(song);
    });

    it('reads the tempo from the audio store: at 150 BPM company A, out in the chorus, is recalled 15 bars before its exit, not 8', () => {
      useAudioStore.setState({ bpm: 150 });
      setupSongWorld({ a1: { docking: DockingState.Active }, a2: { docking: DockingState.Active } }, SONG_CHORUS);
      // Its exit is the chorusOutro's last bar, 143.
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 127);
      expect(docking('a1')).toBe(DockingState.Active);
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 128);
      expect([docking('a1'), docking('a2')]).toEqual([DockingState.Recalled, DockingState.Recalled]);
      expect(robotIn('a1').dockingHoldUntilMeasure).toBe(144);
    });

    it('beginRecall writes no visual state itself: no position or activity (the seam tells the loop)', () => {
      setupSongWorld({ b1: { docking: DockingState.Active, position: { x: 960, y: 540 }, activity: 'working' } });

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 105);

      const updated = robotIn('b1');
      expect(updated.docking).toBe(DockingState.Recalled);
      expect(updated.position).toEqual({ x: 960, y: 540 });
      expect(updated.activity).toBe('working');
    });

    it('a Docked robot begins Undocking the measure before its entrance, holding until it; the seam is not called', () => {
      // The intro's players are on their way home already, so nothing but a1's Undocking happens on these two ticks.
      const homebound = { docking: DockingState.Recalled, dockingHoldUntilMeasure: 116, exitsAtMeasure: 115 };
      setupSongWorld({ f1: homebound, f2: homebound });

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 114);
      expect(docking('a1')).toBe(DockingState.Docked);
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 115);

      expect(docking('a1')).toBe(DockingState.Undocking);
      expect(robotIn('a1').dockingHoldUntilMeasure).toBe(116);
      expect(seam).not.toHaveBeenCalled();
    });

    it('moves the battery through the holds: a Recalled robot falls to 10 on its hold, an Undocking one rises to 100', () => {
      setupSongWorld({
        f1: { docking: DockingState.Recalled, dockingHoldUntilMeasure: 112, exitsAtMeasure: 111, batteryLevel: 30 },
        a1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 112, entersAtMeasure: 112, batteryLevel: 80 },
      });
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 111);
      expect(robotIn('f1').batteryLevel).toBe(20);
      expect(robotIn('a1').batteryLevel).toBe(90);
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 112);
      expect(robotIn('f1').batteryLevel).toBe(BATTERY_CRITICAL_THRESHOLD);
      expect(docking('f1')).toBe(DockingState.Docked);
      expect(robotIn('a1').batteryLevel).toBe(BATTERY_FULL_THRESHOLD);
      expect(docking('a1')).toBe(DockingState.Active);
    });

    it('writes nothing on a robot but the battery, the docking, the hold and the two moves, and never audioMode', () => {
      setupSongWorld({
        f1: { docking: DockingState.Active, audioMode: 'solo' },
        b1: { docking: DockingState.Active, audioMode: 'mute' },
        a1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 105, entersAtMeasure: 105 },
      });
      const update = vi.spyOn(useLocaleStore.getState(), 'updateRobot');
      try {
        tickRobotLifecycle(DEFAULT_LOCALE_ID, 105);
        const allowed = new Set(['batteryLevel', 'entersAtMeasure', 'exitsAtMeasure', 'docking', 'dockingHoldUntilMeasure']);
        expect(update).toHaveBeenCalled();
        for (const [, , patch] of update.mock.calls) for (const key of Object.keys(patch)) expect(allowed.has(key), key).toBe(true);
      } finally {
        update.mockRestore();
      }
      expect(robotIn('f1').audioMode).toBe('solo');
      expect(robotIn('b1').audioMode).toBe('mute');
    });

    it('does not throw for robots with no moves and a locale with no song', () => {
      setupLocaleWithRobots([makeRobot({ id: 'a' }), makeRobot({ id: 'b', compositionSeed: 0.3, docking: DockingState.Docked })]);
      expect(() => {
        for (let m = 1; m <= 30; m++) tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
      }).not.toThrow();
      expect(localeSong()).toBeDefined();
    });
  });

  describe('tickRobotLifecycle — hold-elapsed landing', () => {
    beforeEach(() => {
      useAudioStore.setState({ bpm: 60 });
    });

    it('an Undocking robot whose hold has elapsed lands on Active', () => {
      const robot = makeRobot({
        docking: DockingState.Undocking,
        dockingHoldUntilMeasure: 10,
        batteryLevel: 100,
        job: undefined,
      });
      setupLocaleWithRobots([robot]);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 10);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Active);
      expect(updated?.dockingHoldUntilMeasure).toBeUndefined();
    });

    it('an Undocking robot whose hold has NOT elapsed stays Undocking', () => {
      const robot = makeRobot({ docking: DockingState.Undocking, dockingHoldUntilMeasure: 15, batteryLevel: 100 });
      setupLocaleWithRobots([robot]);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 10);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Undocking);
    });

    // Roadmap 107 Task 24j1 (ruled 2026-12-26): a Docked robot keeps its hold, the bar line it was due to dock on, so the
    // stage cues time its going home from it (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 3).
    it('a Recalled robot whose hold has elapsed lands on Docked, keeping its hold: the bar line it was due to dock on', () => {
      const robot = makeRobot({ docking: DockingState.Recalled, dockingHoldUntilMeasure: 10, batteryLevel: 5 });
      setupLocaleWithRobots([robot]);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 10);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Docked);
      expect(updated?.dockingHoldUntilMeasure).toBe(10);
    });

    it('a Recalled robot landing late, past its hold, keeps the hold, not the measure it landed on', () => {
      const robot = makeRobot({ docking: DockingState.Recalled, dockingHoldUntilMeasure: 10, batteryLevel: 5 });
      setupLocaleWithRobots([robot]);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 13);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Docked);
      expect(updated?.dockingHoldUntilMeasure).toBe(10);
    });

    // Roadmap 92 Task 8 (docs/specs/MELODY_JOURNEY.md): docking pitch drift is gone, so the home melody holds still.
    it('a Recalled robot landing on Docked keeps the same melody array and registers no melody', () => {
      const robot = makeRobot({ docking: DockingState.Recalled, dockingHoldUntilMeasure: 10, batteryLevel: 5 });
      setupLocaleWithRobots([robot]);
      const register = vi.spyOn(AudioEngine, 'registerRobotMelody');
      try {
        tickRobotLifecycle(DEFAULT_LOCALE_ID, 10);

        const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)!;
        expect(updated.docking).toBe(DockingState.Docked);
        expect(updated.melody).toBe(robot.melody);
        expect(register).not.toHaveBeenCalled();
      } finally {
        register.mockRestore();
      }
    });

    it('a robot taken through two whole dock cycles still holds its spawn melody', () => {
      const robot = makeRobot({ batteryLevel: 10 });
      // Out for good, so the robot is always free to go (the stay).
      const companion = makeRobot({ id: 'companion', compositionSeed: 0.9, exitsAtMeasure: 100_000 });
      const home = robot.melody.map((e) => ({ ...e }));
      setupLocaleWithRobots([robot, companion]);
      const register = vi.spyOn(AudioEngine, 'registerRobotMelody');
      try {
        let docked = 0;
        for (let measure = 1; measure <= 600 && docked < 2; measure++) {
          const before = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)!.docking;
          tickRobotLifecycle(DEFAULT_LOCALE_ID, measure);
          const after = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)!.docking;
          if (before === DockingState.Recalled && after === DockingState.Docked) docked++;
        }

        expect(docked).toBe(2);
        expect(useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)!.melody).toEqual(home);
        expect(register).not.toHaveBeenCalled();
      } finally {
        register.mockRestore();
      }
    });
  });

  describe('tickRobotLifecycle — multi-measure integration (re-pinned on the song, roadmap 97 Task 30)', () => {
    it('drives a full Active -> Recalled -> Docked cycle across real ticks, the gauge landing on 10 as it docks', () => {
      useAudioStore.setState({ bpm: 80 });
      // a1 plays the chorus (116-139) and the chorusOutro that borrows it (140-143) at 80 BPM: the verse does not have
      // company A out, so its exit is 143; it is recalled on 135 (the lead is 8), held to 144, and Docked on 144 with
      // the battery at 10. Its partner a2 is out with it. (HOW_BUSY Task 13 moved this from f1 in the intro: the
      // freelancers' run is now the whole opener.)
      setupSongWorld({ a1: { batteryLevel: 35, job: undefined, docking: DockingState.Active }, a2: { docking: DockingState.Active } }, SONG_CHORUS);
      const at = () => useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, 'a1')!;
      const a1Calls = () => seam.mock.calls.filter(([, id]) => id === 'a1');

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 120);
      expect(at().batteryLevel).toBeCloseTo(35 - 25 / 25, 12);
      expect(at().docking).toBe(DockingState.Active);

      for (let m = 121; m <= 134; m++) tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
      expect(at().docking).toBe(DockingState.Active);
      expect(a1Calls()).toEqual([]);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 135);
      expect(at().docking).toBe(DockingState.Recalled);
      expect(at().dockingHoldUntilMeasure).toBe(144);
      expect(a1Calls()).toEqual([[DEFAULT_LOCALE_ID, 'a1', 'recalled']]);

      for (let m = 136; m <= 143; m++) tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
      expect(at().docking).toBe(DockingState.Recalled);
      expect(at().batteryLevel).toBeGreaterThan(BATTERY_CRITICAL_THRESHOLD);

      tickRobotLifecycle(DEFAULT_LOCALE_ID, 144);
      expect(at().docking).toBe(DockingState.Docked);
      expect(at().dockingHoldUntilMeasure).toBe(144); // kept: the bar line it was due to dock on (roadmap 107 Task 24j1)
      expect(at().batteryLevel).toBe(BATTERY_CRITICAL_THRESHOLD);
      expect(a1Calls()).toEqual([
        [DEFAULT_LOCALE_ID, 'a1', 'recalled'],
        [DEFAULT_LOCALE_ID, 'a1', 'docked'],
      ]);
      // Home, it has its entrance written on the next tick: the last chorus (172-195) has company A out again.
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 145);
      expect(at().entersAtMeasure).toBe(172);
      // Docked, it keeps the hold it docked on until the Undocking turn writes its entrance over it.
      for (let m = 146; m <= 170; m++) tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
      expect(at().docking).toBe(DockingState.Docked);
      expect(at().dockingHoldUntilMeasure).toBe(144);
      tickRobotLifecycle(DEFAULT_LOCALE_ID, 171);
      expect(at().docking).toBe(DockingState.Undocking);
      expect(at().dockingHoldUntilMeasure).toBe(172);
    });
  });

  describe('landOnActive', () => {
    it('sets docking to Active and clears the hold', () => {
      const robot = makeRobot({ docking: DockingState.Undocking, dockingHoldUntilMeasure: 5, job: undefined });
      setupLocaleWithRobots([robot]);

      landOnActive(DEFAULT_LOCALE_ID, robot.id);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Active);
      expect(updated?.dockingHoldUntilMeasure).toBeUndefined();
    });

    // The dock mutes through the docking state itself (robotAudibility.isDockMuted); audioMode is the user's alone, so
    // a Solo, Mute or Highlight set on the robot survives the landing (Crawford, 2026-11-11).
    it.each(['solo', 'mute', 'highlight', 'none'] as const)('leaves the user\'s audioMode %s as it was', (audioMode) => {
      const robot = makeRobot({ docking: DockingState.Undocking, job: undefined, audioMode });
      setupLocaleWithRobots([robot]);

      landOnActive(DEFAULT_LOCALE_ID, robot.id);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Active);
      expect(updated?.audioMode).toBe(audioMode);
    });

    it('does not touch AudioEngine voice/melody registration — those are set once at spawn and stay put', () => {
      const robot = makeRobot({ id: 'active-no-voice-touch', docking: DockingState.Undocking, job: undefined });
      setupLocaleWithRobots([robot]);
      // Deliberately NOT reserved/registered here — landOnActive must not be the thing that does it.
      expect(AudioEngine.getVoiceForRobot(robot.id)).toBeNull();

      landOnActive(DEFAULT_LOCALE_ID, robot.id);

      expect(AudioEngine.getVoiceForRobot(robot.id)).toBeNull();
      expect(AudioEngine.getRegisteredMelody(robot.id)).toEqual([]);
    });

    it('calls the seam with \'active\' once, after the Active write', () => {
      const robot = makeRobot({ docking: DockingState.Undocking, job: undefined, audioMode: 'solo' });
      setupLocaleWithRobots([robot]);
      let atSeam: Robot | undefined;
      seam.mockImplementationOnce((_l: string, id: string) => {
        atSeam = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, id);
      });

      landOnActive(DEFAULT_LOCALE_ID, robot.id);

      expect(seam.mock.calls).toEqual([[DEFAULT_LOCALE_ID, robot.id, 'active']]);
      expect(atSeam?.docking).toBe(DockingState.Active);
      expect(atSeam?.audioMode).toBe('solo');
    });

    it('writes no job itself — the job is the seam\'s (legacy adapter now, work loop in J2)', () => {
      const robot = makeRobot({ docking: DockingState.Undocking, job: undefined });
      setupLocaleWithRobots([robot]);

      landOnActive(DEFAULT_LOCALE_ID, robot.id);

      expect(useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)?.job).toBeUndefined();
    });

    it('is a silent no-op for a robot that is not in the locale — no seam call', () => {
      setupLocaleWithRobots([]);

      landOnActive(DEFAULT_LOCALE_ID, 'ghost');

      expect(seam).not.toHaveBeenCalled();
    });

    // Play until in the Station T9 (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.2 step 5, §1.5): every Active landing
    // cancels the robot's station fade, so a robot exiting its station or turning back mid-fade sounds at its regular
    // volume. The cancel is a no-op with no fade live, so it is called unconditionally.
    describe('the station fade', () => {
      it('cancels the robot\'s fade once, with its id, before the seam', () => {
        const robot = makeRobot({ id: 'homebound', docking: DockingState.Undocking, job: undefined });
        setupLocaleWithRobots([robot]);
        const order: string[] = [];
        const cancel = vi.spyOn(AudioEngine, 'cancelExitFade').mockImplementation(() => { order.push('cancel'); });
        seam.mockImplementationOnce(() => { order.push('seam'); });
        try {
          landOnActive(DEFAULT_LOCALE_ID, robot.id);

          expect(cancel.mock.calls).toEqual([['homebound']]);
          expect(order).toEqual(['cancel', 'seam']);
        } finally {
          cancel.mockRestore();
        }
      });

      it('the tick\'s Active landing cancels the fade', () => {
        const robot = makeRobot({ id: 'exiting', docking: DockingState.Undocking, dockingHoldUntilMeasure: 10, job: undefined });
        setupLocaleWithRobots([robot]);
        const cancel = vi.spyOn(AudioEngine, 'cancelExitFade');
        try {
          tickRobotLifecycle(DEFAULT_LOCALE_ID, 10);

          expect(cancel.mock.calls).toEqual([['exiting']]);
        } finally {
          cancel.mockRestore();
        }
      });

      it('a robot not in the locale cancels nothing', () => {
        setupLocaleWithRobots([]);
        const cancel = vi.spyOn(AudioEngine, 'cancelExitFade');
        try {
          landOnActive(DEFAULT_LOCALE_ID, 'ghost');

          expect(cancel).not.toHaveBeenCalled();
        } finally {
          cancel.mockRestore();
        }
      });
    });
  });

  describe('landOnDocked', () => {
    // Roadmap 92 Task 8 (docs/specs/MELODY_JOURNEY.md): docking pitch drift is gone, so a landing writes the
    // docking state only and leaves the melody, stored and registered, as it was.
    // Roadmap 107 Task 24j1: the hold is kept, the bar line it was due to dock on, for the stage cues' going home.
    it('sets docking to Docked and keeps the hold', () => {
      const robot = makeRobot({ docking: DockingState.Recalled, dockingHoldUntilMeasure: 5 });
      setupLocaleWithRobots([robot]);

      landOnDocked(DEFAULT_LOCALE_ID, robot.id);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Docked);
      expect(updated?.dockingHoldUntilMeasure).toBe(5);
    });

    // The Docked state itself mutes the robot; a Solo set on it still lets it be heard (Crawford, 2026-11-11).
    it.each(['solo', 'mute', 'highlight', 'none'] as const)('leaves the user\'s audioMode %s as it was', (audioMode) => {
      const robot = makeRobot({ docking: DockingState.Recalled, audioMode });
      setupLocaleWithRobots([robot]);

      landOnDocked(DEFAULT_LOCALE_ID, robot.id);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id);
      expect(updated?.docking).toBe(DockingState.Docked);
      expect(updated?.audioMode).toBe(audioMode);
    });

    it('does not release the voice or unregister the melody — a Solo set on a docked robot still lets it be heard', () => {
      const robot = makeRobot({ id: 'docked-voice-kept', docking: DockingState.Recalled });
      setupLocaleWithRobots([robot]);
      AudioEngine.reserveVoice(robot.id, robot.audioAttributes.layers!, robot.audioAttributes.adsr);
      AudioEngine.registerRobotMelody(robot.id, robot.melody);

      landOnDocked(DEFAULT_LOCALE_ID, robot.id);

      expect(AudioEngine.getVoiceForRobot(robot.id)).not.toBeNull();
      expect(AudioEngine.getRegisteredMelody(robot.id).length).toBeGreaterThan(0);
    });

    it('keeps playing the click track through a dock cycle', () => {
      // Regression: landOnDocked once re-registered a melody with AudioEngine, which silently replaced
      // an active click-track override while the Ping Controls toggle kept showing it as on.
      const robot = makeRobot({ id: 'docked-click-track', docking: DockingState.Recalled, clickTrackActive: true });
      setupLocaleWithRobots([robot]);
      AudioEngine.reserveVoice(robot.id, robot.audioAttributes.layers!, robot.audioAttributes.adsr);
      AudioEngine.registerRobotMelody(robot.id, robot.melody);

      landOnDocked(DEFAULT_LOCALE_ID, robot.id);

      // The toggle itself is untouched by the dock cycle, and what's actually registered with
      // AudioEngine is still the click track, never the real melody.
      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)!;
      expect(updated.clickTrackActive).toBe(true);
      // In step order: the registry lists events by the order its steps were first used, not by step.
      const registered = [...AudioEngine.getRegisteredMelody(robot.id)].sort((a, b) => a.startStep - b.startStep);
      expect(registered).toEqual(buildClickTrackMelody(robot.octaveRange[0]));
    });

    it('calls the seam with \'docked\' once, after the Docked write', () => {
      const robot = makeRobot({ id: 'docked-seam', docking: DockingState.Recalled, audioMode: 'highlight' });
      setupLocaleWithRobots([robot]);
      let atSeam: Robot | undefined;
      seam.mockImplementationOnce((_l: string, id: string) => {
        atSeam = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, id);
      });

      landOnDocked(DEFAULT_LOCALE_ID, robot.id);

      expect(seam.mock.calls).toEqual([[DEFAULT_LOCALE_ID, robot.id, 'docked']]);
      expect(atSeam?.docking).toBe(DockingState.Docked);
      expect(atSeam?.audioMode).toBe('highlight');
      expect(atSeam?.melody).toBe(robot.melody);
    });

    it('writes no position or activity itself — the work loop owns both, through the seam', () => {
      const robot = makeRobot({ docking: DockingState.Recalled, position: { x: 500, y: 500 }, activity: 'leaving' });
      setupLocaleWithRobots([robot]);

      landOnDocked(DEFAULT_LOCALE_ID, robot.id);

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)!;
      expect(updated.position).toEqual({ x: 500, y: 500 });
      expect(updated.activity).toBe('leaving');
    });

    it('is a silent no-op for a robot that is not in the locale — no seam call', () => {
      setupLocaleWithRobots([]);

      landOnDocked(DEFAULT_LOCALE_ID, 'ghost-docked');

      expect(seam).not.toHaveBeenCalled();
    });

    // Play until in the Station T9 (§1.5): the Docked landing leaves the fade alone (the fade is the homebound robot's
    // way into the station); nor does the tick's Docked landing cancel one.
    it('never cancels a station fade, directly or from the tick', () => {
      const robot = makeRobot({ id: 'landing', docking: DockingState.Recalled, dockingHoldUntilMeasure: 10, batteryLevel: 5 });
      setupLocaleWithRobots([robot]);
      const cancel = vi.spyOn(AudioEngine, 'cancelExitFade');
      try {
        landOnDocked(DEFAULT_LOCALE_ID, robot.id);
        setupLocaleWithRobots([robot]);
        tickRobotLifecycle(DEFAULT_LOCALE_ID, 10);

        expect(useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, robot.id)?.docking).toBe(DockingState.Docked);
        expect(cancel).not.toHaveBeenCalled();
      } finally {
        cancel.mockRestore();
      }
    });
  });

  describe('JobType', () => {
    it('has six members — the four legacy profiles plus salvage and maintenance (Phase 43 Task 4)', () => {
      expect(Object.values(JobType).sort()).toEqual(
        ['acousticSurvey', 'fluidMonitoring', 'maintenance', 'salvage', 'structuralInspection', 'ventExtraction'],
      );
    });
  });

  describe('startRobotLifecycle / stopRobotLifecycle', () => {
    it('subscribes to measure ticks on start', () => {
      startRobotLifecycle(DEFAULT_LOCALE_ID);
      expect(subscribeToMeasure).toHaveBeenCalledTimes(1);
      stopRobotLifecycle();
    });

    it('is idempotent — a second start before stop does not subscribe again', () => {
      startRobotLifecycle(DEFAULT_LOCALE_ID);
      startRobotLifecycle(DEFAULT_LOCALE_ID);
      expect(subscribeToMeasure).toHaveBeenCalledTimes(1);
      stopRobotLifecycle();
    });

    it('unsubscribes on stop, and a repeated stop is a safe no-op', () => {
      const unsubscribe = vi.fn();
      (subscribeToMeasure as ReturnType<typeof vi.fn>).mockReturnValueOnce(unsubscribe);

      startRobotLifecycle(DEFAULT_LOCALE_ID);
      stopRobotLifecycle();
      expect(unsubscribe).toHaveBeenCalledTimes(1);

      stopRobotLifecycle(); // second stop — must not throw, must not call unsubscribe again
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    it('starting again after a stop subscribes a new listener', () => {
      startRobotLifecycle(DEFAULT_LOCALE_ID);
      stopRobotLifecycle();
      startRobotLifecycle(DEFAULT_LOCALE_ID);
      expect(subscribeToMeasure).toHaveBeenCalledTimes(2);
      stopRobotLifecycle();
    });

    it('drives the tick with getCurrentMeasure() (monotonic), whatever value subscribeToMeasure hands its callback', () => {
      // getCurrentMeasure() is the real, monotonic measure count that
      // dockingHoldUntilMeasure arithmetic needs. A wrapped count once stranded a
      // robot at the boundary (BeatClock used to wrap the callback argument at 96;
      // it no longer does). The tick must not depend on the argument either way:
      // here it is deliberately 0 while the true count is 1247.
      (getCurrentMeasure as ReturnType<typeof vi.fn>).mockReturnValueOnce(1247);

      // Re-pinned on the song (roadmap 97 Task 30): a section from 1236 casts company A, so a1, home, enters on the next
      // measure: on 1247 it begins Undocking held to 1248; on 0 it would hold to 1.
      useAudioStore.setState({ bpm: 80 });
      // The opener laid from 1220, so its chorus, laid by the form, runs from 1236 (HOW_BUSY Task 12).
      const chorus = stepSong(openSong(1220, SONG_ENV, SONG_ROSTER), 1236, SONG_ENV, SONG_ROSTER);
      expect(chorus.section).toMatchObject({ index: 1, start: 1236, bars: 24, hold: 2 });
      expect(inFront(chorus.section)).toEqual(['a1', 'a2']);
      setupSongWorld({}, chorus);

      startRobotLifecycle(DEFAULT_LOCALE_ID);
      const tickCallback = (subscribeToMeasure as ReturnType<typeof vi.fn>).mock.calls[0][0];
      tickCallback(0); // an argument that disagrees with the true count; the tick must ignore it

      const updated = useLocaleStore.getState().getRobotById(DEFAULT_LOCALE_ID, 'a1');
      // Must be derived from getCurrentMeasure() (1247), not the callback argument (0).
      expect(updated?.docking).toBe(DockingState.Undocking);
      expect(updated?.dockingHoldUntilMeasure).toBe(1248);

      stopRobotLifecycle();
    });
  });

  // Roadmap 97 Task 32 (Q5: kept): replayLifecycle loops the song step, carrying the song (it looped the shift step
  // from roadmap 94 Task 22).
  describe('replayLifecycle (pure; the song step since roadmap 97 Task 32)', () => {
    /** The seven robots of the song fixture as snapshots, Docked at 50 unless `overrides` says otherwise. */
    const rosterOf = (overrides: Record<string, Partial<SongLifecycleSnapshot>> = {}): SongLifecycleSnapshot[] =>
      Object.keys(SONG_COMPANY_OF).map((id) => ({ id, companyId: SONG_COMPANY_OF[id], docking: DockingState.Docked, batteryLevel: 50, ...overrides[id] }));
    /** stepSongLifecycle in a hand-written loop, from+1 .. to. */
    const handRolled = (roster: SongLifecycleSnapshot[], song: SongState, from: number, to: number, env: SongEnv = SONG_ENV) => {
      let now = { roster, song };
      for (let m = from + 1; m <= to; m++) now = stepSongLifecycle(now.roster, now.song, m, env);
      return now;
    };

    it('a replay of no measures hands back what it was given', () => {
      const roster = rosterOf({ f1: { docking: DockingState.Active } });
      for (const [from, to] of [[110, 110], [110, 105]]) {
        const replayed = replayLifecycle(roster, SONG_INTRO, from, to, SONG_ENV);
        expect(replayed.roster).toBe(roster);
        expect(replayed.song).toBe(SONG_INTRO);
      }
    });

    it('replaying N measures matches stepSongLifecycle N times in a hand-written loop, the song carried', () => {
      const roster = rosterOf({ f1: { docking: DockingState.Active }, f2: { docking: DockingState.Active } });
      const replayed = replayLifecycle(roster, SONG_INTRO, 99, 144, SONG_ENV);
      expect(replayed).toEqual(handRolled(roster, SONG_INTRO, 99, 144));
      // Not vacuous: the song moved on three times, company A came out and went home, company B came out, and the
      // freelancers, out behind both, played on (HOW_BUSY Task 13).
      expect(replayed.song.section).toMatchObject({ index: 3, start: 144, bars: 24, hold: 2 });
      expect(inFront(replayed.song.section)).toEqual(['b1', 'b2']);
      expect(replayed.roster.find((r) => r.id === 'a1')!.docking).toBe(DockingState.Docked);
      expect(replayed.roster.find((r) => r.id === 'b1')!.docking).toBe(DockingState.Active);
      expect(replayed.roster.find((r) => r.id === 'f1')!.docking).toBe(DockingState.Active);
    });

    it('replays measures fromMeasure+1 .. toMeasure inclusive, not fromMeasure itself', () => {
      // a1 plays the chorus and its chorusOutro, its exit 143: recalled on 135 (the lead at 80 BPM is 8), not on 134.
      // (HOW_BUSY Task 13 moved this from f1 in the intro, whose run is now the whole opener.)
      const roster = rosterOf({ a1: { docking: DockingState.Active, exitsAtMeasure: 143 } });
      const a1 = (r: { roster: readonly SongLifecycleSnapshot[] }) => r.roster.find((s) => s.id === 'a1')!.docking;
      expect(a1(replayLifecycle(roster, SONG_CHORUS, 134, 135, SONG_ENV))).toBe(DockingState.Recalled);
      expect(a1(replayLifecycle(roster, SONG_CHORUS, 133, 134, SONG_ENV))).toBe(DockingState.Active);
      expect(replayLifecycle(roster, SONG_CHORUS, 134, 140, SONG_ENV)).toEqual(handRolled(roster, SONG_CHORUS, 134, 140));
    });

    it('imports neither useLocaleStore nor getCurrentMeasure -- unaffected by whatever is in the live store', () => {
      useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, robots: [makeRobot({ id: 'unrelated-robot', batteryLevel: 1 })] } } });
      const roster = rosterOf({ f1: { docking: DockingState.Active } });
      expect(replayLifecycle(roster, SONG_INTRO, 99, 115, SONG_ENV)).toEqual(handRolled(roster, SONG_INTRO, 99, 115));
      expect(getCurrentMeasure).not.toHaveBeenCalled();
    });

    it('hands its environment to every replayed step: the tempo changes the run', () => {
      const roster = rosterOf({ a1: { docking: DockingState.Active }, a2: { docking: DockingState.Active } });
      const fast = { ...SONG_ENV, bpm: 200 };
      const replayed = replayLifecycle(roster, SONG_CHORUS, 111, 200, fast);
      expect(replayed).toEqual(handRolled(roster, SONG_CHORUS, 111, 200, fast));
      expect(replayed).not.toEqual(replayLifecycle(roster, SONG_CHORUS, 111, 200, SONG_ENV));
    });
  });

  // The prove-it (roadmap 97 Task 32, spec §5.1): the live tick and one replay give the same roster and song, field for
  // field, through two section boundaries, an ending and a gap, each checked in the run.
  describe('prove-it: replay matches realtime on the song step (roadmap 97 Task 32)', () => {
    it('a spawned 12-robot roster ticked into its second song and one replay from its start converge', () => {
      const BPM = 80;
      useAudioStore.setState({ bpm: BPM });
      const localeId = 'prove-it-song';
      const coordinates = { x: 40, y: -80 };
      useLocaleStore.setState({ locales: {} });
      useLocaleStore.getState().addLocale('pelagos', {
        id: localeId, attenuationStyleId: 'pelagos', name: localeId, coordinates, dayStartTimestamp: 0, createdAtMeasure: 0, robots: [], actors: [], companies: [],
      });
      spawnInitialRoster(localeId, { bpm: BPM });
      spawnInitialCompanies(localeId);
      const locale = () => useLocaleStore.getState().getLocaleById(localeId)!;
      expect(locale().robots).toHaveLength(MAX_ROBOTS);
      const env: SongEnv = { bpm: BPM, worldKey: '40:-80' };
      const initial = { roster: locale().robots.map(songSnapshotOf), song: locale().song! };

      // Tick until song 1 has played a few bars past its first.
      const timeline: SongState[] = [];
      let m = 0;
      while (timeline.length === 0 || timeline[timeline.length - 1].songIndex < 1 || m < timeline[timeline.length - 1].section.start + 4) {
        m += 1;
        tickRobotLifecycle(localeId, m);
        timeline.push(locale().song!);
      }
      const replayed = replayLifecycle(initial.roster, initial.song, 0, m, env);

      // Field for field, the moves, the battery and the song included.
      expect(locale().robots.map(songSnapshotOf)).toEqual(replayed.roster);
      expect(locale().song).toEqual(replayed.song);

      // What the run went through, read off the live run: at least two boundaries inside the opener, its ending into
      // the gap (a section past its last), and song 1's first section.
      const opener = songOf(env.worldKey, 0);
      const starts = new Set(timeline.filter((s) => s.songIndex === 0).map((s) => s.section.index));
      expect(starts.size).toBeGreaterThanOrEqual(3);
      expect(starts.has(opener.sections.length)).toBe(true);
      expect(timeline[timeline.length - 1]).toMatchObject({ songIndex: 1, section: { index: 0 } });
    });
  });

  // HOW_BUSY Task 14: the prove-it on spells. On every measure, the live tick and one replay from the start (a jump of
  // that many measures) give the same roster and song, through a join and a leave partway, a section boundary, the
  // opener's ending and its gap, and song 1's first bars.
  describe('prove-it on spells: the live tick against one replay, every measure (HOW_BUSY Task 14)', () => {
    it("world -23:69's opener from 100 to 232: the roster and the song equal field for field on every measure", () => {
      useAudioStore.setState({ bpm: 80 });
      const env: SongEnv = { bpm: 80, worldKey: '-23:69' };
      const robots = setupSongWorld({ f1: { docking: DockingState.Active }, f2: { docking: DockingState.Active } }, null, 100, { x: -23, y: 69 });
      const initial = robots.map(songSnapshotOf);
      const opener = openSong(100, env, initial);
      const live = () => useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!;
      const seen = new Map<number, Record<string, DockingState>>();
      for (let m = 100; m <= 232; m++) {
        tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
        const replayed = replayLifecycle(initial, opener, 99, m, env);
        expect(live().robots.map(songSnapshotOf), `m${m}`).toEqual(replayed.roster);
        expect(live().song, `m${m}`).toEqual(replayed.song);
        seen.set(m, Object.fromEntries(live().robots.map((r) => [r.id, r.docking])));
      }
      // Each stretch, read off the live run: company C's chorus spell leaves on 138 (home on 139), then sits out the
      // chorusOutro, the verse and the verseOutro and joins the last chorus on its first bar (THE_SINGER Task 37: was the
      // freelancers, whose spell is the main singer f1's run to the outro's last bar); on the verse's bar line company A,
      // out through the chorusOutro, goes home as company B plays on; everyone is home on the gap's first bar; song 1
      // has begun.
      const at = (m: number, id: string) => seen.get(m)![id];
      expect([at(129, 'c1'), at(130, 'c1'), at(139, 'c1'), at(177, 'c1'), at(178, 'c1')]).toEqual([
        DockingState.Active, DockingState.Recalled, DockingState.Docked, DockingState.Undocking, DockingState.Active,
      ]);
      expect([at(154, 'a1'), at(154, 'b1')]).toEqual([DockingState.Docked, DockingState.Active]);
      expect(Object.values(seen.get(218)!).every((d) => d === DockingState.Docked)).toBe(true);
      expect(live().song).toMatchObject({ songIndex: 1, section: { index: 0, start: 220 } });
    });
  });

  // THE_CATALOGUE Task 18: the prove-it through the endings. On every measure the live tick, handed the boot pin, and one
  // replay from the start under the same pin give the same roster and song, from the opener's last chorus through its
  // ending chorus, the break and song 1's first bars.
  describe('prove-it through an ending: the live tick against one replay, every measure (THE_CATALOGUE Task 18)', () => {
    it.each(['thin', 'fade'] as const)("world 376:-446 under end:%s: the roster and the song equal field for field on every measure", (ending) => {
      useAudioStore.setState({ bpm: 80 });
      const pin: SongPin = { progressions: {}, ending, opensOn: 'end' };
      const env: SongEnv = { ...SONG_ENV, pin };
      const spy = vi.spyOn(debugParams, 'getSongPin').mockReturnValue(pin);
      try {
        const everyoneOut = Object.fromEntries(Object.keys(SONG_COMPANY_OF).map((id) => [id, { docking: DockingState.Active }]));
        const robots = setupSongWorld(everyoneOut, null, 100);
        const initial = robots.map(songSnapshotOf);
        const opened = openSong(100, env, initial);
        const live = () => useLocaleStore.getState().getLocaleById(DEFAULT_LOCALE_ID)!;
        const seen: SongState[] = [];
        for (let m = 100; seen.length === 0 || seen[seen.length - 1].songIndex < 1 || m < seen[seen.length - 1].section.start + 4; m++) {
          if (m > 400) throw new Error('song 1 never began');
          tickRobotLifecycle(DEFAULT_LOCALE_ID, m);
          const replayed = replayLifecycle(initial, opened, 99, m, env);
          expect(live().robots.map(songSnapshotOf), `m${m}`).toEqual(replayed.roster);
          expect(live().song, `m${m}`).toEqual(replayed.song);
          seen.push(live().song!);
        }
        // What the run went through: the last chorus, the ending chorus of the pinned kind, the break, song 1.
        const sections = seen.filter((s, i) => i === 0 || s !== seen[i - 1]).map((s) => [s.songIndex, s.section.index, s.section.ending ?? null]);
        expect(sections).toEqual([[0, 5, null], [0, 6, ending], [0, 7, null], [1, 0, null]]);
      } finally {
        spy.mockRestore();
      }
    });
  });
});

// ========================================
// THE SONG STEP (roadmap 97, docs/specs/SONG_FORM.md §1.8, §1.9, §1.11)
// ========================================
describe('stepSongLifecycle (roadmap 97)', () => {
  // World '376:-446' at 80 BPM (a hold of 2), its opener laid out from measure 100 on the roster below (the fixture case
  // pins it): the intro 100-115 casts the freelancers, the chorus 116-139 company A, the chorusOutro 140-143 borrows
  // the chorus's players, the verse 144-167 company B, the verseOutro 168-171 borrows the verse's, the chorus 172-195
  // and the outro 196-203 company A, the gap 204-205 nobody, and song 1's first section from 206 company C (the
  // companies turn one place a song). Each section's groups are out for all of it (HOW_BUSY Task 13): the chorus and
  // its chorusOutro have the freelancers out behind company A, the verse and its verseOutro behind company B, the last
  // chorus and the outro everyone. So the freelancers' run is 100-203, company A's 116-143 and 172-203, company B's
  // 144-203 and company C's 172-203. The recall lead at 80 BPM is 8 bars. The spells that start or end partway are
  // world -23:69's, in the describe below. (Re-pinned on the walks, CHORD_GRAMMAR Task 13, on the joins, Task 14:
  // the chorusOutro is the connector the join after the chorus lays, and on Gate R2's shorter walks, which laid the
  // verseOutro.)
  const ENV: SongEnv = { bpm: 80, worldKey: '376:-446' };
  const LEAD = 8;
  const COMPANY_OF: Record<string, string | undefined> = { a1: 'A', a2: 'A', b1: 'B', b2: 'B', c1: 'C', f1: undefined, f2: undefined };
  const IDS = Object.keys(COMPANY_OF);
  /** A section laid by hand, for a tempo the fixture is not laid at: `ids` its one group, out for all of it. */
  const laid = (songIndex: number, index: number, start: number, bars: number, ids: string[]): SongState => ({
    songIndex,
    section: { index, start, bars, hold: 2, map: [50, 50], take: 1, groups: [{ ids, from: start, to: start + bars - 1, weight: 1 }], singers: [] },
  });
  /** The opener's section playing on `measure`, laid by the form from 100 at ENV on this roster, so it holds its map,
   *  take and groups (HOW_BUSY Task 12). The fixture case pins the rest. */
  const laidOn = (measure: number): SongState => stepSong(openSong(100, ENV, rosterOf()), measure, ENV, rosterOf());
  const INTRO = laidOn(100);
  const CHORUS = laidOn(116);
  const CHORUS_OUTRO = laidOn(140);
  const LAST_CHORUS = laidOn(172);

  /** The seven robots in roster order, Docked at 50 with no moves unless `overrides` says otherwise. */
  function rosterOf(overrides: Record<string, Partial<SongLifecycleSnapshot>> = {}): SongLifecycleSnapshot[] {
    return IDS.map((id) => ({ id, companyId: COMPANY_OF[id], docking: DockingState.Docked, batteryLevel: 50, ...overrides[id] }));
  }
  /** One step of the roster from `song` at `measure`, and `id`'s snapshot after it. */
  function stepOne(song: SongState, measure: number, overrides: Record<string, Partial<SongLifecycleSnapshot>>, id: string) {
    return stepSongLifecycle(rosterOf(overrides), song, measure, ENV).roster.find((r) => r.id === id)!;
  }
  /** Steps `start` from `song` measure by measure, `from` to `to`, and reads each robot's docking on each measure. */
  function walkRoster(start: SongLifecycleSnapshot[], song: SongState, from: number, to: number, env: SongEnv = ENV) {
    const seen = new Map<number, Record<string, DockingState>>();
    let roster = start;
    let now = song;
    for (let m = from; m <= to; m++) {
      ({ roster, song: now } = stepSongLifecycle(roster, now, m, env));
      seen.set(m, Object.fromEntries(roster.map((r) => [r.id, r.docking])));
    }
    return (measure: number, id: string) => seen.get(measure)![id];
  }
  /** walkRoster on the seven robots, with `overrides`. */
  const walk = (overrides: Record<string, Partial<SongLifecycleSnapshot>>, song: SongState, from: number, to: number) =>
    walkRoster(rosterOf(overrides), song, from, to);
  const isOut = (docking: DockingState) => docking === DockingState.Active || docking === DockingState.Recalled;

  it('the fixture: the opener of world 376:-446 laid out from measure 100 on this roster', () => {
    const fields = (s: SongState) => [s.songIndex, s.section.index, s.section.start, s.section.bars, s.section.hold, inFront(s.section)];
    expect([INTRO, CHORUS, CHORUS_OUTRO, LAST_CHORUS].map(fields)).toEqual([
      [0, 0, 100, 16, 2, ['f2']],
      [0, 1, 116, 24, 2, ['a1', 'a2']],
      [0, 2, 140, 4, 2, ['a1', 'a2']],
      [0, 5, 172, 24, 2, ['a1', 'a2']],
    ]);
    expect(songOf('376:-446', 0).sections.map((s) => s.type)).toEqual(['intro', 'chorus', 'chorusOutro', 'verse', 'verseOutro', 'chorus', 'outro']);
    const ahead = forecast(INTRO, ENV, rosterOf()).map((s) => [s.index, s.start, s.bars, inFront(s)]);
    expect(ahead).toEqual([
      [1, 116, 24, ['a1', 'a2']],
      [2, 140, 4, ['a1', 'a2']],
      [3, 144, 24, ['b1', 'b2']],
      [4, 168, 4, ['b1', 'b2']],
      [5, 172, 24, ['a1', 'a2']],
      [6, 196, 8, ['a1', 'a2']],
      [7, 204, 2, []],
      [0, 206, 24, ['c1']],
    ]);
    // Who is out, each group for the whole section (HOW_BUSY Task 13).
    const whole = (s: LaidSection) => s.groups.every((g) => g.from === s.start && g.to === s.start + s.bars - 1);
    expect([INTRO.section, ...forecast(INTRO, ENV, rosterOf())].every(whole)).toBe(true);
    // f1 is out of every group (the song's main singer, THE_SINGER Task 37); f2 is the freelancers' group alone.
    expect([INTRO.section, ...forecast(INTRO, ENV, rosterOf())].map((s) => s.groups.map((g) => g.ids.join()))).toEqual([
      ['f2'],
      ['a1,a2', 'f2'],
      ['a1,a2', 'f2'],
      ['b1,b2', 'f2'],
      ['b1,b2', 'f2'],
      ['a1,a2', 'f2', 'c1', 'b1,b2'],
      ['a1,a2', 'f2', 'c1', 'b1,b2'],
      [],
      ['c1'],
    ]);
  });

  describe("§1.9's table: the moves the form writes (Task 21; on spells since HOW_BUSY Task 13)", () => {
    it('an Active robot in its spell exits on the last bar of its run, the sections in a row that have it out', () => {
      // The freelancers are out for all of every section of the opener: one run, to the outro's last bar.
      expect(stepOne(INTRO, 101, { f1: { docking: DockingState.Active } }, 'f1').exitsAtMeasure).toBe(203);
      // On through the chorusOutro, which borrows the chorus's players; not the verse's first bar: the verse does not
      // have company A out.
      expect(stepOne(CHORUS, 121, { a1: { docking: DockingState.Active } }, 'a1').exitsAtMeasure).toBe(143);
      // The last chorus and the outro both have company A out: one run.
      expect(stepOne(LAST_CHORUS, 173, { a1: { docking: DockingState.Active } }, 'a1').exitsAtMeasure).toBe(203);
    });

    it('an Active robot in its spell has its exit written again from the form, whatever it carried', () => {
      expect(stepOne(CHORUS, 121, { a1: { docking: DockingState.Active, exitsAtMeasure: 300 } }, 'a1').exitsAtMeasure).toBe(143);
      expect(stepOne(CHORUS, 121, { a1: { docking: DockingState.Active, exitsAtMeasure: 128 } }, 'a1').exitsAtMeasure).toBe(143);
    });

    it('an Active robot outside any spell leaves at once: the lead from now, or an earlier exit it has', () => {
      const none = stepOne(INTRO, 101, { b1: { docking: DockingState.Active } }, 'b1');
      expect(none.exitsAtMeasure).toBe(101 + LEAD);
      expect(none.docking).toBe(DockingState.Recalled);
      expect(none.dockingHoldUntilMeasure).toBe(101 + LEAD + 1);
      const earlier = stepOne(INTRO, 101, { b1: { docking: DockingState.Active, exitsAtMeasure: 103 } }, 'b1');
      expect(earlier.exitsAtMeasure).toBe(103);
      expect(earlier.docking).toBe(DockingState.Recalled);
      expect(earlier.dockingHoldUntilMeasure).toBe(104);
      // A later exit (a forecast the bar line proved wrong) does not keep it out.
      expect(stepOne(INTRO, 101, { b1: { docking: DockingState.Active, exitsAtMeasure: 150 } }, 'b1').exitsAtMeasure).toBe(101 + LEAD);
    });

    it('a Docked robot with a spell to come enters on the first bar of the first section that has it out', () => {
      expect(stepOne(INTRO, 101, {}, 'a1').entersAtMeasure).toBe(116);
      expect(stepOne(INTRO, 101, {}, 'b1').entersAtMeasure).toBe(144);
      // Company C is out behind in the last chorus, before song 1's first section.
      expect(stepOne(INTRO, 101, {}, 'c1').entersAtMeasure).toBe(172);
      // The next song's first section is in the forecast too.
      const GAP = laidOn(204);
      expect(stepOne(GAP, 205, {}, 'c1').entersAtMeasure).toBe(206);
      // From the gap no section to come has company B out: no entrance, and a stale one is dropped.
      const b1 = stepOne(GAP, 205, { b1: { entersAtMeasure: 180, exitsAtMeasure: 175 } }, 'b1');
      expect(b1.entersAtMeasure).toBeUndefined();
      expect(b1.exitsAtMeasure).toBeUndefined();
      expect(b1.docking).toBe(DockingState.Docked);
    });

    it('a Docked robot in its spell enters on the next measure, so it begins Undocking now', () => {
      const f1 = stepOne(INTRO, 101, {}, 'f1');
      expect(f1.entersAtMeasure).toBe(102);
      expect(f1.docking).toBe(DockingState.Undocking);
      expect(f1.dockingHoldUntilMeasure).toBe(102);
    });

    it('an Undocking or a Recalled robot keeps its hold and its moves', () => {
      const a1 = stepOne(INTRO, 105, { a1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 116, entersAtMeasure: 116 } }, 'a1');
      expect([a1.docking, a1.dockingHoldUntilMeasure, a1.entersAtMeasure]).toEqual([DockingState.Undocking, 116, 116]);
      // In its spell, so an Active robot would have its exit written as 203: a Recalled one keeps its own.
      const f1 = stepOne(INTRO, 102, { f1: { docking: DockingState.Recalled, dockingHoldUntilMeasure: 104, exitsAtMeasure: 103 } }, 'f1');
      expect([f1.docking, f1.dockingHoldUntilMeasure, f1.exitsAtMeasure]).toEqual([DockingState.Recalled, 104, 103]);
    });
  });

  // World -23:69's opener at 80 BPM laid by the form from 100 on the same seven robots (the Task 13 fixture case pins
  // it): the intro 100-119 has the freelancers out; the chorus 120-149 companies A and B whole and the freelancers to
  // 138; the chorusOutro 150-153 borrows A and B; the verse 154-173 company B whole and company A from 162; the
  // verseOutro 174-177 borrows those two; the last chorus 178-207 and the outro 208-217 everyone; the gap 218-219;
  // song 1's verse from 220 company C. The lead is 8 bars. (CHORD_GRAMMAR Task 14 moved this from world 4:18, whose
  // opener the joins left with no spell starting or ending partway; Gate R2's shorter walks kept its sections and
  // spells and shortened each. The bands, Task 33, walked world -64:-114's opener with no connector, and moved it to
  // -89:171; the bV7 strike, Task 40, joined -89:171's chorus to its verse with no connector: -23:69 lays the same
  // joins, the same leave and join partway, and no freelancer in the verse, and song 1 opens on a verse with company C
  // out where -89:171's intro had the freelancers.)
  const SPELL_ENV: SongEnv = { bpm: 80, worldKey: '-23:69' };
  const spellOn = (measure: number): SongState => stepSong(openSong(100, SPELL_ENV, rosterOf()), measure, SPELL_ENV, rosterOf());
  const S_INTRO = spellOn(100);
  const S_CHORUS = spellOn(120);
  const S_VERSE = spellOn(154);
  const S_OUTRO = spellOn(208);
  const S_GAP = spellOn(218);
  /** One step of the seven robots on world -23:69 from `song` at `measure`, and `id`'s snapshot after it. */
  const stepIn = (song: SongState, measure: number, overrides: Record<string, Partial<SongLifecycleSnapshot>>, id: string) =>
    stepSongLifecycle(rosterOf(overrides), song, measure, SPELL_ENV).roster.find((r) => r.id === id)!;

  describe("HOW_BUSY §1.11's table: the moves read off spells (Task 13)", () => {
    const out = { docking: DockingState.Active };

    it('the fixture: world -23:69 from 100 at 80 BPM, each section its groups and their spells', () => {
      const spells = (s: SongState) => [s.section.index, s.section.start, s.section.bars, s.section.groups.map((g) => [g.ids.join(), g.from, g.to])];
      // THE_SINGER Task 37: f1 is the main singer and f2 the chorus singer (kind two), both out of the groups; the
      // freelancers' partway spell is company C's chorus spell (120 to 138), and the groups behind carry it.
      expect([S_INTRO, S_CHORUS, S_VERSE, S_OUTRO, S_GAP].map(spells)).toEqual([
        [0, 100, 20, [['b1,b2', 100, 119]]],
        [1, 120, 30, [['a1,a2', 120, 149], ['b1,b2', 120, 149], ['c1', 120, 138]]],
        [3, 154, 20, [['b1,b2', 154, 173], ['a1,a2', 162, 173]]],
        [6, 208, 10, [['a1,a2', 208, 217], ['b1,b2', 208, 217], ['c1', 208, 217]]],
        [7, 218, 2, []],
      ]);
      // The connectors the joins lay borrow the players of the section beside them, each for all of it.
      expect(spells(spellOn(150))).toEqual([2, 150, 4, [['a1,a2', 150, 153], ['b1,b2', 150, 153]]]);
      expect(spells(spellOn(174))).toEqual([4, 174, 4, [['b1,b2', 174, 177], ['a1,a2', 174, 177]]]);
      expect(spells(spellOn(178))[3]).toEqual([['a1,a2', 178, 207], ['b1,b2', 178, 207], ['c1', 178, 207]]);
      expect(forecast(S_GAP, SPELL_ENV, rosterOf()).map((s) => [s.index, s.start, s.groups.map((g) => g.ids.join())])).toEqual([[0, 220, ['c1']]]);
    });

    it("Active, inside its spell: its exit is the last bar of its run, carried on only into a spell that starts on the next section's first bar", () => {
      // The main singer f1 is out on every bar of the opener: its run is the whole of it, to the gap (THE_SINGER Task 37).
      expect(stepIn(S_INTRO, 101, { f1: out }, 'f1').exitsAtMeasure).toBe(217);
      // Company C's chorus spell ends partway, on 138; nothing of it starts on the chorusOutro's first bar: not carried.
      expect(stepIn(S_CHORUS, 125, { c1: out }, 'c1').exitsAtMeasure).toBe(138);
      // Company A ends the chorusOutro on its last bar, and joins the verse on 162: not carried. Company B has the
      // verse from its first bar: carried on through it, the verseOutro, the last chorus and the outro, to the gap.
      expect(stepIn(S_CHORUS, 125, { a1: out }, 'a1').exitsAtMeasure).toBe(153);
      expect(stepIn(S_CHORUS, 125, { b1: out }, 'b1').exitsAtMeasure).toBe(217);
      // Company A from 162 to the verse's end, then the verseOutro, the last chorus and the outro whole: one run, to
      // the gap.
      expect(stepIn(S_VERSE, 163, { a1: out }, 'a1').exitsAtMeasure).toBe(217);
      expect(stepIn(S_VERSE, 155, { b2: out }, 'b2').exitsAtMeasure).toBe(217);
      // Written again from the form, whatever it carried.
      expect(stepIn(S_CHORUS, 125, { c1: { ...out, exitsAtMeasure: 300 } }, 'c1').exitsAtMeasure).toBe(138);
      expect(stepIn(S_CHORUS, 125, { c1: { ...out, exitsAtMeasure: 130 } }, 'c1').exitsAtMeasure).toBe(138);
    });

    it('Active, outside any spell on the measure: it leaves at once, on the lead from now or an earlier exit it has', () => {
      // Before its spell in the section playing (company A from 162).
      const early = stepIn(S_VERSE, 155, { a1: out }, 'a1');
      expect([early.exitsAtMeasure, early.docking, early.dockingHoldUntilMeasure]).toEqual([155 + LEAD, DockingState.Recalled, 155 + LEAD + 1]);
      expect(stepIn(S_VERSE, 157, { a1: { ...out, exitsAtMeasure: 217 } }, 'a1').exitsAtMeasure).toBe(157 + LEAD);
      // After its spell in the section playing, with the exit it had.
      const late = stepIn(S_CHORUS, 140, { c1: { ...out, exitsAtMeasure: 138 } }, 'c1');
      expect([late.exitsAtMeasure, late.docking, late.dockingHoldUntilMeasure]).toEqual([138, DockingState.Recalled, 141]);
    });

    it('Docked, inside its spell: it enters on the next measure, so it begins Undocking now', () => {
      const f1 = stepIn(S_CHORUS, 125, {}, 'f1');
      expect([f1.entersAtMeasure, f1.docking, f1.dockingHoldUntilMeasure]).toEqual([126, DockingState.Undocking, 126]);
      expect(stepIn(S_VERSE, 163, {}, 'a2').entersAtMeasure).toBe(164);
      // On its spell's last bar the spell is not over yet.
      expect(stepIn(S_CHORUS, 138, {}, 'f2').entersAtMeasure).toBe(139);
    });

    it("Docked, with a spell to come: it enters on that spell's first bar, later in the section playing before any in the sections to come", () => {
      expect(stepIn(S_VERSE, 155, {}, 'a2').entersAtMeasure).toBe(162);
      expect(stepIn(S_VERSE, 157, {}, 'a1').entersAtMeasure).toBe(162);
      // Its spell in the section playing is over: the first in the sections to come, past the chorusOutro, the verse
      // and the verseOutro, which have no freelancer.
      expect(stepIn(S_CHORUS, 139, {}, 'c1').entersAtMeasure).toBe(178);
      expect(stepIn(S_VERSE, 157, {}, 'f2').entersAtMeasure).toBe(178);
      // None in the sections to come before the last chorus but company C's, which is out in the chorus now (120 to 138):
      // from the verse, its first is the last chorus's.
      expect(stepIn(S_VERSE, 157, {}, 'c1').entersAtMeasure).toBe(178);
      // Song 1 opens on a verse with company C out.
      expect(stepIn(S_GAP, 219, {}, 'c1').entersAtMeasure).toBe(220);
      // None to come: no entrance, a stale one dropped, its exit spent. Song 1's verse has no freelancer.
      const f2 = stepIn(S_GAP, 219, { f2: { entersAtMeasure: 182, exitsAtMeasure: 217 } }, 'f2');
      expect([f2.entersAtMeasure, f2.exitsAtMeasure, f2.docking]).toEqual([undefined, undefined, DockingState.Docked]);
    });

    it('Undocking or Recalled: it keeps its hold and its moves', () => {
      const f1 = stepIn(S_CHORUS, 127, { f1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 129, entersAtMeasure: 129 } }, 'f1');
      expect([f1.docking, f1.dockingHoldUntilMeasure, f1.entersAtMeasure]).toEqual([DockingState.Undocking, 129, 129]);
      // Inside its spell, so an Active robot would have its exit written as 138: a Recalled one keeps its own.
      const f2 = stepIn(S_CHORUS, 130, { f2: { docking: DockingState.Recalled, dockingHoldUntilMeasure: 133, exitsAtMeasure: 132 } }, 'f2');
      expect([f2.docking, f2.dockingHoldUntilMeasure, f2.exitsAtMeasure]).toEqual([DockingState.Recalled, 133, 132]);
    });

    it('a group that joins partway begins Undocking one bar before its spell and lands Active on its first bar, whole', () => {
      // Company A plays the chorus and its chorusOutro out and goes home on the verse's bar line, then joins the
      // verse on 162.
      const at = walkRoster(rosterOf({ f1: out, f2: out }), S_INTRO, 100, 166, SPELL_ENV);
      for (const id of ['a1', 'a2']) {
        expect([at(154, id), at(160, id), at(161, id), at(162, id)], id).toEqual([
          DockingState.Docked, DockingState.Docked, DockingState.Undocking, DockingState.Active,
        ]);
      }
      // Whole: a group's robots are in one state on every measure.
      for (let m = 100; m <= 166; m++) {
        expect(at(m, 'a1'), `m${m}`).toBe(at(m, 'a2'));
      }
    });

    it('a group that leaves partway is recalled the lead before its last bar and lands Docked on the bar line after it, as the others play on', () => {
      // Company C's chorus spell (120 to 138) is the partway one now (THE_SINGER Task 37: the freelancers' was). Walked
      // from the chorus, where it is out.
      const at = walkRoster(rosterOf({ c1: { docking: DockingState.Active } }), S_CHORUS, 121, 158, SPELL_ENV);
      expect([at(138 - LEAD - 1, 'c1'), at(138 - LEAD, 'c1'), at(138, 'c1'), at(139, 'c1')]).toEqual([
        DockingState.Active, DockingState.Recalled, DockingState.Recalled, DockingState.Docked,
      ]);
      // Companies A and B play the chorus and its chorusOutro to the end: A goes home on the verse's bar line, and B,
      // in the verse from its first bar, plays on.
      for (const id of ['a1', 'a2', 'b1']) {
        for (let m = 139; m <= 153; m++) expect(isOut(at(m, id)), `${id} m${m}`).toBe(true);
      }
      expect([at(154, 'a1'), at(154, 'a2'), at(154, 'b1')]).toEqual([DockingState.Docked, DockingState.Docked, DockingState.Active]);
      // Home for the rest of the chorus; company C stays home through the chorusOutro and into the verse, which has none.
      for (let m = 139; m <= 158; m++) expect(at(m, 'c1'), `m${m}`).toBe(DockingState.Docked);
    });
  });

  describe('the lifecycle on spells, end to end (HOW_BUSY Task 14)', () => {
    const out = { docking: DockingState.Active };
    // THE_SINGER Task 37: f1 and f2 are the song's singers, each out on its own spells, so each is a group of its own here.
    const GROUPS = [['a1', 'a2'], ['b1', 'b2'], ['c1'], ['f1'], ['f2']];
    /** Every robot's docking on every measure of world -23:69 from 100 to 232, the robots the intro has out on its first
     *  bar as the start has them (company B, and the main singer f1): two songs' sections, the opener's ending and its gap. */
    const run = () => walkRoster(rosterOf({ b1: out, b2: out, f1: out }), S_INTRO, 100, 232, SPELL_ENV);

    it('a group out in two sections in a row stays out across the bar line, and goes home on the bar line after its run', () => {
      const at = run();
      // Company B has the chorus (120-149), the chorusOutro, the verse (154-173), the verseOutro and the last chorus
      // (178-207) whole, then the outro; company A joins the verse on 162 and plays on into the last chorus. One run
      // each, to the outro's last bar.
      for (const id of ['b1', 'b2', 'a1', 'a2']) {
        const from = id[0] === 'b' ? 120 : 162;
        for (let m = from; m < 217 - LEAD; m++) expect(at(m, id), `${id} m${m}`).toBe(DockingState.Active);
        expect([at(217 - LEAD, id), at(217, id), at(218, id)], id).toEqual([DockingState.Recalled, DockingState.Recalled, DockingState.Docked]);
      }
      // World 376:-446's freelancers are out whole in all seven sections of its opener: across six bar lines.
      const opener = walk({ f1: out, f2: out }, INTRO, 100, 204);
      for (let m = 100; m < 203 - LEAD; m++) expect(opener(m, 'f1'), `m${m}`).toBe(DockingState.Active);
      expect([opener(203 - LEAD, 'f1'), opener(204, 'f1')]).toEqual([DockingState.Recalled, DockingState.Docked]);
    });

    it('a group behind stays out through a section that borrows its groups, and goes home after it, not before', () => {
      // World 376:-446's opener: its last chorus 172-195 has company A in front and the freelancers, company C and
      // company B behind, each for all of it; the outro 196-203 borrows all four for all of it.
      const ahead = forecast(LAST_CHORUS, ENV, rosterOf());
      const sections = songOf('376:-446', 0).sections;
      expect([LAST_CHORUS.section, ahead[0]].map((s) => sections[s.index].type)).toEqual(['chorus', 'outro']);
      for (const s of [LAST_CHORUS.section, ahead[0]]) {
        expect(s.groups.map((g) => [g.ids.join(), g.from, g.to])).toEqual(
          ['a1,a2', 'f2', 'c1', 'b1,b2'].map((ids) => [ids, s.start, s.start + s.bars - 1]),
        );
      }
      const at = walk(Object.fromEntries(outOn(LAST_CHORUS.section, 172).map((id) => [id, out])), LAST_CHORUS, 172, 204);
      // C and B, behind: out through the outro, home on the gap's bar line, not on the outro's.
      for (const id of ['c1', 'b1', 'b2']) {
        for (let m = 172; m <= 203; m++) expect(isOut(at(m, id)), `${id} m${m}`).toBe(true);
        expect([at(203 - LEAD - 1, id), at(203 - LEAD, id), at(204, id)], id).toEqual([
          DockingState.Active, DockingState.Recalled, DockingState.Docked,
        ]);
      }
      // The connector the join after the first chorus lays (docs/specs/CHORD_GRAMMAR.md §1.7), the chorusOutro
      // 140-143, borrows the chorus's players the same way: the freelancers behind company A, out through it, and
      // company A home on the verse's bar line after it, not on the chorus's. (THE_SINGER Task 37: the freelancers
      // behind are f2, the group; f1 is the main singer, out throughout.)
      expect(CHORUS_OUTRO.section.groups.map((g) => [g.ids.join(), g.from, g.to])).toEqual([['a1,a2', 140, 143], ['f2', 140, 143]]);
      const chorus = walk({ a1: out, a2: out, f1: out, f2: out }, CHORUS, 116, 144);
      for (let m = 140; m <= 143; m++) for (const id of ['a1', 'f2']) expect(isOut(chorus(m, id)), `${id} m${m}`).toBe(true);
      expect([chorus(144, 'a1'), chorus(144, 'f2')]).toEqual([DockingState.Docked, DockingState.Active]);
    });

    it('a group comes out and goes home whole, each on one bar line: its spell’s first bar, or the bar after its run', () => {
      const at = run();
      const sections = [S_INTRO.section, ...forecast(S_INTRO, SPELL_ENV, rosterOf())];
      const landed = { active: [] as string[], docked: [] as string[] };
      for (const group of GROUPS) {
        // Whole: a group's robots are in one state on every measure.
        for (let m = 100; m <= 232; m++) for (const id of group) expect(at(m, id), `${id} m${m}`).toBe(at(m, group[0]));
        const id = group[0];
        // A group's spells and a singer's, in every section (THE_SINGER Task 37).
        const spells = sections.flatMap((s) => [
          ...s.groups.filter((g) => g.ids.includes(id)),
          ...s.singers.filter((g) => g.id === id),
        ]);
        for (let m = 101; m <= 232; m++) {
          if (at(m - 1, id) === DockingState.Undocking && at(m, id) === DockingState.Active) {
            expect(spells.map((g) => g.from), `${id} lands Active on ${m}`).toContain(m);
            landed.active.push(`${id}@${m}`);
          }
          if (at(m - 1, id) === DockingState.Recalled && at(m, id) === DockingState.Docked) {
            expect(spells.map((g) => g.to + 1), `${id} lands Docked on ${m}`).toContain(m);
            landed.docked.push(`${id}@${m}`);
          }
        }
      }
      // Read off the run: the joins and the leave partway, the section bar lines, the ending.
      // THE_SINGER Task 37: company B is out from the intro through the chorus, so it lands nowhere on 120; company C's
      // chorus spell lands on 120 and its last-chorus spell on 178; the main singer f1 lands on song 1's first bar, 220,
      // and the chorus singer f2 on the chorus (120) and the last chorus (178).
      expect(landed.active).toEqual(['a1@120', 'a1@162', 'c1@120', 'c1@178', 'c1@220', 'f1@220', 'f2@120', 'f2@178']);
      expect(landed.docked).toEqual(['a1@154', 'a1@218', 'b1@218', 'c1@139', 'c1@218', 'f1@218', 'f2@154', 'f2@218']);
    });

    it('the ending and the gap as today: everyone home on the bar line after the outro, nobody out in the gap, and somebody out on every bar of a section', () => {
      const at = run();
      for (const id of IDS) expect(at(218, id), id).toBe(DockingState.Docked);
      for (let m = 218; m <= 219; m++) for (const id of IDS) expect(isOut(at(m, id)), `${id} m${m}`).toBe(false);
      for (let m = 100; m <= 232; m++) if (m < 218 || m > 219) expect(IDS.some((id) => isOut(at(m, id))), `m${m}`).toBe(true);
      // Song 1's verse has company C out: home on the break's first bar, it comes back on the song's first.
      expect([at(218, 'c1'), at(219, 'c1'), at(220, 'c1')]).toEqual([DockingState.Docked, DockingState.Undocking, DockingState.Active]);
    });
  });

  describe('the four transitions (Task 21, spec §1.9)', () => {
    it('Docked becomes Undocking the measure before its entrance and Active on it', () => {
      const at = walk({}, INTRO, 100, 144);
      expect([at(114, 'a1'), at(115, 'a1'), at(116, 'a1')]).toEqual([DockingState.Docked, DockingState.Undocking, DockingState.Active]);
      expect([at(142, 'b1'), at(143, 'b1'), at(144, 'b1')]).toEqual([DockingState.Docked, DockingState.Undocking, DockingState.Active]);
    });

    it('Active becomes Recalled the lead before its exit and Docked on the bar line after it', () => {
      // Company A plays the chorus and its chorusOutro, its exit 143 (HOW_BUSY Task 13 moved this from f1, whose run is
      // now the opener).
      const at = walk({ a1: { docking: DockingState.Active }, a2: { docking: DockingState.Active } }, CHORUS, 116, 144);
      expect(at(143 - LEAD - 1, 'a1')).toBe(DockingState.Active);
      expect(at(143 - LEAD, 'a1')).toBe(DockingState.Recalled);
      expect(at(143, 'a1')).toBe(DockingState.Recalled);
      expect(at(144, 'a1')).toBe(DockingState.Docked);
      // Roadmap 107 Task 24j1: the step lands it Docked with its hold kept, the bar line it was due to dock on.
      const a1 = stepOne(CHORUS_OUTRO, 144, { a1: { docking: DockingState.Recalled, dockingHoldUntilMeasure: 144, exitsAtMeasure: 143 } }, 'a1');
      expect([a1.docking, a1.dockingHoldUntilMeasure]).toEqual([DockingState.Docked, 144]);
    });

    it('at a boundary the leavers land Docked and the arrivals land Active on one measure', () => {
      // Company A comes out for the chorus and goes as company B comes out for the verse; the freelancers, out behind
      // both, play on (HOW_BUSY Task 13: the intro's players no longer go home on the chorus's bar line).
      const at = walk({ f1: { docking: DockingState.Active }, f2: { docking: DockingState.Active } }, INTRO, 100, 144);
      expect(IDS.map((id) => at(115, id))).toEqual([
        DockingState.Undocking, DockingState.Undocking, DockingState.Docked, DockingState.Docked, DockingState.Docked,
        DockingState.Active, DockingState.Active,
      ]);
      expect(IDS.map((id) => at(116, id))).toEqual([
        DockingState.Active, DockingState.Active, DockingState.Docked, DockingState.Docked, DockingState.Docked,
        DockingState.Active, DockingState.Active,
      ]);
      expect(IDS.map((id) => at(143, id))).toEqual([
        DockingState.Recalled, DockingState.Recalled, DockingState.Undocking, DockingState.Undocking, DockingState.Docked,
        DockingState.Active, DockingState.Active,
      ]);
      expect(IDS.map((id) => at(144, id))).toEqual([
        DockingState.Docked, DockingState.Docked, DockingState.Active, DockingState.Active, DockingState.Docked,
        DockingState.Active, DockingState.Active,
      ]);
    });
  });

  describe('a run, the ending, the gap and the next song (Task 22, spec §1.9, §1.11)', () => {
    it('a robot cast by two sections in a row is not recalled between them, and exits on the later one’s last bar', () => {
      // The last chorus (172-195) and the outro (196-203) both cast company A.
      const at = walk({ a1: { docking: DockingState.Active }, a2: { docking: DockingState.Active } }, LAST_CHORUS, 172, 204);
      for (let m = 172; m < 203 - LEAD; m++) expect(at(m, 'a1'), `m${m}`).toBe(DockingState.Active);
      expect(at(203 - LEAD, 'a1')).toBe(DockingState.Recalled);
      expect(at(203, 'a2')).toBe(DockingState.Recalled);
      expect(at(204, 'a1')).toBe(DockingState.Docked);
    });

    it('at an ending every robot out lands Docked on the gap’s first bar, and nobody is out on any bar of the gap', () => {
      // Company A plays the song out; company B, out from an earlier section, is let go at once.
      const out = { docking: DockingState.Active };
      const at = walk({ a1: out, a2: out, b1: out, b2: out }, LAST_CHORUS, 172, 205);
      for (const id of IDS) expect(at(204, id) === DockingState.Docked || id === 'c1', id).toBe(true);
      for (let m = 204; m <= 205; m++) for (const id of IDS) expect(isOut(at(m, id)), `${id} m${m}`).toBe(false);
    });

    it('the next song’s first cast begins Undocking on the gap’s last bar and lands Active on the song’s first bar', () => {
      const at = walk({}, LAST_CHORUS, 172, 206);
      expect([at(204, 'c1'), at(205, 'c1'), at(206, 'c1')]).toEqual([DockingState.Docked, DockingState.Undocking, DockingState.Active]);
      // Nobody else: song 1's first section casts company C, and its main singer f1 (THE_SINGER Task 37; was C alone).
      expect(IDS.filter((id) => at(206, id) === DockingState.Active)).toEqual(['c1', 'f1']);
    });

    it.each([20, 60])(
      'at %i BPM a robot out on a song’s last bar and in the next song’s first group is Active on its first bar (THE_CATALOGUE §1.7)',
      (bpm) => {
        // Two companies and no freelancers: company A has the opener's chorus and outro, and song 1's first section
        // (it takes the verse there, and the verse intro and the intro read it). Under 72 BPM five seconds round to one
        // bar or none, and the break is its floor of two: the outro 184-187 (section 6, after the chorusOutro and the
        // verseOutro the joins lay), the break 188-189, song 1 from 190.
        const env: SongEnv = { bpm, worldKey: '376:-446' };
        const roster = ['a1', 'a2', 'b1', 'b2'].map((id) => ({
          id,
          companyId: id[0].toUpperCase(),
          docking: id[0] === 'a' ? DockingState.Active : DockingState.Docked,
          batteryLevel: 50,
        }));
        const outro = laid(0, 6, 184, 4, ['a1', 'a2']);
        const [, first] = forecast(outro, env, roster);
        expect([first.index, inFront(first)]).toEqual([0, ['a1', 'a2']]);

        const at = walkRoster(roster, outro, 184, 192, env);
        expect([at(187, 'a1'), at(188, 'a1')]).toEqual([DockingState.Recalled, DockingState.Docked]);
        // Home on the break's first bar, it begins Undocking on the break's last and lands on the song's first.
        expect([at(first.start - 1, 'a1'), at(first.start, 'a1')]).toEqual([DockingState.Undocking, DockingState.Active]);
        expect(first.start).toBe(190);
      },
    );
  });

  // THE_CATALOGUE Task 18 (docs/specs/THE_CATALOGUE.md §1.10, §1.11): the endings through the song step, no lifecycle
  // code of their own. World 376:-446 at 80 BPM on the seven robots, pinned to end every song thinning or fading, so it
  // opens on the opener's last chorus (100-123), every group out for all of it: company A in front, the freelancers,
  // company C, company B. Then the ending chorus from 124, the break and song 1's verse, company C alone.
  describe('the endings and the break through the step (THE_CATALOGUE Task 18)', () => {
    const pinned = (ending: 'thin' | 'fade'): SongEnv => ({ ...ENV, pin: { progressions: {}, ending, opensOn: 'end' } });
    const everyoneOut = Object.fromEntries(IDS.map((id) => [id, { docking: DockingState.Active }]));
    /** The opener's last chorus under `env`'s pin, the three sections after it, and every robot's docking on every
     *  measure from 100 to song 1's third bar, everyone out on 100. */
    function runThrough(env: SongEnv) {
      const lastChorus = openSong(100, env, rosterOf());
      const [ending, gap, next] = forecast(lastChorus, env, rosterOf());
      const at = walkRoster(rosterOf(everyoneOut), lastChorus, 100, next.start + 2, env);
      return { lastChorus, ending, gap, next, at };
    }

    it('the fixture: under end:thin the last chorus 100-123, the ending 124-155 its four groups leaving last laid first, the break 156-157', () => {
      const { lastChorus, ending, gap, next } = runThrough(pinned('thin'));
      const spells = (s: LaidSection) => s.groups.map((g) => [g.ids.join(), g.from, g.to]);
      expect([lastChorus.songIndex, lastChorus.section.index, lastChorus.section.start, lastChorus.section.bars]).toEqual([0, 5, 100, 24]);
      // THE_SINGER Task 37: f1 is the main singer, out of the groups; f2 is the freelancers' group.
      expect(spells(lastChorus.section)).toEqual([['a1,a2', 100, 123], ['f2', 100, 123], ['c1', 100, 123], ['b1,b2', 100, 123]]);
      expect([ending.index, ending.start, ending.bars, ending.ending]).toEqual([6, 124, 32, 'thin']);
      // Sixteen chords at a hold of 2: B through chord 4, C through 8, the freelancers through 12, A through 16.
      expect(spells(ending)).toEqual([['a1,a2', 124, 155], ['f2', 124, 147], ['c1', 124, 139], ['b1,b2', 124, 131]]);
      expect([gap.index, gap.start, gap.bars, gap.groups]).toEqual([7, 156, 2, []]);
      expect([next.index, next.start, spells(next)]).toEqual([0, 158, [['c1', 158, 181]]]);
    });

    it('a thinning ending: each group is recalled the lead before its own last bar and lands Docked on the bar line after it, the others playing on', () => {
      const { ending, at } = runThrough(pinned('thin'));
      for (const group of ending.groups) {
        for (const id of group.ids) {
          // Out from the last chorus's first bar, one run through the bar line into the ending, to its own last bar.
          for (let m = 100; m < group.to - LEAD; m++) expect(at(m, id), `${id} m${m}`).toBe(DockingState.Active);
          expect([at(group.to - LEAD, id), at(group.to, id), at(group.to + 1, id)], id).toEqual([
            DockingState.Recalled, DockingState.Recalled, DockingState.Docked,
          ]);
        }
        // The groups laid before it are still out on the bar line it goes home on.
        for (const other of ending.groups.filter((g) => g.to > group.to)) {
          for (const id of other.ids) expect(isOut(at(group.to + 1, id)), `${id} on ${group.to + 1}`).toBe(true);
        }
      }
      // The group in front plays to the song's last bar, 155; company B, laid last, goes first, on 132.
      expect(ending.groups.map((g) => g.to + 1)).toEqual([156, 148, 140, 132]);
    });

    it('a thinning ending: nobody is out in the break, and song 1 begins with its own group', () => {
      const { gap, next, at } = runThrough(pinned('thin'));
      for (let m = gap.start; m < next.start; m++) for (const id of IDS) expect(isOut(at(m, id)), `${id} m${m}`).toBe(false);
      // Company C, home since 140, comes back on song 1's first bar, Undocking on the break's last.
      expect([at(140, 'c1'), at(157, 'c1'), at(158, 'c1')]).toEqual([DockingState.Docked, DockingState.Undocking, DockingState.Active]);
      // Song 1's first section casts company C and its main singer f1 (THE_SINGER Task 37; was C alone).
      expect(IDS.filter((id) => isOut(at(158, id)))).toEqual(['c1', 'f1']);
    });

    it('a master fade: every robot out is recalled the lead before the song s last bar and lands Docked on the bar line after it', () => {
      const { ending, gap, next, at } = runThrough(pinned('fade'));
      // Twelve chords at a hold of 2: 124-147, everyone out for all of it; the break after it is faded.
      expect([ending.index, ending.start, ending.bars, ending.ending]).toEqual([6, 124, 24, 'fade']);
      expect(ending.groups.every((g) => g.from === 124 && g.to === 147)).toBe(true);
      // The main singer f1 is laid beside the groups, out for the whole ending (a master fade keeps every spell whole).
      expect(ending.singers.map((s) => s.id)).toEqual(['f1']);
      expect(ending.groups.flatMap((g) => g.ids).sort()).toEqual(IDS.filter((id) => id !== 'f1').sort());
      expect([gap.start, gap.faded]).toEqual([148, true]);
      for (const id of IDS) {
        for (let m = 100; m < 147 - LEAD; m++) expect(at(m, id), `${id} m${m}`).toBe(DockingState.Active);
        expect([at(147 - LEAD, id), at(147, id), at(148, id)], id).toEqual([DockingState.Recalled, DockingState.Recalled, DockingState.Docked]);
      }
      for (let m = 148; m < next.start; m++) for (const id of IDS) expect(isOut(at(m, id)), `${id} m${m}`).toBe(false);
      expect([next.start, at(next.start, 'c1')]).toEqual([150, DockingState.Active]);
    });
  });

  describe('a company changed inside the lead, and a tempo jump (Task 23, spec §1.8, §1.9)', () => {
    /** Steps the seven robots from `song`, `from` to `to`, `edit` applied to the roster before each tick and the tempo
     *  `bpmAt` the measure, and reads each robot's snapshot on each measure. */
    function drive(
      overrides: Record<string, Partial<SongLifecycleSnapshot>>,
      song: SongState,
      from: number,
      to: number,
      edit: (measure: number, roster: SongLifecycleSnapshot[]) => SongLifecycleSnapshot[] = (_, r) => r,
      bpmAt: (measure: number) => number = () => ENV.bpm,
    ) {
      const seen = new Map<number, SongLifecycleSnapshot[]>();
      let roster = rosterOf(overrides);
      let now = song;
      for (let m = from; m <= to; m++) {
        ({ roster, song: now } = stepSongLifecycle(edit(m, roster), now, m, { ...ENV, bpm: bpmAt(m) }));
        seen.set(m, roster);
      }
      return (measure: number, id: string) => seen.get(measure)!.find((r) => r.id === id)!;
    }
    /** `id` moved to `companyId` (undefined: a freelancer) on the tick of `measure` and after. */
    const moveOn = (measure: number, id: string, companyId: string | undefined) => (m: number, roster: SongLifecycleSnapshot[]) =>
      m === measure ? roster.map((r) => (r.id === id ? { ...r, companyId } : r)) : roster;

    // HOW_BUSY Task 13 moved these three from f1 on the intro's bar line to a1 on the verse's: the freelancers are out
    // behind company A in the chorus now, so f1 joining or leaving A there changed nothing.
    const out = { docking: DockingState.Active };

    it('a robot recalled on the forecast that the bar line’s groups have out lands Docked on its hold, then comes straight back out', () => {
      // a1 plays the chorus and its chorusOutro and is recalled on 135 for the verse, which has company B and the
      // freelancers out. On the bar line it joins the freelancers.
      const at = drive({ a1: out, a2: out }, CHORUS, 116, 207, moveOn(144, 'a1', undefined));
      expect(at(134, 'a1').docking).toBe(DockingState.Active);
      expect(at(135, 'a1').docking).toBe(DockingState.Recalled);
      expect(at(144, 'a1').docking).toBe(DockingState.Docked);
      expect(at(145, 'a1').docking).toBe(DockingState.Undocking);
      expect(at(146, 'a1').docking).toBe(DockingState.Active);
      // Not stuck: out with the freelancers for the rest of their run, home on the bar line after it with them.
      for (let m = 146; m < 203 - LEAD; m++) expect(at(m, 'a1').docking, `m${m}`).toBe(DockingState.Active);
      expect([at(204, 'a1').docking, at(204, 'f1').docking]).toEqual([DockingState.Docked, DockingState.Docked]);
    });

    it('a robot recalled on the forecast that the bar line’s groups have out changes one state a measure', () => {
      const at = drive({ a1: out, a2: out }, CHORUS, 116, 176, moveOn(144, 'a1', undefined));
      const order = [DockingState.Docked, DockingState.Undocking, DockingState.Active, DockingState.Recalled];
      const changes = new Set<number>();
      for (let m = 117; m <= 176; m++) {
        const step = (order.indexOf(at(m, 'a1').docking) - order.indexOf(at(m - 1, 'a1').docking) + 4) % 4;
        expect(step, `m${m}`).toBeLessThanOrEqual(1);
        if (step === 1) changes.add(m);
      }
      // Not vacuous: it went all the way round.
      expect([...changes]).toEqual([135, 144, 145, 146]);
    });

    it('a robot left Active that the bar line’s groups do not have out is recalled on that tick, held the lead and one bar', () => {
      // a1 joins the freelancers inside the chorus, so the forecast keeps it out for the verse with them. On the bar
      // line it is back in company A, and the verse is laid without it.
      const join = moveOn(121, 'a1', undefined);
      const leave = moveOn(144, 'a1', 'A');
      const at = drive({ a1: out, a2: out }, CHORUS, 116, 156, (m, r) => leave(m, join(m, r)));
      expect(at(143, 'a1').docking).toBe(DockingState.Active);
      expect(at(143, 'a1').exitsAtMeasure).toBe(203);
      const recalled = at(144, 'a1');
      expect(recalled.docking).toBe(DockingState.Recalled);
      expect(recalled.exitsAtMeasure).toBe(144 + LEAD);
      expect(recalled.dockingHoldUntilMeasure).toBe(144 + LEAD + 1);
      expect(at(144 + LEAD + 1, 'a1').docking).toBe(DockingState.Docked);
    });

    it('a tempo jump that puts a recall in the past recalls on that tick, held to the bar line after its exit', () => {
      // The chorus (116-139) was laid at 80 BPM, a lead of 8 bars (a recall on 135, for the chorusOutro's last bar,
      // 143); at 200 BPM the lead is 20, and the chorusOutro to come is laid at a hold of 4, 140-147. A jump on any
      // measure from 128 to 134 puts company A's recall (147 - 20 = 127) behind it.
      for (const jump of [128, 131, 134]) {
        const at = drive({ a1: { docking: DockingState.Active } }, CHORUS, 116, 148, undefined, (m) => (m >= jump ? 200 : 80));
        expect(at(jump - 1, 'a1').docking, `jump ${jump}`).toBe(DockingState.Active);
        const recalled = at(jump, 'a1');
        expect(recalled.docking, `jump ${jump}`).toBe(DockingState.Recalled);
        expect(recalled.dockingHoldUntilMeasure, `jump ${jump}`).toBe(148);
        expect(recalled.dockingHoldUntilMeasure!, `jump ${jump}`).toBeGreaterThanOrEqual(jump + 1);
        expect(at(148, 'a1').docking, `jump ${jump}`).toBe(DockingState.Docked);
      }
    });

    it('a recall whose exit is already behind it is held to the next measure', () => {
      const late = stepOne(INTRO, 110, { b1: { docking: DockingState.Active, exitsAtMeasure: 95 } }, 'b1');
      expect(late.docking).toBe(DockingState.Recalled);
      expect(late.dockingHoldUntilMeasure).toBe(111);
    });
  });

  describe('the gauge on the form’s moves, and purity (Task 24, spec §1.11)', () => {
    /** Steps the seven robots from `song`, `from` to `to`, and reads `id`'s battery on each measure (and on `from - 1`,
     *  as it started). */
    function batteryOf(overrides: Record<string, Partial<SongLifecycleSnapshot>>, song: SongState, from: number, to: number, id: string) {
      let roster = rosterOf(overrides);
      let now = song;
      const levels = new Map<number, number>([[from - 1, roster.find((r) => r.id === id)!.batteryLevel]]);
      for (let m = from; m <= to; m++) {
        ({ roster, song: now } = stepSongLifecycle(roster, now, m, ENV));
        levels.set(m, roster.find((r) => r.id === id)!.batteryLevel);
      }
      return (measure: number) => levels.get(measure)!;
    }

    it('out, the battery falls every measure and reaches 10 on the bar line after its exit', () => {
      // a1 plays the chorus and its chorusOutro (exit 143; HOW_BUSY Task 13 moved this from f1, whose run is now the
      // opener).
      const level = batteryOf({ a1: { docking: DockingState.Active, batteryLevel: 60 } }, CHORUS, 116, 144, 'a1');
      for (let m = 116; m <= 144; m++) expect(level(m), `m${m}`).toBeLessThan(level(m - 1));
      expect(level(144)).toBeCloseTo(BATTERY_CRITICAL_THRESHOLD, 9);
    });

    it('home, it rises every measure and reaches 100 on its entrance; then out, it falls to 10 on the bar line after its exit', () => {
      // a1 comes out for the chorus and its chorusOutro (116-143).
      const level = batteryOf({ a1: { batteryLevel: 30 } }, INTRO, 100, 144, 'a1');
      for (let m = 100; m <= 116; m++) expect(level(m), `m${m}`).toBeGreaterThan(level(m - 1));
      expect(level(116)).toBeCloseTo(BATTERY_FULL_THRESHOLD, 9);
      for (let m = 117; m <= 144; m++) expect(level(m), `m${m}`).toBeLessThan(level(m - 1));
      expect(level(144)).toBeCloseTo(BATTERY_CRITICAL_THRESHOLD, 9);
    });

    it('a robot with no move eases, as today', () => {
      // No section to come from the gap has company B out; a1 Undocking on a hold carries no entrance.
      const b1 = stepOne(laidOn(204), 205, { b1: { batteryLevel: 40 } }, 'b1');
      expect(b1.entersAtMeasure).toBeUndefined();
      expect(b1.batteryLevel).toBeCloseTo(40 + (BATTERY_FULL_THRESHOLD - 40) * BATTERY_EASE_SHARE, 9);
      const a1 = stepOne(INTRO, 105, { a1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 116, batteryLevel: 40 } }, 'a1');
      expect(a1.batteryLevel).toBeCloseTo(40 + (BATTERY_FULL_THRESHOLD - 40) * BATTERY_EASE_SHARE, 9);
    });

    it('a 12-robot roster stepped 400 measures twice from one frozen start gives two results equal field for field', () => {
      const companies = ['co-1', 'co-1', 'co-1', 'co-2', 'co-2', undefined, 'co-3', 'co-3', 'co-3', 'co-3', undefined, undefined];
      const env: SongEnv = { bpm: 60, worldKey: '3:-2' };
      const deepFreeze = <T,>(o: T): T => {
        Object.values(o as object).forEach((v) => typeof v === 'object' && v !== null && deepFreeze(v));
        return Object.freeze(o);
      };
      const start = deepFreeze(
        companies.map((companyId, i) => ({ id: `r${i}`, companyId, docking: DockingState.Docked, batteryLevel: 20 + i * 5 })),
      );
      const song = deepFreeze(openSong(1, env, start));
      const run = () => {
        let roster: SongLifecycleSnapshot[] = start;
        let now = song;
        const trace: unknown[] = [];
        for (let m = 1; m <= 400; m++) {
          ({ roster, song: now } = stepSongLifecycle(roster, now, m, env));
          trace.push(structuredClone({ roster, now }));
        }
        return { roster, now, trace };
      };
      const first = run();
      const second = run();
      expect(second.trace).toEqual(first.trace);
      expect(second.roster).toEqual(first.roster);
      expect(second.now).toEqual(first.now);
      // Through more than one boundary, an ending and a gap: the opener has been played out.
      expect(first.now.songIndex).toBeGreaterThanOrEqual(1);
    });
  });

  describe('the song (Task 21, spec §1.8)', () => {
    it("hands back stepSong's song for the measure: the same object inside a section, the next on its bar line", () => {
      expect(stepSongLifecycle(rosterOf(), INTRO, 105, ENV).song).toBe(INTRO);
      const next = stepSongLifecycle(rosterOf(), INTRO, 116, ENV).song;
      expect(next).toEqual(stepSong(INTRO, 116, ENV, rosterOf()));
      expect(next.section).toMatchObject({ index: 1, start: 116, bars: 24, hold: 2 });
      expect(inFront(next.section)).toEqual(['a1', 'a2']);
    });

    it('steps the song before the robots: on the bar line the moves read the section that starts there', () => {
      // b1, home on the verse's first bar, is inside its verse spell there: it enters on the next measure. Read off the
      // chorusOutro that ended on 143, its spell would be one to come, and its entrance 144, behind it.
      const b1 = stepOne(CHORUS_OUTRO, 144, {}, 'b1');
      expect([b1.entersAtMeasure, b1.docking]).toEqual([145, DockingState.Undocking]);
      // a2, out with no exit, is in no spell of the verse: it leaves the lead from now.
      expect(stepOne(CHORUS_OUTRO, 144, { a2: { docking: DockingState.Active } }, 'a2').exitsAtMeasure).toBe(144 + LEAD);
      // a1, home, has its entrance on the last chorus.
      expect(stepOne(CHORUS_OUTRO, 144, {}, 'a1').entersAtMeasure).toBe(172);
    });

    it('changes neither the roster nor the song it is handed', () => {
      const roster = rosterOf({ f1: { docking: DockingState.Active }, a1: { docking: DockingState.Undocking, dockingHoldUntilMeasure: 120 } });
      const copy = structuredClone(roster);
      const song = structuredClone(INTRO);
      const deepFreeze = <T,>(o: T): T => {
        Object.values(o as object).forEach((v) => typeof v === 'object' && v !== null && deepFreeze(v));
        return Object.freeze(o);
      };
      stepSongLifecycle(deepFreeze(roster), deepFreeze(song), 120, ENV);
      expect(roster).toEqual(copy);
      expect(song).toEqual(INTRO);
    });
  });
});

// ========================================
// THE RECALL LEAD (moved from shiftPlan.test.ts with recallLeadBars, roadmap 97 Task 37)
// ========================================
const TEMPOS = [20, 40, 60, 100, 200] as const;

describe('recallLeadBars (spec §1.11)', () => {
  it('is 24 seconds in bars, rounded up: 2, 4, 6, 10 and 20 at the five tempos', () => {
    expect(TEMPOS.map(recallLeadBars)).toEqual([2, 4, 6, 10, 20]);
  });

  it('rounds up, so the lead is never under 24 seconds: 110 BPM is 11 bars, 25 BPM is 3', () => {
    expect(recallLeadBars(110)).toBe(11);
    expect(recallLeadBars(25)).toBe(3);
    for (const bpm of [20, 25, 47, 61, 110, 199]) expect((recallLeadBars(bpm) * 4 * 60) / bpm).toBeGreaterThanOrEqual(24);
  });
});
