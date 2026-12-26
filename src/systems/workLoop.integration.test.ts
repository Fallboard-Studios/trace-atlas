// ========================================
// workLoop × lifecycle tick — the full cycle on simulated time (Phase 43 Task 24)
// ========================================
// The real measure tick (tickRobotLifecycle) drives the real work loop through the
// onLifecycleChange seam, on a real placed world. Time is simulated: GSAP's global timeline is
// paused and stepped a frame at a time, and the tick fires at every measure boundary of the
// Transport. A hidden tab is the Transport running ahead of GSAP (spec §1.7): `rate` is
// Transport seconds per GSAP second.

// ========================================
// IMPORTS
// ========================================
import gsap from 'gsap';
import Alea from 'alea';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';

import { startWorkLoop, stopWorkLoop, onRobotMounted, goingHome } from './workLoop';
import { startStageCues, stopStageCues } from './stageCues';
import * as decorTierModule from '../animation/jobMoves/decor/decorTier';
import { recallLeadBars, tickRobotLifecycle } from './robotSystems';
import { placeDistrict } from './districts';
import { getStations } from './stations';
import { getTimeline, killAllTimelines } from '../animation/timelineMap';
import { registerArcDecorator, registerOrbiterWork, clearRobotMotionRegistry } from '../animation/robotMotionRegistry';
import { positionForCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import { getRobotGem } from '../components/robot/gem/polygon';
import { chargingColorsKey } from '../components/stations/stationOccupancy';
import { setRef, clearRefs } from '../utils/refs';
import { useLocaleStore } from '../stores/localeStore';
import { useAudioStore } from '../stores/audioStore';
import { isDockMuted } from '../utils/robotAudibility';
import { AudioEngine } from '../engine/AudioEngine';
import type { Actor } from '../types/Actor';
import type { Locale } from '../types/locale';
import type { SongPin, SongState } from '../types/song';
import { forecast, openSong, songOf, stepSong } from '../engine/songForm';
import * as debugParams from '../utils/debugParams';
import { worldKeyOf } from '../utils/worldKey';
import { EXIT_FADE_ODDS } from '../constants';
import type { DockingState, Robot, RobotActivity } from '../types/Robot';
import type { Vec2 } from '../types/Vec2';

// Real tween values and callbacks; the global timeline is stepped by hand.
vi.unmock('gsap');

// The station fade system's grid (backlog 84 Task 12): the real system sends a robot holding at its port into its
// station. Its '16n' repeat is captured so step() runs it at every sixteenth the simulated Transport crosses; the
// position and the tick length are read off that Transport.
const grid = vi.hoisted(() => ({ onTick: null as ((time: number) => void) | null, seconds: 1 }));
vi.mock('../engine/beatClock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/beatClock')>();
  const PPQ = 192;
  return {
    ...actual,
    scheduleRepeat: vi.fn((_interval: string, callback: (time: number) => void) => {
      grid.onTick = callback;
      return 'stage-cues';
    }),
    cancelSchedule: vi.fn(),
    positionAt: (time: number) => actual.positionFromTicks(Math.round(time / grid.seconds) * (PPQ / 4), PPQ),
    getTickSeconds: () => grid.seconds,
  };
});

// ========================================
// FIXTURES
// ========================================
const SVG_NS = 'http://www.w3.org/2000/svg';
const LOCALE = 'work-loop-integration';
const GEM_SEED = 20261004;
const gem = getRobotGem(GEM_SEED);
const COLOR = '#88ccff';
/** One frame of GSAP time. */
const DT = 1 / 30;
/** Measures from a recall back to Active at `bpm` when the robot is cast again at once (roadmap 97: the song form): the
 *  lead to its exit, the bar after it (Docked), the measure it begins Undocking and the one it lands Active, and one to
 *  spare. */
const measuresToActive = (bpm: number) => recallLeadBars(bpm) + 4;
/** Far enough off that the form never ends the section a case plays in. */
const FAR = 100_000;
/** One section from measure 0 that casts `cast` for the whole case (roadmap 97 Task 30): the form recalls nobody in it
 *  until a case takes a robot out of its cast. Its one group is its cast, out for all of it (HOW_BUSY Task 12). */
const sectionCasting = (cast: string[]): SongState => ({
  songIndex: 0,
  section: { index: 0, start: 0, bars: FAR, hold: 1, map: [50, 50], take: 1, groups: [{ ids: cast, from: 0, to: FAR - 1, weight: 1 }], singers: [] },
});

let WORLD: Actor[] = [];
/** The placed world's locale record, kept so each test can rebuild LOCALE from it. */
let WORLD_LOCALE: Locale;

function robot(id: string, centre: Vec2, over: Partial<Robot> = {}): Robot {
  return {
    id,
    compositionSeed: 0.5,
    name: id,
    identityColor: COLOR,
    gemSeed: GEM_SEED,
    position: positionForCentre(centre, gem),
    melody: [
      { id: 'e1', startStep: 1, length: '16n', noteIndex: 0, octave: 4 },
      { id: 'e2', startStep: 5, length: '16n', noteIndex: 1, octave: 4 },
    ],
    audioAttributes: {
      adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 },
      filterFreq: 800,
      waveform: 'sine',
      layers: [{ type: 'sine', gain: 1, detune: 0, phase: 0 }],
    },
    octaveRange: [3, 4],
    masterVolume: 0.7,
    docking: 'active',
    batteryLevel: 100,
    ...over,
  } as Robot;
}

/** r1's activity and docking, each time either changes. */
interface Event {
  t: number;
  activity?: RobotActivity;
  docking: DockingState;
}

/** What a 'offstage' landing looked like at the moment it was written. */
interface ChargingSeen {
  hidden: boolean;
  lit: string;
}

const get = (id: string) => useLocaleStore.getState().getRobotById(LOCALE, id)!;

/** What a case may change in simulate's world (roadmap 97 Task 35): each robot's start, the song on the locale (one
 *  long section casting every robot when none is given), and which robots besides r1 get a body (r2 and r3 with a
 *  company, else none). */
interface SimulateOptions {
  company?: boolean;
  start?: (id: string) => Partial<Robot>;
  song?: (robots: readonly Robot[]) => SongState;
  bodies?: readonly string[];
}

/**
 * The world with r1 (mounted, Active and in view at a station's port, so adopt sends it to a site: roadmap 107 Task 23)
 * and two body-less companions at the other port.
 * Returns the stepping controls and r1's trace.
 */
function simulate(bpm: number, { company = false, start, song, bodies }: SimulateOptions = {}) {
  useAudioStore.setState({ bpm });
  const locale = WORLD_LOCALE;
  useLocaleStore.setState({ locales: { [LOCALE]: { ...locale, id: LOCALE, name: LOCALE, actors: WORLD, robots: [] } } });
  const [s0, s1] = getStations(LOCALE);
  // With `company` (roadmap 94 Task 25), r1 to r3 are one company and a freelancer, r4, stays out beside them.
  const co = company ? { companyId: 'co' } : {};
  const robots = [
    robot('r1', s0.port, { activity: 'emerging', stationId: s0.id, ...co }),
    robot('r2', s1.port, { activity: 'emerging', stationId: s1.id, compositionSeed: 0.25, ...co }),
    robot('r3', s1.port, { activity: 'emerging', stationId: s1.id, compositionSeed: 0.75, ...co }),
    ...(company ? [robot('r4', s0.port, { activity: 'emerging', stationId: s0.id, compositionSeed: 0.125 })] : []),
  ].map((r) => ({ ...r, ...start?.(r.id) }));
  // Every robot cast by one long section (roadmap 97) unless the case lays its own: nobody is recalled until a case
  // takes r1 out of the cast.
  useLocaleStore.getState().setLocaleData(LOCALE, { robots, song: song ? song(robots) : sectionCasting(robots.map((r) => r.id)) });

  let gsapT = 0;
  let transportT = 0;
  let sixteenth = 0;
  const t0 = gsap.globalTimeline.time();
  const measureSeconds = (4 * 60) / bpm;
  grid.seconds = measureSeconds / 16;
  startWorkLoop(LOCALE, { now: () => gsapT, rand: () => 0.5 });
  startStageCues(LOCALE);

  // r1's body: a mover (Phase 53 Task 13) holding a `.robot` group with a `.robot__row` holding two
  // orbiters, as Robot.tsx draws it. The mover is what the loop moves, hides and registers.
  const el = document.body.appendChild(document.createElement('div'));
  el.className = 'mover mover--robot';
  const group = el.appendChild(document.createElementNS(SVG_NS, 'svg')).appendChild(document.createElementNS(SVG_NS, 'g'));
  gsap.set(el, { x: get('r1').position.x, y: get('r1').position.y, immediateRender: true });
  setRef('robot-r1', el);
  const row = group.appendChild(document.createElementNS(SVG_NS, 'g'));
  row.setAttribute('class', 'robot__row');
  const locals = [0, 1].map(() => row.appendChild(document.createElementNS(SVG_NS, 'g')).appendChild(document.createElementNS(SVG_NS, 'g')));
  registerOrbiterWork('r1', { lock: () => locals, unlock: () => {} });
  const decorate = vi.fn();
  registerArcDecorator('r1', decorate);

  const trace: Event[] = [];
  const charging: ChargingSeen[] = [];
  const record = () => {
    const r = get('r1');
    const last = trace[trace.length - 1];
    if (last && last.activity === r.activity && last.docking === r.docking) return;
    trace.push({ t: gsapT, activity: r.activity, docking: r.docking });
    if (r.activity === 'offstage' && last?.activity !== 'offstage') {
      charging.push({
        hidden: el.style.visibility === 'hidden' && Number(gsap.getProperty(el, 'opacity')) === 0,
        lit: chargingColorsKey(useLocaleStore.getState().getLocaleById(LOCALE)!.robots, r.stationId!),
      });
    }
  };
  const unsubscribeRecord = useLocaleStore.subscribe(record);
  // A row change (Phase 43 Tasks 34/34b) is a write of `layer` now (Phase 53 Task 14): React moves
  // the mover's slot and the same body carries on, so nothing here stands in for a re-mount.
  const unsubscribe = () => {
    unsubscribeRecord();
  };
  onRobotMounted(LOCALE, 'r1');
  record();
  // With a company (roadmap 94 Task 25), r2 and r3 get plain bodies too, so the whole company works out in the world;
  // a case may name others (roadmap 97 Task 35).
  for (const id of bodies ?? (company ? ['r2', 'r3'] : [])) {
    const body = document.body.appendChild(document.createElement('div'));
    body.className = 'mover mover--robot';
    body.appendChild(document.createElementNS(SVG_NS, 'svg')).appendChild(document.createElementNS(SVG_NS, 'g'));
    gsap.set(body, { x: get(id).position.x, y: get(id).position.y, immediateRender: true });
    setRef(`robot-${id}`, body);
    onRobotMounted(LOCALE, id);
  }

  /** One GSAP frame; the Transport moves `rate` times as far, running the station fade grid at each sixteenth it
   *  crosses and the lifecycle tick first at each measure. */
  const step = (rate = 1) => {
    gsapT += DT;
    gsap.globalTimeline.time(t0 + gsapT);
    transportT += DT * rate;
    while (transportT >= (sixteenth + 1) * grid.seconds) {
      sixteenth += 1;
      if (sixteenth % 16 === 0) tickRobotLifecycle(LOCALE, sixteenth / 16);
      grid.onTick?.(sixteenth * grid.seconds);
    }
  };
  /** Step until `done()` (true) or `maxSeconds` of GSAP time pass (false). */
  const runUntil = (done: () => boolean, maxSeconds: number, rate = 1) => {
    for (let s = 0; s < maxSeconds / DT; s++) {
      if (done()) return true;
      step(rate);
    }
    return done();
  };
  const activity = () => get('r1').activity;
  /** Takes `ids` (r1 by default) out of the playing section's cast, so the next measure's tick has them leave at once
   *  (spec §1.9: out and not cast, the lead from now) and recalls them, the rest still Active. Returns their exit. */
  const castOut = (ids: readonly string[] = ['r1']) => {
    const next = Math.floor(sixteenth / 16) + 1;
    const cast = robots.map((r) => r.id).filter((id) => !ids.includes(id));
    useLocaleStore.getState().setLocaleData(LOCALE, { song: sectionCasting(cast) });
    return next + recallLeadBars(bpm);
  };
  /** Puts every robot back in the playing section's cast, so the form brings a robot home out again at once. */
  const castIn = () => useLocaleStore.getState().setLocaleData(LOCALE, { song: sectionCasting(robots.map((r) => r.id)) });
  /** The Transport's sixteenth count so far. */
  const sixteenths = () => sixteenth;

  return { el, row, trace, charging, decorate, runUntil, activity, measureSeconds, unsubscribe, castOut, castIn, sixteenths };
}

/** `wanted` appears in order (not necessarily adjacent) among the trace's activities. */
function hasSubsequence(trace: Event[], wanted: RobotActivity[]): boolean {
  let i = 0;
  for (const e of trace) if (e.activity === wanted[i]) i++;
  return i === wanted.length;
}

/** Each finished 'working' stretch: when it started and how long it lasted. */
function workStretches(trace: Event[]): { start: number; length: number }[] {
  const out: { start: number; length: number }[] = [];
  let start: number | null = null;
  for (const e of trace) {
    if (e.activity === 'working' && start === null) start = e.t;
    else if (e.activity !== 'working' && start !== null) {
      out.push({ start, length: e.t - start });
      start = null;
    }
  }
  return out;
}

const activitiesAfter = (trace: Event[], from: number) => trace.slice(from).map((e) => e.activity);

/** Whether the exits on bar line `hold` fade over their last bar or play to the end (roadmap 107 Task 24j, spec §1.13
 *  step 1): the stage cues' roll, one per bar line, for this suite's locale. */
const exitFadesOn = (hold: number): boolean => Alea(`${LOCALE}:exit-fade:${hold}`)() < EXIT_FADE_ODDS;

/** Going home (spec §1.13 step 3) as a robot's activity changes show it: it powers down no sooner than the sixteenth it
 *  docks on, then swims off, then is offstage, in that order, and never holds short of cover. */
function wentHomeAfter(changes: { activity?: RobotActivity; sixteenth: number }[], dockedOn: number, id: string): void {
  const at = (a: RobotActivity) => changes.find((c) => c.activity === a)?.sixteenth ?? -1;
  expect(at('powering-down'), id).toBeGreaterThanOrEqual(dockedOn * 16);
  expect(at('leaving'), id).toBeGreaterThanOrEqual(at('powering-down'));
  expect(at('offstage'), id).toBeGreaterThanOrEqual(at('leaving'));
  expect(changes.map((c) => c.activity), id).not.toContain('hiding');
}

/** Called back before it was home (roadmap 107 Task 24k, spec §1.13 step 6): the next song brought it back while it was
 *  still in view, so after its dock it was never 'offstage', and it is out again (no longer Docked). */
function calledBackAfter(changes: { activity?: RobotActivity; sixteenth: number }[], dockedOn: number, id: string): void {
  const after = changes.filter((c) => c.sixteenth >= dockedOn * 16).map((c) => c.activity);
  expect(after, id).not.toContain('offstage');
  expect(after, id).not.toContain('hiding');
  expect(get(id).docking, id).not.toBe('docked');
}

// ========================================
// SETUP
// ========================================
beforeAll(() => {
  gsap.globalTimeline.pause();
  // (-1, -7): its opener lays the groups "one bar line, by the form" reads, at 60 and 200 BPM. (3, 7) did until the
  // deal (THE_CATALOGUE Task 2) gave it other songs, (3, 8) until Gate R2's shorter walks (CHORD_GRAMMAR Task 23)
  // gave its opener an outro of its own, a chorusOutro before it, and a chorus of five chords, (5, -11) until the
  // bands (CHORD_GRAMMAR Task 33) joined its opener direct and put the company behind the freelancer in its verse,
  // and (2, 0) until the bV7 strike (CHORD_GRAMMAR Task 40) joined its verse to its last chorus direct, six sections.
  useLocaleStore.getState().addLocale('pelagos', {
    id: 'work-loop-integration-world', attenuationStyleId: 'pelagos', name: 'w', coordinates: { x: -1, y: -7 },
    dayStartTimestamp: 0, createdAtMeasure: 0, robots: [], actors: [], companies: [],
  });
  WORLD = placeDistrict('work-loop-integration-world');
  WORLD_LOCALE = useLocaleStore.getState().getLocaleById('work-loop-integration-world')!;
});

afterAll(() => {
  gsap.globalTimeline.resume();
});

let sim: ReturnType<typeof simulate> | null = null;

beforeEach(() => {
  sim = null;
});

afterEach(() => {
  sim?.unsubscribe();
  stopStageCues();
  stopWorkLoop();
  killAllTimelines();
  clearRefs();
  clearRobotMotionRegistry();
  document.body.innerHTML = '';
});

// ========================================
// TESTS
// ========================================
describe('the work loop under the real lifecycle tick (Phase 43 Task 24)', () => {
  it('the fixture world has at least two stations', () => {
    sim = simulate(110);
    expect(getStations(LOCALE).length).toBeGreaterThanOrEqual(2);
  });

  it.each([20, 110, 200])(
    'at %i BPM: works → recalled → finishes → docks → powers down → leaves → offstage (hidden, slot lit) → undocks → slides out → works',
    (bpm) => {
      sim = simulate(bpm);
      expect(sim.runUntil(() => sim!.activity() === 'working', 120)).toBe(true);
      // Out of the cast: the next measure recalls it, with r2 and r3 still Active. Once it is in, it is cast again.
      sim.castOut();
      const recalledFrom = sim.trace.length;
      expect(sim.runUntil(() => sim!.activity() === 'offstage', (recallLeadBars(bpm) + 2) * sim!.measureSeconds + 60)).toBe(true);
      sim.castIn();
      expect(sim.runUntil(() => sim!.activity() === 'working', 4 * sim!.measureSeconds + 60)).toBe(true);

      // Adopted in view (roadmap 107 Task 23): it decides where it stands, so its first activity is the swim to a site.
      expect(sim.trace[0].activity).toBe('transit');
      // Going home by the new path (roadmap 107 Task 24j, spec §1.13): it powers down, swims off and is offstage, never
      // holding short of cover.
      expect(hasSubsequence(sim.trace, ['transit', 'working', 'powering-down', 'leaving', 'offstage', 'emerging', 'transit', 'working'])).toBe(true);
      expect(sim.trace.map((e) => e.activity)).not.toContain('hiding');
      // It goes home only once it is Docked: Recalled changes nothing the loop does.
      const firstReturn = sim.trace.find((e) => e.activity === 'powering-down')!;
      expect(firstReturn.docking).toBe('docked');
      expect(sim.trace.find((e) => e.activity === 'leaving')!.docking).not.toBe('active');
      // Inside: hidden, its slot lit in its colour.
      expect(sim.charging).toEqual([{ hidden: true, lit: COLOR }]);
      // Every job ran its full length — a recall mid-job lets it finish.
      for (const w of workStretches(sim.trace)) expect(w.length).toBeGreaterThanOrEqual(jobDuration(bpm) - 2 * DT);
      // No halo ripple anywhere in the cycle: adopt plays no arc (roadmap 107 Task 23), and neither the slide behind
      // cover (Task 14) nor the slide out (Tasks 18 to 21) carries one.
      expect(sim.decorate).not.toHaveBeenCalled();
      if (bpm >= 110) {
        // A measure is shorter than a job here, so the recall lands mid-job.
        const recall = sim.trace.slice(recalledFrom).find((e) => e.docking === 'recalled')!;
        expect(recall.activity).toBe('working');
      }
    },
    30_000,
  );

  it('200 BPM, a hidden tab on the swim home: Active lands before it gets there, and it turns back to work without entering', () => {
    sim = simulate(200);
    expect(sim.runUntil(() => sim!.activity() === 'working', 120)).toBe(true);
    sim.castOut();
    expect(sim.runUntil(() => sim!.activity() === 'leaving', 60)).toBe(true);
    // Cast again as it sets off: it docks on its hold and comes straight back out.
    sim.castIn();
    const home = getTimeline('swim-r1')!.duration();
    // A real swim, so there's time to turn back in: some frames long. Since roadmap 107 Task 17 a recalled robot works on
    // while a job fits, so it leaves from its last job's park, a short trip from cover here (0.26 s, about eight frames); the
    // throttle below scales to the swim, so the whole recharge still passes in its first half.
    expect(home).toBeGreaterThan(6 * DT);
    const from = sim.trace.length - 1;

    // Throttled until it lands Active: the whole recharge passes in the first half of the swim.
    const rate = Math.ceil((measuresToActive(200) + 1) * sim.measureSeconds / (home / 2));
    expect(sim.runUntil(() => get('r1').docking === 'active', home * 0.9, rate)).toBe(true);
    expect(sim.activity()).not.toBe('leaving'); // turned back on the spot
    expect(sim.runUntil(() => sim!.activity() === 'working', 60)).toBe(true);

    const after = activitiesAfter(sim.trace, from);
    expect(after).not.toContain('hiding');
    expect(after).not.toContain('offstage');
    expect(sim.charging).toEqual([]);
  }, 30_000);
});

// ========================================
// A COMPANY GOES IN ON ONE BAR LINE (roadmap 94 Task 25, docs/specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md §1.11)
// ========================================
describe('a company goes in on one bar line (roadmap 94 Task 25)', () => {
  const MEMBERS = ['r1', 'r2', 'r3'];
  const OUT = new Set<RobotActivity | undefined>(['transit', 'working', 'waiting']);

  it.each([60, 200])(
    'at %i BPM: recalled together from out in the world, the three dock on one bar line, then each goes home on its own, one by one (roadmap 107 Task 24j)',
    (bpm) => {
      sim = simulate(bpm, { company: true });
      // Until the three are spread over the world: all out of the station, in at least two different activities.
      expect(
        sim.runUntil(() => {
          const acts = MEMBERS.map((id) => get(id).activity);
          return acts.every((a) => OUT.has(a)) && new Set(acts).size >= 2;
        }, 240),
      ).toBe(true);

      const changes: Record<string, { activity?: RobotActivity; sixteenth: number }[]> = Object.fromEntries(MEMBERS.map((id) => [id, []]));
      const leftAt: Record<string, number> = {};
      let mutedEarly = false;
      // The engine's side of the fade, read at the call: the start and length the fade system hands it.
      const fades: { id: string; time: number; seconds: number }[] = [];
      const realFade = AudioEngine.scheduleExitFade.bind(AudioEngine);
      const fadeSpy = vi.spyOn(AudioEngine, 'scheduleExitFade').mockImplementation((id, time, seconds) => {
        fades.push({ id, time, seconds });
        return realFade(id, time, seconds);
      });
      // The three out of the cast together (roadmap 97: the form, not the company's exit turn); the freelancer stays in.
      const exitTurn = sim.castOut(MEMBERS);
      const barLine = (exitTurn + 1) * 16;
      const unsubscribe = useLocaleStore.subscribe(() => {
        for (const id of MEMBERS) {
          const r = get(id);
          const last = changes[id].at(-1);
          if (r.activity !== last?.activity) changes[id].push({ activity: r.activity, sixteenth: sim!.sixteenths() });
          if (r.activity === 'leaving' && leftAt[id] === undefined) leftAt[id] = gsap.globalTimeline.time();
          if (sim!.sixteenths() < barLine && isDockMuted(r.docking)) mutedEarly = true;
        }
      });
      try {
        expect(sim.runUntil(() => MEMBERS.every((id) => get(id).activity === 'offstage'), (recallLeadBars(bpm) + 4) * sim.measureSeconds + 30)).toBe(true);
      } finally {
        unsubscribe();
        fadeSpy.mockRestore();
        // The engine keeps a fade's record until the robot next lands Active; the next case reuses these ids.
        for (const id of MEMBERS) AudioEngine.cancelExitFade(id);
      }

      // Recalled changes nothing the loop does: each works on, docks on the hold's bar line, and only then goes home
      // (powering down, swimming off, offstage), never holding short of cover (roadmap 107 Task 24j, spec §1.13).
      for (const id of MEMBERS) wentHomeAfter(changes[id], exitTurn + 1, id);
      // One by one, not in a line-up: each swims off at its own moment (its job's end and its own seeded pause).
      expect(new Set(MEMBERS.map((id) => leftAt[id])).size).toBe(MEMBERS.length);
      // The three leave on one bar line, so they share one roll: a fade each over the exit turn's measure, ending on the
      // hold's bar line, or none, the three playing to the end.
      const expected = exitFadesOn(exitTurn + 1) ? [...MEMBERS].sort() : [];
      expect(fades.map((f) => f.id).sort()).toEqual(expected);
      for (const f of fades) {
        expect(f.time, f.id).toBeCloseTo(exitTurn * 16 * (sim.measureSeconds / 16), 9);
        expect(f.time + f.seconds, f.id).toBeCloseTo(barLine * (sim.measureSeconds / 16), 9);
      }
      // None muted by the dock before the bar line, and the freelancer still out.
      expect(mutedEarly).toBe(false);
      expect(get('r4').docking).toBe('active');
    },
    60_000,
  );
});

// ========================================
// ONE BAR LINE, BY THE FORM (roadmap 97 Task 35, docs/specs/SONG_FORM.md §1.9, §1.11)
// ========================================
describe('one bar line, by the form (roadmap 97 Task 35)', () => {
  const COMPANY = ['r1', 'r2', 'r3'];
  const ALL = [...COMPANY, 'r4'];
  const HOME = { docking: 'docked' as DockingState, activity: 'offstage' as RobotActivity };
  const worldKey = () => worldKeyOf(WORLD_LOCALE.coordinates);

  /** Every activity change of every robot from now, stamped with the Transport's sixteenth; the measure each robot
   *  first lands in each docking state; and every station fade the fade system hands the engine. */
  function watch(s: ReturnType<typeof simulate>) {
    const changes: Record<string, { activity?: RobotActivity; sixteenth: number }[]> = Object.fromEntries(ALL.map((id) => [id, []]));
    const last: Record<string, RobotActivity | undefined> = Object.fromEntries(ALL.map((id) => [id, get(id).activity]));
    const landed: Record<string, Partial<Record<DockingState, number>>> = Object.fromEntries(ALL.map((id) => [id, {}]));
    const unsubscribe = useLocaleStore.subscribe(() => {
      for (const id of ALL) {
        const { docking } = get(id);
        landed[id][docking] ??= s.sixteenths() / 16;
        const now = get(id).activity;
        if (now === last[id]) continue;
        changes[id].push({ activity: now, sixteenth: s.sixteenths() });
        last[id] = now;
      }
    });
    const fades: { id: string; time: number; seconds: number }[] = [];
    const realFade = AudioEngine.scheduleExitFade.bind(AudioEngine);
    const fadeSpy = vi.spyOn(AudioEngine, 'scheduleExitFade').mockImplementation((id, time, seconds) => {
      fades.push({ id, time, seconds });
      return realFade(id, time, seconds);
    });
    const stop = () => {
      unsubscribe();
      fadeSpy.mockRestore();
      // The engine keeps a fade's record until the robot next lands Active; the next case reuses these ids.
      for (const id of ALL) AudioEngine.cancelExitFade(id);
    };
    const initial = { ...last };
    /** The sixteenth `id` first became `activity` (with `leaving`, first left it), or -1. */
    const firstAt = (id: string, activity: RobotActivity, leaving = false) => {
      let before = initial[id];
      for (const c of changes[id]) {
        if (leaving ? before === activity : c.activity === activity) return c.sixteenth;
        before = c.activity;
      }
      return -1;
    };
    /** The measure `id` first landed in `docking` after the watch began (undefined if it never did). */
    const landedOn = (id: string, docking: DockingState) => (docking === initialDocking[id] ? undefined : landed[id][docking]);
    const initialDocking = Object.fromEntries(ALL.map((id) => [id, get(id).docking]));
    return { changes, fades, stop, firstAt, landedOn };
  }

  // HOW_BUSY Task 13 re-pinned this from the intro's bar line: in this world the freelancer is out behind the company
  // in the chorus, so nobody goes in there. THE_SINGER Task 37: the freelancer r4 is the song's main singer, out of the
  // groups and laid beside them, so the form lays the verse with company robot r1 alone out, and r4 out on the verse's
  // first bar. The chorus is laid by hand with the company out; the robots the verse does not keep go in on the chorus's
  // last bar line, and r4 comes out of its station on the verse's.
  it.each([60, 200])(
    'at %i BPM, a boundary: the chorus robots the verse drops go in, and the singer comes out of its station, on one bar line',
    (bpm) => {
      let barLine = 0;
      sim = simulate(bpm, {
        company: true,
        bodies: ['r2', 'r3', 'r4'],
        start: (id) => (id === 'r4' ? HOME : {}),
        song: (robots) => {
          const env = { bpm, worldKey: worldKey() };
          expect(songOf(worldKey(), 0).sections.map((s) => s.type).slice(1, 4)).toEqual(['chorus', 'chorusOutro', 'verse']);
          const bars = recallLeadBars(bpm) + 8;
          const chorus: SongState = {
            songIndex: 0,
            section: { index: 2, start: 1, bars, hold: 1, map: [50, 50], take: 1, groups: [{ ids: COMPANY, from: 1, to: bars, weight: 1 }], singers: [] },
          };
          const [verse] = forecast(chorus, env, robots);
          expect([verse.index, verse.groups.map((g) => [g.ids, g.from, g.to]), verse.singers.map((s) => s.id)]).toEqual([
            3, [[['r1'], verse.start, verse.start + verse.bars - 1]], ['r4'],
          ]);
          barLine = verse.start;
          return chorus;
        },
      });
      const DROPPED = ['r2', 'r3'];
      const seen = watch(sim);
      try {
        expect(sim.runUntil(() => sim!.sixteenths() > barLine * 16 + 4, (barLine + 2) * sim.measureSeconds + 30)).toBe(true);
        // ... and on until the dropped robots are home (roadmap 107 Task 24j: they leave after the music).
        expect(sim.runUntil(() => DROPPED.every((id) => get(id).activity === 'offstage'), 30)).toBe(true);
      } finally {
        seen.stop();
      }

      // The chorus robots the verse does not keep land Docked on the verse's bar line, then go home after the music, each
      // on its own (roadmap 107 Task 24j, spec §1.13). Leaving on one bar line, they share one roll: a fade each over the
      // chorus's last bar, ending on the verse's bar line, or none. r1 is the verse's group, so it stays out.
      expect(seen.fades.map((f) => f.id).sort()).toEqual(exitFadesOn(barLine) ? DROPPED : []);
      for (const f of seen.fades) {
        expect(f.time, f.id).toBeCloseTo((barLine - 1) * sim.measureSeconds, 9);
        expect(f.time + f.seconds, f.id).toBeCloseTo(barLine * sim.measureSeconds, 9);
      }
      for (const id of DROPPED) {
        expect(seen.landedOn(id, 'docked' as DockingState), id).toBe(barLine);
        wentHomeAfter(seen.changes[id], barLine, id);
      }
      expect(seen.changes.r1.map((c) => c.activity)).not.toContain('offstage');
      // The singer lands Active on that same bar line. Its slide out starts on the Undocking bar's first sixteenth, the bar
      // before, so it is in view as its entrance is heard (roadmap 107 Tasks 18 to 20, spec §1.5 step 3), not before.
      expect(seen.landedOn('r4', 'active' as DockingState)).toBe(barLine);
      expect(seen.firstAt('r4', 'offstage', true)).toBe((barLine - 1) * 16);
    },
    60_000,
  );

  // HOW_BUSY Task 14: on the form's own sections, where a group behind now comes out.
  it.each([60, 200])(
    'at %i BPM, a group behind plays on: the freelancer stays out behind the company, which comes out of its stations on the chorus bar line',
    (bpm) => {
      let barLine = 0;
      sim = simulate(bpm, {
        company: true,
        bodies: ['r2', 'r3', 'r4'],
        start: (id) => (id === 'r4' ? {} : HOME),
        // The opener laid by the form from measure 1 on this roster (THE_SINGER Task 37): the freelancer r4 is its main
        // singer, out beside the groups for the whole opener. The intro has r3 out; the chorus the company's three
        // robots, each its own group, the one company that holds every robot the singer leaves.
        song: (robots) => {
          const env = { bpm, worldKey: worldKey() };
          const intro = openSong(1, env, robots);
          const [chorus] = forecast(intro, env, robots);
          const end = chorus.start + chorus.bars - 1;
          expect([intro.section.groups, chorus.groups].map((groups) => groups.map((g) => [g.ids, g.from, g.to]))).toEqual([
            [[['r3'], 1, chorus.start - 1]],
            [[['r2'], chorus.start, end], [['r1'], chorus.start, end], [['r3'], chorus.start, end]],
          ]);
          expect([intro.section.singers, chorus.singers].map((singers) => singers.map((s) => [s.id, s.from, s.to]))).toEqual([
            [['r4', 1, chorus.start - 1]],
            [['r4', chorus.start, end]],
          ]);
          barLine = chorus.start;
          return intro;
        },
      });
      const seen = watch(sim);
      try {
        expect(sim.runUntil(() => sim!.sixteenths() > barLine * 16 + 4, (barLine + 2) * sim.measureSeconds + 30)).toBe(true);
      } finally {
        seen.stop();
      }

      // Nobody goes in: no fade, and the freelancer is out throughout, never recalled and never in its station.
      expect(seen.fades).toEqual([]);
      expect(seen.changes.r4.map((c) => c.activity)).not.toContain('offstage');
      expect(seen.landedOn('r4', 'recalled' as DockingState)).toBeUndefined();
      expect(get('r4').docking).toBe('active');
      // r1 and r2 land Active on the chorus's bar line; their slides out start on the Undocking bar's first sixteenth, the
      // bar before (roadmap 107 Tasks 18 to 20), not before. r3 is out from the intro on (THE_SINGER Task 37), so it never
      // goes into its station: it plays on through the chorus.
      for (const id of ['r1', 'r2']) {
        expect(seen.landedOn(id, 'active' as DockingState), id).toBe(barLine);
        expect(seen.firstAt(id, 'offstage', true), id).toBe((barLine - 1) * 16);
      }
      expect(seen.changes.r3.map((c) => c.activity)).not.toContain('offstage');
    },
    60_000,
  );

  it.each([60, 200])(
    'at %i BPM, an ending: every robot out goes in on the gap first bar line, together',
    (bpm) => {
      let gapStart = 0;
      sim = simulate(bpm, {
        company: true,
        bodies: ['r2', 'r3', 'r4'],
        // The opener laid by the form so that its last chorus ends the lead and 8 bars after measure 1 (HOW_BUSY Task
        // 14; Task 13 laid that chorus by hand): the company in front and the freelancer behind, each for all of it. The
        // outro borrows the chorus's groups, and then the gap.
        song: (robots) => {
          const env = { bpm, worldKey: worldKey() };
          const types = songOf(worldKey(), 0).sections.map((s) => s.type);
          expect(types.slice(5)).toEqual(['chorus', 'outro']);
          const from0 = openSong(0, env, robots);
          const last = forecast(from0, env, robots).find((s) => s.index === 5)!;
          const shift = recallLeadBars(bpm) + 8 - (last.start + last.bars - 1);
          const lastChorus = stepSong(openSong(shift, env, robots), 1, env, robots);
          const end = recallLeadBars(bpm) + 8;
          // THE_SINGER Task 37: the singer r4 is out beside the groups, and the company's three robots are the groups (the
          // one company that holds every robot the singer leaves, each its own group).
          expect(lastChorus.section.index).toBe(5);
          expect(lastChorus.section.groups.map((g) => [g.ids, g.from, g.to])).toEqual([
            [['r2'], lastChorus.section.start, end], [['r1'], lastChorus.section.start, end], [['r3'], lastChorus.section.start, end],
          ]);
          expect(lastChorus.section.singers.map((s) => [s.id, s.from, s.to])).toEqual([['r4', lastChorus.section.start, end]]);
          const [outro, gap] = forecast(lastChorus, env, robots);
          expect([outro.groups.map((g) => [g.ids, g.from, g.to]), gap.index, gap.groups]).toEqual([
            [[['r2'], end + 1, gap.start - 1], [['r1'], end + 1, gap.start - 1], [['r3'], end + 1, gap.start - 1]], 7, [],
          ]);
          expect(outro.singers.map((s) => [s.id, s.from, s.to])).toEqual([['r4', end + 1, gap.start - 1]]);
          gapStart = gap.start;
          return lastChorus;
        },
      });
      const seen = watch(sim);
      let sectionInGap = -1;
      // Every robot seen going home (the cue's goHome), sampled on every step.
      const sentHome = new Set<string>();
      const sample = () => ALL.forEach((id) => goingHome(id) && sentHome.add(id));
      try {
        expect(sim.runUntil(() => (sample(), sim!.sixteenths() > gapStart * 16 + 4), (gapStart + 2) * sim.measureSeconds + 30)).toBe(true);
        sectionInGap = useLocaleStore.getState().getLocaleById(LOCALE)!.song!.section.index;
        // ... and on until no robot is going home (roadmap 107 Task 24j: they leave after the music). Each is home, or,
        // still in view when the next song's cue brings it back, called back (Task 24k, spec §1.13 step 6).
        expect(sim.runUntil(() => (sample(), ALL.every((id) => !goingHome(id))), 30)).toBe(true);
      } finally {
        seen.stop();
      }

      // All four land Docked on the gap's first bar line, then go home after the music, each on its own (roadmap 107
      // Task 24j, spec §1.13). Leaving on one bar line, they share one roll: a fade each over the outro's last bar, ending
      // on the gap's first bar line, or none.
      expect(seen.fades.map((f) => f.id).sort()).toEqual(exitFadesOn(gapStart) ? ALL : []);
      for (const f of seen.fades) {
        expect(f.time, f.id).toBeCloseTo((gapStart - 1) * sim.measureSeconds, 9);
        expect(f.time + f.seconds, f.id).toBeCloseTo(gapStart * sim.measureSeconds, 9);
      }
      let home = 0;
      for (const id of ALL) {
        expect(seen.landedOn(id, 'docked' as DockingState), id).toBe(gapStart);
        expect(sentHome.has(id), id).toBe(true); // each was sent home, whether it got there or was called back
        if (seen.changes[id].some((c) => c.activity === 'offstage' && c.sixteenth >= gapStart * 16)) {
          wentHomeAfter(seen.changes[id], gapStart, id);
          home++;
        } else {
          calledBackAfter(seen.changes[id], gapStart, id);
        }
      }
      expect(home).toBeGreaterThan(0);
      // The gap began on that bar line, with nobody cast in it.
      expect(sectionInGap).toBe(7);
    },
    60_000,
  );

  // HOW_BUSY Task 30 (docs/specs/HOW_BUSY.md §1.5, §1.10, §1.11): a join and a leave partway, under the live tick, the
  // work loop and the engine's station fade. One section laid by hand from measure 1 with the freelancer in front for
  // all of it, and the company behind it from bar 3 to the lead and four bars on, fading in over two bars.
  it.each([60, 200])(
    'at %i BPM, a join and a leave partway: the company comes out of its stations on the bar its fade begins, and goes in through a fade on its last bar, the freelancer out throughout',
    (bpm) => {
      const JOIN = 3;
      const LAST = JOIN + recallLeadBars(bpm) + 4;
      sim = simulate(bpm, {
        company: true,
        bodies: ['r2', 'r3', 'r4'],
        start: (id) => (id === 'r4' ? {} : HOME),
        song: () => ({
          songIndex: 0,
          section: {
            index: 0, start: 1, bars: FAR, hold: 1, map: [50, 50], take: 1,
            groups: [{ ids: ['r4'], from: 1, to: FAR, weight: 1 }, { ids: COMPANY, from: JOIN, to: LAST, weight: 1, fadeBars: 2 }],
            singers: [],
          },
        }),
      });
      const seen = watch(sim);
      const docking = () => COMPANY.map((id) => get(id).docking);
      let beforeBarLine: DockingState[] = [];
      try {
        // To the last sixteenth of the spell's last bar, then past the bar line after it.
        expect(sim.runUntil(() => sim!.sixteenths() >= (LAST + 1) * 16 - 1, (LAST + 2) * sim.measureSeconds + 30)).toBe(true);
        beforeBarLine = docking();
        expect(sim.runUntil(() => sim!.sixteenths() > (LAST + 1) * 16 + 4, 2 * sim.measureSeconds + 30)).toBe(true);
        // ... and on until the company is home (roadmap 107 Task 24j: it leaves after the music).
        expect(sim.runUntil(() => COMPANY.every((id) => get(id).activity === 'offstage'), 30)).toBe(true);
      } finally {
        seen.stop();
      }

      for (const id of COMPANY) {
        // In: Active on the bar its fade begins, its slide out started on the Undocking bar's first sixteenth, the bar
        // before (roadmap 107 Tasks 18 to 20).
        expect(seen.landedOn(id, 'active' as DockingState), id).toBe(JOIN);
        expect(seen.firstAt(id, 'offstage', true), id).toBe((JOIN - 1) * 16);
        // Home: recalled the lead before its spell's last bar, Docked on the bar line after it, then home after the music
        // (roadmap 107 Task 24j, spec §1.13).
        expect(seen.landedOn(id, 'recalled' as DockingState), id).toBe(LAST - recallLeadBars(bpm));
        wentHomeAfter(seen.changes[id], LAST + 1, id);
      }
      // Docked on the bar line after its spell, not before.
      expect(beforeBarLine).toEqual(['recalled', 'recalled', 'recalled']);
      expect(docking()).toEqual(['docked', 'docked', 'docked']);
      // One roll for the bar line they leave on: a fade each through the spell's last bar, to the bar line after it, or
      // none.
      expect(seen.fades.map((f) => f.id).sort()).toEqual(exitFadesOn(LAST + 1) ? COMPANY : []);
      for (const f of seen.fades) {
        expect(f.time, f.id).toBeCloseTo(LAST * sim.measureSeconds, 9);
        expect(f.time + f.seconds, f.id).toBeCloseTo((LAST + 1) * sim.measureSeconds, 9);
      }
      // The freelancer in front: never recalled, never in its station.
      expect(seen.landedOn('r4', 'recalled' as DockingState)).toBeUndefined();
      expect(seen.changes.r4.map((c) => c.activity)).not.toContain('offstage');
    },
    60_000,
  );

  // THE_CATALOGUE Task 18 (docs/specs/THE_CATALOGUE.md §1.10, §1.11): a thinning ending under the live tick, the work
  // loop and the engine's station fade. The tick reads the dev server's pin, `end:thin`, so the world opens on the
  // opener's last chorus at measure 1, the company in front and the freelancer behind, both out for all of it; in the
  // ending chorus the freelancer leaves halfway and the company plays to the song's last bar.
  it.each([60, 200])(
    'at %i BPM, a thinning ending: each group goes in through a fade on its own last bar, the freelancer first, the company on the song s last',
    (bpm) => {
      const pin: SongPin = { progressions: {}, ending: 'thin', opensOn: 'end' };
      const pinSpy = vi.spyOn(debugParams, 'getSongPin').mockReturnValue(pin);
      // Each robot out in the ending and the last bar it is out for, read off the laid ending: its group's `to`, the
      // singer's spell (a thinning fade keeps the tune's singer to the last bar; THE_SINGER Task 37).
      let lastBars: [readonly string[], number][] = [];
      let companyLast = 0;
      try {
        sim = simulate(bpm, {
          company: true,
          bodies: ['r2', 'r3', 'r4'],
          song: (robots) => {
            const env = { bpm, worldKey: worldKey(), pin };
            const lastChorus = openSong(1, env, robots);
            const [ending, gap] = forecast(lastChorus, env, robots);
            const whole = (s: { start: number; bars: number }) => [s.start, s.start + s.bars - 1];
            expect([lastChorus.section.index, lastChorus.section.groups.map((g) => [g.ids, g.from, g.to])]).toEqual([
              5, [[['r2'], ...whole(lastChorus.section)], [['r1'], ...whole(lastChorus.section)], [['r3'], ...whole(lastChorus.section)]],
            ]);
            expect([ending.index, ending.ending, ending.groups.map((g) => g.ids)]).toEqual([6, 'thin', [['r2'], ['r1'], ['r3']]]);
            expect(ending.singers.map((s) => s.id)).toEqual(['r4']);
            [, companyLast] = whole(ending);
            // The front group and the singer play to the song's last bar; the groups behind leave sooner.
            expect(ending.groups[0].to).toBe(companyLast);
            expect(ending.singers[0].to).toBe(companyLast);
            lastBars = [...ending.groups.map((g): [readonly string[], number] => [g.ids, g.to]), [['r4'], ending.singers[0].to]];
            expect(gap.start).toBe(companyLast + 1);
            return lastChorus;
          },
        });
        const seen = watch(sim);
        try {
          expect(sim.runUntil(() => sim!.sixteenths() > (companyLast + 1) * 16 + 4, (companyLast + 2) * sim.measureSeconds + 30)).toBe(true);
        } finally {
          seen.stop();
        }

        const lead = recallLeadBars(bpm);
        // Each group: recalled the lead before its own last bar, Docked on the bar line after it, its sound ended by the
        // roll for that bar line (roadmap 107 Task 24j, spec §1.13 step 1): one fade over that last bar, or none, playing
        // to the end. The groups leave on different bar lines, so they roll apart.
        for (const [ids, last] of lastBars) {
          for (const id of ids) {
            expect(seen.landedOn(id, 'recalled' as DockingState), id).toBe(last - lead);
            expect(seen.landedOn(id, 'docked' as DockingState), id).toBe(last + 1);
            const fades = seen.fades.filter((f) => f.id === id);
            expect(fades, id).toHaveLength(exitFadesOn(last + 1) ? 1 : 0);
            for (const f of fades) {
              expect(f.time, id).toBeCloseTo(last * sim.measureSeconds, 9);
              expect(f.time + f.seconds, id).toBeCloseTo((last + 1) * sim.measureSeconds, 9);
            }
          }
        }
        // The groups behind leave before the song's last bar; the front group and the singer play on to it.
        expect(Math.min(...lastBars.map(([, last]) => last))).toBeLessThan(companyLast);
        const fading = lastBars.filter(([, last]) => exitFadesOn(last + 1)).flatMap(([ids]) => ids);
        expect(seen.fades.map((f) => f.id).sort()).toEqual([...fading].sort());
        // The break: the song has moved past its last section.
        expect(useLocaleStore.getState().getLocaleById(LOCALE)!.song!.section.index).toBe(7);
      } finally {
        pinSpy.mockRestore();
      }
    },
    120_000,
  );
});

// ========================================
// JOB DECORATIONS (docs/tasks/JOB_DECORATION.md Task 13)
// ========================================
describe('the work loop × job decorations (Phase 52 Task 13)', () => {
  const BPM = 110;
  const groups = () => [...document.querySelectorAll('.robot__work')];
  const realMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = realMatchMedia;
  });

  /** Steps to the start of r1's first job; the decoration is built with the timeline. */
  function startJob() {
    sim = simulate(BPM);
    expect(sim.runUntil(() => sim!.activity() === 'working', 120)).toBe(true);
    return sim;
  }

  it('one .robot__work sits last in the row while the job runs and none is left after it', () => {
    const s = startJob();
    expect(groups()).toHaveLength(1);
    expect(s.row.lastElementChild).toBe(groups()[0]);
    expect(groups()[0].parentElement).toBe(s.row);

    expect(s.runUntil(() => s.activity() !== 'working', 20)).toBe(true);
    expect(groups()).toHaveLength(0);
  }, 30_000);

  it('a second job leaves one group, not two', () => {
    const s = startJob();
    expect(s.runUntil(() => s.activity() === 'leaving' || s.activity() === 'waiting' || s.activity() === 'transit', 20)).toBe(true);
    expect(groups()).toHaveLength(0);
    expect(s.runUntil(() => s.activity() === 'working', 60)).toBe(true);
    expect(groups()).toHaveLength(1);
  }, 30_000);

  it('stopWorkLoop() mid-job leaves no group', () => {
    const s = startJob();
    s.runUntil(() => false, jobDuration(BPM) * 0.4);
    expect(groups()).toHaveLength(1);

    stopWorkLoop();
    expect(groups()).toHaveLength(0);
  }, 30_000);

  it('killAllTimelines() (a world transition) mid-job leaves no group in the document', () => {
    const s = startJob();
    s.runUntil(() => false, jobDuration(BPM) * 0.4);
    expect(groups()).toHaveLength(1);

    killAllTimelines();
    expect(groups()).toHaveLength(0);
  }, 30_000);

  it('a robotLoad edit mid-job neither retimes nor removes the running decoration', () => {
    const tierSpy = vi.spyOn(decorTierModule, 'decorTier');
    const s = startJob();
    expect(tierSpy).toHaveBeenCalledTimes(1);
    const group = groups()[0];
    s.runUntil(() => false, jobDuration(BPM) * 0.3);

    // Anything that would drop the tier, applied while the job runs.
    tierSpy.mockReturnValue('none');
    useAudioStore.setState({ robotLoad: 0.2 });
    s.runUntil(() => false, jobDuration(BPM) * 0.3);

    expect(groups()).toEqual([group]);
    expect(group.isConnected).toBe(true);
    // The tier was read once, at job start.
    expect(tierSpy).toHaveBeenCalledTimes(1);
    expect(s.runUntil(() => s.activity() !== 'working', 20)).toBe(true);
    for (const w of workStretches(s.trace)) expect(w.length).toBeGreaterThanOrEqual(jobDuration(BPM) - 2 * DT);
    expect(groups()).toHaveLength(0);
  }, 30_000);

  it('a job that starts after the edit reads the new tier: none draws no group', () => {
    vi.spyOn(decorTierModule, 'decorTier').mockReturnValue('none');
    startJob();
    expect(groups()).toHaveLength(0);
  }, 30_000);

  it('reduced motion draws no group at any point of the job, and the job still completes', () => {
    window.matchMedia = vi.fn((query: string) => ({ matches: query.includes('reduce'), media: query }) as MediaQueryList);
    const s = startJob();
    const seen: number[] = [];
    expect(s.runUntil(() => {
      seen.push(groups().length);
      return s.activity() !== 'working';
    }, 20)).toBe(true);
    expect(seen.length).toBeGreaterThan(10);
    expect(Math.max(...seen)).toBe(0);
  }, 30_000);
});
