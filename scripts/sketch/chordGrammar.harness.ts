// ========================================
// chordGrammar — the chord sweep (docs/specs/CHORD_GRAMMAR.md §1.15, §5.3; docs/tasks/CHORD_GRAMMAR.md Task 3)
// ========================================
// The read before the listen. Not a test: it asserts nothing. Run it with `npm run sketch:chords`
// (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It sweeps the three preset worlds and
// the first hundred worlds of the 121-world grid, each its opener and one whole setlist, writes formatSweep's text to
// scripts/sketch/out/chord-sweep.md (the folder is ignored by git; far too long for a terminal) and prints the tallies.
// Under Classic's bands at 100 BPM, a hold of 2, both named here and in the file's heading: the bands give each
// section its dial, band and colours (songOf's bands, Task 32), and the tempo gives the lengths and the leaving rows,
// read as chordAt plays them on the last bar of each hold (none at a hold of 1; Task 37). The sweep reads the whole
// song (§1.15): the written progressions in their keys, the moves, each chord's notes with the reason on every slot,
// the connectors and their reasons, the key moves, each section's dial and what its band admits, the leaving rows
// with their bridge notes, the checks, the marks and the tallies (the slot orders among them).

// ========================================
// IMPORTS
// ========================================
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { it } from 'vitest';
import { holdFor } from '@/engine/songForm';
import { SWEEP_BPM, formatSweep, sweepWorlds } from '@/systems/chordSweep';
import { SIM_SEED_COORDS } from '@/systems/lifecycleSim';
import { worldKeyOf } from '@/utils/worldKey';

// ========================================
// CONSTANTS
// ========================================

/** The three preset worlds: Kryndara, Vessport Null, Halcyon Drift. */
const PRESETS = [
  { name: 'Kryndara', key: '12:68' },
  { name: 'Vessport Null', key: '-84:131' },
  { name: 'Halcyon Drift', key: '143:-57' },
];

/** The grid worlds swept after the presets: the first hundred of the 121. */
const GRID_WORLDS = 100;


/** Where the sweep is written. */
const OUTPUT = resolve('scripts/sketch/out/chord-sweep.md');

// ========================================
// THE SWEEP
// ========================================

it('the chord sweep (spec §1.15)', () => {
  const started = Date.now();
  const keys = [
    ...PRESETS.map((p) => p.key),
    ...SIM_SEED_COORDS.slice(0, GRID_WORLDS).map(worldKeyOf),
  ];
  const worlds = sweepWorlds(keys);
  const heading = [
    '# The chord sweep',
    '',
    `${worlds.length} worlds: the presets (${PRESETS.map((p) => `${p.name} ${p.key}`).join(', ')}) and the first ${GRID_WORLDS} of the ` +
      `${SIM_SEED_COORDS.length}-world grid, each its opener and one whole setlist. Classic's bands, ${SWEEP_BPM} BPM ` +
      `(a hold of ${holdFor(SWEEP_BPM)}). Written by \`npm run sketch:chords\`.`,
    '',
  ];
  const text = formatSweep(worlds, SWEEP_BPM);
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `${heading.join('\n')}\n${text}\n`);

  // The console gets the tallies: the report's last part, from its heading on.
  const tallies = text.slice(text.lastIndexOf('## Tallies'));
  console.log(
    ['', `Wrote ${OUTPUT}`, '', tallies, `(${((Date.now() - started) / 1000).toFixed(1)} s)`].join(
      '\n'
    )
  );
});
