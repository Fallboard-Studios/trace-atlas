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
  emergeOnBar,
  getHeldSpot,
  goHome,
  goingHome,
} from './workLoop';
import { siteCooldown } from './siteChoice';
import { bandSpot, slideRest, stopOff, type LeaveTo } from './siteAndSpot';
import { placeDistrict } from './districts';
import { isWorkSiteEligible } from './jobHosts';
import { getWorkSite, type WorkSite } from './workSites';
import { getMidgroundSilhouettes } from './midgroundSilhouettes';
import { findHideSpot, getRowCover, nearestExit } from './cover';
import {
  getTimeline, getTimelineScope, killAllTimelines, timelineMap,
} from '../animation/timelineMap';
import {
  registerOrbiterWork, registerPowerHandle, clearRobotMotionRegistry,
} from '../animation/robotMotionRegistry';
import * as buildJobTimelineModule from '../animation/jobMoves/buildJobTimeline';
import * as decorTierModule from '../animation/jobMoves/decor/decorTier';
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
  AUDIO_LOAD_PRESETS, BACK_HOSTS_ENABLED, BACK_LAYER_SCALE, BOB_PX, LAYER_DISSOLVE_SECONDS, POWER_DOWN_SECONDS,
  POWER_UP_SECONDS, SWIM_SPEED, WAIT_RETRY_SECONDS, WORLD_WIDTH,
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

  // Roadmap 107 Task 24t (spec §1.6 step 1, §1.13): a Recalled robot works on as an Active one, and a Docked one
  // finishes its job before it powers down; the job each is doing is held, so a switch draws the other.
  it('a switch prefers a job a Recalled robot is not working', () => {
    const { a, b, c, job, other } = sitesForSwitch();
    registerLocale([a, c, b], [robot('r1', { x: 900, y: 300 }), robot('r2', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, rand: () => 0, backHosts: false });
    mount('r1');
    mount('r2');
    next('r2');
    finish('swim-r2');
    useLocaleStore.getState().updateRobot(LOCALE, 'r2', { docking: 'recalled' });
    expect(get('r2')).toMatchObject({ activity: 'working', job });
    next('r1');
    expect(get('r1').job).toBe(other);
    expect(get('r1').siteId).toBe(b.id);
  });

  it('a switch prefers a job a Docked robot going home is finishing', () => {
    const { a, b, c, job, other } = sitesForSwitch();
    registerLocale([a, c, b], [robot('r1', { x: 900, y: 300 }), robot('r2', siteOf(a).park)]);
    startWorkLoop(LOCALE, { now, rand: () => 0, backHosts: false });
    mount('r1');
    mount('r2');
    next('r2');
    finish('swim-r2');
    useLocaleStore.getState().updateRobot(LOCALE, 'r2', { docking: 'docked' });
    goHome('r2', 1, 0);
    expect(goingHome('r2')).toBe(true);
    expect(get('r2')).toMatchObject({ activity: 'working', job });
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
    finish('work-r1');
    expect(control.unlock).toHaveBeenCalledTimes(1);
    expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: 100 + siteCooldown(1) });
    expect(get('r1').siteId).toBeUndefined();
    // Recalled changes nothing the loop does (roadmap 107 Task 24j, spec §1.13): with its one site resting, it waits as
    // an Active robot would.
    expect(get('r1').activity).toBe('waiting');
    expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
  });

  it('an offstage robot that is not Active is left alone by next()', () => {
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
// TASK 23 — RECALL AND MOUNTS
// ========================================
/** An offstage robot's left-behind position, mid-world. Any point does: no case here hangs on it (checked at 1300, 500).
 *  (It stands where the fixture world's first station port was with site `a` registered.) */
const OFFSTAGE: Vec2 = { x: 814, y: 277 };
const setRobots = (robots: Robot[]) => useLocaleStore.getState().setLocaleData(LOCALE, { robots });
const robots = () => useLocaleStore.getState().getLocaleById(LOCALE)!.robots;
const xy = (el: Element) => ({ x: Number(gsap.getProperty(el, 'x')), y: Number(gsap.getProperty(el, 'y')) });
const opacity = (el: Element) => Number(gsap.getProperty(el, 'opacity'));
const scale = (el: Element) => Number(gsap.getProperty(el, 'scaleX'));
const isHidden = (el: HTMLElement | SVGElement) => el.style.visibility === 'hidden' && opacity(el) === 0;
const isShown = (el: HTMLElement | SVGElement) => el.style.visibility !== 'hidden' && opacity(el) === 1;
const distance = (p: Vec2, q: Vec2) => Math.hypot(p.x - q.x, p.y - q.y);

// Roadmap 107: a robot leaves for a spot behind cover or past the edge (cover.ts), not a station.
type Row = 'foreground' | 'background';
const BODY_SCALE = calculateBodyScale([2, 4], bodyShapeFromAdsr({ attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.6 }).scale);
/** The fixture robot's drawn box relative to its position, at `row`'s scale, as the loop reads it. */
const boxIn = (row: Row) => robotBoxAt(gem, BODY_SCALE * (row === 'background' ? BACK_LAYER_SCALE : 1));
/** The spot findHideSpot gives a robot at `position` in `row`, with `taken` held. */
const spotFor = (row: Row, position: Vec2, taken: Box[] = []) => findHideSpot(getRowCover(LOCALE, row), boxIn(row), position, taken);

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

/** The lifecycle tick's write, then its seam call — the order robotSystems.ts uses. */
function land(id: string, docking: DockingState, to: 'recalled' | 'active' | 'docked') {
  useLocaleStore.getState().updateRobot(LOCALE, id, { docking });
  onLifecycleChange(LOCALE, id, to);
}

/** A recall: the lifecycle tick's write and its seam call. */
function recall(id: string) {
  land(id, 'recalled', 'recalled');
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

describe('workLoop — recall and mounts (Phase 43 Task 23, spec §1.6/§1.7)', () => {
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

    it("an adopted Active 'emerging' robot is shown at its position and decides: to a site, with no arc", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 300, y: 300 }, { activity: 'emerging' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      gsap.set(el, { autoAlpha: 0, immediateRender: true });
      const at = get('r1').position;
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el)).toBe(true);
      expect(xy(el).x).toBeCloseTo(at.x, 3);
      expect(xy(el).y).toBeCloseTo(at.y, 3);
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(a.id);
    });

    it('an adopted Recalled robot in view decides as an Active one: to a site, shown, no spot held (roadmap 107 Task 24j)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 300, y: 300 }, { docking: 'recalled', activity: 'waiting' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      gsap.set(el, { autoAlpha: 0, immediateRender: true });
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el)).toBe(true);
      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(a.id);
      expect(getHeldSpot('r1')).toBeUndefined();
    });

    it('a Docked robot still in view at a re-mount takes no leave of its own: shown in its own row, no spot held; going home is the cue tick\'s (roadmap 107 Task 24j)', () => {
      registerLocale(WORLD, []);
      const from = startFor('background', 'cover');
      setRobots([{ ...robot('r1', { x: 0, y: 0 }, { docking: 'docked', activity: 'transit', layer: 'background' }), position: from }]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { el } = mount('r1');
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el)).toBe(true);
      expect(get('r1').activity).not.toBe('leaving');
      expect(get('r1').layer).toBe('background');
      expect(getHeldSpot('r1')).toBeUndefined();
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
    it('while working: the job completes and the site rests, then it decides as an Active robot would (roadmap 107 Task 24j)', () => {
      const { a } = workingAtA();
      const job = getTimeline('work-r1');
      recall('r1');
      expect(get('r1').activity).toBe('working');
      expect(getTimeline('work-r1')).toBe(job);

      clock = 140;
      finish('work-r1');
      expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: 140 + siteCooldown(1) });
      expect(get('r1').siteId).toBeUndefined();
      expect(get('r1').activity).toBe('waiting'); // its one site resting
      expect(getHeldSpot('r1')).toBeUndefined();
    });

    it('in transit: it swims on and works the job, the site resting as after any job (roadmap 107 Task 24j)', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], [robot('r1', { x: 200, y: 200 })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      next('r1');
      const swim = getTimeline('swim-r1')!;
      swim.progress(0.5);

      land('r1', 'recalled', 'recalled');
      expect(getTimeline('swim-r1')).toBe(swim);
      expect(get('r1').activity).toBe('transit');
      expect(getSiteState(a.id)!.heldBy).toBe('r1');
      swim.progress(1);
      expect(get('r1').activity).toBe('working');
      finish('work-r1');
      expect(getSiteState(a.id)).toEqual({ heldBy: undefined, readyAt: clock + siteCooldown(1) });
      expect(get('r1').activity).toBe('waiting'); // its one site resting
    });

    it('while waiting: the bob finishes, then it decides as an Active robot would (roadmap 107 Task 24j)', () => {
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
      // r1 still holds a, the only site: another bob, a fresh one, with no spot held.
      expect(get('r2').activity).toBe('waiting');
      expect(getTimeline('bob-wait-r2')).not.toBe(bob);
      expect(getHeldSpot('r2')).toBeUndefined();
    });

  });

  describe('coming out from offstage', () => {
    it("'active' while offstage: the missed cue's slide out, no station arc (roadmap 107 Task 21)", () => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      setRobots([robot('r1', OFFSTAGE, { docking: 'undocking', activity: 'offstage' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      mount('r1');
      onRobotMounted(LOCALE, 'r1');
      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo((8 * 60) / BPM / 4, 6);
      expect(getTimeline('station-r1')).toBeUndefined();
    });

    it('next() leaves a robot going home alone; the step in flight decides (roadmap 107 Task 24j)', () => {
      workingAtA();
      land('r1', 'docked', 'docked');
      goHome('r1', 0, 1);
      finish('work-r1'); // its job done: the pause
      expect(get('r1').activity).toBe('powering-down');
      const pause = getTimeline('home-r1');
      next('r1');
      expect(getTimeline('home-r1')).toBe(pause);
      expect(get('r1').activity).toBe('powering-down');
      finish('home-r1'); // the power-down
      finish('home-r1'); // the swim off
      expect(get('r1').activity).toBe('leaving');
      const swim = getTimeline('swim-r1');
      next('r1');
      expect(getTimeline('swim-r1')).toBe(swim);
      expect(get('r1').activity).toBe('leaving');
    });
  });

  it("a robot with no mounted body still takes the missed cue's half bar (roadmap 107 Task 21)", () => {
    const { a } = sitesForSwitch();
    registerLocale([a], []);
    setRobots([robot('r1', OFFSTAGE, { activity: 'offstage' })]);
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

    it.each(['active', 'recalled', 'docked'] as const)('%s calls nothing on the camera, with a loop running and an offstage robot', (to) => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      setRobots([
        robot('r1', OFFSTAGE, { activity: 'offstage' }),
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

  it('never touches AudioEngine through a full cycle: spawn at a site, work, recall, another job, the dock, going home from a job, offstage, the slide out, active, a recall and going home from a swim (Strict Separation, Tasks 23, 24i, 24j)', () => {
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

    land('r1', 'recalled', 'recalled'); // Recalled changes nothing the loop does (Task 24j)
    finish('work-r1'); // a rests: another job at another site
    expect(get('r1').activity).toBe('transit');
    expect(get('r1').siteId).not.toBe(a.id);
    finish('swim-r1');
    expect(get('r1').activity).toBe('working');
    land('r1', 'docked', 'docked');
    goHome('r1', 1, 0.5); // the cue tick's call (stageCues.ts): it finishes its job first
    expect(get('r1').activity).toBe('working');
    finish('work-r1');
    expect(get('r1').activity).toBe('powering-down');
    finish('home-r1'); // the pause
    finish('home-r1'); // the power-down
    expect(get('r1').activity).toBe('leaving');
    finish('swim-r1');
    expect(get('r1').activity).toBe('offstage');

    land('r1', 'undocking', 'docked');
    clock = 1e6; // past every cooldown
    emergeOnBar('r1', 2); // the slide out
    expect(get('r1').activity).toBe('emerging');
    finish('slide-r1');
    land('r1', 'active', 'active');
    expect(get('r1').activity).toMatch(/^(transit|working)$/); // working at once when the slide ended at its park
    if (get('r1').activity === 'transit') finish('swim-r1');
    expect(get('r1').activity).toBe('working');

    land('r1', 'recalled', 'recalled');
    finish('work-r1');
    expect(get('r1').activity).toMatch(/^(transit|waiting)$/);
    land('r1', 'docked', 'docked');
    goHome('r1', 1, 0.5); // from a swim or a bob: it stands where it is
    expect(get('r1').activity).toBe('powering-down');
    finish('home-r1');
    finish('home-r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('offstage');
    stopWorkLoop();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  describe('edges (each pinned by a mutant that survived the first pass)', () => {
    it('a remount after the robot went Docked mid-transit: the old swim is gone, its site given up with no cooldown, and it takes no leave of its own (roadmap 107 Task 24j: going home is the cue tick\'s)', () => {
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
      expect(get('r1').activity).toBe('transit'); // a given up with no cooldown is ready again: it decides from here
      expect(get('r1').siteId).toBe(a.id);
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(isShown(el)).toBe(true);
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
      const before = get('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1')).toBe(before);
      expect(isHidden(el)).toBe(true);
      expect(xy(el).x).toBeCloseTo(before.position.x, 3);
      expect(timelineMap.size).toBe(0);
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

    it('a Docked robot adopted at start drops a stale siteId, and leaves the site to the robot that holds it', () => {
      const { a } = sitesForSwitch();
      registerLocale([a], []);
      setRobots([
        robot('r2', siteOf(a).park, { activity: 'transit', siteId: a.id }),
        robot('r1', { x: 300, y: 300 }, { docking: 'docked', activity: 'leaving', siteId: a.id }),
      ]);
      mount('r2');
      mount('r1');
      startWorkLoop(LOCALE, { now, backHosts: false });
      expect(get('r2').activity).toBe('working'); // r2, adopted first, holds a
      expect(get('r1').siteId).toBeUndefined();
      expect(get('r1').activity).toBe('powering-down'); // it was leaving: home at once, taking no site (Task 24m)
      expect(getSiteState(a.id)?.heldBy).toBe('r2');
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

      // The live bug: leaving the back row for a front site is a back → front leg. The copy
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

    it('a Docked back-row robot still in view stays in the back row at its scale and takes no leave of its own (no forced front row, Task 23; going home is the cue tick\'s, Task 24j)', () => {
      registerLocale([frontSite().actor], [robot('r1', OPEN_WATER, { layer: 'background', docking: 'docked', activity: 'transit' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      const { row } = mountRow('r1');
      gsap.set(row, { scale: 0.9, immediateRender: true }); // e.g. a leg cut off mid-ease
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').activity).not.toBe('leaving');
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

    it('recalled mid back → front swim: the leg goes on, its copy, fade and front-row write, and it works the front site (roadmap 107 Task 24j)', () => {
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
      expect(get('r1').activity).toBe('working');
      expect(getTimeline('work-r1')).toBeDefined();
      expect(getSiteState(front.id)!.heldBy).toBe('r1');
    });

    it('a recall right after the switch: the leg goes on, the out-fade ends, and it reaches the park in the back row and works (roadmap 107 Task 24j)', () => {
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
      expect(get('r1').activity).toBe('working');
      expect(getTimeline('work-r1')).toBeDefined();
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
    it("no body, 'active' on it: the missed cue's slide out in its front site's row, no arc and no back row (roadmap 107 Task 21)", () => {
      registerLocale([frontSite().actor], []);
      setRobots([robot('r1', OFFSTAGE, { activity: 'offstage' })]);
      startWorkLoop(LOCALE, { now, backHosts: false });
      onLifecycleChange(LOCALE, 'r1', 'active');
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').layer).toBe('foreground');
      expect(getTimeline('slide-r1')).toBeDefined();
      expect(getTimeline('station-r1')).toBeUndefined();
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

// ========================================
// THE WHOLE WORLD (helpers for the suites below)
// ========================================
/** The whole placed world (so both rows have cover), and `rs` mounted (unless `body` is false), the loop running. */
function world(rs: Robot[], { body = true } = {}) {
  registerLocale(WORLD, rs);
  startWorkLoop(LOCALE, { now, backHosts: false });
  return body ? rs.map((r) => mount(r.id)) : [];
}

const recalledAt = (id: string, position: Vec2, over: Partial<Robot> = {}) =>
  ({ ...robot(id, { x: 0, y: 0 }, { docking: 'recalled', activity: 'waiting', ...over }), position });

// ========================================
// ROADMAP 107 TASK 24j — RECALLED CHANGES NOTHING
// ========================================
// Roadmap 107 Task 24j (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13): Recalled changes nothing the loop does. A Recalled
// robot works and plays as an Active one until its part ends; it goes home only once it is Docked, when the stage cue
// tick calls goHome. No search for cover, no check on arrival.
describe('workLoop — a Recalled robot is decided as an Active one (roadmap 107 Task 24j, spec §1.13)', () => {
  const searches = vi.mocked(findHideSpot);
  const parkOf = (actor: Actor) => positionForCentre(siteOf(actor).park, gem);

  /** Sites `actors` only; r1 at b's park with `over`, mounted, the loop running. */
  function at(actors: Actor[], from: Vec2, over: Partial<Robot>) {
    registerLocale(actors, [{ ...robot('r1', { x: 0, y: 0 }, { activity: 'waiting', ...over }), position: from }]);
    startWorkLoop(LOCALE, { now, backHosts: false });
    mount('r1');
    searches.mockClear();
  }

  it('a Recalled robot takes the job an Active one would, with no search for cover', () => {
    const { a, b, job } = sitesForSwitch();
    at([a, b], parkOf(b), { job });
    next('r1');
    const asActive = { siteId: get('r1').siteId, job: get('r1').job };
    stopWorkLoop();
    killAllTimelines();
    clearRefs();
    document.body.innerHTML = '';

    at([a, b], parkOf(b), { job, docking: 'recalled' });
    next('r1');
    expect(get('r1').activity).toBe('transit');
    expect({ siteId: get('r1').siteId, job: get('r1').job }).toEqual(asActive);
    expect(searches).not.toHaveBeenCalled();
    expect(getHeldSpot('r1')).toBeUndefined();
  });

  it('recalled on its way, it works the job at its park: no check on arrival', () => {
    const { a, b } = sitesForSwitch();
    at([a], parkOf(b), {});
    next('r1');
    expect(get('r1').activity).toBe('transit');
    land('r1', 'recalled', 'recalled');
    finish('swim-r1');
    expect(get('r1').activity).toBe('working');
    expect(getTimeline('work-r1')).toBeDefined();
    expect(getSiteState(siteOf(a).id)!.heldBy).toBe('r1');
    expect(searches).not.toHaveBeenCalled();
  });

  it('its job done, it takes the next as an Active one does', () => {
    const { a, b } = sitesForSwitch();
    at([a, b], parkOf(b), { docking: 'recalled' });
    next('r1');
    finish('swim-r1');
    expect(get('r1').activity).toBe('working');
    finish('work-r1');
    expect(get('r1').activity).toBe('transit');
    expect(searches).not.toHaveBeenCalled();
  });

  it('with no ready site it bobs as an Active one does: WAIT_RETRY_SECONDS, nothing held', () => {
    const { a, b } = sitesForSwitch();
    at([a], parkOf(b), { docking: 'recalled' });
    next('r1');
    finish('swim-r1');
    finish('work-r1'); // a, the only site, rests after its job
    expect(getSiteState(siteOf(a).id)!.readyAt).toBeGreaterThan(clock);
    expect(get('r1').activity).toBe('waiting');
    expect(getTimeline('bob-wait-r1')!.duration()).toBeCloseTo(WAIT_RETRY_SECONDS, 6);
    expect(getHeldSpot('r1')).toBeUndefined();
    expect(searches).not.toHaveBeenCalled();
  });

  it("an 'active' landing changes nothing for it: the leg goes on", () => {
    const { a, b } = sitesForSwitch();
    at([a], parkOf(b), { docking: 'recalled' });
    next('r1');
    const swim = getTimeline('swim-r1');
    land('r1', 'active', 'active');
    expect(get('r1').activity).toBe('transit');
    expect(getTimeline('swim-r1')).toBe(swim);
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
    offstage(actors, { others: [recalledAt('r2', parkOf(host), { docking: 'docked' })] });
    mount('r2');
    goHome('r2', 0, 0); // going home from the park (roadmap 107 Task 24i)
    finish('home-r2'); // the power-down; then the swim off, to the park's spot, held
    expect(get('r2').activity).toBe('leaving');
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

    it("a Docked 'emerging' robot at adopt does not hold for an entrance: it decides from where it is, with no leave of its own (adopt's branch for an 'emerging' robot that is not Undocking; going home is the cue tick's, Task 24j)", () => {
      const { host, el } = frontOffstage();
      emergeOnBar('r1', SECONDS);
      getTimeline('slide-r1')!.progress(0.5);
      const cut = xy(el!);
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'docked' });
      onRobotMounted(LOCALE, 'r1');

      expect(isShown(el!)).toBe(true);
      expect(get('r1').activity).toBe('transit'); // its site given up with no cooldown, so ready again
      expect(get('r1').siteId).toBe(siteOf(host).id);
      expect(getHeldSpot('r1')).toBeUndefined();
      getTimeline('swim-r1')!.progress(0);
      expect(distance(xy(el!), cut)).toBeLessThan(1e-6); // sets off from where it was cut
    });
  });

  describe("the missed cue: 'active' finds it 'offstage' (roadmap 107 Task 21, spec §1.6, §7.1 A14)", () => {
    /** Half a bar at `bpm`: eight sixteenths. */
    const halfBar = (bpm: number) => (8 * 60) / bpm / 4;

    it("'active' on an 'offstage' robot: shown at hidden, its first site held, a slide of half a bar hidden → short on sine.out, then the swim to its site and work", () => {
      const { host, spot, el } = frontOffstage();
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
      // No station arc on the way.
      expect(getTimeline('station-r1')).toBeUndefined();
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

  describe('coming back powered down (roadmap 107 Task 24k, spec §1.13 step 5)', () => {
    /** Half a bar at `bpm`: eight sixteenths. */
    const halfBar = (bpm: number) => (8 * 60) / bpm / 4;

    /** A spy power handle, registered for `id` as the world body registers its own (usePowerMotion); `set` records
     *  whether the body was shown when it was called. */
    function powerOf(id: string, el?: HTMLElement) {
      const shownAtSet: boolean[] = [];
      const power = { down: vi.fn(), up: vi.fn(), set: vi.fn(() => void shownAtSet.push(!!el && isShown(el))) };
      registerPowerHandle(id, power);
      return { power, shownAtSet };
    }

    it("the slide out sets the body to the floor before it shows it, then powers it up over the slide's last POWER_UP_SECONDS, ending with the slide", () => {
      const { el } = frontOffstage();
      const { power, shownAtSet } = powerOf('r1', el);
      emergeOnBar('r1', SECONDS);

      expect(power.set.mock.calls).toEqual([[0]]);
      expect(shownAtSet).toEqual([false]); // dark before it is shown at hidden
      expect(isShown(el!)).toBe(true);
      expect(power.up).not.toHaveBeenCalled(); // not from the slide's start
      const wake = getTimeline('wake-r1')!;
      expect(getTimelineScope('wake-r1')).toBe('world');
      expect(wake.duration()).toBeCloseTo(SECONDS - POWER_UP_SECONDS, 6);
      wake.progress(0.99);
      expect(power.up).not.toHaveBeenCalled();
      wake.progress(1);
      expect(power.up.mock.calls).toEqual([[POWER_UP_SECONDS]]);
      // Its start and its length end on the slide's end: the entrance as heard.
      expect(wake.duration() + POWER_UP_SECONDS).toBeCloseTo(getTimeline('slide-r1')!.duration(), 6);
      expect(power.down).not.toHaveBeenCalled();
    });

    it('a slide shorter than POWER_UP_SECONDS powers up over its whole length, from its start', () => {
      const { el } = frontOffstage();
      const { power } = powerOf('r1', el);
      emergeOnBar('r1', 0.6);
      expect(power.set.mock.calls).toEqual([[0]]);
      expect(power.up.mock.calls).toEqual([[0.6]]);
      expect(getTimeline('wake-r1')).toBeUndefined();
    });

    it.each([60, BPM])('at %s BPM the missed cue sets the body dark before it shows it, and powers up over its whole half bar', (bpm) => {
      const { el } = frontOffstage();
      const { power, shownAtSet } = powerOf('r1', el);
      useAudioStore.setState({ bpm });
      land('r1', 'active', 'active');
      expect(halfBar(bpm)).toBeGreaterThan(POWER_UP_SECONDS); // so the whole half bar, not its last second, shows
      expect(power.set.mock.calls).toEqual([[0]]);
      expect(shownAtSet).toEqual([false]);
      expect(power.up).toHaveBeenCalledTimes(1);
      expect(power.up.mock.calls[0][0]).toBeCloseTo(halfBar(bpm), 6);
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(halfBar(bpm), 6);
    });

    it('adopted mid-slide out, the pending power-up goes with the slide', () => {
      const { el } = frontOffstage();
      powerOf('r1', el);
      emergeOnBar('r1', SECONDS);
      expect(getTimeline('wake-r1')).toBeDefined();
      onRobotMounted(LOCALE, 'r1');
      expect(getTimeline('wake-r1')).toBeUndefined();
    });

    it('stopWorkLoop kills a pending power-up', () => {
      const { el } = frontOffstage();
      powerOf('r1', el);
      emergeOnBar('r1', SECONDS);
      stopWorkLoop();
      expect(getTimeline('wake-r1')).toBeUndefined();
    });
  });

  // Roadmap 107 Task 24o (spec §1.14 step 2): the slide waits `wait × SLIDE_OUT_WAIT_SHARE × seconds` at `hidden`, then
  // runs over the rest, so it and the power-up still end on the entrance as heard.
  describe('the slide out waits its turn (roadmap 107 Task 24o, spec §1.14 step 2)', () => {
    /** The cue's spread with no reach (Task 24p reads it). */
    const spread = (wait: number) => ({ wait, reach: 0 });
    /** Where the body is `t` seconds into a slide of `run` seconds that waits `wait` seconds at hidden first. */
    const along = (spot: { hidden: Vec2; short: Vec2 }, t: number, wait: number, run: number): Vec2 => {
      const f = t <= wait ? 0 : sineOut(Math.min(1, (t - wait) / run));
      return { x: spot.hidden.x + (spot.short.x - spot.hidden.x) * f, y: spot.hidden.y + (spot.short.y - spot.hidden.y) * f };
    };
    const expectAt = (el: HTMLElement, p: Vec2) => {
      expect(xy(el).x).toBeCloseTo(p.x, 2);
      expect(xy(el).y).toBeCloseTo(p.y, 2);
    };
    function powerOf(id: string) {
      const power = { down: vi.fn(), up: vi.fn(), set: vi.fn() };
      registerPowerHandle(id, power);
      return power;
    }

    it('with wait 0.5 and a 2 s slide the body stays at hidden until 0.5 s, then reaches short at 2 s', () => {
      const { spot, el } = frontOffstage();
      emergeOnBar('r1', 2, spread(0.5));
      const slide = getTimeline('slide-r1')!;
      expect(slide.duration()).toBeCloseTo(2, 6);
      expect(isShown(el!)).toBe(true); // shown at hidden at once
      for (const t of [0, 0.25, 0.4, 0.5]) {
        slide.time(t);
        expectAt(el!, spot.hidden);
      }
      expect(distance(spot.hidden, spot.short)).toBeGreaterThan(1); // so a move shows
      for (const t of [0.8, 1.25, 1.7]) {
        slide.time(t);
        expectAt(el!, along(spot, t, 0.5, 1.5));
      }
      slide.time(2);
      expectAt(el!, spot.short);
      expect(get('r1').activity).toBe('emerging'); // from the cue on
    });

    it('wait 0 is today\'s slide: hidden → short over the whole of it', () => {
      const { spot, el } = frontOffstage();
      emergeOnBar('r1', 2, spread(0));
      const slide = getTimeline('slide-r1')!;
      expect(slide.duration()).toBeCloseTo(2, 6);
      for (const t of [0.5, 1, 1.5, 2]) {
        slide.time(t);
        expectAt(el!, along(spot, t, 0, 2));
      }
    });

    it.each([0, 0.5])('wait %s: the power handle\'s up ends at 2 s, over the last POWER_UP_SECONDS', (wait) => {
      frontOffstage();
      const power = powerOf('r1');
      emergeOnBar('r1', 2, spread(wait));
      expect(power.set.mock.calls).toEqual([[0]]);
      expect(power.up).not.toHaveBeenCalled();
      const wake = getTimeline('wake-r1')!;
      expect(wake.duration()).toBeCloseTo(2 - POWER_UP_SECONDS, 6);
      wake.progress(1);
      expect(power.up.mock.calls).toEqual([[POWER_UP_SECONDS]]);
    });

    it('a run under POWER_UP_SECONDS after its wait powers up over the whole run, ending on the entrance', () => {
      frontOffstage();
      const power = powerOf('r1');
      emergeOnBar('r1', 1.2, spread(0.5)); // waits 0.3 s, runs 0.9 s
      expect(getTimeline('slide-r1')!.duration()).toBeCloseTo(1.2, 6);
      expect(power.up).not.toHaveBeenCalled();
      const wake = getTimeline('wake-r1')!;
      expect(wake.duration()).toBeCloseTo(0.3, 6);
      wake.progress(1);
      expect(power.up).toHaveBeenCalledTimes(1);
      expect(power.up.mock.calls[0][0]).toBeCloseTo(0.9, 6);
    });

    it('a run under POWER_UP_SECONDS with no wait powers up over the whole run at once', () => {
      frontOffstage();
      const power = powerOf('r1');
      emergeOnBar('r1', 0.8, spread(0));
      expect(power.up).toHaveBeenCalledTimes(1);
      expect(power.up.mock.calls[0][0]).toBeCloseTo(0.8, 6);
      expect(getTimeline('wake-r1')).toBeUndefined();
    });

    it('stopWorkLoop during the wait kills the slide', () => {
      frontOffstage();
      emergeOnBar('r1', 2, spread(0.5));
      getTimeline('slide-r1')!.time(0.3);
      stopWorkLoop();
      expect(getTimeline('slide-r1')).toBeUndefined();
    });

    it('adopted during the wait, the slide is killed and the robot stands at hidden, emerging', () => {
      const { spot, el } = frontOffstage();
      emergeOnBar('r1', 2, spread(0.5));
      getTimeline('slide-r1')!.time(0.3);
      onRobotMounted(LOCALE, 'r1');
      expect(getTimeline('slide-r1')).toBeUndefined();
      expectAt(el!, spot.hidden);
      expect(distance(get('r1').position, spot.hidden)).toBeLessThan(1e-6);
      expect(get('r1').activity).toBe('emerging');
    });
  });

  // Roadmap 107 Task 24p (spec §1.14 step 3): the slide ends at `rest` (siteAndSpot.slideRest, toward the site's park
  // over the slide's run after its wait), not at `short`, and the robot goes on from there.
  describe("the slide out's own length (roadmap 107 Task 24p, spec §1.14 step 3)", () => {
    const expectAt = (p: Vec2, q: Vec2) => {
      expect(p.x).toBeCloseTo(q.x, 2);
      expect(p.y).toBeCloseTo(q.y, 2);
    };
    /** A wait of half the bar's share and the full reach: a 2 s slide runs 1.5 s. */
    const SPREAD = { wait: 0.5, reach: 1 };
    const RUN = 1.5;

    it('the body slides hidden → rest on sine.out and ends there, rest written as its position', () => {
      const { host, spot, el } = frontOffstage();
      const rest = slideRest(spot, parkOf(host), SPREAD.reach, RUN);
      expect(distance(rest, spot.short)).toBeGreaterThan(1); // so the reach shows
      emergeOnBar('r1', 2, SPREAD);
      const slide = getTimeline('slide-r1')!;
      slide.time(0.5 + RUN / 2);
      const f = sineOut(0.5);
      expectAt(xy(el!), { x: spot.hidden.x + (rest.x - spot.hidden.x) * f, y: spot.hidden.y + (rest.y - spot.hidden.y) * f });

      slide.progress(1);
      expectAt(xy(el!), rest);
      expectAt(get('r1').position, rest);
      expect(getHeldSpot('r1')).toBeUndefined(); // let go at the slide's end, as before
      expect(get('r1').activity).toBe('emerging');
    });

    it('the swim cap is over the run after the wait: a fast bar whose run is too short keeps short', () => {
      const { host, spot } = frontOffstage();
      const seconds = 1; // waits 0.25 s, runs 0.75 s
      expect(slideRest(spot, parkOf(host), 1, 0.75)).toEqual(spot.short); // hidden → short already a swim's pace
      expect(distance(slideRest(spot, parkOf(host), 1, seconds), spot.short)).toBeGreaterThan(1); // over the whole bar it would reach
      emergeOnBar('r1', seconds, SPREAD);
      finish('slide-r1');
      expectAt(get('r1').position, spot.short);
    });

    it('Active by then, it sets off to its site from rest', () => {
      const { host, spot } = frontOffstage();
      const rest = slideRest(spot, parkOf(host), SPREAD.reach, RUN);
      emergeOnBar('r1', 2, SPREAD);
      const slide = getTimeline('slide-r1')!;
      slide.progress(0.5);
      land('r1', 'active', 'active');
      const swimSpy = vi.spyOn(swimModule, 'createSwimTimeline');
      slide.progress(1);

      expect(get('r1').activity).toBe('transit');
      expect(swimSpy).toHaveBeenCalledTimes(1);
      expectAt(swimSpy.mock.calls[0][0].position, rest);
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(rest, parkOf(host)) / SWIM_SPEED, 3);
      swimSpy.mockRestore();
    });

    it("with no ready site the slide ends toward the nearest site's park", () => {
      // r1 offstage beside a one-site world whose site rests: r2 has worked it and let it go.
      const { host, actors } = siteIn('foreground');
      const park = siteOf(host).park;
      offstage(actors, { others: [robot('r2', { x: park.x + 40, y: park.y }, { activity: 'waiting', layer: 'foreground' })] });
      next('r2');
      finish('swim-r2');
      finish('work-r2');
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
      const spot = spotFor('foreground', parkOf(host));
      const rest = slideRest(spot, parkOf(host), SPREAD.reach, RUN);
      expect(distance(rest, spot.short)).toBeGreaterThan(1);

      emergeOnBar('r1', 2, SPREAD);
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined(); // no site held: the nearest, ready or not
      finish('slide-r1');
      expectAt(get('r1').position, rest);
    });
  });

  // Roadmap 107 Task 27m (spec §1.16 steps 3 and 4): with the cue's `to`, the slide aims at the stop-off (siteAndSpot's
  // stopOff over the run's sites) and the robot swims through it before it goes on to work.
  describe('the stop-off (roadmap 107 Task 27m, spec §1.16)', () => {
    const expectAt = (p: Vec2, q: Vec2) => {
      expect(p.x).toBeCloseTo(q.x, 2);
      expect(p.y).toBeCloseTo(q.y, 2);
    };
    const RUN = 1.5;
    /** The stop-off of a one-site world for `to`: its site the only site, so the bottom is its own park. */
    const viaOf = (host: Actor, to: { x: number; y: number }) => stopOff(get('r1'), siteOf(host), [siteOf(host)], to);
    /** A `to` whose stop-off lies near one end of its reach across from the park (toward the world's middle), so a
     *  slide toward it and one toward the park part. */
    const awayFrom = (host: Actor) => ({ x: siteOf(host).park.x < WORLD_WIDTH / 2 ? 0.95 : 0.05, y: 0.1 });

    it("the slide ends on the line toward the stop-off, not the park's", () => {
      const { host, spot } = frontOffstage();
      const to = awayFrom(host);
      const via = viaOf(host, to);
      const rest = slideRest(spot, via, 1, RUN);
      expect(distance(rest, slideRest(spot, parkOf(host), 1, RUN))).toBeGreaterThan(1); // so the aim shows
      emergeOnBar('r1', 2, { wait: 0.5, reach: 1, to });
      finish('slide-r1');
      expectAt(get('r1').position, rest);
    });

    it('Active by its end it swims to the stop-off, its job held, then on to its park and works', () => {
      const { host, spot } = frontOffstage();
      const to = awayFrom(host);
      const via = viaOf(host, to);
      const rest = slideRest(spot, via, 1, RUN);
      emergeOnBar('r1', 2, { wait: 0.5, reach: 1, to });
      const slide = getTimeline('slide-r1')!;
      slide.progress(0.5);
      land('r1', 'active', 'active');
      slide.progress(1);

      expect(get('r1').activity).toBe('transit');
      expect(get('r1').siteId).toBe(siteOf(host).id);
      expect(getSiteState(siteOf(host).id)?.heldBy).toBe('r1');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(rest, via) / SWIM_SPEED, 3);
      finish('swim-r1');
      expectAt(get('r1').position, via);
      expect(get('r1').activity).toBe('transit');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(via, parkOf(host)) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
    });

    it("still Undocking at its end it waits at rest; 'active' then sends it by the stop-off", () => {
      const { host, spot } = frontOffstage();
      const to = awayFrom(host);
      const via = viaOf(host, to);
      const rest = slideRest(spot, via, 1, RUN);
      emergeOnBar('r1', 2, { wait: 0.5, reach: 1, to });
      finish('slide-r1');
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('swim-r1')).toBeUndefined();

      land('r1', 'active', 'active');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(rest, via) / SWIM_SPEED, 3);
      finish('swim-r1');
      expectAt(get('r1').position, via);
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
    });

    it("with no ready site: the stop-off, then the nearest site's park, holding nothing", () => {
      const { host, actors } = siteIn('foreground');
      const park = siteOf(host).park;
      offstage(actors, { others: [robot('r2', { x: park.x + 40, y: park.y }, { activity: 'waiting', layer: 'foreground' })] });
      next('r2');
      finish('swim-r2');
      finish('work-r2');
      const to = awayFrom(host);
      const via = viaOf(host, to);
      emergeOnBar('r1', 2, { wait: 0.5, reach: 1, to });
      finish('slide-r1');
      land('r1', 'active', 'active');
      finish('swim-r1');
      expectAt(get('r1').position, via);
      expect(get('r1').siteId).toBeUndefined();
      expect(get('r1').activity).toBe('transit');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(via, parkOf(host)) / SWIM_SPEED, 3);
      finish('swim-r1');
      expectAt(get('r1').position, parkOf(host));
    });

    it('sent home on the way to the stop-off, it stands where it is and goes home', () => {
      const { host } = frontOffstage();
      emergeOnBar('r1', 2, { wait: 0.5, reach: 1, to: awayFrom(host) });
      finish('slide-r1');
      land('r1', 'active', 'active');
      getTimeline('swim-r1')!.progress(0.5);
      land('r1', 'docked', 'docked');
      goHome('r1', 0, 0);
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(get('r1').activity).toBe('powering-down');
      expect(getSiteState(siteOf(host).id)?.heldBy).toBeUndefined();
    });

    // Roadmap 107 Task 33b (Checkpoint C's review): the loop hands stopOff every site in the row, so the stop-off's
    // bottom is the lowest park among them, not the robot's own site's.
    it("its bottom is the lowest park of every site in the row, not its own site's alone", () => {
      const to = { x: 0.5, y: 0.95 };
      const { host } = siteIn('foreground');
      const lower = hosts().find((a) => siteOf(a).depth !== 'background' && siteOf(a).park.y > siteOf(host).park.y + 20);
      if (!lower) throw new Error('no front site with a lower park');
      // r2 takes the lower site and works there, so r1 comes out toward `host`, and the lower park sets the bottom.
      const park = siteOf(lower).park;
      offstage([...oneSite(host), lower], { others: [robot('r2', { x: park.x + 40, y: park.y }, { activity: 'waiting', layer: 'foreground' })] });
      next('r2');
      finish('swim-r2');
      expect(get('r2')).toMatchObject({ activity: 'working', siteId: siteOf(lower).id });
      emergeOnBar('r1', 2, { wait: 0.5, reach: 1, to });
      expect(get('r1').siteId).toBe(siteOf(host).id);
      const via = stopOff(get('r1'), siteOf(host), [siteOf(host), siteOf(lower)], to);
      expect(distance(via, stopOff(get('r1'), siteOf(host), [siteOf(host)], to))).toBeGreaterThan(1); // so the bottom shows
      finish('slide-r1');
      land('r1', 'active', 'active');
      finish('swim-r1');
      expectAt(get('r1').position, via);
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

  // Roadmap 107 Task 24r (spec §1.14 step 4): the cue's draw reaches the swim off's search only through goHome. With it
  // set, the robot swims to the nearest cover the other way (findHideSpot's `otherWay`) and holds it; without it, the
  // nearest. Adopt's going home at once passes none.
  describe('the other way (roadmap 107 Task 24r, spec §1.14 step 4)', () => {
    /** The spot findHideSpot gives with `otherWay` set, as the swim off's search would. */
    const spotOtherWay = (row: Row, position: Vec2) =>
      findHideSpot(getRowCover(LOCALE, row), boxIn(row), position, [], true);
    /** A front-row start with cover both ways (the other way's spot is not the nearest), and its two spots. Found once,
     *  before the tests run and outside any test's timeout: the grid walk with the flag takes about 4 s (Task 24s). The
     *  world is the same for every test. */
    let both: { from: Vec2; nearest: ReturnType<typeof spotFor>; far: ReturnType<typeof spotFor> };
    beforeAll(() => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover', (p) => distance(spotOtherWay('foreground', p).hidden, spotFor('foreground', p).hidden) > 1);
      both = { from, nearest: spotFor('foreground', from), far: spotOtherWay('foreground', from) };
    });
    const bothWays = () => both;

    it("with `otherWay` it swims to the far side's spot and holds it until 'offstage'", () => {
      const { from, far } = bothWays();
      expect(far.kind).toBe('cover');
      world([dockedAt('r1', from)]);
      goHome('r1', 0, 0.25, true);
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toEqual(far);
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(far.hidden, from) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: far.hidden });
    });

    it('without it, from the same start, it swims to the nearest', () => {
      const { from, nearest } = bothWays();
      world([dockedAt('r1', from)]);
      goHome('r1', 0, 0.25, false);
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toEqual(nearest);
      finish('swim-r1');
      expect(get('r1').position).toEqual(nearest.hidden);
    });

    it('adopted while going home the other way, it goes home at once to the nearest', () => {
      const { from, nearest } = bothWays();
      world([dockedAt('r1', from)], { body: false });
      goHome('r1', 3, 1.5, true);
      mount('r1');
      powerOf('r1');
      onRobotMounted(LOCALE, 'r1');
      expect(get('r1').position).toEqual(from);
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(POWER_DOWN_SECONDS, 6); // home at once
      finish('home-r1');
      expect(getHeldSpot('r1')).toEqual(nearest);
      finish('swim-r1');
      expect(get('r1').position).toEqual(nearest.hidden);
    });
  });

  // Roadmap 107 Task 27p (spec §1.17 step 4): a robot whose search gives the edge, with the cue's `to`, swims to its band
  // spot and then out past the edge nearest that spot (nearestExit), both 'leaving'; cover, and the edge with no `to`,
  // as before.
  describe("the edge's band spot (roadmap 107 Task 27p, spec §1.17 step 4)", () => {
    const expectAt = (p: Vec2, q: Vec2) => {
      expect(p.x).toBeCloseTo(q.x, 2);
      expect(p.y).toBeCloseTo(q.y, 2);
    };
    /** The band spot the loop works out for r1 in the front row: its sites are SITES (backHosts off). */
    const bandOf = (to: LeaveTo) => bandSpot(get('r1'), 'foreground', SITES.map((s) => s.site), to);
    /** Near the band's start: the left strip, low down, so the way out is the left. */
    const LEFT = { along: 0.05, depth: 0.5 };
    /** The band's middle: the top strip's middle, so the way out is the top. */
    const TOP = { along: 0.5, depth: 0.5 };

    it("swims to its band spot, then out past the edge nearest it, 'leaving' throughout, and ends 'offstage' there", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'edge');
      const [{ el }] = world([dockedAt('r1', from)]);
      const band = bandOf(LEFT);
      const out = nearestExit(boxIn('foreground'), band);
      expect(out.x).toBeLessThan(0); // the left
      expect(distance(band, from)).toBeGreaterThan(1);
      goHome('r1', 0, 0.25, false, LEFT);
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toBeUndefined(); // the edge is never held
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(band, from) / SWIM_SPEED, 3);
      finish('swim-r1');
      expectAt(get('r1').position, band);
      expect(get('r1').activity).toBe('leaving');
      expect(isShown(el)).toBe(true);
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(out, band) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: out });
      expect(isHidden(el)).toBe(true);
      expect(get('r1').layer ?? 'foreground').toBe('foreground');
    });

    it('a band spot in the top strip leaves by the top, at its own x', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'edge');
      world([dockedAt('r1', from)]);
      const band = bandOf(TOP);
      goHome('r1', 0, 0.25, false, TOP);
      throughPowerDown('r1');
      finish('swim-r1');
      finish('swim-r1');
      const out = get('r1').position;
      expect(out.x).toBeCloseTo(band.x, 2);
      expect(out.y).toBe(-boxIn('foreground').y1);
      expect(get('r1').activity).toBe('offstage');
    });

    it('a robot whose search gives cover swims straight to it, its `to` unused', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const expected = spotFor('foreground', from);
      world([dockedAt('r1', from)]);
      goHome('r1', 0, 0.25, false, LEFT);
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toEqual(expected);
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(expected.hidden, from) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: expected.hidden });
    });

    it("with no `to`, the edge's hidden straight", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'edge');
      const expected = spotFor('foreground', from);
      world([dockedAt('r1', from)]);
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(expected.hidden, from) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: expected.hidden });
    });

    it('called back on the way to its band spot, it stops where it is and goes no further', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'edge');
      const [{ el }] = world([dockedAt('r1', from)]);
      goHome('r1', 0, 0.25, false, LEFT);
      throughPowerDown('r1');
      getTimeline('swim-r1')!.progress(0.5);
      const at = xy(el);
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'undocking' });
      emergeOnBar('r1', 2.6);
      expect(goingHome('r1')).toBe(false);
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(distance(xy(el), at)).toBeLessThan(0.01);
    });
  });

  describe('no-ops', () => {
    it.each(['active', 'recalled', 'undocking'] as const)('a %s robot', (docking) => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([dockedAt('r1', from, { docking })]);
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

  // Roadmap 107 Task 24k (spec §1.13 step 6): the cue's slide out widened to an Undocking robot still in view, going home.
  describe('called back mid-leave (roadmap 107 Task 24k, spec §1.13 step 6)', () => {
    /** The seconds until the entrance is heard, as the cue gives them; not a round number. */
    const ENTRANCE = 2.6;
    const halfBar = () => (8 * 60) / BPM / 4;
    /** The lifecycle's Docked → Undocking turn: a hold only, with no seam call. */
    const undock = (id: string) => useLocaleStore.getState().updateRobot(LOCALE, id, { docking: 'undocking' });
    /** The cue tick's call for an Undocking robot in view (stageCues.ts). */
    const callBack = (id: string, seconds = ENTRANCE) => {
      undock(id);
      emergeOnBar(id, seconds);
    };
    const untouched = (power: { up: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> }) => {
      expect(power.up).not.toHaveBeenCalled();
      expect(power.set).not.toHaveBeenCalled();
    };

    it("finishing its job: it stops going home, finishes the job lit, then stands where it is, 'emerging'; 'active' sends it from there", () => {
      const { power } = dockedAtWork();
      goHome('r1', 0, 0.5);
      callBack('r1');
      expect(goingHome('r1')).toBe(false);
      expect(get('r1').activity).toBe('working');
      expect(getTimeline('work-r1')).toBeDefined();
      const at = get('r1').position;
      const swimToWork = getTimeline('swim-r1'); // the finished swim that brought it to the site
      finish('work-r1');
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').position).toEqual(at);
      expect(getTimeline('home-r1')).toBeUndefined();
      expect(getTimeline('swim-r1')).toBe(swimToWork); // no new swim
      expect(getTimeline('bob-wait-r1')).toBeUndefined();
      expect(power.down).not.toHaveBeenCalled();
      untouched(power);

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      expect(getTimeline('swim-r1')).not.toBe(swimToWork);
    });

    it("in its pause: it stops going home where it stands, lit and 'emerging'; nothing moves it until 'active', which sends it from there", () => {
      const { el, power } = dockedInTransit();
      goHome('r1', 3, 0.5);
      const at = get('r1').position;
      callBack('r1');
      expect(goingHome('r1')).toBe(false);
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').position).toEqual(at);
      expect(getTimeline('home-r1')).toBeUndefined();
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(getTimeline('wake-r1')).toBeUndefined();
      expect(power.down).not.toHaveBeenCalled();
      untouched(power);

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      getTimeline('swim-r1')!.progress(0);
      expect(distance(xy(el), at)).toBeLessThan(0.01); // sets off from where it stood
    });

    it("powering down: it stops where it is, 'emerging' in place with no slide, and powers up over the last POWER_UP_SECONDS before its entrance is heard", () => {
      const { el, power } = dockedInTransit();
      goHome('r1', 0, 0.25);
      finish('home-r1'); // the pause: now powering down
      expect(power.down).toHaveBeenCalledTimes(1);
      const at = xy(el);
      callBack('r1');
      expect(goingHome('r1')).toBe(false);
      expect(get('r1').activity).toBe('emerging');
      expect(getTimeline('home-r1')).toBeUndefined(); // no swim off after the power-down
      expect(getTimeline('swim-r1')).toBeUndefined();
      expect(getTimeline('slide-r1')).toBeUndefined();
      expect(xy(el)).toEqual(at);
      expect(power.set).not.toHaveBeenCalled(); // from where the body stands
      expect(power.up).not.toHaveBeenCalled();
      const wake = getTimeline('wake-r1')!;
      expect(wake.duration()).toBeCloseTo(ENTRANCE - POWER_UP_SECONDS, 6);
      finish('wake-r1');
      expect(power.up.mock.calls).toEqual([[POWER_UP_SECONDS]]);

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
    });

    it("swimming off: the swim is killed where it is, its spot let go, 'emerging' in place, powering up to end on its entrance; 'active' sends it from there", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const [{ el }] = world([dockedAt('r1', from)]);
      const power = powerOf('r1');
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      expect(getHeldSpot('r1')).toBeDefined();
      getTimeline('swim-r1')!.progress(0.5);
      const at = xy(el);
      callBack('r1', 0.6);
      expect(getTimeline('swim-r1')).toBeUndefined(); // not on into cover
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(get('r1').activity).toBe('emerging');
      expect(distance(get('r1').position, at)).toBeLessThan(0.01);
      expect(xy(el)).toEqual(at);
      expect(isShown(el)).toBe(true);
      expect(power.up.mock.calls).toEqual([[0.6]]); // shorter than POWER_UP_SECONDS: over the whole of it

      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
      getTimeline('swim-r1')!.progress(0);
      expect(distance(xy(el), at)).toBeLessThan(0.01);
    });

    it("its spot let go: another robot going home may take it", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      const first = spotFor('foreground', from);
      world([dockedAt('r1', from), dockedAt('r2', from)]);
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      callBack('r1');
      goHome('r2', 0, 0.25);
      throughPowerDown('r2');
      expect(getHeldSpot('r2')).toEqual(first);
    });

    it('one cue: a second call changes nothing', () => {
      const { power } = dockedInTransit();
      goHome('r1', 0, 0.25);
      finish('home-r1');
      callBack('r1');
      const wake = getTimeline('wake-r1');
      emergeOnBar('r1', 1.4);
      expect(getTimeline('wake-r1')).toBe(wake);
      expect(wake!.duration()).toBeCloseTo(ENTRANCE - POWER_UP_SECONDS, 6);
      expect(get('r1').activity).toBe('emerging');
      expect(power.up).not.toHaveBeenCalled();
    });

    it("never sent home (a Docked bar the cue did not see): Undocking in view, it stands 'emerging' at its leg's end, not off to more work", () => {
      const { power } = dockedInTransit();
      undock('r1');
      finish('swim-r1');
      expect(get('r1').activity).toBe('working');
      const at = get('r1').position;
      finish('work-r1');
      expect(get('r1').activity).toBe('emerging');
      expect(get('r1').position).toEqual(at);
      expect(getTimeline('bob-wait-r1')).toBeUndefined();
      untouched(power);
      land('r1', 'active', 'active');
      expect(get('r1').activity).toBe('transit');
    });

    it("an Undocking robot in view that is not going home is not called back: emergeOnBar leaves it alone", () => {
      const { power } = dockedInTransit();
      undock('r1');
      emergeOnBar('r1', ENTRANCE);
      expect(get('r1').activity).toBe('transit');
      expect(getTimeline('swim-r1')).toBeDefined();
      untouched(power);
    });

    it('the call back touches no AudioEngine function (Strict Separation)', () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([dockedAt('r1', from)]);
      powerOf('r1');
      const spies = Object.entries(AudioEngine)
        .filter(([, v]) => typeof v === 'function')
        .map(([k]) => vi.spyOn(AudioEngine, k as keyof typeof AudioEngine));
      goHome('r1', 0, 0.25);
      throughPowerDown('r1');
      callBack('r1');
      finish('wake-r1');
      land('r1', 'active', 'active');
      finish('swim-r1');
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      for (const spy of spies) spy.mockRestore();
    });

    describe("'active' with no call back (the cue missed it)", () => {
      it("powering down: it stops, powers up over half a bar from where it stands, and decides", () => {
        const { power } = dockedInTransit();
        goHome('r1', 0, 0.25);
        finish('home-r1');
        land('r1', 'active', 'active');
        expect(goingHome('r1')).toBe(false);
        expect(getTimeline('home-r1')).toBeUndefined();
        expect(power.up).toHaveBeenCalledTimes(1);
        expect(power.up.mock.calls[0][0]).toBeCloseTo(halfBar(), 6);
        expect(power.set).not.toHaveBeenCalled();
        expect(get('r1').activity).toBe('transit');
      });

      it("swimming off: the swim off is killed and its spot let go; half a bar's power-up; it decides from where it is", () => {
        registerLocale(WORLD, []);
        const from = startFor('foreground', 'cover');
        const [{ el }] = world([dockedAt('r1', from)]);
        const power = powerOf('r1');
        goHome('r1', 0, 0.25);
        throughPowerDown('r1');
        getTimeline('swim-r1')!.progress(0.5);
        const at = xy(el);
        land('r1', 'active', 'active');
        expect(getHeldSpot('r1')).toBeUndefined();
        expect(get('r1').activity).toBe('transit');
        expect(power.up.mock.calls[0][0]).toBeCloseTo(halfBar(), 6);
        getTimeline('swim-r1')!.progress(0);
        expect(distance(xy(el), at)).toBeLessThan(0.01); // the new swim sets off from where the old one was cut
        finish('swim-r1');
        expect(get('r1').activity).toBe('working');
      });

      it('in its pause: it stops going home and decides, lit, with no power-up', () => {
        const { power } = dockedInTransit();
        goHome('r1', 3, 0.5);
        land('r1', 'active', 'active');
        expect(goingHome('r1')).toBe(false);
        expect(getTimeline('home-r1')).toBeUndefined();
        expect(get('r1').activity).toBe('transit');
        expect(power.down).not.toHaveBeenCalled();
        untouched(power);
      });

      it("finishing its job: the job goes on, and its end sends it to work, not home", () => {
        const { power } = dockedAtWork();
        goHome('r1', 0, 0.5);
        land('r1', 'active', 'active');
        expect(goingHome('r1')).toBe(false);
        expect(get('r1').activity).toBe('working');
        finish('work-r1');
        expect(get('r1').activity).toBe('transit');
        expect(getTimeline('home-r1')).toBeUndefined();
        expect(power.down).not.toHaveBeenCalled();
      });
    });
  });

  // Roadmap 107 Task 24m (spec §1.13 step 9): adopt (a real re-mount, or the run's start) finds a robot going home.
  describe('adopted while going home (roadmap 107 Task 24m, spec §1.13 step 9)', () => {
    /** A real re-mount: a fresh body (shown hidden, so its showing can be seen) and a fresh power handle, whose `set`
     *  records whether the body was shown when it was called; then the mount's hand-over to the loop. */
    function remount(id: string) {
      const m = mount(id);
      gsap.set(m.el, { autoAlpha: 0, immediateRender: true });
      const power = powerOf(id);
      const shownAtSet: boolean[] = [];
      power.set.mockImplementation(() => shownAtSet.push(isShown(m.el)));
      onRobotMounted(LOCALE, id);
      return { ...m, power, shownAtSet };
    }

    /** Shown dark where the store has it: `set(0)` once, before the body is shown, and no power-up. */
    function shownDark(el: HTMLElement, power: ReturnType<typeof powerOf>, shownAtSet: boolean[]) {
      expect(power.set.mock.calls).toEqual([[0]]);
      expect(shownAtSet).toEqual([false]);
      expect(isShown(el)).toBe(true);
      expect(distance(xy(el), get('r1').position)).toBeLessThan(0.01);
      expect(power.up).not.toHaveBeenCalled();
    }

    /** Going home at once, with `seconds` and `pause` 0: 'powering-down' with only the power-down's step to run, then
     *  'leaving' toward a fresh spot from where it stands, held from the swim's start. */
    function goesHomeAtOnce(row: Row = 'foreground') {
      expect(goingHome('r1')).toBe(true);
      expect(get('r1').activity).toBe('powering-down');
      expect(getHeldSpot('r1')).toBeUndefined();
      expect(getTimeline('home-r1')!.duration()).toBeCloseTo(POWER_DOWN_SECONDS, 6);
      const at = get('r1').position;
      finish('home-r1');
      expect(get('r1').activity).toBe('leaving');
      const fresh = spotFor(row, at);
      if (fresh.kind === 'cover') expect(getHeldSpot('r1')).toEqual(fresh);
      expect(getTimeline('swim-r1')!.duration()).toBeCloseTo(distance(fresh.hidden, at) / SWIM_SPEED, 3);
      finish('swim-r1');
      expect(get('r1')).toMatchObject({ activity: 'offstage', position: fresh.hidden });
    }

    describe('Docked: shown dark where it is, and home at once', () => {
      it("in its pause (still lit before the re-mount): dark, no pause, and 'leaving' after the power-down", () => {
        registerLocale(WORLD, []);
        const from = startFor('foreground', 'cover');
        world([dockedAt('r1', from)], { body: false });
        goHome('r1', 3, 1.5);
        expect(get('r1').activity).toBe('powering-down');
        const { el, power, shownAtSet } = remount('r1');
        shownDark(el, power, shownAtSet);
        goesHomeAtOnce();
      });

      it('powering down: dark, and the power-down run afresh from the floor', () => {
        registerLocale(WORLD, []);
        const from = startFor('foreground', 'cover');
        world([dockedAt('r1', from)], { body: false });
        goHome('r1', 0, 0.25);
        finish('home-r1'); // the pause: now powering down
        const { el, power, shownAtSet } = remount('r1');
        shownDark(el, power, shownAtSet);
        goesHomeAtOnce();
      });

      it("swimming off: the swim is killed, its spot let go, dark where the store has it, and 'leaving' toward a fresh spot", () => {
        registerLocale(WORLD, []);
        const from = startFor('foreground', 'cover');
        world([dockedAt('r1', from)]);
        powerOf('r1');
        goHome('r1', 0, 0.25);
        throughPowerDown('r1');
        expect(getHeldSpot('r1')).toBeDefined();
        getTimeline('swim-r1')!.progress(0.5);
        const { el, power, shownAtSet } = remount('r1');
        expect(getTimeline('swim-r1')).toBeUndefined();
        shownDark(el, power, shownAtSet);
        goesHomeAtOnce();
      });

      it("finishing its job: the job is cut (its orbiters home), dark, and home at once", () => {
        dockedAtWork();
        goHome('r1', 0, 0.5);
        expect(get('r1').activity).toBe('working');
        const { el, power, shownAtSet, control } = remount('r1');
        expect(control.unlock).toHaveBeenCalled(); // the control registered now: the re-mount's
        expect(getTimeline('work-r1')).toBeUndefined();
        shownDark(el, power, shownAtSet);
        goesHomeAtOnce();
      });

      it("a back-row robot goes home in its own row", () => {
        registerLocale(WORLD, []);
        const from = startFor('background', 'cover');
        world([dockedAt('r1', from, { layer: 'background' })], { body: false });
        goHome('r1', 3, 0.5);
        const { el, power, shownAtSet } = remount('r1');
        shownDark(el, power, shownAtSet);
        goesHomeAtOnce('background');
        expect(get('r1').layer).toBe('background');
      });

      it.each(['powering-down', 'leaving'] as const)("at the run's start, a mounted Docked %s robot (nothing remembered): dark and home at once", (activity) => {
        registerLocale(WORLD, [dockedAt('r1', startFor('foreground', 'cover'), { activity })]);
        const { el } = mount('r1');
        gsap.set(el, { autoAlpha: 0, immediateRender: true });
        const power = powerOf('r1');
        const shownAtSet: boolean[] = [];
        power.set.mockImplementation(() => shownAtSet.push(isShown(el)));
        startWorkLoop(LOCALE, { now, backHosts: false });
        shownDark(el, power, shownAtSet);
        goesHomeAtOnce();
      });

      it('the old spot is let go at the adopt, so another robot going home may take it', () => {
        registerLocale(WORLD, []);
        const from = startFor('foreground', 'cover');
        const first = spotFor('foreground', from);
        world([dockedAt('r1', from), dockedAt('r2', from)]);
        goHome('r1', 0, 0.25);
        throughPowerDown('r1');
        expect(getHeldSpot('r1')).toEqual(first);
        remount('r1');
        goHome('r2', 0, 0.25);
        throughPowerDown('r2');
        expect(getHeldSpot('r2')).toEqual(first);
      });

      it('it counts as going home, so a second goHome (the cue\'s) is refused; a call back finds it dark and powers it up to end on its entrance', () => {
        registerLocale(WORLD, []);
        world([dockedAt('r1', startFor('foreground', 'cover'))], { body: false });
        goHome('r1', 3, 1.5);
        const { power } = remount('r1');
        expect(goingHome('r1')).toBe(true); // what the stage cues read before they call goHome
        goHome('r1', 30, 0);
        expect(getTimeline('home-r1')!.duration()).toBeCloseTo(POWER_DOWN_SECONDS, 6);
        useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'undocking' });
        emergeOnBar('r1', 2.6);
        expect(get('r1').activity).toBe('emerging');
        expect(getTimeline('wake-r1')!.duration()).toBeCloseTo(2.6 - POWER_UP_SECONDS, 6);
        finish('wake-r1');
        expect(power.up.mock.calls).toEqual([[POWER_UP_SECONDS]]);
      });
    });

    describe('Undocking (called back, the cue not yet seen): it stops and waits for its entrance', () => {
      const undock = (id: string) => useLocaleStore.getState().updateRobot(LOCALE, id, { docking: 'undocking' });

      it("swimming off: the swim is killed, its spot let go, 'emerging' where the store has it, lit by its entrance; the cue leaves it, 'active' sends it from there", () => {
        registerLocale(WORLD, []);
        const from = startFor('foreground', 'cover');
        world([dockedAt('r1', from)]);
        powerOf('r1');
        goHome('r1', 0, 0.25);
        throughPowerDown('r1');
        getTimeline('swim-r1')!.progress(0.5);
        undock('r1');
        const { el, power } = remount('r1');
        expect(getTimeline('swim-r1')).toBeUndefined();
        expect(getTimeline('home-r1')).toBeUndefined();
        expect(getHeldSpot('r1')).toBeUndefined();
        expect(goingHome('r1')).toBe(false);
        expect(get('r1').activity).toBe('emerging');
        expect(isShown(el)).toBe(true);
        const at = get('r1').position;
        expect(distance(xy(el), at)).toBeLessThan(0.01);
        expect(power.set).not.toHaveBeenCalled();
        expect(power.down).not.toHaveBeenCalled();
        expect(power.up.mock.calls).toEqual([[POWER_UP_SECONDS]]);

        emergeOnBar('r1', 2.6); // the cue: not 'offstage', not going home
        expect(getTimeline('slide-r1')).toBeUndefined();
        expect(get('r1').activity).toBe('emerging');
        expect(get('r1').position).toEqual(at);

        land('r1', 'active', 'active');
        expect(get('r1').activity).toBe('transit');
        getTimeline('swim-r1')!.progress(0);
        expect(distance(xy(el), at)).toBeLessThan(0.01);
      });

      it.each([
        ['in its pause', () => { goHome('r1', 3, 0.5); }],
        ['powering down', () => { goHome('r1', 0, 0.25); finish('home-r1'); }],
      ] as const)("%s: it stands 'emerging' where it is, never set dark", (_, toStep) => {
        registerLocale(WORLD, []);
        world([dockedAt('r1', startFor('foreground', 'cover'))], { body: false });
        toStep();
        undock('r1');
        const { el, power } = remount('r1');
        expect(get('r1').activity).toBe('emerging');
        expect(goingHome('r1')).toBe(false);
        expect(getTimeline('home-r1')).toBeUndefined();
        expect(isShown(el)).toBe(true);
        expect(power.set).not.toHaveBeenCalled();
        expect(power.down).not.toHaveBeenCalled();
      });

      it("finishing its job: the job is cut, and it stands 'emerging' where it is, lit, not off to more work", () => {
        dockedAtWork();
        goHome('r1', 0, 0.5);
        undock('r1');
        const at = get('r1').position;
        const { el, power, control } = remount('r1');
        expect(control.unlock).toHaveBeenCalled();
        expect(getTimeline('work-r1')).toBeUndefined();
        expect(get('r1').activity).toBe('emerging');
        expect(get('r1').siteId).toBeUndefined();
        expect(distance(get('r1').position, at)).toBeLessThan(0.01);
        expect(goingHome('r1')).toBe(false);
        expect(getTimeline('bob-wait-r1')).toBeUndefined();
        expect(isShown(el)).toBe(true);
        expect(power.set).not.toHaveBeenCalled();
        land('r1', 'active', 'active'); // it decides from there: still at its site's park, it takes it again
        expect(get('r1').activity).toBe('working');
        expect(getSiteState(get('r1').siteId!)!.heldBy).toBe('r1');
      });
    });

    it("a Docked robot never sent home (in transit) is not taken home by the adopt: going home is the cue's", () => {
      registerLocale(WORLD, []);
      const from = startFor('foreground', 'cover');
      world([{ ...robot('r1', { x: 0, y: 0 }, { activity: 'waiting' }), position: from }], { body: false });
      next('r1');
      useLocaleStore.getState().updateRobot(LOCALE, 'r1', { docking: 'docked' });
      const { power } = remount('r1');
      expect(goingHome('r1')).toBe(false);
      expect(get('r1').activity).toBe('transit');
      expect(power.set).not.toHaveBeenCalled();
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

    it('a restarted run starts afresh: going home is not carried over (an adopt is Task 24m\'s, above)', () => {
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
