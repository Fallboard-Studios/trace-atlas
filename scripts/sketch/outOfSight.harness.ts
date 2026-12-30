// ========================================
// outOfSight — the loop sim's leaves, run (docs/tasks/ROBOTS_OUT_OF_SIGHT.md Task 27, docs/specs/ROBOTS_OUT_OF_SIGHT.md
// §5.3, §1.13 step 11)
// ========================================
// Gate 2's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:out-of-sight` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It prints
// the loop sim on the song step (runReadinessSim with the shipped site cooldown) over the 121-coordinate placed grid at
// 20, 110 and 200 BPM for ten minutes, as formatOutOfSightReport's table: per tempo, the seconds a robot is in view
// after its music (median, p90, longest; the sim's seconds, with no audio lookahead), the robots still in view at the
// next song, the robots called back mid-leave, the missed cues, the edge share and the most robots hidden on one spot.
// It also prints the seconds a world's cover took to build (cover.ts's rowCovers, both rows), over the grid.
// Read the output and copy the rows into the plan's Results, beside Task 1's baseline.
// It writes the report, less its timings, to scripts/sketch/out/out-of-sight.md (the folder is ignored by git), so two
// runs of the same code write the same file.

// ========================================
// IMPORTS
// ========================================
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { it } from 'vitest';
import { rowCovers } from '@/systems/cover';
import { placeDistrict } from '@/systems/districts';
import {
  COOLDOWN_CANDIDATES,
  SIM_LOOP_BPMS,
  SIM_LOOP_SECONDS,
  SIM_SEED_COORDS,
  formatOutOfSightReport,
  runReadinessSim,
  simNoiseMap,
} from '@/systems/lifecycleSim';
import { buildTerrainProfile } from '@/systems/terrainProfile';
import { useLocaleStore } from '@/stores/localeStore';

// ========================================
// CONSTANTS
// ========================================

/** Where the report is written. */
const OUTPUT = resolve('scripts/sketch/out/out-of-sight.md');

// ========================================
// THE RUN
// ========================================

it('the loop sim on the song step: the leaves (spec §5.3)', () => {
  const started = Date.now();
  const placed = SIM_SEED_COORDS.map(({ x, y }) => {
    const id = `out-of-sight-${x}-${y}`;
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

  // A world's cover, timed alone: the ground first (not timed), then rowCovers, both rows' masks.
  const coverSeconds = placed
    .map(({ x, y, actors }) => {
      const { ground } = buildTerrainProfile(simNoiseMap(x, y));
      const t0 = performance.now();
      rowCovers(actors, ground);
      return (performance.now() - t0) / 1000;
    })
    .sort((a, b) => a - b);
  const median = coverSeconds[Math.floor(coverSeconds.length / 2)];
  const longest = coverSeconds[coverSeconds.length - 1];

  // The shipped cooldown only (its first candidate), at SIM_LOOP_BPMS for SIM_LOOP_SECONDS.
  const rows = runReadinessSim({ worlds: placed, candidates: [COOLDOWN_CANDIDATES[0]] }).rows;

  const report = [
    '',
    `## The loop sim on the song step: the leaves (${placed.length} placed worlds, ${SIM_LOOP_SECONDS / 60} minutes, ${SIM_LOOP_BPMS.join(', ')} BPM)`,
    '',
    formatOutOfSightReport(rows),
    '',
  ];
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, report.join('\n'));
  console.log(
    [
      ...report,
      `A world's cover took ${median.toFixed(3)} s to build (median of ${coverSeconds.length}; longest ${longest.toFixed(3)} s)`,
      `(${((Date.now() - started) / 1000).toFixed(0)} s)`,
    ].join('\n'),
  );
});
