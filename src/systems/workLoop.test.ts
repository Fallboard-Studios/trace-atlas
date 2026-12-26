// ========================================
// IMPORTS
// ========================================
import gsap from 'gsap';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach, type MockInstance } from 'vitest';

// Deck-camera follow Task 3: the camera is mocked only to prove the work loop never calls it; its own
// behaviour has its own suite (deckCamera.test.ts).
vi.mock('@/animation/deckCamera', () => ({ registerDeckScroller: vi.fn() }));

// Roadmap 107 Task 16: the real cover module, its findHideSpot wrapped in a spy so a test can count the loop's searches
// (one per decision). It behaves as the real one everywhere.
vi.mock('./cover', async (importOriginal) => {
  const real = await importOriginal<typeof import('./cover')>();
  return { ...real, findHideSpot: vi.fn(real.findHideSpot) };
});

import {
  startWorkLoop,
  stopWorkLoop,
  pauseWorkLoop,
  resumeWorkLoop,
  next,
  getSiteState,
  onLifecycleChange,
  onRobotMounted,
  hideOnBar,
  emergeOnBar,
  slideRunning,
  lastBarIn,
  getLastBarAt,
  getHeldSpot,
  goHome,
} from './workLoop';
import { siteCooldown } from './siteChoice';
import { placeDistrict } from './districts';
import { isWorkSiteEligible } from './jobHosts';
import { getWorkSite, type WorkSite } from './workSites';
import { getStations, type Station } from './stations';
import { getMidgroundSilhouettes } from './midgroundSilhouettes';
import { findHideSpot, getRowCover } from './cover';
import {
  getTimeline, getTimelineScope, killAllTimelines, pauseWorldTimelines, resumeWorldTimelines, timelineMap,
} from '../animation/timelineMap';
import {
  registerOrbiterWork, registerArcDecorator, registerPowerHandle, clearRobotMotionRegistry,
} from '../animation/robotMotionRegistry';
import * as buildJobTimelineModule from '../animation/jobMoves/buildJobTimeline';
import * as decorTierModule from '../animation/jobMoves/decor/decorTier';
import { stationRippleKey } from '../animation/stationRipple';
import { positionForCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import { robotBoxAt } from '../animation/layerSwitch';
import * as layerSwitchModule from '../animation/layerSwitch';
import * as swimModule from '../animation/swimAnimation';
import { GEM_CANVAS_H, gemWidth, getRobotGem } from '../components/robot/gem/polygon';
import { bodyShapeFromAdsr, calculateBodyScale } from '../components/robot/robotVisualHelpers';
import { setRef, clearRefs } from '../utils/refs';
import { useLocaleStore } from '../stores/localeStore';
import { useAudioStore } from '../stores/audioStore';
import { AudioEngine } from '../engine/AudioEngine';
import {
  AUDIO_LOAD_PRESETS, BACK_HOSTS_ENABLED, BACK_LAYER_SCALE, BOB_PX, LAYER_DISSOLVE_SECONDS, POWER_DOWN_SECONDS, STATION_ARC_SECONDS,
  SWIM_SPEED, WAIT_RETRY_SECONDS,
} from '../constants';
import type { Actor } from '../types/Actor';
import type { Box } from '../types/Box';
import type { DockingState, JobType, Robot } from '../types/Robot';
import type { Vec2 } from '../types/Vec2';
import * as deckCameraModule from '@/animation/deckCamera';

// vitest.setup.ts mocks gsap and fires every timeline's onComplete on a microtask, which would
// spin the wait → next → wait cycle forever. Real GSAP with the global timeline paused: nothing
// advances on its own, and each test finishes a leg with progress(1).
vi.unmock('gsap');

// ========================================
// FIXTURES
// ========================================
const SVG_NS = 'http://www.w3.org/2000/svg';
const LOCALE = 'work-loop-test';
const GEM_SEED = 20261004;
const gem = getRobotGem(GEM_SEED);
const BPM = 110;

/** One real placed world, built once; its eligible work-site actors. */
let WORLD: Actor[] = [];
let SITES: { actor: Actor; site: WorkSite }[] = [];

function registerLocale(actors: Actor[], robots: Robot[]): void {
  useLocaleStore.setState({
    locales: {
      [LOCALE]: {
        id: LOCALE, attenuationStyleId: 'pelagos', name: LOCALE, coordinates: { x: 3, y: 7 },
        dayStartTimestamp: 0, createdAtMeasure: 0, robots, actors, companies: [],
      },
    },
  });
}

/** Single-job sites only, so a site's job is unambiguous. */
const singleJob = () => SITES.filter((s) => s.site.jobs.length === 1);

/** Two single-job sites sharing a job, and one single-job site with a different job. */
function sitesForSwitch(): { a: Actor; c: Actor; b: Actor; job: JobType; other: JobType } {
  const byJob = new Map<JobType, Actor[]>();
  for (const s of singleJob()) byJob.set(s.site.jobs[0], [...(byJob.get(s.site.jobs[0]) ?? []), s.actor]);
  const [job, [a, c]] = [...byJob].find(([, v]) => v.length >= 2)!;
  const [other, [b]] = [...byJob].find(([j]) => j !== job)!;
  return { a, c, b, job, other };
}

const siteOf = (actor: Actor) => getWorkSite(actor)!;

function robot(id: string, centre: Vec2, over: Partial<Robot> = {}): Robot {
  return {
    id,
    gemSeed: GEM_SEED,
    identityColor: '#88ccff',
    position: positionForCentre(centre, gem),
    docking: 'active',
    activity: 'emerging',
    batteryLevel: 100,
    octaveRange: [2, 4],
    audioAttributes: { adsr: { attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.6 }, filterFreq: 0, waveform: 'sine' },
    ...over,
  } as Robot;
}

/** Mount a robot's mover (the registered body: `div.mover.mover--robot`, Phase 53 Task 13) and two
 *  orbiters, and register its orbiter control. */
function mount(id: string) {
  const el = document.body.appendChild(document.createElement('div'));
  el.className = 'mover mover--robot';
  const svg = el.appendChild(document.createElementNS(SVG_NS, 'svg'));
  const r = get(id);
  gsap.set(el, { x: r.position.x, y: r.position.y, immediateRender: true }); // renders even with the global timeline paused
  setRef(`robot-${id}`, el);
  const locals = [0, 1].map(() => {
    const copy = svg.appendChild(document.createElementNS(SVG_NS, 'g'));
    const local = copy.appendChild(document.createElementNS(SVG_NS, 'g'));
    gsap.set(local, { x: 0, y: 0, scale: 1, immediateRender: true });
    return local;
  });
  const control = { lock: vi.fn(() => locals), unlock: vi.fn() };
  registerOrbiterWork(id, control);
  return { el, locals, control };
}

const get = (id: string) => useLocaleStore.getState().getLocaleById(LOCALE)!.robots.find((r) => r.id === id)!;

/** Finish a leg: run its timeline to the end, firing its onComplete. */
function finish(key: string): void {
  const tl = getTimeline(key);
  if (!tl) throw new Error(`no timeline ${key}; have ${[...timelineMap.keys()].join(', ')}`);
  tl.progress(1);
}

let clock = 0;
const now = () => clock;

// ========================================
// SETUP
// ========================================
beforeAll(() => {
  gsap.globalTimeline.pause();
  useLocaleStore.getState().addLocale('pelagos', {
    id: 'work-loop-world', attenuationStyleId: 'pelagos', name: 'w', coordinates: { x: 3, y: 7 },
    dayStartTimestamp: 0, createdAtMeasure: 0, robots: [], actors: [], companies: [],
  });
  WORLD = placeDistrict('work-loop-world');
  // The J1–J3 tests run with background hosts off (`backHosts: false` on every start before the
  // Task 32 block) — Task 34's "coverage still holds without background hosts" — so their sites
  // are the front-row ones whatever BACK_HOSTS_ENABLED ships as.
  SITES = WORLD.filter((a) => isWorkSiteEligible(a, { backHosts: false }))
    .map((actor) => ({ actor, site: getWorkSite(actor)! }))
    .filter((s) => s.site);
});

afterAll(() => {
  gsap.globalTimeline.resume();
});

beforeEach(() => {
  clock = 100;
  useAudioStore.setState({ bpm: BPM });
});

afterEach(() => {
  stopWorkLoop();
  killAllTimelines();
  clearRefs();
  clearRobotMotionRegistry();
  document.body.innerHTML = '';
});

// ========================================
// TESTS
// ========================================
describe('workLoop — the site cycle (Phase 43 Task 22, spec §1.7)', () => {
  it('the fixture world has the sites these tests need', () => {
    expect(SITES.length).toBeGreaterThanOrEqual(7);
    expect(() => sitesForSwitch()).not.toThrow();
  });

  it("next(): an Active robot takes a ready site — 'transit', the site held, the job set, a swim to the park", () => {
    const { a, job } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');

    const r = get('r1');
    expect(r.activity).toBe('transit');
    expect(r.siteId).toBe(a.id);
    expect(r.job).toBe(job);
    expect(getSiteState(a.id)?.heldBy).toBe('r1');
    expect(getTimeline('swim-r1')).toBeDefined();
    expect(getTimelineScope('swim-r1')).toBe('world'); // a world mover: the power rocker's pause freezes it
  });

  it("arrival writes the park position and starts 'working' with the orbiters locked", () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    const { el, control } = mount('r1');
    next('r1');
    finish('swim-r1');

    const park = positionForCentre(siteOf(a).park, gem);
    const r = get('r1');
    expect(r.position).toEqual(park);
    expect(r.activity).toBe('working');
    expect(r.siteId).toBe(a.id);
    expect(control.lock).toHaveBeenCalledTimes(1);
    expect(control.unlock).not.toHaveBeenCalled();
    expect(Number(gsap.getProperty(el, 'x'))).toBeCloseTo(park.x, 3); // GSAP rounds transforms to 4 places
    expect(getTimeline('work-r1')).toBeDefined();
    expect(getTimelineScope('work-r1')).toBe('world');
    expect(getTimeline('work-r1')!.duration()).toBeCloseTo(jobDuration(BPM), 6);
  });

  it('finishing the job unlocks the orbiters and releases the site with readyAt = now + siteCooldown(n)', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    const { control } = mount('r1');
    next('r1');
    finish('swim-r1');
    clock = 250;
    finish('work-r1');

    expect(control.unlock).toHaveBeenCalledTimes(1);
    expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: 250 + siteCooldown(1) });
    expect(get('r1').siteId).toBeUndefined();
  });

  it('the cooldown counts every eligible site in the world, not just the ones in use', () => {
    registerLocale(WORLD, [robot('r1', SITES[0].site.park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    const held = get('r1').siteId!;
    finish('swim-r1');
    finish('work-r1');
    // n large enough that the clamp doesn't hide it (COOLDOWN_MIN binds below ~7 sites).
    expect(siteCooldown(SITES.length)).toBeGreaterThan(siteCooldown(1));
    expect(getSiteState(held)!.readyAt).toBe(100 + siteCooldown(SITES.length));
  });

  it("no ready site → 'waiting' with a finite bob of WAIT_RETRY_SECONDS, then it asks again", () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    const { el } = mount('r1');
    next('r1');
    finish('swim-r1');
    finish('work-r1');

    expect(get('r1').activity).toBe('waiting');
    expect(get('r1').siteId).toBeUndefined();
    const bob = getTimeline('bob-wait-r1')!;
    expect(getTimelineScope('bob-wait-r1')).toBe('world');
    expect(bob.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
    const y0 = get('r1').position.y;
    bob.progress(0.5); // the yoyo's peak
    expect(Number(gsap.getProperty(el, 'y'))).toBeCloseTo(y0 - BOB_PX, 3);
    bob.progress(1);
    // It asked again: still cooling, so it waits again, back where it started.
    expect(Number(gsap.getProperty(el, 'y'))).toBeCloseTo(y0, 3);
    expect(get('r1').activity).toBe('waiting');
    expect(getTimeline('bob-wait-r1')).not.toBe(bob);
  });

  it('a site is not chosen again before its readyAt — and is at exactly readyAt', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    finish('swim-r1');
    finish('work-r1');
    const readyAt = getSiteState(a.id)!.readyAt;

    clock = readyAt - 0.001;
    finish('bob-wait-r1');
    expect(get('r1').activity).toBe('waiting');

    clock = readyAt;
    finish('bob-wait-r1');
    // Taken. It's already on the park, so the zero-length swim lands at once: 'working'.
    expect(get('r1').siteId).toBe(a.id);
    expect(getSiteState(a.id)!.heldBy).toBe('r1');
    expect(get('r1').activity).toBe('working');
  });

  // Power is a pause (docs/specs/OFF_SCREEN.md assumption 4, docs/tasks/OFF_SCREEN.md Task 4): the loop's clock is
  // wall time minus every paused span, so a cooldown stamped before a pause keeps its meaning after it — no robot
  // finds every site ready the moment the tablet comes back on.
  describe('pauseWorkLoop / resumeWorkLoop', () => {
    /** Run r1 through one job on `a` from the park at clock 100, so `a` carries a cooldown; returns it. */
    function releaseOnce(a: ReturnType<typeof sitesForSwitch>['a']): number {
      registerLocale([a], [robot('r1', siteOf(a).park)]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      finish('swim-r1');
      finish('work-r1');
      return getSiteState(a.id)!.readyAt - clock;
    }

    it('a cooldown stamped before a pause is still unexpired after a long gap and a resume, and expires at the shifted time', () => {
      const { a } = sitesForSwitch();
      const cooldown = releaseOnce(a); // readyAt = 100 + cooldown

      clock = 101;
      pauseWorkLoop();
      clock = 1e6; // wall time flies while the tablet is off
      resumeWorkLoop();

      // Loop time is 101 again — the site is not ready...
      finish('bob-wait-r1');
      expect(get('r1').activity).toBe('waiting');

      // ...until the rest of the cooldown has passed in wall time since the resume.
      clock = 1e6 + cooldown - 1 - 0.001;
      finish('bob-wait-r1');
      expect(get('r1').activity).toBe('waiting');

      clock = 1e6 + cooldown - 1;
      finish('bob-wait-r1');
      expect(get('r1').siteId).toBe(a.id);
      expect(get('r1').activity).toBe('working');
    });

    // docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R27: the loop may still decide while the tablet is off (a leg that ends
    // as the pause begins), and that decision reads the clock the pause froze.
    it('a decision taken during the pause reads the frozen clock: a cooldown does not run out while the tablet is off', () => {
      const { a } = sitesForSwitch();
      releaseOnce(a);

      clock = 101;
      pauseWorkLoop();
      clock = 1e6; // long past the cooldown in wall time
      finish('bob-wait-r1');

      expect(get('r1').activity).toBe('waiting');
      expect(get('r1').siteId).not.toBe(a.id);
    });

    it('two pauses accumulate', () => {
      const { a } = sitesForSwitch();
      const cooldown = releaseOnce(a);

      clock = 101; pauseWorkLoop();
      clock = 200; resumeWorkLoop(); // 99 s paused
      clock = 210; pauseWorkLoop();
      clock = 400; resumeWorkLoop(); // 289 s paused in all: loop time at wall 400 is 111

      clock = 389 + cooldown - 0.001;
      finish('bob-wait-r1');
      expect(get('r1').activity).toBe('waiting');

      clock = 389 + cooldown;
      finish('bob-wait-r1');
      expect(get('r1').siteId).toBe(a.id);
    });

    it('a second pause while paused, a resume while running, and both without a loop are no-ops', () => {
      expect(() => { pauseWorkLoop(); resumeWorkLoop(); }).not.toThrow(); // no loop

      const { a } = sitesForSwitch();
      const cooldown = releaseOnce(a);
      resumeWorkLoop(); // nothing to resume
      clock = 101; pauseWorkLoop();
      clock = 150; pauseWorkLoop(); // ignored: the pause began at 101
      clock = 300; resumeWorkLoop(); // 199 s paused

      clock = 299 + cooldown - 0.001;
      finish('bob-wait-r1');
      expect(get('r1').activity).toBe('waiting');
      clock = 299 + cooldown;
      finish('bob-wait-r1');
      expect(get('r1').siteId).toBe(a.id);
    });

    it('startWorkLoop starts the shift from zero: a new run stamps readyAt against the unshifted clock', () => {
      const { a } = sitesForSwitch();
      const cooldown = releaseOnce(a);
      clock = 101; pauseWorkLoop();
      clock = 1e6; resumeWorkLoop();
      stopWorkLoop();

      clock = 100;
      expect(releaseOnce(a)).toBe(cooldown); // readyAt - clock, with no paused seconds subtracted
    });
  });

  it('one robot per site: a second robot does not take a held site', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park), robot('r2', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    mount('r2');
    next('r1');
    next('r2');
    expect(get('r1').siteId).toBe(a.id);
    expect(get('r2').activity).toBe('waiting');
    expect(get('r2').siteId).toBeUndefined();
    // Still held while working.
    finish('swim-r1');
    finish('bob-wait-r2');
    expect(get('r2').activity).toBe('waiting');
  });

  it('the job sticks across sites until no ready site hosts it, then switches', () => {
    const { a, c, b, job, other } = sitesForSwitch();
    // b first, so a loop that ignored the held job would switch to it at rand 0.
    registerLocale([b, a, c], [robot('r1', siteOf(a).park, { job })]);
    startWorkLoop(LOCALE, { now, rand: () => 0, backHosts: false });
    mount('r1');

    next('r1');
    expect(get('r1').siteId).toBe(a.id);
    finish('swim-r1');
    finish('work-r1');
    expect(get('r1').siteId).toBe(c.id); // a is cooling; c hosts the same job
    expect(get('r1').job).toBe(job);
    finish('swim-r1');
    finish('work-r1');
    expect(get('r1').siteId).toBe(b.id); // a and c cooling: switch
    expect(get('r1').job).toBe(other);
  });

  it("a switch prefers a job no other robot holds — read from the robots' live activity", () => {
    const { a, b, c, job, other } = sitesForSwitch();
    // r2 is working `job` at a; r1 has no job; c (job) comes before b (other), so without the
    // held rule rand 0 would send r1 to c.
    registerLocale([a, c, b], [robot('r1', { x: 900, y: 300 }), robot('r2', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, rand: () => 0, backHosts: false });
    mount('r1');
    mount('r2');
    next('r2');
    expect(get('r2').job).toBe(job);
    next('r1');
    expect(get('r1').job).toBe(other);
    expect(get('r1').siteId).toBe(b.id);
  });

  it('a job that ends after the robot stopped being Active still releases the site and clears siteId', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    const { control } = mount('r1');
    next('r1');
    finish('swim-r1');
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'recalled' });
    lastBarIn('r1', 0); // its last bar begins now: no time to wait (roadmap 107 Task 16)
    finish('work-r1');
    expect(control.unlock).toHaveBeenCalledTimes(1);
    expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: 100 + siteCooldown(1) });
    expect(get('r1').siteId).toBeUndefined();
    // next() sends a non-Active robot off to hide rather than to another site (roadmap 107 Task 13). On a's park it is
    // already just short of its cover, so the swim there is zero-length and it holds at once.
    expect(getTimeline('bob-wait-r1')).toBeUndefined();
    const park = positionForCentre(siteOf(a).park, gem);
    expect(spotFor('foreground', park).short).toEqual(park);
    expect(get('r1').position).toEqual(park);
    expect(get('r1').activity).toBe('hiding');
  });

  it('a charging robot that is not Active is left alone by next()', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park, { docking: 'docked', activity: 'offstage' })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('offstage');
    expect(getSiteState(a.id)?.heldBy).toBeUndefined();
    expect(timelineMap.size).toBe(0);
  });

  it('next() before start, or for an unknown robot, does nothing and does not throw', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park)]);
    expect(() => next('r1')).not.toThrow();
    expect(get('r1').activity).toBe('emerging');
    startWorkLoop(LOCALE, { now, backHosts: false }); // nothing mounted, so nothing to adopt
    expect(() => next('ghost')).not.toThrow();
    expect(timelineMap.size).toBe(0);
  });

  it('a robot with no mounted body still swims for the travel time, works for jobDuration and releases', () => {
    const { a } = sitesForSwitch();
    const start = { x: 200, y: 200 };
    registerLocale([a], [robot('r1', start)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    next('r1');
    // createSwimTimeline has no ref to animate; the loop still needs an arrival it can finish.
    const from = positionForCentre(start, gem);
    const to = positionForCentre(siteOf(a).park, gem);
    expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(Math.hypot(to.x - from.x, to.y - from.y) / SWIM_SPEED, 6);
    expect(get('r1').activity).toBe('transit');
    finish('swim-r1');
    expect(get('r1').position).toEqual(to);
    expect(get('r1').activity).toBe('working');
    expect(getTimeline('work-r1')!.duration()).toBeCloseTo(jobDuration(BPM), 6);
    finish('work-r1');
    expect(getSiteState(a.id)!.heldBy).toBeUndefined();
  });

  it('reduced motion: the wait holds still', () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(a).park)]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      next('r1');
      finish('swim-r1');
      finish('work-r1');
      const y0 = Number(gsap.getProperty(el, 'y'));
      getTimeline('bob-wait-r1')!.progress(0.25);
      expect(Number(gsap.getProperty(el, 'y'))).toBe(y0);
      expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  describe('startWorkLoop / stopWorkLoop', () => {
    it('stop kills every work-, swim- and bob-wait- timeline and clears the site state', () => {
      const { a, b, c } = sitesForSwitch();
      registerLocale([a, b], [robot('r1', siteOf(a).park), robot('r2', siteOf(b).park), robot('r3', siteOf(c).park)]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      mount('r2');
      mount('r3');
      next('r1');
      finish('swim-r1'); // r1 working
      next('r2'); // r2 in transit
      next('r3'); // r3 waiting (a and b held)
      expect(getTimeline('work-r1')).toBeDefined();
      expect(getTimeline('swim-r2')).toBeDefined();
      expect(getTimeline('bob-wait-r3')).toBeDefined();
      const unrelated = gsap.timeline();
      timelineMap.set('robot-halo-r1', unrelated);

      stopWorkLoop();
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(getTimeline('swim-r2')).toBeUndefined();
      expect(getTimeline('bob-wait-r3')).toBeUndefined();
      expect(getTimeline('robot-halo-r1')).toBe(unrelated);
      expect(getSiteState(a.id)).toBeUndefined();
      expect(getSiteState(b.id)).toBeUndefined();
    });

    it('stop mid-job finishes the job visually (orbiters docked, bob at rest) and unlocks, without next()', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(a).park)]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el, locals, control } = mount('r1');
      next('r1');
      finish('swim-r1');
      getTimeline('work-r1')!.progress(0.5);
      const parkY = get('r1').position.y;

      stopWorkLoop();
      expect(control.unlock).toHaveBeenCalledTimes(1);
      for (const l of locals) {
        expect(Number(gsap.getProperty(l, 'x'))).toBeCloseTo(0, 6);
        expect(Number(gsap.getProperty(l, 'y'))).toBeCloseTo(0, 6);
      }
      expect(Number(gsap.getProperty(el, 'y'))).toBeCloseTo(parkY, 3);
      expect(get('r1').activity).toBe('working'); // T23's restart decides what happens next
    });

    it('a leg finishing after stop changes nothing', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      const swim = getTimeline('swim-r1')!;
      stopWorkLoop();
      const before = get('r1');
      swim.progress(1);
      expect(get('r1')).toBe(before);
      expect(timelineMap.size).toBe(0);
    });

    it('start is idempotent; stop is safe when not running; a restart starts clean', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(a).park)]);
      expect(() => stopWorkLoop()).not.toThrow();
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(getSiteState(a.id)?.heldBy).toBe('r1');
      stopWorkLoop();
      stopWorkLoop();
      clearRefs(); // a mounted robot would be adopted by the restart (tested under Task 23)
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(getSiteState(a.id)).toBeUndefined();
    });
  });

  it('never touches AudioEngine through a full cycle (Strict Separation)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    finish('swim-r1');
    finish('work-r1');
    finish('bob-wait-r1');
    clock = 1e6;
    finish('bob-wait-r1');
    finish('swim-r1');
    stopWorkLoop();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

// ========================================
// TASK 23 — STATIONS, RECALL AND MOUNTS
// ========================================
const stations = () => getStations(LOCALE);
const setRobots = (robots: Robot[]) => useLocaleStore.getState().setLocaleData(LOCALE, { robots });
const robots = () => useLocaleStore.getState().getLocaleById(LOCALE)!.robots;
const xy = (el: Element) => ({ x: Number(gsap.getProperty(el, 'x')), y: Number(gsap.getProperty(el, 'y')) });
const opacity = (el: Element) => Number(gsap.getProperty(el, 'opacity'));
const scale = (el: Element) => Number(gsap.getProperty(el, 'scaleX'));
const isHidden = (el: HTMLElement | SVGElement) => el.style.visibility === 'hidden' && opacity(el) === 0;
const isShown = (el: HTMLElement | SVGElement) => el.style.visibility !== 'hidden' && opacity(el) === 1;
const distance = (p: Vec2, q: Vec2) => Math.hypot(p.x - q.x, p.y - q.y);

// Roadmap 107 Task 13: a robot that isn't Active leaves for a spot just short of cover (cover.ts), not a station.
type Row = 'foreground' | 'background';
const BODY_SCALE = calculateBodyScale([2, 4], bodyShapeFromAdsr({ attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.6 }).scale);
/** The fixture robot's drawn box relative to its position, at `row`'s scale, as the loop reads it. */
const boxIn = (row: Row) => robotBoxAt(gem, BODY_SCALE * (row === 'background' ? BACK_LAYER_SCALE : 1));
/** The spot findHideSpot gives a robot at `position` in `row`, with `taken` held. */
const spotFor = (row: Row, position: Vec2, taken: Box[] = []) => findHideSpot(getRowCover(LOCALE, row), boxIn(row), position, taken);
/** The spot robot `id` would leave for from where the store has it now, in its own row, nothing taken. */
const spotOf = (id: string) => spotFor(get(id).layer ?? 'foreground', get(id).position);

/** A robot position in the middle band of the world (registered with LOCALE) whose spot in `row` is `kind`, with a swim
 *  of some length to it, and that `also` accepts. */
function startFor(row: Row, kind: 'cover' | 'edge', also: (position: Vec2) => boolean = () => true): Vec2 {
  for (let y = 200; y <= 900; y += 50) {
    for (let x = 60; x <= 1860; x += 60) {
      const position = positionForCentre({ x, y }, gem);
      const spot = spotFor(row, position);
      if (spot.kind === kind && distance(spot.short, position) > 20 && also(position)) return position;
    }
  }
  throw new Error(`no ${kind} start in the ${row} row`);
}

function nearestStation(centre: Vec2, among = stations()): Station {
  return [...among].sort((p, q) => distance(p.center, centre) - distance(q.center, centre))[0];
}

/** Register a spy as the robot's arc decorator (RobotBody's halo ripple). */
function decorate(id: string) {
  const fn = vi.fn();
  registerArcDecorator(id, fn);
  return fn;
}

/** The lifecycle tick's write, then its seam call — the order robotSystems.ts uses. */
function land(id: string, docking: DockingState, to: 'recalled' | 'active' | 'docked') {
  useLocaleStore.getState().updateRobot(LOCALE, id, { docking });
  onLifecycleChange(LOCALE, id, to);
}

/** A recall whose last bar begins now (the cue tick's lastBarIn with no seconds left), so the robot's next decision
 *  leaves at once (roadmap 107 Task 16): for the tests that pin what follows a leave, not when it starts. */
function recall(id: string) {
  land(id, 'recalled', 'recalled');
  lastBarIn(id, 0);
}

/** A station's front fragment with its ripple circle and gradient, as ChargingStation draws it. */
function mountFront(stationId: string) {
  const svg = document.body.appendChild(document.createElementNS(SVG_NS, 'svg'));
  const front = svg.appendChild(document.createElementNS(SVG_NS, 'g'));
  const gradient = front.appendChild(document.createElementNS(SVG_NS, 'radialGradient'));
  gradient.setAttribute('id', `station-ripple-${stationId}`);
  const stops = Array.from({ length: 5 }, () => gradient.appendChild(document.createElementNS(SVG_NS, 'stop')));
  const circle = front.appendChild(document.createElementNS(SVG_NS, 'circle'));
  circle.setAttribute('class', 'station__ripple');
  setRef(`station-front-${stationId}`, front);
  return { stops };
}

function withReducedMotion(fn: () => void) {
  const matchMedia = window.matchMedia;
  window.matchMedia = ((query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  try {
    fn();
  } finally {
    window.matchMedia = matchMedia;
  }
}

/** One site; r1 Active, working at it, mounted, the loop running. */
function workingAtA() {
  const { a } = sitesForSwitch();
  registerLocale([a], [robot('r1', siteOf(a).park)]);
  startWorkLoop(LOCALE, { now, backHosts: false });
  const m = mount('r1');
  next('r1');
  finish('swim-r1');
  expect(get('r1').activity).toBe('working');
  return { a, ...m };
}

describe('workLoop — stations, recall and mounts (Phase 43 Task 23, spec §1.6/§1.7)', () => {
  it('the fixture world has at least two stations', () => {
    registerLocale([sitesForSwitch().a], []);
    expect(stations().length).toBeGreaterThanOrEqual(2);
  });

  describe('onRobotMounted and adopt, with no station (roadmap 107 Task 23, spec §1.6)', () => {
    /** The world's first bar as placeRosterAtStart writes it (Task 22): r1 Active, 'transit' at a's park with a's job;
     *  r2 Docked, 'offstage' below the world in the back row; r3 Active, 'emerging', mid-world, with the same job. Sites
     *  a, c (a's job) and b. r3 holding a's job means a robot that lost its own would draw b's (unheld) job and swim off
     *  there; keeping its job, r1 stays at a. All three mounted, the loop not yet running. */
    function firstBar() {
      const { a, b, c, job } = sitesForSwitch();
      registerLocale([a, c, b], [
        robot('r1', siteOf(a).park, { activity: 'transit', siteId: a.id, job }),
        robot('r2', { x: 700, y: 1150 }, { docking: 'docked', activity: 'offstage', layer: 'background' }),
        robot('r3', { x: 300, y: 300 }, { activity: 'emerging', job }),
      ]);
      const m = { r1: mount('r1'), r2: mount('r2'), r3: mount('r3') };
      return { a, job, ...m };
    }

    it("mounted with no loop: only an 'offstage' robot is hidden, where it is; the rest stay shown where they stand, nothing written and no timeline", () => {
      const { r1, r2, r3 } = firstBar();
      const before = robots();
      for (const id of ['r1', 'r2', 'r3']) onRobotMounted(LOCALE, id);

      expect(isShown(r1.el)).toBe(true); // the still world under the veil already has it
      expect(xy(r1.el).x).toBeCloseTo(get('r1').position.x, 3);
      expect(xy(r1.el).y).toBeCloseTo(get('r1').position.y, 3);
      expect(isShown(r3.el)).toBe(true);
      expect(isHidden(r2.el)).toBe(true);
      expect(xy(r2.el).x).toBeCloseTo(get('r2').position.x, 3);
      expect(xy(r2.el).y).toBeCloseTo(get('r2').position.y, 3);
      expect(robots()).toBe(before); // no position, row or station written
      expect(timelineMap.size).toBe(0);
    });

    it('at startWorkLoop the robot at its park holds its site and starts its job there with no swim; the Docked one stays hidden where it is', () => {
      const { a, job, r1, r2 } = firstBar();
      for (const id of ['r1', 'r2', 'r3']) onRobotMounted(LOCALE, id);
      const park = get('r1').position;
      const docked = get('r2');
      startWorkLoop(LOCALE, { now, backHosts: false });

      expect(get('r1').activity).toBe('working');
      expect(get('r1').siteId).toBe(a.id);
      expect(get('r1').job).toBe(job);
      expect(getSiteState(a.id)!.heldBy).toBe('r1');
      expect(getTimeline('swim-r1')?.duration() ?? 0).toBe(0);
      expect(xy(r1.el).x).toBeCloseTo(park.x, 3);
      expect(xy(r1.el).y).toBeCloseTo(park.y, 3);
      expect(isShown(r1.el)).toBe(true);

      expect(get('r2')).toBe(docked); // nothing written: no station, no port, its row kept
      expect(isHidden(r2.el)).toBe(true);
    });

    it.each(['docked', 'undocking'] as const)("a re-mount of a %s 'offstage' robot with the loop running: hidden where it is, nothing written, no timeline", (docking) => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 700, y: 1150 }, { docking, activity: 'offstage', layer: 'background' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      gsap.set(el, { autoAlpha: 1, immediateRender: true }); // whatever a fresh body shows
      const before = get('r1');
      onRobotMounted(LOCALE, 'r1');

      expect(isHidden(el)).toBe(true);
      expect(xy(el).x).toBeCloseTo(before.position.x, 3);
      expect(xy(el).y).toBeCloseTo(before.position.y, 3);
      expect(get('r1')).toBe(before);
      expect(timelineMap.size).toBe(0);
    });

    it("an adopted Active 'emerging' robot is shown at its position and decides: to a site, with no arc and no halo ripple", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 300, y: 300 }, { activity: 'emerging' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      const deco = decorate('r1');
      gsap.set(el, { autoAlpha: 0, immediateRender: true });
      const at = get('r1').position;
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el)).toBe(true);
      expect(xy(el).x).toBeCloseTo(at.x, 3);
      expect(xy(el).y).toBeCloseTo(at.y, 3);
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(a.id);
      expect(deco).not.toHaveBeenCalled();
    });

    it("an adopted 'hiding' Recalled robot leaves afresh, from where it holds", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      setRobots([{ ...robot('r1', { x: 0, y: 0 }, { docking: 'recalled', activity: 'hiding' }), position: from }]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      lastBarIn('r1', 0); // its last bar begins now
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el)).toBe(true);
      expect(get('r1').activity).toBe('leaving');
      expect(getHeldSpot('r1')).toEqual(spotFor('foreground', from));
      finish('swim-r1');
      expect(get('r1').activity).toBe('hiding');
      expect(get('r1').position).toEqual(spotFor('foreground', from).short);
    });

    it("a Docked robot still in view at a re-mount (late) leaves from where it is, in its own row; nothing hides it at a port", () => {
      registerLocale(WORLD, []);
      const from = startFor('background', 'cover');
      setRobots([{ ...robot('r1', { x: 0, y: 0 }, { docking: 'docked', activity: 'transit', layer: 'background' }), position: from }]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el)).toBe(true);
      expect(get('r1').activity).toBe('leaving');
      expect(get('r1').layer).toBe('background');
      expect(getHeldSpot('r1')).toEqual(spotFor('background', from));
    });

    it('a restart adopts a robot that was mid-job: it is shown and takes a site again', () => {
      const { a, el } = workingAtA();
      stopWorkLoop();
      gsap.set(el, { autoAlpha: 0, immediateRender: true });
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(isShown(el)).toBe(true);
      expect(get('r1').siteId).toBe(a.id);
      expect(getSiteState(a.id)!.heldBy).toBe('r1');
      expect(get('r1').activity).toBe('working'); // already on the park: the swim lands at once
    });

    it('a remount mid-transit releases the held site (no cooldown) and starts over', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      const oldSwim = getTimeline('swim-r1');
      onRobotMounted(LOCALE, 'r1');
      // Without the release, its own hold would leave a not ready and it would wait.
      expect(get('r1').activity).toBe('transit');
      expect(getSiteState(a.id)!.heldBy).toBe('r1');
      expect(getTimeline('swim-r1')).not.toBe(oldSwim);
    });

    it('for another locale, it does nothing', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 300, y: 300 }, { activity: 'emerging' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      const at = get('r1').position;
      onRobotMounted('elsewhere', 'r1');
      expect(timelineMap.size).toBe(0);
      expect(get('r1').activity).toBe('emerging');
      expect(xy(el)).toEqual({ x: at.x, y: at.y });
    });
  });

  describe("recall ('recalled')", () => {
    it('while working: the job completes, then the robot leaves for its spot (roadmap 107 Task 13)', () => {
      const { a } = workingAtA();
      const job = getTimeline('work-r1');
      recall('r1');
      expect(get('r1').activity).toBe('working');
      expect(getTimeline('work-r1')).toBe(job);

      clock = 140;
      const park = get('r1').position;
      finish('work-r1');
      expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: 140 + siteCooldown(1) });
      expect(get('r1').siteId).toBeUndefined();
      expect(get('r1').stationId).toBeUndefined();
      // On a's park it is already just short of its cover: the swim there is zero-length and it holds at once.
      expect(spotFor('foreground', park).short).toEqual(park);
      expect(get('r1').position).toEqual(park);
      expect(get('r1').activity).toBe('hiding');
    });

    it('in transit with time for the job: it swims on and works it, then leaves, the site resting as after any job (roadmap 107 Tasks 16, 17)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      const swim = getTimeline('swim-r1')!;
      swim.progress(0.5);

      land('r1', 'recalled', 'recalled');
      lastBarIn('r1', 60); // time for the job and the trip from the park
      expect(getTimeline('swim-r1')).toBe(swim);
      expect(get('r1').activity).toBe('transit');
      expect(getSiteState(a.id)!.heldBy).toBe('r1');
      swim.progress(1);
      expect(get('r1').activity).toBe('working');
      lastBarIn('r1', 0); // the job done, its last bar is due
      finish('work-r1');
      expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: clock + siteCooldown(1) });
      // On a's park, just short of its cover: the swim is zero-length and it holds at once.
      expect(get('r1').activity).toBe('hiding');
    });

    it('while waiting: the bob finishes, then it leaves (roadmap 107 Task 16)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(a).park), robot('r2', siteOf(a).park)]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      mount('r2');
      next('r1');
      next('r2');
      expect(get('r2').activity).toBe('waiting');
      const bob = getTimeline('bob-wait-r2');
      recall('r2');
      expect(getTimeline('bob-wait-r2')).toBe(bob);
      expect(get('r2').activity).toBe('waiting');
      finish('bob-wait-r2');
      // On a's park, just short of its cover: the swim is zero-length and it holds at once.
      expect(get('r2').activity).toBe('hiding');
    });

  });

  describe('entering and charging', () => {
    it('at its spot it slides behind cover over the given seconds at full size, a dock changing nothing, then is offstage and hidden', () => {
      const { el } = workingAtA();
      recall('r1');
      finish('work-r1');
      finish('swim-r1');
      const held = get('r1').position;
      hideOnBar('r1', STATION_ARC_SECONDS); // the grid's call (stageCues.ts)

      const slide = getTimeline('slide-r1')!;
      expect(slide.duration()).toBeCloseTo(STATION_ARC_SECONDS, 6);
      slide.progress(0.5);
      expect(isShown(el)).toBe(true);
      expect(scale(el)).toBe(1);

      land('r1', 'docked', 'docked'); // no visual change
      expect(getTimeline('slide-r1')).toBe(slide);
      slide.progress(1);
      expect(get('r1').activity).toBe('offstage');
      expect(get('r1').position).not.toEqual(held); // behind cover, past where it held
      expect(get('r1').stationId).toBeUndefined();
      expect(isHidden(el)).toBe(true);
      expect(scale(el)).toBe(1);
    });

    it("'active' while charging: the missed cue's slide out, no station arc (roadmap 107 Task 21)", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      const s = stations()[0];
      setRobots([robot('r1', s.port, { docking: 'undocking', activity: 'offstage', stationId: s.id })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      const deco = decorate('r1');
      onRobotMounted(LOCALE, 'r1');
      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo((8 * 60) / BPM / 4, 6);
      expect(getTimeline('station-r1')).toBeUndefined();
      expect(deco).not.toHaveBeenCalled();
    });

    it('next() leaves a returning or entering robot alone; the leg in flight decides', () => {
      workingAtA();
      recall('r1');
      finish('work-r1');
      const swim = getTimeline('swim-r1');
      next('r1');
      expect(getTimeline('swim-r1')).toBe(swim);
      finish('swim-r1');
      next('r1');
      expect(get('r1').activity).toBe('hiding');
      hideOnBar('r1', 2);
      const slide = getTimeline('slide-r1');
      next('r1');
      expect(getTimeline('slide-r1')).toBe(slide);
      expect(get('r1').activity).toBe('hiding');
    });
  });

  describe("turn-back ('active' before it is inside)", () => {
    it('while leaving: the swim stops, any spot is let go and it goes back to work', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 }, { docking: 'recalled', activity: 'waiting' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      lastBarIn('r1', 0);
      next('r1');
      expect(get('r1').activity).toBe('leaving');
      const home = getTimeline('swim-r1');

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(a.id);
      expect(getTimeline('swim-r1')).not.toBe(home);
      expect(getHeldSpot('r1')).toBeUndefined();
    });

    /** r1 recalled from work at a and holding at its spot ('hiding', no slide) — on a's park, just short of its cover, so
     *  a turn-back to a lands on a at once ('working'); every activity it is written from here on, in order. */
    function holdingAtSpot() {
      const w = workingAtA();
      recall('r1');
      finish('work-r1');
      finish('swim-r1');
      expect(get('r1').activity).toBe('hiding');
      expect(getTimeline('slide-r1')).toBeUndefined();
      const written: (string | undefined)[] = [];
      const unsubscribe = useLocaleStore.subscribe((state, prev) => {
        const now = state.locales[LOCALE]?.robots.find((r) => r.id === 'r1')?.activity;
        const was = prev.locales[LOCALE]?.robots.find((r) => r.id === 'r1')?.activity;
        if (now !== was) written.push(now);
      });
      return { ...w, written, unsubscribe };
    }

    it("'active' during the hold: it leaves its spot at once for a ready site, with no slide (backlog 84 Task 13)", () => {
      const { a, el, written, unsubscribe } = holdingAtSpot();
      clock = 1e6; // past a's cooldown from the job
      land('r1', 'active', 'active');
      unsubscribe();
      expect(get('r1').activity).toBe('working'); // a's park is where it held: the swim lands at once
      expect(get('r1').siteId).toBe(a.id);
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(isShown(el)).toBe(true);
      expect(scale(el)).toBe(1);
      expect(written).toEqual(['transit', 'working']);
    });

    it("'active' during the hold with no ready site: it waits where it held instead", () => {
      const { written, unsubscribe } = holdingAtSpot();
      land('r1', 'active', 'active'); // a is still cooling down from the job
      unsubscribe();
      expect(get('r1').activity).toBe('waiting');
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(written).toEqual(['waiting']);
    });

    it("'active' mid-slide: the slide reverses from where it is, never writes 'offstage', and the robot resumes at its start", () => {
      const { a, el, written, unsubscribe } = holdingAtSpot();
      const deco = decorate('r1');
      const held = get('r1').position;
      hideOnBar('r1', 2); // the grid's call (stageCues.ts)
      const arc = getTimeline('slide-r1')!;
      arc.progress(0.5);
      const mid = xy(el);
      expect(distance(mid, held)).toBeGreaterThan(0.5);

      clock = 1e6;
      land('r1', 'active', 'active');
      expect(getTimeline('slide-r1')).toBe(arc); // the same slide, not a new exit arc
      expect(arc.reversed()).toBe(true);
      expect(get('r1').activity).toBe('hiding'); // until the reverse ends
      expect(deco).not.toHaveBeenCalled(); // no 'spawn' arc

      arc.progress(0.25); // on the way back: the way it went
      expect(distance(xy(el), held)).toBeLessThan(distance(mid, held));
      expect(isShown(el)).toBe(true);
      expect(get('r1').activity).toBe('hiding');

      arc.progress(0);
      unsubscribe();
      expect(isShown(el)).toBe(true);
      expect(scale(el)).toBe(1);
      expect(get('r1').activity).toBe('working'); // a's park is where it held: the swim lands at once
      expect(get('r1').siteId).toBe(a.id);
      expect(getTimeline('slide-r1')).toBeUndefined(); // the reversed slide is done and gone
      expect(written).toEqual(['transit', 'working']); // never 'offstage', never 'emerging'
    });

    it("'active' mid-slide with no ready site: at the reverse's end it decides from short and waits there, the spot let go", () => {
      const { el, written, unsubscribe } = holdingAtSpot();
      const short = get('r1').position;
      hideOnBar('r1', 2);
      const slide = getTimeline('slide-r1')!;
      slide.progress(0.5);
      land('r1', 'active', 'active'); // a is still cooling down from the job
      expect(get('r1').activity).toBe('hiding');
      slide.progress(0);
      unsubscribe();
      expect(written).toEqual(['waiting']);
      expect(distance(get('r1').position, short)).toBeLessThan(1e-6);
      expect(distance(xy(el), short)).toBeLessThan(0.01);
    });

    it('a power-off during the reverse: the slide keeps running backwards after the power-on, and the robot resumes', () => {
      const { el } = holdingAtSpot();
      hideOnBar('r1', 2);
      const arc = getTimeline('slide-r1')!;
      arc.progress(0.5);
      clock = 1e6;
      land('r1', 'active', 'active');
      pauseWorldTimelines();
      expect(arc.paused()).toBe(true);
      resumeWorldTimelines();
      expect(arc.paused()).toBe(false);
      expect(arc.reversed()).toBe(true); // GSAP's play() would have turned it forward, to a hidden robot that is Active
      arc.progress(0);
      expect(isShown(el)).toBe(true);
      expect(get('r1').activity).toBe('working'); // resumed: a, where it held
    });

    it('a second Active landing during the reverse changes nothing: the same reverse, and one resume at its end', () => {
      const { a, written, unsubscribe } = holdingAtSpot();
      hideOnBar('r1', 2);
      const arc = getTimeline('slide-r1')!;
      arc.progress(0.5);
      clock = 1e6;
      land('r1', 'active', 'active');
      recall('r1'); // 'recalled' leaves a hiding robot alone
      land('r1', 'active', 'active');
      expect(getTimeline('slide-r1')).toBe(arc);
      expect(arc.reversed()).toBe(true);
      expect(get('r1').activity).toBe('hiding');
      arc.progress(0);
      unsubscribe();
      expect(written).toEqual(['transit', 'working']);
      expect(get('r1').siteId).toBe(a.id);
    });

    it('recalled again during the reverse: at its end it leaves again and holds at its spot for a fresh slide', () => {
      holdingAtSpot();
      hideOnBar('r1', 2);
      const arc = getTimeline('slide-r1')!;
      arc.progress(0.5);
      land('r1', 'active', 'active');
      recall('r1');
      arc.progress(0);
      // Still just short of its cover, so the swim there is zero-length and lands at once.
      expect(get('r1').activity).toBe('hiding');
      expect(getTimeline('slide-r1')).toBeUndefined();
      hideOnBar('r1', 1.5);
      expect(getTimeline('slide-r1')).not.toBe(arc);
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(1.5, 6);
    });

    it('with no mounted body (and no spot kept: written hiding from outside) the slide reverses and the robot resumes all the same', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      const s = stations()[0];
      setRobots([robot('r1', s.port, { docking: 'recalled', activity: 'hiding', stationId: s.id })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      hideOnBar('r1', 2);
      const arc = getTimeline('slide-r1')!;
      arc.progress(0.5);
      land('r1', 'active', 'active');
      expect(arc.reversed()).toBe(true);
      arc.progress(0);
      expect(get('r1').activity).toBe('transit');
    });

    it('never touches AudioEngine through a turn-back in the hold or in the slide (Strict Separation)', () => {
      const spies = Object.entries(AudioEngine)
        .filter(([, v]) => typeof v === 'function')
        .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
      const { unsubscribe } = holdingAtSpot();
      unsubscribe();
      hideOnBar('r1', 2);
      getTimeline('slide-r1')!.progress(0.5);
      clock = 1e6;
      land('r1', 'active', 'active');
      getTimeline('slide-r1')!.progress(0);
      expect(get('r1').activity).toBe('working');
      recall('r1');
      finish('work-r1');
      expect(get('r1').activity).toBe('hiding');
      land('r1', 'active', 'active');
      expect(get('r1').activity).not.toBe('hiding');
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('the station ripple (spec §1.6)', () => {
    it('a slide from a spot plays none: a leaving robot has no station (roadmap 107 Tasks 13, 14)', () => {
      const { a } = workingAtA();
      const s = nearestStation(siteOf(a).park);
      mountFront(s.id);
      recall('r1');
      finish('work-r1');
      finish('swim-r1');
      hideOnBar('r1', STATION_ARC_SECONDS); // the grid's call (stageCues.ts)
      expect(getTimeline('slide-r1')).toBeDefined();
      expect(get('r1').stationId).toBeUndefined();
      expect(getTimeline(stationRippleKey(s.id))).toBeUndefined();
    });
  });

  it('reduced motion: the slide in is the same slide, never a fade', () => {
    withReducedMotion(() => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 300, y: 300 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      next('r1');
      recall('r1');
      finish('swim-r1'); // the transit swims on to a (roadmap 107 Task 16), with no time for the job (Task 17); on a's
      expect(get('r1').activity).toBe('hiding'); // park it is just short of cover, so it holds at once
      hideOnBar('r1', 1.6); // the grid's call (stageCues.ts)
      const enter = getTimeline('slide-r1')!;
      expect(enter.duration()).toBeCloseTo(1.6, 6);
      enter.progress(0.5);
      expect(scale(el)).toBe(1);
      expect(isShown(el)).toBe(true);
      enter.progress(1);
      expect(isHidden(el)).toBe(true);
      expect(get('r1').activity).toBe('offstage');
    });
  });

  it("a robot with no mounted body still takes the missed cue's half bar (roadmap 107 Task 21)", () => {
    const { a } = sitesForSwitch();
    registerLocale([a], []);
    const s = stations()[0];
    setRobots([robot('r1', s.port, { activity: 'offstage', stationId: s.id })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    next('r1'); // Active and still 'offstage': the missed cue
    expect(get('r1').activity).toBe('emerging');
    expect(getTimeline('slide-r1')!.duration()).toBeCloseTo((8 * 60) / BPM / 4, 6);
    expect(getTimeline('station-r1')).toBeUndefined();
    finish('slide-r1');
    // To work: with no body the swim from short is a stand-in of its travel time, keyed like a swim.
    expect(get('r1').siteId).toBe(siteOf(a).id);
    finish('swim-r1');
    expect(get('r1').activity).toBe('working');
  });

  describe('the hold at short and the slide in (roadmap 107 Tasks 12, 14; the slide itself: the hideOnBar suite)', () => {
    const SECONDS = 2.4;

    it('a slide that has finished is not a running one: hiding again later, the robot gets a fresh slide', () => {
      workingAtA();
      recall('r1');
      finish('work-r1');
      finish('swim-r1');
      hideOnBar('r1', SECONDS);
      const first = getTimeline('slide-r1')!;
      first.progress(1);
      expect(get('r1').activity).toBe('offstage');
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { activity: 'hiding' }); // as a later leave would land it
      expect(getTimeline('slide-r1')).toBe(first); // a finished timeline stays registered

      hideOnBar('r1', 1.7);
      const second = getTimeline('slide-r1')!;
      expect(second).not.toBe(first);
      expect(second.duration()).toBeCloseTo(1.7, 6);
    });

    it('arrival at its spot holds: hiding, visible at full size, no slide until hideOnBar (Task 12)', () => {
      const { el } = workingAtA();
      const deco = decorate('r1');
      recall('r1');
      const short = spotOf('r1').short;
      finish('work-r1');
      finish('swim-r1');

      expect(get('r1').activity).toBe('hiding');
      expect(get('r1').position).toEqual(short);
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(deco).not.toHaveBeenCalled();
      expect(isShown(el)).toBe(true);
      expect(scale(el)).toBe(1);
      next('r1'); // the loop's decision point leaves a holding robot alone too
      expect(get('r1').activity).toBe('hiding');
      expect(getTimeline('slide-r1')).toBeUndefined();

      hideOnBar('r1', SECONDS);
      const slide = getTimeline('slide-r1')!;
      expect(slide.duration()).toBeCloseTo(SECONDS, 6);
      expect(deco).not.toHaveBeenCalled();
      slide.progress(1);
      expect(get('r1').activity).toBe('offstage');
      expect(isHidden(el)).toBe(true);
    });

    it('never touches AudioEngine through a recall, its hold, its hideOnBar and its slide (Strict Separation)', () => {
      const spies = Object.entries(AudioEngine)
        .filter(([, v]) => typeof v === 'function')
        .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
      workingAtA();
      recall('r1');
      finish('work-r1');
      finish('swim-r1');
      land('r1', 'docked', 'docked');
      hideOnBar('r1', SECONDS);
      finish('slide-r1');
      expect(get('r1').activity).toBe('offstage');
      land('r1', 'active', 'active');
      finish('slide-r1'); // the missed cue (Task 21)
      stopWorkLoop();
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    });
  });

  it('onLifecycleChange with no loop running, or for another locale, does nothing', () => {
    const { a } = sitesForSwitch();
    // 'active' on a robot offstage: the one change that acts at once (a recall waits for the next decision, Task 16).
    registerLocale([a], [robot('r1', siteOf(a).park, { docking: 'undocking', activity: 'offstage' })]);
    expect(() => onLifecycleChange(LOCALE, 'r1', 'active')).not.toThrow();
    expect(get('r1').activity).toBe('offstage');
    startWorkLoop(LOCALE, { now, backHosts: false });
    onLifecycleChange('elsewhere', 'r1', 'active');
    expect(get('r1').activity).toBe('offstage');
    expect(timelineMap.size).toBe(0);
    land('r1', 'active', 'active');
    // Control: its own locale reacts — it comes out.
    expect(get('r1').activity).toBe('emerging');
  });

  // Deck-camera follow, Task 3: the work loop no longer talks to the camera at all. Every export of
  // the (mocked) module is a spy; none may be called by any lifecycle change.
  describe('lifecycle changes leave the deck camera alone (deck-camera follow, Task 3)', () => {
    const cameraSpies = () => Object.values(deckCameraModule).filter((v) => vi.isMockFunction(v));

    beforeEach(() => {
      cameraSpies().forEach((spy) => spy.mockClear());
    });

    it('mocks at least one camera export, so the guard below can fail', () => {
      expect(cameraSpies().length).toBeGreaterThan(0);
    });

    it.each(['active', 'recalled', 'docked'] as const)('%s calls nothing on the camera, with a loop running and a station robot', (to) => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      const s = stations()[0];
      setRobots([
        robot('r1', s.port, { activity: 'offstage', stationId: s.id }),
        robot('r2', { x: 400, y: 400 }, { activity: 'working' }), // a working robot: the old cut preferred it
      ]);
      startWorkLoop(LOCALE, { now, backHosts: false, rand: () => 0 });
      onLifecycleChange(LOCALE, 'r1', to);
      cameraSpies().forEach((spy) => expect(spy).not.toHaveBeenCalled());
    });

    it('also stays silent with no loop running, or for another locale', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(a).park, { activity: 'waiting' })]);
      onLifecycleChange(LOCALE, 'r1', 'active');
      startWorkLoop(LOCALE, { now, backHosts: false });
      onLifecycleChange('elsewhere', 'r1', 'active');
      cameraSpies().forEach((spy) => expect(spy).not.toHaveBeenCalled());
    });
  });

  it('never touches AudioEngine through a full cycle: spawn at a site, work, recall, a fitting job, a bob, leave, hide, offstage, the slide out, active, a turn-back and going home (Strict Separation, Tasks 23, 24i)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    const { a, b, c, job } = sitesForSwitch();
    registerLocale([a, c, b], [robot('r1', siteOf(a).park, { activity: 'transit', siteId: a.id, job })]);
    mount('r1');
    onRobotMounted(LOCALE, 'r1'); // the still world: shown at its park
    startWorkLoop(LOCALE, { now, backHosts: false });
    expect(get('r1').activity).toBe('working'); // spawned at a site, working it

    land('r1', 'recalled', 'recalled');
    lastBarIn('r1', 1000); // time for another job
    finish('work-r1'); // a rests: a fitting job at another site
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).not.toBe(a.id);
    finish('swim-r1');
    expect(get('r1').activity).toBe('working');
    lastBarIn('r1', jobDuration(BPM) * 0.9); // too little for a job, enough to bob
    finish('work-r1');
    expect(get('r1').activity).toBe('waiting');
    clock += jobDuration(BPM); // past its deadline
    finish('bob-wait-r1');
    expect(get('r1').activity).toMatch(/^(leaving|hiding)$/);
    if (get('r1').activity === 'leaving') finish('swim-r1');
    expect(get('r1').activity).toBe('hiding');
    hideOnBar('r1', 2); // the cue tick's call (stageCues.ts)
    finish('slide-r1');
    expect(get('r1').activity).toBe('offstage');
    land('r1', 'docked', 'docked');

    land('r1', 'undocking', 'docked');
    clock = 1e6; // past every cooldown
    emergeOnBar('r1', 2); // the slide out
    expect(get('r1').activity).toBe('emerging');
    finish('slide-r1');
    land('r1', 'active', 'active');
    expect(get('r1').activity).toMatch(/^(transit|working)$/); // working at once when the slide ended at its park
    if (get('r1').activity === 'transit') finish('swim-r1');
    expect(get('r1').activity).toBe('working');

    recall('r1');
    finish('work-r1');
    if (get('r1').activity === 'leaving') finish('swim-r1');
    expect(get('r1').activity).toBe('hiding');
    land('r1', 'active', 'active'); // the turn-back where it holds
    expect(get('r1').activity).toMatch(/^(transit|waiting)$/);

    land('r1', 'docked', 'docked');
    goHome('r1', 1, 0.5); // going home (Task 24i): it stops, pauses, powers down and swims off
    finish('home-r1');
    finish('home-r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('offstage');
    stopWorkLoop();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  describe('edges (each pinned by a mutant that survived the first pass)', () => {
    it('turn-back with no ready site: it waits, and the swim home is gone (it never enters)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 }), robot('r2', siteOf(a).park)]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      mount('r2');
      next('r2'); // r2 holds a
      next('r1'); // r1 waits
      recall('r1');
      finish('bob-wait-r1'); // the bob ends, then it leaves (roadmap 107 Task 16)
      expect(get('r1').activity).toBe('leaving');
      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('waiting');
      expect(getTimeline('swim-r1')).toBeUndefined();
    });

    it('a remount mid-leave leaves afresh and takes the same spot again from where the body is', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      setRobots([{ ...robot('r1', { x: 0, y: 0 }, { docking: 'recalled', activity: 'waiting' }), position: from }]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      lastBarIn('r1', 0); // its last bar begins now: it leaves at once (roadmap 107 Task 16)
      next('r1');
      const spot = getHeldSpot('r1');
      expect(spot).toEqual(spotFor('foreground', from));
      onRobotMounted(LOCALE, 'r1'); // adopted afresh, the body not yet moved: it leaves again from the same point
      expect(get('r1').activity).toBe('leaving');
      expect(getHeldSpot('r1')).toEqual(spot);
    });

    it('a remount after the robot went Docked mid-transit: the old swim is gone, its site given up, and it leaves (late)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      next('r1');
      const oldSwim = getTimeline('swim-r1');
      // A hidden tab: the tick ran on to Docked while the swim was still going.
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'docked' });
      onRobotMounted(LOCALE, 'r1');
      expect(getTimeline('swim-r1')).not.toBe(oldSwim);
      expect(get('r1').activity).toBe('leaving');
      expect(get('r1').siteId).toBeUndefined();
      expect(isShown(el)).toBe(true);
      expect(getSiteState(a.id)!.heldBy).toBeUndefined();
    });

    it("an Active robot still 'offstage' when adopted takes the missed cue: shown behind cover and slides out over half a bar, no arc", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 700, y: 1150 }, { activity: 'offstage' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').siteId).toBe(a.id);
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo((8 * 60) / BPM / 4, 6);
    });

    it("a Recalled robot already 'offstage' when adopted (between its slide's end and its dock) stays hidden where it is: no missed cue, no leave", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 700, y: 1150 }, { docking: 'recalled', activity: 'offstage' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      gsap.set(el, { autoAlpha: 1, immediateRender: true });
      lastBarIn('r1', 5);
      const before = get('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1')).toBe(before);
      expect(isHidden(el)).toBe(true);
      expect(xy(el).x).toBeCloseTo(before.position.x, 3);
      expect(timelineMap.size).toBe(0);
      expect(getLastBarAt('r1')).toBeUndefined();
    });

    it('a restart mid-transit picks up from where the body is, not the last leg it finished', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      next('r1');
      getTimeline('swim-r1')!.progress(0.5);
      const mid = xy(el);
      stopWorkLoop();
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(get('r1').position.x).toBeCloseTo(mid.x, 6);
      expect(get('r1').position.y).toBeCloseTo(mid.y, 6);
      const park = positionForCentre(siteOf(a).park, gem);
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(park, mid) / SWIM_SPEED, 3);
    });

    it('a Docked robot adopted at start drops a stale siteId', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      setRobots([robot('r1', { x: 300, y: 300 }, { docking: 'docked', activity: 'leaving', siteId: a.id })]);
      mount('r1');
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(get('r1').activity).toBe('leaving');
      expect(get('r1').siteId).toBeUndefined();
      expect(getSiteState(a.id)?.heldBy).toBeUndefined();
    });

    it('a mount in another locale leaves this run alone, even when the robot ids match (same-coordinate retransmit)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(a).park, { activity: 'waiting' })]);
      const here = useLocaleStore.getState().locales[LOCALE];
      useLocaleStore.setState({ locales: { [LOCALE]: here, other: { ...here, id: 'other', robots: [robot('r1', { x: 9, y: 9 }, { activity: 'emerging' })] } } });
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      onRobotMounted('other', 'r1');
      expect(get('r1').activity).toBe('waiting');
      expect(timelineMap.size).toBe(0);
    });

    it("mounted before the loop runs, a Docked robot still in view is left where it stands: nothing moves it, writes it or hides it", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 300, y: 600 }, { docking: 'docked', activity: 'leaving' })]);
      const { el } = mount('r1');
      const before = get('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1')).toBe(before);
      expect(xy(el).x).toBeCloseTo(before.position.x, 3);
      expect(isShown(el)).toBe(true);
    });
  });
});

describe('workLoop — back hosts and layer switch points (Phase 43 Task 32, spec §1.10)', () => {
  /** Every site in the fixture world with back hosts on, background ones included. */
  const allSites = () => WORLD.map((actor) => ({ actor, site: getWorkSite(actor) }))
    .filter((s): s is { actor: Actor; site: WorkSite } => !!s.site && isWorkSiteEligible(s.actor, { backHosts: true }));
  const backSites = () => allSites().filter((s) => s.site.depth === 'background');
  const frontSite = () => allSites().find((s) => s.site.depth !== 'background')!;
  /** Everything solid between the robot layers in the fixture world — hosts or not, bridges, ground. */
  const midgroundBounds = () => {
    registerLocale(WORLD, []);
    return getMidgroundSilhouettes(LOCALE);
  };
  /** Open water high above every building: a clear start for any leg. */
  const OPEN_WATER: Vec2 = { x: 960, y: 120 };

  let spy: MockInstance<typeof layerSwitchModule.findLayerSwitchPoint>;
  beforeEach(() => {
    spy = vi.spyOn(layerSwitchModule, 'findLayerSwitchPoint');
  });
  afterEach(() => {
    spy.mockRestore();
  });

  it('the fixture world has background hosts and midground silhouettes — more than its midground hosts', () => {
    expect(backSites().length).toBeGreaterThanOrEqual(1);
    const hostBounds = allSites().filter((s) => s.site.depth === 'midground').length;
    expect(midgroundBounds().length).toBeGreaterThan(hostBounds);
  });

  it('backHosts defaults to BACK_HOSTS_ENABLED (true since Task 34): a background host is offered', () => {
    expect(BACK_HOSTS_ENABLED).toBe(true);
    registerLocale([backSites()[0].actor], [robot('r1', OPEN_WATER)]);
    startWorkLoop(LOCALE, { now });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(backSites()[0].site.id);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('backHosts: false — a background host is never offered', () => {
    registerLocale([backSites()[0].actor], [robot('r1', OPEN_WATER)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    expect(spy).not.toHaveBeenCalled();
  });

  it('backHosts: true — a background site with a clear switch point is taken', () => {
    const { actor, site } = backSites()[0];
    registerLocale([actor], [robot('r1', OPEN_WATER)]);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(site.id);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.results[0].value).not.toBeNull();
  });

  it("asks with the robot's position, the park position, its body-scaled box and every midground silhouette", () => {
    const { site } = backSites()[0];
    const r1 = robot('r1', OPEN_WATER);
    registerLocale(WORLD, [r1]);
    spy.mockReturnValue(null); // only foreground sites remain; the call is what's under test
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');

    const toPark = positionForCentre(site.park, gem);
    const call = spy.mock.calls.find(([, to]) => to.x === toPark.x && to.y === toPark.y);
    expect(call).toBeDefined();
    const [from, , box, bounds] = call!;
    expect(from).toEqual(r1.position);
    const scale = calculateBodyScale(r1.octaveRange, bodyShapeFromAdsr(r1.audioAttributes.adsr).scale);
    expect(box).toEqual(robotBoxAt(gem, scale));
    expect(bounds).toEqual(getMidgroundSilhouettes(LOCALE)); // the locale is the whole fixture world
  });

  it('no switch point: the background site is skipped for this decision and stays free', () => {
    const { actor, site } = backSites()[0];
    registerLocale([actor], [robot('r1', OPEN_WATER)]);
    spy.mockReturnValue(null);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    expect(get('r1').siteId).toBeUndefined();
    expect(getSiteState(site.id)).toBeUndefined();
  });

  it('a skipped background site leaves the rest offered — even over the job-keep rule', () => {
    const back = backSites()[0];
    const front = frontSite();
    registerLocale([back.actor, front.actor], [robot('r1', OPEN_WATER, { job: back.site.jobs[0] })]);
    spy.mockReturnValue(null);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');
    expect(get('r1').siteId).toBe(front.site.id);
  });

  it('the next decision asks again: a skipped site is taken once its leg clears', () => {
    const { actor, site } = backSites()[0];
    registerLocale([actor], [robot('r1', OPEN_WATER)]);
    spy.mockReturnValueOnce(null);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    finish('bob-wait-r1');
    expect(get('r1').siteId).toBe(site.id);
  });

  it('a front-layer robot asks for no switch point to a midground or foreground site', () => {
    registerLocale([frontSite().actor], [robot('r1', OPEN_WATER)]);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(spy).not.toHaveBeenCalled();
  });

  it("a back-layer robot asks for none to a background site, and needs one back to a front site", () => {
    registerLocale([backSites()[0].actor], [robot('r1', OPEN_WATER, { layer: 'background' })]);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(spy).not.toHaveBeenCalled();
    stopWorkLoop();
    killAllTimelines();

    registerLocale([frontSite().actor], [robot('r2', OPEN_WATER, { layer: 'background' })]);
    spy.mockReturnValue(null);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r2');
    next('r2');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(get('r2').activity).toBe('waiting');
  });

  it('a site that isn\'t ready is never asked about', () => {
    const { actor, site } = backSites()[0];
    registerLocale([actor], [robot('r1', OPEN_WATER), robot('r2', OPEN_WATER)]);
    startWorkLoop(LOCALE, { now, backHosts: true });
    mount('r1');
    mount('r2');
    next('r1');
    expect(getSiteState(site.id)?.heldBy).toBe('r1');
    spy.mockClear();
    next('r2');
    expect(spy).not.toHaveBeenCalled();
    expect(get('r2').activity).toBe('waiting');
  });
});

// ========================================
// TASK 34 — LAYER-AWARE LEGS, THE ROW SWITCH AND THE DISSOLVE
// ========================================
// Spec §1.10; Phase 53 Task 14 (PER_MOVER_COMPOSITOR_LAYERS.md §1.5). A leg that ends in the other
// robot row splits at its switch point. Front → back: swim there, write `layer` (the mover's slot
// follows it; nothing is re-mounted) and carry on at once — a front copy fades 1 → 0 over the robot
// while the row eases 1 → BACK_LAYER_SCALE. Back → front: the robot stays in the back row; at the
// switch point a front copy fades 0 → 1 over it while it swims on easing to 1, and once both the
// swim and the fade are done `layer` is written and the copy removed in the same call, so nothing
// changes on screen. Either way the back robot is opaque throughout and the front one is what
// fades: the sketch's rule (the front copy fades over the back copy).
describe('workLoop — layer-aware legs and the dissolve (Phase 43 Task 34, spec §1.10)', () => {
  const allSites = () => WORLD.map((actor) => ({ actor, site: getWorkSite(actor) }))
    .filter((s): s is { actor: Actor; site: WorkSite } => !!s.site && isWorkSiteEligible(s.actor, { backHosts: true }));
  const backSite = () => allSites().find((s) => s.site.depth === 'background')!;
  const frontSite = () => allSites().find((s) => s.site.depth !== 'background' && s.site.jobs.length === 1)!;
  const parkOf = (site: WorkSite) => positionForCentre(site.park, gem);
  const OPEN_WATER: Vec2 = { x: 960, y: 120 };
  const midway = (p: Vec2, q: Vec2): Vec2 => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

  /** As Robot.tsx draws it (Phase 53 Task 13): `div.mover.mover--robot` (the registered body, which GSAP
   *  moves) › the gem canvas svg › `g#world-robot-{id}.robot` › `g.robot__row` › the body (two orbiters). */
  function mountRow(id: string) {
    const mover = document.body.appendChild(document.createElement('div'));
    mover.className = 'mover mover--robot';
    const r = get(id);
    const svg = mover.appendChild(document.createElementNS(SVG_NS, 'svg'));
    svg.setAttribute('width', String(gemWidth(gem)));
    svg.setAttribute('height', String(GEM_CANVAS_H));
    const group = svg.appendChild(document.createElementNS(SVG_NS, 'g'));
    group.setAttribute('id', `world-robot-${id}`);
    group.setAttribute('class', 'robot');
    const row = group.appendChild(document.createElementNS(SVG_NS, 'g'));
    row.setAttribute('class', 'robot__row');
    const el = mover;
    gsap.set(el, { x: r.position.x, y: r.position.y, transformOrigin: '50% 50%', immediateRender: true });
    setRef(`robot-${id}`, el);
    const locals = [0, 1].map(() => {
      const local = row.appendChild(document.createElementNS(SVG_NS, 'g')).appendChild(document.createElementNS(SVG_NS, 'g'));
      gsap.set(local, { x: 0, y: 0, scale: 1, immediateRender: true });
      return local;
    });
    registerOrbiterWork(id, { lock: vi.fn(() => locals), unlock: vi.fn() });
    return { mover, el, row };
  }

  /** OceanScene's dissolve div (`data-scene-slot="dissolve"`, a stage child), registered as `robot-dissolve-layer`. */
  function dissolveLayer() {
    const div = document.body.appendChild(document.createElement('div'));
    div.setAttribute('data-scene-slot', 'dissolve');
    setRef('robot-dissolve-layer', div);
    return div;
  }
  /** The dissolve copies: each a `.mover--dissolve` wrapper (Phase 53 Task 12). */
  const copies = (layer: Element) => [...layer.querySelectorAll('.mover--dissolve[data-dissolve-copy]')];
  const useOf = (copy: Element) => copy.querySelector('use')!;
  const rowScale = (row: Element) => Number(gsap.getProperty(row, 'scaleX'));

  let switchSpy: MockInstance<typeof layerSwitchModule.findLayerSwitchPoint>;
  let jobSpy: MockInstance<typeof buildJobTimelineModule.buildJobTimeline>;
  beforeEach(() => {
    switchSpy = vi.spyOn(layerSwitchModule, 'findLayerSwitchPoint');
    jobSpy = vi.spyOn(buildJobTimelineModule, 'buildJobTimeline');
  });
  afterEach(() => {
    switchSpy.mockRestore();
    jobSpy.mockRestore();
  });

  /** r1 in front at open water, heading for the back site, its switch point `p` (midway by default). */
  function frontToBack(p?: Vec2) {
    const { actor, site } = backSite();
    registerLocale([actor], [robot('r1', OPEN_WATER)]);
    const point = p ?? midway(get('r1').position, parkOf(site));
    switchSpy.mockReturnValue(point);
    const layer = dissolveLayer();
    startWorkLoop(LOCALE, { now, backHosts: true });
    const first = mountRow('r1');
    next('r1');
    return { site, point, layer, first };
  }

  /** r1 in the back row at the back site's park, heading for a front site, its switch point midway. */
  function backToFront() {
    const back = backSite();
    const front = frontSite();
    registerLocale([back.actor, front.actor], [robot('r1', back.site.park, { layer: 'background', activity: 'waiting' })]);
    const point = midway(get('r1').position, parkOf(front.site));
    switchSpy.mockReturnValue(point);
    const layer = dissolveLayer();
    startWorkLoop(LOCALE, { now, backHosts: false }); // only the front site is offered
    const first = mountRow('r1');
    onRobotMounted(LOCALE, 'r1'); // adopt: the back row's scale, then the decision
    return { front: front.site, point, layer, first };
  }

  it('the back row is drawn at 0.75 (spec §1.10, the depth-tint sketch gate)', () => {
    expect(BACK_LAYER_SCALE).toBe(0.75);
  });

  describe('front → back', () => {
    // Phase 53 Task 14 (spec §1.5): no re-mount. The row switch is a write of `layer` (the mover's
    // slot follows it), and the leg carries on in the same call: the copy starts and the second swim
    // is made on the very body that made the first.
    it('the first swim ends at the switch point; there `layer` is written and the leg carries on in the same call', () => {
      const { site, point, layer, first } = frontToBack();
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(site.id);
      expect(get('r1').layer ?? 'foreground').toBe('foreground'); // in front for the whole first swim
      expect(copies(layer)).toEqual([]);
      const swim = getTimeline('swim-r1')!;
      finish('swim-r1');
      expect(get('r1').position).toEqual(point);
      expect(get('r1').layer).toBe('background');
      expect(copies(layer)).toHaveLength(1); // the fade began in the same call as the write
      expect(getTimeline('swim-r1')).not.toBe(swim); // the second swim, made at once
      expect(getTimeline('swim-r1')!.progress()).toBe(0);
      expect(first.mover.isConnected).toBe(true); // and nothing was torn down
      expect(get('r1').activity).toBe('transit');
    });

    it('the switch point is exactly what findLayerSwitchPoint answers for the leg, asked once', () => {
      const swimSpy = vi.spyOn(swimModule, 'createSwimTimeline');
      registerLocale([backSite().actor], [robot('r1', OPEN_WATER)]);
      dissolveLayer();
      startWorkLoop(LOCALE, { now, backHosts: true });
      mountRow('r1');
      next('r1');
      expect(switchSpy).toHaveBeenCalledTimes(1); // the decision's answer is the one the leg uses
      const answer = switchSpy.mock.results[0].value as Vec2;
      expect(answer).not.toBeNull();
      // From open water the answer is where the robot already stands, so the first swim has no length
      // and the whole switch happens inside next(): swim one ends at the answer, swim two starts there.
      expect(swimSpy.mock.calls[0][1]).toEqual(answer);
      expect(swimSpy.mock.calls[1][0].position).toEqual(answer);
      expect(get('r1').layer).toBe('background');
      swimSpy.mockRestore();
    });

    it('a switch point away from the robot is where the first swim ends and `layer` is written', () => {
      const swimSpy = vi.spyOn(swimModule, 'createSwimTimeline');
      const { point } = frontToBack();
      expect(point).not.toEqual(get('r1').position);
      expect(swimSpy.mock.calls[0][1]).toEqual(point);
      expect(get('r1').layer ?? 'foreground').toBe('foreground'); // not before it gets there
      finish('swim-r1');
      expect(swimSpy.mock.calls[1][0].position).toEqual(point);
      expect(get('r1').layer).toBe('background');
      swimSpy.mockRestore();
    });

    it('the second swim runs on the same body to the park, and the job starts there', () => {
      const { site, first } = frontToBack();
      finish('swim-r1');
      expect(get('r1').activity).toBe('transit');
      finish('swim-r1');
      expect(get('r1').position).toEqual(parkOf(site));
      expect(xy(first.el).x).toBeCloseTo(parkOf(site).x, 2);
      expect(get('r1').activity).toBe('working');
    });

    it('the row eases 1 → BACK_LAYER_SCALE over the second swim, and the job is built at that scale', () => {
      const { first } = frontToBack();
      finish('swim-r1');
      const { row } = first;
      expect(rowScale(row)).toBeCloseTo(1, 6);
      getTimeline('swim-r1')!.progress(0.5);
      const mid = rowScale(row);
      expect(mid).toBeLessThan(1);
      expect(mid).toBeGreaterThan(BACK_LAYER_SCALE);
      finish('swim-r1');
      expect(rowScale(row)).toBeCloseTo(BACK_LAYER_SCALE, 6);
      expect(jobSpy).toHaveBeenCalledTimes(1);
      expect(jobSpy.mock.calls[0][0].layerScale).toBe(BACK_LAYER_SCALE);
    });

    it('the dissolve: a front-row mover copy of the robot fades 1 → 0 over LAYER_DISSOLVE_SECONDS, the robot stays opaque, the copy goes', () => {
      const { layer, first } = frontToBack();
      finish('swim-r1');
      const { el } = first;
      const [copy] = copies(layer);
      expect(copies(layer)).toHaveLength(1);
      expect(useOf(copy).getAttribute('href')).toBe('#world-robot-r1');
      const fade = getTimeline('dissolve-r1')!;
      expect(fade.duration()).toBeCloseTo(LAYER_DISSOLVE_SECONDS, 6);
      expect(opacity(copy)).toBeCloseTo(1, 6);
      fade.progress(0.5);
      expect(opacity(copy)).toBeCloseTo(0.5, 6);
      expect(opacity(el)).toBe(1);
      fade.progress(1);
      expect(copies(layer)).toEqual([]);
      expect(opacity(el)).toBe(1);
    });

    // Phase 53 Task 12 (spec §1.5): the copy is a mover — a div in the dissolve slot's div, holding
    // an svg the size of the robot's gem canvas whose overflow shows, holding the <use>.
    it('the copy is div.mover.mover--dissolve › svg (the gem canvas, overflow visible) › use', () => {
      const { layer } = frontToBack();
      finish('swim-r1');
      const [copy] = copies(layer);
      expect(copy.tagName).toBe('DIV');
      expect(copy.parentElement).toBe(layer);
      expect(copy.classList.contains('mover')).toBe(true);
      expect(copy.getAttribute('data-dissolve-copy')).toBe('r1');
      expect(copy.children).toHaveLength(1);
      const svg = copy.firstElementChild!;
      expect(svg.tagName.toLowerCase()).toBe('svg');
      expect(svg.getAttribute('width')).toBe(String(gemWidth(gem)));
      expect(svg.getAttribute('height')).toBe(String(GEM_CANVAS_H));
      expect(svg.getAttribute('viewBox')).toBe(`0 0 ${gemWidth(gem)} ${GEM_CANVAS_H}`);
      expect(svg.getAttribute('overflow')).toBe('visible');
      expect(svg.children).toHaveLength(1);
      expect(svg.firstElementChild!.tagName.toLowerCase()).toBe('use');
    });

    // Phase 53 Task 13 (spec §1.5, assumption 13): the robot's x/y/rotation are the wrapper's now, not
    // the group's, so a <use> of the group no longer carries them. The copy wrapper wears the body's
    // transform instead — placed at creation, then mirrored every frame for as long as the copy exists —
    // about the same origin (both wrappers are the canvas's size), so the two overlay exactly.
    //
    // The mirror is a gsap.ticker listener, not the fade timeline's onUpdate: the copy outlives the fade
    // (back → front keeps it at full opacity until the swim arrives), and a timeline that has completed
    // updates nothing — which froze the copy while the robot swam on (found live, 2026-10-17). A ticker
    // listener also runs after every timeline has updated, so it never reads a body a frame stale.
    describe('the copy rides the robot (spec assumption 13)', () => {
      const rotation = (el: Element) => Number(gsap.getProperty(el, 'rotation'));
      const pose = (el: Element) => ({ ...xy(el), rotation: rotation(el) });

      // jsdom has no frames. Capturing what is added to the ticker and running it by hand makes a frame.
      let listeners: Set<() => void>;
      let addSpy: MockInstance<typeof gsap.ticker.add>;
      let removeSpy: MockInstance<typeof gsap.ticker.remove>;
      beforeEach(() => {
        listeners = new Set();
        addSpy = vi.spyOn(gsap.ticker, 'add').mockImplementation((fn) => {
          listeners.add(fn as () => void);
          return fn;
        });
        removeSpy = vi.spyOn(gsap.ticker, 'remove').mockImplementation((fn) => {
          listeners.delete(fn as () => void);
          return gsap.ticker;
        });
      });
      afterEach(() => {
        addSpy.mockRestore();
        removeSpy.mockRestore();
      });
      const frame = () => [...listeners].forEach((listener) => listener());

      it('front → back: the copy is placed at the body\'s x, y and rotation when it is created', () => {
        const { layer, first } = frontToBack();
        const setSpy = vi.spyOn(gsap, 'set');
        finish('swim-r1'); // the switch: the copy is made and placed in this call
        const { el } = first;
        const [copy] = copies(layer);
        expect(xy(el).x).not.toBe(0);
        expect(pose(copy)).toEqual(pose(el));
        // jsdom computes no layout, so an origin cannot be read back: pin the write. Both wrappers
        // are the canvas's size, so the same 50% 50% turns the copy about the body's own centre.
        expect(setSpy.mock.calls.some(([target, vars]) => target === copy && (vars as gsap.TweenVars).transformOrigin === '50% 50%')).toBe(true);
        setSpy.mockRestore();
      });

      it('front → back: after the swim moves on, a frame puts the copy where the body is, tilt included', () => {
        const { layer, first } = frontToBack();
        finish('swim-r1');
        const { el } = first;
        const [copy] = copies(layer);
        const start = pose(el);
        getTimeline('swim-r1')!.progress(0.5);
        expect(pose(el)).not.toEqual(start);
        expect(rotation(el)).not.toBe(0); // the swim's tilt: a mirror of x and y alone would miss it
        frame();
        expect(pose(copy)).toEqual(pose(el));
        getTimeline('swim-r1')!.progress(0.9);
        frame();
        expect(pose(copy)).toEqual(pose(el));
      });

      it('back → front: the same — placed at creation, then mirrored while it fades in', () => {
        const { layer, first } = backToFront();
        const { el } = first;
        finish('swim-r1'); // to the switch point; the in-copy starts there
        const [copy] = copies(layer);
        const atSwitch = pose(el);
        expect(pose(copy)).toEqual(atSwitch);
        getTimeline('swim-r1')!.progress(0.5);
        frame();
        expect(pose(el)).not.toEqual(atSwitch); // both moved off the switch point...
        expect(pose(copy)).toEqual(pose(el)); // ...together
      });

      // The live bug: leaving a station and heading for a front site is a back → front leg. The copy
      // fades in over one second and then stays, opaque, until the swim — several seconds more —
      // arrives. After the fade ends nothing but the mirror moves it.
      it('back → front: the copy keeps following after its fade has ended, until the swim arrives', () => {
        const { layer, first } = backToFront();
        const { el } = first;
        finish('swim-r1'); // the switch point: the in-copy starts, the swim on to the park too
        const [copy] = copies(layer);
        finish('dissolve-r1'); // the fade is over (the swim is not): the copy stays, fully opaque
        expect(opacity(copy)).toBeCloseTo(1, 6);
        expect(copies(layer)).toHaveLength(1);
        const frozenAt = pose(copy);
        getTimeline('swim-r1')!.progress(0.4);
        frame();
        expect(pose(el)).not.toEqual(frozenAt); // the robot swam on...
        expect(pose(copy)).toEqual(pose(el)); // ...and so did its copy
        getTimeline('swim-r1')!.progress(0.8);
        frame();
        expect(pose(copy)).toEqual(pose(el));
      });

      it('the copy follows a body that has been moved with no swim at all (a job\'s bob): the next frame catches up', () => {
        const { layer, first } = frontToBack();
        finish('swim-r1');
        const { el } = first;
        const [copy] = copies(layer);
        gsap.set(el, { y: xy(el).y - 7, immediateRender: true });
        frame();
        expect(xy(copy).y).toBe(xy(el).y);
      });

      // One listener per live copy, and none left once the copy is gone, whichever way it goes: a
      // listener that outlived its copy would keep reading a robot's pose forever.
      describe('the follower lives exactly as long as its copy', () => {
        it('there is one while a copy exists', () => {
          frontToBack();
          expect(listeners.size).toBe(0);
          finish('swim-r1');
          expect(listeners.size).toBe(1);
        });

        it('a new dissolve for the same robot replaces it: still one, never two', () => {
          frontToBack();
          finish('swim-r1');
          finish('swim-r1'); // at the park, working; the out-fade running
          recall('r1');
          finish('work-r1'); // home: a back → front leg
          finish('swim-r1'); // its switch point: a new in-copy
          expect(listeners.size).toBe(1);
        });

        it('it goes when an out-fade ends and takes its copy away', () => {
          const { layer } = frontToBack();
          finish('swim-r1');
          expect(listeners.size).toBe(1);
          finish('dissolve-r1');
          expect(copies(layer)).toEqual([]);
          expect(listeners.size).toBe(0);
        });

        it('it goes when a back → front swim arrives and the slot write removes the copy', () => {
          const { layer } = backToFront();
          finish('swim-r1');
          finish('dissolve-r1');
          expect(listeners.size).toBe(1); // the copy outlives its fade, and so does the follower
          finish('swim-r1');
          expect(copies(layer)).toEqual([]);
          expect(listeners.size).toBe(0);
        });

        it('a recall keeps the leg, so it stays with its copy and goes when the swim lands (roadmap 107 Task 16)', () => {
          backToFront();
          finish('swim-r1');
          expect(listeners.size).toBe(1);
          removeSpy.mockClear();
          recall('r1');
          expect(listeners.size).toBe(1);
          expect(removeSpy).not.toHaveBeenCalled();
          finish('dissolve-r1');
          finish('swim-r1');
          expect(listeners.size).toBe(0);
        });

        it('it goes when the loop stops', () => {
          frontToBack();
          finish('swim-r1');
          expect(listeners.size).toBe(1);
          stopWorkLoop();
          expect(listeners.size).toBe(0);
        });

        it('it goes when the app mounts the robot afresh mid-dissolve', () => {
          const { first } = frontToBack();
          finish('swim-r1');
          expect(listeners.size).toBe(1);
          first.mover.remove();
          mountRow('r1');
          onRobotMounted(LOCALE, 'r1');
          expect(listeners.size).toBe(0);
        });

        // Robot.tsx documents the roster as fixed, so this is close to unreachable; the guard is one line.
        it('it goes when the robot is gone from the roster as the swim and the fade settle (fade first)', () => {
          const { layer } = backToFront();
          finish('swim-r1');
          finish('dissolve-r1');
          expect(listeners.size).toBe(1);
          setRobots([]);
          finish('swim-r1');
          expect(copies(layer)).toEqual([]);
          expect(listeners.size).toBe(0);
        });

        it('it goes when the robot is gone from the roster as the swim and the fade settle (swim first)', () => {
          const { layer } = backToFront();
          finish('swim-r1');
          finish('swim-r1');
          expect(listeners.size).toBe(1);
          setRobots([]);
          finish('dissolve-r1');
          expect(copies(layer)).toEqual([]);
          expect(listeners.size).toBe(0);
        });

        it('a robot gone from the roster is not written back or sent on to its job', () => {
          backToFront();
          finish('swim-r1');
          finish('dissolve-r1');
          setRobots([]);
          finish('swim-r1');
          expect(robots()).toEqual([]);
          expect(getTimeline('work-r1')).toBeUndefined();
        });

        it('a robot with no body, or no dissolve layer, adds none', () => {
          const { actor, site } = backSite();
          registerLocale([actor], [robot('r1', OPEN_WATER)]);
          switchSpy.mockReturnValue(midway(get('r1').position, parkOf(site)));
          startWorkLoop(LOCALE, { now, backHosts: true });
          next('r1');
          finish('swim-r1');
          expect(listeners.size).toBe(0);
        });
      });
    });

    it('a short second swim may arrive before the fade ends: the job starts, the copy keeps fading over it', () => {
      const { layer } = frontToBack();
      finish('swim-r1');
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
      expect(copies(layer)).toHaveLength(1);
      finish('dissolve-r1');
      expect(copies(layer)).toEqual([]);
    });

    it('no body (nothing mounted): the layer flips at the switch point and the leg carries on', () => {
      const { actor, site } = backSite();
      registerLocale([actor], [robot('r1', OPEN_WATER)]);
      const point = midway(get('r1').position, parkOf(site));
      switchSpy.mockReturnValue(point);
      startWorkLoop(LOCALE, { now, backHosts: true });
      next('r1');
      finish('swim-r1');
      expect(get('r1').layer).toBe('background');
      expect(getTimeline('swim-r1')!.progress()).toBe(0); // the second swim is made at once
      finish('swim-r1');
      expect(get('r1').position).toEqual(parkOf(site));
      expect(get('r1').activity).toBe('working');
    });
  });

  describe('back → front', () => {
    it('adopting a back-row robot puts its row at BACK_LAYER_SCALE; a front one at 1', () => {
      const { first } = backToFront();
      expect(rowScale(first.row)).toBeCloseTo(BACK_LAYER_SCALE, 6);
      stopWorkLoop();
      document.body.innerHTML = '';
      registerLocale([frontSite().actor], [robot('r2', OPEN_WATER, { activity: 'waiting' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { row } = mountRow('r2');
      gsap.set(row, { scale: 0.9, immediateRender: true }); // e.g. a leg cut off mid-ease
      onRobotMounted(LOCALE, 'r2');
      expect(rowScale(row)).toBeCloseTo(1, 6);
    });

    it('a Docked back-row robot still in view stays in the back row at its scale and leaves there (no forced front row, Task 23)', () => {
      registerLocale([frontSite().actor], [robot('r1', OPEN_WATER, { layer: 'background', docking: 'docked', activity: 'transit' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { row } = mountRow('r1');
      gsap.set(row, { scale: 0.9, immediateRender: true }); // e.g. a leg cut off mid-ease
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').activity).toBe('leaving');
      expect(get('r1').layer).toBe('background');
      expect(rowScale(row)).toBeCloseTo(BACK_LAYER_SCALE, 6);
    });

    it("a Docked back-row 'offstage' robot is hidden where it is, still in the back row", () => {
      registerLocale([frontSite().actor], [robot('r1', OPEN_WATER, { layer: 'background', docking: 'docked', activity: 'offstage' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mountRow('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').activity).toBe('offstage');
      expect(get('r1').layer).toBe('background');
      expect(isHidden(el)).toBe(true);
    });

    it('the first swim ends at the switch point with the robot still in the back row; a front copy starts at 0', () => {
      const { point, layer } = backToFront();
      expect(get('r1').activity).toBe('transit');
      finish('swim-r1');
      expect(get('r1').position).toEqual(point);
      expect(get('r1').layer).toBe('background');
      const [copy] = copies(layer);
      expect(useOf(copy).getAttribute('href')).toBe('#world-robot-r1');
      expect(opacity(copy)).toBeCloseTo(0, 6);
      getTimeline('dissolve-r1')!.progress(0.5);
      expect(opacity(copy)).toBeCloseTo(0.5, 6);
    });

    it('it swims on in the back row easing to 1; only after the swim AND the fade is `layer` written, the copy removed and the leg on, in one call', () => {
      const { front, layer, first } = backToFront();
      finish('swim-r1');
      getTimeline('swim-r1')!.progress(0.5);
      expect(rowScale(first.row)).toBeGreaterThan(BACK_LAYER_SCALE);
      expect(rowScale(first.row)).toBeLessThan(1);
      finish('swim-r1');
      expect(rowScale(first.row)).toBeCloseTo(1, 6);
      expect(get('r1').position).toEqual(parkOf(front));
      expect(get('r1').layer).toBe('background'); // the fade isn't done
      expect(get('r1').activity).toBe('transit');
      expect(copies(layer)).toHaveLength(1);
      expect(opacity(first.el)).toBe(1);
      finish('dissolve-r1');
      // The slot write, the copy's removal and the arrival are one call: no frame has the robot in
      // front with the copy still over it, or the copy gone with the robot still behind the haze.
      expect(get('r1').layer).toBe('foreground');
      expect(copies(layer)).toEqual([]);
      expect(get('r1').activity).toBe('working');
      expect(first.mover.isConnected).toBe(true);
      expect(rowScale(first.row)).toBeCloseTo(1, 6);
      expect(jobSpy.mock.calls.at(-1)![0].layerScale).toBe(1);
    });

    it('the fade may end first: `layer` is written only when the swim is done too', () => {
      const { layer } = backToFront();
      finish('swim-r1');
      finish('dissolve-r1');
      expect(get('r1').layer).toBe('background');
      expect(copies(layer)).toHaveLength(1); // the opaque copy keeps covering until the swim arrives
      finish('swim-r1');
      expect(get('r1').layer).toBe('foreground');
      expect(copies(layer)).toEqual([]);
    });

    describe('a recalled robot weighs the fade a back-to-front leg waits for (roadmap 107 Task 17b)', () => {
      /** The point `short` units short of `park` on the line from `from`. */
      const shortOf = (from: Vec2, park: Vec2, short: number): Vec2 => {
        const d = distance(from, park);
        return { x: park.x + ((from.x - park.x) * short) / d, y: park.y + ((from.y - park.y) * short) / d };
      };
      /** The fit's parts for a leg from `from` through `point` to `park` in row `row` (spec §1.4): the two swims' distance,
       *  the job and the trip from the park, nothing taken. */
      const fitParts = (from: Vec2, point: Vec2, park: Vec2, row: 'foreground' | 'background') =>
        (distance(from, point) + distance(point, park)) / SWIM_SPEED + jobDuration(BPM) + distance(spotFor(row, park).short, park) / SWIM_SPEED;

      /** r1 Recalled in the back row at the back site's park, the front site only, its switch point 30 units short of the
       *  front park (a second swim of a quarter of a second, under the fade's second); told the fit's parts plus `extra`
       *  seconds, then adopted. With or without the dissolve layer and the body. */
      function recalledBackToFront(extra: number, { layer = true, body = true } = {}) {
        const back = backSite();
        const front = frontSite();
        registerLocale([back.actor, front.actor], [robot('r1', back.site.park, { layer: 'background', docking: 'recalled', activity: 'waiting' })]);
        const from = get('r1').position;
        const park = parkOf(front.site);
        const point = shortOf(from, park, 30);
        expect(distance(point, park) / SWIM_SPEED).toBeLessThan(LAYER_DISSOLVE_SECONDS);
        switchSpy.mockReturnValue(point);
        if (layer) dissolveLayer();
        startWorkLoop(LOCALE, { now, backHosts: false });
        if (body) mountRow('r1');
        lastBarIn('r1', fitParts(from, point, park, 'foreground') + extra);
        onRobotMounted(LOCALE, 'r1'); // adopt: the decision
        return front.site;
      }

      it('time for the swims, the job and the trip but not the fade: the job is not taken', () => {
        const front = recalledBackToFront(0.4);
        expect(get('r1').activity).toBe('waiting');
        expect(getSiteState(front.id)).toBeUndefined();
      });

      it('time for the fade too (the longer of the second swim and the fade, not their sum): the job is taken', () => {
        const front = recalledBackToFront(LAYER_DISSOLVE_SECONDS - 30 / SWIM_SPEED + 0.1);
        expect(get('r1').activity).toBe('transit');
        expect(get('r1').siteId).toBe(front.id);
      });

      it.each([
        ['no dissolve layer', { layer: false }],
        ['no body', { body: false }],
      ])('with %s the leg waits for no fade: the first time left is enough', (_, without) => {
        const front = recalledBackToFront(0.4, without);
        expect(get('r1').activity).toBe('transit');
        expect(get('r1').siteId).toBe(front.id);
      });

      it('a front-to-back leg never waits for its fade: weighed on its distance', () => {
        const { actor, site } = backSite();
        registerLocale([actor], [robot('r1', OPEN_WATER, { docking: 'recalled', activity: 'waiting' })]);
        const from = get('r1').position;
        const park = parkOf(site);
        const point = shortOf(from, park, 30);
        switchSpy.mockReturnValue(point);
        dissolveLayer();
        startWorkLoop(LOCALE, { now, backHosts: true });
        mountRow('r1');
        lastBarIn('r1', fitParts(from, point, park, 'background') + 0.1);
        onRobotMounted(LOCALE, 'r1');
        expect(get('r1').activity).toBe('transit');
        expect(get('r1').siteId).toBe(site.id);
      });
    });

    it('recalled from the back row: it leaves in the back row, no switch point and no copy, and holds at its spot at the back row\'s scale; the slide plays on the same body, in that row (roadmap 107 Tasks 13, 14)', () => {
      // Recalled in the back row, a quarter of the way from the back site toward the front one, its last bar begun.
      const back = backSite();
      const front = frontSite();
      const start = midway(parkOf(back.site), midway(parkOf(back.site), parkOf(front.site)));
      registerLocale([back.actor, front.actor], [{ ...robot('r1', { x: 0, y: 0 }, { layer: 'background', docking: 'recalled', activity: 'waiting' }), position: start }]);
      const layer = dissolveLayer();
      startWorkLoop(LOCALE, { now, backHosts: false });
      const first = mountRow('r1');
      lastBarIn('r1', 0);
      switchSpy.mockClear();
      onRobotMounted(LOCALE, 'r1'); // adopt: the back row's scale, then the decision
      expect(get('r1').activity).toBe('leaving');
      const short = spotOf('r1').short; // from where the body was, in the back row
      expect(switchSpy).not.toHaveBeenCalled();
      expect(copies(layer)).toEqual([]);
      finish('swim-r1');
      expect(get('r1').position).toEqual(short);
      expect(get('r1').layer).toBe('background');
      expect(rowScale(first.row)).toBeCloseTo(BACK_LAYER_SCALE, 6);
      expect(get('r1').activity).toBe('hiding');
      expect(getTimeline('slide-r1')).toBeUndefined(); // the hold
      hideOnBar('r1', STATION_ARC_SECONDS); // the grid's call (stageCues.ts)
      expect(getTimeline('slide-r1')).toBeDefined();
      finish('slide-r1');
      expect(get('r1').activity).toBe('offstage');
      expect(get('r1').layer).toBe('background');
      expect(rowScale(first.row)).toBeCloseTo(BACK_LAYER_SCALE, 6);
    });
  });

  describe('legs that stay in their row', () => {
    it('a back robot to a background site: one swim, no copy, no row write, the row stays at BACK_LAYER_SCALE', () => {
      const { actor, site } = backSite();
      registerLocale([actor], [robot('r1', OPEN_WATER, { layer: 'background', activity: 'waiting' })]);
      const layer = dissolveLayer();
      startWorkLoop(LOCALE, { now, backHosts: true });
      const { row } = mountRow('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').siteId).toBe(site.id);
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
      expect(copies(layer)).toEqual([]);
      expect(get('r1').layer).toBe('background');
      expect(rowScale(row)).toBeCloseTo(BACK_LAYER_SCALE, 6);
      expect(getTimeline('dissolve-r1')).toBeUndefined();
      expect(switchSpy).not.toHaveBeenCalled();
    });

    it('a front robot to a front site: no copy, the row stays at 1, the job at layerScale 1', () => {
      registerLocale([frontSite().actor], [robot('r1', OPEN_WATER)]);
      const layer = dissolveLayer();
      startWorkLoop(LOCALE, { now, backHosts: true });
      const { row } = mountRow('r1');
      next('r1');
      finish('swim-r1');
      expect(copies(layer)).toEqual([]);
      expect(rowScale(row)).toBeCloseTo(1, 6);
      expect(jobSpy.mock.calls[0][0].layerScale).toBe(1);
    });
  });

  describe('interruptions', () => {
    it('stopWorkLoop mid-dissolve: the copy goes and its timeline is killed', () => {
      const { layer } = frontToBack();
      finish('swim-r1');
      expect(copies(layer)).toHaveLength(1);
      stopWorkLoop();
      expect(copies(layer)).toEqual([]);
      expect(getTimeline('dissolve-r1')).toBeUndefined();
    });

    // The sweep and the per-robot removal select copies by class and robot id, not by position: the
    // layer is a plain div now, so a selector that took any child would take its neighbours too.
    function strayCopy(layer: Element, robotId: string) {
      const copy = layer.appendChild(document.createElement('div'));
      copy.className = 'mover mover--dissolve';
      copy.setAttribute('data-dissolve-copy', robotId);
      return copy;
    }

    it('stopWorkLoop sweeps every dissolve copy — any robot\'s — and nothing else in the layer', () => {
      const { layer } = frontToBack();
      finish('swim-r1');
      const other = strayCopy(layer, 'r2');
      const bystander = layer.appendChild(document.createElement('div'));
      expect(copies(layer)).toHaveLength(2);
      stopWorkLoop();
      expect(copies(layer)).toEqual([]);
      expect(other.isConnected).toBe(false);
      expect(bystander.isConnected).toBe(true);
    });

    it('starting a dissolve, and a fade ending, take that robot\'s copy only', () => {
      const { layer } = frontToBack();
      const other = strayCopy(layer, 'r2');
      const bystander = layer.appendChild(document.createElement('div'));
      finish('swim-r1'); // the switch: the dissolve starts and ends r1's earlier copy (none) first
      expect(copies(layer)).toHaveLength(2);
      expect(other.isConnected).toBe(true);
      getTimeline('dissolve-r1')!.progress(1);
      expect(copies(layer)).toEqual([other]);
      expect(bystander.isConnected).toBe(true);
    });

    it('stopWorkLoop right after the switch: the swim and the fade go, and the written row is left as it was written', () => {
      const { layer } = frontToBack();
      finish('swim-r1');
      expect(get('r1').layer).toBe('background');
      stopWorkLoop();
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(getTimeline('dissolve-r1')).toBeUndefined();
      expect(copies(layer)).toEqual([]);
      expect(get('r1').layer).toBe('background');
    });

    it('stopWorkLoop after a back → front fade, before the swim arrives: the opaque copy goes too', () => {
      const { layer } = backToFront();
      finish('swim-r1');
      finish('dissolve-r1');
      expect(copies(layer)).toHaveLength(1);
      stopWorkLoop();
      expect(copies(layer)).toEqual([]);
    });

    it('recalled mid back → front swim: the leg goes on, its copy, fade and front-row write; its last bar due, it gives up the front site on arrival and leaves (roadmap 107 Tasks 16, 17)', () => {
      const { front, layer } = backToFront();
      finish('swim-r1');
      expect(copies(layer)).toHaveLength(1);
      const fade = getTimeline('dissolve-r1')!;
      const swim = getTimeline('swim-r1')!;
      recall('r1');
      expect(getTimeline('dissolve-r1')).toBe(fade);
      expect(getTimeline('swim-r1')).toBe(swim);
      expect(copies(layer)).toHaveLength(1);
      expect(get('r1').activity).toBe('transit');
      fade.progress(1);
      swim.progress(1);
      expect(get('r1').layer).toBe('foreground');
      expect(copies(layer)).toEqual([]);
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(get('r1').siteId).toBeUndefined();
      expect(getSiteState(front.id)!.heldBy).toBeUndefined();
      expect(['leaving', 'hiding']).toContain(get('r1').activity);
    });

    it('a recall right after the switch: the leg goes on, the out-fade ends and it reaches the park in the back row; its last bar due, it leaves from there (roadmap 107 Tasks 16, 17)', () => {
      const { site, layer } = frontToBack();
      finish('swim-r1'); // layer written; the out-fade and the swim to the park are running
      const outFade = getTimeline('dissolve-r1')!;
      const swim = getTimeline('swim-r1')!;
      recall('r1');
      expect(getTimeline('dissolve-r1')).toBe(outFade);
      expect(getTimeline('swim-r1')).toBe(swim);
      expect(get('r1').activity).toBe('transit');
      outFade.progress(1);
      expect(copies(layer)).toEqual([]);
      swim.progress(1);
      expect(get('r1').position).toEqual(parkOf(site));
      expect(get('r1').layer).toBe('background');
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(['leaving', 'hiding']).toContain(get('r1').activity);
    });

    it('a new switch while the last fade is still running replaces its copy — never two, and the old fade can\'t take the new one', () => {
      // r2 holds the front site, so r1 heads for the back one (front → back); when r2's job ends and the front site has
      // rested, r1's next decision takes it (back → front) while r1's out-fade still runs.
      const back = backSite();
      const front = frontSite();
      registerLocale([back.actor, front.actor], [robot('r2', front.site.park, { job: front.site.jobs[0] }), robot('r1', OPEN_WATER)]);
      const layer = dissolveLayer();
      switchSpy.mockImplementation((from, to) => midway(from, to));
      startWorkLoop(LOCALE, { now, backHosts: true });
      mountRow('r2');
      mountRow('r1');
      next('r2'); // on the front site's park: the swim lands at once and it works
      expect(get('r2').siteId).toBe(front.site.id);
      next('r1');
      expect(get('r1').siteId).toBe(back.site.id);
      finish('swim-r1');
      finish('swim-r1'); // at the back park, working; the out-fade still running
      expect(copies(layer)).toHaveLength(1);
      const oldFade = getTimeline('dissolve-r1')!;
      finish('work-r2'); // the front site rests from now
      clock = getSiteState(front.site.id)!.readyAt;
      finish('work-r1'); // the back site rests now; the front is ready: a back → front leg to the switch point
      expect(get('r1').siteId).toBe(front.site.id);
      finish('swim-r1'); // at the switch point: the in-fade starts
      expect(copies(layer)).toHaveLength(1);
      expect(opacity(copies(layer)[0])).toBeCloseTo(0, 6);
      expect(getTimeline('dissolve-r1')).not.toBe(oldFade);
      oldFade.progress(1); // killed: its completion must not remove the new copy
      expect(copies(layer)).toHaveLength(1);
    });

    it('a plain mount (the app mounting the robot afresh) mid-dissolve ends the dissolve', () => {
      const { layer, first } = frontToBack();
      finish('swim-r1');
      expect(copies(layer)).toHaveLength(1);
      first.mover.remove();
      mountRow('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(copies(layer)).toEqual([]);
      expect(getTimeline('dissolve-r1')).toBeUndefined();
    });
  });

  // Task 34b's exits from the back row went with the station arc (roadmap 107 Task 23): a robot comes out in its first
  // site's row (the slide out), and one that holds or hides keeps its own row.
  describe('no exit into the back row (roadmap 107 Task 23; once Task 34b)', () => {
    /** One station; r1 at its port, as `over` says; the loop running with `backHosts`. */
    function atStation(over: Partial<Robot>, actors: Actor[] = [frontSite().actor], backHosts = false) {
      registerLocale(actors, []);
      const s = stations()[0];
      setRobots([robot('r1', s.port, { stationId: s.id, ...over })]);
      const layer = dissolveLayer();
      startWorkLoop(LOCALE, { now, backHosts });
      const first = mountRow('r1');
      return { s, layer, first };
    }

    it("no body, 'active' on it: the missed cue's slide out in its front site's row, no arc and no back row (roadmap 107 Task 21)", () => {
      registerLocale([frontSite().actor], []);
      const s = stations()[0];
      setRobots([robot('r1', s.port, { stationId: s.id, activity: 'offstage' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      onLifecycleChange(LOCALE, 'r1', 'active');
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').layer).toBe('foreground');
      expect(getTimeline('slide-r1')).toBeDefined();
      expect(getTimeline('station-r1')).toBeUndefined();
    });

    it('turn-back at the end of the slide: a hiding robot that went Active again slides back out in its own row, no exit arc (roadmap 107 Task 14)', () => {
      const { first } = atStation({ activity: 'hiding', docking: 'recalled' });
      lastBarIn('r1', 0); // its last bar begun: no time to wait (roadmap 107 Task 16)
      onRobotMounted(LOCALE, 'r1'); // adopt: it leaves afresh from the port, in its own (front) row
      finish('swim-r1');
      expect(get('r1').activity).toBe('hiding');
      expect(get('r1').layer ?? 'foreground').toBe('foreground'); // it left in its own row
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'active' });
      hideOnBar('r1', STATION_ARC_SECONDS); // the grid's call (stageCues.ts)
      const slide = getTimeline('slide-r1')!;
      slide.progress(1); // the slide ends Active: it turns back
      expect(slide.reversed()).toBe(true);
      expect(get('r1').activity).toBe('hiding');
      slide.progress(0);
      expect(get('r1').activity).not.toBe('emerging');
      expect(get('r1').activity).not.toBe('offstage');
      expect(get('r1').layer ?? 'foreground').toBe('foreground');
      expect(rowScale(first.row)).toBeCloseTo(1, 6);
    });

  });
});

describe('workLoop — the decoration tier (Job decorations Task 5, spec Assumption 9)', () => {
  const LADDER = { belowStandard: 'none', belowFull: 'cheap' } as const;
  const realDecorTier = decorTierModule.decorTier;
  let jobSpy: MockInstance<typeof buildJobTimelineModule.buildJobTimeline>;
  let tierSpy: MockInstance<typeof decorTierModule.decorTier>;
  let savedLoad: number;
  beforeEach(() => {
    savedLoad = useAudioStore.getState().robotLoad;
    jobSpy = vi.spyOn(buildJobTimelineModule, 'buildJobTimeline');
    tierSpy = vi.spyOn(decorTierModule, 'decorTier');
  });
  afterEach(() => {
    jobSpy.mockRestore();
    tierSpy.mockRestore();
    useAudioStore.setState({ robotLoad: savedLoad });
  });

  /** One robot arrives at a site and starts its job; the arrival is where the loop reads the tier. */
  function arrive() {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    finish('swim-r1');
  }

  it('passes the decoration tier for the store robotLoad beside bpm: all at every preset today', () => {
    for (const load of [AUDIO_LOAD_PRESETS.light, AUDIO_LOAD_PRESETS.standard, AUDIO_LOAD_PRESETS.full]) {
      useAudioStore.setState({ robotLoad: load });
      arrive();
      expect(jobSpy, String(load)).toHaveBeenCalledTimes(1);
      const call = jobSpy.mock.calls[0][0];
      expect(call.decorTier, String(load)).toBe('all');
      expect(call.bpm).toBe(BPM);
      jobSpy.mockClear();
      stopWorkLoop();
      killAllTimelines();
      clearRefs();
      clearRobotMotionRegistry();
      document.body.innerHTML = '';
    }
  });

  it('asks decorTier with the live robotLoad, once per job', () => {
    useAudioStore.setState({ robotLoad: 0.37 });
    arrive();
    expect(tierSpy).toHaveBeenCalledTimes(1);
    expect(tierSpy).toHaveBeenCalledWith(0.37);
  });

  it('with the ladder substituted, Light builds the job at none, Standard at cheap, Full at all', () => {
    tierSpy.mockImplementation((load) => realDecorTier(load, LADDER));
    const expected = [
      [AUDIO_LOAD_PRESETS.light, 'none'],
      [AUDIO_LOAD_PRESETS.standard, 'cheap'],
      [AUDIO_LOAD_PRESETS.full, 'all'],
    ] as const;
    for (const [load, tier] of expected) {
      useAudioStore.setState({ robotLoad: load });
      arrive();
      expect(jobSpy.mock.calls[0][0].decorTier, String(load)).toBe(tier);
      jobSpy.mockClear();
      stopWorkLoop();
      killAllTimelines();
      clearRefs();
      clearRobotMotionRegistry();
      document.body.innerHTML = '';
    }
  });

  it('the tier does not touch the job: its duration is still jobDuration(bpm) at every rung', () => {
    tierSpy.mockImplementation((load) => realDecorTier(load, LADDER));
    for (const load of [AUDIO_LOAD_PRESETS.light, AUDIO_LOAD_PRESETS.full]) {
      useAudioStore.setState({ robotLoad: load });
      arrive();
      expect(Math.abs(getTimeline('work-r1')!.duration() - jobDuration(BPM))).toBeLessThanOrEqual(1 / 60);
      stopWorkLoop();
      killAllTimelines();
      clearRefs();
      clearRobotMotionRegistry();
      document.body.innerHTML = '';
    }
  });
});

// Roadmap 107 Task 12 (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4): the cue tick tells the loop, every sixteenth, the
// seconds until a Recalled robot's last bar is heard; the loop keeps it as a deadline on its own clock.
describe('workLoop — the last bar\'s time (roadmap 107 Task 12, spec §1.4)', () => {
  /** r1 Recalled and in transit to its site, the loop running at clock 100. */
  function recalledInTransit() {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 }, { docking: 'recalled', activity: 'transit' })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
  }

  it('stores the deadline against the loop\'s clock: now plus the seconds', () => {
    recalledInTransit();
    lastBarIn('r1', 3);
    expect(getLastBarAt('r1')).toBe(103);
  });

  it('a second call overwrites the first (a tempo change reaches it on the next sixteenth)', () => {
    recalledInTransit();
    lastBarIn('r1', 3);
    clock = 100.125;
    lastBarIn('r1', 5);
    expect(getLastBarAt('r1')).toBe(105.125);
  });

  it('the deadline is on the loop\'s clock, not the wall\'s: a pause\'s span is not counted', () => {
    recalledInTransit();
    clock = 101; pauseWorkLoop();
    clock = 200; resumeWorkLoop(); // 99 s paused: loop time at wall 200 is 101
    lastBarIn('r1', 3);
    expect(getLastBarAt('r1')).toBe(104);
  });

  it('each robot keeps its own; one never told has none', () => {
    recalledInTransit();
    setRobots([...robots(), robot('r2', { x: 400, y: 200 }, { docking: 'recalled', activity: 'waiting' })]);
    lastBarIn('r1', 3);
    lastBarIn('r2', 7);
    expect(getLastBarAt('r1')).toBe(103);
    expect(getLastBarAt('r2')).toBe(107);
    expect(getLastBarAt('r3')).toBeUndefined();
  });

  it.each(['transit', 'hiding'] as const)("the record is dropped when the robot goes Active ('%s')", (activity) => {
    recalledInTransit();
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { activity });
    lastBarIn('r1', 3);
    land('r1', 'active', 'active');
    expect(getLastBarAt('r1')).toBeUndefined();
  });

  it("a recall or a dock leaves it", () => {
    recalledInTransit();
    lastBarIn('r1', 3);
    onLifecycleChange(LOCALE, 'r1', 'recalled');
    onLifecycleChange(LOCALE, 'r1', 'docked');
    expect(getLastBarAt('r1')).toBe(103);
  });

  it("the record is dropped when the robot reaches 'offstage' at the end of its slide", () => {
    const { a } = workingAtA();
    recall('r1');
    finish('work-r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('hiding');
    expect(getSiteState(a.id)?.heldBy).toBeUndefined();
    lastBarIn('r1', 3);
    hideOnBar('r1', 2);
    expect(getLastBarAt('r1')).toBe(103); // still hiding: kept
    land('r1', 'docked', 'docked');
    finish('slide-r1');
    expect(get('r1').activity).toBe('offstage');
    expect(getLastBarAt('r1')).toBeUndefined();
  });

  it("the record is dropped when a mount hides a Docked robot 'offstage'", () => {
    recalledInTransit();
    lastBarIn('r1', 3);
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'docked', activity: 'offstage' });
    onRobotMounted(LOCALE, 'r1');
    expect(get('r1').activity).toBe('offstage');
    expect(getLastBarAt('r1')).toBeUndefined();
  });

  it('stop drops every record: a new run starts with none', () => {
    recalledInTransit();
    lastBarIn('r1', 3);
    stopWorkLoop();
    expect(getLastBarAt('r1')).toBeUndefined();
    startWorkLoop(LOCALE, { now, backHosts: false });
    expect(getLastBarAt('r1')).toBeUndefined();
  });

  it('a no-op with no loop running', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 }, { docking: 'recalled', activity: 'transit' })]);
    expect(() => lastBarIn('r1', 3)).not.toThrow();
    startWorkLoop(LOCALE, { now, backHosts: false });
    expect(getLastBarAt('r1')).toBeUndefined();
  });

  it('a deadline told and dropped touches no AudioEngine function (Strict Separation)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    recalledInTransit();
    lastBarIn('r1', 3);
    land('r1', 'active', 'active');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });
});

// ========================================
// ROADMAP 107 TASK 13 — LEAVE
// ========================================
/** The whole placed world (so both rows have cover), and `rs` mounted (unless `body` is false), the loop running. With
 *  `due` (the default), each Recalled robot is told its last bar begins now, so its next decision leaves at once (roadmap
 *  107 Task 16: the leave's tests pin what follows it, not when it starts). */
function world(rs: Robot[], { body = true, due = true } = {}) {
  registerLocale(WORLD, rs);
  startWorkLoop(LOCALE, { now, backHosts: false });
  const mounted = body ? rs.map((r) => mount(r.id)) : [];
  if (due) for (const r of rs) if (r.docking === 'recalled') lastBarIn(r.id, 0);
  return mounted;
}

const recalledAt = (id: string, position: Vec2, over: Partial<Robot> = {}) =>
  ({ ...robot(id, { x: 0, y: 0 }, { docking: 'recalled', activity: 'waiting', ...over }), position });

describe('workLoop — leave: the trip to a spot just short of cover (roadmap 107 Task 13, spec §1.4)', () => {
  const placed = (box: Box, p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });
  const overlaps = (p: Box, q: Box) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;

  it('a Recalled front-row robot swims once to findHideSpot\'s short, stays in the front row, then hides there', () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    const expected = spotFor('foreground', from);
    world([recalledAt('r1', from)]);
    const switchSpy = vi.spyOn(layerSwitchModule, 'findLayerSwitchPoint');
    next('r1');

    expect(get('r1').activity).toBe('leaving');
    expect(get('r1').siteId).toBeUndefined();
    const swim = getTimeline('swim-r1')!;
    expect(swim.duration()).toBeCloseTo(distance(expected.short, from) / SWIM_SPEED, 3);
    finish('swim-r1');

    expect(get('r1').position).toEqual(expected.short); // short, never hidden
    expect(get('r1').position).not.toEqual(expected.hidden);
    expect(get('r1').layer ?? 'foreground').toBe('foreground');
    expect(get('r1').activity).toBe('hiding');
    expect(get('r1').stationId).toBeUndefined();
    expect(switchSpy).not.toHaveBeenCalled();
    switchSpy.mockRestore();
  });

  it('a back-row robot searches its own row\'s cover at the back row\'s scale and stays in the back row', () => {
    registerLocale(WORLD, []);
    const from = startFor('background', 'cover');
    const expected = spotFor('background', from);
    expect(expected).not.toEqual(spotFor('foreground', from)); // the row's own mask and scale tell
    world([recalledAt('r1', from, { layer: 'background' })]);
    next('r1');
    finish('swim-r1');

    expect(get('r1').position).toEqual(expected.short);
    expect(get('r1').layer).toBe('background');
    expect(get('r1').activity).toBe('hiding');
  });

  it('a cover spot is held from the decision, through the swim and the hold at short', () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    const expected = spotFor('foreground', from);
    world([recalledAt('r1', from)]);
    expect(getHeldSpot('r1')).toBeUndefined();
    next('r1');
    expect(getHeldSpot('r1')).toEqual(expected);
    finish('swim-r1');
    expect(getHeldSpot('r1')).toEqual(expected);
  });

  it('a second leaver beside the first gets another spot, its box clear of the first\'s', () => {
    registerLocale(WORLD, []);
    const heldAt = (p: Vec2) => placed(boxIn('foreground'), spotFor('foreground', p).hidden);
    const from = startFor('foreground', 'cover', (p) => spotFor('foreground', p, [heldAt(p)]).kind === 'cover');
    const first = spotFor('foreground', from);
    world([recalledAt('r1', from), recalledAt('r2', from)]);
    next('r1');
    next('r2');

    const held = heldAt(from);
    const second = spotFor('foreground', from, [held]);
    expect(getHeldSpot('r1')).toEqual(first);
    expect(getHeldSpot('r2')).toEqual(second);
    expect(getHeldSpot('r2')!.hidden).not.toEqual(first.hidden);
    expect(overlaps(placed(boxIn('foreground'), getHeldSpot('r2')!.hidden), held)).toBe(false);
  });

  it('a spot held in the other row does not count against this one', () => {
    registerLocale(WORLD, []);
    // A start where the back-row robot's held box, were it counted, would push the front-row robot elsewhere.
    const backHeld = (p: Vec2) => {
      const spot = spotFor('background', p);
      return spot.kind === 'cover' ? [placed(boxIn('background'), spot.hidden)] : [];
    };
    const from = startFor('foreground', 'cover', (p) =>
      backHeld(p).length > 0 && spotFor('foreground', p, backHeld(p)).hidden.x !== spotFor('foreground', p).hidden.x);
    world([recalledAt('r1', from, { layer: 'background' }), recalledAt('r2', from)]);
    next('r1');
    expect(getHeldSpot('r1')).toBeDefined();
    next('r2');
    expect(getHeldSpot('r2')).toEqual(spotFor('foreground', from)); // nothing taken in the front row
  });

  it('the edge is never held: two robots by the edge both get it, and neither holds a spot', () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'edge');
    const expected = spotFor('foreground', from);
    world([recalledAt('r1', from), recalledAt('r2', from)]);
    next('r1');
    next('r2');
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(getHeldSpot('r2')).toBeUndefined();
    finish('swim-r1');
    finish('swim-r2');
    expect(get('r1').position).toEqual(expected.short);
    expect(get('r2').position).toEqual(expected.short);
  });

  it("a recall in transit swims on to the park and, its last bar due, leaves from there for that point's spot with no job (roadmap 107 Tasks 16, 17)", () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([{ ...robot('r1', { x: 0, y: 0 }, { activity: 'waiting' }), position: from }]);
    next('r1');
    expect(get('r1').activity).toBe('transit');
    const site = get('r1').siteId!;
    getTimeline('swim-r1')!.progress(0.5);
    recall('r1');
    expect(get('r1').activity).toBe('transit');
    finish('swim-r1');
    expect(getTimeline('work-r1')).toBeUndefined();
    const park = get('r1').position;
    expect(park).not.toEqual(from);

    expect(getSiteState(site)?.heldBy).toBeUndefined();
    const expected = spotFor('foreground', park);
    expect(get('r1').activity).toBe('leaving');
    finish('swim-r1');
    expect(get('r1').position).toEqual(expected.short);
    expect(get('r1').activity).toBe('hiding');
  });

  it("'active' mid-swim drops the leg, lets the spot go and resumes", () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from)]);
    next('r1');
    const leg = getTimeline('swim-r1');
    getTimeline('swim-r1')!.progress(0.5);
    land('r1', 'active', 'active');

    expect(getHeldSpot('r1')).toBeUndefined();
    expect(getTimeline('swim-r1')).not.toBe(leg);
    expect(['transit', 'waiting']).toContain(get('r1').activity);
    expect(get('r1').position).not.toEqual(from); // settled where the body was, not where it started
  });

  it("the spot is let go at 'offstage', the end of the slide", () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from)]);
    next('r1');
    finish('swim-r1');
    hideOnBar('r1', 1);
    expect(getHeldSpot('r1')).toBeDefined();
    land('r1', 'docked', 'docked');
    finish('slide-r1');
    expect(get('r1').activity).toBe('offstage');
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it("'active' during the hold at short lets the spot go as it resumes", () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from)]);
    next('r1');
    finish('swim-r1');
    expect(getHeldSpot('r1')).toBeDefined();
    land('r1', 'active', 'active');
    expect(get('r1').activity).not.toBe('hiding');
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it("'active' mid-slide keeps the spot through the reverse and lets it go at the reverse's end", () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from)]);
    next('r1');
    finish('swim-r1');
    hideOnBar('r1', 2);
    const arc = getTimeline('slide-r1')!;
    arc.progress(0.5);
    land('r1', 'active', 'active');
    expect(getHeldSpot('r1')).toBeDefined(); // still sliding back out of it
    arc.progress(0);
    expect(get('r1').activity).not.toBe('hiding');
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('a remount that hides a Docked robot lets its spot go', () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from)]);
    next('r1');
    expect(getHeldSpot('r1')).toBeDefined();
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'docked', activity: 'offstage' });
    onRobotMounted(LOCALE, 'r1');
    expect(get('r1').activity).toBe('offstage');
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('stop drops every held spot', () => {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from)]);
    next('r1');
    expect(getHeldSpot('r1')).toBeDefined();
    stopWorkLoop();
    expect(getHeldSpot('r1')).toBeUndefined();
    clearRefs(); // a mounted robot would be adopted (and leave again) on the restart
    startWorkLoop(LOCALE, { now, backHosts: false });
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('a leave, its arrival and a turn-back touch no AudioEngine function (Strict Separation)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    world([recalledAt('r1', from), recalledAt('r2', from)]);
    next('r1');
    next('r2');
    finish('swim-r1');
    land('r2', 'active', 'active');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });
});

// ========================================
// ROADMAP 107 TASK 14 — THE SLIDE BEHIND COVER
// ========================================
describe('workLoop — hideOnBar: the slide behind cover (roadmap 107 Task 14, spec §1.4)', () => {
  /** Not a round number, so a duration that ignores `seconds` shows. */
  const SECONDS = 2.4;
  const sineIn = (t: number) => 1 - Math.cos((t * Math.PI) / 2);
  /** The transform and alpha properties a slide must never tween (spec §3 "Never"). */
  const FADE_OR_SCALE = ['autoAlpha', 'opacity', 'alpha', 'scale', 'scaleX', 'scaleY'];

  /** r1 Recalled, gone from a start whose spot in the front row is `kind` and holding at its `short` ('hiding'). */
  function holding(kind: 'cover' | 'edge' = 'cover', { body = true } = {}) {
    registerLocale(WORLD, []);
    const from = startFor('foreground', kind);
    const spot = spotFor('foreground', from);
    expect(distance(spot.short, spot.hidden)).toBeGreaterThan(1); // a slide of some length
    const [m] = world([recalledAt('r1', from)], { body });
    next('r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('hiding');
    expect(get('r1').position).toEqual(spot.short);
    return { spot, el: m?.el };
  }

  /** Every activity r1 is written from here on, in order. */
  function record() {
    const written: (string | undefined)[] = [];
    const unsubscribe = useLocaleStore.subscribe((state, prev) => {
      const is = state.locales[LOCALE]?.robots.find((r) => r.id === 'r1')?.activity;
      const was = prev.locales[LOCALE]?.robots.find((r) => r.id === 'r1')?.activity;
      if (is !== was) written.push(is);
    });
    return { written, unsubscribe };
  }

  it("a 'world' timeline keyed slide-, of the given seconds, whose one tween moves only x and y to hidden", () => {
    const { spot, el } = holding();
    const deco = decorate('r1');
    hideOnBar('r1', SECONDS);

    const slide = getTimeline('slide-r1')!;
    expect(slide).toBeDefined();
    expect(getTimelineScope('slide-r1')).toBe('world');
    expect(slide.duration()).toBeCloseTo(SECONDS, 6);
    const tweens = slide.getChildren(true, true, false) as gsap.core.Tween[];
    expect(tweens).toHaveLength(1);
    expect(tweens[0].targets()).toEqual([el]);
    expect(tweens[0].vars.x).toBeCloseTo(spot.hidden.x, 6);
    expect(tweens[0].vars.y).toBeCloseTo(spot.hidden.y, 6);
    const tweened = [...Object.keys(tweens[0].vars), ...Object.keys((tweens[0].vars.startAt ?? {}) as object)];
    for (const key of FADE_OR_SCALE) expect(tweened).not.toContain(key);
    expect(deco).not.toHaveBeenCalled(); // no halo ripple on a slide
    expect(getTimeline('station-r1')).toBeUndefined();
  });

  it('on its way the body moves on sine.in and is never faded or scaled; it stays hiding', () => {
    const { spot, el } = holding();
    hideOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    for (const t of [0.25, 0.5, 0.999]) {
      slide.progress(t);
      expect(xy(el!).x).toBeCloseTo(spot.short.x + (spot.hidden.x - spot.short.x) * sineIn(t), 2);
      expect(xy(el!).y).toBeCloseTo(spot.short.y + (spot.hidden.y - spot.short.y) * sineIn(t), 2);
      expect(isShown(el!)).toBe(true);
      expect(scale(el!)).toBe(1);
      expect(get('r1').activity).toBe('hiding'); // never 'offstage' before the end
      expect(getHeldSpot('r1')).toEqual(spot);
    }
  });

  it("at its end: hidden (autoAlpha 0) at hidden, the position written, the spot let go, the deadline dropped, 'offstage'", () => {
    const { spot, el } = holding();
    lastBarIn('r1', 3);
    hideOnBar('r1', SECONDS);
    getTimeline('slide-r1')!.progress(0.5);
    expect(getLastBarAt('r1')).toBe(103); // still hiding: kept
    getTimeline('slide-r1')!.progress(1);

    expect(isHidden(el!)).toBe(true);
    expect(scale(el!)).toBe(1);
    expect(xy(el!).x).toBeCloseTo(spot.hidden.x, 3);
    expect(xy(el!).y).toBeCloseTo(spot.hidden.y, 3);
    expect(get('r1').position).toEqual(spot.hidden);
    expect(get('r1').activity).toBe('offstage');
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(getLastBarAt('r1')).toBeUndefined();
  });

  it("a robot by the edge slides out past it all the same, holding no spot", () => {
    const { spot, el } = holding('edge');
    expect(getHeldSpot('r1')).toBeUndefined();
    hideOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    expect(slide.duration()).toBeCloseTo(SECONDS, 6);
    slide.progress(1);
    expect(isHidden(el!)).toBe(true);
    expect(get('r1').position).toEqual(spot.hidden);
    expect(get('r1').activity).toBe('offstage');
  });

  it('with reduced motion preferred, the same slide: no fade in place, no shorter path (spec §7.1 A16)', () => {
    withReducedMotion(() => {
      const { spot, el } = holding();
      hideOnBar('r1', SECONDS);
      const slide = getTimeline('slide-r1')!;
      expect(slide.duration()).toBeCloseTo(SECONDS, 6);
      slide.progress(0.5);
      expect(xy(el!).x).toBeCloseTo(spot.short.x + (spot.hidden.x - spot.short.x) * sineIn(0.5), 2);
      expect(isShown(el!)).toBe(true);
      expect(scale(el!)).toBe(1);
      slide.progress(1);
      expect(isHidden(el!)).toBe(true);
      expect(get('r1').activity).toBe('offstage');
    });
  });

  it('with no mounted body it still takes the given seconds, then ends offstage at hidden', () => {
    const { spot } = holding('cover', { body: false });
    hideOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(SECONDS, 6);
    expect(getTimelineScope('slide-r1')).toBe('world');
    finish('slide-r1');
    expect(get('r1').position).toEqual(spot.hidden);
    expect(get('r1').activity).toBe('offstage');
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('a second call mid-slide: nothing (the first slide is kept)', () => {
    holding();
    hideOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    slide.progress(0.5);
    hideOnBar('r1', 1.7);
    expect(getTimeline('slide-r1')).toBe(slide);
    expect(slide.duration()).toBeCloseTo(SECONDS, 6);
    expect(slide.progress()).toBeCloseTo(0.5, 6);
  });

  it("a 'leaving' robot, still on its way to short: nothing", () => {
    registerLocale(WORLD, []);
    world([recalledAt('r1', startFor('foreground', 'cover'))]);
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    hideOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(get('r1').activity).toBe('leaving');
  });

  it.each(['offstage', 'emerging', 'transit', 'waiting', 'working'] as const)('a %s robot: nothing', (activity) => {
    const { el } = holding();
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { activity });
    hideOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(get('r1').activity).toBe(activity);
    expect(isShown(el!)).toBe(true);
  });

  it('no loop running, an unknown robot, or one of another locale: nothing', () => {
    holding();
    const here = useLocaleStore.getState().locales[LOCALE];
    useLocaleStore.setState({
      locales: {
        ...useLocaleStore.getState().locales,
        elsewhere: { ...here, id: 'elsewhere', robots: [robot('r9', { x: 300, y: 300 }, { docking: 'recalled', activity: 'hiding' })] },
      },
    });
    expect(() => hideOnBar('nobody', SECONDS)).not.toThrow();
    hideOnBar('r9', SECONDS);
    expect(getTimeline('slide-r9')).toBeUndefined();
    stopWorkLoop();
    hideOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(get('r1').activity).toBe('hiding');
  });

  it('slideRunning (the stage cues read it): false with none or a finished one, true part-way and paused (reversing: the guard test)', () => {
    holding();
    expect(slideRunning('r1')).toBe(false);
    hideOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    expect(slideRunning('r1')).toBe(true);
    slide.progress(0.5);
    slide.pause();
    expect(slideRunning('r1')).toBe(true);
    slide.progress(1);
    expect(slideRunning('r1')).toBe(false);
  });

  it('Active by the end (the guard): the slide reverses and the robot resumes at the reverse\'s end, never offstage', () => {
    const { spot, el } = holding();
    hideOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    const { written, unsubscribe } = record();
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'active' }); // no seam call: only the end's guard sees it
    slide.progress(1);

    expect(getTimeline('slide-r1')).toBe(slide);
    expect(slide.reversed()).toBe(true);
    expect(slideRunning('r1')).toBe(true); // reversing: the stage cues must not start a fresh one
    expect(get('r1').activity).toBe('hiding');
    expect(isShown(el!)).toBe(true);
    expect(getHeldSpot('r1')).toEqual(spot); // until the resume

    slide.progress(0.5);
    expect(get('r1').activity).toBe('hiding'); // nothing resumes until the reverse completes
    slide.progress(0);
    unsubscribe();
    expect(xy(el!).x).toBeCloseTo(spot.short.x, 3);
    expect(isShown(el!)).toBe(true);
    expect(getTimeline('slide-r1')).toBeUndefined(); // killed, so a later hide starts a fresh slide
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(['transit', 'waiting', 'working']).toContain(get('r1').activity);
    expect(written).not.toContain('offstage');
  });

  it('stop kills a slide in flight with the run', () => {
    holding();
    hideOnBar('r1', SECONDS);
    getTimeline('slide-r1')!.progress(0.5);
    stopWorkLoop();
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('a remount mid-slide drops the slide with the other legs and takes the robot over afresh', () => {
    const { el } = holding();
    hideOnBar('r1', SECONDS);
    getTimeline('slide-r1')!.progress(0.5);
    onRobotMounted(LOCALE, 'r1');
    expect(getTimeline('slide-r1')).toBeUndefined();
    // A fresh leave from where the body was cut off: a swim back to a spot's short, or held there at once.
    expect(['leaving', 'hiding']).toContain(get('r1').activity);
    if (get('r1').activity === 'leaving') expect(getTimeline('swim-r1')).toBeDefined();
    expect(isShown(el!)).toBe(true);
  });

  it('a hide, its slide and its end, and a slide reversed by the guard, touch no AudioEngine function (Strict Separation)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    holding();
    hideOnBar('r1', SECONDS);
    getTimeline('slide-r1')!.progress(0.5);
    finish('slide-r1');
    expect(get('r1').activity).toBe('offstage');
    stopWorkLoop();
    killAllTimelines();
    clearRefs();
    document.body.innerHTML = '';
    holding();
    hideOnBar('r1', SECONDS);
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'active' });
    getTimeline('slide-r1')!.progress(1);
    getTimeline('slide-r1')!.progress(0);
    expect(get('r1').activity).not.toBe('hiding');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });
});

// ========================================
// ROADMAP 107 TASK 15 — TURN-BACK AT THE COVER
// ========================================
describe('workLoop — turnBackAtCover: Active again before it is hidden (roadmap 107 Task 15, spec §1.4 "Turn-back")', () => {
  /** r1 Recalled, gone from a start whose front-row spot is cover, holding at its `short` ('hiding', no slide), every
   *  activity it is written from here on recorded in order. */
  function holdingAtCover() {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    const spot = spotFor('foreground', from);
    expect(distance(spot.short, spot.hidden)).toBeGreaterThan(1);
    const [m] = world([recalledAt('r1', from)]);
    next('r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('hiding');
    expect(getHeldSpot('r1')).toEqual(spot);
    const written: (string | undefined)[] = [];
    const unsubscribe = useLocaleStore.subscribe((state, prev) => {
      const is = state.locales[LOCALE]?.robots.find((r) => r.id === 'r1')?.activity;
      const was = prev.locales[LOCALE]?.robots.find((r) => r.id === 'r1')?.activity;
      if (is !== was) written.push(is);
    });
    return { spot, el: m.el, written, unsubscribe };
  }

  /** The activities a resume writes first: off to a site, or a wait where it is. */
  const RESUMED = ['transit', 'waiting'];

  /** Run r1's legs in turn (a swim, a job, a bob) until it holds at its spot: a recall waits for the leg in flight to
   *  end before it leaves (roadmap 107 Task 16). */
  function untilHiding() {
    for (let i = 0; i < 6 && get('r1').activity !== 'hiding'; i++) {
      const key = ['work-r1', 'bob-wait-r1', 'swim-r1'].find((k) => (getTimeline(k)?.progress() ?? 1) < 1);
      if (!key) break;
      finish(key);
    }
  }

  it("'active' in the hold: it resumes at once from short, the spot let go, no slide", () => {
    const { spot, el, written, unsubscribe } = holdingAtCover();
    land('r1', 'active', 'active');
    unsubscribe();
    expect(RESUMED).toContain(written[0]);
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(distance(get('r1').position, spot.short)).toBeLessThan(1e-6);
    expect(isShown(el)).toBe(true);
  });

  it("'active' mid-slide: the slide reverses from where it is, nothing resumes until it ends, then it decides from short with the spot let go", () => {
    const { spot, el, written, unsubscribe } = holdingAtCover();
    hideOnBar('r1', 2);
    const slide = getTimeline('slide-r1')!;
    slide.progress(0.5);
    const mid = xy(el);
    land('r1', 'active', 'active');

    expect(getTimeline('slide-r1')).toBe(slide);
    expect(slide.reversed()).toBe(true);
    expect(slide.progress()).toBeCloseTo(0.5, 6); // from where it is: not finished first
    expect(distance(xy(el), mid)).toBeLessThan(0.01);
    expect(get('r1').activity).toBe('hiding');
    expect(getHeldSpot('r1')).toEqual(spot); // let go at the resume, not at the turn
    slide.progress(0.25);
    expect(distance(xy(el), spot.short)).toBeLessThan(distance(mid, spot.short)); // back the way it went
    expect(get('r1').activity).toBe('hiding');
    expect(written).toEqual([]);

    slide.progress(0);
    unsubscribe();
    expect(getTimeline('slide-r1')).toBeUndefined(); // killed at the reverse's end
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(RESUMED).toContain(written[0]);
    expect(written).not.toContain('offstage');
    expect(distance(get('r1').position, spot.short)).toBeLessThan(0.01);
    expect(distance(xy(el), spot.short)).toBeLessThan(0.01);
    expect(isShown(el)).toBe(true);
  });

  it("a second 'active' mid-reverse changes nothing: the same reverse, the spot still held, one resume at its end", () => {
    const { spot, written, unsubscribe } = holdingAtCover();
    hideOnBar('r1', 2);
    const slide = getTimeline('slide-r1')!;
    slide.progress(0.5);
    land('r1', 'active', 'active');
    slide.progress(0.3);
    land('r1', 'active', 'active');

    expect(getTimeline('slide-r1')).toBe(slide);
    expect(slide.reversed()).toBe(true);
    expect(slide.progress()).toBeCloseTo(0.3, 6);
    expect(get('r1').activity).toBe('hiding');
    expect(getHeldSpot('r1')).toEqual(spot);
    expect(written).toEqual([]);

    slide.progress(0);
    unsubscribe();
    expect(written.filter((a) => RESUMED.includes(a!))).toHaveLength(1);
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('a later hide after a turn-back mid-slide plays a fresh slide', () => {
    const { unsubscribe } = holdingAtCover();
    unsubscribe();
    hideOnBar('r1', 2);
    const first = getTimeline('slide-r1')!;
    first.progress(0.5);
    land('r1', 'active', 'active');
    first.progress(0);
    recall('r1');
    untilHiding();
    expect(get('r1').activity).toBe('hiding');

    hideOnBar('r1', 1.5);
    const fresh = getTimeline('slide-r1')!;
    expect(fresh).not.toBe(first);
    expect(fresh.duration()).toBeCloseTo(1.5, 6);
    expect(fresh.reversed()).toBe(false);
  });

  it('a turn-back in the hold and in the slide touches no AudioEngine function (Strict Separation)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    const { unsubscribe } = holdingAtCover();
    unsubscribe();
    land('r1', 'active', 'active'); // in the hold
    recall('r1');
    untilHiding();
    expect(get('r1').activity).toBe('hiding');
    hideOnBar('r1', 2);
    getTimeline('slide-r1')!.progress(0.5);
    land('r1', 'active', 'active'); // in the slide
    getTimeline('slide-r1')!.progress(0);
    expect(get('r1').activity).not.toBe('hiding');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });
});

// ========================================
// ROADMAP 107 TASK 16 — A RECALLED ROBOT WAITS UNTIL IT'S TIME, THEN LEAVES
// ========================================
describe('workLoop — a recalled robot waits until it is time, then leaves (roadmap 107 Task 16, spec §1.4)', () => {
  const searches = vi.mocked(findHideSpot);

  /** r1 Recalled and 'waiting' at a front-row start whose spot is cover, mounted, the loop running at clock 100; its trip
   *  from there (the spot's `short` over SWIM_SPEED) and the spot. */
  function recalledInView(over: Partial<Robot> = {}) {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    const spot = spotFor('foreground', from);
    world([recalledAt('r1', from, over)], { due: false });
    return { from, spot, trip: distance(spot.short, from) / SWIM_SPEED };
  }

  it('the fixture start has a trip worth timing', () => {
    const { trip } = recalledInView();
    expect(trip).toBeGreaterThan(0.1);
  });

  it('at recall a transit leg keeps its swim and its site, and works there on arrival with time for the job', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    next('r1');
    const swim = getTimeline('swim-r1')!;
    swim.progress(0.5);
    land('r1', 'recalled', 'recalled');
    lastBarIn('r1', 60); // the job and the trip from the park fit (Task 17's check on arrival)

    expect(getTimeline('swim-r1')).toBe(swim);
    expect(swim.progress()).toBeCloseTo(0.5, 6);
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(a.id);
    expect(getSiteState(a.id)!.heldBy).toBe('r1');
    swim.progress(1);
    expect(get('r1').activity).toBe('working');
  });

  it('at recall a waiting robot keeps its bob', () => {
    const { a } = sitesForSwitch();
    registerLocale([a], [robot('r1', siteOf(a).park), robot('r2', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    mount('r2');
    next('r1');
    next('r2');
    const bob = getTimeline('bob-wait-r2')!;
    land('r2', 'recalled', 'recalled');
    expect(getTimeline('bob-wait-r2')).toBe(bob);
    expect(get('r2').activity).toBe('waiting');
  });

  it('with slack under WAIT_RETRY_SECONDS it bobs for exactly the slack (the time left less the trip), holding the spot it planned on (Task 17)', () => {
    const { spot, trip } = recalledInView();
    lastBarIn('r1', trip + 0.7);
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    expect(getTimeline('swim-r1')).toBeUndefined();
    expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(0.7, 6);
    expect(getHeldSpot('r1')).toEqual(spot);
  });

  it('with slack past WAIT_RETRY_SECONDS it bobs for WAIT_RETRY_SECONDS', () => {
    const { trip } = recalledInView();
    lastBarIn('r1', trip + 2.5);
    next('r1');
    expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
  });

  it('with less time left than the trip it leaves now, for the spot from where it is', () => {
    const { spot, trip } = recalledInView();
    lastBarIn('r1', trip * 0.5);
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    expect(getTimeline('bob-wait-r1')).toBeUndefined();
    expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(trip, 3);
    expect(getHeldSpot('r1')).toEqual(spot);
  });

  it('with no deadline yet it bobs once at full length and decides again: another bob, then off once told', () => {
    const { trip } = recalledInView();
    next('r1');
    const first = getTimeline('bob-wait-r1')!;
    expect(get('r1').activity).toBe('waiting');
    expect(first.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);

    clock += WAIT_RETRY_SECONDS;
    first.progress(1);
    const second = getTimeline('bob-wait-r1')!;
    expect(second).not.toBe(first); // decided again, still no deadline: one more bob
    expect(second.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);

    lastBarIn('r1', trip * 0.5);
    clock += WAIT_RETRY_SECONDS;
    second.progress(1);
    expect(get('r1').activity).toBe('leaving');
  });

  it.each(['docked', 'undocking'] as const)('a %s robot still in view leaves at once, with no bob', (docking) => {
    const { spot } = recalledInView({ docking });
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    expect(getTimeline('bob-wait-r1')).toBeUndefined();
    expect(getHeldSpot('r1')).toEqual(spot);
  });

  it.each([0, 0.5])('a Recalled robot %s s past its deadline leaves at once', (past) => {
    recalledInView();
    lastBarIn('r1', 3);
    clock = 103 + past;
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    expect(getTimeline('bob-wait-r1')).toBeUndefined();
  });

  it('the last bob ends when it is time to go: it reaches short at its deadline, the tick before its last bar', () => {
    const { spot, trip } = recalledInView();
    lastBarIn('r1', trip + 1.3);
    const lastBarAt = getLastBarAt('r1')!;
    next('r1');
    const bob = getTimeline('bob-wait-r1')!;
    expect(bob.duration()).toBeCloseTo(1.3, 6);
    clock += bob.duration(); // the bob runs its length: what is left of the slack is rounding
    bob.progress(1);
    expect(get('r1').activity).toBe('leaving');
    const swim = getTimeline('swim-r1')!;
    expect(clock + swim.duration()).toBeCloseTo(lastBarAt, 3); // at short by the tick before the last bar (spec §7.1 A4)
    swim.progress(1);
    expect(get('r1').position).toEqual(spot.short);
    expect(get('r1').activity).toBe('hiding');
  });

  it.each([1e-12, 0.0005])('a slack of %s s is rounding, too short to bob for: it leaves now', (slack) => {
    const { trip } = recalledInView();
    lastBarIn('r1', trip + slack);
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    expect(getTimeline('bob-wait-r1')).toBeUndefined();
  });

  it('a tempo change between two decisions is read: the next decision uses the overwritten deadline', () => {
    const { trip } = recalledInView();
    lastBarIn('r1', trip + 5); // slack past WAIT_RETRY_SECONDS, short of any job (Task 17)
    next('r1');
    const bob = getTimeline('bob-wait-r1')!;
    expect(bob.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
    clock = 101;
    lastBarIn('r1', trip * 0.5 + 1); // the tempo went up: at the bob's end the last bar is nearer than the trip
    clock = 102;
    bob.progress(1);
    expect(get('r1').activity).toBe('leaving');
  });

  it('one search per decision: a decision that leaves searches once, and the leave takes its spot', () => {
    const { spot, trip } = recalledInView();
    lastBarIn('r1', trip * 0.5);
    searches.mockClear();
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    expect(searches).toHaveBeenCalledTimes(1);
    expect(getHeldSpot('r1')).toEqual(spot);
  });

  it('one search per decision: a decision that bobs searches once', () => {
    const { trip } = recalledInView();
    lastBarIn('r1', trip + 1);
    searches.mockClear();
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    expect(searches).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a late Docked robot', { docking: 'docked' as const }, false],
    ['a Recalled robot past its deadline', {}, true],
  ])('a leave with no weighing before it (%s) searches once', (_, over, told) => {
    recalledInView(over);
    if (told) {
      lastBarIn('r1', 1);
      clock = 105;
    }
    searches.mockClear();
    next('r1');
    expect(get('r1').activity).toBe('leaving');
    expect(searches).toHaveBeenCalledTimes(1);
  });

  it('a decision that bobs and one that leaves touch no AudioEngine function (Strict Separation)', () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    const { trip } = recalledInView();
    lastBarIn('r1', trip + 1);
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    clock += 1;
    lastBarIn('r1', 0);
    getTimeline('bob-wait-r1')!.progress(1);
    expect(get('r1').activity).toBe('leaving');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });
});

// ========================================
// ROADMAP 107 TASK 17 — A JOB THAT FITS
// ========================================
describe('workLoop — a recalled robot takes a job that fits (roadmap 107 Task 17, spec §1.4)', () => {
  const searches = vi.mocked(findHideSpot);
  const JOB = jobDuration(BPM);
  const parkOf = (actor: Actor) => positionForCentre(siteOf(actor).park, gem);
  type Parts = { swim: number; job: number; trip: number };

  /** The three parts of the fit for `actor`'s site from `from`, in seconds (spec §1.4): the swim to its park, the job,
   *  and the trip from the park to its spot (the front row, nothing taken). Read with the locale registered; the reading
   *  searches, so the spy is cleared after it. */
  function parts(actor: Actor, from: Vec2): Parts {
    const park = parkOf(actor);
    const read = { swim: distance(from, park) / SWIM_SPEED, job: JOB, trip: distance(spotFor('foreground', park).short, park) / SWIM_SPEED };
    searches.mockClear();
    return read;
  }
  const sum = (p: Parts) => p.swim + p.job + p.trip;

  /** The loop's searches from `actor`'s park since the spy was last cleared. */
  function parkSearches(actor: Actor): number {
    const park = parkOf(actor);
    return searches.mock.calls.filter(([, , from]) => from.x === park.x && from.y === park.y).length;
  }

  /** Sites `actors` only; r1 Recalled and 'waiting' at `from` (with `over`) beside `others`, r1 mounted, the loop
   *  running, r1 not yet told its deadline. */
  function recalledAmong(actors: Actor[], from: Vec2, over: Partial<Robot> = {}, others: Robot[] = []) {
    registerLocale(actors, [recalledAt('r1', from, over), ...others]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
  }

  /** A single-job site a whose trip from its park, with it the only actor, is worth timing (most parks sit against
   *  their own host, which covers them: a trip of nothing), and a single-job site b of another job. */
  function siteWithTrip(kind?: 'cover'): { a: Actor; b: Actor } {
    for (const { actor } of singleJob()) {
      registerLocale([actor], []);
      const park = parkOf(actor);
      const spot = spotFor('foreground', park);
      if (distance(spot.short, park) / SWIM_SPEED <= 0.05 || (kind && spot.kind !== kind)) continue;
      return { a: actor, b: singleJob().find((s) => s.site.jobs[0] !== siteOf(actor).jobs[0])!.actor };
    }
    throw new Error('no site with a trip from its park');
  }

  /** Site a only (siteWithTrip); r1 Recalled at b's park; a's parts from there. */
  function recalledAwayFromA() {
    const { a, b } = siteWithTrip();
    recalledAmong([a], parkOf(b));
    const p = parts(a, parkOf(b));
    expect(p.swim).toBeGreaterThan(0.05);
    expect(p.trip).toBeGreaterThan(0.05);
    return { a, b, p };
  }

  it('with the time left between two sites totals it takes the one that fits, though it holds the job of the other', () => {
    const { a, b, c } = sitesForSwitch();
    const from = parkOf(c);
    recalledAmong([a, b], from);
    const [small, big] = [a, b].sort((p, q) => sum(parts(p, from)) - sum(parts(q, from)));
    const [fits, overruns] = [sum(parts(small, from)), sum(parts(big, from))];
    expect(overruns - fits).toBeGreaterThan(0.1);
    useLocaleStore.getState().updateRobot(LOCALE, 'r1', { job: siteOf(big).jobs[0] });
    lastBarIn('r1', (fits + overruns) / 2);
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(siteOf(small).id);
    expect(get('r1').job).toBe(siteOf(small).jobs[0]);
    expect(getSiteState(siteOf(big).id)).toBeUndefined();
  });

  it.each(['swim', 'job', 'trip'] as const)('a site whose total is short by half its %s is not taken', (part) => {
    const { a, p } = recalledAwayFromA();
    lastBarIn('r1', sum(p) - p[part] / 2);
    next('r1');
    expect(get('r1').activity).not.toBe('transit');
    expect(getSiteState(siteOf(a).id)).toBeUndefined();
  });

  it('a site that fits with nothing to spare is taken (no slack, spec §7.1 A5)', () => {
    const { a, p } = recalledAwayFromA();
    lastBarIn('r1', sum(p) + 1e-6);
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(siteOf(a).id);
  });

  it('with no site that fits it bobs for the slack, as Task 16 does', () => {
    const { b, p } = recalledAwayFromA();
    const tripHere = distance(spotFor('foreground', parkOf(b)).short, parkOf(b)) / SWIM_SPEED;
    const left = sum(p) - 0.25;
    expect(left - tripHere).toBeGreaterThan(0.01);
    lastBarIn('r1', left);
    next('r1');
    expect(get('r1').activity).toBe('waiting');
    expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(Math.min(WAIT_RETRY_SECONDS, left - tripHere), 6);
  });

  it('the keep-your-job rule holds among the sites that fit', () => {
    const { a, b, c, job } = sitesForSwitch();
    recalledAmong([a, b, c], parkOf(b), { job });
    const nearer = [a, c].sort((p, q) => distance(siteOf(p).park, siteOf(b).park) - distance(siteOf(q).park, siteOf(b).park))[0];
    lastBarIn('r1', 1e3);
    next('r1');
    expect(get('r1').job).toBe(job);
    expect(get('r1').siteId).toBe(siteOf(nearer).id);
  });

  it('the variety rule holds among the sites that fit: a job another Active robot holds is passed over', () => {
    const { a, b, job, other } = sitesForSwitch();
    recalledAmong([a, b], parkOf(a), {}, [robot('r2', siteOf(a).park, { activity: 'working', job })]);
    lastBarIn('r1', 1e3);
    next('r1');
    expect(get('r1').job).toBe(other);
    expect(get('r1').siteId).toBe(siteOf(b).id);
  });

  it('the variety rule applies among the sites that fit only: a held job is taken when the unheld one does not fit', () => {
    const { a, b, job } = sitesForSwitch();
    recalledAmong([a, b], parkOf(a), {}, [robot('r2', siteOf(a).park, { activity: 'working', job })]);
    const [fits, overruns] = [sum(parts(a, parkOf(a))), sum(parts(b, parkOf(a)))];
    expect(overruns - fits).toBeGreaterThan(0.1);
    lastBarIn('r1', (fits + overruns) / 2);
    next('r1');
    expect(get('r1').siteId).toBe(siteOf(a).id); // r2 holds a's job, but b, the unheld one, does not fit
    expect(get('r1').job).toBe(job);
  });

  it('an Active robot weighs no fit: it keeps its job at its site, with no search', () => {
    const { a, b } = sitesForSwitch();
    registerLocale([a, b], [robot('r1', siteOf(b).park, { activity: 'waiting', job: siteOf(a).jobs[0] })]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    searches.mockClear();
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(siteOf(a).id);
    expect(searches).not.toHaveBeenCalled();
  });

  describe('the check on arrival', () => {
    /** Site a only; r1 Active swimming to it from b's park, half way, then recalled; a's parts from its own park. */
    function recalledInTransitToA() {
      const { a, b } = sitesForSwitch();
      registerLocale([a], [robot('r1', siteOf(b).park, { activity: 'waiting' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      expect(get('r1').activity).toBe('transit');
      getTimeline('swim-r1')!.progress(0.5);
      land('r1', 'recalled', 'recalled');
      return { a, atPark: parts(a, parkOf(a)) };
    }

    it('with too little left it does not start the job: the site is free now, with no cooldown, and it decides again', () => {
      const { a, atPark } = recalledInTransitToA();
      clock = 103;
      lastBarIn('r1', sum(atPark) - atPark.job / 2);
      getTimeline('swim-r1')!.progress(1);
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(getSiteState(siteOf(a).id)).toEqual({ heldBy: undefined, readyAt: 103 });
      expect(get('r1').siteId).toBeUndefined();
      expect(get('r1').activity).toBe('waiting'); // decided again: time to spare before the trip from here
      expect(getTimeline('bob-wait-r1')).toBeDefined();
    });

    it('with the job and the trip still fitting it works', () => {
      const { a, atPark } = recalledInTransitToA();
      lastBarIn('r1', sum(atPark) + 0.5);
      getTimeline('swim-r1')!.progress(1);
      expect(get('r1').activity).toBe('working');
      expect(getSiteState(siteOf(a).id)!.heldBy).toBe('r1');
    });

    it('not yet told its deadline it does not start the job: it frees the site and bobs once (spec §7.1 A3)', () => {
      const { a } = recalledInTransitToA();
      getTimeline('swim-r1')!.progress(1);
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(getSiteState(siteOf(a).id)!.heldBy).toBeUndefined();
      expect(get('r1').activity).toBe('waiting');
      expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
    });

    it('Docked by then (late) it does not start the job: it frees the site and leaves', () => {
      const { a } = recalledInTransitToA();
      land('r1', 'docked', 'docked');
      getTimeline('swim-r1')!.progress(1);
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(getSiteState(siteOf(a).id)!.heldBy).toBeUndefined();
      expect(['leaving', 'hiding']).toContain(get('r1').activity); // left: a park its host covers is a swim of nothing
    });
  });

  describe('the lazy search: only the chosen site is searched (roadmap 107 Task 17d, spec §1.4)', () => {
    const placed = (box: Box, p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });
    /** Open water high above every building, where no park is. */
    const OPEN = positionForCentre({ x: 960, y: 120 }, gem);
    const realSearch = searches.getMockImplementation()!;
    /** A spot so far from `from` that no deadline in these tests covers the trip to it. */
    const farFrom = (from: Vec2) => ({ kind: 'edge' as const, hidden: { x: from.x + 1e7, y: from.y }, short: { x: from.x + 1e7, y: from.y } });
    /** Every search from one of `actors`' parks finds a spot out of reach; any other search is the real one. */
    function parksOutOfReach(actors: Actor[]) {
      const parks = actors.map(parkOf);
      searches.mockImplementation((cover, box, from, taken) =>
        parks.some((p) => p.x === from.x && p.y === from.y) ? farFrom(from) : realSearch(cover, box, from, taken));
    }
    afterEach(() => {
      searches.mockImplementation(realSearch);
    });

    it('with a far deadline on a world of several sites the first decision makes one park search, for the site it takes', () => {
      const actors = SITES.map((s) => s.actor);
      expect(actors.length).toBeGreaterThan(3);
      recalledAmong(actors, OPEN);
      lastBarIn('r1', 1e3);
      searches.mockClear();
      next('r1');
      expect(get('r1').activity).toBe('transit');
      const taken = actors.find((actor) => siteOf(actor).id === get('r1').siteId)!;
      expect(searches).toHaveBeenCalledTimes(1);
      expect(parkSearches(taken)).toBe(1);
    });

    /** Sites a and d of two jobs; r2 holds a's park spot (a cover one), which puts r1's trip from a's park with it taken
     *  more than 0.1 s past its trip with nothing taken; r1, a short swim from d's park, holds a's job. `left`: time for a's swim and job,
     *  and for d's whole fit with r2's spot taken, but 0.05 s short of a's trip with it taken. */
    function missThenFit() {
      for (const { actor: a } of singleJob()) {
        for (const { actor: d } of singleJob()) {
          if (siteOf(d).jobs[0] === siteOf(a).jobs[0]) continue;
          registerLocale([a, d], []);
          const parkSpot = spotFor('foreground', parkOf(a));
          if (parkSpot.kind !== 'cover') continue;
          const held = [placed(boxIn('foreground'), parkSpot.hidden)];
          const trip = distance(parkSpot.short, parkOf(a)) / SWIM_SPEED;
          const taken = distance(spotFor('foreground', parkOf(a), held).short, parkOf(a)) / SWIM_SPEED;
          if (taken - trip <= 0.1) continue;
          const from = { x: parkOf(d).x, y: parkOf(d).y - 24 }; // a fifth of a second's swim from d's park
          const left = distance(from, parkOf(a)) / SWIM_SPEED + JOB + taken - 0.05;
          const dSpot = spotFor('foreground', parkOf(d), held);
          const tripD = distance(dSpot.short, parkOf(d)) / SWIM_SPEED;
          if (distance(from, parkOf(d)) / SWIM_SPEED + JOB + tripD > left - 0.05) continue;
          recalledAmong([a, d], from, { job: siteOf(a).jobs[0] }, [recalledAt('r2', parkOf(a))]);
          mount('r2');
          lastBarIn('r2', 0);
          next('r2');
          expect(getHeldSpot('r2')).toEqual(parkSpot);
          return { a, d, left, dSpot };
        }
      }
      throw new Error('no pair of sites where the kept job misses and the other fits');
    }

    it('the chosen site\'s trip with the others\' spots taken overruns: it is dropped and the other candidate taken, two searches in all', () => {
      const { a, d, left, dSpot } = missThenFit();
      lastBarIn('r1', left);
      searches.mockClear();
      next('r1');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(siteOf(d).id);
      expect(get('r1').job).toBe(siteOf(d).jobs[0]);
      expect(getSiteState(siteOf(a).id)).toBeUndefined();
      expect(getHeldSpot('r1')).toEqual(dSpot.kind === 'cover' ? dSpot : undefined); // the edge is kept, never held
      expect(parkSearches(a)).toBe(1);
      expect(searches).toHaveBeenCalledTimes(2); // a's park, then d's: no bob's search from here
    });

    it('no candidate fits on its trip: each is searched once and none twice, and it bobs for Task 16\'s length', () => {
      const actors = singleJob().slice(0, 5).map((s) => s.actor);
      expect(actors.length).toBeGreaterThan(2);
      recalledAmong(actors, OPEN);
      parksOutOfReach(actors);
      const left = 1e3;
      lastBarIn('r1', left);
      searches.mockClear();
      next('r1');
      expect(get('r1').activity).toBe('waiting');
      for (const actor of actors) expect(parkSearches(actor)).toBe(1);
      expect(searches).toHaveBeenCalledTimes(actors.length + 1); // and the search from here
      const tripHere = distance(spotFor('foreground', OPEN).short, OPEN) / SWIM_SPEED;
      expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(Math.min(WAIT_RETRY_SECONDS, left - tripHere), 6);
    });

    it('a site whose swim and job alone overrun the time left is never searched', () => {
      const { a, p } = recalledAwayFromA();
      lastBarIn('r1', p.swim + p.job - 0.05);
      next('r1');
      expect(get('r1').activity).toBe('waiting');
      expect(parkSearches(a)).toBe(0);
    });

    it('a candidate in the other row has its switch point found once in the decision, however many choices it takes', () => {
      const front = singleJob()[0].actor;
      const back = WORLD.find((actor) => getWorkSite(actor)?.depth === 'background' && isWorkSiteEligible(actor, { backHosts: true }))!;
      expect(back).toBeDefined();
      registerLocale([front, back], [recalledAt('r1', OPEN, { job: siteOf(front).jobs[0] })]);
      startWorkLoop(LOCALE, { now, backHosts: true });
      mount('r1');
      parksOutOfReach([front, back]);
      const switchSpy = vi.spyOn(layerSwitchModule, 'findLayerSwitchPoint').mockReturnValue({ x: (OPEN.x + parkOf(back).x) / 2, y: (OPEN.y + parkOf(back).y) / 2 });
      try {
        lastBarIn('r1', 1e3);
        searches.mockClear();
        next('r1');
        expect(get('r1').activity).toBe('waiting');
        expect(parkSearches(front)).toBe(1); // its job's site first (keep-your-job), dropped
        expect(parkSearches(back)).toBe(1); // then the back site, on a second choice, dropped
        expect(switchSpy).toHaveBeenCalledTimes(1);
      } finally {
        switchSpy.mockRestore();
      }
    });
  });

  describe('the planned spot is held (ruled 2026-12-24; spec §1.4, §7.1 A13)', () => {
    const placed = (box: Box, p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });

    /** Site a (its park spot cover, a trip worth timing) only; r2 Recalled at a's park, told its last bar is due, so it
     *  leaves for a's park spot and holds it; r1 Recalled at b's park; a's parts for r1, and r1's trip from a's park with
     *  r2's spot taken. Both mounted, the loop running. */
    function r2HoldsTheParkSpot() {
      const { a, b } = siteWithTrip('cover');
      recalledAmong([a], parkOf(b), {}, [recalledAt('r2', parkOf(a))]);
      mount('r2');
      const parkSpot = spotFor('foreground', parkOf(a));
      lastBarIn('r2', 0);
      next('r2');
      expect(getHeldSpot('r2')).toEqual(parkSpot);
      const p = parts(a, parkOf(b));
      const taken = distance(spotFor('foreground', parkOf(a), [placed(boxIn('foreground'), parkSpot.hidden)]).short, parkOf(a)) / SWIM_SPEED;
      searches.mockClear();
      expect(taken - p.trip).toBeGreaterThan(0.05);
      return { a, b, p, taken };
    }

    it('a bob holds the spot its decision found, and a second robot leaving from there is given another', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const spot = spotFor('foreground', from);
      world([recalledAt('r1', from), recalledAt('r2', from)], { due: false });
      lastBarIn('r1', distance(spot.short, from) / SWIM_SPEED + 0.7);
      next('r1');
      expect(get('r1').activity).toBe('waiting');
      expect(getHeldSpot('r1')).toEqual(spot);

      lastBarIn('r2', 0);
      next('r2');
      expect(get('r2').activity).toBe('leaving');
      expect(getHeldSpot('r2')).not.toEqual(spot);
      finish('swim-r2');
      expect(get('r2').position).toEqual(spotFor('foreground', from, [placed(boxIn('foreground'), spot.hidden)]).short);
    });

    it('a taken job holds the spot from its park', () => {
      const { a, b } = siteWithTrip('cover');
      recalledAmong([a], parkOf(b));
      lastBarIn('r1', 1e3);
      next('r1');
      expect(get('r1').activity).toBe('transit');
      expect(getHeldSpot('r1')).toEqual(spotFor('foreground', parkOf(a)));
    });

    it('a site that fits on its trip with nothing taken but not with the spots others hold is not taken; with time for both it is, and holds the next spot', () => {
      const { a, p, taken } = r2HoldsTheParkSpot();
      lastBarIn('r1', p.swim + p.job + (p.trip + taken) / 2);
      next('r1');
      expect(get('r1').activity).toBe('waiting');
      expect(getSiteState(siteOf(a).id)).toBeUndefined();

      clock += 1;
      lastBarIn('r1', p.swim + p.job + taken + 0.01);
      getTimeline('bob-wait-r1')!.progress(1);
      expect(get('r1').activity).toBe('transit');
      expect(getHeldSpot('r1')).not.toEqual(getHeldSpot('r2'));
    });

    it('on arrival the fit reads the trip with the spots others hold', () => {
      const { a, b } = siteWithTrip('cover');
      registerLocale([a], [robot('r1', siteOf(b).park, { activity: 'waiting' }), recalledAt('r2', parkOf(a))]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      mount('r2');
      next('r1');
      expect(get('r1').activity).toBe('transit');
      land('r1', 'recalled', 'recalled');
      const parkSpot = spotFor('foreground', parkOf(a));
      lastBarIn('r2', 0);
      next('r2'); // r2 takes a's park spot while r1 swims
      expect(getHeldSpot('r2')).toEqual(parkSpot);
      const atPark = parts(a, parkOf(a));
      const taken = distance(spotFor('foreground', parkOf(a), [placed(boxIn('foreground'), parkSpot.hidden)]).short, parkOf(a)) / SWIM_SPEED;
      expect(taken - atPark.trip).toBeGreaterThan(0.05);

      lastBarIn('r1', atPark.job + (atPark.trip + taken) / 2);
      getTimeline('swim-r1')!.progress(1);
      expect(getTimeline('work-r1')).toBeUndefined();
      expect(getSiteState(siteOf(a).id)!.heldBy).toBeUndefined();
    });

    it('a robot gone from the roster holds nothing: its spot is given to the next robot', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const spot = spotFor('foreground', from);
      world([recalledAt('r1', from), recalledAt('r2', from)], { due: false });
      lastBarIn('r1', distance(spot.short, from) / SWIM_SPEED + 0.7);
      next('r1');
      expect(getHeldSpot('r1')).toEqual(spot);
      setRobots(robots().filter((r) => r.id !== 'r1'));

      lastBarIn('r2', 0);
      next('r2');
      expect(getHeldSpot('r2')).toEqual(spot);
    });

    it("'active' lets a bob's planned spot go", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const spot = spotFor('foreground', from);
      world([recalledAt('r1', from)], { due: false });
      lastBarIn('r1', distance(spot.short, from) / SWIM_SPEED + 0.7);
      next('r1');
      expect(getHeldSpot('r1')).toEqual(spot);
      land('r1', 'active', 'active');
      expect(getHeldSpot('r1')).toBeUndefined();
    });

    it("'active' lets a job's planned spot go", () => {
      const { a, b } = siteWithTrip('cover');
      recalledAmong([a], parkOf(b));
      lastBarIn('r1', 1e3);
      next('r1');
      expect(getHeldSpot('r1')).toBeDefined();
      land('r1', 'active', 'active');
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(get('r1').activity).toBe('transit'); // the leg goes on
    });

    it('a robot swimming to a site in the other row holds its spot in that row: a robot leaving in that row is given another', () => {
      // The back row's cover is what stands in front of it, so the world's actors that host no site stay in; of the
      // hosts, only one background site.
      const hosts = WORLD.filter((actor) => getWorkSite(actor) && isWorkSiteEligible(actor, { backHosts: true }));
      const scenery = WORLD.filter((actor) => !hosts.includes(actor));
      const actors = (host: Actor) => [...scenery, host];
      const back = hosts.filter((actor) => getWorkSite(actor)!.depth === 'background').find((actor) => {
        registerLocale(actors(actor), []);
        return findHideSpot(getRowCover(LOCALE, 'background'), boxIn('background'), parkOf(actor), []).kind === 'cover';
      });
      expect(back).toBeDefined();
      const world17 = actors(back!);
      registerLocale(world17, []);
      const park = parkOf(back!);
      const spot = findHideSpot(getRowCover(LOCALE, 'background'), boxIn('background'), park, []);
      // A front-row start in front of a midground silhouette, whose switch point toward the park is a swim away, so r1 is
      // still in the front row after it sets off.
      const midground = getMidgroundSilhouettes(LOCALE);
      const start = midground
        .map((m) => positionForCentre({ x: (m.x0 + m.x1) / 2, y: (m.y0 + m.y1) / 2 }, gem))
        .find((at) => {
          const point = layerSwitchModule.findLayerSwitchPoint(at, park, robotBoxAt(gem, BODY_SCALE), midground);
          return point !== null && distance(point, at) > 20;
        });
      expect(start).toBeDefined();
      registerLocale(world17, [
        recalledAt('r1', start!),
        recalledAt('r2', park, { layer: 'background' }),
      ]);
      startWorkLoop(LOCALE, { now, backHosts: true });
      mount('r1');
      mount('r2');
      lastBarIn('r1', 1e3);
      next('r1');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').layer ?? 'foreground').toBe('foreground'); // still in the front row, swimming to the switch point
      expect(getHeldSpot('r1')).toEqual(spot);

      lastBarIn('r2', 0);
      next('r2');
      expect(getHeldSpot('r2')).not.toEqual(spot);
    });
  });
});

// ========================================
// ROADMAP 107 TASK 18 — THE SLIDE OUT
// ========================================
describe('workLoop — emergeOnBar: the slide out to a first site (roadmap 107 Task 18, spec §1.6)', () => {
  /** Not a round number, so a duration that ignores `seconds` shows. */
  const SECONDS = 2.6;
  const sineOut = (t: number) => Math.sin((t * Math.PI) / 2);
  const parkOf = (actor: Actor) => positionForCentre(siteOf(actor).park, gem);
  /** Where r1 hid: below the world's bottom left, far from every park. */
  const HID_AT: Vec2 = { x: 100, y: 1140 };

  /** The loop's asks for a layer switch point since the spy was made. */
  let switchSpy: MockInstance<typeof layerSwitchModule.findLayerSwitchPoint>;
  const switchCalls = () => switchSpy.mock.calls.length;
  beforeEach(() => {
    switchSpy = vi.spyOn(layerSwitchModule, 'findLayerSwitchPoint');
  });
  afterEach(() => {
    switchSpy.mockRestore();
  });

  /** The world's site hosts, background buildings included. */
  const hosts = () => WORLD.filter((actor) => getWorkSite(actor) && isWorkSiteEligible(actor, { backHosts: true }));
  /** The world's actors that host no site (its cover) and `host`: a world of one site. */
  const oneSite = (host: Actor) => [...WORLD.filter((actor) => !hosts().includes(actor)), host];

  /** A one-site world whose site is in `row` and whose park's spot is cover, that spot not the one from HID_AT. */
  function siteIn(row: Row): { host: Actor; actors: Actor[] } {
    for (const host of hosts()) {
      if ((siteOf(host).depth === 'background') !== (row === 'background')) continue;
      const actors = oneSite(host);
      registerLocale(actors, []);
      const spot = spotFor(row, parkOf(host));
      if (spot.kind === 'cover' && distance(spot.short, spot.hidden) > 1 && distance(spotFor(row, HID_AT).hidden, spot.hidden) > 1) {
        return { host, actors };
      }
    }
    throw new Error(`no ${row} site whose park has cover`);
  }

  /** r1 Undocking and 'offstage' at HID_AT in row `from` (with `over`), beside `others`; the loop running; r1 mounted
   *  hidden (as a mount hides it) with its `.robot__row` at `from`'s scale, unless `body` is false. */
  function offstage(actors: Actor[], { from = 'foreground' as Row, body = true, over = {} as Partial<Robot>, others = [] as Robot[] } = {}) {
    registerLocale(actors, [{ ...robot('r1', { x: 0, y: 0 }, { docking: 'undocking', activity: 'offstage', layer: from, ...over }), position: HID_AT }, ...others]);
    startWorkLoop(LOCALE, { now, backHosts: true });
    if (!body) return {};
    const { el } = mount('r1');
    const row = el.querySelector('svg')!.appendChild(document.createElementNS(SVG_NS, 'g'));
    row.setAttribute('class', 'robot__row');
    gsap.set(row, { scale: from === 'background' ? BACK_LAYER_SCALE : 1, immediateRender: true });
    gsap.set(el, { autoAlpha: 0, immediateRender: true });
    return { el, row };
  }

  /** A front-row site whose park has cover; r1 offstage at HID_AT; the spot from the park. */
  function frontOffstage(options: Parameters<typeof offstage>[1] = {}) {
    const { host, actors } = siteIn('foreground');
    const spot = spotFor('foreground', parkOf(host));
    return { host, actors, spot, ...offstage(actors, options) };
  }

  it("holds the site from the start, writes its job and siteId, 'emerging', and holds the spot from the site's park", () => {
    const { host, spot, el } = frontOffstage();
    expect(isHidden(el!)).toBe(true);
    emergeOnBar('r1', SECONDS);

    expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
    expect(get('r1').siteId).toBe(siteOf(host).id);
    expect(get('r1').job).toBe(siteOf(host).jobs[0]);
    expect(get('r1').activity).toBe('emerging');
    expect(getHeldSpot('r1')).toEqual(spot); // from the park, not from where it hid
  });

  it("a 'world' timeline keyed slide-, of the given seconds: shown at hidden, then hidden → short on sine.out, never faded or scaled on the way", () => {
    const { spot, el } = frontOffstage();
    const deco = decorate('r1');
    emergeOnBar('r1', SECONDS);

    const slide = getTimeline('slide-r1')!;
    expect(slide).toBeDefined();
    expect(getTimelineScope('slide-r1')).toBe('world');
    expect(slide.duration()).toBeCloseTo(SECONDS, 6);
    expect(get('r1').position).toEqual(spot.hidden);
    // Shown where it is covered: at hidden, before the slide has moved it.
    expect(isShown(el!)).toBe(true);
    expect(xy(el!).x).toBeCloseTo(spot.hidden.x, 3);
    expect(xy(el!).y).toBeCloseTo(spot.hidden.y, 3);
    for (const t of [0.25, 0.5, 0.999]) {
      slide.progress(t);
      expect(xy(el!).x).toBeCloseTo(spot.hidden.x + (spot.short.x - spot.hidden.x) * sineOut(t), 2);
      expect(xy(el!).y).toBeCloseTo(spot.hidden.y + (spot.short.y - spot.hidden.y) * sineOut(t), 2);
      expect(isShown(el!)).toBe(true);
      expect(scale(el!)).toBe(1);
      expect(get('r1').activity).toBe('emerging');
      expect(getHeldSpot('r1')).toEqual(spot); // held until the slide ends
    }
    expect(deco).not.toHaveBeenCalled(); // no halo ripple
    expect(getTimeline('station-r1')).toBeUndefined();
  });

  it("still Undocking at its end: it waits at short, the spot let go and the site still held; 'active' then starts the swim to the park at once", () => {
    const { host, spot, el } = frontOffstage();
    emergeOnBar('r1', SECONDS);
    finish('slide-r1');

    expect(get('r1').position).toEqual(spot.short);
    expect(xy(el!).x).toBeCloseTo(spot.short.x, 3);
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(get('r1').activity).toBe('emerging');
    expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
    expect(getTimeline('swim-r1')).toBeUndefined();

    land('r1', 'active', 'active');
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(siteOf(host).id);
    expect(getTimeline('swim-r1')).toBeDefined();
    finish('swim-r1');
    expect(get('r1').position).toEqual(parkOf(host));
    expect(get('r1').activity).toBe('working');
  });

  it("'active' mid-slide: the slide finishes first, then the swim to the park starts at its end", () => {
    const { host, spot } = frontOffstage();
    emergeOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    slide.progress(0.5);
    land('r1', 'active', 'active');

    expect(getTimeline('slide-r1')).toBe(slide);
    expect(slide.reversed()).toBe(false);
    expect(slide.progress()).toBeCloseTo(0.5, 6);
    expect(getTimeline('swim-r1')).toBeUndefined();
    expect(get('r1').activity).toBe('emerging');

    slide.progress(1);
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).toBe(siteOf(host).id);
    expect(getTimeline('swim-r1')).toBeDefined();
    expect(distance(get('r1').position, spot.short)).toBeLessThan(1e-6); // the swim sets off from short
  });

  it("the spot is searched with the other robots' spots taken: one held at the park's spot sends it to another", () => {
    const { host, actors } = siteIn('foreground');
    const spot = spotFor('foreground', parkOf(host));
    offstage(actors, { others: [recalledAt('r2', parkOf(host))] });
    mount('r2');
    lastBarIn('r2', 0);
    next('r2'); // leaves from the park: the park's spot, held
    expect(getHeldSpot('r2')).toEqual(spot);

    const other = spotFor('foreground', parkOf(host), [boxAt(spot.hidden)]);
    expect(distance(other.short, spot.short)).toBeGreaterThan(1);
    emergeOnBar('r1', SECONDS);
    expect(get('r1').siteId).toBe(siteOf(host).id);
    expect(get('r1').position).toEqual(other.hidden); // shown at the other spot
    finish('slide-r1');
    expect(get('r1').position).toEqual(other.short);
  });

  /** The front-row box of the fixture robot placed at `p`. */
  const boxAt = (p: Vec2): Box => {
    const b = boxIn('foreground');
    return { x0: p.x + b.x0, y0: p.y + b.y0, x1: p.x + b.x1, y1: p.y + b.y1 };
  };

  it('no other robot takes the site during the slide', () => {
    const { host } = siteIn('foreground');
    const actors = oneSite(host);
    offstage(actors, { others: [robot('r2', { x: 960, y: 500 }, { activity: 'waiting' })] });
    mount('r2');
    emergeOnBar('r1', SECONDS);
    next('r2');
    expect(get('r2').activity).toBe('waiting');
    expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
  });

  // Roadmap 107 Task 24e (spec §1.6 step 1): a robot coming out holds its job from the slide's start, so the next robot
  // cued on the same tick reads it among the held jobs and the variety rule spreads the group's jobs.
  it("a group cued on one tick spreads its jobs: the second robot takes a job the first does not hold, while one has a free site", () => {
    const { a, c, b, job, other } = sitesForSwitch();
    // a and c host `job`, b `other`; listed in that order, so with rand 0 a free choice draws `job` first.
    const actors = [...WORLD.filter((actor) => !hosts().includes(actor)), a, c, b];
    const hid = (id: string): Robot => ({ ...robot(id, { x: 0, y: 0 }, { docking: 'undocking', activity: 'offstage' }), position: HID_AT });
    registerLocale(actors, [hid('r1'), hid('r2')]);
    startWorkLoop(LOCALE, { now, rand: () => 0, backHosts: true });

    emergeOnBar('r1', SECONDS);
    emergeOnBar('r2', SECONDS);

    expect(get('r1').job).toBe(job);
    expect([siteOf(a).id, siteOf(c).id]).toContain(get('r1').siteId); // `job` still has a free site
    expect(get('r2').job).toBe(other);
    expect(get('r2').siteId).toBe(siteOf(b).id);
  });

  it("a back-row robot coming out to a front site is written to the front row, its row at 1, before it shows", () => {
    const { host, spot, el, row } = frontOffstage({ from: 'background' });
    emergeOnBar('r1', SECONDS);
    expect(get('r1').layer).toBe('foreground');
    expect(Number(gsap.getProperty(row!, 'scaleX'))).toBe(1);
    expect(isShown(el!)).toBe(true);
    expect(getHeldSpot('r1')).toEqual(spot);
    expect(get('r1').siteId).toBe(siteOf(host).id);
  });

  it("a front-row robot coming out to a background site is written to the back row at BACK_LAYER_SCALE, its spot searched in that row", () => {
    const { host, actors } = siteIn('background');
    const spot = spotFor('background', parkOf(host));
    const { row } = offstage(actors, { from: 'foreground' });
    emergeOnBar('r1', SECONDS);
    expect(get('r1').layer).toBe('background');
    expect(Number(gsap.getProperty(row!, 'scaleX'))).toBeCloseTo(BACK_LAYER_SCALE, 6);
    expect(getHeldSpot('r1')).toEqual(spot);
    finish('slide-r1');
    land('r1', 'active', 'active');
    expect(switchCalls()).toBe(0); // already in the site's row: one swim, no switch point
  });

  it('with no mounted body it still takes the given seconds, then waits at short', () => {
    const { host, spot } = frontOffstage({ body: false });
    emergeOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(SECONDS, 6);
    expect(getTimelineScope('slide-r1')).toBe('world');
    expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
    finish('slide-r1');
    expect(get('r1').position).toEqual(spot.short);
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('a second call mid-slide: nothing (the first slide is kept)', () => {
    frontOffstage();
    emergeOnBar('r1', SECONDS);
    const slide = getTimeline('slide-r1')!;
    slide.progress(0.5);
    emergeOnBar('r1', 1.7);
    expect(getTimeline('slide-r1')).toBe(slide);
    expect(slide.duration()).toBeCloseTo(SECONDS, 6);
    expect(slide.progress()).toBeCloseTo(0.5, 6);
  });

  it('a second call once it waits at short: nothing', () => {
    const { spot } = frontOffstage();
    emergeOnBar('r1', SECONDS);
    finish('slide-r1');
    const slide = getTimeline('slide-r1');
    emergeOnBar('r1', 1.7);
    expect(getTimeline('slide-r1')).toBe(slide);
    expect(get('r1').position).toEqual(spot.short);
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it.each([
    ['a Docked robot', { docking: 'docked', activity: 'offstage' }],
    ['an Active robot', { docking: 'active', activity: 'offstage' }],
    ['an Undocking robot in view', { docking: 'undocking', activity: 'waiting' }],
  ] as const)('%s: nothing', (_, over) => {
    const { host, el } = frontOffstage({ over });
    emergeOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(getSiteState(siteOf(host).id)).toBeUndefined();
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(get('r1').activity).toBe(over.activity);
    expect(isHidden(el!)).toBe(true);
  });

  it('no loop running, an unknown robot, or one of another locale: nothing', () => {
    frontOffstage();
    const here = useLocaleStore.getState().locales[LOCALE];
    useLocaleStore.setState({
      locales: {
        ...useLocaleStore.getState().locales,
        elsewhere: { ...here, id: 'elsewhere', robots: [robot('r9', { x: 300, y: 300 }, { docking: 'undocking', activity: 'offstage' })] },
      },
    });
    expect(() => emergeOnBar('nobody', SECONDS)).not.toThrow();
    emergeOnBar('r9', SECONDS);
    expect(getTimeline('slide-r9')).toBeUndefined();
    stopWorkLoop();
    emergeOnBar('r1', SECONDS);
    expect(getTimeline('slide-r1')).toBeUndefined();
    expect(get('r1').activity).toBe('offstage');
  });

  it('stop kills a slide out in flight with the run', () => {
    frontOffstage();
    emergeOnBar('r1', SECONDS);
    getTimeline('slide-r1')!.progress(0.5);
    stopWorkLoop();
    expect(getTimeline('slide-r1')).toBeUndefined();
  });

  it("a slide out, an 'active' mid-slide, its end and the swim to work touch no AudioEngine function (Strict Separation)", () => {
    const spies = Object.entries(AudioEngine)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
    expect(spies.length).toBeGreaterThan(10);
    frontOffstage();
    emergeOnBar('r1', SECONDS);
    getTimeline('slide-r1')!.progress(0.5);
    land('r1', 'active', 'active');
    finish('slide-r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('working');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });

  describe('with no ready site (roadmap 107 Task 19, spec §1.6 step 1, §7.2 Q4)', () => {
    const rowOf = (host: Actor): Row => (siteOf(host).depth === 'background' ? 'background' : 'foreground');

    /** A one-site world whose site is in `row` (its park's spot cover, not the one from HID_AT) and resting: r2, with no
     *  body and in the site's row (one swim, no switch point), has swum to it, worked it and let it go. r1 offstage at
     *  HID_AT. */
    function resting(row: Row = 'foreground', options: Parameters<typeof offstage>[1] = {}) {
      const { host, actors } = siteIn(row);
      const park = siteOf(host).park;
      const parts = offstage(actors, { ...options, others: [robot('r2', { x: park.x + 40, y: park.y }, { activity: 'waiting', layer: row })] });
      next('r2');
      finish('swim-r2');
      finish('work-r2');
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
      expect(getSiteState(siteOf(host).id)!.readyAt).toBeGreaterThan(clock); // resting: not ready
      return { host, spot: spotFor(row, parkOf(host)), ...parts };
    }

    it("slides out beside the site's park, in its row: the spot from the park held, 'emerging', no site held and no job written", () => {
      const { host, spot, el } = resting();
      const job = get('r1').job;
      emergeOnBar('r1', SECONDS);

      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').siteId).toBeUndefined();
      expect(get('r1').job).toBe(job);
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
      expect(getHeldSpot('r1')).toEqual(spot); // from the park, not from where it hid
      expect(get('r1').position).toEqual(spot.hidden);
      expect(get('r1').layer).toBe('foreground');
      expect(isShown(el!)).toBe(true);
      const slide = getTimeline('slide-r1')!;
      expect(slide.duration()).toBeCloseTo(SECONDS, 6);
      slide.progress(0.5);
      expect(xy(el!).x).toBeCloseTo(spot.hidden.x + (spot.short.x - spot.hidden.x) * sineOut(0.5), 2);
    });

    it("a front-row robot toward a resting background site comes out in the back row at BACK_LAYER_SCALE", () => {
      const { spot, row } = resting('background');
      emergeOnBar('r1', SECONDS);
      expect(get('r1').layer).toBe('background');
      expect(Number(gsap.getProperty(row!, 'scaleX'))).toBeCloseTo(BACK_LAYER_SCALE, 6);
      expect(getHeldSpot('r1')).toEqual(spot);
      expect(get('r1').position).toEqual(spot.hidden);
    });

    it("still Undocking at its end it waits at short; 'active' then swims it to the park, holding nothing, and it waits there while the site rests", () => {
      const { host, spot } = resting();
      emergeOnBar('r1', SECONDS);
      finish('slide-r1');
      expect(get('r1').position).toEqual(spot.short);
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('swim-r1')).toBeUndefined();

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBeUndefined();
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
      expect(getTimeline('swim-r1')).toBeDefined();
      finish('swim-r1');

      expect(get('r1').position).toEqual(parkOf(host));
      expect(get('r1').activity).toBe('waiting');
      expect(getTimeline('bob-wait-r1')).toBeDefined();
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
    });

    it('the site come ready by its arrival: it takes it there', () => {
      const { host } = resting();
      emergeOnBar('r1', SECONDS);
      finish('slide-r1');
      land('r1', 'active', 'active');
      clock += 10_000; // the rest is over
      finish('swim-r1');

      expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
      expect(get('r1').siteId).toBe(siteOf(host).id);
      expect(get('r1').job).toBe(siteOf(host).jobs[0]);
    });

    it("'active' mid-slide: the slide finishes, then the swim to the park sets off from short", () => {
      const { host, spot } = resting();
      emergeOnBar('r1', SECONDS);
      const slide = getTimeline('slide-r1')!;
      slide.progress(0.5);
      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('swim-r1')).toBeUndefined();

      slide.progress(1);
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBeUndefined();
      expect(distance(get('r1').position, spot.short)).toBeLessThan(1e-6);
      finish('swim-r1');
      expect(get('r1').position).toEqual(parkOf(host));
    });

    it('of several sites, every one held, it comes out toward the one whose park is nearest where it hid (not the first), holding neither', () => {
      const pairs: [Actor, Actor][] = [];
      for (const a of hosts()) for (const b of hosts()) if (a !== b) pairs.push([a, b]);
      const found = pairs.find(([far, near]) => {
        if (distance(parkOf(near), HID_AT) >= distance(parkOf(far), HID_AT) - 1) return false;
        registerLocale(oneSite(far).concat(near), []);
        const nearSpot = spotFor(rowOf(near), parkOf(near));
        const farSpot = spotFor(rowOf(far), parkOf(far));
        return nearSpot.kind === 'cover' && distance(nearSpot.hidden, farSpot.hidden) > 1
          && distance(nearSpot.hidden, spotFor('foreground', HID_AT).hidden) > 1;
      });
      if (!found) throw new Error('no two sites whose parks give different spots');
      const [far, near] = found;
      const actors = oneSite(far).concat(near); // the farther site first
      offstage(actors, { others: [robot('r2', { x: 960, y: 500 }, { activity: 'waiting' }), robot('r3', { x: 960, y: 500 }, { activity: 'waiting' })] });
      next('r2');
      next('r3');
      const holders = [siteOf(far), siteOf(near)].map((s) => getSiteState(s.id)?.heldBy).sort();
      expect(holders).toEqual(['r2', 'r3']);

      emergeOnBar('r1', SECONDS);
      const spot = spotFor(rowOf(near), parkOf(near));
      expect(getHeldSpot('r1')).toEqual(spot);
      expect(get('r1').position).toEqual(spot.hidden);
      expect(get('r1').layer).toBe(rowOf(near));
      expect([siteOf(far), siteOf(near)].map((s) => getSiteState(s.id)?.heldBy).sort()).toEqual(['r2', 'r3']);
    });

    it("re-mounted mid-slide toward a resting site: Undocking, it holds in view where the slide was cut, 'emerging'; Active, it works the site come ready (Tasks 23, 23a)", () => {
      const { host, el } = resting();
      emergeOnBar('r1', SECONDS);
      getTimeline('slide-r1')!.progress(0.5);
      const cut = xy(el!);
      onRobotMounted(LOCALE, 'r1'); // a real re-mount: adopted
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(isShown(el!)).toBe(true);
      expect(get('r1').activity).toBe('emerging');
      expect(xy(el!)).toEqual(cut);
      expect(getTimeline('swim-r1')).toBeUndefined();

      clock += 10_000; // the rest is over
      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
      expect(get('r1').siteId).toBe(siteOf(host).id);
    });

    it("re-mounted mid-slide with no ready site, it holds in view; 'active' sends it to the nearest site's park, holding nothing, and it waits there while the site rests (Task 23a)", () => {
      const { host } = resting();
      emergeOnBar('r1', SECONDS);
      getTimeline('slide-r1')!.progress(0.5);
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').activity).toBe('emerging');

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBeUndefined();
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
      expect(getTimeline('swim-r1')).toBeDefined();
      finish('swim-r1');
      expect(get('r1').position).toEqual(parkOf(host));
      expect(get('r1').activity).toBe('waiting');
    });

    it("a world with no site at all: nothing (it stays 'offstage', hidden)", () => {
      const { el } = offstage(WORLD.filter((actor) => !hosts().includes(actor)));
      emergeOnBar('r1', SECONDS);
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(get('r1').activity).toBe('offstage');
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(isHidden(el!)).toBe(true);
    });

    it('the slide out, its end, the swim to the park and the wait there touch no AudioEngine function (Strict Separation)', () => {
      resting();
      const spies = Object.entries(AudioEngine)
        .filter(([, v]) => typeof v === 'function')
        .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
      emergeOnBar('r1', SECONDS);
      finish('slide-r1');
      land('r1', 'active', 'active');
      finish('swim-r1');
      expect(get('r1').activity).toBe('waiting');
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      for (const spy of spies) spy.mockRestore();
    });
  });

  describe("adopted mid-slide out: Undocking, it holds in view until 'active' (roadmap 107 Task 23a, spec §1.6 Adopt, ruled 2026-12-25)", () => {
    /** The timelines keyed to r1. */
    const legsOfR1 = () => [...timelineMap.keys()].filter((key) => key.endsWith('-r1'));

    it("re-mounted halfway: shown where the slide was cut, 'emerging', no leg, and no site, spot or job's site held; nothing moves it, however long it waits", () => {
      const { host, el } = frontOffstage();
      emergeOnBar('r1', SECONDS);
      getTimeline('slide-r1')!.progress(0.5);
      const cut = xy(el!);
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el!)).toBe(true);
      expect(xy(el!)).toEqual(cut);
      expect(distance(get('r1').position, cut)).toBeLessThan(1e-6); // written where it stands (settled)
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').siteId).toBeUndefined();
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(legsOfR1()).toEqual([]);

      clock += 60_000;
      emergeOnBar('r1', SECONDS); // a later tick's cue: not 'offstage', so nothing
      expect(legsOfR1()).toEqual([]);
      expect(xy(el!)).toEqual(cut);
      expect(get('r1').activity).toBe('emerging');
    });

    it("then 'active': it decides from where it is and swims to the ready site, holding it, and works", () => {
      const { host, el } = frontOffstage();
      emergeOnBar('r1', SECONDS);
      getTimeline('slide-r1')!.progress(0.5);
      const cut = xy(el!);
      onRobotMounted(LOCALE, 'r1');

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(siteOf(host).id);
      expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
      const swim = getTimeline('swim-r1')!;
      swim.progress(0);
      expect(distance(xy(el!), cut)).toBeLessThan(1e-6); // sets off from where it held
      finish('swim-r1');
      expect(get('r1').position).toEqual(parkOf(host));
      expect(get('r1').activity).toBe('working');
    });

    it("a Docked 'emerging' robot at adopt still leaves, from where it is (adopt's branch for an 'emerging' robot that is not Undocking)", () => {
      const { el } = frontOffstage();
      emergeOnBar('r1', SECONDS);
      getTimeline('slide-r1')!.progress(0.5);
      const cut = xy(el!);
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'docked' });
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el!)).toBe(true);
      expect(get('r1').activity).toMatch(/^(leaving|hiding)$/);
      expect(getHeldSpot('r1')).toEqual(spotFor('foreground', cut));
    });
  });

  describe("the missed cue: 'active' finds it 'offstage' (roadmap 107 Task 21, spec §1.6, §7.1 A14)", () => {
    /** Half a bar at `bpm`: eight sixteenths. */
    const halfBar = (bpm: number) => (8 * 60) / bpm / 4;

    it("'active' on an 'offstage' robot: shown at hidden, its first site held, a slide of half a bar hidden → short on sine.out, then the swim to its site and work", () => {
      const { host, spot, el } = frontOffstage();
      const deco = decorate('r1');
      land('r1', 'active', 'active');

      const slide = getTimeline('slide-r1')!;
      expect(slide).toBeDefined();
      expect(getTimelineScope('slide-r1')).toBe('world');
      expect(slide.duration()).toBeCloseTo(halfBar(BPM), 6);
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').position).toEqual(spot.hidden);
      expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
      expect(get('r1').siteId).toBe(siteOf(host).id);
      expect(isShown(el!)).toBe(true); // not left hidden
      expect(xy(el!).x).toBeCloseTo(spot.hidden.x, 3);
      slide.progress(0.5);
      expect(xy(el!).x).toBeCloseTo(spot.hidden.x + (spot.short.x - spot.hidden.x) * sineOut(0.5), 2);
      expect(xy(el!).y).toBeCloseTo(spot.hidden.y + (spot.short.y - spot.hidden.y) * sineOut(0.5), 2);
      expect(getTimeline('swim-r1')).toBeUndefined(); // not to work until the slide ends

      slide.progress(1);
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(get('r1').activity).toBe('transit');
      expect(distance(get('r1').position, spot.short)).toBeLessThan(1e-6);
      finish('swim-r1');
      expect(get('r1').position).toEqual(parkOf(host));
      expect(get('r1').activity).toBe('working');
      // No station arc and no halo ripple on the way.
      expect(getTimeline('station-r1')).toBeUndefined();
      expect(deco).not.toHaveBeenCalled();
    });

    it.each([60, 73, 200])('at %s BPM the slide is half a bar at that tempo', (bpm) => {
      frontOffstage();
      useAudioStore.setState({ bpm }); // the live tempo, read at the seam, not at the loop's start
      land('r1', 'active', 'active');
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(halfBar(bpm), 6);
    });

    it("next() on an Active 'offstage' robot: the same half-bar slide out, no station arc", () => {
      const { host, spot } = frontOffstage({ over: { docking: 'active' } });
      next('r1');
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(halfBar(BPM), 6);
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').position).toEqual(spot.hidden);
      expect(getTimeline('station-r1')).toBeUndefined();
      finish('slide-r1');
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(siteOf(host).id);
    });

    it("next() on an Undocking 'offstage' robot: nothing (the cue tick's slide out is its own)", () => {
      const { el } = frontOffstage();
      next('r1');
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(get('r1').activity).toBe('offstage');
      expect(isHidden(el!)).toBe(true);
    });

    it("with no ready site: half a bar out toward the nearest site's park, then the swim there, holding nothing", () => {
      const { host, actors } = siteIn('foreground');
      const park = siteOf(host).park;
      offstage(actors, { others: [robot('r2', { x: park.x + 40, y: park.y }, { activity: 'waiting', layer: 'foreground' })] });
      next('r2'); // r2 takes the one site
      expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r2');

      land('r1', 'active', 'active');
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(halfBar(BPM), 6);
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').siteId).toBeUndefined();
      finish('slide-r1');
      expect(get('r1').activity).toBe('transit');
      expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r2');
    });

    it("an 'active' mid-slide out from the cue tick is not a missed cue: the slide keeps its seconds", () => {
      frontOffstage();
      emergeOnBar('r1', SECONDS);
      const slide = getTimeline('slide-r1')!;
      land('r1', 'active', 'active');
      expect(getTimeline('slide-r1')).toBe(slide);
      expect(slide.duration()).toBeCloseTo(SECONDS, 6);
    });

    it('the missed cue, its slide and the swim to work touch no AudioEngine function (Strict Separation)', () => {
      frontOffstage();
      const spies = Object.entries(AudioEngine)
        .filter(([, v]) => typeof v === 'function')
        .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
      land('r1', 'active', 'active');
      finish('slide-r1');
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      for (const spy of spies) spy.mockRestore();
    });
  });
});

// ========================================
// ROADMAP 107 TASK 24i — GOING HOME
// ========================================
describe('workLoop — goHome: finish, pause, power down, swim off (roadmap 107 Task 24i, spec §1.13 step 3)', () => {
  const placed = (box: Box, p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });
  const dockedAt = (id: string, position: Vec2, over: Partial<Robot> = {}) =>
    ({ ...robot(id, { x: 0, y: 0 }, { docking: 'docked', activity: 'waiting', ...over }), position });

  /** A spy power handle, registered for `id` as the world body registers its own (usePowerMotion). */
  function powerOf(id: string) {
    const power = { down: vi.fn(), up: vi.fn(), set: vi.fn() };
    registerPowerHandle(id, power);
    return power;
  }

  /** r1 spawned at a site's park in the whole world, working it, then Docked: it is due to go home. */
  function dockedAtWork() {
    const { actor, site } = singleJob()[0];
    registerLocale(WORLD, [robot('r1', site.park, { activity: 'transit', siteId: actor.id, job: site.jobs[0] })]);
    const m = mount('r1');
    const power = powerOf('r1');
    startWorkLoop(LOCALE, { now, backHosts: false });
    if (get('r1').activity === 'transit') finish('swim-r1');
    expect(get('r1').activity).toBe('working');
    land('r1', 'docked', 'docked');
    return { ...m, power, siteId: actor.id };
  }

  /** r1 Active, half-way through its swim to a site from a start whose spot is cover, then Docked. */
  function dockedInTransit() {
    registerLocale(WORLD, []);
    const from = startFor('foreground', 'cover');
    const [m] = world([{ ...robot('r1', { x: 0, y: 0 }, { activity: 'waiting' }), position: from }]);
    const power = powerOf('r1');
    next('r1');
    expect(get('r1').activity).toBe('transit');
    const siteId = get('r1').siteId!;
    getTimeline('swim-r1')!.progress(0.5);
    land('r1', 'docked', 'docked');
    return { ...m, power, siteId, from };
  }

  /** The pause and the power-down, run to their ends: the robot is swimming off. */
  function throughPowerDown(id: string) {
    finish(`home-${id}`);
    finish(`home-${id}`);
    expect(get(id).activity).toBe('leaving');
  }

  describe('stops taking work', () => {
    it("a working robot is 'working' until its job ends, then 'powering-down'", () => {
      const { control } = dockedAtWork();
      goHome('r1', 0, 0.5);
      expect(get('r1').activity).toBe('working');
      expect(getTimeline('work-r1')).toBeDefined();
      expect(getTimeline('home-r1')).toBeUndefined();
      finish('work-r1');
      expect(get('r1').activity).toBe('powering-down');
      expect(control.unlock).toHaveBeenCalled(); // its orbiters flew home with the job's end
      expect(getTimeline('home-r1')).toBeDefined();
    });

    it('a working robot releases its site with the usual cooldown: it worked there', () => {
      const { siteId } = dockedAtWork();
      goHome('r1', 0, 0.5);
      finish('work-r1');
      expect(getSiteState(siteId)).toEqual({ heldBy: undefined, readyAt: clock + siteCooldown(SITES.length) });
      expect(get('r1').siteId).toBeUndefined();
    });

    it('a robot in transit stops where its body is and releases its site with no cooldown', () => {
      const { el, siteId, from } = dockedInTransit();
      const at = xy(el);
      goHome('r1', 3, 0.5);
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(get('r1').activity).toBe('powering-down');
      expect(getSiteState(siteId)).toEqual({ heldBy: undefined, readyAt: clock });
      expect(get('r1').siteId).toBeUndefined();
      expect(distance(get('r1').position, at)).toBeLessThan(0.01); // where the body stood, not the park
      expect(get('r1').position).not.toEqual(from);
    });

    it('a robot in transit never starts its job', () => {
      dockedInTransit();
      goHome('r1', 0, 0.25);
      finish('home-r1');
      finish('home-r1');
      expect(getTimeline('work-r1')).toBeUndefined();
      finish('swim-r1');
      expect(get('r1').activity).toBe('offstage');
      expect(getTimeline('work-r1')).toBeUndefined();
    });

    it('a bobbing robot drops the bob at once', () => {
      registerLocale([], [robot('r1', { x: 400, y: 400 })]); // no site anywhere: it bobs
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      expect(get('r1').activity).toBe('waiting');
      getTimeline('bob-wait-r1')!.progress(0.25);
      land('r1', 'docked', 'docked');
      goHome('r1', 1, 0);
      expect(getTimeline('bob-wait-r1')).toBeUndefined();
      expect(get('r1').activity).toBe('powering-down');
    });
  });

  describe('pauses', () => {
    it('a robot not working waits `seconds` then `pause` more, lit', () => {
      const { power } = dockedInTransit();
      goHome('r1', 3, 0.7);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(3.7, 6);
      getTimeline('home-r1')!.progress(0.99);
      expect(power.down).not.toHaveBeenCalled();
    });

    it("the pause runs from `seconds` when the job ends first", () => {
      dockedAtWork();
      goHome('r1', 50, 0.7);
      clock += 10; // the job ends 10 s on, 40 s before the bar line is heard
      finish('work-r1');
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(40.7, 6);
    });

    it("the pause runs from the job's end when it ends after `seconds`", () => {
      dockedAtWork();
      goHome('r1', 2, 0.7);
      clock += 10;
      finish('work-r1');
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(0.7, 6);
    });

    it('a negative `seconds` counts as none', () => {
      dockedInTransit();
      goHome('r1', -4, 0.7);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(0.7, 6);
    });

    it('with nothing to wait it powers down at once', () => {
      const { power } = dockedInTransit();
      goHome('r1', 0, 0);
      expect(get('r1').activity).toBe('powering-down');
      expect(power.down).toHaveBeenCalledTimes(1);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(POWER_DOWN_SECONDS, 6);
    });
  });

  describe('powers down', () => {
    it("calls the power handle's down once, over POWER_DOWN_SECONDS, before the swim", () => {
      const { power } = dockedInTransit();
      goHome('r1', 1, 0.5);
      expect(power.down).not.toHaveBeenCalled();
      finish('home-r1');
      expect(power.down).toHaveBeenCalledTimes(1);
      expect(power.down).toHaveBeenCalledWith(POWER_DOWN_SECONDS);
      expect(get('r1').activity).toBe('powering-down');
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(POWER_DOWN_SECONDS, 6);
      finish('home-r1');
      expect(get('r1').activity).toBe('leaving');
      expect(getTimeline('swim-r1')).toBeDefined();
      finish('swim-r1');
      expect(power.down).toHaveBeenCalledTimes(1);
      expect(power.up).not.toHaveBeenCalled();
      expect(power.set).not.toHaveBeenCalled();
    });
  });

  describe('swims off', () => {
    it("swims once straight to findHideSpot's hidden in its own row, with no stop at short, and ends 'offstage'", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const expected = spotFor('foreground', from);
      expect(distance(expected.short, expected.hidden)).toBeGreaterThan(1);
      const [{ el }] = world([dockedAt('r1', from)]);
      const switchSpy = vi.spyOn(layerSwitchModule, 'findLayerSwitchPoint');
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(expected.hidden, from) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1').activity).toBe('offstage');
      expect(get('r1').position).toEqual(expected.hidden);
      expect(get('r1').layer ?? 'foreground').toBe('foreground');
      expect(xy(el)).toEqual(expected.hidden);
      expect(switchSpy).not.toHaveBeenCalled();
      switchSpy.mockRestore();
    });

    it("a back-row robot searches its own row's cover and stays in the back row", () => {
      registerLocale(WORLD, []);
      const from = startFor('background', 'cover');
      const expected = spotFor('background', from);
      world([dockedAt('r1', from, { layer: 'background' })]);
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      finish('swim-r1');
      expect(get('r1').position).toEqual(expected.hidden);
      expect(get('r1').layer).toBe('background');
    });

    it("the spot is held from the swim's start until 'offstage', so a second robot going home gets another", () => {
      registerLocale(WORLD, []);
      const heldAt = (p: Vec2) => placed(boxIn('foreground'), spotFor('foreground', p).hidden);
      const from = startFor('foreground', 'cover', (p) => spotFor('foreground', p, [heldAt(p)]).kind === 'cover');
      const first = spotFor('foreground', from);
      world([dockedAt('r1', from), dockedAt('r2', from)]);
      goHome('r1', 0, 0.25);
      goHome('r2', 0, 0.25);
      expect(getHeldSpot('r1')).toBeUndefined(); // nothing searched before the swim
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toEqual(first);
      throughPowerDown('r2');
      const second = spotFor('foreground', from, [heldAt(from)]);
      expect(getHeldSpot('r2')).toEqual(second);
      expect(second.hidden).not.toEqual(first.hidden);
      finish('swim-r1');
      expect(getHeldSpot('r1')).toBeUndefined(); // let go at 'offstage'
      finish('swim-r2');
      expect(get('r2').position).toEqual(second.hidden);
    });

    it('the end sets autoAlpha 0 at hidden and writes offstage', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'edge');
      const expected = spotFor('foreground', from);
      const [{ el }] = world([dockedAt('r1', from)]);
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      expect(isShown(el)).toBe(true);
      finish('swim-r1');
      expect(isHidden(el)).toBe(true);
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: expected.hidden });
    });

    it('headless, each step is timed: the pause, the power-down and the swim', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const expected = spotFor('foreground', from);
      world([dockedAt('r1', from)], { body: false });
      goHome('r1', 1, 0.5);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(1.5, 6);
      finish('home-r1');
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(POWER_DOWN_SECONDS, 6);
      finish('home-r1');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(expected.hidden, from) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: expected.hidden });
    });
  });

  describe('no-ops', () => {
    it.each(['active', 'recalled', 'undocking'] as const)('a %s robot', (docking) => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([dockedAt('r1', from, { docking })], { due: false });
      goHome('r1', 0, 0);
      expect(get('r1').activity).toBe('waiting');
      expect(getTimeline('home-r1')).toBeUndefined();
    });

    it("a Docked 'offstage' robot", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([dockedAt('r1', from, { activity: 'offstage' })]);
      goHome('r1', 0, 0);
      expect(get('r1').activity).toBe('offstage');
      expect(getTimeline('home-r1')).toBeUndefined();
    });

    it('a robot already going home: the first call stands, at every step', () => {
      const { power } = dockedAtWork();
      goHome('r1', 0, 0.5);
      goHome('r1', 30, 0); // finishing its job
      finish('work-r1');
      const pause = getTimeline('home-r1')!;
      expect(pause.duration()).toBeCloseTo(0.5, 6);
      goHome('r1', 30, 0); // pausing
      expect(getTimeline('home-r1')).toBe(pause);
      finish('home-r1');
      goHome('r1', 30, 0); // powering down
      finish('home-r1');
      goHome('r1', 30, 0); // swimming off
      expect(get('r1').activity).toBe('leaving');
      expect(getTimeline('home-r1')).toBeUndefined();
      expect(power.down).toHaveBeenCalledTimes(1);
    });

    it('with no loop running, or for a robot not in the roster', () => {
      registerLocale(WORLD, [dockedAt('r1', { x: 400, y: 400 })]);
      expect(() => goHome('r1', 0, 0)).not.toThrow();
      expect(getTimeline('home-r1')).toBeUndefined();
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(() => goHome('nobody', 0, 0)).not.toThrow();
    });
  });

  describe('the run', () => {
    it('stopWorkLoop kills the pause and the swim, and clears the spot', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([dockedAt('r1', from), dockedAt('r2', from)]);
      goHome('r1', 0, 0.25);
      goHome('r2', 5, 0);
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toBeDefined();
      stopWorkLoop();
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(getTimeline('home-r2')).toBeUndefined();
      expect(getHeldSpot('r1')).toBeUndefined();
    });

    it('a restarted run, or an adopt, starts afresh: going home is not carried over', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([dockedAt('r1', from)]);
      const power = powerOf('r1');
      goHome('r1', 5, 0);
      stopWorkLoop();
      clearRefs(); // a mounted robot would be adopted on the restart
      startWorkLoop(LOCALE, { now, backHosts: false });
      goHome('r1', 1, 0);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(1, 6);

      mount('r1');
      onRobotMounted(LOCALE, 'r1'); // adopt drops the leg in flight and the going home with it
      expect(getTimeline('home-r1')).toBeUndefined();
      killAllTimelines();
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { activity: 'waiting' });
      goHome('r1', 2, 0);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(2, 6);
      finish('home-r1');
      expect(power.down).toHaveBeenCalledTimes(1);
    });

    it('a going home from work to offstage touches no AudioEngine function (Strict Separation)', () => {
      const spies = Object.entries(AudioEngine)
        .filter(([, v]) => typeof v === 'function')
        .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
      expect(spies.length).toBeGreaterThan(10);
      dockedAtWork();
      goHome('r1', 1, 0.5);
      finish('work-r1');
      throughPowerDown('r1');
      finish('swim-r1');
      expect(get('r1').activity).toBe('offstage');
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      for (const spy of spies) spy.mockRestore();
    });
  });
});
