// ========================================
// songRun — the song form's run (docs/tasks/SONG_FORM.md Task 28, docs/specs/SONG_FORM.md §5.3)
// ========================================
// Gate A's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:songs` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It prints:
// - the song run: the song sim over the 121-coordinate grid, the opener and one whole setlist a world, at the
//   seeded tempos 25 and 40, the tempos the hold turns on (79, 80, 159, 160), 60 and 120 (the hold's old edges, kept
//   for the before and after of Gate A's move) and the slider's ends (20, 200), as formatSongReport's four
//   tables, then each shape's seconds beside spec §1.5's worked table at that tempo, then each song's first bar after
//   its gap (the gaps of one bar, and the robots out on it not yet Active: the plan's risk table);
// - the loop sim on the song step: runReadinessSim with the shipped site cooldown, the work loop over the placed grid
//   at 20, 110 and 200 BPM for ten minutes, the door on, as formatDoorReport's table;
// - spec §5.5's measured criteria, each met or missed: the opener's chorus inside 70 seconds at every seeded tempo, the
//   song lengths inside the worked table, late members under 5 % of member exits at each loop tempo.
// Read the output and copy the rows into the plan's Results. A miss is reported as a miss.

// ========================================
// IMPORTS
// ========================================
import { it } from 'vitest';
import { BEATS_PER_MEASURE } from '@/constants';
import { holdFor } from '@/engine/songForm';
import { outOn } from '@/engine/sectionGroups';
import { placeDistrict } from '@/systems/districts';
import {
  COOLDOWN_CANDIDATES,
  SIM_LOOP_SECONDS,
  SIM_SEED_COORDS,
  formatDoorReport,
  formatSongReport,
  runReadinessSim,
  runSongSim,
  tallySongRun,
  type SongRunRow,
} from '@/systems/lifecycleSim';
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
 * A song's first bar after a gap (the plan's risk table): of the robots the song's first section has out on its first
 * bar (`outOn`, docs/specs/HOW_BUSY.md §1.5), those not Active on it, and the gaps of one bar. In a one-bar gap a robot
 * out at the song's end and its next one's start lands a bar late (Task 22).
 */
function firstBars(worlds: ReturnType<typeof runSongSim>): { out: number; late: number; firstBars: number; thinBars: number; gaps: number; oneBarGaps: number } {
  const out = { out: 0, late: 0, firstBars: 0, thinBars: 0, gaps: 0, oneBarGaps: 0 };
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
      const onFirstBar = outOn(song.section, f.measure);
      const late = onFirstBar.filter((id) => f.docking[index.get(id)!] !== DockingState.Active).length;
      out.firstBars++;
      out.out += onFirstBar.length;
      out.late += late;
      if (late > 0) out.thinBars++;
    }
  }
  return out;
}

it('the song run and the loop sim on the song step (spec §5.3)', () => {
  const started = Date.now();
  const runs = SONG_BPMS.map((bpm) => runSongSim({ coords: SIM_SEED_COORDS, bpm }));
  const songRows = runs.map((worlds) => tallySongRun(worlds));
  const worked = workedTable(songRows);
  const firstBarLines = [
    "| BPM | Gaps | One-bar gaps | Songs' first bars | Thin first bars | Robots out on them | Not yet Active |",
    '|---|---|---|---|---|---|---|',
    ...runs.map((worlds, i) => {
      const f = firstBars(worlds);
      return `| ${SONG_BPMS[i]} | ${f.gaps} | ${f.oneBarGaps} | ${f.firstBars} | ${f.thinBars} | ${f.out} | ${f.late} |`;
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
