// ========================================
// tunes — the tune sweep (docs/specs/THE_SINGER.md §1.14, §5.3; docs/tasks/THE_SINGER.md Task 18)
// ========================================
// The read before the listen. Not a test: it asserts nothing. Run it with `npm run sketch:tunes`
// (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It sweeps the three preset worlds and
// the first hundred worlds of the 121-world grid, each its opener and one whole setlist, under Classic's bands, writes
// formatTuneSweep's text to scripts/sketch/out/tune-sweep.md (the folder is ignored by git; far too long for a
// terminal) and prints the tallies.
//
// Then Gate T's links: for each preset, the opener laid as the form lays it, on the sim's roster for its coordinates at
// the chord sweep's tempo (a live world's tempo comes from its style, which the harness does not have; Task 24 checks
// each link in the browser). Its first chorus, counted from 1 as the `?debug` song line counts, connectors included;
// the robots of that chorus's group in front, with each one's company or freelancer, a lead marked, its seeded attack
// under Classic and its register; and the link, singing the group's first lead whose attack is at or under
// GATE_T_ATTACK, else the listed robot with the shortest attack.

// ========================================
// IMPORTS
// ========================================
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { it } from 'vitest';
import { MAX_ROBOTS } from '@/constants';
import { openSong, songOf, stepSong, type CastRobot, type SongEnv } from '@/engine/songForm';
import { SWEEP_BPM } from '@/systems/chordSweep';
import { SIM_SEED_COORDS, simNoiseMap } from '@/systems/lifecycleSim';
import {
  companyIdsByIndex,
  founderIndices,
  generateCompanyMembership,
  generateRobotRosterBaseline,
} from '@/systems/spawnSystem';
import { tuneSweepWorlds } from '@/systems/tuneSweep';
import { formatTuneSweep } from '@/systems/tuneSweepReport';
import type { SongState } from '@/types/song';
import { worldKeyOf } from '@/utils/worldKey';

// ========================================
// CONSTANTS
// ========================================

/** The three preset worlds: Kryndara, Vessport Null, Halcyon Drift, each with the seed its link carries. */
const PRESETS = [
  { name: 'Kryndara', seed: 'kr1nd4ra', x: 12, y: 68 },
  { name: 'Vessport Null', seed: 'qb9mezm3', x: -84, y: 131 },
  { name: 'Halcyon Drift', seed: 'h4lcy0n', x: 143, y: -57 },
];

/** The grid worlds swept after the presets: the first hundred of the 121. */
const GRID_WORLDS = 100;

/** Where the sweep is written. */
const OUTPUT = resolve('scripts/sketch/out/tune-sweep.md');

/** The longest attack a robot Gate T sings on may have, in seconds: two of the tune's slots at the fastest they come
 *  under Classic (the guardrail's measure, Task 28). */
const GATE_T_ATTACK = 0.375;

/** The section type whose first in the opener Gate T plays. */
const GATE_T_SECTION = 'chorus';

/** The dev server's page the links open. */
const DEV_PAGE = 'http://localhost:5173/trace-atlas/';

/** The furthest the opener is stepped looking for its first chorus, in measures. */
const MEASURE_LIMIT = 2000;

// ========================================
// GATE T'S LINKS
// ========================================

/** One robot of the group in front, as the list prints it. */
interface Listed {
  /** Its number in the roster, 1 the first (the pin's `sing`). */
  n: number;
  company?: string;
  lead: boolean;
  attack: number;
  register: [number, number];
}

/** The lines for one preset: its opener's first chorus, the group in front's robots and the link with its pick. */
function gateTLines(preset: (typeof PRESETS)[number]): string[] {
  const worldKey = worldKeyOf(preset);
  const noiseMap = simNoiseMap(preset.x, preset.y);
  const membership = generateCompanyMembership(noiseMap, MAX_ROBOTS);
  const companyOf = companyIdsByIndex(noiseMap, membership);
  const leads = founderIndices(membership);
  const baselines = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
  const roster: CastRobot[] = Array.from({ length: MAX_ROBOTS }, (_, i) => ({
    id: String(i),
    companyId: companyOf.get(i),
  }));
  const env: SongEnv = { bpm: SWEEP_BPM, worldKey };
  const opener = songOf(worldKey, 0);

  // Step the opener as the form does, a section at a time, to its first chorus.
  let now: SongState = openSong(0, env, roster);
  while (
    now.songIndex === 0 &&
    opener.sections[now.section.index]?.type !== GATE_T_SECTION &&
    now.section.start < MEASURE_LIMIT
  )
    now = stepSong(now, now.section.start + now.section.bars, env, roster);
  const heading = `### ${preset.name} ${worldKey}`;
  if (now.songIndex !== 0 || opener.sections[now.section.index]?.type !== GATE_T_SECTION)
    return [heading, '', `The opener has no ${GATE_T_SECTION}.`, ''];

  const section = now.section.index + 1;
  const listed: Listed[] = now.section.groups[0].ids.map((id) => {
    const i = Number(id);
    return {
      n: i + 1,
      company: companyOf.get(i),
      lead: leads.has(i),
      attack: baselines[i].audioAttributes.adsr.attack,
      register: baselines[i].octaveRange,
    };
  });
  const pick =
    listed.find((robot) => robot.lead && robot.attack <= GATE_T_ATTACK) ??
    listed.reduce((best, robot) => (robot.attack < best.attack ? robot : best));
  const url = `${DEV_PAGE}?seed=${preset.seed}&x=${preset.x}&y=${preset.y}&debug&pin=section:${section},sing:${pick.n}`;
  return [
    heading,
    '',
    `The opener's first ${GATE_T_SECTION} is section ${section} (counted from 1, connectors included), on measure ` +
      `${now.section.start} at ${SWEEP_BPM} BPM. Its group in front:`,
    '',
    ...listed.map(
      (robot) =>
        `- ${robot.n}: ${robot.company ?? 'freelancer'}${robot.lead ? ' (lead)' : ''} · attack ` +
        `${robot.attack.toFixed(3)} s · register ${robot.register[0]} to ${robot.register[1]}` +
        (robot === pick ? ' ← sings' : '')
    ),
    '',
    `${url}`,
    '',
  ];
}

// ========================================
// THE SWEEP
// ========================================

it('the tune sweep (spec §1.14)', () => {
  const started = Date.now();
  const keys = [
    ...PRESETS.map(worldKeyOf),
    ...SIM_SEED_COORDS.slice(0, GRID_WORLDS).map(worldKeyOf),
  ];
  const worlds = tuneSweepWorlds(keys);
  const heading = [
    '# The tune sweep',
    '',
    `${worlds.length} worlds: the presets (${PRESETS.map((p) => `${p.name} ${worldKeyOf(p)}`).join(', ')}) and the first ` +
      `${GRID_WORLDS} of the ${SIM_SEED_COORDS.length}-world grid, each its opener and one whole setlist. Classic's ` +
      `bands. Sections and chords are counted from 0. Written by \`npm run sketch:tunes\`.`,
    '',
  ];
  const text = formatTuneSweep(worlds);
  const links = ["## Gate T's links", '', ...PRESETS.flatMap(gateTLines)];
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `${heading.join('\n')}\n${links.join('\n')}\n${text}\n`);

  // The console gets the links and the tallies: the report's last part, from its heading on.
  const tallies = text.slice(text.lastIndexOf('## Tallies'));
  console.log(
    [
      '',
      `Wrote ${OUTPUT}`,
      '',
      ...links,
      tallies,
      `(${((Date.now() - started) / 1000).toFixed(1)} s)`,
    ].join('\n')
  );
});
