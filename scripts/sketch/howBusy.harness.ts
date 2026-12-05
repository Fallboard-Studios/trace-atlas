// ========================================
// howBusy — the busy run (docs/tasks/HOW_BUSY.md Task 21, docs/specs/HOW_BUSY.md §5.3)
// ========================================
// Gate A's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:busy` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It prints:
// - the busy run under Classic: the song sim over the 121-coordinate grid, the opener and one whole setlist a world, at
//   25, 60, 100 and 160 BPM, each tempo tallied by tallyBusyRun and printed as formatBusyReport's ten tables;
// - under each of the thirteen other themes, the same run's song maps and how thin it is, two of the same tables;
// - spec §5.5's measured criteria under Classic, each met or missed: the last chorus over the first in 70 % of songs
//   with two choruses (the share fuller beside it), three places or more for the highest rating in each shape, the
//   notes a bar rising bracket to bracket at the median.
// The robots play their Classic melodies under every theme: simPlayersOf reads the loading context, which this run
// leaves at Classic, so only Classic's notes are printed. Read the output and copy the tables into the plan's Results.
// A miss is reported as a miss.

// ========================================
// IMPORTS
// ========================================
import { afterEach, describe, it } from 'vitest';
import { formatBusyReport, simPlayersOf, tallyBusyRun, type BusyPlayer, type BusyPlayersOf, type BusyRunRow } from '@/systems/busyRun';
import { SIM_SEED_COORDS, runSongSim } from '@/systems/lifecycleSim';
import { resolveBands, songBandsOf } from '@/data/bands/resolveBands';
import { THEME_IDS, type ThemeId } from '@/data/bands/themes';

// ========================================
// CONSTANTS
// ========================================

/** The busy run's tempos (spec §5.3): the seeded ends, and two between. */
const BUSY_BPMS = [25, 60, 100, 160];

/** Spec §5.5: the last chorus's average rating over the first's in at least this share of songs with two choruses. */
const RISE_SHARE_MIN = 0.7;

/** Spec §5.5: at least this many places in each shape hold a song's highest rating. */
const PLACES_MIN = 3;

/** formatBusyReport's tables, in its order. */
const TABLES = ['maps', 'choruses', 'peaks', 'out', 'partway', 'thin', 'notes', 'thinning', 'own', 'phone'] as const;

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
  afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

  it('under Classic, with spec §5.5 measured criteria', () => {
    const started = Date.now();
    const classic = busyRun('classic', playersOf);
    console.log(
      [
        '',
        `## The busy run under Classic (${SIM_SEED_COORDS.length} worlds, the opener and one whole setlist each)`,
        '',
        formatBusyReport(classic),
        '',
        "## Spec §5.5's measured criteria, under Classic",
        '',
        ...classic.flatMap(criteriaOf),
        '',
        `(${((Date.now() - started) / 1000).toFixed(0)} s)`,
      ].join('\n'),
    );
  });

  it.each(THEME_IDS.filter((theme) => theme !== 'classic'))('under %s: the song maps and how thin it is', (theme) => {
    const report = formatBusyReport(busyRun(theme, playersOf));
    console.log(['', `### ${theme}`, '', tableOf(report, 'maps'), '', tableOf(report, 'thin')].join('\n'));
  });
});
