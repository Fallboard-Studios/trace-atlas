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
  runLoopSim,
  runReadinessSim,
  formatReadinessReport,
  formatDoorReport,
  type LifecycleStep,
  type LoopSimEvent,
  type LoopSimOptions,
  type LoopSimResult,
  type LoopSimWorld,
  type ReadinessRow,
  type ReadinessSeedRow,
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
  generateSongStart,
  songStartState,
  spawnInitialCompanies,
  spawnInitialRoster,
} from './spawnSystem';
import { placeDistrict } from './districts';
import { getWorkSite } from './workSites';
import { isWorkSiteEligible } from './jobHosts';
import { deriveStations, hostObstacles, type Station } from './stations';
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
  STATION_ARC_SECONDS,
  WAIT_RETRY_SECONDS,
  BEATS_PER_MEASURE,
  BACK_HOSTS_ENABLED,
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
// LOOP SIM (Phase 43 Task 15 — readiness and handoff, spec §5.2)
// ========================================

const VENT = JobType.VentExtraction;
const SURVEY = JobType.AcousticSurvey;

/** A station stub. */
const station = (id: string, x: number, y: number, capacity = 6): Station => ({ id, center: { x, y }, port: { x, y }, capacity, gemSeed: 0 });

/** A lifecycle snapshot stub. */
function snap(id: string, docking: DockingState): RobotLifecycleSnapshot {
  return { id, docking, batteryLevel: docking === DockingState.Active ? 100 : 50 };
}

/** A lifecycle that only changes docking where the script says, at that measure. */
function scripted(plan: Record<number, Record<string, DockingState>> = {}): LifecycleStep {
  return (roster, measure) => roster.map((r) => (plan[measure]?.[r.id] ? { ...r, docking: plan[measure][r.id] } : r));
}

/** 240 BPM → one measure per second, so measure m lands at t = m. */
const ONE_SECOND_MEASURES = 240;

function runScenario(opts: Partial<LoopSimOptions> & Pick<LoopSimOptions, 'world' | 'roster'>): { result: LoopSimResult; trace: LoopSimEvent[] } {
  const trace: LoopSimEvent[] = [];
  const result = runLoopSim({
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

/** Every [start, end) interval during which a robot held each site (transit or working). */
function siteHolds(trace: LoopSimEvent[], end: number): { siteId: string; robotId: string; from: number; to: number }[] {
  const open = new Map<string, { siteId: string; from: number }>();
  const holds: { siteId: string; robotId: string; from: number; to: number }[] = [];
  for (const e of trace) {
    const cur = open.get(e.robotId);
    const holding = (e.activity === 'transit' || e.activity === 'working') && e.siteId !== undefined;
    if (cur && (!holding || cur.siteId !== e.siteId)) {
      holds.push({ siteId: cur.siteId, robotId: e.robotId, from: cur.from, to: e.t });
      open.delete(e.robotId);
    }
    if (holding && !open.has(e.robotId)) open.set(e.robotId, { siteId: e.siteId!, from: e.t });
  }
  for (const [robotId, cur] of open) holds.push({ siteId: cur.siteId, robotId, from: cur.from, to: end });
  return holds;
}

/** One placed world off the real placer, for the world-building tests. */
function placedWorld(x: number, y: number): { actors: Actor[]; noiseMap: ReturnType<typeof simNoiseMap> } {
  const id = `loop-sim-${x}-${y}`;
  registerLocale(id, x, y);
  return { actors: placeDistrict(id), noiseMap: simNoiseMap(x, y) };
}

describe('loop sim (Phase 43 Task 15 — readiness and handoff, spec §5.2)', () => {
  it('pins the loop constants it runs on', () => {
    expect(SWIM_SPEED).toBe(120);
    expect(STATION_ARC_SECONDS).toBe(1);
    expect(WAIT_RETRY_SECONDS).toBe(2);
    expect(BEATS_PER_MEASURE).toBe(4);
    expect(SIM_LOOP_SECONDS).toBe(600);
    expect(SIM_LOOP_BPMS).toEqual([20, 110, 200]);
  });

  describe('buildLoopWorld', () => {
    it('is every eligible host as a site (its work site jobs and park) and the world\'s seeded stations', () => {
      const { actors, noiseMap } = placedWorld(-120, 40);
      const world = buildLoopWorld(actors, noiseMap);
      const eligible = actors.filter((a) => isWorkSiteEligible(a, { backHosts: BACK_HOSTS_ENABLED }));
      expect(world.sites).toHaveLength(eligible.length);
      expect(world.sites.length).toBeGreaterThan(0);
      eligible.forEach((a, i) => {
        const ws = getWorkSite(a)!;
        expect(world.sites[i].jobs).toEqual(ws.jobs);
        expect(world.sites[i].park).toEqual(ws.park);
      });
      // Actor ids collide across locales and may repeat; sim site ids must be unique within a world.
      expect(new Set(world.sites.map((s) => s.id)).size).toBe(world.sites.length);
      expect(world.stations).toEqual(deriveStations(noiseMap, hostObstacles(actors)));
    });
  });

  describe('runLoopSim — one robot, one site (hand-worked timeline)', () => {
    const world: LoopSimWorld = { stations: [station('s0', 0, 0)], sites: [{ id: 'a', jobs: [VENT], park: { x: 120, y: 0 } }] };
    const d = jobDuration(ONE_SECOND_MEASURES);

    it('exits, swims at SWIM_SPEED, works for jobDuration, then waits out the cooldown in WAIT_RETRY_SECONDS bobs', () => {
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active)] });
      const r0 = eventsOf(trace, 'r0').map((e) => [e.activity, +e.t.toFixed(3)]);
      const workEnd = STATION_ARC_SECONDS + 1 + d; // exit STATION_ARC_SECONDS + swim 120 px / 120 px/s
      // Cooldown 3 > one retry, so two bobs before the site is ready again; the swim back is zero-length.
      expect(r0).toEqual([
        ['emerging', 0],
        ['transit', STATION_ARC_SECONDS],
        ['working', STATION_ARC_SECONDS + 1],
        ['waiting', +workEnd.toFixed(3)],
        ['transit', +(workEnd + 4).toFixed(3)],
        ['working', +(workEnd + 4).toFixed(3)],
      ]);
      expect(result.waitingSeconds).toBeCloseTo(4);
      expect(result.waits.map((w) => +w.toFixed(3))).toEqual([4]);
      expect(result.activeSeconds).toBeCloseTo(12);
      expect(result.stints).toBe(1);
      expect(result.switches).toBe(0);
      expect(result.turnBacks).toBe(0);
      expect(result.chargingWhileVisible).toBe(0);
    });

    it('a job runs for jobDuration at the sim tempo — 6 s at 240 BPM (clamped from 200)', () => {
      expect(d).toBe(6);
    });

    it('slower tempo, longer jobs: 10 s at 20 BPM, 8 s at 110, 6 s at 200 (orbiter count no longer matters)', () => {
      const firstWaitAt = (bpm: number) =>
        runScenario({ world, roster: [snap('r0', DockingState.Active)], bpm, seconds: 14 }).trace.find((e) => e.activity === 'waiting')!.t;
      expect(firstWaitAt(20)).toBeCloseTo(STATION_ARC_SECONDS + 1 + 10);
      expect(firstWaitAt(110)).toBeCloseTo(STATION_ARC_SECONDS + 1 + 8);
      expect(firstWaitAt(200)).toBeCloseTo(STATION_ARC_SECONDS + 1 + 6);
    });

    it('with no sites at all, waits the whole shift as one unbroken wait', () => {
      const { result } = runScenario({ world: { stations: world.stations, sites: [] }, roster: [snap('r0', DockingState.Active)] });
      expect(result.waits).toHaveLength(1);
      expect(result.waits[0]).toBeCloseTo(12 - STATION_ARC_SECONDS);
      expect(result.waitingSeconds / result.activeSeconds).toBeCloseTo((12 - STATION_ARC_SECONDS) / 12);
    });

    it('a Docked robot stays hidden at its station and is never active time', () => {
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)] });
      expect(eventsOf(trace, 'r1')).toEqual([{ t: 0, robotId: 'r1', activity: 'offstage', stationId: 's0', visible: false }]);
      expect(result.activeSeconds).toBeCloseTo(12);
      expect(result.stints).toBe(1);
    });
  });

  describe('runLoopSim — sites and jobs', () => {
    it('one robot per site: two robots, one site, never both holding it', () => {
      const world: LoopSimWorld = { stations: [station('s0', 0, 0)], sites: [{ id: 'a', jobs: [VENT], park: { x: 120, y: 0 } }] };
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], seconds: 30 });
      const holds = siteHolds(trace, 30);
      expect(holds.length).toBeGreaterThan(2);
      for (const a of holds) for (const b of holds) {
        if (a === b || a.siteId !== b.siteId) continue;
        expect(a.to <= b.from + 1e-9 || b.to <= a.from + 1e-9).toBe(true);
      }
      expect(result.waitingSeconds).toBeGreaterThan(0);
    });

    it('the variety rule: the second robot out takes the job the first does not hold, even with a second site for it free', () => {
      // Two VENT sites, so a held site alone can't force the difference — only heldJobs can.
      const world: LoopSimWorld = {
        stations: [station('s0', 0, 0)],
        sites: [
          { id: 'a', jobs: [VENT], park: { x: 120, y: 0 } },
          { id: 'a2', jobs: [VENT], park: { x: 130, y: 0 } },
          { id: 'b', jobs: [SURVEY], park: { x: -120, y: 0 } },
        ],
      };
      const firstJobs = new Set<string>();
      for (let i = 0; i < 20; i++) {
        const { trace } = runScenario({ world, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Active)], rand: alea(`v${i}`) });
        const first = (id: string) => eventsOf(trace, id).find((e) => e.activity === 'transit')!.job;
        expect(first('r0')).not.toBe(first('r1'));
        firstJobs.add(first('r0')!);
      }
      // Guard: r0 really picked VENT in some runs (the case where the rule matters).
      expect(firstJobs.has(VENT)).toBe(true);
    });

    it('counts a job switch when the robot\'s own job has no ready site', () => {
      const world: LoopSimWorld = {
        stations: [station('s0', 0, 0)],
        sites: [
          { id: 'a', jobs: [VENT], park: { x: 120, y: 0 } },
          { id: 'b', jobs: [SURVEY], park: { x: 240, y: 0 } },
        ],
      };
      // Long cooldown: after one job at each site, nothing is ready, so exactly one switch.
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active)], cooldown: () => 100, seconds: 20 });
      expect(new Set(eventsOf(trace, 'r0').filter((e) => e.activity === 'working').map((e) => e.siteId))).toEqual(new Set(['a', 'b']));
      expect(result.switches).toBe(1);
      expect(result.stints).toBe(1);
    });

    it('a site freed by an abandoned transit is ready at once (no cooldown) for the next robot', () => {
      const world: LoopSimWorld = { stations: [station('s0', 0, 0)], sites: [{ id: 'a', jobs: [VENT], park: { x: 1200, y: 0 } }] };
      // r0 is recalled 1.1 s into a 10 s swim; r1 undocks at t = 3 and must find 'a' ready.
      const step = scripted({ 2: { r0: DockingState.Recalled }, 3: { r1: DockingState.Active } });
      const { trace } = runScenario({ world, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)], step });
      const r1 = eventsOf(trace, 'r1').map((e) => [e.activity, +e.t.toFixed(3), e.siteId]);
      expect(r1.slice(1, 3)).toEqual([['emerging', 3, undefined], ['transit', 3 + STATION_ARC_SECONDS, 'a']]);
    });
  });

  // Roadmap 94 Task 19 (spec §1.11): with the door on, a Recalled robot at its port waits for its hold's last bar and
  // goes in on the hold's bar line; one arriving with under half a measure left, or Docked already, is late.
  describe('runLoopSim — the wait at the door (roadmap 94 Task 19)', () => {
    const port: LoopSimWorld = { stations: [station('s0', 0, 0)], sites: [] };
    const far: LoopSimWorld = { stations: [station('s0', 0, 0)], sites: [{ id: 'a', jobs: [VENT], park: { x: 1200, y: 0 } }] };
    /** A member of 'co', Active. */
    const member = (id: string): RobotLifecycleSnapshot => ({ ...snap(id, DockingState.Active), companyId: 'co' } as RobotLifecycleSnapshot);
    /** A lifecycle that sets docking and the hold where the script says, at that measure. */
    const holds = (plan: Record<number, Record<string, [DockingState, number?]>>): LifecycleStep => (roster, measure) =>
      roster.map((r) => {
        const s = plan[measure]?.[r.id];
        return s ? { ...r, docking: s[0], dockingHoldUntilMeasure: s[1] } : r;
      });
    const entering = (trace: LoopSimEvent[]) => eventsOf(trace, 'r0').filter((e) => e.activity === 'entering' || e.activity === 'offstage').map((e) => [e.activity, +e.t.toFixed(3)]);

    it('an early arrival waits at the door, visible, until the last bar of its hold, and goes in on the bar line', () => {
      // 240 BPM, a measure a second. Recalled at 3 with its hold at 6 (its exit turn 5), at its port already: it
      // enters at 3, waits to 5, fades over the last bar and is charging at 6, as the hold lands.
      const step = holds({ 3: { r0: [DockingState.Recalled, 6] }, 6: { r0: [DockingState.Docked] } });
      const { result, trace } = runScenario({ world: port, roster: [member('r0')], step, door: true });
      expect(entering(trace)).toEqual([['entering', 3], ['offstage', 6]]);
      expect(result.doorWaits.map((w) => +w.toFixed(3))).toEqual([2]);
      expect(result.memberExits).toBe(1);
      expect(result.lateMembers).toBe(0);
      expect(result.chargingWhileVisible).toBe(0);
      expect(result.longestDockedVisible).toBe(0);
    });

    it('an arrival inside the first half of the last bar fades over what is left and goes in on the bar line', () => {
      // 192 BPM, a measure 1.25 s. Recalled at measure 2 (2.5 s) 180 px out: home at 4.0, inside the last bar
      // 3.75 to 5.0 with 1.0 s left (over half). Its hold is 4: charging at 5.0, no wait.
      const step = holds({ 2: { r0: [DockingState.Recalled, 4] }, 4: { r0: [DockingState.Docked] } });
      const { result, trace } = runScenario({ world: far, roster: [member('r0')], step, bpm: 192, door: true });
      expect(entering(trace)).toEqual([['entering', 4], ['offstage', 5]]);
      expect(result.doorWaits).toEqual([0]);
      expect(result.lateMembers).toBe(0);
    });

    it('a late arrival, Docked already, takes the next bar line: at once with half a measure or more left', () => {
      // As above with its hold at 3 (3.75 s): home at 4.0, Docked already; 1.0 s to the next bar line, so at once.
      const step = holds({ 2: { r0: [DockingState.Recalled, 3] }, 3: { r0: [DockingState.Docked] } });
      const { result, trace } = runScenario({ world: far, roster: [member('r0')], step, bpm: 192, door: true });
      expect(entering(trace)).toEqual([['entering', 4], ['offstage', 5]]);
      expect(result.doorWaits).toEqual([0]);
      expect(result.memberExits).toBe(1);
      expect(result.lateMembers).toBe(1);
    });

    it('a late arrival with under half a measure left before its hold holds to that bar line, then fades over the next measure', () => {
      // 300 BPM, a measure 0.8 s. Recalled at measure 2 (1.6 s) 72 px out with its hold at 3 (2.4 s): home at 2.2,
      // 0.2 s before the hold's bar line (under 0.4), so it is late: it holds to 2.4 and goes in on 3.2.
      const step = holds({ 2: { r0: [DockingState.Recalled, 3] }, 3: { r0: [DockingState.Docked] } });
      const { result, trace } = runScenario({ world: far, roster: [member('r0')], step, bpm: 300, door: true });
      expect(entering(trace)).toEqual([['entering', 2.2], ['offstage', 3.2]]);
      expect(result.doorWaits.map((w) => +w.toFixed(3))).toEqual([0.2]);
      expect(result.lateMembers).toBe(1);
    });

    it('counts a freelancer arrival, but not as a member exit', () => {
      const step = holds({ 3: { r0: [DockingState.Recalled, 6] }, 6: { r0: [DockingState.Docked] } });
      const { result } = runScenario({ world: port, roster: [snap('r0', DockingState.Active)], step, door: true });
      expect(result.arrivals).toBe(1);
      expect(result.memberExits).toBe(0);
      expect(result.doorWaits).toHaveLength(1);
    });

    it('with the door off, nothing changes: the entry is the arc, and no door is counted', () => {
      const step = holds({ 3: { r0: [DockingState.Recalled, 6] }, 6: { r0: [DockingState.Docked] } });
      const { result, trace } = runScenario({ world: port, roster: [member('r0')], step });
      expect(entering(trace)).toEqual([['entering', 3], ['offstage', 3 + STATION_ARC_SECONDS]]);
      expect(result.doorWaits).toEqual([]);
      expect(result.arrivals).toBe(0);
    });
  });

  describe('runLoopSim — recall and handoff', () => {
    const world: LoopSimWorld = { stations: [station('s0', 0, 0)], sites: [{ id: 'a', jobs: [VENT], park: { x: 120, y: 0 } }] };
    const d = jobDuration(ONE_SECOND_MEASURES);

    it('recalled mid-job: finishes the job, then returns, enters and is hidden — Docked while still visible is measured', () => {
      const step = scripted({ 3: { r0: DockingState.Recalled }, 4: { r0: DockingState.Docked } });
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active)], step });
      const workEnd = STATION_ARC_SECONDS + 1 + d;
      expect(eventsOf(trace, 'r0').map((e) => [e.activity, +e.t.toFixed(3), e.visible])).toEqual([
        ['emerging', 0, true],
        ['transit', STATION_ARC_SECONDS, true],
        ['working', STATION_ARC_SECONDS + 1, true],
        ['returning', +workEnd.toFixed(3), true],
        ['entering', +(workEnd + 1).toFixed(3), true],
        ['offstage', +(workEnd + 1 + STATION_ARC_SECONDS).toFixed(3), false],
      ]);
      expect(result.waitingSeconds).toBe(0);
      expect(result.turnBacks).toBe(0);
      expect(result.chargingWhileVisible).toBe(0);
      // Docked at t = 4, hidden at workEnd + 1 + STATION_ARC_SECONDS.
      expect(result.longestDockedVisible).toBeCloseTo(workEnd + 1 + STATION_ARC_SECONDS - 4);
      expect(result.dockedVisibleSeconds).toBeCloseTo(result.longestDockedVisible);
    });

    it('recalled in transit: abandons the swim and returns from where it is', () => {
      const far: LoopSimWorld = { stations: world.stations, sites: [{ id: 'a', jobs: [VENT], park: { x: 1200, y: 0 } }] };
      const { trace } = runScenario({ world: far, roster: [snap('r0', DockingState.Active)], step: scripted({ 2: { r0: DockingState.Recalled } }) });
      // At t = 2 it is (2 − STATION_ARC_SECONDS) × 120 = 120 px out; 1 s home.
      expect(eventsOf(trace, 'r0').map((e) => [e.activity, +e.t.toFixed(3)])).toEqual([
        ['emerging', 0],
        ['transit', STATION_ARC_SECONDS],
        ['returning', 2],
        ['entering', 3],
        ['offstage', 3 + STATION_ARC_SECONDS],
      ]);
    });

    it('recalled while waiting: stops waiting and returns now', () => {
      const { result, trace } = runScenario({ world: { stations: world.stations, sites: [] }, roster: [snap('r0', DockingState.Active)], step: scripted({ 3: { r0: DockingState.Recalled } }) });
      expect(eventsOf(trace, 'r0').map((e) => [e.activity, +e.t.toFixed(3)])).toEqual([
        ['emerging', 0],
        ['waiting', STATION_ARC_SECONDS],
        ['returning', 3],
        ['entering', 3],
        ['offstage', 3 + STATION_ARC_SECONDS],
      ]);
      expect(result.waits.map((w) => +w.toFixed(3))).toEqual([3 - STATION_ARC_SECONDS]);
    });

    it('recalled while exiting: finishes the exit, then turns straight round', () => {
      const { trace } = runScenario({ world, roster: [snap('r0', DockingState.Active)], bpm: 480, step: scripted({ 1: { r0: DockingState.Recalled } }) });
      // 480 BPM → measure 1 at t = 0.5, mid-exit.
      expect(eventsOf(trace, 'r0').map((e) => [e.activity, +e.t.toFixed(3)]).slice(0, 3)).toEqual([
        ['emerging', 0],
        ['returning', STATION_ARC_SECONDS],
        ['entering', STATION_ARC_SECONDS],
      ]);
    });

    it('turn-back while returning: Active again before it gets home → back to work, never charging', () => {
      const mid: LoopSimWorld = { stations: world.stations, sites: [{ id: 'a', jobs: [VENT], park: { x: 240, y: 0 } }] };
      // Work 3 → 3 + d (d = 6: 9); recalled at 4 (finishes), returning 2 s (9 … 11); Active at 10 → turn-back mid-swim.
      // (Recalled at 4, not 3: with the 1 s arc the robot arrives at exactly t = 3.)
      const step = scripted({ 4: { r0: DockingState.Recalled }, 10: { r0: DockingState.Active } });
      const { result, trace } = runScenario({ world: mid, roster: [snap('r0', DockingState.Active)], step });
      const r0 = eventsOf(trace, 'r0');
      const back = r0.findIndex((e) => e.activity === 'returning');
      expect(r0[back + 1].t).toBeCloseTo(10);
      expect(r0[back + 1].activity).not.toBe('entering');
      expect(r0.some((e) => e.activity === 'offstage')).toBe(false);
      expect(result.turnBacks).toBe(1);
      expect(result.stints).toBe(1);
    });

    it('turn-back mid-entry: Active lands during the entry arc → it comes straight back out to work, never charging', () => {
      // Park 150 px out (a 1.25 s swim), so the entry arc straddles a whole measure: work 2.25 →
      // 2.25 + d; recalled at 3 (finishes); home 1.25 s; entering 3.5 + d … 4.5 + d (d = 6: 9.5 … 10.5).
      const near: LoopSimWorld = { stations: world.stations, sites: [{ id: 'a', jobs: [VENT], park: { x: 150, y: 0 } }] };
      const step = scripted({ 3: { r0: DockingState.Recalled }, 10: { r0: DockingState.Active } });
      const { result, trace } = runScenario({ world: near, roster: [snap('r0', DockingState.Active)], step });
      const r0 = eventsOf(trace, 'r0');
      const entering = r0.findIndex((e) => e.activity === 'entering');
      expect(r0[entering].t).toBeCloseTo(3.5 + d);
      expect(r0[entering + 1].t).toBeCloseTo(10);
      expect(r0[entering + 1].activity).toBe('waiting'); // 'a' is still resting (cooldown 3 from 2.25 + d)
      expect(r0.some((e) => e.activity === 'offstage')).toBe(false);
      expect(result.turnBacks).toBe(1);
    });

    it('turn-back at the end of entry: Active again while it finished a recalled job → enters, then exits at once', () => {
      // Recalled at 3 while working (pending), Active again at 5, still working: it still goes home.
      const step = scripted({ 3: { r0: DockingState.Recalled }, 5: { r0: DockingState.Active } });
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active)], step });
      const r0 = eventsOf(trace, 'r0');
      const entered = r0.findIndex((e) => e.activity === 'offstage');
      expect(r0[entered].visible).toBe(false);
      expect(r0[entered + 1].activity).toBe('emerging');
      expect(r0[entered + 1].t).toBe(r0[entered].t);
      expect(result.turnBacks).toBe(1);
      expect(result.stints).toBe(2);
      expect(result.chargingWhileVisible).toBe(0);
    });

    it('a charging robot that turns Active exits and starts a stint', () => {
      const { result, trace } = runScenario({ world, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)], step: scripted({ 5: { r1: DockingState.Active } }) });
      expect(eventsOf(trace, 'r1')[1]).toEqual({ t: 5, robotId: 'r1', activity: 'emerging', stationId: 's0', visible: true });
      expect(result.stints).toBe(2);
    });

    it('returning robots take the nearest station with a free slot — a full one is skipped', () => {
      // r0 leaves s0 (far) and works beside s1, which the Docked r1 fills (capacity 1).
      const twoStations: LoopSimWorld = {
        stations: [station('s0', 0, 0, 1), station('s1', 200, 0, 1)],
        sites: [{ id: 'a', jobs: [VENT], park: { x: 150, y: 0 } }],
      };
      const step = scripted({ 3: { r0: DockingState.Recalled } });
      const { trace } = runScenario({ world: twoStations, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)], step });
      expect(eventsOf(trace, 'r1')).toHaveLength(1); // charging at s1 throughout
      expect(eventsOf(trace, 'r0').find((e) => e.activity === 'returning')!.stationId).toBe('s0');
      expect(eventsOf(trace, 'r0').find((e) => e.activity === 'offstage')!.stationId).toBe('s0');
    });

    it('…and the nearest station wins when it has room', () => {
      const twoStations: LoopSimWorld = {
        stations: [station('s0', 0, 0, 2), station('s1', 200, 0, 2)],
        sites: [{ id: 'a', jobs: [VENT], park: { x: 150, y: 0 } }],
      };
      const step = scripted({ 3: { r0: DockingState.Recalled } });
      const { trace } = runScenario({ world: twoStations, roster: [snap('r0', DockingState.Active), snap('r1', DockingState.Docked)], step });
      expect(eventsOf(trace, 'r0').find((e) => e.activity === 'offstage')!.stationId).toBe('s1');
    });
  });

  describe('runLoopSim — purity', () => {
    const world: LoopSimWorld = {
      stations: [station('s0', 0, 0), station('s1', 900, 300)],
      sites: [
        { id: 'a', jobs: [VENT], park: { x: 300, y: 200 } },
        { id: 'b', jobs: [SURVEY, VENT], park: { x: 700, y: 400 } },
      ],
    };
    const roster = ['r0', 'r1', 'r2'].map((id, i) => snap(id, i < 2 ? DockingState.Active : DockingState.Docked));

    it('is deterministic for the same rand seed', () => {
      const run = () => runScenario({ world, roster, rand: alea('det'), seconds: 120, step: scripted({ 10: { r0: DockingState.Recalled }, 20: { r2: DockingState.Active } }) });
      expect(run()).toEqual(run());
    });

    it('touches no store, no BeatClock and no GSAP', () => {
      const getState = vi.spyOn(useLocaleStore, 'getState');
      const to = vi.spyOn(gsap, 'to');
      const timeline = vi.spyOn(gsap, 'timeline');
      vi.mocked(subscribeToMeasure).mockClear();
      vi.mocked(getCurrentMeasure).mockClear();
      runScenario({ world, roster, seconds: 120 });
      expect(getState).not.toHaveBeenCalled();
      expect(to).not.toHaveBeenCalled();
      expect(timeline).not.toHaveBeenCalled();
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
        expect(r.chargingWhileVisible).toBe(0);
      }
      expect(seeds).toHaveLength(rows.length * worlds.length);
    });

    // Roadmap 97 Task 36: the readiness rows run on the form, as the live tick does since Task 30.
    it('runs the song step: each seed row is runLoopSim on buildSongSimRoster, stepped by stepSongLifecycle with the song carried', () => {
      const bpm = 110;
      const [shipped] = COOLDOWN_CANDIDATES;
      const { seeds } = runReadinessSim({ worlds, seconds: 240, bpms: [bpm], candidates: [shipped] });
      worlds.forEach(({ x, y, actors }, i) => {
        const noiseMap = simNoiseMap(x, y);
        const env = { bpm, worldKey: `${x}:${y}` };
        const start = buildSongSimRoster(noiseMap, env);
        let song = start.song;
        const r = runLoopSim({
          world: buildLoopWorld(actors, noiseMap),
          roster: start.roster,
          bpm,
          seconds: 240,
          rand: alea(`loop-sim:${x}:${y}:${bpm}`),
          step: (roster, measure) => {
            const next = stepSongLifecycle(roster as SongLifecycleSnapshot[], song, measure, env);
            song = next.song;
            return next.roster;
          },
          cooldown: shipped.cooldown,
          door: true,
        });
        expect(seeds[i], `${x}:${y}`).toEqual({
          label: shipped.label,
          bpm,
          x,
          y,
          sites: buildLoopWorld(actors, noiseMap).sites.length,
          waitingShare: r.activeSeconds > 0 ? r.waitingSeconds / r.activeSeconds : 0,
          longestWait: Math.max(0, ...r.waits),
          switchesPerStint: r.stints > 0 ? r.switches / r.stints : 0,
          turnBacks: r.turnBacks,
        });
      });
    });

    it('is deterministic and store-free once the worlds are placed', () => {
      const a = runReadinessSim({ worlds, seconds: 60 });
      const getState = vi.spyOn(useLocaleStore, 'getState');
      const b = runReadinessSim({ worlds, seconds: 60 });
      expect(getState).not.toHaveBeenCalled();
      expect(b).toEqual(a);
    });

    it('over the full grid at 20, 110 and 200 BPM for 10 minutes: zero robots charging while visible (the report is printed with LIFECYCLE_SIM_REPORT)', () => {
      const grid = SIM_SEED_COORDS.map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));
      const { rows, seeds } = runReadinessSim({ worlds: grid });
      for (const r of rows) expect(r.chargingWhileVisible).toBe(0);
      if (process.env.LIFECYCLE_SIM_REPORT) console.log(`\n${formatReadinessReport(rows, seeds)}`);
    }, 120_000);

    // Roadmap 94 Task 19: the door on (the song step since roadmap 97 Task 36).
    it('a few worlds at 110 BPM: members reach their ports, nobody charges while visible', () => {
      const few = SIM_SEED_COORDS.slice(0, 121).filter((_, i) => i % 30 === 0).map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));
      const { rows } = runReadinessSim({ worlds: few, bpms: [110], candidates: COOLDOWN_CANDIDATES.slice(0, 1) });
      expect(rows).toHaveLength(1);
      expect(rows[0].memberExits).toBeGreaterThan(0);
      expect(rows[0].chargingWhileVisible).toBe(0);
      expect(rows[0].doorWait.longest).toBeGreaterThan(0);
      expect(formatDoorReport(rows).split('\n')).toHaveLength(3);
    }, 120_000);

    it.runIf(!!process.env.LIFECYCLE_SIM_REPORT)('the door report: the full grid at 20, 110 and 200 BPM for 10 minutes', () => {
      const grid = SIM_SEED_COORDS.map(({ x, y }) => ({ x, y, actors: placedWorld(x, y).actors }));
      const { rows } = runReadinessSim({ worlds: grid, candidates: COOLDOWN_CANDIDATES.slice(0, 1) });
      console.log(`\n${formatDoorReport(rows)}\n\n${formatReadinessReport(rows, [])}`);
    }, 600_000);
  });

  describe('formatReadinessReport', () => {
    it('renders the overall table, then the worst seeds by waiting share', () => {
      const rows: ReadinessRow[] = [
        { label: 'c', bpm: 20, meanWaitingShare: 0.05, p95WaitingShare: 0.12, longestWait: 14, p95Wait: 6, switchesPerStint: 1.5, turnBacks: 0, chargingWhileVisible: 0, longestDockedVisible: 0, memberExits: 0, lateMembers: 0, doorWait: { median: 0, p90: 0, longest: 0 } },
      ];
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
