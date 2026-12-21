// ========================================
// howBusy — the busy run (docs/tasks/HOW_BUSY.md Task 21, docs/specs/HOW_BUSY.md §5.3)
// ========================================
// Gate A's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:busy` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It prints:
// - the busy run under Classic: the song sim over the 121-coordinate grid, the opener and one whole setlist a world, at
//   25, 60, 100 and 160 BPM, each tempo tallied by tallyBusyRun and printed as formatBusyReport's twelve tables;
// - under each of the thirteen other themes, the same run's song maps and how thin it is, two of the same tables;
// - spec §5.5's measured criteria under Classic, each met or missed: the last chorus over the first in 70 % of songs
//   with two choruses (the share fuller beside it), three places or more for the highest rating in each shape, the
//   notes a bar rising bracket to bracket at the median.
// The robots play their Classic melodies under every theme: simPlayersOf reads the loading context, which this run
// leaves at Classic, so only Classic's notes are printed. Read the output and copy the tables into the plan's Results.
// A miss is reported as a miss.
// - the cost (Task 40, A20): entriesForStep a step with Kryndara's twelve robots registered, on a rating that moves
//   every bar, beside the same read with every robot held at as written. In µs a step and as a share of a step at
//   200 BPM. No bar is set.
// It writes Classic's report with its criteria and each theme's two tables (headed by the theme's name), less the
// seconds line, to scripts/sketch/out/busy-run.md (the folder is ignored by git) after the last theme, so a run can be
// compared with an earlier one (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §5.2). A run missing a theme (-t, or a case that
// threw) writes nothing and says so. The cost stays on the console: its times move run to run.

// ========================================
// IMPORTS
// ========================================
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { afterAll, afterEach, describe, it } from 'vitest';
import { formatBusyReport, simPlayersOf, tallyBusyRun, type BusyPlayer, type BusyPlayersOf, type BusyRunRow } from '@/systems/busyRun';
import { SIM_SEED_COORDS, percentile, runSongSim, simNoiseMap } from '@/systems/lifecycleSim';
import { resolveBands, songBandsOf } from '@/data/bands/resolveBands';
import { THEME_IDS, type ThemeId } from '@/data/bands/themes';
import { getBand } from '@/data/bands/loadingContext';
import { FULLNESS_AS_WRITTEN } from '@/constants';
import { entriesForStep, registerMelody, unregisterMelody } from '@/engine/audioEngine/melodyRegistry';
import { seatsAt } from '@/engine/companySeats';
import { voiceChord } from '@/engine/harmonySystem';
import { composeRobotMelody } from '@/engine/regenerateMelody';
import type { Part } from '@/engine/sectionGroups';
import { generateCompanyMembership, generateCompositionSeed, generateRobotRosterBaseline } from '@/systems/spawnSystem';
import { themeName } from '@/utils/loadingNames';
import { worldKeyOf } from '@/utils/worldKey';
import { DockingState, type Robot } from '@/types/Robot';

// ========================================
// CONSTANTS
// ========================================

/** The busy run's tempos (spec §5.3): the seeded ends, and two between. */
const BUSY_BPMS = [25, 60, 100, 160];

/** Spec §5.5: the last chorus's average rating over the first's in at least this share of songs with two choruses. */
const RISE_SHARE_MIN = 0.7;

/** Spec §5.5: at least this many places in each shape hold a song's highest rating. */
const PLACES_MIN = 3;

/** Where the busy run's report is written. */
const OUTPUT = resolve('scripts/sketch/out/busy-run.md');

/** formatBusyReport's tables, in its order. */
const TABLES = [
  'maps',
  'choruses',
  'peaks',
  'out',
  'partway',
  'thin',
  'notes',
  'thinning',
  'own',
  'phone',
  'singers',
  'room',
] as const;

// ========================================
// THE RUNS
// ========================================

/** simPlayersOf, composed once a world: the players are the same at every tempo and under every theme. */
function rememberedPlayers(): BusyPlayersOf {
  const memo = new Map<string, ReadonlyMap<string, BusyPlayer>>();
  return (world) => {
    const key = `${world.x}:${world.y}`;
    let players = memo.get(key);
    if (!players) {
      players = simPlayersOf(world);
      memo.set(key, players);
    }
    return players;
  };
}

/** The busy run under `theme`'s song bands, a row a tempo. */
function busyRun(theme: ThemeId, playersOf: BusyPlayersOf): BusyRunRow[] {
  const bands = songBandsOf(resolveBands(theme, {}));
  return BUSY_BPMS.map((bpm) => tallyBusyRun(runSongSim({ coords: SIM_SEED_COORDS, bpm, bands }), bands, playersOf));
}

/** One of formatBusyReport's tables, by name. */
const tableOf = (report: string, table: (typeof TABLES)[number]): string => report.split('\n\n')[TABLES.indexOf(table)];

const pct = (v: number) => `${(v * 100).toFixed(1)} %`;

/** Spec §5.5's three measured criteria at one tempo, each met or missed. */
function criteriaOf(r: BusyRunRow): string[] {
  const rise = r.chorusesRise;
  const few = r.peaks.filter((shape) => shape.places.length < PLACES_MIN);
  const filled = r.notes.filter((bracket) => bracket.notes.count > 0);
  const rising = filled.every((bracket, i) => i === 0 || bracket.notes.median > filled[i - 1].notes.median);
  const empty = r.notes.filter((bracket) => bracket.notes.count === 0).map((bracket) => `${bracket.from}–${bracket.to}`);
  return [
    `- ${r.bpm} BPM, the last chorus's rating over the first's in ${pct(RISE_SHARE_MIN)} of songs with two choruses: ${rise.higherRating >= RISE_SHARE_MIN ? 'MET' : 'MISSED'} (${pct(rise.higherRating)} of ${rise.songs}; the last fuller in ${pct(rise.fuller)})`,
    `- ${r.bpm} BPM, ${PLACES_MIN} places or more holding the highest rating in each shape: ${few.length === 0 ? 'MET' : `MISSED (${few.map((shape) => `${shape.shapeId} ${shape.places.length}`).join(', ')})`}`,
    `- ${r.bpm} BPM, notes a bar rising bracket to bracket at the median: ${rising ? 'MET' : 'MISSED'} (${r.notes.map((bracket) => (bracket.notes.count > 0 ? bracket.notes.median : '–')).join(', ')}${empty.length > 0 ? `; no bars in ${empty.join(', ')}` : ''})`,
  ];
}

// One case a theme, each printing its own part in order, and a turn of the event loop after each: synchronous cases run
// back to back never let the worker read the runner's replies, and two minutes of them time out its reports ("Timeout
// calling onTaskUpdate"). A harness's wait, not musical timing.
describe('the busy run (spec §5.3)', () => {
  const playersOf = rememberedPlayers();
  // Each case's part as the file holds it, in the cases' order: written once, after the last theme, and only when every
  // theme's part is in. A run filtered with -t, or one whose case threw, would write a short file that reads as a
  // change in the music beside the baseline, so it leaves the last whole run's file as it was.
  const parts: string[] = [];
  afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  afterAll(() => {
    if (parts.length !== THEME_IDS.length) {
      console.log(`Not written: ${parts.length} of ${THEME_IDS.length} themes ran, so ${OUTPUT} is left as it was.`);
      return;
    }
    mkdirSync(dirname(OUTPUT), { recursive: true });
    writeFileSync(OUTPUT, `${parts.join('\n')}\n`);
  });

  it('under Classic, with spec §5.5 measured criteria', () => {
    const started = Date.now();
    const classic = busyRun('classic', playersOf);
    const part = [
      '',
      `## The busy run under Classic (${SIM_SEED_COORDS.length} worlds, the opener and one whole setlist each)`,
      '',
      formatBusyReport(classic),
      '',
      "## Spec §5.5's measured criteria, under Classic",
      '',
      ...classic.flatMap(criteriaOf),
      '',
    ];
    // The file is the part less the run's seconds, so two runs of the same code write the same file.
    parts.push(part.join('\n'));
    console.log([...part, `(${((Date.now() - started) / 1000).toFixed(0)} s)`].join('\n'));
  });

  it.each(THEME_IDS.filter((theme) => theme !== 'classic'))('under %s: the song maps and how thin it is', (theme) => {
    const report = formatBusyReport(busyRun(theme, playersOf));
    const part = ['', `### ${themeName(theme)}`, '', tableOf(report, 'maps'), '', tableOf(report, 'thin')].join('\n');
    parts.push(part);
    console.log(part);
  });
});

// ========================================
// THE COST (Task 40, A20)
// ========================================

/** The cost run's world: Kryndara, twelve robots and its seeded companies. */
const COST_WORLD = { x: 12, y: 68 };

/** Bars timed in each round of each read, after as many again to warm up. */
const COST_BARS = 256;

/** Rounds of each read, the two reads taking turns, so both run in one session on an equal footing. */
const COST_ROUNDS = 9;

/** A step at 200 BPM, a sixteenth, in µs: what the cost is a share of. */
const STEP_AT_200_US = (60 / 200 / 4) * 1e6;

/** A rating that moves every bar: up from 0 to 100 and back down across sixteen bars, a new fullness on every bar. */
const MOVING = [0, 12, 25, 37, 50, 62, 75, 87, 100, 87, 75, 62, 50, 37, 25, 12];

/** Every robot held at as written. */
const HELD = [FULLNESS_AS_WRITTEN];

/** The chords the bars cycle through, one a bar, as a progression moves its chord: roles in C at two colours, as the
 *  recipe voices them (CHORD_GRAMMAR Task 26; the chord table's rows 0, 5, 7 and 3 until then). */
const COST_ROLES = ['I', 'vi7', 'IV', 'V7'];

/**
 * Kryndara's twelve robots as the store holds them after spawn, as far as the registry reads them: the roster
 * baseline's fields (a member's its founder's), its own composition seed, its seeded company, and out. Each with the
 * home melody it registers (composeRobotMelody, as simPlayersOf composes it).
 */
function costRoster(): { robot: Robot; home: ReturnType<typeof composeRobotMelody> }[] {
  const noiseMap = simNoiseMap(COST_WORLD.x, COST_WORLD.y);
  const baselines = generateRobotRosterBaseline(noiseMap, 12);
  const membership = generateCompanyMembership(noiseMap, 12);
  const companyOf = new Map(membership.flatMap((indices, c) => indices.map((i) => [i, `company-${c}`] as const)));
  const worldKey = worldKeyOf(COST_WORLD);
  return baselines.map((b, i) => {
    const compositionSeed = generateCompositionSeed(noiseMap, i);
    const robot = {
      ...b,
      id: `robot-${i}`,
      compositionSeed,
      companyId: companyOf.get(i),
      docking: DockingState.Active,
    } as unknown as Robot;
    return { robot, home: composeRobotMelody({ ...b, compositionSeed }, worldKey) };
  });
}

/** One round of one read: every step of `COST_BARS` bars from `firstBar`, each call timed on its own, in µs. */
function timeRound(roster: readonly Robot[], fullness: readonly number[], firstBar: number): number[] {
  const byId = new Map(roster.map((robot) => [robot.id, robot]));
  const robotOf = (id: string) => byId.get(id);
  const worldKey = worldKeyOf(COST_WORLD);
  const bpmTop = getBand('bpm').max;
  const seats = seatsAt(roster);
  const palettes = COST_ROLES.map((role) => voiceChord(role, 'C', 2).notes);
  // What the caller reads once a measure (the parts, the chord) is built before the clock starts: only the step's read
  // is timed.
  const bars = Array.from({ length: COST_BARS }, (_, b) => {
    const measure = firstBar + b;
    const part: Part = { fullness: fullness[measure % fullness.length], behind: false, own: false, fade: [1, 1] };
    return { measure, parts: new Map(roster.map((robot) => [robot.id, part])), palette: palettes[measure % palettes.length] };
  });
  const times: number[] = [];
  let sink = 0;
  for (const { measure, parts, palette } of bars) {
    for (let step = 1; step <= 16; step++) {
      const at = { measure, step, sixteenth: measure * 16 + step - 1 };
      const start = performance.now();
      sink += entriesForStep(robotOf, worldKey, bpmTop, at, palette, seats, parts, 0).length;
      times.push((performance.now() - start) * 1000);
    }
  }
  if (sink < 0) console.log(sink); // never: keeps the reads from being optimised away
  return times;
}

const us = (v: number) => `${v.toFixed(1)} µs`;
const share = (v: number) => `${((v / STEP_AT_200_US) * 100).toFixed(3)} %`;

describe('the cost (Task 40, A20)', () => {
  it("entriesForStep a step: twelve robots, a rating that moves every bar, beside every robot held at as written", () => {
    const roster = costRoster();
    for (const { robot, home } of roster) registerMelody(robot.id, home, robot);
    try {
      const robots = roster.map(({ robot }) => robot);
      const reads = { moving: MOVING, held: HELD } as const;
      const all: Record<keyof typeof reads, number[]> = { moving: [], held: [] };
      // Warm up both reads, then take turns: a round of each, the bars running on so the moving read keeps building.
      for (const name of ['moving', 'held'] as const) timeRound(robots, reads[name], 0);
      for (let round = 0; round < COST_ROUNDS; round++) {
        for (const name of ['moving', 'held'] as const) all[name].push(...timeRound(robots, reads[name], (round + 1) * COST_BARS));
      }
      const row = (name: keyof typeof reads) => {
        const times = all[name];
        const mean = times.reduce((sum, t) => sum + t, 0) / times.length;
        const median = percentile(times, 50);
        const p99 = percentile(times, 99);
        const most = percentile(times, 100);
        return `| ${name === 'moving' ? 'a rating that moves every bar' : 'every robot held at as written'} | ${times.length} | ${us(mean)} | ${us(median)} | ${us(p99)} | ${us(most)} | ${share(mean)} | ${share(most)} |`;
      };
      const companies = new Set(robots.map((r) => r.companyId).filter((c) => c !== undefined)).size;
      console.log(
        [
          '',
          `## The cost: entriesForStep a step (Kryndara ${COST_WORLD.x}, ${COST_WORLD.y}: ${robots.length} robots, ${companies} companies seated, ${seatsAt(robots).size} seats)`,
          '',
          `A step at 200 BPM is ${(STEP_AT_200_US / 1000).toFixed(0)} ms. ${COST_ROUNDS} rounds of ${COST_BARS} bars each, the two reads taking turns after a warm-up.`,
          '',
          '| read | steps | mean | median | p99 | most | mean as a share of a step | most as a share |',
          '|---|---|---|---|---|---|---|---|',
          row('moving'),
          row('held'),
        ].join('\n'),
      );
    } finally {
      for (const { robot } of roster) unregisterMelody(robot.id);
    }
  });
});
