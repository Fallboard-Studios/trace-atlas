// ========================================
// songRun — the song form's run (docs/tasks/SONG_FORM.md Task 28, docs/specs/SONG_FORM.md §5.3; the catalogue's rows,
// docs/tasks/THE_CATALOGUE.md Task 23, docs/specs/THE_CATALOGUE.md §5.3)
// ========================================
// Gate A's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:songs` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It prints:
// - the song run: the song sim over the 121-coordinate grid, the opener and one whole setlist a world, at the
//   seeded tempos 25 and 40, the tempos the hold turns on (79, 80, 159, 160), the break's edges (48, 71, 72: the
//   break's floor of two bars and its first tempo off it), 60 and 120 (the hold's old edges) and the slider's ends
//   (20, 200), as formatSongReport's four tables, then each shape's seconds beside spec §1.5's worked table at that
//   tempo, over the songs with a plain outro and no doubled chorus (the table's own songs);
// - the catalogue's rows over the same run: formatCatalogueReport's deal, roll, lengths (by shape and by ending),
//   endings in seconds and break (its songs' first bars after it, thin and empty);
// - the loop sim on the song step: runReadinessSim with the shipped site cooldown, the work loop over the placed grid
//   at 20, 110 and 200 BPM for ten minutes, the door on, as formatDoorReport's table;
// - spec §5.5's measured criteria, each met or missed: the opener's chorus inside 70 seconds at every seeded tempo, the
//   plain songs' lengths inside the worked table, late members under 5 % of member exits and 0 late members and 0
//   turn-backs at each loop tempo, no first bar after a break thin or empty at any tempo, and the songs over 7
//   minutes; then what Q2 and Q5 are read against.
// Read the output and copy the rows into the plan's Results. A miss is reported as a miss.

// ========================================
// IMPORTS
// ========================================
import { it } from 'vitest';
import { BEATS_PER_MEASURE } from '@/constants';
import { holdFor } from '@/engine/songForm';
import { formatCatalogueReport, tallyCatalogueRun } from '@/systems/catalogueRun';
import { placeDistrict } from '@/systems/districts';
import {
  COOLDOWN_CANDIDATES,
  SIM_LOOP_SECONDS,
  SIM_SEED_COORDS,
  formatDoorReport,
  formatSongReport,
  percentile,
  runReadinessSim,
  runSongSim,
  tallySongRun,
  type SongSimWorld,
} from '@/systems/lifecycleSim';
import { useLocaleStore } from '@/stores/localeStore';

// ========================================
// CONSTANTS
// ========================================

/** The song run's tempos (spec §5.3): the slider's floor, the seeded ends and the hold's edges (80 and 160 since Gate
 *  A), 40 (where a chord's 3 to 6 seconds begins), 60 and 120 (the old edges), the slider's top; and the break's edges
 *  (THE_CATALOGUE A19): 48 (where one bar is the 5-second break exactly), 71 (the two-bar floor's last tempo), 72 (its
 *  first off it). */
const SONG_BPMS = [20, 25, 40, 48, 60, 71, 72, 79, 80, 120, 159, 160, 200];

/** The break's floor of two bars holds under this tempo (THE_CATALOGUE Q2's default). */
const BREAK_FLOOR_BELOW_BPM = 72;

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

/**
 * Each whole song's seconds (its sections, not its break) by shape, over the songs with a plain outro and no doubled
 * chorus: the songs spec §1.5's worked table counts. A song is whole when the frames reach the song after it.
 */
function plainSongSeconds(worlds: readonly SongSimWorld[], bpm: number): Map<string, number[]> {
  const secondsPerBar = (BEATS_PER_MEASURE * 60) / bpm;
  const byShape = new Map<string, number[]>();
  for (const w of worlds) {
    const whole = w.frames[w.frames.length - 1].song.songIndex;
    const bars = new Map<number, number>();
    for (const { measure, song } of w.frames) {
      const { songIndex, section } = song;
      if (songIndex >= whole || section.index >= w.songs[songIndex].sections.length) continue;
      if (measure === section.start) bars.set(songIndex, (bars.get(songIndex) ?? 0) + section.bars);
    }
    for (const [songIndex, total] of bars) {
      const { shapeId, ending, sections } = w.songs[songIndex];
      if (ending !== 'outro' || sections.some((s) => s.doubled)) continue;
      byShape.set(shapeId, [...(byShape.get(shapeId) ?? []), total * secondsPerBar]);
    }
  }
  return byShape;
}

/** Each shape's measured seconds (plain songs) beside the worked table's at the row's tempo, and whether inside. */
function workedTable(runs: readonly { bpm: number; worlds: readonly SongSimWorld[] }[]): { table: string; misses: string[] } {
  const lines = ['| BPM | Shape | Plain songs | Measured (shortest, longest) | Worked (fewest × chord, most × chord) | Inside |', '|---|---|---|---|---|---|'];
  const misses: string[] = [];
  for (const { bpm, worlds } of runs) {
    const byShape = plainSongSeconds(worlds, bpm);
    for (const [shapeId, chords] of Object.entries(WORKED_CHORDS)) {
      const seconds = byShape.get(shapeId) ?? [];
      if (seconds.length === 0) continue;
      const [least, most] = [percentile(seconds, 0), percentile(seconds, 100)];
      const low = chords[0] * chordSeconds(bpm);
      const high = chords[1] * chordSeconds(bpm);
      // Bars are whole, so a song is whole chords: compare to the second, not to the float.
      const inside = Math.round(least) >= Math.round(low) && Math.round(most) <= Math.round(high);
      if (!inside) misses.push(`${shapeId} at ${bpm} BPM: ${mmss(least)}–${mmss(most)} against ${mmss(low)}–${mmss(high)}`);
      lines.push(`| ${bpm} | ${shapeId} | ${seconds.length} | ${mmss(least)}, ${mmss(most)} | ${mmss(low)}, ${mmss(high)} | ${inside ? 'yes' : 'NO'} |`);
    }
  }
  return { table: lines.join('\n'), misses };
}

it('the song run and the loop sim on the song step (spec §5.3)', () => {
  const started = Date.now();
  const runs = SONG_BPMS.map((bpm) => runSongSim({ coords: SIM_SEED_COORDS, bpm }));
  const songRows = runs.map((worlds) => tallySongRun(worlds));
  const worked = workedTable(runs.map((worlds, i) => ({ bpm: SONG_BPMS[i], worlds })));
  const catalogueRows = runs.map((worlds) => tallyCatalogueRun(worlds));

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
  // The loop sim on the song step: runReadinessSim with the shipped cooldown only (its first candidate), at
  // SIM_LOOP_BPMS for SIM_LOOP_SECONDS, the door on.
  const loopRows = runReadinessSim({ worlds: placed, candidates: [COOLDOWN_CANDIDATES[0]] }).rows;

  const criteria: string[] = [];
  const seeded = songRows.filter((r) => r.bpm >= SEEDED_MIN_BPM && r.bpm <= SEEDED_MAX_BPM);
  const slowChorus = seeded.filter((r) => r.openerToChorus.most > OPENER_CHORUS_SECONDS);
  criteria.push(
    `- The opener's chorus inside ${OPENER_CHORUS_SECONDS} s at every seeded tempo: ${slowChorus.length === 0 ? 'MET' : 'MISSED'} (longest: ${seeded
      .map((r) => `${r.bpm} BPM ${Math.round(r.openerToChorus.most)} s`)
      .join(', ')})`,
  );
  criteria.push(
    `- The plain songs' lengths (an outro, no doubled chorus) inside the worked table: ${worked.misses.length === 0 ? 'MET' : `MISSED (${worked.misses.join('; ')})`}`,
  );
  for (const r of loopRows) {
    const share = r.memberExits > 0 ? r.lateMembers / r.memberExits : 0;
    criteria.push(
      `- Late members under ${LATE_SHARE_MAX * 100} % of member exits at ${r.bpm} BPM: ${share < LATE_SHARE_MAX ? 'MET' : 'MISSED'} (${r.lateMembers} of ${r.memberExits}, ${(share * 100).toFixed(1)} %)`,
    );
  }
  for (const r of loopRows) {
    const none = r.lateMembers === 0 && r.turnBacks === 0;
    criteria.push(`- 0 late members and 0 turn-backs at ${r.bpm} BPM (THE_CATALOGUE §5.5): ${none ? 'MET' : 'MISSED, FLAGGED'} (${r.lateMembers} late, ${r.turnBacks} turn-backs)`);
  }
  const brokenFirstBars = catalogueRows.filter((r) => r.break.thin > 0 || r.break.empty > 0);
  criteria.push(
    `- No first bar after a break thin or empty at any tempo (THE_CATALOGUE §5.5): ${brokenFirstBars.length === 0 ? 'MET' : 'MISSED'} (${catalogueRows
      .map((r) => `${r.bpm} BPM ${r.break.thin} thin, ${r.break.empty} empty of ${r.break.firstBars}`)
      .join('; ')})`,
  );
  // Over the whole songs, the opener in: the lengths' by-ending counts add up to them (the roll's songs are the
  // setlist's, the opener out).
  const wholeSongs = (r: (typeof catalogueRows)[number]) => r.lengths.byKind.reduce((total, k) => total + k.seconds.count, 0);
  criteria.push(
    `- Songs over 7 minutes, put to him at Gate A: ${catalogueRows.map((r) => `${r.bpm} BPM ${r.lengths.overSeven} of ${wholeSongs(r)} (${((r.lengths.overSeven / Math.max(1, wholeSongs(r))) * 100).toFixed(1)} %)`).join('; ')}`,
  );

  const readAgainst: string[] = [];
  const underFloor = catalogueRows.filter((r) => r.bpm < BREAK_FLOOR_BELOW_BPM);
  readAgainst.push(
    `- Q2 (the break under ${BREAK_FLOOR_BELOW_BPM} BPM), the first bars under the floor of two bars: ${underFloor
      .map((r) => `${r.bpm} BPM ${r.break.firstBars} first bars, ${r.break.thin} thin, ${r.break.empty} empty, breaks ${r.break.bars.least}–${r.break.bars.most} bars (${Math.round(r.break.seconds.least)}–${Math.round(r.break.seconds.most)} s)`)
      .join('; ')}`,
  );
  readAgainst.push(
    `- Q5 (rolled or dealt), the share of worlds that play no master fade: ${catalogueRows.map((r) => `${r.bpm} BPM ${(r.roll.worldsWithNoFade * 100).toFixed(1)} %`).join('; ')}`,
  );
  console.log(
    [
      '',
      `## The song run (${SIM_SEED_COORDS.length} worlds, the opener and one whole setlist each)`,
      '',
      formatSongReport(songRows),
      '',
      "## Beside spec §1.5's worked table (the songs with a plain outro and no doubled chorus)",
      '',
      worked.table,
      '',
      '## The catalogue: the deal, the roll, the lengths, the endings in seconds, the break',
      '',
      formatCatalogueReport(catalogueRows),
      '',
      `## The loop sim on the song step (${placed.length} placed worlds, ${SIM_LOOP_SECONDS / 60} minutes, the door on)`,
      '',
      formatDoorReport(loopRows),
      '',
      "## Spec §5.5's measured criteria",
      '',
      ...criteria,
      '',
      '## What Q2 and Q5 are read against',
      '',
      ...readAgainst,
      '',
      `(${((Date.now() - started) / 1000).toFixed(0)} s)`,
    ].join('\n'),
  );
});
