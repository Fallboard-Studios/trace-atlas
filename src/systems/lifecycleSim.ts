// ========================================
// IMPORTS
// ========================================
import alea from 'alea';
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';

import { DockingState, type JobType, type Robot, type RobotActivity } from '../types/Robot';
import type { Actor } from '../types/Actor';
import type { Box } from '../types/Box';
import type { Vec2 } from '../types/Vec2';
import {
  firstPlaces,
  generateGemSeed,
  generateRobotRosterBaseline,
  generateSongStart,
  generateSpawnPosition,
  songStartState,
} from './spawnSystem';
import { stepSongLifecycle } from './robotSystems';
import type { RobotLifecycleSnapshot, SongLifecycleSnapshot } from './robotSystems';
import { setlistSize, songOf, type SongEnv } from '../engine/songForm';
import type { SongBands } from '../data/bands/bandKeys';
import { OPENER, SHAPES } from '../data/songTables';
import type { SectionType, Song, SongState } from '../types/song';
import { robotLoadToLimits } from '../utils/audioBudget';
import { eligibleWorkSites, layerOf, parkOf, type RobotLayer, type WorkSite } from './workSites';
import { nearestExit, rowCovers, type RowCover } from './cover';
import { midgroundSilhouettes } from './midgroundSilhouettes';
import { buildTerrainProfile } from './terrainProfile';
import { siteCooldown } from './siteChoice';
import {
  bandSpot,
  chooseSite,
  chooseSlideOut,
  heldSpot,
  searchFrom,
  slideRest,
  stopOff,
  switchPointFor,
  type Choice,
  type Ground,
  type HeldSpot,
  type LeaveTo,
  type LoopRobot,
  type SiteSlot,
} from './siteAndSpot';
import { goHomePause, leaveTo, leavesOtherWay, slideOutSpread } from './stageCues';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import {
  AUDIO_LOAD_PRESETS,
  BACK_HOSTS_ENABLED,
  BEATS_PER_MEASURE,
  COOLDOWN_MAX,
  COOLDOWN_MIN,
  COOLDOWN_PER_SITE,
  EXIT_FADE_MIN_STEPS,
  POWER_DOWN_SECONDS,
  SLIDE_OUT_WAIT_SHARE,
  SWIM_SPEED,
  WAIT_RETRY_SECONDS,
} from '../constants';

/**
 * Headless lifecycle sims (docs/specs/ROBOT_JOBS_AND_STATIONS.md §5.2). Pure: real seeded rosters,
 * the real stepSongLifecycle, no store, no BeatClock, no GSAP.
 *
 * - Songs (roadmap 97 Task 26): each world through its opener and one whole setlist on stepSongLifecycle.
 * - Loop (Task 15; roadmap 107 Task 25, docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.11, §1.13 step 11): the work loop's own
 *   choices (siteAndSpot.ts) in seconds against the lifecycle in measures at a given BPM — readiness (waiting,
 *   switches) and handoff (turn-backs, a robot offstage while visible). Its robots go home after the music and hide
 *   behind cover or past the edge, and slide out in their Undocking bar (Task 26); it measures each leave (§1.13 step
 *   11: seconds in view after silence, in view at the next song, called back mid-leave, missed cues, the edge share,
 *   the most on one spot; formatOutOfSightReport). Pins the COOLDOWN_* constants.
 */

// ========================================
// SEED GRID
// ========================================

const GRID_AXIS = [-200, -160, -120, -80, -40, 0, 40, 80, 120, 160, 200];

/** The districts tests' 121 real locale coordinates (src/systems/districts.test.ts). */
export const SIM_SEED_COORDS: ReadonlyArray<{ x: number; y: number }> = GRID_AXIS.flatMap((x) => GRID_AXIS.map((y) => ({ x, y })));

/** The noise map a live locale at (x, y) gets (noiseMaps.ts's getLocaleNoiseMap with no
 *  attenuation-style override) — built directly, so the sim never reads or fills that cache. */
export function simNoiseMap(x: number, y: number): NoiseFunction2D {
  return createNoise2D(alea(`${x}:${y}`));
}

// ========================================
// SIMULATION
// ========================================

/** Nearest-rank percentile (p in 0..100). Does not mutate `values`. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) throw new Error('percentile of an empty list');
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}

/** Median, p90 and longest of a list, all 0 for an empty one. */
export interface Spread {
  median: number;
  p90: number;
  longest: number;
}

/** A list's Spread (nearest rank), all 0 for an empty one. */
const threeOf = (values: readonly number[]): Spread =>
  values.length > 0
    ? { median: percentile(values, 50), p90: percentile(values, 90), longest: percentile(values, 100) }
    : { median: 0, p90: 0, longest: 0 };

/** Out: Active or Recalled, so heard in the world. */
const isOutDocking = (d: DockingState) => d === DockingState.Active || d === DockingState.Recalled;

// ========================================
// THE SONG SIM (roadmap 97 Task 26, docs/specs/SONG_FORM.md §5.1, §5.3)
// ========================================

/**
 * The roster and song a fresh locale on this noise map starts with on the song form (spec §1.11): generateSongStart's
 * start at `env`'s tempo, world and bands from measure 0, as snapshots for stepSongLifecycle, under the ids `sim-0` to
 * `sim-11`, and the opener's first section with its groups named by them (songStartState, as spawn names it).
 */
export function buildSongSimRoster(noiseMap: NoiseFunction2D, env: SongEnv): { roster: SongLifecycleSnapshot[]; song: SongState } {
  const { entries, section, songIndex } = generateSongStart(noiseMap, { ...env, startMeasure: 0 });
  const roster = entries.map((entry, i) => ({ id: `sim-${i}`, ...entry }));
  return { roster, song: songStartState(section, roster.map((r) => r.id), songIndex) };
}

/** One measure of a song sim: the song and every robot's docking after that measure's step (measure 0: the start). */
export interface SongSimFrame {
  measure: number;
  song: SongState;
  /** In roster order. */
  docking: DockingState[];
}

/** One world's song sim at one tempo. */
export interface SongSimWorld {
  x: number;
  y: number;
  bpm: number;
  /** The roster's ids and companies, in roster order. */
  robots: { id: string; companyId?: string }[];
  /** Every song the frames reach, by song index, as songOf draws them in the sim's bands (their dials, CHORD_GRAMMAR
   *  §1.6): what a section's type and a song's shape are read from. */
  songs: Song[];
  /** The start, then one frame a measure, ending on the first bar of the song after the setlist. */
  frames: SongSimFrame[];
}

/** A bound no song sim reaches: a whole setlist at the slider's 200 BPM is a few thousand measures. */
const SONG_SIM_MEASURE_CAP = 100_000;

/**
 * The song sim (spec §5.1, §5.3): each world's roster from buildSongSimRoster stepped by stepSongLifecycle at a steady
 * `bpm` through its opener and one whole setlist, gaps included, to the first bar of the song after it, its sections
 * laid in `bands` (a theme's song bands, docs/specs/HOW_BUSY.md §1.3; Classic's with none). Hands back what happened on
 * every measure. Pure: no store, no BeatClock.
 */
export function runSongSim({
  coords = SIM_SEED_COORDS,
  bpm,
  bands,
}: {
  coords?: ReadonlyArray<{ x: number; y: number }>;
  bpm: number;
  bands?: SongBands;
}): SongSimWorld[] {
  return coords.map(({ x, y }) => {
    const env: SongEnv = { bpm, worldKey: `${x}:${y}`, ...(bands ? { bands } : {}) };
    let { roster, song } = buildSongSimRoster(simNoiseMap(x, y), env);
    const frames: SongSimFrame[] = [{ measure: 0, song, docking: roster.map((r) => r.docking) }];
    const end = 1 + setlistSize(env.worldKey);
    for (let measure = 1; song.songIndex < end; measure++) {
      if (measure > SONG_SIM_MEASURE_CAP) throw new Error(`runSongSim: ${env.worldKey} at ${bpm} BPM never ended its setlist`);
      ({ roster, song } = stepSongLifecycle(roster, song, measure, env));
      frames.push({ measure, song, docking: roster.map((r) => r.docking) });
    }
    return {
      x,
      y,
      bpm,
      robots: roster.map((r) => ({ id: r.id, ...(r.companyId !== undefined ? { companyId: r.companyId } : {}) })),
      songs: Array.from({ length: end + 1 }, (_, i) => songOf(env.worldKey, i, undefined, bands)),
      frames,
    };
  });
}

// ========================================
// THE SONG RUN'S ROWS (roadmap 97 Task 27, docs/specs/SONG_FORM.md §5.3)
// ========================================

/** A pooled reading: how many values, and the least, the median (nearest rank) and the most. */
export interface SongRunSpread {
  count: number;
  least: number;
  median: number;
  most: number;
}

/** Spec §5.3's six readings at one tempo, pooled over the worlds handed in. Seconds at the row's tempo. */
export interface SongRunRow {
  bpm: number;
  worlds: number;
  /** Each whole song's seconds (its sections, not its gap), by shape, in the tables' order. */
  songSeconds: { shapeId: string; seconds: SongRunSpread }[];
  /** Of every whole song, the share from 2 to 7 minutes, both ends in. */
  twoToSevenShare: number;
  /** The opener's seconds from its first bar to its first chorus's. */
  openerToChorus: SongRunSpread;
  /** The robots the Light tier sounds at once (the Audio Load budget's own limit at its Light preset). */
  lightTier: number;
  /** Each section type's cast over every section of a whole song (the robots the section has a spell for, all of it or
   *  partway; HOW_BUSY §1.5), and how many of it the Light tier sounds. */
  casts: { type: SectionType; cast: SongRunSpread; light: SongRunSpread }[];
  /** Of the whole songs with a chorus and a verse, the share where the first chorus has spells for more robots, as many,
   *  fewer. */
  chorusAgainstVerse: { songs: number; larger: number; equal: number; smaller: number };
  /** Over the setlist's measures (songs 1 and on, gaps in, the trailing first bar out), the share each company has a
   *  member out, the freelancers have one out, and each robot is out. Out = Active or Recalled. */
  outShare: { companies: SongRunSpread; freelancers: SongRunSpread; robots: SongRunSpread };
  /** Robots no section of the setlist has a spell for, summed over the worlds. */
  neverCast: number;
  /** A robot's seconds out before it turns for home (its landing on Active, or Active at the start, to its recall), by
   *  the type of the section playing on its landing. A landing that never turns is not counted. */
  turnSeconds: { type: SectionType; count: number; median: number; lowestTenth: number }[];
}

/** The nine section types in the report's order. */
const SECTION_ORDER: readonly SectionType[] = ['intro', 'verseIntro', 'verse', 'verseOutro', 'chorusIntro', 'chorus', 'chorusOutro', 'bridge', 'outro'];

/** The shapes in the report's order; a shape not in the tables follows, in the order seen. */
const SHAPE_ORDER: readonly string[] = [OPENER.id, ...SHAPES.map((s) => s.id)];

const spreadOf = (values: readonly number[]): SongRunSpread =>
  values.length > 0
    ? { count: values.length, least: percentile(values, 0), median: percentile(values, 50), most: percentile(values, 100) }
    : { count: 0, least: 0, median: 0, most: 0 };

/** A laid section's players: the robots it has a spell for, out for all of it or partway (docs/specs/HOW_BUSY.md §1.5). */
const spelledIn = (s: SongState): string[] => [...new Set(s.section.groups.flatMap((group) => group.ids))];

/** Push `value` onto `key`'s list. */
function pushTo<K>(lists: Map<K, number[]>, key: K, value: number): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}

/**
 * Spec §5.3's song-run rows over runSongSim's worlds at one tempo, pooled into one row. A song is whole when the frames
 * reach the song after it; the setlist is songs 1 and on. Reads the frames, the songs and the robots only.
 */
export function tallySongRun(worlds: readonly SongSimWorld[]): SongRunRow {
  if (worlds.length === 0) throw new Error('tallySongRun: no worlds');
  const bpm = worlds[0].bpm;
  if (worlds.some((w) => w.bpm !== bpm)) throw new Error('tallySongRun: worlds at more than one tempo');
  const secondsPerBar = (BEATS_PER_MEASURE * 60) / bpm;
  const lightTier = robotLoadToLimits(AUDIO_LOAD_PRESETS.light).maxAudibleRobots;

  const songSeconds = new Map<string, number[]>();
  const openerToChorus: number[] = [];
  const casts = new Map<SectionType, number[]>();
  const turns = new Map<SectionType, number[]>();
  const against = { songs: 0, larger: 0, equal: 0, smaller: 0 };
  const companyShares: number[] = [];
  const freelancerShares: number[] = [];
  const robotShares: number[] = [];
  let neverCast = 0;
  let songsInRange = 0;
  let songCount = 0;

  for (const world of worlds) {
    const { frames, songs, robots } = world;
    const whole = frames[frames.length - 1].song.songIndex;
    const typeOf = (s: SongState) => songs[s.songIndex].sections[s.section.index]?.type;

    // Each section of a whole song as it was laid, in order.
    const laidBySong = new Map<number, SongState[]>();
    for (const f of frames) {
      if (f.song.songIndex >= whole || typeOf(f.song) === undefined) continue;
      const list = laidBySong.get(f.song.songIndex) ?? [];
      if (list[list.length - 1]?.section.index !== f.song.section.index) list.push(f.song);
      laidBySong.set(f.song.songIndex, list);
    }
    for (const [songIndex, laid] of laidBySong) {
      const bars = laid.reduce((sum, s) => sum + s.section.bars, 0);
      const seconds = bars * secondsPerBar;
      pushTo(songSeconds, songs[songIndex].shapeId, seconds);
      songCount++;
      if (seconds >= 120 && seconds <= 420) songsInRange++;
      if (songIndex === 0) {
        const chorus = laid.find((s) => typeOf(s) === 'chorus');
        if (chorus) openerToChorus.push((chorus.section.start - laid[0].section.start) * secondsPerBar);
      }
      for (const s of laid) pushTo(casts, typeOf(s)!, spelledIn(s).length);
      const chorus = laid.find((s) => typeOf(s) === 'chorus');
      const verse = laid.find((s) => typeOf(s) === 'verse');
      if (chorus && verse) {
        against.songs++;
        const a = spelledIn(chorus).length;
        const b = spelledIn(verse).length;
        if (a > b) against.larger++;
        else if (a === b) against.equal++;
        else against.smaller++;
      }
    }

    // The setlist's measures: songs 1 and on, before the trailing first bar.
    const setlist = frames.filter((f) => f.song.songIndex >= 1 && f.song.songIndex < whole);
    if (setlist.length > 0) {
      const outCount = (indices: readonly number[]) => setlist.filter((f) => indices.some((i) => isOutDocking(f.docking[i]))).length / setlist.length;
      const groups = new Map<string | undefined, number[]>();
      robots.forEach((r, i) => groups.set(r.companyId, [...(groups.get(r.companyId) ?? []), i]));
      for (const [companyId, indices] of groups) (companyId === undefined ? freelancerShares : companyShares).push(outCount(indices));
      robots.forEach((_, i) => robotShares.push(outCount([i])));
      const spelled = new Set<string>();
      for (const [songIndex, laid] of laidBySong) if (songIndex >= 1) for (const s of laid) for (const id of spelledIn(s)) spelled.add(id);
      neverCast += robots.filter((r) => !spelled.has(r.id)).length;
    }

    // Stints: a landing on Active (or Active on the start frame) to the recall that ends it.
    robots.forEach((_, i) => {
      let landing: SongSimFrame | undefined;
      frames.forEach((f, n) => {
        const was = n > 0 ? frames[n - 1].docking[i] : undefined;
        const now = f.docking[i];
        if (now === DockingState.Active && was !== DockingState.Active) landing = f;
        if (now === DockingState.Recalled && was !== DockingState.Recalled && landing) {
          const type = typeOf(landing.song);
          if (type !== undefined) pushTo(turns, type, (f.measure - landing.measure) * secondsPerBar);
          landing = undefined;
        }
      });
    });
  }

  const byShape = [...songSeconds.keys()].sort((a, b) => rank(SHAPE_ORDER, a) - rank(SHAPE_ORDER, b));
  const types = (lists: Map<SectionType, number[]>) => SECTION_ORDER.filter((t) => lists.has(t));
  return {
    bpm,
    worlds: worlds.length,
    songSeconds: byShape.map((shapeId) => ({ shapeId, seconds: spreadOf(songSeconds.get(shapeId)!) })),
    twoToSevenShare: songCount > 0 ? songsInRange / songCount : 0,
    openerToChorus: spreadOf(openerToChorus),
    lightTier,
    casts: types(casts).map((type) => ({
      type,
      cast: spreadOf(casts.get(type)!),
      light: spreadOf(casts.get(type)!.map((n) => Math.min(n, lightTier))),
    })),
    chorusAgainstVerse:
      against.songs > 0
        ? { songs: against.songs, larger: against.larger / against.songs, equal: against.equal / against.songs, smaller: against.smaller / against.songs }
        : against,
    outShare: { companies: spreadOf(companyShares), freelancers: spreadOf(freelancerShares), robots: spreadOf(robotShares) },
    neverCast,
    turnSeconds: types(turns).map((type) => {
      const values = turns.get(type)!;
      return { type, count: values.length, median: percentile(values, 50), lowestTenth: percentile(values, 10) };
    }),
  };
}

/** Where `id` sits in `order`; past the end when it is not there. */
const rank = (order: readonly string[], id: string): number => {
  const i = order.indexOf(id);
  return i === -1 ? order.length : i;
};

/** The song-run rows as four markdown tables — for Results. Seconds as m:ss for songs, whole seconds for turns. */
export function formatSongReport(rows: readonly SongRunRow[]): string {
  const mmss = (s: number) => {
    const total = Math.round(s);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };
  const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
  const three = (s: SongRunSpread, f: (v: number) => string) => `${f(s.least)}, ${f(s.median)}, ${f(s.most)}`;
  const shapes = [...new Set(rows.flatMap((r) => r.songSeconds.map((s) => s.shapeId)))].sort((a, b) => rank(SHAPE_ORDER, a) - rank(SHAPE_ORDER, b));

  const songs = [`| BPM | ${shapes.join(' | ')} | 2–7 min | Opener to its chorus |`, `|---|${shapes.map(() => '---|').join('')}---|---|`];
  for (const r of rows) {
    const cells = shapes.map((id) => {
      const s = r.songSeconds.find((x) => x.shapeId === id);
      return s ? `${s.seconds.count}: ${three(s.seconds, mmss)}` : '–';
    });
    songs.push(`| ${r.bpm} | ${cells.join(' | ')} | ${pct(r.twoToSevenShare)} | ${three(r.openerToChorus, mmss)} |`);
  }

  const light = rows[0]?.lightTier ?? 0;
  const casts = [`| BPM | Section | Sections | Cast (fewest, median, most) | Light tier sounds, of ${light} (fewest, median, most) |`, '|---|---|---|---|---|'];
  for (const r of rows) for (const c of r.casts) casts.push(`| ${r.bpm} | ${c.type} | ${c.cast.count} | ${three(c.cast, String)} | ${three(c.light, String)} |`);

  const out = [
    '| BPM | Chorus against verse | Bars out: companies (lowest, median, highest) | Freelancers | Robots | Robots never cast |',
    '|---|---|---|---|---|---|',
  ];
  for (const r of rows) {
    const v = r.chorusAgainstVerse;
    const n = (share: number) => Math.round(share * v.songs);
    out.push(
      `| ${r.bpm} | ${n(v.larger)} larger, ${n(v.equal)} equal, ${n(v.smaller)} smaller | ${three(r.outShare.companies, pct)} | ${three(r.outShare.freelancers, pct)} | ${three(r.outShare.robots, pct)} | ${r.neverCast} |`,
    );
  }

  const turns = ['| BPM | Section | Stints | Out before turning, s (median, lowest tenth) |', '|---|---|---|---|'];
  for (const r of rows) for (const t of r.turnSeconds) turns.push(`| ${r.bpm} | ${t.type} | ${t.count} | ${Math.round(t.median)}, ${Math.round(t.lowestTenth)} |`);

  return [songs, casts, out, turns].map((t) => t.join('\n')).join('\n\n');
}

// ========================================
// LOOP SIM — WORLD AND ROSTER (Phase 43 Task 15; roadmap 107 Task 25)
// ========================================

/** Simulated seconds per seed (spec §5.2: 10 minutes). */
export const SIM_LOOP_SECONDS = 600;

/** The handoff tempos: the slowest and fastest measures the lifecycle runs at, and the midpoint (jobDuration 10 / 8 / 6 s). */
export const SIM_LOOP_BPMS: readonly number[] = [20, 110, 200];

/** A placed world as the work loop sees it (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.11). */
export interface LoopSimWorld {
  /** The world's eligible work sites by id, as the loop has them (eligibleWorkSites). */
  sites: ReadonlyMap<string, WorkSite>;
  /** What is solid in front of each robot row (cover.ts's rowCovers): where a robot hides. */
  cover: Readonly<Record<RobotLayer, RowCover>>;
  /** Everything solid between the robot rows (midgroundSilhouettes): what a layer switch must stay clear of. */
  midground: readonly Box[];
}

/** A placed world's eligible work sites, each row's cover and its midground, from its actors and the ground its noise map
 *  gives (buildTerrainProfile, so no locale's cache is read or filled). Pure over the actors. */
export function buildLoopWorld(actors: Actor[], noiseMap: NoiseFunction2D): LoopSimWorld {
  const { ground } = buildTerrainProfile(noiseMap);
  return {
    sites: eligibleWorkSites(actors, { backHosts: BACK_HOSTS_ENABLED }),
    cover: rowCovers(actors, ground),
    midground: midgroundSilhouettes(actors, ground),
  };
}

/** What spawn gives a robot that the loop's choices read (siteAndSpot.ts's LoopRobot, beyond its id and job): its gem
 *  seed and the audio its body scale reads, for its box, and where it spawned. */
export type SimBody = Pick<Robot, 'gemSeed' | 'audioAttributes' | 'octaveRange' | 'position'>;

/** Each robot's body by id, as spawnInitialRoster draws it at its roster index on this noise map: its gem seed, its voice
 *  and register (generateRobotRosterBaseline, a member's its founder's) and its spawn point below the world. Pure. */
export function simBodies(noiseMap: NoiseFunction2D, ids: readonly string[]): Record<string, SimBody> {
  const baseline = generateRobotRosterBaseline(noiseMap, ids.length);
  return Object.fromEntries(
    ids.map((id, i) => [
      id,
      {
        gemSeed: generateGemSeed(noiseMap, i),
        audioAttributes: baseline[i].audioAttributes,
        octaveRange: baseline[i].octaveRange,
        position: generateSpawnPosition(noiseMap, i),
      },
    ]),
  );
}

// ========================================
// LOOP SIM — ONE WORLD
// ========================================

/** One lifecycle measure over the roster — stepSongLifecycle in the grid sim, carrying the song; scripted in tests. */
export type LifecycleStep = (roster: RobotLifecycleSnapshot[], measure: number) => RobotLifecycleSnapshot[];

/** One world's song-form step for the loop sim (roadmap 97 Task 36): stepSongLifecycle with the song carried from
 *  measure to measure as the tick carries it, from `start`; and whether the measure just stepped begins a song (its song
 *  index moved on: the bar line its first note is heard on), for the count of robots in view at the next song. */
export function songLoopStep(start: SongState, env: SongEnv): { step: LifecycleStep; songStarts: (measure: number) => boolean } {
  let song = start;
  let begunOn = -1;
  return {
    step: (roster, measure) => {
      const next = stepSongLifecycle(roster as SongLifecycleSnapshot[], song, measure, env);
      if (next.song.songIndex !== song.songIndex) begunOn = measure;
      song = next.song;
      return next.roster;
    },
    songStarts: (measure) => measure === begunOn,
  };
}

export interface LoopSimOptions {
  world: LoopSimWorld;
  roster: RobotLifecycleSnapshot[];
  /** Each roster robot's body, by id (simBodies). */
  bodies: Readonly<Record<string, SimBody>>;
  /** The key the seeded draws are made under, as a locale's id is in the app: the first sites (firstPlaces) and the
   *  cue's draws for a robot going home (goHomePause, leavesOtherWay). */
  localeId: string;
  bpm: number;
  seconds: number;
  /** chooseNextSite's uniform draw. */
  rand: () => number;
  step: LifecycleStep;
  /** Whether the bar line of `measure`, just stepped, begins a song (its first note heard there): read after each step
   *  (songLoopStep's). None: no song starts, so nothing is counted in view at the next song. */
  songStarts?: (measure: number) => boolean;
  /** A site's rest for n eligible sites. Default siteCooldown. */
  cooldown?: (eligibleSiteCount: number) => number;
  /** Called on every activity change. */
  trace?: (event: LoopSimEvent) => void;
}

export interface LoopSimEvent {
  t: number;
  robotId: string;
  activity: RobotActivity;
  visible: boolean;
  /** The robot's position at `t`. */
  position: Vec2;
  /** transit / working only. */
  siteId?: string;
  job?: JobType;
  /** leaving: the spot it swims to, held until 'offstage'; a slide out's emerging: the spot it slides from, held until
   *  the slide ends. A cover one's box is taken by the others' searches. */
  spot?: HeldSpot;
}

export interface LoopSimResult {
  /** Seconds robots spent out on shift: emerging, transit, working or waiting. */
  activeSeconds: number;
  waitingSeconds: number;
  /** Every unbroken wait, in seconds (back-to-back retries are one wait). */
  waits: number[];
  /** Times a robot came out: Active at the start, or a slide out (the missed cue's included). */
  stints: number;
  /** Site choices whose job differs from the robot's previous one. */
  switches: number;
  /** Going home given up before the robot was out of sight: called back, or Active again. */
  turnBacks: number;
  /** Observations of a robot whose activity is 'offstage' while it is visible. Must stay 0. */
  offstageWhileVisible: number;
  /** Seconds a robot was still visible while the lifecycle had it Docked or Undocking, coming back ('emerging') aside. */
  dockedVisibleSeconds: number;
  longestDockedVisible: number;
  /** Every leave's seconds from silence (its bar line, or the moment it was sent home when later) to hidden: the
   *  pause, the power-down and the swim off (spec §1.13 step 11). A leave given up is not one. The sim has no audio
   *  lookahead: its bar line is heard as it runs, where the app's cue adds `secondsUntilHeard` and its robot starts
   *  that lead later, so these are the app's seconds less that lead. */
  inViewAfterSeconds: number[];
  /** Of those leaves, the ones past the edge. */
  edgeLeaves: number;
  /** Robots still going home in view as a song's first note is heard (songStarts), summed over the songs. */
  inViewAtNextSong: number;
  /** Robots the cue called back while going home in view (spec §1.13 step 6): Undocking before they were hidden. */
  calledBackMidLeave: number;
  /** Missed cues: a robot Active while still 'offstage', which comes out over half a bar (spec §1.6). */
  lateEntrances: number;
  /** The most robots hidden at once at one spot (the same kind and `hidden` point), over the run. */
  mostOnOneSpot: number;
}

/** Activities that count as out on shift. */
const ON_SHIFT: ReadonlySet<RobotActivity> = new Set<RobotActivity>(['emerging', 'transit', 'working', 'waiting']);

/** One swim: from where it starts to where it ends, over its seconds. Into the other row, the swim to the switch point
 *  carries the second swim (`then`); a second swim back into the front row writes the row at its end (`layerAtEnd`). */
interface Leg {
  from: Vec2;
  to: Vec2;
  start: number;
  end: number;
  then?: { to: Vec2; layer: RobotLayer };
  layerAtEnd?: RobotLayer;
}

/** A robot going home (spec §1.13 step 3): when its bar line is heard, its pause, its draw of the other way, its band
 *  spot draw (spec §1.17), and the step it is on ('pause' lit, then 'power', the power-down). */
interface Homeward {
  at: number;
  pause: number;
  otherWay: boolean;
  to: LeaveTo;
  step?: 'pause' | 'power';
}

interface SimRobot extends LoopRobot {
  activity: RobotActivity;
  visible: boolean;
  siteId?: string;
  layer: RobotLayer;
  /** The swim in flight, or the slide out's run (its start after the slide's wait). */
  leg?: Leg;
  home?: Homeward;
  /** The site a slide out came out toward, kept until it sets off: held for it (`held`), or headed for with nothing
   *  held (no site was ready); and the stop-off it swims through first (`via`, spec §1.16), cleared as it sets off
   *  for it, the rest kept until it reaches it. */
  comingTo?: { site: WorkSite; held: boolean; via?: Vec2 };
  /** The spot it hid at, kind and `hidden` point, while 'offstage' after a leave. */
  hiddenOn?: string;
  /** When the current activity ends; Infinity while it waits on the lifecycle. */
  until: number;
  /** When the current activity's time was last accounted. */
  since: number;
  waitStart?: number;
  dockedVisibleFrom?: number;
}

/**
 * The work loop (workLoop.ts; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6, §1.13, §1.14, §1.11) run headless for one world: an
 * event loop in seconds — swims at SWIM_SPEED (split at a layer switch point), jobs of jobDuration, WAIT_RETRY_SECONDS
 * bobs, going home — interleaved with lifecycle measures of BEATS_PER_MEASURE × 60 / bpm seconds. Its choices are the
 * loop's own (siteAndSpot.ts over a Ground of the sim's: chooseSite, chooseAmong, searchFrom, heldSpot), so nothing of
 * the fit, the search or the spots is copied.
 *
 * - The world's first bar: each Active robot takes its first place as spawn gives it (firstPlaces) and decides from
 *   there, as the loop's adopt does; each Docked one is 'offstage', hidden, at its spawn point.
 * - Recalled changes nothing. A Docked robot in view is sent home as the stage cue sends it, on the measure it is first
 *   seen Docked: the seconds to its hold's bar line (0 by then), its pause and its other way the cue's own draws
 *   (goHomePause, leavesOtherWay, leaveTo). It finishes its job, or stands where it is, its site given up with no
 *   cooldown; 'powering-down', it waits the later of its bar line and its job's end, then its pause, then
 *   POWER_DOWN_SECONDS; then 'leaving', one swim straight to searchFrom's `hidden` in its own row, the spot held, or on
 *   the edge a swim to its band spot and on past the edge nearest it (spec §1.17); 'offstage' as the last swim ends.
 * - Called back (Undocking with a hold while going home), or Active again while going home: going home given up (a
 *   turn-back); one finishing its job finishes it. Called back, it stands 'emerging' where it is; at 'active' it decides
 *   from there.
 * - The slide out (spec §1.6, §1.14; Task 26): an 'offstage' robot Undocking with a hold is cued on that measure, with
 *   the seconds to its hold's bar line and the cue's own spread (slideOutSpread). Its site and spot are chooseSlideOut's,
 *   as the loop's: the site held and its job taken (none ready: headed for the nearest site's park, nothing held), the
 *   spot held until the slide ends. Shown at `hidden`, 'emerging', it waits its share of the bar, then slides (a straight
 *   leg) to slideRest's point by its entrance. Active by then it sets off: to its site, or to the park it is headed for
 *   and a decision there; still Undocking, it waits at its rest and 'active' sets it off.
 * - The missed cue: Active while still 'offstage' (no Undocking bar seen). Counted, it slides out at once over half a bar
 *   (EXIT_FADE_MIN_STEPS sixteenths) with no spread, and goes to work.
 *
 * Lifecycle changes reach it the way the tick's do: on each measure, any → Active is 'active', and the cue's checks
 * follow (Docked in view and not going home → home; Undocking going home → called back; Undocking offstage → the slide
 * out). Ties go to the measure, then to roster order. Pure: no store, no BeatClock, no GSAP.
 */
export function runLoopSim(options: LoopSimOptions): LoopSimResult {
  const { world, roster, bodies, localeId, bpm, seconds, rand, step, songStarts, cooldown = siteCooldown, trace } = options;
  const measureSeconds = (BEATS_PER_MEASURE * 60) / bpm;
  /** The missed cue's slide: EXIT_FADE_MIN_STEPS sixteenths at the run's tempo (workLoop.ts's halfBar). */
  const halfBar = (EXIT_FADE_MIN_STEPS * 60) / bpm / 4;
  const rest = cooldown(world.sites.size);
  const siteState = new Map<string, SiteSlot>();
  const spots = new Map<string, HeldSpot>();

  const result: LoopSimResult = {
    activeSeconds: 0,
    waitingSeconds: 0,
    waits: [],
    stints: 0,
    switches: 0,
    turnBacks: 0,
    offstageWhileVisible: 0,
    dockedVisibleSeconds: 0,
    longestDockedVisible: 0,
    inViewAfterSeconds: [],
    edgeLeaves: 0,
    inViewAtNextSong: 0,
    calledBackMidLeave: 0,
    lateEntrances: 0,
    mostOnOneSpot: 0,
  };

  let lifecycle = roster;
  const robots: SimRobot[] = roster.map((r) => ({
    id: r.id,
    ...bodies[r.id],
    position: { ...bodies[r.id].position },
    layer: 'foreground',
    activity: 'offstage',
    visible: false,
    until: Infinity,
    since: 0,
  }));
  const docking = (r: SimRobot) => lifecycle[robots.indexOf(r)].docking;

  /** The loop's Ground, read at `t`: the sim's sites and their state, the cover, the held spots, its clock and roster. */
  const groundAt = (t: number): Ground => ({
    sites: world.sites,
    siteState,
    midground: world.midground,
    cover: world.cover,
    spots,
    now: () => t,
    rand,
    robots: robots.map((o, i) => ({ id: o.id, docking: lifecycle[i].docking, job: o.job, activity: o.activity })),
  });

  // ---- bookkeeping ----

  const emit = (r: SimRobot, t: number) => {
    if (!trace) return;
    const event: LoopSimEvent = { t, robotId: r.id, activity: r.activity, visible: r.visible, position: posAt(r, t) };
    if (r.activity === 'transit' || r.activity === 'working') {
      event.siteId = r.siteId;
      event.job = r.job;
    } else if (r.activity === 'leaving' || r.activity === 'emerging') {
      const spot = spots.get(r.id); // a called-back robot, 'emerging' where it stopped, holds none
      if (spot) event.spot = spot;
    }
    trace(event);
  };

  const account = (r: SimRobot, t: number) => {
    const dt = t - r.since;
    if (ON_SHIFT.has(r.activity)) result.activeSeconds += dt;
    if (r.activity === 'waiting') result.waitingSeconds += dt;
    r.since = t;
  };

  const setActivity = (r: SimRobot, activity: RobotActivity, t: number) => {
    account(r, t);
    if (r.activity === 'waiting' && activity !== 'waiting') result.waits.push(t - r.waitStart!);
    if (activity === 'waiting' && r.activity !== 'waiting') r.waitStart = t;
    const changed = r.activity !== activity;
    r.activity = activity;
    if (changed) emit(r, t);
  };

  const closeDockedVisible = (r: SimRobot, t: number) => {
    const span = t - r.dockedVisibleFrom!;
    result.dockedVisibleSeconds += span;
    result.longestDockedVisible = Math.max(result.longestDockedVisible, span);
    r.dockedVisibleFrom = undefined;
  };

  /** After every event or measure: the invariant, and how long the visuals lag a Docked robot (one coming back,
   *  'emerging' in its Undocking bar, is not lagging). */
  const observe = (t: number) => {
    robots.forEach((r, i) => {
      if (r.activity === 'offstage' && r.visible) result.offstageWhileVisible++;
      const d = lifecycle[i].docking;
      const lagging = r.visible && r.activity !== 'emerging' && (d === DockingState.Docked || d === DockingState.Undocking);
      if (lagging && r.dockedVisibleFrom === undefined) r.dockedVisibleFrom = t;
      else if (!lagging && r.dockedVisibleFrom !== undefined) closeDockedVisible(r, t);
    });
  };

  // ---- motion ----

  function posAt(r: SimRobot, t: number): Vec2 {
    const leg = r.leg;
    if (!leg) return r.position;
    // Before its start (a slide out's wait) it is where it starts.
    const k = leg.end > leg.start ? Math.min(1, Math.max(0, (t - leg.start) / (leg.end - leg.start))) : 1;
    return { x: leg.from.x + (leg.to.x - leg.from.x) * k, y: leg.from.y + (leg.to.y - leg.from.y) * k };
  }

  /** Kill the swim where it is (a second swim after a switch point dropped with it). */
  const stopAt = (r: SimRobot, t: number) => {
    r.position = posAt(r, t);
    r.leg = undefined;
  };

  const swimTo = (r: SimRobot, to: Vec2, t: number, more: Pick<Leg, 'then' | 'layerAtEnd'> = {}) => {
    const end = t + Math.hypot(to.x - r.position.x, to.y - r.position.y) / SWIM_SPEED;
    r.leg = { from: r.position, to: { ...to }, start: t, end, ...more };
    r.until = end;
  };

  /** A leg to `to` in row `layer` (workLoop.ts's legTo): one swim in the robot's own row; into the other, a swim to the
   *  switch point (`point`, else the robot's answer, else where it is), then a second swim on. Front → back writes the
   *  row at the point, back → front at the end (intoBackRow, intoFrontRow). */
  const legTo = (r: SimRobot, to: Vec2, layer: RobotLayer, t: number, point?: Vec2) => {
    if (r.layer === layer) {
      swimTo(r, to, t);
      return;
    }
    const at = point ?? switchPointFor(r, to, world.midground) ?? { ...r.position };
    swimTo(r, at, t, { then: { to, layer } });
  };

  /** The swim in flight has ended: the robot at its end, in the row it writes there; on into its second swim if it has
   *  one (true). */
  const land = (r: SimRobot, t: number): boolean => {
    const leg = r.leg!;
    r.position = leg.to;
    r.leg = undefined;
    if (leg.layerAtEnd) r.layer = leg.layerAtEnd;
    if (!leg.then) return false;
    if (leg.then.layer === 'background') {
      r.layer = 'background';
      swimTo(r, leg.then.to, t);
    } else {
      swimTo(r, leg.then.to, t, { layerAtEnd: leg.then.layer });
    }
    return true;
  };

  // ---- the site cycle (workLoop.ts) ----

  /** Give up the robot's site: with its rest after a job, with none when it never worked there. */
  const releaseSite = (r: SimRobot, t: number, withCooldown: boolean) => {
    if (!r.siteId) return;
    const s = siteState.get(r.siteId);
    if (s?.heldBy === r.id) siteState.set(r.siteId, { heldBy: undefined, readyAt: withCooldown ? t + rest : t });
    r.siteId = undefined;
  };

  const transit = (r: SimRobot, choice: Choice, t: number) => {
    const { site, job, point } = choice;
    siteState.set(site.id, { heldBy: r.id, readyAt: 0 });
    if (r.job && job !== r.job) result.switches++;
    r.job = job;
    r.siteId = site.id;
    legTo(r, parkOf(r, site), layerOf(site), t, point);
    setActivity(r, 'transit', t);
  };

  const wait = (r: SimRobot, t: number) => {
    r.siteId = undefined;
    setActivity(r, 'waiting', t);
    r.until = t + WAIT_RETRY_SECONDS;
  };

  /** The decision from wherever the robot is (resume): a ready site, else a wait. */
  const resume = (r: SimRobot, t: number) => {
    const choice = chooseSite(groundAt(t), r);
    if (choice) transit(r, choice, t);
    else wait(r, t);
  };

  /** The decision point as each leg ends (workLoop.ts's next). */
  const next = (r: SimRobot, t: number) => {
    r.until = Infinity;
    if (r.activity === 'leaving' || r.activity === 'offstage') return;
    if (r.home) {
      if (r.activity !== 'powering-down') pauseHome(r, t);
      return;
    }
    if (docking(r) === DockingState.Undocking) {
      setActivity(r, 'emerging', t);
      return;
    }
    resume(r, t);
  };

  // ---- coming out (spec §1.6, §1.14 steps 1-3) ----

  /** Mid-slide out: 'emerging' with its slide's leg still to end. */
  const sliding = (r: SimRobot) => r.activity === 'emerging' && r.leg !== undefined;

  /** The slide out (workLoop.ts's slideOut) over `seconds` with the cue's `spread`: chooseSlideOut's site and spot, the
   *  site held and its job taken when it was ready (else headed for it, nothing held), the spot held until the slide
   *  ends; shown at `hidden` in the site's row, 'emerging'; it waits `spread.wait × SLIDE_OUT_WAIT_SHARE × seconds`,
   *  then slides to slideRest's point by `seconds`, toward its stop-off with the spread's `to` (spec §1.16), else toward
   *  the site's park. A world with no site: it stays hidden, as the loop's does. Whether it came out. */
  const slideOut = (r: SimRobot, t: number, seconds: number, spread: { wait: number; reach: number; to?: Vec2 }): boolean => {
    const choice = chooseSlideOut(groundAt(t), r);
    if (!choice) return false;
    const { site, job, found } = choice;
    const waitFor = spread.wait * SLIDE_OUT_WAIT_SHARE * seconds;
    const via = spread.to ? stopOff(r, site, world.sites.values(), spread.to) : undefined;
    const rest = slideRest(found.spot, via ?? parkOf(r, site), spread.reach, seconds - waitFor);
    if (job) {
      siteState.set(site.id, { heldBy: r.id, readyAt: 0 });
      if (r.job && job !== r.job) result.switches++;
      r.job = job;
      r.siteId = site.id;
    }
    r.comingTo = { site, held: job !== null, via };
    spots.set(r.id, heldSpot(found, layerOf(site)));
    r.layer = layerOf(site);
    r.position = { ...found.spot.hidden };
    r.leg = { from: r.position, to: rest, start: t + waitFor, end: t + seconds };
    r.until = t + seconds;
    r.visible = true;
    r.hiddenOn = undefined;
    result.stints++;
    setActivity(r, 'emerging', t);
    return true;
  };

  /** The slide's end: at its rest, the spot let go. Active by then, it sets off; still Undocking, it waits there. */
  const endSlideOut = (r: SimRobot, t: number) => {
    r.position = r.leg!.to;
    r.leg = undefined;
    r.until = Infinity;
    spots.delete(r.id);
    if (docking(r) === DockingState.Active) setOff(r, t);
  };

  /** Off from a slide out (workLoop.ts's setOff): with a stop-off, first a swim to it, 'transit', in the site's row
   *  (its arrival sets off again: `finish`); then to its held site (transit), or, headed for a site with nothing held,
   *  a swim to its park, 'transit' with no site, and the decision there. */
  const setOff = (r: SimRobot, t: number) => {
    const { site, held, via } = r.comingTo!;
    if (via) {
      r.comingTo = { site, held };
      legTo(r, via, layerOf(site), t);
      setActivity(r, 'transit', t);
      return;
    }
    r.comingTo = undefined;
    if (held) {
      transit(r, { site, job: r.job }, t);
      return;
    }
    legTo(r, parkOf(r, site), layerOf(site), t);
    setActivity(r, 'transit', t);
  };

  // ---- going home (spec §1.13 step 3) ----

  /** Stopped where it is: its swim, bob or slide dropped, its site given up with no cooldown, and any site it was coming
   *  out toward forgotten. */
  const standStill = (r: SimRobot, t: number) => {
    stopAt(r, t);
    releaseSite(r, t, false);
    r.comingTo = undefined;
  };

  /** Sent home by the cue (workLoop.goHome): working, it finishes its job (the job's end pauses); otherwise it stands. */
  const goHome = (r: SimRobot, t: number, toBarLine: number, pause: number, otherWay: boolean, to: LeaveTo) => {
    r.home = { at: t + toBarLine, pause, otherWay, to };
    spots.delete(r.id);
    if (r.activity === 'working') return;
    standStill(r, t);
    pauseHome(r, t);
  };

  /** 'powering-down', lit, until the later of its bar line and now, then its pause; then the power-down. */
  const pauseHome = (r: SimRobot, t: number) => {
    const home = r.home!;
    setActivity(r, 'powering-down', t);
    const span = Math.max(0, home.at - t) + home.pause;
    home.step = 'pause';
    if (span > 0) r.until = t + span;
    else powerDown(r, t);
  };

  const powerDown = (r: SimRobot, t: number) => {
    r.home!.step = 'power';
    r.until = t + POWER_DOWN_SECONDS;
  };

  /** The swim off: searchFrom in its own row from where it is (the other way if the cue drew it), the spot held,
   *  'leaving', one swim straight to `hidden`; on the edge, a swim to its band spot and then on to the nearest of the
   *  left, right and top edges from there (spec §1.17 step 5), as the loop's swimOff. */
  const swimOff = (r: SimRobot, t: number) => {
    const found = searchFrom(groundAt(t), r, r.home!.otherWay);
    spots.set(r.id, heldSpot(found, r.layer));
    if (found.spot.kind === 'edge') {
      const band = bandSpot(r, r.layer, world.sites.values(), r.home!.to);
      swimTo(r, band, t, { then: { to: nearestExit(found.box, band), layer: r.layer } });
    } else {
      swimTo(r, found.spot.hidden, t);
    }
    setActivity(r, 'leaving', t);
  };

  /** Home: hidden where its last swim ended (its spot's `hidden`, or an edge leave's way out), the spot let go, no longer
   *  going home, 'offstage'. The leave is measured: its seconds from silence to hidden, whether it went past the edge,
   *  and how many robots now hide where it does. */
  const endHome = (r: SimRobot, t: number) => {
    const { spot } = spots.get(r.id)!;
    result.inViewAfterSeconds.push(t - r.home!.at);
    if (spot.kind === 'edge') result.edgeLeaves++;
    const here = `${spot.kind}:${r.position.x},${r.position.y}`;
    r.hiddenOn = here;
    result.mostOnOneSpot = Math.max(result.mostOnOneSpot, robots.filter((o) => o.hiddenOn === here).length);
    r.visible = false;
    spots.delete(r.id);
    r.home = undefined;
    r.until = Infinity;
    setActivity(r, 'offstage', t);
  };

  /** Going home given up (a turn-back): finishing its job, it finishes it (false); otherwise it stops where it is, its
   *  spot let go (true). */
  const giveUpHome = (r: SimRobot, t: number): boolean => {
    r.home = undefined;
    result.turnBacks++;
    if (r.activity === 'working') return false;
    standStill(r, t);
    spots.delete(r.id);
    r.until = Infinity;
    return true;
  };

  /** The current activity ran out. */
  const finish = (r: SimRobot, t: number) => {
    switch (r.activity) {
      case 'transit':
        if (land(r, t)) return;
        if (r.comingTo) {
          setOff(r, t); // at its stop-off: on to its site
          return;
        }
        if (!r.siteId) {
          next(r, t); // at the park it was headed for with nothing held: the decision there
          return;
        }
        setActivity(r, 'working', t);
        r.until = t + jobDuration(bpm);
        return;
      case 'working':
        releaseSite(r, t, true);
        next(r, t);
        return;
      case 'waiting':
        next(r, t);
        return;
      case 'powering-down':
        if (r.home?.step === 'pause') powerDown(r, t);
        else swimOff(r, t);
        return;
      case 'leaving':
        if (land(r, t)) return; // at its band spot: on to the way out
        endHome(r, t);
        return;
      case 'emerging':
        endSlideOut(r, t); // only a slide out's 'emerging' has an end
        return;
      default:
        r.until = Infinity;
    }
  };

  /** The cue's checks on a measure (stageCues.ts): a Docked robot in view, not going home, is sent home with the seconds
   *  to its hold's bar line and its own draws; an Undocking robot with a hold, going home, is called back, and one
   *  'offstage' slides out by its hold's bar line with its own spread. The sim has no audio, so no lookahead: its bar
   *  line is heard as it runs, where the cue adds `secondsUntilHeard` (the app's robot starts its pause, and ends its
   *  slide, that lead later). */
  const cue = (r: SimRobot, snapshot: RobotLifecycleSnapshot, measure: number, t: number) => {
    const hold = snapshot.dockingHoldUntilMeasure;
    if (snapshot.docking === DockingState.Docked && r.activity !== 'offstage' && !r.home) {
      const barLine = hold ?? measure;
      goHome(
        r, t, Math.max(0, barLine * measureSeconds - t), goHomePause(localeId, r.id, barLine),
        leavesOtherWay(localeId, r.id, barLine), leaveTo(localeId, r.id, barLine),
      );
    } else if (snapshot.docking === DockingState.Undocking && hold !== undefined) {
      if (r.home) {
        result.calledBackMidLeave++;
        if (giveUpHome(r, t)) setActivity(r, 'emerging', t);
      } else if (r.activity === 'offstage') {
        slideOut(r, t, Math.max(0, hold * measureSeconds - t), slideOutSpread(localeId, r.id, hold));
      }
    }
  };

  /** The lifecycle's 'active' (workLoop.onLifecycleChange): going home given up and a decision; 'offstage', the missed
   *  cue (a slide out over half a bar, counted when it comes out: a world with no site leaves it hidden); 'emerging': mid-slide nothing (its end sets it off), at a slide's rest
   *  it sets off, standing where a call back left it it decides. */
  const onActive = (r: SimRobot, t: number) => {
    if (r.home) {
      if (giveUpHome(r, t)) resume(r, t);
    } else if (r.activity === 'offstage') {
      if (slideOut(r, t, halfBar, { wait: 0, reach: 0 })) result.lateEntrances++;
    } else if (r.activity === 'emerging' && !sliding(r)) {
      if (r.comingTo) setOff(r, t);
      else resume(r, t);
    }
  };

  // ---- run ----

  // The world's first bar: firstPlaces, then each Active robot decides where it stands, in roster order (adopt).
  const places = firstPlaces(
    localeId,
    robots.map((r, i) => ({ ...r, docking: lifecycle[i].docking })),
    world.sites,
  );
  robots.forEach((r, i) => {
    const place = places.get(r.id);
    if (lifecycle[i].docking !== DockingState.Active || !place) {
      emit(r, 0);
      return;
    }
    r.visible = true;
    result.stints++;
    if (place.activity === 'transit') {
      r.position = { ...place.position };
      r.layer = place.layer;
      r.job = place.job;
    }
    resume(r, 0);
  });
  observe(0);

  let measure = 1;
  for (;;) {
    let due: SimRobot | null = null;
    for (const r of robots) if (r.until < (due?.until ?? Infinity)) due = r;
    const nextMeasureAt = measure * measureSeconds;
    if (nextMeasureAt <= seconds && nextMeasureAt <= (due?.until ?? Infinity)) {
      const before = lifecycle;
      lifecycle = step(lifecycle, measure);
      robots.forEach((r, i) => {
        if (before[i].docking !== DockingState.Active && lifecycle[i].docking === DockingState.Active) onActive(r, nextMeasureAt);
        cue(r, lifecycle[i], measure, nextMeasureAt);
      });
      if (songStarts?.(measure)) result.inViewAtNextSong += robots.filter((r) => r.visible && r.home).length;
      observe(nextMeasureAt);
      measure++;
      continue;
    }
    if (!due || due.until > seconds) break;
    const t = due.until; // finish() reschedules `until`
    finish(due, t);
    observe(t);
  }

  for (const r of robots) {
    account(r, seconds);
    if (r.activity === 'waiting') result.waits.push(seconds - r.waitStart!);
    if (r.dockedVisibleFrom !== undefined) closeDockedVisible(r, seconds);
  }
  return result;
}

// ========================================
// LOOP SIM — THE GRID
// ========================================

export interface CooldownCandidate {
  label: string;
  cooldown: (eligibleSiteCount: number) => number;
}

/** siteCooldown's clamp with other constants, labelled per/min/max. */
export function clampedCooldown(perSite: number, min: number, max: number): CooldownCandidate {
  return { label: `${perSite}/${min}/${max}`, cooldown: (n) => Math.min(Math.max(n * perSite, min), max) };
}

/**
 * The shipped siteCooldown (0.3/2/30, Crawford's Task 16b pick) first, then the previous pick
 * 0.4/3/30 (Task 15), the 0.6/4/30 first guess and a shorter rest for comparison. `0/0/0` (no rest)
 * is a reference, not a candidate: robots camp on one site forever.
 */
export const COOLDOWN_CANDIDATES: readonly CooldownCandidate[] = [
  { label: `${COOLDOWN_PER_SITE}/${COOLDOWN_MIN}/${COOLDOWN_MAX}`, cooldown: siteCooldown },
  clampedCooldown(0.4, 3, 30),
  clampedCooldown(0.6, 4, 30),
  clampedCooldown(0.2, 2, 30),
  clampedCooldown(0, 0, 0),
];

export interface ReadinessRow {
  label: string;
  bpm: number;
  /** Mean over seeds of waiting ÷ active time. */
  meanWaitingShare: number;
  p95WaitingShare: number;
  /** Longest unbroken wait anywhere, seconds. */
  longestWait: number;
  p95Wait: number;
  switchesPerStint: number;
  turnBacks: number;
  offstageWhileVisible: number;
  longestDockedVisible: number;
  /** Spec §1.13 step 11, pooled over the worlds: every leave's seconds in view after silence, as a spread. */
  inViewAfter: Spread;
  /** The leaves, and of them the ones past the edge. */
  leaves: number;
  edgeLeaves: number;
  /** Summed over the worlds. */
  inViewAtNextSong: number;
  calledBackMidLeave: number;
  lateEntrances: number;
  /** The most of any world. */
  mostOnOneSpot: number;
}

export interface ReadinessSeedRow {
  label: string;
  bpm: number;
  x: number;
  y: number;
  sites: number;
  waitingShare: number;
  longestWait: number;
  switchesPerStint: number;
  turnBacks: number;
}

/**
 * Every candidate × tempo over every placed world, `seconds` each, on the real roster, lifecycle, sites and cover:
 * buildSongSimRoster at each tempo and its bodies (simBodies), stepSongLifecycle with the song carried (roadmap 97
 * Task 36), the draws keyed by the world's coordinates. Each world's rand is seeded by coordinates and tempo, so
 * candidates are compared on the same draws. Store-free once the worlds are placed.
 */
export function runReadinessSim(options: {
  worlds: ReadonlyArray<{ x: number; y: number; actors: Actor[] }>;
  seconds?: number;
  bpms?: readonly number[];
  candidates?: readonly CooldownCandidate[];
}): { rows: ReadinessRow[]; seeds: ReadinessSeedRow[] } {
  const { worlds, seconds = SIM_LOOP_SECONDS, bpms = SIM_LOOP_BPMS, candidates = COOLDOWN_CANDIDATES } = options;
  const prepared = worlds.map(({ x, y, actors }) => {
    const noiseMap = simNoiseMap(x, y);
    return { x, y, noiseMap, world: buildLoopWorld(actors, noiseMap) };
  });

  const rows: ReadinessRow[] = [];
  const seeds: ReadinessSeedRow[] = [];
  for (const { label, cooldown } of candidates) {
    for (const bpm of bpms) {
      const shares: number[] = [];
      const waits: number[] = [];
      let switches = 0;
      let stints = 0;
      let turnBacks = 0;
      let offstageWhileVisible = 0;
      let longestDockedVisible = 0;
      const inViewAfter: number[] = [];
      let edgeLeaves = 0;
      let inViewAtNextSong = 0;
      let calledBackMidLeave = 0;
      let lateEntrances = 0;
      let mostOnOneSpot = 0;
      for (const w of prepared) {
        const env = { bpm, worldKey: `${w.x}:${w.y}` };
        // The song step (roadmap 97 Task 36), the world's song carried from measure to measure as the tick carries it.
        const start = buildSongSimRoster(w.noiseMap, env);
        const r = runLoopSim({
          world: w.world,
          roster: start.roster,
          bodies: simBodies(w.noiseMap, start.roster.map((s) => s.id)),
          localeId: env.worldKey,
          bpm,
          seconds,
          rand: alea(`loop-sim:${w.x}:${w.y}:${bpm}`),
          ...songLoopStep(start.song, env),
          cooldown,
        });
        inViewAfter.push(...r.inViewAfterSeconds);
        edgeLeaves += r.edgeLeaves;
        inViewAtNextSong += r.inViewAtNextSong;
        calledBackMidLeave += r.calledBackMidLeave;
        lateEntrances += r.lateEntrances;
        mostOnOneSpot = Math.max(mostOnOneSpot, r.mostOnOneSpot);
        const share = r.activeSeconds > 0 ? r.waitingSeconds / r.activeSeconds : 0;
        shares.push(share);
        waits.push(...r.waits);
        switches += r.switches;
        stints += r.stints;
        turnBacks += r.turnBacks;
        offstageWhileVisible += r.offstageWhileVisible;
        longestDockedVisible = Math.max(longestDockedVisible, r.longestDockedVisible);
        seeds.push({
          label,
          bpm,
          x: w.x,
          y: w.y,
          sites: w.world.sites.size,
          waitingShare: share,
          longestWait: Math.max(0, ...r.waits),
          switchesPerStint: r.stints > 0 ? r.switches / r.stints : 0,
          turnBacks: r.turnBacks,
        });
      }
      rows.push({
        label,
        bpm,
        meanWaitingShare: shares.length > 0 ? shares.reduce((s, v) => s + v, 0) / shares.length : 0,
        p95WaitingShare: shares.length > 0 ? percentile(shares, 95) : 0,
        longestWait: Math.max(0, ...waits),
        p95Wait: waits.length > 0 ? percentile(waits, 95) : 0,
        switchesPerStint: stints > 0 ? switches / stints : 0,
        turnBacks,
        offstageWhileVisible,
        longestDockedVisible,
        inViewAfter: threeOf(inViewAfter),
        leaves: inViewAfter.length,
        edgeLeaves,
        inViewAtNextSong,
        calledBackMidLeave,
        lateEntrances,
        mostOnOneSpot,
      });
    }
  }
  return { rows, seeds };
}

/** The out-of-sight rows (spec §1.13 step 11, §5.3) as a markdown table, a line a row (a tempo): the seconds a robot is
 *  in view after its music (median, p90, longest), the robots still in view at the next song, the robots called back
 *  mid-leave, the missed cues, the edge share of the leaves and the most robots hidden on one spot. The seconds are the
 *  sim's, with no audio lookahead (LoopSimResult.inViewAfterSeconds). */
export function formatOutOfSightReport(rows: readonly ReadinessRow[]): string {
  const s = (v: number) => v.toFixed(1);
  const lines = [
    '| BPM | In view after silence, s (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |',
    '|---|---|---|---|---|---|---|',
  ];
  for (const r of rows) {
    const share = r.leaves > 0 ? r.edgeLeaves / r.leaves : 0;
    const { median, p90, longest } = r.inViewAfter;
    lines.push(
      `| ${r.bpm} | ${s(median)}, ${s(p90)}, ${s(longest)} | ${r.inViewAtNextSong} | ${r.calledBackMidLeave} | ${r.lateEntrances} | ${(share * 100).toFixed(1)} % (${r.edgeLeaves} of ${r.leaves}) | ${r.mostOnOneSpot} |`,
    );
  }
  return lines.join('\n');
}

/** The handoff rows as a markdown table — for Results: turn-backs, robots offstage in view (must be 0), and the longest
 *  a Docked robot stayed in view. The wait at the door went with the stations (roadmap 107 Task 25). */
export function formatDoorReport(rows: readonly ReadinessRow[]): string {
  const sec = (v: number) => `${v.toFixed(1)} s`;
  const lines = ['| BPM | Turn-backs | Offstage visible | Longest Docked visible |', '|---|---|---|---|'];
  for (const r of rows) lines.push(`| ${r.bpm} | ${r.turnBacks} | ${r.offstageWhileVisible} | ${sec(r.longestDockedVisible)} |`);
  return lines.join('\n');
}

/** Seeds listed per candidate × tempo in the report. */
const WORST_SEEDS_LISTED = 10;

/** Spec §5.2's targets: mean waiting under 10 % of active time, no wait over 15 s. */
const TARGET_WAITING_SHARE = 0.1;
const TARGET_LONGEST_WAIT = 15;

/** The overall table, then per candidate × tempo the seeds that miss a target and the worst ones. */
export function formatReadinessReport(rows: readonly ReadinessRow[], seeds: readonly ReadinessSeedRow[]): string {
  const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
  const sec = (v: number) => `${v.toFixed(1)} s`;
  const lines = [
    '| Cooldown | BPM | Mean waiting | p95 waiting | Longest wait | p95 wait | Switches / stint | Turn-backs | Offstage visible | Longest Docked visible |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const r of rows) {
    lines.push(
      `| ${r.label} | ${r.bpm} | ${pct(r.meanWaitingShare)} | ${pct(r.p95WaitingShare)} | ${sec(r.longestWait)} | ${sec(r.p95Wait)} | ${r.switchesPerStint.toFixed(2)} | ${r.turnBacks} | ${r.offstageWhileVisible} | ${sec(r.longestDockedVisible)} |`,
    );
  }
  for (const r of rows) {
    const group = seeds.filter((s) => s.label === r.label && s.bpm === r.bpm);
    const missing = group.filter((s) => s.waitingShare >= TARGET_WAITING_SHARE || s.longestWait > TARGET_LONGEST_WAIT).length;
    lines.push('', `${r.label} at ${r.bpm} BPM — seeds missing a target: ${missing} / ${group.length}. Worst by waiting:`, '');
    lines.push('| Cooldown | BPM | x | y | Sites | Waiting | Longest wait | Switches / stint | Turn-backs |', '|---|---|---|---|---|---|---|---|---|');
    for (const s of [...group].sort((a, b) => b.waitingShare - a.waitingShare).slice(0, WORST_SEEDS_LISTED)) {
      lines.push(`| ${s.label} | ${s.bpm} | ${s.x} | ${s.y} | ${s.sites} | ${pct(s.waitingShare)} | ${sec(s.longestWait)} | ${s.switchesPerStint.toFixed(2)} | ${s.turnBacks} |`);
    }
  }
  return lines.join('\n');
}
