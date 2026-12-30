// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi, afterEach } from 'vitest';
import alea from 'alea';
import gsap from 'gsap';

vi.mock('../engine/beatClock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/beatClock')>();
  return { ...actual, subscribeToMeasure: vi.fn(actual.subscribeToMeasure), getCurrentMeasure: vi.fn(actual.getCurrentMeasure) };
});

import {
  SIM_SEED_COORDS,
  simNoiseMap,
  buildSongSimRoster,
  runSongSim,
  tallySongRun,
  formatSongReport,
  type SongSimWorld,
  percentile,
  SIM_LOOP_SECONDS,
  SIM_LOOP_BPMS,
  COOLDOWN_CANDIDATES,
  clampedCooldown,
  buildLoopWorld,
  simBodies,
  runLoopSim,
  runReadinessSim,
  formatReadinessReport,
  formatDoorReport,
  formatOutOfSightReport,
  songLoopStep,
  type LifecycleStep,
  type LoopSimEvent,
  type LoopSimOptions,
  type LoopSimResult,
  type LoopSimWorld,
  type ReadinessRow,
  type ReadinessSeedRow,
  type SimBody,
} from './lifecycleSim';
import {
  recallLeadBars,
  stepSongLifecycle,
  type RobotLifecycleSnapshot,
  type SongLifecycleSnapshot,
} from './robotSystems';
import { songOf, songPlace } from '../engine/songForm';
import { castingOf } from '../engine/songSingers';
import { CAST_ROWS } from '../data/songTables';
import { outOn } from '../engine/sectionGroups';
import { resolveBands, songBandsOf } from '../data/bands/resolveBands';
import type { LaidSection, SectionType, SingerCast, Song, SongState } from '../types/song';
import { robotLoadToLimits } from '../utils/audioBudget';
import {
  firstPlaces,
  generateGemSeed,
  generateRobotRosterBaseline,
  generateSongStart,
  generateSpawnPosition,
  songStartState,
  spawnInitialCompanies,
  spawnInitialRoster,
} from './spawnSystem';
import { placeDistrict } from './districts';
import { eligibleWorkSites, type WorkSite } from './workSites';
import { coverFromShapes, nearestExit, rowCovers } from './cover';
import { midgroundSilhouettes } from './midgroundSilhouettes';
import { buildTerrainProfile } from './terrainProfile';
import { bandSpot, bodyScaleOf, heldSpot, planFromPark, slideRest, stopOff, type Ground, type HeldSpot } from './siteAndSpot';
import { goHomePause, leaveTo, leavesOtherWay, slideOutSpread } from './stageCues';
import { robotBoxAt } from '../animation/layerSwitch';
import { positionForCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { getRobotGem } from '../components/robot/gem/polygon';
import type { SolidShape } from '../utils/svgElementSolid';
import type { Box } from '../types/Box';
import type { Vec2 } from '../types/Vec2';
import { siteCooldown } from './siteChoice';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import { subscribeToMeasure, getCurrentMeasure } from '../engine/beatClock';
import { useLocaleStore } from '../stores/localeStore';
import { getLocaleNoiseMap } from '../utils/noiseMaps';
import { DockingState, JobType, type Robot } from '../types/Robot';
import type { Actor } from '../types/Actor';
import {
  AUDIO_LOAD_PRESETS,
  MAX_ROBOTS,
  SWIM_SPEED,
  POWER_DOWN_SECONDS,
  WAIT_RETRY_SECONDS,
  BEATS_PER_MEASURE,
  BACK_HOSTS_ENABLED,
  EXIT_FADE_MIN_STEPS,
  SLIDE_OUT_WAIT_SHARE,
} from '../constants';

// ========================================
// HELPERS
// ========================================

/** A few real seeds — enough to exercise the whole pipeline without the full grid's cost. */
const FEW_COORDS = SIM_SEED_COORDS.slice(0, 4);

function registerLocale(id: string, x: number, y: number): void {
  useLocaleStore.getState().addLocale('pelagos', {
    id,
    attenuationStyleId: 'pelagos',
    name: id,
    coordinates: { x, y },
    dayStartTimestamp: Date.now(),
    createdAtMeasure: 0,
    robots: [],
    actors: [],
    companies: [],
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

// ========================================
// TESTS
// ========================================

describe('lifecycleSim', () => {
  describe('the seed grid', () => {
    it('is the districts 121-coordinate grid: x and y each over -200..200 in steps of 40', () => {
      expect(SIM_SEED_COORDS).toHaveLength(121);
      const axis = [-200, -160, -120, -80, -40, 0, 40, 80, 120, 160, 200];
      expect(new Set(SIM_SEED_COORDS.map((c) => c.x))).toEqual(new Set(axis));
      expect(new Set(SIM_SEED_COORDS.map((c) => c.y))).toEqual(new Set(axis));
      expect(new Set(SIM_SEED_COORDS.map((c) => `${c.x}:${c.y}`)).size).toBe(121);
    });
  });

  describe('the sim roster against the real spawn', () => {
    /** What the song step reads of a robot, less its id and hold: the fields spawn and the song sim both set. */
    const songFields = (s: SongLifecycleSnapshot | Robot) => ({
      docking: s.docking,
      batteryLevel: s.batteryLevel,
      companyId: s.companyId,
      entersAtMeasure: s.entersAtMeasure,
      exitsAtMeasure: s.exitsAtMeasure,
    });

    // Roadmap 97 Task 31: spawn starts on the opener, and buildSongSimRoster matches it (it matched buildShiftSimRoster
    // from roadmap 94 Task 23 until then).
    it('the song sim roster matches the real spawn path robot for robot — spawnInitialRoster, same coordinates', () => {
      const x = 40;
      const y = -80;
      const localeId = 'lifecycle-sim-parity';
      registerLocale(localeId, x, y);
      spawnInitialRoster(localeId);
      spawnInitialCompanies(localeId);
      const locale = useLocaleStore.getState().getLocaleById(localeId)!;
      const real = locale.robots;

      const sim = buildSongSimRoster(simNoiseMap(x, y), { bpm: 60, worldKey: `${x}:${y}` });
      expect(sim.roster.map(songFields)).toEqual(real.map(songFields));
      // The song too: the same section, its groups the same robots by roster index (groups: HOW_BUSY Task 12).
      const byIndex = (ids: readonly string[], roster: readonly { id: string }[]) => ids.map((id) => roster.findIndex((r) => r.id === id));
      // The singers are mapped as the groups are (THE_SINGER Task 37): each by its roster index.
      const indexed = (section: LaidSection, roster: readonly { id: string }[]) => ({
        ...section,
        groups: section.groups.map((group) => ({ ...group, ids: byIndex(group.ids, roster) })),
        singers: section.singers.map((singer) => ({ ...singer, id: byIndex([singer.id], roster)[0] })),
      });
      expect(indexed(locale.song!.section, real)).toEqual(indexed(sim.song.section, sim.roster));

      // Guard against a coincidental pass on defaults: this seed must actually vary, out and home, with both moves.
      expect(new Set(real.filter((r) => r.docking === DockingState.Docked).map((r) => r.batteryLevel)).size).toBeGreaterThan(1);
      expect(real.some((r) => r.docking === DockingState.Active && r.exitsAtMeasure !== undefined)).toBe(true);
      expect(real.some((r) => r.docking === DockingState.Docked && r.entersAtMeasure !== undefined)).toBe(true);
    });

    // Even World Draws T3 (docs/specs/EVEN_WORLD_DRAWS.md §1.1), re-pinned at roadmap 94 Task 23 and again at roadmap
    // 97 Task 31: spawn starts on the opener, so it agrees with the song sim roster.
    describe('the roster draws (Even World Draws T3)', () => {
      it('spawn and the song sim make the same draws: docking, battery and moves agree index for index on 30 grid worlds', () => {
        const activeCounts = new Set<number>();
        for (const [i, { x, y }] of SIM_SEED_COORDS.slice(0, 30).entries()) {
          const localeId = `even-world-roster-parity-${i}`;
          registerLocale(localeId, x, y);
          spawnInitialRoster(localeId);
          spawnInitialCompanies(localeId);
          const real = useLocaleStore.getState().getLocaleById(localeId)!.robots;
          expect(buildSongSimRoster(simNoiseMap(x, y), { bpm: 60, worldKey: `${x}:${y}` }).roster.map(songFields), `${x}:${y}`).toEqual(real.map(songFields));
          activeCounts.add(real.filter((r) => r.docking === DockingState.Active).length);
        }
        // Not vacuous: the worlds compared start with several different numbers of robots out.
        expect(activeCounts.size).toBeGreaterThan(3);
      });
    });

    it('uses the same noise map the live locale would (no attenuation-style override)', () => {
      const live = getLocaleNoiseMap('lifecycle-sim-noise-check', 120, 160);
      const sim = simNoiseMap(120, 160);
      for (const [a, b] of [[0, 0], [3.7, -12.1], [100, 42]]) expect(sim(a, b)).toBe(live(a, b));
    });
  });

  describe('percentile (nearest-rank)', () => {
    it('picks the nearest-rank value from an unsorted list', () => {
      const xs = [10, 1, 9, 2, 8, 3, 7, 4, 6, 5];
      expect(percentile(xs, 10)).toBe(1);
      expect(percentile(xs, 50)).toBe(5);
      expect(percentile(xs, 90)).toBe(9);
      expect(percentile(xs, 100)).toBe(10);
    });

    it('handles a single value and leaves its input unsorted', () => {
      expect(percentile([4], 10)).toBe(4);
      const xs = [3, 1, 2];
      percentile(xs, 50);
      expect(xs).toEqual([3, 1, 2]);
    });

    it('throws on an empty list rather than returning undefined as a number', () => {
      expect(() => percentile([], 50)).toThrow();
    });
  });
});

// ========================================
// THE SONG SIM (roadmap 97 Task 26, docs/specs/SONG_FORM.md §5.1)
// ========================================

/** The setlist's length, read off songOf alone: the first song after the opener to come round again. Two slots of a
 *  setlist are never alike, so the first match is the setlist's size. */
function setlistLength(worldKey: string): number {
  const first = JSON.stringify(songOf(worldKey, 1));
  const k = [1, 2, 3, 4, 5, 6].find((n) => JSON.stringify(songOf(worldKey, 1 + n)) === first);
  if (k === undefined) throw new Error(`no setlist found for ${worldKey}`);
  return k;
}

/** Out: Active or Recalled, so heard in the world. */
const isOutDocking = (d: DockingState) => d === DockingState.Active || d === DockingState.Recalled;

describe('the song sim (roadmap 97 Task 26)', () => {
  const ONE = { x: 40, y: -80 };
  const keyOf = ({ x, y }: { x: number; y: number }) => `${x}:${y}`;

  it('buildSongSimRoster is generateSongStart, robot for robot, under sim ids, the groups named by them', () => {
    for (const { x, y } of FEW_COORDS) {
      for (const bpm of [20, 60, 200]) {
        const env = { bpm, worldKey: `${x}:${y}` };
        const { roster, song } = buildSongSimRoster(simNoiseMap(x, y), env);
        const start = generateSongStart(simNoiseMap(x, y), { ...env, startMeasure: 0 });
        expect(roster).toHaveLength(MAX_ROBOTS);
        roster.forEach((r, i) => {
          const { id, ...rest } = r;
          expect(id).toBe(`sim-${i}`);
          expect(rest).toEqual(start.entries[i]);
        });
        expect(song).toEqual(songStartState(start.section, roster.map((r) => r.id)));
        const ids = new Set(roster.map((r) => r.id));
        expect(song.section.groups.length).toBeGreaterThan(0);
        expect(song.section.groups.flatMap((g) => g.ids).every((id) => ids.has(id))).toBe(true);
      }
    }
  });

  it('buildSongSimRoster starts on the song and section a pin names, as the start does (CHORD_GRAMMAR Task 40a)', () => {
    for (const { x, y } of FEW_COORDS) {
      const env = { bpm: 60, worldKey: `${x}:${y}`, pin: { progressions: {}, song: '2', section: '3' } };
      const { roster, song } = buildSongSimRoster(simNoiseMap(x, y), env);
      expect(song.songIndex, `${x}:${y}`).toBe(2);
      expect(song.section.index, `${x}:${y}`).toBe(2);
      const start = generateSongStart(simNoiseMap(x, y), { ...env, startMeasure: 0 });
      expect(song).toEqual(songStartState(start.section, roster.map((r) => r.id), start.songIndex));
    }
  });

  it("buildSongSimRoster and runSongSim hand the bands through: under Trench's the same worlds lay other maps than under Classic's, from the start", () => {
    const TRENCH = songBandsOf(resolveBands('trench', {}));
    const classic = runSongSim({ coords: FEW_COORDS, bpm: 60 });
    const trench = runSongSim({ coords: FEW_COORDS, bpm: 60, bands: TRENCH });
    /** Each laid section's map, in the order laid. */
    const maps = (w: SongSimWorld) => w.frames.filter((f) => f.measure === f.song.section.start).map((f) => f.song.section.map);
    FEW_COORDS.forEach(({ x, y }, i) => {
      const key = `${x}:${y}`;
      expect(trench[i].frames[0].song.section.map, key).not.toEqual(classic[i].frames[0].song.section.map);
      expect(trench[i].frames[0].song, key).toEqual(buildSongSimRoster(simNoiseMap(x, y), { bpm: 60, worldKey: key, bands: TRENCH }).song);
      expect(maps(trench[i]), key).not.toEqual(maps(classic[i]));
    });
  });

  it('one world: the start, then every measure stepSongLifecycle gives, through the opener and one whole setlist', () => {
    for (const bpm of [20, 60, 200]) {
      const env = { bpm, worldKey: keyOf(ONE) };
      const [world] = runSongSim({ coords: [ONE], bpm });
      expect({ x: world.x, y: world.y, bpm: world.bpm }).toEqual({ ...ONE, bpm });

      let { roster, song } = buildSongSimRoster(simNoiseMap(ONE.x, ONE.y), env);
      expect(world.robots).toEqual(roster.map((r) => ({ id: r.id, companyId: r.companyId })));
      expect(world.frames[0]).toEqual({ measure: 0, song, docking: roster.map((r) => r.docking) });
      for (let n = 1; n < world.frames.length; n++) {
        ({ roster, song } = stepSongLifecycle(roster, song, n, env));
        expect(world.frames[n], `@${bpm} measure ${n}`).toEqual({ measure: n, song, docking: roster.map((r) => r.docking) });
      }
      // It ends on the first bar of the song after the setlist: the opener and every slot have played, gaps included.
      const last = world.frames[world.frames.length - 1];
      expect({ songIndex: last.song.songIndex, index: last.song.section.index, start: last.song.section.start }).toEqual({
        songIndex: 1 + setlistLength(keyOf(ONE)),
        index: 0,
        start: last.measure,
      });
      expect(world.frames.slice(0, -1).every((f) => f.song.songIndex < 1 + setlistLength(keyOf(ONE)))).toBe(true);
    }
  });

  it.each([60, 120])(
    'over the grid at %i BPM: every bar of a section has a group out on it and somebody out, nobody is out in a gap, and somebody is out on both sides of every join inside a song',
    (bpm) => {
      const worlds = runSongSim({ coords: SIM_SEED_COORDS, bpm });
      expect(worlds).toHaveLength(SIM_SEED_COORDS.length);
      let gapMeasures = 0;
      let sectionBars = 0;
      let joins = 0;
      // THE_CATALOGUE Task 18: the endings are in the rows. Each ending chorus and each break after a master fade read,
      // counted once, by the measure it begins on.
      const endings = { thin: new Set<string>(), fade: new Set<string>(), faded: new Set<string>() };
      for (const w of worlds) {
        const key = keyOf(w);
        expect(new Set(w.frames.map((f) => f.song.songIndex)).size, key).toBe(2 + setlistLength(key));
        w.frames.forEach((f, i) => {
          const { ending, faded, start } = f.song.section;
          if (ending) endings[ending].add(`${key}@${start}`);
          if (faded) endings.faded.add(`${key}@${start}`);
          const shape = songOf(key, f.song.songIndex).sections;
          const inGap = f.song.section.index >= shape.length;
          const out = f.docking.filter(isOutDocking).length;
          if (inGap) {
            gapMeasures++;
            expect(out, `${key} measure ${f.measure} (a gap)`).toBe(0);
            expect(f.song.section.groups, `${key} measure ${f.measure}`).toEqual([]);
            return;
          }
          sectionBars++;
          const at = `${key} measure ${f.measure} (${shape[f.song.section.index].type})`;
          expect(out, at).toBeGreaterThan(0);
          expect(outOn(f.song.section, f.measure).length, at).toBeGreaterThan(0);
          // CHORD_GRAMMAR Task 40b: on a section's first bar after its song's first, a robot out on the bar before is
          // still out, so no section inside a song goes home to nothing.
          const before = w.frames[i - 1];
          if (f.measure !== start || f.song.section.index === 0 || before?.song.songIndex !== f.song.songIndex) return;
          joins++;
          expect(f.docking.filter((d, r) => isOutDocking(d) && isOutDocking(before.docking[r])).length, `${at}: the join`).toBeGreaterThan(0);
        });
      }
      // Not vacuous: every world has gaps, the bars of sections run to tens of thousands, and every song has joins.
      expect(gapMeasures).toBeGreaterThan(worlds.length * 4 * 2);
      expect(sectionBars).toBeGreaterThan(worlds.length * 200);
      expect(joins).toBeGreaterThan(worlds.length * 15);
      // Not vacuous for the endings: over 121 worlds of three or four rolled songs each, ENDING_ODDS gives each kind
      // about 60; every master fade is followed by its faded break.
      expect(endings.thin.size).toBeGreaterThan(30);
      expect(endings.fade.size).toBeGreaterThan(30);
      expect(endings.faded.size).toBe(endings.fade.size);
    },
    120_000,
  );

  // THE_SINGER Task 38: the docking machine reads a singer's spell as it reads a group's, so a song's singers come and go
  // on the form's bar lines. Read off the song sim, on the casting the form draws for each song (castingOf).
  it.each([60, 120])(
    "over the grid at %i BPM: a singer is out on every bar of its spell and home on every other, comes out on its spell's first bar and goes home on the bar after its run, and the main singer comes out the bar before its song and is recalled the lead before its last bar (THE_SINGER Task 38)",
    (bpm) => {
      const worlds = runSongSim({ coords: SIM_SEED_COORDS, bpm });
      const lead = recallLeadBars(bpm);
      const wrong: string[] = [];
      const bars = { main: 0, chorus: 0, bridge: 0 };
      const comes = { main: 0, chorus: 0, bridge: 0 };
      const goes = { main: 0, chorus: 0, bridge: 0 };
      let opened = 0;
      let closed = 0;
      let leftEarly = 0;
      for (const w of worlds) {
        const key = keyOf(w);
        const index = new Map(w.robots.map((r, i) => [r.id, i]));
        w.frames.forEach((f, t) => {
          const { songIndex, section } = f.song;
          const shape = songOf(key, songIndex).sections;
          // The break lays no singer, so it reads as a spell nobody has: its singers are home, the song's last run landed
          // Docked on its first bar.
          const before = w.frames[t - 1];
          const casting = castingOf(key, songPlace(key, songIndex), w.robots);
          for (const [cast, id] of Object.entries(casting.singers) as [SingerCast, string][]) {
            const i = index.get(id)!;
            const at = `${key} @${bpm} measure ${f.measure} ${cast} ${id}`;
            const laid = section.singers.find((s) => s.id === id);
            const inSpell = laid !== undefined && laid.from <= f.measure && f.measure <= laid.to;
            if (isOutDocking(f.docking[i]) !== inSpell) wrong.push(`${at}: ${f.docking[i]} against a spell ${laid?.from}-${laid?.to}`);
            if (inSpell) bars[cast]++;
            if (laid && laid.from !== section.start) wrong.push(`${at}: a spell from ${laid.from}, not its section's first bar ${section.start}`);
            if (before === undefined) continue;
            // A section the cast's players are in: the main singer's every one, the chorus singer's a chorus or a section
            // that borrows its players, the bridge singer's a bridge or one that does.
            const hasCast = (state: SongState) => {
              const row = CAST_ROWS[songOf(key, state.songIndex).sections[state.section.index]?.type ?? 'verse'];
              return cast === 'main' || 'borrows' in row || row.out.includes(cast);
            };
            // Out on its spell's first bar, after one bar Undocking (or already out: its run goes on).
            if (before.docking[i] === DockingState.Undocking && f.docking[i] === DockingState.Active) {
              if (laid?.from !== f.measure) wrong.push(`${at}: landed Active off its spell's first bar`);
              if (!hasCast(f.song)) wrong.push(`${at}: landed Active in a section without its players`);
              comes[cast]++;
            }
            // Home on the bar after its run: the section playing the bar before had its spell end there.
            if (before.docking[i] === DockingState.Recalled && f.docking[i] === DockingState.Docked) {
              if (before.song.section.singers.find((s) => s.id === id)?.to !== f.measure - 1) wrong.push(`${at}: landed Docked off the bar after its spell`);
              if (!hasCast(before.song)) wrong.push(`${at}: landed Docked after a section without its players`);
              goes[cast]++;
            }
          }
          const main = casting.singers.main;
          if (main === undefined || section.index >= shape.length) return;
          const i = index.get(main)!;
          const last = shape.length - 1;
          // The bar before its song's first: Undocking, then Active on it (from the break before, so not song 0).
          if (songIndex > 0 && section.index === 0 && f.measure === section.start) {
            opened++;
            if (before.docking[i] !== DockingState.Undocking || f.docking[i] !== DockingState.Active) wrong.push(`${key} @${bpm} song ${songIndex}: the main singer ${before.docking[i]} then ${f.docking[i]} on the song's first bar`);
          }
          // The lead before the last bar of its spell: Active, then Recalled from the lead on, home the bar after. That bar
          // is the song's last, but where a thinning fade lets the chorus sing the ending chorus, the main singer leaves with
          // the first group to go (spec §1.11), partway through the ending.
          if (section.index === last && f.measure === section.start) {
            const end = section.singers.find((s) => s.id === main)!.to;
            if (end === section.start + section.bars - 1) closed++;
            else {
              leftEarly++;
              if (section.ending !== 'thin') wrong.push(`${key} @${bpm} song ${songIndex}: the main singer leaves early without a thinning fade`);
            }
            const [early, recalled, home] = [end - lead - 1, end - lead, end + 1].map((m) => w.frames[m].docking[i]);
            if (early !== DockingState.Active || recalled !== DockingState.Recalled || home !== DockingState.Docked) {
              wrong.push(`${key} @${bpm} song ${songIndex}: the main singer ${early}, ${recalled}, then ${home} around its last bar ${end}`);
            }
          }
        });
      }
      expect(wrong).toEqual([]);
      // Not vacuous: the main and chorus singers sing on thousands of bars and come and go hundreds of times, the bridge
      // singer (the casting `three`, a third of the songs of the worlds with three freelancers) on hundreds and tens; songs
      // open and close on the main singer, and some thin to an ending the chorus singer sings.
      for (const [cast, least] of [['main', 100], ['chorus', 100], ['bridge', 10]] as const) {
        expect(bars[cast], cast).toBeGreaterThan(least * 10);
        expect(comes[cast], cast).toBeGreaterThan(least);
        expect(goes[cast], cast).toBeGreaterThan(least);
      }
      expect(opened).toBeGreaterThan(worlds.length * 2);
      expect(closed).toBeGreaterThan(worlds.length * 2);
      expect(leftEarly).toBeGreaterThan(5);
    },
    120_000,
  );

  it.each([60, 120])(
    "over the grid at %i BPM: every bar of a connector has its neighbour's players out, the section before's on its last bar for an outro, the section after's on its first for an intro (CHORD_GRAMMAR Task 18)",
    (bpm) => {
      const worlds = runSongSim({ coords: SIM_SEED_COORDS, bpm });
      const seen = { before: 0, next: 0 };
      for (const w of worlds) {
        const key = keyOf(w);
        const byMeasure = new Map(w.frames.map((f) => [f.measure, f]));
        for (const f of w.frames) {
          const { songIndex, section } = f.song;
          const drawn = songOf(key, songIndex).sections[section.index];
          if (drawn?.connector === undefined) continue;
          const row = CAST_ROWS[drawn.type];
          if (!('borrows' in row)) throw new Error(`${key}: the connector ${drawn.type} borrows nothing`);
          // The neighbour as the frames laid it: the section before on its last bar, the section after on its first.
          const edge = row.borrows === 'before' ? section.start - 1 : section.start + section.bars;
          const beside = byMeasure.get(edge);
          const at = `${key} measure ${f.measure} (${drawn.type}, beside measure ${edge})`;
          expect(beside, at).toBeDefined();
          expect(beside!.song.section.index, at).toBe(section.index + (row.borrows === 'before' ? -1 : 1));
          const players = outOn(beside!.song.section, edge);
          expect(players.length, at).toBeGreaterThan(0);
          expect(outOn(section, f.measure).sort(), at).toEqual([...players].sort());
          if (f.measure === section.start) seen[row.borrows]++;
        }
      }
      // Not vacuous: over 121 worlds of four or five songs, both outros and intros are laid by the hundred.
      expect(seen.before).toBeGreaterThan(100);
      expect(seen.next).toBeGreaterThan(20);
    },
    120_000,
  );

  it('is pure: the same options give the same result, and no store and no clock is read', () => {
    const a = runSongSim({ coords: [ONE, { x: -200, y: 80 }], bpm: 97 });
    const getState = vi.spyOn(useLocaleStore, 'getState');
    const b = runSongSim({ coords: [ONE, { x: -200, y: 80 }], bpm: 97 });
    expect(b).toEqual(a);
    expect(getState).not.toHaveBeenCalled();
    expect(subscribeToMeasure).not.toHaveBeenCalled();
    expect(getCurrentMeasure).not.toHaveBeenCalled();
  });
});

// ========================================
// THE SONG RUN'S ROWS (roadmap 97 Task 27, docs/specs/SONG_FORM.md §5.3)
// ========================================

/**
 * A hand-built trace of two whole songs and the first bar of a third, at 4 BPM so a bar is 60 seconds. Seven robots:
 * r0 and r1 company A; r2, r5 and r6 company B; r3 and r4 freelancers. A section is laid with its groups, each with its
 * spell (whole, unless a range is given), so a section's players are more than its group in front. r3 has a spell
 * partway through song 1's verse (its last three bars) and r5 and r6 spells in song 1's chorus and outro, but they stay
 * Docked there (the tally reads the laid spells and the dockings apart); r4 has a spell in the opener's intro only, so
 * none in the setlist, and stays Docked.
 *
 *   measure   0  1  2  3  4  5  6  7  8  9  10 11 12 13 14
 *   song 0    intro chorus  outro gap
 *             [r3 r4] [r0 r1] [r0 r1]
 *   song 1                   verse (5 bars) chorus outro gap
 *                            [r2] [r3 7-9]  [r0 r1] [r3] [r5 r6] (both)
 *   song 2                                                   verse [r2]
 */
function handTrace(): SongSimWorld {
  const sec = (type: SectionType) => ({ type, written: { key: 'C' as const, roles: [] }, chords: [], passes: 1, dial: 0, band: 'low' as const, colours: 1 as const });
  const songs: Song[] = [
    { shapeId: 'opener', character: 'hymn', sections: [sec('intro'), sec('chorus'), sec('outro')], ending: 'outro' },
    { shapeId: 'back-to-verse', character: 'hymn', sections: [sec('verse'), sec('chorus'), sec('outro')], ending: 'outro' },
    { shapeId: 'bridge', character: 'hymn', sections: [sec('verse')], ending: 'outro' },
  ];
  /** A group: out for the whole section, unless its spell is given. */
  type Group = { ids: string[]; spell?: [number, number] };
  const g = (ids: string[], spell?: [number, number]): Group => ({ ids, spell });
  const laid = (songIndex: number, index: number, start: number, bars: number, groups: Group[]): SongState => ({
    songIndex,
    section: {
      index,
      start,
      bars,
      hold: 1,
      map: groups.length > 0 ? [50, 50] : [],
      take: groups.length > 0 ? 1 : 0,
      groups: groups.map(({ ids, spell: [from, to] = [start, start + bars - 1] }) => ({ ids, from, to, weight: 1 })),
      singers: [],
    },
  });
  const chorus1 = [g(['r0', 'r1']), g(['r3']), g(['r5', 'r6'])];
  const plan = [
    laid(0, 0, 0, 1, [g(['r3', 'r4'])]),
    laid(0, 1, 1, 2, [g(['r0', 'r1'])]),
    laid(0, 2, 3, 1, [g(['r0', 'r1'])]),
    laid(0, 3, 4, 1, []),
    laid(1, 0, 5, 5, [g(['r2']), g(['r3'], [7, 9])]),
    laid(1, 1, 10, 2, chorus1),
    laid(1, 2, 12, 1, chorus1),
    laid(1, 3, 13, 1, []),
    laid(2, 0, 14, 1, [g(['r2'])]),
  ];
  const letters: Record<string, DockingState> = { D: DockingState.Docked, U: DockingState.Undocking, A: DockingState.Active, R: DockingState.Recalled };
  const timelines = {
    r0: 'DAARDDDDDUAARDD',
    r1: 'DARRDDDDDUARRDD',
    r2: 'DDDDUAAARRDDDUA',
    r3: 'ARDDDDDDDUAARDD',
    r4: 'DDDDDDDDDDDDDDD',
    r5: 'DDDDDDDDDDDDDDD',
    r6: 'DDDDDDDDDDDDDDD',
  };
  const ids = Object.keys(timelines) as (keyof typeof timelines)[];
  const companyOf: Record<string, string | undefined> = { r0: 'A', r1: 'A', r2: 'B', r5: 'B', r6: 'B' };
  return {
    x: 0,
    y: 0,
    bpm: BEATS_PER_MEASURE,
    robots: ids.map((id) => ({ id, ...(companyOf[id] ? { companyId: companyOf[id] } : {}) })),
    songs,
    frames: Array.from({ length: 15 }, (_, measure) => ({
      measure,
      song: plan.find((s) => measure >= s.section.start && measure < s.section.start + s.section.bars)!,
      docking: ids.map((id) => letters[timelines[id][measure]]),
    })),
  };
}

describe("the song run's rows (roadmap 97 Task 27)", () => {
  const LIGHT = robotLoadToLimits(AUDIO_LOAD_PRESETS.light).maxAudibleRobots;
  const spread = (count: number, least: number, median: number, most: number) => ({ count, least, median, most });

  it('a hand-built two-song trace gives the rows worked out by hand', () => {
    expect(LIGHT).toBe(4);
    expect(tallySongRun([handTrace()])).toEqual({
      bpm: BEATS_PER_MEASURE,
      worlds: 1,
      // Song 0: 1 + 2 + 1 bars = 240 s; song 1: 5 + 2 + 1 bars = 480 s, past 7 minutes. Song 2 is not whole.
      songSeconds: [
        { shapeId: 'opener', seconds: spread(1, 240, 240, 240) },
        { shapeId: 'back-to-verse', seconds: spread(1, 480, 480, 480) },
      ],
      twoToSevenShare: 0.5,
      openerToChorus: spread(1, 60, 60, 60),
      lightTier: LIGHT,
      // Every laid section of a whole song, in section-type order: the robots it has a spell for, a spell partway
      // included (song 1's verse: r2, and r3 from its third bar); the Light tier sounds at most four of them.
      casts: [
        { type: 'intro', cast: spread(1, 2, 2, 2), light: spread(1, 2, 2, 2) },
        { type: 'verse', cast: spread(1, 2, 2, 2), light: spread(1, 2, 2, 2) },
        { type: 'chorus', cast: spread(2, 2, 2, 5), light: spread(2, 2, 2, 4) },
        { type: 'outro', cast: spread(2, 2, 2, 5), light: spread(2, 2, 2, 4) },
      ],
      // Only song 1 is whole with both: its chorus has spells for five, its verse for two.
      chorusAgainstVerse: { songs: 1, larger: 1, equal: 0, smaller: 0 },
      // The setlist's bars are measures 5 to 13 (song 1 and its gap): 9. Out = Active or Recalled.
      outShare: {
        companies: spread(2, 3 / 9, 3 / 9, 5 / 9),
        freelancers: spread(1, 3 / 9, 3 / 9, 3 / 9),
        robots: spread(7, 0, 3 / 9, 5 / 9),
      },
      // r4: its one spell is in the opener. r3, r5 and r6 have spells in song 1 behind its sections' groups in front.
      neverCast: 1,
      // A stint is a landing on Active (or Active at the start) to its recall, by the section playing on the landing.
      // r2's landing on 14 never turns and is not counted.
      turnSeconds: [
        { type: 'intro', count: 1, median: 60, lowestTenth: 60 },
        { type: 'verse', count: 1, median: 180, lowestTenth: 180 },
        { type: 'chorus', count: 5, median: 120, lowestTenth: 60 },
      ],
    });
  });

  it('pools worlds: two copies of the trace double every count and keep every spread', () => {
    const one = tallySongRun([handTrace()]);
    const two = tallySongRun([handTrace(), handTrace()]);
    expect(two.worlds).toBe(2);
    expect(two.neverCast).toBe(2);
    expect(two.songSeconds.map((s) => s.seconds.count)).toEqual([2, 2]);
    expect(two.turnSeconds.map((t) => t.count)).toEqual([2, 2, 10]);
    expect(two.chorusAgainstVerse).toEqual({ songs: 2, larger: 1, equal: 0, smaller: 0 });
    expect(two.outShare.robots).toEqual({ ...one.outShare.robots, count: 14 });
    expect(two.casts.map((c) => c.cast.median)).toEqual(one.casts.map((c) => c.cast.median));
  });

  it('counts an equal and a smaller chorus against its verse, by the robots each has a spell for, and a song with no verse not at all', () => {
    const w = handTrace();
    /** Song 1's verse with spells for `ids`, in two groups, the second partway. */
    const verseOf = (ids: string[]) =>
      w.frames.map((f) => {
        if (f.song.songIndex !== 1 || f.song.section.index !== 0) return f;
        const groups = [
          { ids: ids.slice(0, 1), from: 5, to: 9, weight: 1 },
          { ids: ids.slice(1), from: 8, to: 9, weight: 1 },
        ];
        return { ...f, song: { ...f.song, section: { ...f.song.section, groups } } };
      });
    expect(tallySongRun([{ ...w, frames: verseOf(['r2', 'r4', 'r5', 'r6', 'r0', 'r1']) }]).chorusAgainstVerse).toEqual({ songs: 1, larger: 0, equal: 0, smaller: 1 });
    expect(tallySongRun([{ ...w, frames: verseOf(['r0', 'r1', 'r2', 'r3', 'r4']) }]).chorusAgainstVerse).toEqual({ songs: 1, larger: 0, equal: 1, smaller: 0 });
  });

  it('reads the same row from a trace that starts three measures later', () => {
    const w = handTrace();
    const later = w.frames.map((f) => {
      const { start, groups } = f.song.section;
      const section = { ...f.song.section, start: start + 3, groups: groups.map((g) => ({ ...g, from: g.from + 3, to: g.to + 3 })) };
      return { ...f, measure: f.measure + 3, song: { ...f.song, section } };
    });
    expect(tallySongRun([{ ...w, frames: later }])).toEqual(tallySongRun([w]));
  });

  it('refuses no worlds, and worlds at two tempos', () => {
    expect(() => tallySongRun([])).toThrow();
    expect(() => tallySongRun([handTrace(), { ...handTrace(), bpm: 60 }])).toThrow();
  });

  it("runSongSim's worlds carry the songs they played, as songOf draws them", () => {
    const [w] = runSongSim({ coords: [{ x: 40, y: -80 }], bpm: 60 });
    const last = w.frames[w.frames.length - 1].song.songIndex;
    expect(w.songs).toEqual(Array.from({ length: last + 1 }, (_, i) => songOf('40:-80', i)));
  });

  it("runSongSim's songs are read in its bands: under Trench's, songOf's in Trench's, their dials not Classic's (CHORD_GRAMMAR Task 32)", () => {
    const TRENCH = songBandsOf(resolveBands('trench', {}));
    const [w] = runSongSim({ coords: [{ x: 40, y: -80 }], bpm: 60, bands: TRENCH });
    const last = w.frames[w.frames.length - 1].song.songIndex;
    expect(w.songs).toEqual(Array.from({ length: last + 1 }, (_, i) => songOf('40:-80', i, undefined, TRENCH)));
    // Not vacuous: some section's dial differs from Classic's.
    const dials = (songs: readonly Song[]) => songs.flatMap((song) => song.sections.map((s) => s.dial));
    expect(dials(w.songs)).not.toEqual(dials(Array.from({ length: last + 1 }, (_, i) => songOf('40:-80', i))));
  });

  it('formatSongReport prints the four tables, a line a tempo (a line a tempo and section type for the casts and turns)', () => {
    const row = tallySongRun([handTrace()]);
    const blocks = formatSongReport([row]).split('\n\n');
    expect(blocks).toHaveLength(4);
    const [songs, casts, out, turns] = blocks.map((b) => b.split('\n'));
    expect(songs).toEqual([
      '| BPM | opener | back-to-verse | 2–7 min | Opener to its chorus |',
      '|---|---|---|---|---|',
      '| 4 | 1: 4:00, 4:00, 4:00 | 1: 8:00, 8:00, 8:00 | 50.0 % | 1:00, 1:00, 1:00 |',
    ]);
    expect(casts).toHaveLength(2 + 4);
    expect(casts[4]).toBe('| 4 | chorus | 2 | 2, 2, 5 | 2, 2, 4 |');
    expect(out).toEqual([
      out[0],
      out[1],
      '| 4 | 1 larger, 0 equal, 0 smaller | 33.3 %, 33.3 %, 55.6 % | 33.3 %, 33.3 %, 33.3 % | 0.0 %, 33.3 %, 55.6 % | 1 |',
    ]);
    expect(turns).toHaveLength(2 + 3);
    expect(turns[4]).toBe('| 4 | chorus | 5 | 120, 60 |');
  });
});

// ========================================
// LOOP SIM (Phase 43 Task 15; roadmap 107 Task 25: it leaves by going home, docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13)
// ========================================

const VENT = JobType.VentExtraction;
const SURVEY = JobType.AcousticSurvey;

/** The draw key the hand-worked runs use. */
const LOCALE = 'scenario';

/** A work site stub at `park` (a robot centre), worked from the front row unless `depth` is the back. */
function site(id: string, jobs: JobType[], park: Vec2, depth: WorkSite['depth'] = 'foreground'): WorkSite {
  return { id, depth, jobs, bounds: { x0: park.x - 20, y0: park.y, x1: park.x + 20, y1: park.y + 20 }, park, points: [park, park], paths: { outline: [park, park] } };
}

/** A solid rect, for a row's cover. */
function solid(x0: number, y0: number, x1: number, y1: number): SolidShape {
  return { extent: { x0, y0, x1, y1 }, contains: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 };
}

/** A hand-built world: its sites, the same cover in front of both rows (none by default), no midground. */
function world(sites: WorkSite[], shapes: SolidShape[] = []): LoopSimWorld {
  const cover = coverFromShapes(shapes);
  return { sites: new Map(sites.map((s) => [s.id, s])), cover: { foreground: cover, background: cover }, midground: [] };
}

/** One robot's body as the sim gives it (simBodies), every hand-worked robot the same gem and voice. */
const [BODY] = Object.values(simBodies(simNoiseMap(0, 0), ['body']));

/** The bodies of the robots in `at`, each at its position there (a robot position). */
const bodiesAt = (at: Record<string, Vec2>): Record<string, SimBody> =>
  Object.fromEntries(Object.entries(at).map(([id, position]) => [id, { ...BODY, position }]));

/** The hand-worked body's drawn box, relative to its position, in the front row. */
const BOX = robotBoxAt(getRobotGem(BODY.gemSeed), bodyScaleOf(BODY));

/** The robot position that centres the hand-worked body on `park`. */
const parkFor = (park: Vec2) => positionForCentre(park, getRobotGem(BODY.gemSeed));

/** A lifecycle snapshot stub. */
function snap(id: string, docking: DockingState): RobotLifecycleSnapshot {
  return { id, docking, batteryLevel: docking === DockingState.Active ? 100 : 50 };
}

/** A lifecycle that only changes docking where the script says, at that measure. */
function scripted(plan: Record<number, Record<string, DockingState>> = {}): LifecycleStep {
  return (roster, measure) => roster.map((r) => (plan[measure]?.[r.id] ? { ...r, docking: plan[measure][r.id] } : r));
}

/** A lifecycle that sets docking and the hold where the script says, at that measure. */
const holds = (plan: Record<number, Record<string, [DockingState, number?]>>): LifecycleStep => (roster, measure) =>
  roster.map((r) => {
    const s = plan[measure]?.[r.id];
    return s ? { ...r, docking: s[0], dockingHoldUntilMeasure: s[1] } : r;
  });

/** 240 BPM → one measure per second, so measure m lands at t = m. */
const ONE_SECOND_MEASURES = 240;

/** Every robot of `roster` at (960, 500) unless `bodies` says otherwise. */
function runScenario(
  opts: Partial<LoopSimOptions> & Pick<LoopSimOptions, 'world' | 'roster'>,
): { result: LoopSimResult; trace: LoopSimEvent[] } {
  const trace: LoopSimEvent[] = [];
  const result = runLoopSim({
    bodies: bodiesAt(Object.fromEntries(opts.roster.map((r) => [r.id, { x: 960, y: 500 }]))),
    localeId: LOCALE,
    bpm: ONE_SECOND_MEASURES,
    seconds: 12,
    rand: alea('scenario'),
    step: scripted(),
    cooldown: () => 3,
    trace: (e) => trace.push(e),
    ...opts,
  });
  return { result, trace };
}

const eventsOf = (trace: LoopSimEvent[], robotId: string) => trace.filter((e) => e.robotId === robotId);
const timeline = (trace: LoopSimEvent[], robotId: string) => eventsOf(trace, robotId).map((e) => [e.activity, +e.t.toFixed(3)]);
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Every [start, end) interval during which a robot held each site (transit or working). */
function siteHolds(trace: LoopSimEvent[], end: number): { siteId: string; robotId: string; from: number; to: number }[] {
  const open = new Map<string, { siteId: string; from: number }>();
  const held: { siteId: string; robotId: string; from: number; to: number }[] = [];
  for (const e of trace) {
    const cur = open.get(e.robotId);
    const holding = (e.activity === 'transit' || e.activity === 'working') && e.siteId !== undefined;
    if (cur && (!holding || cur.siteId !== e.siteId)) {
      held.push({ siteId: cur.siteId, robotId: e.robotId, from: cur.from, to: e.t });
      open.delete(e.robotId);
    }
    if (holding && !open.has(e.robotId)) open.set(e.robotId, { siteId: e.siteId!, from: e.t });
  }
  for (const [robotId, cur] of open) held.push({ siteId: cur.siteId, robotId, from: cur.from, to: end });
  return held;
}

/** Every held spot over the time it is held: a leave's from its 'leaving', a slide out's from its 'emerging' (the event
 *  carries the spot), to the robot's next event, or `end`. */
function spotHolds(trace: LoopSimEvent[], end: number): { robotId: string; spot: HeldSpot; from: number; to: number }[] {
  const out: { robotId: string; spot: HeldSpot; from: number; to: number }[] = [];
  trace.forEach((e, i) => {
    if (!e.spot) return;
    const after = trace.slice(i + 1).find((o) => o.robotId === e.robotId);
    out.push({ robotId: e.robotId, spot: e.spot!, from: e.t, to: after?.t ?? end });
  });
  return out;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Pairs of cover spots in one row held by two robots at once whose boxes overlap. */
function sharedSpots(trace: LoopSimEvent[], end: number): string[] {
  const held = spotHolds(trace, end).filter((h) => h.spot.box);
  const shared: string[] = [];
  for (const a of held) for (const b of held) {
    if (a.robotId >= b.robotId || a.spot.row !== b.spot.row) continue;
    if (a.from < b.to - 1e-9 && b.from < a.to - 1e-9 && overlaps(a.spot.box!, b.spot.box!)) shared.push(`${a.robotId}/${b.robotId}@${a.from.toFixed(2)}`);
  }
  return shared;
}

/** One placed world off the real placer, for the world-building tests. */
function placedWorld(x: number, y: number): { actors: Actor[]; noiseMap: ReturnType<typeof simNoiseMap> } {
  const id = `loop-sim-${x}-${y}`;
  registerLocale(id, x, y);
  return { actors: placeDistrict(id), noiseMap: simNoiseMap(x, y) };
}

/** One placed world's loop sim as runReadinessSim runs it (the song step, the shipped cooldown), with its trace. */
function placedRun(actors: Actor[], x: number, y: number, bpm: number, seconds: number): { result: LoopSimResult; trace: LoopSimEvent[] } {
  const noiseMap = simNoiseMap(x, y);
  const env = { bpm, worldKey: `${x}:${y}` };
  const start = buildSongSimRoster(noiseMap, env);
  const trace: LoopSimEvent[] = [];
  const result = runLoopSim({
    world: buildLoopWorld(actors, noiseMap),
    roster: start.roster,
    bodies: simBodies(noiseMap, start.roster.map((r) => r.id)),
    localeId: env.worldKey,
    bpm,
    seconds,
    rand: alea(`loop-sim:${x}:${y}:${bpm}`),
    ...songLoopStep(start.song, env),
    trace: (e) => trace.push(e),
  });
  return { result, trace };
}

describe('loop sim (Phase 43 Task 15; roadmap 107 Task 25)', () => {
  it('pins the loop constants it runs on', () => {
    expect(SWIM_SPEED).toBe(120);
    expect(WAIT_RETRY_SECONDS).toBe(2);
    expect(POWER_DOWN_SECONDS).toBe(1);
    expect(BEATS_PER_MEASURE).toBe(4);
    expect(SIM_LOOP_SECONDS).toBe(600);
    expect(SIM_LOOP_BPMS).toEqual([20, 110, 200]);
  });

  describe('buildLoopWorld', () => {
    it("is the world's eligible work sites as the loop has them, each row's cover and the midground, all from its actors and its ground", () => {
      const { actors, noiseMap } = placedWorld(-120, 40);
      const built = buildLoopWorld(actors, noiseMap);
      const { ground } = buildTerrainProfile(noiseMap);
      expect([...built.sites.entries()]).toEqual([...eligibleWorkSites(actors, { backHosts: BACK_HOSTS_ENABLED }).entries()]);
      expect(built.sites.size).toBeGreaterThan(0);
      expect(built.cover).toEqual(rowCovers(actors, ground));
      expect(built.midground).toEqual(midgroundSilhouettes(actors, ground));
    });
  });

  describe('simBodies', () => {
    it("is each robot's body as spawn draws it at its roster index: its gem seed, its voice and register, its spawn point", () => {
      const noiseMap = simNoiseMap(40, -80);
      const ids = Array.from({ length: MAX_ROBOTS }, (_, i) => `sim-${i}`);
      const bodies = simBodies(noiseMap, ids);
      const baseline = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
      ids.forEach((id, i) => {
        expect(bodies[id]).toEqual({
          gemSeed: generateGemSeed(noiseMap, i),
          audioAttributes: baseline[i].audioAttributes,
          octaveRange: baseline[i].octaveRange,
          position: generateSpawnPosition(noiseMap, i),
        });
      });
    });

    it('matches the robots spawnInitialRoster spawns on the same coordinates', () => {
      const id = 'sim-bodies-spawn';
      registerLocale(id, 40, -80);
      spawnInitialRoster(id);
      const robots = useLocaleStore.getState().getLocaleById(id)!.robots;
      const bodies = simBodies(simNoiseMap(40, -80), robots.map((r) => r.id));
      for (const r of robots) {
        expect(bodies[r.id].gemSeed).toBe(r.gemSeed);
        expect(bodies[r.id].audioAttributes).toEqual(r.audioAttributes);
        expect(bodies[r.id].octaveRange).toEqual(r.octaveRange);
        // A Docked robot stays where it spawned (an Active one is moved to its first site).
        if (r.docking === DockingState.Docked) expect(bodies[r.id].position).toEqual(r.position);
      }
    });
  });

  describe("runLoopSim — the world's first bar", () => {
    it("each Active robot starts at the park spawn's firstPlaces gives it and works there at once; a Docked one is offstage, hidden", () => {
      const sites = [site('a', [VENT], { x: 300, y: 300 }), site('b', [SURVEY], { x: 900, y: 300 }), site('c', [VENT], { x: 1500, y: 300 })];
      const roster = [snap('r0', DockingState.Active), snap('r1', DockingState.Active), snap('r2', DockingState.Docked)];
      const bodies = bodiesAt({ r0: { x: 1400, y: 1200 }, r1: { x: 200, y: 1200 }, r2: { x: 900, y: 1200 } });
      const { trace } = runScenario({ world: world(sites), roster, bodies, seconds: 1 });
      const places = firstPlaces(LOCALE, roster.map((r) => ({ ...r, ...bodies[r.id] })), new Map(sites.map((s) => [s.id, s])));
      for (const id of ['r0', 'r1']) {
        const place = places.get(id)!;
        if (place.activity !== 'transit') throw new Error(`${id} has no first site`);
        const [transit, working] = eventsOf(trace, id);
        expect(transit).toMatchObject({ t: 0, activity: 'transit', siteId: place.siteId, job: place.job, visible: true, position: place.position });
        expect(working).toMatchObject({ t: 0, activity: 'working', siteId: place.siteId });
      }
      expect(eventsOf(trace, 'r2')).toEqual([{ t: 0, robotId: 'r2', activity: 'offstage', visible: false, position: bodies.r2.position }]);
    });
  });

  describe('runLoopSim — one robot, one site (hand-worked timeline)', () => {
    const one = world([site('a', [VENT], { x: 300, y: 300 })]);
    const d = jobDuration(ONE_SECOND_MEASURES);

    it('works for jobDuration from the start, then waits out the cooldown in WAIT_RETRY_SECONDS bobs', () => {
      const { result, trace } = runScenario({ world: one, roster: [snap('r0', DockingState.Active)] });
      // Cooldown 3 > one retry, so two bobs before the site is ready again; the swim back is zero-length.
      expect(timeline(trace, 'r0')).toEqual([
        ['transit', 0],
        ['working', 0],
        ['waiting', d],
        ['transit', d + 4],
        ['working', d + 4],
      ]);
      expect(result.waitingSeconds).toBeCloseTo(4);
      expect(result.waits.map((w) => +w.toFixed(3))).toEqual([4]);
      expect(result.activeSeconds).toBeCloseTo(12);
      expect(result.stints).toBe(1);
      expect(result.switches).toBe(0);
      expect(result.turnBacks).toBe(0);
      expect(result.offstageWhileVisible).toBe(0);
    });

    it('a job runs for jobDuration at the sim tempo — 6 s at 240 BPM (clamped from 200); 10 s at 20, 8 s at 110', () => {
      expect(d).toBe(6);
      const firstWaitAt = (bpm: number) => runScenario({ world: one, roster: [snap('r0', DockingState.Active)], bpm, seconds: 14 }).trace.find((e) => e.activity === 'waiting')!.t;
      expect(firstWaitAt(20)).toBeCloseTo(10);
      expect(firstWaitAt(110)).toBeCloseTo(8);
      expect(firstWaitAt(200)).toBeCloseTo(6);
    });

    it('swims between sites at SWIM_SPEED: the next site 240 px on is reached 2 s after the job', () => {
      const two = world([site('a', [VENT], { x: 300, y: 300 }), site('b', [SURVEY], { x: 540, y: 300 })]);
      const { result, trace } = runScenario({ world: two, roster: [snap('r0', DockingState.Active)], bodies: bodiesAt({ r0: parkFor({ x: 300, y: 300 }) }), cooldown: () => 100 });
      expect(timeline(trace, 'r0')).toEqual([['transit', 0], ['working', 0], ['transit', d], ['working', d + 2]]);
      expect(result.switches).toBe(1);
    });

    it('with no sites at all, waits the whole shift as one unbroken wait, in view where it spawned', () => {
      const { result, trace } = runScenario({ world: world([]), roster: [snap('r0', DockingState.Active)] });
      expect(eventsOf(trace, 'r0')[0]).toMatchObject({ t: 0, activity: 'waiting', visible: true, position: { x: 960, y: 500 } });
      expect(result.waits.map((w) => +w.toFixed(3))).toEqual([12]);
      expect(result.waitingSeconds / result.activeSeconds).toBeCloseTo(1);
    });

    it('a Docked robot stays offstage, hidden, and is never active time', () => {
      const { result, trace } = runScenario({ world: one, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)] });
      expect(eventsOf(trace, 'r1')).toHaveLength(1);
      expect(result.activeSeconds).toBeCloseTo(12);
      expect(result.stints).toBe(1);
    });
  });

  describe('runLoopSim — sites and jobs', () => {
    it('one robot per site: two robots, one site, never both holding it', () => {
      const { result, trace } = runScenario({ world: world([site('a', [VENT], { x: 300, y: 300 })]), roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], seconds: 30 });
      const held = siteHolds(trace, 30);
      expect(held.length).toBeGreaterThan(2);
      for (const a of held) for (const b of held) {
        if (a === b || a.siteId !== b.siteId) continue;
        expect(a.to <= b.from + 1e-9 || b.to <= a.from + 1e-9).toBe(true);
      }
      expect(result.waitingSeconds).toBeGreaterThan(0);
    });

    it('the variety rule: the second robot out takes the job the first does not hold, even with a second site for it free', () => {
      // Two VENT sites, so a held site alone can't force the difference — only heldJobs can.
      const three = world([site('a', [VENT], { x: 300, y: 300 }), site('a2', [VENT], { x: 330, y: 300 }), site('b', [SURVEY], { x: 900, y: 300 })]);
      const firstJobs = new Set<string>();
      for (let i = 0; i < 20; i++) {
        const { trace } = runScenario({ world: three, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], localeId: `v${i}`, seconds: 1 });
        const first = (id: string) => eventsOf(trace, id).find((e) => e.activity === 'transit')!.job;
        expect(first('r0')).not.toBe(first('r1'));
        firstJobs.add(first('r0')!);
      }
      // Guard: r0 really picked VENT in some runs (the case where the rule matters).
      expect(firstJobs.has(VENT)).toBe(true);
    });

    it("a site given up by a robot sent home mid-swim is ready at once (no cooldown) for the next robot out", () => {
      // r0 works at a (0 … 6), then swims 1200 px to b (6 … 16); Docked at 8 with its hold at 8, it stands where it is and
      // gives b up. r1's slide out, cued at 8 after r0 in roster order, finds b ready (a rests 100 s).
      const two = world([site('a', [VENT], { x: 100, y: 300 }), site('b', [VENT], { x: 1300, y: 300 })]);
      const step = holds({ 8: { r0: [DockingState.Docked, 8], r1: [DockingState.Undocking, 9] }, 9: { r1: [DockingState.Active] } });
      const bodies = bodiesAt({ r0: parkFor({ x: 100, y: 300 }), r1: { x: 960, y: 1200 } });
      const { result, trace } = runScenario({ world: two, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)], bodies, step, cooldown: () => 100 });
      expect(timeline(trace, 'r0').slice(0, 4)).toEqual([['transit', 0], ['working', 0], ['transit', 6], ['powering-down', 8]]);
      expect(eventsOf(trace, 'r1')[1]).toMatchObject({ t: 8, activity: 'emerging', visible: true });
      expect(eventsOf(trace, 'r1')[2]).toMatchObject({ t: 9, activity: 'transit', siteId: 'b', visible: true });
      expect(result.stints).toBe(2);
    });
  });

  // Roadmap 107 §1.13 step 3: at its dock a robot finishes its job, pauses its seeded pause (the cue's draw), powers down
  // for POWER_DOWN_SECONDS and swims straight to `hidden`, its spot held until 'offstage'. Recalled changes nothing.
  describe('runLoopSim — going home', () => {
    const one = world([site('a', [VENT], { x: 300, y: 300 })]);
    const d = jobDuration(ONE_SECOND_MEASURES);

    it('a Recalled robot works on as an Active one: it takes its next job after the recall, and nothing starts it home', () => {
      const step = holds({ 1: { r0: [DockingState.Recalled, 30] } });
      const { trace } = runScenario({ world: one, roster: [snap('r0', DockingState.Active)], step, seconds: 14 });
      expect(timeline(trace, 'r0')).toEqual([['transit', 0], ['working', 0], ['waiting', d], ['transit', d + 4], ['working', d + 4]]);
    });

    it('a robot working at its dock finishes its job before it powers down, then pauses the cue\'s pause and powers down before it swims off', () => {
      // Docked at 2 with its hold at 2 (its bar line heard at 2): the job ends at 6, so 'powering-down' at 6, and the swim
      // off starts after its pause and the power-down.
      const step = holds({ 1: { r0: [DockingState.Recalled, 2] }, 2: { r0: [DockingState.Docked, 2] } });
      const { result, trace } = runScenario({ world: one, roster: [snap('r0', DockingState.Active)], step, seconds: 30 });
      const pause = goHomePause(LOCALE, 'r0', 2);
      expect(pause).toBeGreaterThan(0.1); // the pause is seen in the timing
      const [, working, poweringDown, leaving, offstage] = eventsOf(trace, 'r0');
      expect(working).toMatchObject({ activity: 'working', t: 0 });
      expect(poweringDown).toMatchObject({ activity: 'powering-down', visible: true });
      expect(poweringDown.t).toBeCloseTo(d);
      expect(leaving.activity).toBe('leaving');
      expect(leaving.t).toBeCloseTo(d + pause + POWER_DOWN_SECONDS);
      expect(offstage).toMatchObject({ activity: 'offstage', visible: false });
      expect(result.offstageWhileVisible).toBe(0);
    });

    it('waits for the later of its bar line as heard and its job\'s end: one standing still waits its bar line, then its pause', () => {
      // In view with no site (bobbing), Docked at 3 with a hold of 5 (built by hand): it stands still at 3,
      // 'powering-down', and powers down at 5 + its pause.
      const step = holds({ 3: { r0: [DockingState.Docked, 5] } });
      const { trace } = runScenario({ world: world([]), roster: [snap('r0', DockingState.Active)], step, seconds: 30 });
      const pause = goHomePause(LOCALE, 'r0', 5);
      expect(pause).toBeGreaterThan(0.1); // the pause is seen in the timing
      const r0 = eventsOf(trace, 'r0');
      expect(r0.map((e) => e.activity)).toEqual(['waiting', 'powering-down', 'leaving', 'offstage']);
      expect(r0[1].t).toBeCloseTo(3);
      expect(r0[2].t).toBeCloseTo(5 + pause + POWER_DOWN_SECONDS);
    });

    // Roadmap 107 Task 27q (spec §1.17 step 5): the edge's leave swims to its band spot (the cue's leaveTo draw), then
    // out past the edge nearest it (nearestExit), as the loop's swimOff does.
    it('past the edge with no cover: a swim to its band spot, then out past the edge nearest it, offstage only as that ends', () => {
      const step = holds({ 2: { r0: [DockingState.Docked, 2] } });
      const bare = world([]);
      const { trace } = runScenario({ world: bare, roster: [snap('r0', DockingState.Active)], bodies: bodiesAt({ r0: { x: 400, y: 500 } }), step, seconds: 40 });
      const r0 = eventsOf(trace, 'r0');
      const leaving = r0.find((e) => e.activity === 'leaving')!;
      const offstage = r0.find((e) => e.activity === 'offstage')!;
      expect(leaving.spot!.spot.kind).toBe('edge');
      expect(leaving.position).toEqual({ x: 400, y: 500 });
      const band = bandSpot(BODY, 'foreground', bare.sites.values(), leaveTo(LOCALE, 'r0', 2));
      const out = nearestExit(BOX, band);
      expect(distance(band, leaving.spot!.spot.hidden)).toBeGreaterThan(1); // so the band spot shows
      expect(offstage.t - leaving.t).toBeCloseTo((distance(leaving.position, band) + distance(band, out)) / SWIM_SPEED);
      expect(offstage.position).toEqual(out);
      expect(offstage.visible).toBe(false);
    });

    it('goes behind the nearest cover in its own row when cover wins, holding the spot until offstage, in one swim', () => {
      const block = world([], [solid(560, 400, 760, 700)]);
      const step = holds({ 2: { r0: [DockingState.Docked, 2] } });
      const { trace } = runScenario({ world: block, roster: [snap('r0', DockingState.Active)], bodies: bodiesAt({ r0: { x: 800, y: 500 } }), step, seconds: 30 });
      const leaving = eventsOf(trace, 'r0').find((e) => e.activity === 'leaving')!;
      const offstage = eventsOf(trace, 'r0').find((e) => e.activity === 'offstage')!;
      expect(leaving.spot!.spot.kind).toBe('cover');
      expect(leaving.spot!.row).toBe('foreground');
      expect(leaving.spot!.box).toBeDefined();
      expect(offstage.t - leaving.t).toBeCloseTo(distance(leaving.position, leaving.spot!.spot.hidden) / SWIM_SPEED);
      expect(offstage.position).toEqual(leaving.spot!.spot.hidden);
    });

    it("holds its spot: a second robot leaving while the first swims to the only cover spot near them goes elsewhere", () => {
      // A block that hides one robot's box and no more, 300 px from both robots; the edge is far. Both dock on one bar
      // line, so their swims overlap (pauses under 2 s apart, swims over 2 s long).
      const w = BOX.x1 - BOX.x0;
      const h = BOX.y1 - BOX.y0;
      const block = world([], [solid(900, 400, 900 + w + 6, 400 + h + 6)]);
      const step = holds({ 2: { r0: [DockingState.Docked, 2], r1: [DockingState.Docked, 2] } });
      const bodies = bodiesAt({ r0: { x: 900, y: 750 }, r1: { x: 900, y: 760 } });
      const { trace } = runScenario({ world: block, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], bodies, step, seconds: 30 });
      const held = spotHolds(trace, 30);
      expect(held).toHaveLength(2);
      const [first, second] = [...held].sort((a, b) => a.from - b.from);
      expect(first.spot.spot.kind).toBe('cover');
      expect(second.from).toBeLessThan(first.to); // held at once
      expect(second.spot.spot.hidden).not.toEqual(first.spot.spot.hidden);
      expect(sharedSpots(trace, 30)).toEqual([]);
    });

    it("takes the other way when the cue's draw says so: the cover beyond it, not the nearest", () => {
      // The nearer block left of the robot, a second right of it within LEAVE_OTHER_WAY_REACH times as far.
      const blocks = world([], [solid(500, 400, 700, 700), solid(1100, 400, 1300, 700)]);
      const step = holds({ 2: { r0: [DockingState.Docked, 2] } });
      const leaveFrom = (localeId: string) => {
        const { trace } = runScenario({ world: blocks, roster: [snap('r0', DockingState.Active)], bodies: bodiesAt({ r0: { x: 800, y: 500 } }), step, localeId, seconds: 30 });
        return eventsOf(trace, 'r0').find((e) => e.activity === 'leaving')!.spot!.spot;
      };
      const ids = Array.from({ length: 40 }, (_, i) => `way-${i}`);
      const other = ids.find((id) => leavesOtherWay(id, 'r0', 2))!;
      const near = ids.find((id) => !leavesOtherWay(id, 'r0', 2))!;
      expect(leaveFrom(near)).toMatchObject({ kind: 'cover' });
      expect(leaveFrom(near).hidden.x).toBeLessThan(800);
      expect(leaveFrom(other)).toMatchObject({ kind: 'cover' });
      expect(leaveFrom(other).hidden.x).toBeGreaterThan(800);
    });
  });

  describe('runLoopSim — called back, and coming out', () => {
    const one = world([site('a', [VENT], { x: 300, y: 300 })]);
    const d = jobDuration(ONE_SECOND_MEASURES);

    it('called back before it powers down: it finishes its job, stands, and at Active decides from there', () => {
      const step = holds({ 2: { r0: [DockingState.Docked, 2] }, 4: { r0: [DockingState.Undocking, 8] }, 8: { r0: [DockingState.Active] } });
      const { result, trace } = runScenario({ world: one, roster: [snap('r0', DockingState.Active)], step });
      // The site rests 3 s from 6, so at 8 it bobs.
      expect(timeline(trace, 'r0').slice(0, 4)).toEqual([['transit', 0], ['working', 0], ['emerging', d], ['waiting', 8]]);
      expect(result.turnBacks).toBe(1);
      expect(result.calledBackMidLeave).toBe(1);
      expect(result.inViewAfterSeconds).toEqual([]);
    });

    it('called back mid-swim off: it stops where it is, its spot let go, emerging in place, and at Active decides from there', () => {
      const step = holds({ 2: { r0: [DockingState.Docked, 2] }, 6: { r0: [DockingState.Undocking, 7] }, 7: { r0: [DockingState.Active] } });
      const { result, trace } = runScenario({ world: world([]), roster: [snap('r0', DockingState.Active)], step, seconds: 30 });
      const r0 = eventsOf(trace, 'r0');
      expect(r0.map((e) => e.activity)).toEqual(['waiting', 'powering-down', 'leaving', 'emerging', 'waiting']);
      const [, , leaving, emerging] = r0;
      expect(emerging.t).toBeCloseTo(6);
      expect(emerging.visible).toBe(true);
      // Stopped part-way along its swim.
      const along = distance(leaving.position, emerging.position);
      expect(along).toBeCloseTo((6 - leaving.t) * SWIM_SPEED);
      expect(r0[4].t).toBeCloseTo(7);
      expect(result.turnBacks).toBe(1);
      expect(result.calledBackMidLeave).toBe(1);
      expect(result.offstageWhileVisible).toBe(0);
      expect(result.inViewAfterSeconds).toEqual([]);
    });

    it('Active again while going home (no call back seen): it gives up going home and decides where it is, not called back', () => {
      const step = holds({ 2: { r0: [DockingState.Docked, 2] }, 3: { r0: [DockingState.Active] } });
      const { result, trace } = runScenario({ world: world([]), roster: [snap('r0', DockingState.Active)], step });
      expect(timeline(trace, 'r0')).toEqual([['waiting', 0], ['powering-down', 2], ['waiting', 3]]);
      expect(result.turnBacks).toBe(1);
      expect(result.calledBackMidLeave).toBe(0);
    });
  });

  // Roadmap 107 Task 26 (spec §1.6, §1.14 steps 1-3): the slide out in the Undocking bar, from behind cover toward the
  // first site, its spread the cue's own draw; and the missed cue, an Active robot still 'offstage', over half a bar.
  describe('runLoopSim — the slide out and the missed cue', () => {
    /** 60 BPM: a measure is 4 s, so measure m lands at t = 4m. */
    const BPM = 60;
    const BAR = 4;
    const a = site('a', [VENT], { x: 300, y: 300 });
    const block = solid(400, 200, 600, 500);
    const covered = world([a], [block]);
    const HIDDEN_AT = { x: 900, y: 1200 };
    const r0At = (position: Vec2) => ({ id: 'r0', ...BODY, position, layer: 'foreground' as const });
    /** The slide out's spot toward `s` with nothing held, as the loop's planFromPark gives it. */
    const slideSpot = (w: LoopSimWorld, s: WorkSite) =>
      planFromPark({ sites: w.sites, siteState: new Map(), midground: [], cover: w.cover, spots: new Map(), now: () => 0, rand: () => 0, robots: [] } as Ground, r0At(HIDDEN_AT), s);
    /** A draw key whose spread for r0's hold of 5 is well inside (0, 1) both ways, so each is seen. */
    const SPREAD_LOCALE = Array.from({ length: 60 }, (_, i) => `slide-${i}`).find((id) => {
      const s = slideOutSpread(id, 'r0', 5);
      return s.wait > 0.3 && s.reach > 0.3;
    })!;

    /** r0's stop-off in the covered world for its hold of 5 (spec §1.16), as the loop's slideOut works it out. */
    const viaFor = (locale: string) => stopOff(r0At(HIDDEN_AT), a, covered.sites.values(), slideOutSpread(locale, 'r0', 5).to!);

    it("slides out in its Undocking bar: the first site held and its job taken, from `hidden` on the cue, toward its stop-off to the spread's rest on the entrance, then by the stop-off to work", () => {
      const step = holds({ 4: { r0: [DockingState.Undocking, 5] }, 5: { r0: [DockingState.Active] } });
      const { result, trace } = runScenario({
        world: covered, roster: [snap('r0', DockingState.Docked)], bodies: bodiesAt({ r0: HIDDEN_AT }), step, bpm: BPM, seconds: 40, localeId: SPREAD_LOCALE,
      });
      const found = slideSpot(covered, a);
      const spread = slideOutSpread(SPREAD_LOCALE, 'r0', 5);
      const run = BAR - spread.wait * SLIDE_OUT_WAIT_SHARE * BAR;
      const park = parkFor(a.park);
      const via = viaFor(SPREAD_LOCALE);
      const rest = slideRest(found.spot, via, spread.reach, run);
      expect(found.spot.kind).toBe('cover');
      expect(distance(rest, found.spot.short)).toBeGreaterThan(1); // the reach is seen
      expect(distance(rest, slideRest(found.spot, park, spread.reach, run))).toBeGreaterThan(1); // the aim is seen
      const [, emerging, transit, working] = eventsOf(trace, 'r0');
      expect(emerging).toMatchObject({ t: 4 * BAR, activity: 'emerging', visible: true, position: found.spot.hidden, spot: heldSpot(found, 'foreground') });
      expect(transit).toMatchObject({ activity: 'transit', siteId: 'a', job: VENT, visible: true });
      expect(transit.t).toBeCloseTo(5 * BAR);
      expect(transit.position.x).toBeCloseTo(rest.x, 6);
      expect(transit.position.y).toBeCloseTo(rest.y, 6);
      expect(working.t).toBeCloseTo(5 * BAR + (distance(rest, via) + distance(via, park)) / SWIM_SPEED);
      expect(result.stints).toBe(1);
      expect(result.lateEntrances).toBe(0);
      expect(result.offstageWhileVisible).toBe(0);
    });

    it('still Undocking at the end of its slide (a hold built past it), it waits at its rest, emerging, and the Active sets it off from there', () => {
      const step = holds({ 4: { r0: [DockingState.Undocking, 5] }, 7: { r0: [DockingState.Active] } });
      const { trace } = runScenario({
        world: covered, roster: [snap('r0', DockingState.Docked)], bodies: bodiesAt({ r0: HIDDEN_AT }), step, bpm: BPM, seconds: 40, localeId: SPREAD_LOCALE,
      });
      const r0 = eventsOf(trace, 'r0');
      expect(r0.slice(0, 4).map((e) => [e.activity, e.t])).toEqual([['offstage', 0], ['emerging', 4 * BAR], ['transit', 7 * BAR], ['working', expect.any(Number)]]);
      const spread = slideOutSpread(SPREAD_LOCALE, 'r0', 5);
      const found = slideSpot(covered, a);
      const via = viaFor(SPREAD_LOCALE);
      const rest = slideRest(found.spot, via, spread.reach, BAR - spread.wait * SLIDE_OUT_WAIT_SHARE * BAR);
      expect(r0[2].position.x).toBeCloseTo(rest.x, 6);
      expect(r0[2].position.y).toBeCloseTo(rest.y, 6);
      expect(r0[3].t).toBeCloseTo(7 * BAR + (distance(rest, via) + distance(via, parkFor(a.park))) / SWIM_SPEED);
    });

    it('no ready site: it slides out toward the nearest site\'s park with nothing held, and at Active swims there and decides', () => {
      // r0 works at a from 0, and a rests 100 s after; r1 is cued at 4 with a held, and at 8 swims to a's park and bobs.
      const step = holds({ 1: { r1: [DockingState.Undocking, 2] }, 2: { r1: [DockingState.Active] } });
      const roster = [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)];
      const { trace } = runScenario({
        world: covered, roster, bodies: bodiesAt({ r0: parkFor(a.park), r1: HIDDEN_AT }), step, bpm: BPM, seconds: 40, cooldown: () => 100,
      });
      const r1 = eventsOf(trace, 'r1');
      expect(r1.map((e) => e.activity)).toEqual(['offstage', 'emerging', 'transit', 'waiting']);
      expect(r1[1].t).toBe(BAR);
      expect(r1[2]).toMatchObject({ t: 2 * BAR, siteId: undefined });
      expect(r1[3].position).toEqual(parkFor(a.park));
      expect(siteHolds(trace, 40).filter((h) => h.robotId === 'r1')).toEqual([]);
    });

    it('a missed cue (Active with no Undocking bar seen): it slides out at once over half a bar, to just clear of its cover, and is counted', () => {
      const half = (EXIT_FADE_MIN_STEPS * 60) / ONE_SECOND_MEASURES / 4;
      expect(half).toBe(0.5);
      const { result, trace } = runScenario({
        world: covered, roster: [snap('r0', DockingState.Docked)], bodies: bodiesAt({ r0: HIDDEN_AT }), step: scripted({ 5: { r0: DockingState.Active } }),
      });
      const found = slideSpot(covered, a);
      const [, emerging, transit] = eventsOf(trace, 'r0');
      expect(emerging).toMatchObject({ t: 5, activity: 'emerging', visible: true, position: found.spot.hidden });
      expect(transit).toMatchObject({ activity: 'transit', siteId: 'a', position: found.spot.short });
      expect(transit.t).toBeCloseTo(5 + half);
      // No stop-off (spec §1.16 step 1): straight from short to the park.
      const working = eventsOf(trace, 'r0')[3];
      expect(working.t).toBeCloseTo(5 + half + distance(found.spot.short, parkFor(a.park)) / SWIM_SPEED);
      expect(result.lateEntrances).toBe(1);
      expect(result.stints).toBe(1);
      expect(result.offstageWhileVisible).toBe(0);
    });

    it('a world with no site: an Active robot still offstage stays hidden, and no missed cue is counted (nothing comes out)', () => {
      const { result, trace } = runScenario({ world: world([]), roster: [snap('r0', DockingState.Docked)], step: scripted({ 5: { r0: DockingState.Active } }) });
      expect(eventsOf(trace, 'r0').map((e) => e.activity)).toEqual(['offstage']);
      expect(result.lateEntrances).toBe(0);
      expect(result.stints).toBe(0);
    });

    it('two robots cued on one bar hold their slide spots: the second does not take the first\'s cover', () => {
      // A block that hides one robot's box and no more, beside two sites' parks.
      const w = BOX.x1 - BOX.x0;
      const h = BOX.y1 - BOX.y0;
      const pair = world([site('p', [VENT], { x: 960, y: 760 }), site('q', [SURVEY], { x: 990, y: 760 })], [solid(900, 400, 900 + w + 6, 400 + h + 6)]);
      const step = holds({ 1: { r0: [DockingState.Undocking, 2], r1: [DockingState.Undocking, 2] }, 2: { r0: [DockingState.Active], r1: [DockingState.Active] } });
      const { trace } = runScenario({ world: pair, roster: [snap('r0', DockingState.Docked), snap('r1', DockingState.Docked)], step });
      const [first, second] = ['r0', 'r1'].map((id) => eventsOf(trace, id).find((e) => e.activity === 'emerging')!.spot!);
      expect(first.spot.kind).toBe('cover');
      expect(second.spot.hidden).not.toEqual(first.spot.hidden);
      expect(sharedSpots(trace, 12)).toEqual([]);
    });
  });

  // Roadmap 107 Task 26 (spec §1.13 step 11): what the sim measures of each leave.
  describe("runLoopSim — the leave's numbers", () => {
    it('every leave has its seconds from silence (its bar line) to hidden, past the edge or behind cover; the edge leaves are counted', () => {
      const step = holds({ 2: { r0: [DockingState.Docked, 2], r2: [DockingState.Docked, 2] }, 3: { r1: [DockingState.Docked, 3] } });
      // r0 and r2 by the left edge, far from the block; r1 beside the block.
      const bodies = bodiesAt({ r0: { x: 100, y: 500 }, r1: { x: 1400, y: 500 }, r2: { x: 100, y: 900 } });
      const roster = ['r0', 'r1', 'r2'].map((id) => snap(id, DockingState.Active));
      const { result, trace } = runScenario({ world: world([], [solid(1500, 400, 1700, 700)]), roster, bodies, step, seconds: 30 });
      const hidden = (id: string) => eventsOf(trace, id).find((e) => e.activity === 'offstage')!.t;
      const kind = (id: string) => eventsOf(trace, id).find((e) => e.activity === 'leaving')!.spot!.spot.kind;
      expect([kind('r0'), kind('r1'), kind('r2')]).toEqual(['edge', 'cover', 'edge']);
      expect(result.inViewAfterSeconds).toHaveLength(3);
      expect(result.inViewAfterSeconds).toEqual(expect.arrayContaining([hidden('r0') - 2, hidden('r1') - 3, hidden('r2') - 2]));
      expect(result.edgeLeaves).toBe(2);
    });

    it('counts a robot still in view when the next song\'s first note is heard: a break shorter than its leave', () => {
      const step = holds({ 2: { r0: [DockingState.Docked, 2] } });
      const run = (songStart: number) =>
        runScenario({ world: world([]), roster: [snap('r0', DockingState.Active)], bodies: bodiesAt({ r0: { x: 400, y: 500 } }), step, seconds: 30, songStarts: (m) => m === songStart });
      const { result, trace } = run(3);
      // Its pause and its power-down alone outlast the one-second break.
      expect(eventsOf(trace, 'r0').find((e) => e.activity === 'leaving')!.t).toBeGreaterThan(3);
      expect(result.inViewAtNextSong).toBe(1);
      expect(run(29).result.inViewAtNextSong).toBe(0);
      expect(runScenario({ world: world([]), roster: [snap('r0', DockingState.Active)], step, seconds: 30 }).result.inViewAtNextSong).toBe(0);
    });

    it('the most robots hidden on one spot: two robots leaving one after the other behind a block that hides one', () => {
      const w = BOX.x1 - BOX.x0;
      const h = BOX.y1 - BOX.y0;
      const block = world([], [solid(900, 400, 900 + w + 6, 400 + h + 6)]);
      const step = holds({ 2: { r0: [DockingState.Docked, 2] }, 12: { r1: [DockingState.Docked, 12] } });
      const bodies = bodiesAt({ r0: { x: 900, y: 750 }, r1: { x: 900, y: 750 } });
      const { result, trace } = runScenario({ world: block, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], bodies, step, seconds: 30 });
      const held = spotHolds(trace, 30);
      expect(held).toHaveLength(2);
      expect(held[0].to).toBeLessThan(held[1].from); // never held at once
      expect(held[0].spot.spot.kind).toBe('cover');
      expect(held[1].spot.spot.hidden).toEqual(held[0].spot.spot.hidden);
      expect(result.mostOnOneSpot).toBe(2);
    });

    it("counts an edge leave at its way out, not the search's edge: two robots leaving by the edge from one place hide apart", () => {
      // Both from one place with no cover, on bar lines 2 and 12: the search's edge `hidden` is the same for both, their
      // band spots (and so their ways out) are their own draws.
      const step = holds({ 2: { r0: [DockingState.Docked, 2] }, 12: { r1: [DockingState.Docked, 12] } });
      const bodies = bodiesAt({ r0: { x: 400, y: 500 }, r1: { x: 400, y: 500 } });
      const { result, trace } = runScenario({ world: world([]), roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], bodies, step, seconds: 60 });
      const [first, second] = ['r0', 'r1'].map((id) => eventsOf(trace, id).find((e) => e.activity === 'leaving')!.spot!.spot);
      expect(second.hidden).toEqual(first.hidden);
      const [a, b] = ['r0', 'r1'].map((id) => eventsOf(trace, id).find((e) => e.activity === 'offstage')!.position);
      expect(a).not.toEqual(b);
      expect(result.mostOnOneSpot).toBe(1);
    });

    it('a robot sliding out leaves its spot: the most on one spot counts only robots hidden there', () => {
      // r2 takes the only site (first in roster order), so r0 and r1 bob beside the block. r0 hides behind it, then
      // slides out toward a's park (not ready: headed for it); r1 hides at the same spot afterwards, from the same place.
      const w = BOX.x1 - BOX.x0;
      const h = BOX.y1 - BOX.y0;
      const block = world([site('a', [VENT], { x: 300, y: 300 })], [solid(900, 400, 900 + w + 6, 400 + h + 6)]);
      const step = holds({
        2: { r0: [DockingState.Docked, 2] },
        10: { r0: [DockingState.Undocking, 11] },
        11: { r0: [DockingState.Active] },
        12: { r1: [DockingState.Docked, 12] },
      });
      const bodies = bodiesAt({ r2: parkFor({ x: 300, y: 300 }), r0: { x: 900, y: 750 }, r1: { x: 900, y: 750 } });
      const roster = ['r2', 'r0', 'r1'].map((id) => snap(id, DockingState.Active));
      const { result, trace } = runScenario({ world: block, roster, bodies, step, seconds: 30, cooldown: () => 100 });
      const r0 = eventsOf(trace, 'r0').map((e) => e.activity);
      expect(r0.slice(0, 5)).toEqual(['waiting', 'powering-down', 'leaving', 'offstage', 'emerging']);
      const [first, second] = ['r0', 'r1'].map((id) => eventsOf(trace, id).find((e) => e.activity === 'leaving')!.spot!.spot);
      expect(second.hidden).toEqual(first.hidden); // the same spot, r0 gone from it
      expect(eventsOf(trace, 'r1').at(-1)!.activity).toBe('offstage');
      expect(result.mostOnOneSpot).toBe(1);
    });
  });

  describe('runLoopSim — placed worlds', () => {
    const worlds = FEW_COORDS.map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));

    it('every leave carries a cover or edge spot, no two robots hold one cover spot at a time, and none is offstage in view, slide outs and all', () => {
      let leaves = 0;
      let slides = 0;
      for (const { x, y, actors } of worlds) {
        const { result, trace } = placedRun(actors, x, y, 110, SIM_LOOP_SECONDS);
        const leaving = trace.filter((e) => e.activity === 'leaving');
        leaves += leaving.length;
        slides += trace.filter((e) => e.activity === 'emerging' && e.spot).length;
        for (const e of leaving) expect(['cover', 'edge'], `${x}:${y}`).toContain(e.spot?.spot.kind);
        expect(sharedSpots(trace, SIM_LOOP_SECONDS), `${x}:${y}`).toEqual([]);
        expect(result.offstageWhileVisible, `${x}:${y}`).toBe(0);
      }
      expect(leaves).toBeGreaterThan(0);
      expect(slides).toBeGreaterThan(0);
    }, 120_000);

    it("the result's counts add up to the events: the leaves, their edge share, the call backs and the coming out", () => {
      for (const { x, y, actors } of worlds) {
        const { result, trace } = placedRun(actors, x, y, 110, SIM_LOOP_SECONDS);
        const before = (i: number) => trace.slice(0, i).filter((o) => o.robotId === trace[i].robotId).at(-1);
        const done = trace.flatMap((e, i) => (e.activity === 'offstage' && before(i)?.activity === 'leaving' ? [before(i)!] : []));
        const emerged = trace.map((e, i) => [e, before(i)] as const).filter(([e]) => e.activity === 'emerging');
        const startedOut = new Set(trace.filter((e) => e.t === 0 && e.activity !== 'offstage').map((e) => e.robotId)).size;
        expect(result.inViewAfterSeconds, `${x}:${y}`).toHaveLength(done.length);
        for (const s of result.inViewAfterSeconds) expect(s, `${x}:${y}`).toBeGreaterThan(0);
        expect(result.edgeLeaves, `${x}:${y}`).toBe(done.filter((e) => e.spot!.spot.kind === 'edge').length);
        // A robot called back while finishing its job and Active by its end decides with no 'emerging': at least the
        // robots seen standing 'emerging', at most every going home given up.
        expect(result.calledBackMidLeave, `${x}:${y}`).toBeGreaterThanOrEqual(emerged.filter(([, b]) => b?.activity !== 'offstage').length);
        expect(result.calledBackMidLeave, `${x}:${y}`).toBeLessThanOrEqual(result.turnBacks);
        expect(result.stints, `${x}:${y}`).toBe(startedOut + emerged.filter(([, b]) => b?.activity === 'offstage').length);
        expect(result.lateEntrances, `${x}:${y}`).toBeLessThanOrEqual(result.stints);
        expect(result.mostOnOneSpot, `${x}:${y}`).toBeGreaterThanOrEqual(done.length > 0 ? 1 : 0);
      }
    }, 120_000);
  });

  describe('songLoopStep', () => {
    it("is the song sim's step, the song carried, and names each measure whose bar line begins a song", () => {
      const env = { bpm: 110, worldKey: '40:-80' };
      const [world] = runSongSim({ coords: [{ x: 40, y: -80 }], bpm: 110 });
      const start = buildSongSimRoster(simNoiseMap(40, -80), env);
      const { step, songStarts } = songLoopStep(start.song, env);
      let roster: RobotLifecycleSnapshot[] = start.roster;
      let starts = 0;
      for (let m = 1; m < world.frames.length; m++) {
        roster = step(roster, m);
        const began = world.frames[m].song.songIndex > world.frames[m - 1].song.songIndex;
        expect(songStarts(m), `measure ${m}`).toBe(began);
        expect(roster.map((r) => r.docking)).toEqual(world.frames[m].docking);
        if (began) starts++;
      }
      expect(starts).toBeGreaterThan(1);
    });
  });

  describe('runLoopSim — purity', () => {
    const two = world([site('a', [VENT], { x: 300, y: 200 }), site('b', [SURVEY, VENT], { x: 700, y: 400 })], [solid(500, 600, 700, 800)]);
    const roster = ['r0', 'r1', 'r2'].map((id, i) => snap(id, i < 2 ? DockingState.Active : DockingState.Docked));
    const step = holds({ 10: { r0: [DockingState.Recalled, 12] }, 12: { r0: [DockingState.Docked, 12] }, 20: { r2: [DockingState.Active] } });

    it('is deterministic for the same rand seed', () => {
      const run = () => runScenario({ world: two, roster, rand: alea('det'), seconds: 120, step });
      expect(run()).toEqual(run());
    });

    it('touches no store, no BeatClock and no GSAP', () => {
      const getState = vi.spyOn(useLocaleStore, 'getState');
      const to = vi.spyOn(gsap, 'to');
      const gsapTimeline = vi.spyOn(gsap, 'timeline');
      vi.mocked(subscribeToMeasure).mockClear();
      vi.mocked(getCurrentMeasure).mockClear();
      runScenario({ world: two, roster, seconds: 120, step });
      expect(getState).not.toHaveBeenCalled();
      expect(to).not.toHaveBeenCalled();
      expect(gsapTimeline).not.toHaveBeenCalled();
      expect(subscribeToMeasure).not.toHaveBeenCalled();
      expect(getCurrentMeasure).not.toHaveBeenCalled();
    });
  });

  describe('COOLDOWN_CANDIDATES', () => {
    it('leads with the shipped siteCooldown, then clamped alternatives labelled per/min/max', () => {
      const [shipped, ...rest] = COOLDOWN_CANDIDATES;
      for (const n of [0, 5, 9, 14, 24, 60]) expect(shipped.cooldown(n)).toBe(siteCooldown(n));
      expect(rest.length).toBeGreaterThan(0);
      const c = clampedCooldown(0.3, 2, 30);
      expect(c.label).toBe('0.3/2/30');
      expect(c.cooldown(1)).toBe(2);
      expect(c.cooldown(14)).toBeCloseTo(4.2);
      expect(c.cooldown(200)).toBe(30);
    });

    it('has no duplicate rows: every label is unique, and the previous pick 0.4/3/30 is kept for comparison (Task 16b)', () => {
      const labels = COOLDOWN_CANDIDATES.map((c) => c.label);
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels).toEqual(['0.3/2/30', '0.4/3/30', '0.6/4/30', '0.2/2/30', '0/0/0']);
    });
  });

  describe('runReadinessSim', () => {
    const worlds = FEW_COORDS.map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));

    it('returns one row per candidate × tempo, shares in [0, 1], and one seed row per world per row', () => {
      const { rows, seeds } = runReadinessSim({ worlds, seconds: 120 });
      expect(rows.map((r) => [r.label, r.bpm])).toEqual(COOLDOWN_CANDIDATES.flatMap((c) => SIM_LOOP_BPMS.map((bpm) => [c.label, bpm])));
      for (const r of rows) {
        expect(r.meanWaitingShare).toBeGreaterThanOrEqual(0);
        expect(r.p95WaitingShare).toBeLessThanOrEqual(1);
        expect(r.meanWaitingShare).toBeLessThanOrEqual(r.p95WaitingShare + 1e-9);
        expect(r.longestWait).toBeGreaterThanOrEqual(0);
        expect(r.offstageWhileVisible).toBe(0);
      }
      expect(seeds).toHaveLength(rows.length * worlds.length);
    });

    // Roadmap 97 Task 36: the readiness rows run on the form, as the live tick does since Task 30.
    it('runs the song step: each seed row is runLoopSim on buildSongSimRoster and its bodies, stepped by stepSongLifecycle with the song carried', () => {
      const bpm = 110;
      const [shipped] = COOLDOWN_CANDIDATES;
      const { seeds } = runReadinessSim({ worlds, seconds: 240, bpms: [bpm], candidates: [shipped] });
      worlds.forEach(({ x, y, actors }, i) => {
        const { result: r } = placedRun(actors, x, y, bpm, 240);
        expect(seeds[i], `${x}:${y}`).toEqual({
          label: shipped.label,
          bpm,
          x,
          y,
          sites: buildLoopWorld(actors, simNoiseMap(x, y)).sites.size,
          waitingShare: r.activeSeconds > 0 ? r.waitingSeconds / r.activeSeconds : 0,
          longestWait: Math.max(0, ...r.waits),
          switchesPerStint: r.stints > 0 ? r.switches / r.stints : 0,
          turnBacks: r.turnBacks,
        });
      });
    });

    it("pools each world's leave numbers into the row: the seconds in view after silence as a spread, the counts summed, the most on one spot the most", () => {
      const bpm = 110;
      const [shipped] = COOLDOWN_CANDIDATES;
      const { rows } = runReadinessSim({ worlds, seconds: 240, bpms: [bpm], candidates: [shipped] });
      const results = worlds.map(({ x, y, actors }) => placedRun(actors, x, y, bpm, 240).result);
      const sum = (f: (r: LoopSimResult) => number) => results.reduce((s, r) => s + f(r), 0);
      const seconds = results.flatMap((r) => r.inViewAfterSeconds);
      expect(seconds.length).toBeGreaterThan(0);
      expect(rows[0]).toMatchObject({
        inViewAfter: { median: percentile(seconds, 50), p90: percentile(seconds, 90), longest: Math.max(...seconds) },
        leaves: seconds.length,
        edgeLeaves: sum((r) => r.edgeLeaves),
        inViewAtNextSong: sum((r) => r.inViewAtNextSong),
        calledBackMidLeave: sum((r) => r.calledBackMidLeave),
        lateEntrances: sum((r) => r.lateEntrances),
        mostOnOneSpot: Math.max(...results.map((r) => r.mostOnOneSpot)),
      });
    }, 120_000);

    it('is deterministic and store-free once the worlds are placed', () => {
      const a = runReadinessSim({ worlds, seconds: 60 });
      const getState = vi.spyOn(useLocaleStore, 'getState');
      const b = runReadinessSim({ worlds, seconds: 60 });
      expect(getState).not.toHaveBeenCalled();
      expect(b).toEqual(a);
    });

    // One test a tempo, not one for all three: together they came near the 60 s a worker may go without yielding
    // (vitest.setup.ts, backlog 108).
    it.each([...SIM_LOOP_BPMS])('over the full grid at %i BPM for 10 minutes: zero robots offstage while visible (the report is printed with LIFECYCLE_SIM_REPORT)', (bpm) => {
      const grid = SIM_SEED_COORDS.map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));
      const { rows } = runReadinessSim({ worlds: grid, bpms: [bpm], candidates: COOLDOWN_CANDIDATES.slice(0, 1) });
      expect(rows.map((r) => [r.bpm, r.offstageWhileVisible])).toEqual([[bpm, 0]]);
    }, 120_000);

    it.runIf(!!process.env.LIFECYCLE_SIM_REPORT)('the door and readiness reports: the full grid, every cooldown candidate, at 20, 110 and 200 BPM for 10 minutes', () => {
      const grid = SIM_SEED_COORDS.map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));
      const { rows, seeds } = runReadinessSim({ worlds: grid });
      const shipped = rows.filter((r) => r.label === COOLDOWN_CANDIDATES[0].label);
      console.log(`\n${formatDoorReport(shipped)}\n\n${formatReadinessReport(rows, seeds)}`);
    }, 600_000);
  });

  /** A readiness row for the report tests, its leave numbers as given. */
  const readinessRow = (bpm: number, out: Partial<ReadinessRow> = {}): ReadinessRow => ({
    label: 'c', bpm, meanWaitingShare: 0.05, p95WaitingShare: 0.12, longestWait: 14, p95Wait: 6, switchesPerStint: 1.5, turnBacks: 0,
    offstageWhileVisible: 0, longestDockedVisible: 0, inViewAfter: { median: 0, p90: 0, longest: 0 }, leaves: 0, edgeLeaves: 0,
    inViewAtNextSong: 0, calledBackMidLeave: 0, lateEntrances: 0, mostOnOneSpot: 0, ...out,
  });

  describe('formatOutOfSightReport', () => {
    it('prints a row a tempo: seconds in view after silence, in view at the next song, called back, missed cues, the edge share, the most on one spot', () => {
      const rows = [
        readinessRow(20, { inViewAfter: { median: 3.14, p90: 5.2, longest: 9 }, leaves: 12, edgeLeaves: 3, inViewAtNextSong: 2, calledBackMidLeave: 1, mostOnOneSpot: 2 }),
        readinessRow(110, { inViewAfter: { median: 2, p90: 4.06, longest: 6.5 }, leaves: 40, edgeLeaves: 10, lateEntrances: 4, mostOnOneSpot: 3 }),
        readinessRow(200),
      ];
      expect(formatOutOfSightReport(rows).split('\n')).toEqual([
        '| BPM | In view after silence, s (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |',
        '|---|---|---|---|---|---|---|',
        '| 20 | 3.1, 5.2, 9.0 | 2 | 1 | 0 | 25.0 % (3 of 12) | 2 |',
        '| 110 | 2.0, 4.1, 6.5 | 0 | 0 | 4 | 25.0 % (10 of 40) | 3 |',
        '| 200 | 0.0, 0.0, 0.0 | 0 | 0 | 0 | 0.0 % (0 of 0) | 0 |',
      ]);
    });
  });

  // Roadmap 107 Task 33c (Checkpoint C's review): the door report's table on written rows; the full-grid test above is
  // the sim's check that nobody is offstage in view.
  describe('formatDoorReport', () => {
    it('prints a row a tempo: turn-backs, robots offstage while visible, the longest Docked visible', () => {
      const rows = [readinessRow(20, { turnBacks: 3, offstageWhileVisible: 1, longestDockedVisible: 4.26 }), readinessRow(110)];
      expect(formatDoorReport(rows).split('\n')).toEqual([
        '| BPM | Turn-backs | Offstage visible | Longest Docked visible |',
        '|---|---|---|---|',
        '| 20 | 3 | 1 | 4.3 s |',
        '| 110 | 0 | 0 | 0.0 s |',
      ]);
    });
  });

  describe('formatReadinessReport', () => {
    it('renders the overall table, then the worst seeds by waiting share', () => {
      const rows: ReadinessRow[] = [readinessRow(20)];
      const seeds: ReadinessSeedRow[] = [
        { label: 'c', bpm: 20, x: 0, y: 0, sites: 9, waitingShare: 0.01, longestWait: 2, switchesPerStint: 1, turnBacks: 0 },
        { label: 'c', bpm: 20, x: 40, y: -80, sites: 5, waitingShare: 0.2, longestWait: 14, switchesPerStint: 2, turnBacks: 0 },
      ];
      const lines = formatReadinessReport(rows, seeds).trim().split('\n');
      expect(lines[0]).toMatch(/^\| Cooldown \| BPM \|/);
      expect(lines[2]).toBe('| c | 20 | 5.0 % | 12.0 % | 14.0 s | 6.0 s | 1.50 | 0 | 0 | 0.0 s |');
      const worst = lines.findIndex((l) => l.includes('| 40 | -80 |'));
      const best = lines.findIndex((l) => l.includes('| 0 | 0 | 9 |'));
      expect(worst).toBeGreaterThan(2);
      expect(worst).toBeLessThan(best);
    });
  });
});
