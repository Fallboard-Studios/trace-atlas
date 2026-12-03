// ========================================
// songRun — the song form's run (docs/tasks/SONG_FORM.md Task 28, docs/specs/SONG_FORM.md §5.3)
// ========================================
// Gate A's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:songs` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It prints:
// - the song run: the song sim over the 121-coordinate grid, the opener and one whole setlist a world, at the seeded
//   seeded tempos 25 and 40, the tempos the hold turns on (79, 80, 159, 160), 60 and 120 (the hold's old edges, kept
//   for the before and after of Gate A's move) and the slider's ends (20, 200), as formatSongReport's four
//   tables, then each shape's seconds beside spec §1.5's worked table at that tempo, then each song's first bar after
//   its gap (the gaps of one bar, and the first cast's robots not yet Active on it: the plan's risk table);
// - the loop sim on the song step: the work loop over the placed grid at 20, 110 and 200 BPM for ten minutes, the door
//   on, as formatDoorReport's table;
// - spec §5.5's measured criteria, each met or missed: the opener's chorus inside 70 seconds at every seeded tempo, the
//   song lengths inside the worked table, late members under 5 % of member exits at each loop tempo.
// Read the output and copy the rows into the plan's Results. A miss is reported as a miss.

// ========================================
// IMPORTS
// ========================================
import alea from 'alea';
import { it } from 'vitest';
import { BEATS_PER_MEASURE } from '@/constants';
import { holdFor } from '@/engine/songForm';
import { placeDistrict } from '@/systems/districts';
import {
  SIM_LOOP_BPMS,
  SIM_LOOP_SECONDS,
  SIM_SEED_COORDS,
  buildLoopWorld,
  buildSongSimRoster,
  formatDoorReport,
  formatSongReport,
  percentile,
  runLoopSim,
  runSongSim,
  simNoiseMap,
  tallySongRun,
  type ReadinessRow,
  type SongRunRow,
} from '@/systems/lifecycleSim';
import { stepSongLifecycle, type SongLifecycleSnapshot } from '@/systems/robotSystems';
import { useLocaleStore } from '@/stores/localeStore';
import { DockingState } from '@/types/Robot';
import type { SongState } from '@/types/song';

// ========================================
// CONSTANTS
// ========================================

/** The song run's tempos (spec §5.3): the slider's floor, the seeded ends and the hold's edges (80 and 160 since Gate
 *  A), 40 (where a chord's 3 to 6 seconds begins), 60 and 120 (the old edges), the slider's top. */
const SONG_BPMS = [20, 25, 40, 60, 79, 80, 120, 159, 160, 200];

/** The seeded tempos (spec §1.4: 25 to 160 across the themes), where the opener's chorus is held to 70 seconds. */
const SEEDED_MIN_BPM = 25;
const SEEDED_MAX_BPM = 160;
const OPENER_CHORUS_SECONDS = 70;

/** Spec §1.5's worked table: each shape's chords, fewest and most, with the drafted progressions. */
const WORKED_CHORDS: Readonly<Record<string, readonly [number, number]>> = {
  opener: [44, 58],
  'two-verses': [58, 78],
  bridge: [56, 70],
  'back-to-verse': [42, 58],
};

/** Spec §5.5: late members under this share of member exits at each loop tempo. */
const LATE_SHARE_MAX = 0.05;

// ========================================
// THE RUNS
// ========================================

/** A chord's seconds at `bpm`: the hold in bars, at four beats a bar. */
const chordSeconds = (bpm: number) => (holdFor(bpm) * BEATS_PER_MEASURE * 60) / bpm;

const mmss = (s: number) => {
  const total = Math.round(s);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Each shape's measured seconds beside the worked table's at the row's tempo, and whether it falls inside. */
function workedTable(rows: readonly SongRunRow[]): { table: string; misses: string[] } {
  const lines = ['| BPM | Shape | Measured (shortest, longest) | Worked (fewest × chord, most × chord) | Inside |', '|---|---|---|---|---|'];
  const misses: string[] = [];
  for (const r of rows) {
    for (const { shapeId, seconds } of r.songSeconds) {
      const chords = WORKED_CHORDS[shapeId];
      if (!chords) continue;
      const low = chords[0] * chordSeconds(r.bpm);
      const high = chords[1] * chordSeconds(r.bpm);
      // Bars are whole, so a song is whole chords: compare to the second, not to the float.
      const inside = Math.round(seconds.least) >= Math.round(low) && Math.round(seconds.most) <= Math.round(high);
      if (!inside) misses.push(`${shapeId} at ${r.bpm} BPM: ${mmss(seconds.least)}–${mmss(seconds.most)} against ${mmss(low)}–${mmss(high)}`);
      lines.push(`| ${r.bpm} | ${shapeId} | ${mmss(seconds.least)}, ${mmss(seconds.most)} | ${mmss(low)}, ${mmss(high)} | ${inside ? 'yes' : 'NO'} |`);
    }
  }
  return { table: lines.join('\n'), misses };
}

/**
 * A song's first bar after a gap (the plan's risk table): of the robots the song's first section casts, those not
 * Active on its first bar, and the gaps of one bar. In a one-bar gap a robot in the last cast and the first lands a bar
 * late (Task 22).
 */
function firstBars(worlds: ReturnType<typeof runSongSim>): { cast: number; late: number; firstBars: number; thinBars: number; gaps: number; oneBarGaps: number } {
  const out = { cast: 0, late: 0, firstBars: 0, thinBars: 0, gaps: 0, oneBarGaps: 0 };
  for (const w of worlds) {
    const index = new Map(w.robots.map((r, i) => [r.id, i]));
    let lastGap: SongState | undefined;
    for (const f of w.frames) {
      const { song } = f;
      if (song.section.index >= w.songs[song.songIndex].sections.length && song !== lastGap) {
        lastGap = song;
        out.gaps++;
        if (song.section.bars === 1) out.oneBarGaps++;
      }
      if (song.songIndex < 1 || song.section.index !== 0 || song.section.start !== f.measure) continue;
      const late = song.section.cast.filter((id) => f.docking[index.get(id)!] !== DockingState.Active).length;
      out.firstBars++;
      out.cast += song.section.cast.length;
      out.late += late;
      if (late > 0) out.thinBars++;
    }
  }
  return out;
}

/** The work loop on the song step over the placed grid at `bpm`, the door on, pooled as formatDoorReport reads it. */
function loopRow(worlds: ReadonlyArray<{ x: number; y: number; actors: ReturnType<typeof placeDistrict> }>, bpm: number): ReadinessRow {
  let memberExits = 0;
  let lateMembers = 0;
  let turnBacks = 0;
  let chargingWhileVisible = 0;
  let longestDockedVisible = 0;
  const doorWaits: number[] = [];
  const waits: number[] = [];
  const shares: number[] = [];
  let switches = 0;
  let stints = 0;
  for (const { x, y, actors } of worlds) {
    const noiseMap = simNoiseMap(x, y);
    const env = { bpm, worldKey: `${x}:${y}` };
    const start = buildSongSimRoster(noiseMap, env);
    let song = start.song;
    const r = runLoopSim({
      world: buildLoopWorld(actors, noiseMap),
      roster: start.roster,
      bpm,
      seconds: SIM_LOOP_SECONDS,
      rand: alea(`loop-sim:${x}:${y}:${bpm}`),
      step: (roster, measure) => {
        const next = stepSongLifecycle(roster as SongLifecycleSnapshot[], song, measure, env);
        song = next.song;
        return next.roster;
      },
      door: true,
    });
    memberExits += r.memberExits;
    lateMembers += r.lateMembers;
    turnBacks += r.turnBacks;
    chargingWhileVisible += r.chargingWhileVisible;
    longestDockedVisible = Math.max(longestDockedVisible, r.longestDockedVisible);
    doorWaits.push(...r.doorWaits);
    waits.push(...r.waits);
    shares.push(r.activeSeconds > 0 ? r.waitingSeconds / r.activeSeconds : 0);
    switches += r.switches;
    stints += r.stints;
  }
  const spread = (v: number[]) => (v.length > 0 ? { median: percentile(v, 50), p90: percentile(v, 90), longest: percentile(v, 100) } : { median: 0, p90: 0, longest: 0 });
  return {
    label: 'song step',
    bpm,
    meanWaitingShare: shares.reduce((s, v) => s + v, 0) / Math.max(1, shares.length),
    p95WaitingShare: shares.length > 0 ? percentile(shares, 95) : 0,
    longestWait: Math.max(0, ...waits),
    p95Wait: waits.length > 0 ? percentile(waits, 95) : 0,
    switchesPerStint: stints > 0 ? switches / stints : 0,
    turnBacks,
    chargingWhileVisible,
    longestDockedVisible,
    memberExits,
    lateMembers,
    doorWait: spread(doorWaits),
  };
}

it('the song run and the loop sim on the song step (spec §5.3)', () => {
  const started = Date.now();
  const runs = SONG_BPMS.map((bpm) => runSongSim({ coords: SIM_SEED_COORDS, bpm }));
  const songRows = runs.map((worlds) => tallySongRun(worlds));
  const worked = workedTable(songRows);
  const firstBarLines = [
    "| BPM | Gaps | One-bar gaps | Songs' first bars | Thin first bars | First casts' robots | Not yet Active |",
    '|---|---|---|---|---|---|---|',
    ...runs.map((worlds, i) => {
      const f = firstBars(worlds);
      return `| ${SONG_BPMS[i]} | ${f.gaps} | ${f.oneBarGaps} | ${f.firstBars} | ${f.thinBars} | ${f.cast} | ${f.late} |`;
    }),
  ];

  const placed = SIM_SEED_COORDS.map(({ x, y }) => {
    const id = `song-run-${x}-${y}`;
    useLocaleStore.getState().addLocale('pelagos', {
      id,
      attenuationStyleId: 'pelagos',
      name: id,
      coordinates: { x, y },
      dayStartTimestamp: 0,
      createdAtMeasure: 0,
      robots: [],
      actors: [],
      companies: [],
    });
    return { x, y, actors: placeDistrict(id) };
  });
  const loopRows = SIM_LOOP_BPMS.map((bpm) => loopRow(placed, bpm));

  const criteria: string[] = [];
  const seeded = songRows.filter((r) => r.bpm >= SEEDED_MIN_BPM && r.bpm <= SEEDED_MAX_BPM);
  const slowChorus = seeded.filter((r) => r.openerToChorus.most > OPENER_CHORUS_SECONDS);
  criteria.push(
    `- The opener's chorus inside ${OPENER_CHORUS_SECONDS} s at every seeded tempo: ${slowChorus.length === 0 ? 'MET' : 'MISSED'} (longest: ${seeded
      .map((r) => `${r.bpm} BPM ${Math.round(r.openerToChorus.most)} s`)
      .join(', ')})`,
  );
  criteria.push(
    `- The song lengths inside the worked table: ${worked.misses.length === 0 ? 'MET' : `MISSED (${worked.misses.join('; ')})`}`,
  );
  for (const r of loopRows) {
    const share = r.memberExits > 0 ? r.lateMembers / r.memberExits : 0;
    criteria.push(
      `- Late members under ${LATE_SHARE_MAX * 100} % of member exits at ${r.bpm} BPM: ${share < LATE_SHARE_MAX ? 'MET' : 'MISSED'} (${r.lateMembers} of ${r.memberExits}, ${(share * 100).toFixed(1)} %)`,
    );
  }

  console.log(
    [
      '',
      `## The song run (${SIM_SEED_COORDS.length} worlds, the opener and one whole setlist each)`,
      '',
      formatSongReport(songRows),
      '',
      '## Beside spec §1.5\'s worked table',
      '',
      worked.table,
      '',
      "## A song's first bar after its gap (songs 1 and on)",
      '',
      ...firstBarLines,
      '',
      `## The loop sim on the song step (${placed.length} placed worlds, ${SIM_LOOP_SECONDS / 60} minutes, the door on)`,
      '',
      formatDoorReport(loopRows),
      '',
      "## Spec §5.5's measured criteria",
      '',
      ...criteria,
      '',
      `(${((Date.now() - started) / 1000).toFixed(0)} s)`,
    ].join('\n'),
  );
});
