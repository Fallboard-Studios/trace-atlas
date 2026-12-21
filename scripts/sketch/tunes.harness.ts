// ========================================
// tunes — the tune sweep (docs/specs/THE_SINGER.md §1.14, §5.3; docs/tasks/THE_SINGER.md Task 18)
// ========================================
// The read before the listen. Not a test: it asserts nothing. Run it with `npm run sketch:tunes`
// (vitest.sketch.config.ts with this file named), so `npm test` never runs it. It sweeps the three preset worlds and
// the first hundred worlds of the 121-world grid, each its opener and one whole setlist, under Classic's bands, each on
// the roster the song sim gives its coordinates (companyIdsByIndex over simNoiseMap(x, y), as the form is handed it, so
// the sweep reads each song's casting and who sings each section, Task 44), writes
// formatTuneSweep's text to scripts/sketch/out/tune-sweep.md (the folder is ignored by git; far too long for a
// terminal) and prints the tallies.
//
// Then Gate T's links: for each preset, the opener laid as the form lays it, on the sim's roster for its coordinates at
// the chord sweep's tempo (a live world's tempo comes from its style, which the harness does not have; Task 24 checks
// each link in the browser). Its first chorus, counted from 1 as the `?debug` song line counts, connectors included;
// the robots of that chorus's group in front, with each one's company or freelancer, a lead marked, its seeded attack
// under Classic and its register; and the link, singing the group's first lead whose attack is at or under
// GATE_T_ATTACK, else the listed robot with the shortest attack.
//
// Then the same worlds swept again under Trench's bands and under Polar Low's (songBandsOf(resolveBands(theme, {})), as
// howBusy.harness.ts works a theme's bands out), each on the same rosters, written to
// scripts/sketch/out/tune-sweep-trench.md and tune-sweep-polar-low.md: a heading naming the theme and
// formatTuneSweep's text, Gate T's links in Classic's file alone. Written on every run (docs/specs/
// AUDIO_OVERHAUL_GROUNDWORK.md §5.2, ruling 5); the console gets each file's path.
//
// Then the cost (docs/tasks/THE_SINGER.md Task 23, spec §5.3), in µs, in rounds as howBusy.harness.ts times a step, each
// beside today's figure from the same run. No bar is set (A30): it is reported.
// - A song's three tunes written cold (tunesFor, which is unmemoised: songOf writes the tunes through the shared memo
//   (THE_PITCH_WALK §1.6), so a songTunes read after songOf is a memo hit and times nothing), over the grid's 121 worlds
//   moved off the grid by a round's offset, so each round's worlds are new to every memo; beside songOf for the same
//   world's opener and setlist, as cold. songOf carries the tunes' writing, so its row includes it.
// - A measure's read of the sung bars as the engine's sungOnMeasure works it out (songOf, the roster's floors, sungBarsOn,
//   sungBarOf), on every measure of Kryndara's opener under the pin `sing:<Gate T's pick>`, and with no pin (what Task 22
//   added to every measure's read).
// - A step through entriesForStep with Kryndara's twelve robots registered, on the opener's bars the pinned robot sings,
//   with the measure's sung bars beside the same steps without them (today's: about 19 µs a step).

// ========================================
// IMPORTS
// ========================================
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { afterEach, describe, it } from 'vitest';
import { MAX_ROBOTS } from '@/constants';
import { getBand } from '@/data/bands/loadingContext';
import { resolveBands, songBandsOf } from '@/data/bands/resolveBands';
import type { ThemeId } from '@/data/bands/themes';
import {
  entriesForStep,
  registerMelody,
  sungBarOf,
  unregisterMelody,
  type SungBar,
} from '@/engine/audioEngine/melodyRegistry';
import { seatsAt } from '@/engine/companySeats';
import { developmentOptionsOf } from '@/engine/melodyDevelopment';
import { composeRobotMelody } from '@/engine/regenerateMelody';
import { ownIds, partsAt, type Part } from '@/engine/sectionGroups';
import {
  chordInSection,
  openSong,
  setlistSize,
  songOf,
  songPlace,
  stepSong,
  type CastRobot,
  type SongEnv,
} from '@/engine/songForm';
import {
  songStyles,
  songWrittenByType,
  sungBarsOn,
  tunesFor,
  type SungRobot,
} from '@/engine/songSingers';
import { SWEEP_BPM } from '@/systems/chordSweep';
import { SIM_SEED_COORDS, percentile, simNoiseMap } from '@/systems/lifecycleSim';
import {
  companyIdsByIndex,
  founderIndices,
  generateCompanyMembership,
  generateCompositionSeed,
  generateRobotRosterBaseline,
} from '@/systems/spawnSystem';
import { tuneSweepWorlds } from '@/systems/tuneSweep';
import { formatTuneSweep } from '@/systems/tuneSweepReport';
import { DockingState, type Robot } from '@/types/Robot';
import type { Song, SongPin, SongState } from '@/types/song';
import { themeName } from '@/utils/loadingNames';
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

/** The two themes the sweep is run again under (spec ruling 5), each with its file. */
const THEMES: readonly { theme: ThemeId; output: string }[] = [
  { theme: 'trench', output: resolve('scripts/sketch/out/tune-sweep-trench.md') },
  { theme: 'polarLow', output: resolve('scripts/sketch/out/tune-sweep-polar-low.md') },
];

/** The longest attack a robot Gate T sings on may have, in seconds: two of the tune's slots at the fastest they come
 *  under Classic (the guardrail's measure, Task 28). */
const GATE_T_ATTACK = 0.375;

/** The section type whose first in the opener Gate T plays. */
const GATE_T_SECTION = 'chorus';

/** The roster of the world at `x`, `y` as the song sim builds it: MAX_ROBOTS robots, each with the company the seeded
 *  membership puts it in, or none. */
function rosterAt(x: number, y: number): CastRobot[] {
  const noiseMap = simNoiseMap(x, y);
  const companyOf = companyIdsByIndex(noiseMap, generateCompanyMembership(noiseMap, MAX_ROBOTS));
  return Array.from({ length: MAX_ROBOTS }, (_, i) => ({
    id: String(i),
    companyId: companyOf.get(i),
  }));
}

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

/** A preset's opener's first chorus: where it is laid, its group in front's robots, and the one Gate T sings on. */
interface GateTChorus {
  now: SongState;
  /** Counted from 1, connectors included, as the `?debug` song line counts. */
  section: number;
  listed: Listed[];
  pick: Listed;
}

/** A preset's opener's first chorus (GateTChorus), none when the opener has no chorus. */
function gateTChorus(preset: (typeof PRESETS)[number]): GateTChorus | undefined {
  const worldKey = worldKeyOf(preset);
  const noiseMap = simNoiseMap(preset.x, preset.y);
  const membership = generateCompanyMembership(noiseMap, MAX_ROBOTS);
  const companyOf = companyIdsByIndex(noiseMap, membership);
  const leads = founderIndices(membership);
  const baselines = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
  const roster = rosterAt(preset.x, preset.y);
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
  if (now.songIndex !== 0 || opener.sections[now.section.index]?.type !== GATE_T_SECTION)
    return undefined;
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
  return { now, section: now.section.index + 1, listed, pick };
}

/** The lines for one preset: its opener's first chorus, the group in front's robots and the link with its pick. */
function gateTLines(preset: (typeof PRESETS)[number]): string[] {
  const heading = `### ${preset.name} ${worldKeyOf(preset)}`;
  const chorus = gateTChorus(preset);
  if (!chorus) return [heading, '', `The opener has no ${GATE_T_SECTION}.`, ''];
  const { now, section, listed, pick } = chorus;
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

/** The worlds swept: the presets, then the grid's first GRID_WORLDS. */
const SWEPT = [...PRESETS, ...SIM_SEED_COORDS.slice(0, GRID_WORLDS)];

/** The swept worlds' keys, in SWEPT's order. */
const SWEPT_KEYS = SWEPT.map(worldKeyOf);

/** Each swept world's coordinates, by its key. */
const coordsOf = new Map(SWEPT.map((world) => [worldKeyOf(world), world]));

/** A swept world's roster, by its key: the sim's roster for its coordinates. */
function sweptRoster(key: string): CastRobot[] {
  const { x, y } = coordsOf.get(key)!;
  return rosterAt(x, y);
}

/** A sweep file's heading: `title`, then what was swept, in `theme`'s bands, with `note` before the closing sentence. */
function sweepHeading(title: string, theme: ThemeId, worldCount: number, note = ''): string[] {
  return [
    title,
    '',
    `${worldCount} worlds: the presets (${PRESETS.map((p) => `${p.name} ${worldKeyOf(p)}`).join(', ')}) and the first ` +
      `${GRID_WORLDS} of the ${SIM_SEED_COORDS.length}-world grid, each its opener and one whole setlist. ` +
      `${themeName(theme)}'s bands, each on its sim roster. Sections and chords are counted from 0. ${note}` +
      `Written by \`npm run sketch:tunes\`.`,
    '',
  ];
}

it('the tune sweep (spec §1.14)', () => {
  const started = Date.now();
  const worlds = tuneSweepWorlds(SWEPT_KEYS, undefined, sweptRoster);
  const heading = sweepHeading('# The tune sweep', 'classic', worlds.length);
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

it("the tune sweep under Trench's and Polar Low's bands (AUDIO_OVERHAUL_GROUNDWORK ruling 5)", () => {
  for (const { theme, output } of THEMES) {
    const worlds = tuneSweepWorlds(SWEPT_KEYS, songBandsOf(resolveBands(theme, {})), sweptRoster);
    const heading = sweepHeading(
      `# The tune sweep: ${themeName(theme)}`,
      theme,
      worlds.length,
      `Gate T's links are in tune-sweep.md, ${themeName('classic')}'s. `
    );
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, `${heading.join('\n')}\n${formatTuneSweep(worlds)}\n`);
    console.log(`Wrote ${output}`);
  }
});

// ========================================
// THE COST (Task 23, spec §5.3)
// ========================================

/** Rounds of the cold songs and tunes, after a warm-up round: each round a new 121 worlds. */
const SONG_ROUNDS = 5;

/** How far along x each round's worlds are moved off the grid: far enough that no two rounds share a world. */
const ROUND_OFFSET = 100_000;

/** Rounds of a measure's read, after a warm-up round, the pinned read and the read with no pin taking turns. */
const MEASURE_ROUNDS = 40;

/** Rounds of a step's read, after a warm-up round, the read with the sung bars and the read without taking turns. */
const STEP_ROUNDS = 20;

/** A step at 200 BPM, a sixteenth, in µs: what a step's cost is a share of (as howBusy.harness.ts's). */
const STEP_AT_200_US = (60 / 200 / 4) * 1e6;

/** No sung bars: the measure's read with no pin (the engine's NO_SUNG). */
const NO_SUNG: ReadonlyMap<string, SungBar> = new Map();

const mean = (times: readonly number[]) => times.reduce((sum, t) => sum + t, 0) / times.length;
const us = (v: number) => `${v.toFixed(1)} µs`;
const ms = (v: number) => `${(v / 1000).toFixed(2)} ms`;

/** A table row: a read's count, mean, median, p99 and most, in `unit`. */
function costRow(
  label: string,
  times: readonly number[],
  unit: (v: number) => string = us
): string {
  return `| ${label} | ${times.length} | ${unit(mean(times))} | ${unit(percentile(times, 50))} | ${unit(percentile(times, 99))} | ${unit(percentile(times, 100))} |`;
}

const COST_HEAD = ['| read | count | mean | median | p99 | most |', '|---|---|---|---|---|---|'];

/** One round of the cold songs and tunes: each grid world moved off the grid by the round's offset, its opener and
 *  setlist (songOf, which writes the tunes into the shared memo) timed a world, then each song's three tunes written
 *  again cold (tunesFor, unmemoised) timed a song, the place, the written progressions and the styles worked out
 *  untimed. */
function songsRound(
  round: number,
  songTimes: number[],
  tuneTimes: number[],
  tuneWorldTimes: number[]
): void {
  for (const { x, y } of SIM_SEED_COORDS) {
    const worldKey = worldKeyOf({ x: x + (round + 1) * ROUND_OFFSET, y });
    let start = performance.now();
    const songs: Song[] = [];
    for (let i = 0; i <= setlistSize(worldKey); i++) songs.push(songOf(worldKey, i));
    songTimes.push((performance.now() - start) * 1000);
    let world = 0;
    songs.forEach((song, i) => {
      const where = { worldKey, place: songPlace(worldKey, i) };
      const written = songWrittenByType(song);
      const styles = songStyles(song);
      start = performance.now();
      tunesFor(where, written, styles);
      const took = (performance.now() - start) * 1000;
      tuneTimes.push(took);
      world += took;
    });
    tuneWorldTimes.push(world);
  }
}

/** The cost run's world: Kryndara, its twelve robots as the store holds them after spawn as far as the reads go (the
 *  roster baseline's fields, its own composition seed, its seeded company, out), each with the home melody it
 *  registers, the cast roster the form lays on, and Gate T's pick as the pin. */
function costWorld() {
  const preset = PRESETS[0];
  const worldKey = worldKeyOf(preset);
  const noiseMap = simNoiseMap(preset.x, preset.y);
  const baselines = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
  const companyOf = companyIdsByIndex(noiseMap, generateCompanyMembership(noiseMap, MAX_ROBOTS));
  const robots = baselines.map((b, i) => {
    const compositionSeed = generateCompositionSeed(noiseMap, i);
    const robot = {
      ...b,
      id: String(i),
      compositionSeed,
      companyId: companyOf.get(i),
      docking: DockingState.Active,
    } as unknown as Robot;
    return { robot, home: composeRobotMelody({ ...b, compositionSeed }, worldKey) };
  });
  const cast = rosterAt(preset.x, preset.y);
  const pick = gateTChorus(preset)?.pick.n ?? 1;
  const pin: SongPin = { progressions: {}, sing: String(pick) };
  return { preset, worldKey, robots, cast, pick, pin };
}

/** Every measure of `worldKey`'s opener, each with the section it is laid in, laid as the form lays it: under `pin`
 *  the pinned robot is the song's laid main singer (THE_SINGER Task 37), with none the world's own casting. */
function openerMeasures(
  worldKey: string,
  cast: readonly CastRobot[],
  pin?: SongPin
): { measure: number; at: SongState }[] {
  const env: SongEnv = { bpm: SWEEP_BPM, worldKey, ...(pin ? { pin } : {}) };
  const measures: { measure: number; at: SongState }[] = [];
  let at = openSong(0, env, cast);
  for (let measure = 0; measure < MEASURE_LIMIT; measure++) {
    at = stepSong(at, measure, env, cast);
    if (at.songIndex !== 0) break;
    measures.push({ measure, at });
  }
  return measures;
}

/** The measure's sung bars as the engine's sungOnMeasure works them out (Tasks 22 and 40): the song (songOf under the
 *  pin, a memo hit after its first), the measure's parts, the roster's floors, sungBarsOn on the section's laid
 *  singers, and each bar through sungBarOf keyed by its events. */
function sungRead(
  measure: number,
  at: SongState,
  worldKey: string,
  robots: readonly Robot[],
  bpmTop: number,
  pin: SongPin | undefined
): ReadonlyMap<string, SungBar> {
  const song = songOf(worldKey, at.songIndex, pin);
  const roster: SungRobot[] = robots.map((robot) => ({
    id: robot.id,
    floor: developmentOptionsOf(robot, bpmTop).floor,
  }));
  const place = songPlace(worldKey, at.songIndex);
  const bars = sungBarsOn({ worldKey, place, song }, at.section, measure, partsAt(at.section, measure), roster);
  if (bars.size === 0) return NO_SUNG;
  const sung = new Map<string, SungBar>();
  bars.forEach((events, id) => sung.set(id, sungBarOf(id, events, JSON.stringify(events))));
  return sung;
}

describe('the cost (Task 23, spec §5.3)', () => {
  // A turn of the event loop after each case, as howBusy.harness.ts's: a harness's wait, not musical timing.
  afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

  it("a song's three tunes written cold, beside songOf a world's opener and setlist", () => {
    const warm = { songs: [] as number[], tunes: [] as number[], worlds: [] as number[] };
    songsRound(0, warm.songs, warm.tunes, warm.worlds);
    const songs: number[] = [];
    const tunes: number[] = [];
    const worlds: number[] = [];
    for (let round = 1; round <= SONG_ROUNDS; round++) songsRound(round, songs, tunes, worlds);
    console.log(
      [
        '',
        `## The cost: a song's tunes written cold (${SIM_SEED_COORDS.length} worlds a round, ${SONG_ROUNDS} rounds after a warm-up, each round's worlds new)`,
        '',
        ...COST_HEAD,
        costRow("today: songOf, a world's opener and setlist", songs, ms),
        costRow("tunesFor, a song's three tunes written cold", tunes),
        costRow("tunesFor, a world's songs' tunes written cold (opener and setlist)", worlds, ms),
        '',
        `The tunes' writing is ${((mean(worlds) / mean(songs)) * 100).toFixed(1)} % of songOf's time, a world (songOf's row includes it).`,
      ].join('\n')
    );
  });

  it("a measure's read of the sung bars, under the pin and with none", () => {
    const { preset, worldKey, robots, pick, pin, cast } = costWorld();
    const roster = robots.map(({ robot }) => robot);
    const bpmTop = getBand('bpm').max;
    const measures = openerMeasures(worldKey, cast, pin);
    // The same opener laid with no pin: its own casting, the measures the "no pin" row reads.
    const unpinned = openerMeasures(worldKey, cast);
    const singer = String(pick - 1);
    const sings = new Set(
      measures
        .filter(({ measure, at }) =>
          sungRead(measure, at, worldKey, roster, bpmTop, pin).has(singer)
        )
        .map(({ measure }) => measure)
    );
    const times = {
      pinned: [] as number[],
      sung: [] as number[],
      bars: [] as number[],
      none: [] as number[],
    };
    let sink = 0;
    for (let round = 0; round <= MEASURE_ROUNDS; round++) {
      const keep = round > 0; // round 0 warms up
      for (const [i, { measure, at }] of measures.entries()) {
        // Casting moves no song's length (spec §1.20), so the two openers line up measure for measure.
        const unpinnedAt = unpinned[i].at;
        let start = performance.now();
        sink += sungRead(measure, at, worldKey, roster, bpmTop, pin).size;
        const took = (performance.now() - start) * 1000;
        if (keep) {
          times.pinned.push(took);
          if (sings.has(measure)) times.sung.push(took);
        }
        if (sings.has(measure)) {
          const song = songOf(worldKey, at.songIndex, pin);
          const place = songPlace(worldKey, at.songIndex);
          const sungRoster = roster.map((robot) => ({
            id: robot.id,
            floor: developmentOptionsOf(robot, bpmTop).floor,
          }));
          const parts = partsAt(at.section, measure);
          start = performance.now();
          sink += sungBarsOn({ worldKey, place, song }, at.section, measure, parts, sungRoster).size;
          if (keep) times.bars.push((performance.now() - start) * 1000);
        }
        start = performance.now();
        sink += sungRead(measure, unpinnedAt, worldKey, roster, bpmTop, undefined).size;
        if (keep) times.none.push((performance.now() - start) * 1000);
      }
    }
    if (sink < 0) console.log(sink); // never: keeps the reads from being optimised away
    console.log(
      [
        '',
        `## The cost: a measure's read of the sung bars (${preset.name}'s opener, ${measures.length} measures, the pin sing:${pick}, ${sings.size} measures it sings; ${MEASURE_ROUNDS} rounds after a warm-up, the reads taking turns)`,
        '',
        ...COST_HEAD,
        costRow('under the pin, every measure', times.pinned),
        costRow('under the pin, the measures it sings', times.sung),
        costRow('sungBarsOn alone, the measures it sings', times.bars),
        costRow("no pin, every measure (the world's own casting, what every read now costs)", times.none),
      ].join('\n')
    );
  });

  it('entriesForStep a step with a sung bar, beside the same step without', () => {
    const { preset, worldKey, robots, pick, pin, cast } = costWorld();
    const roster = robots.map(({ robot }) => robot);
    const byId = new Map(roster.map((robot) => [robot.id, robot]));
    const robotOf = (id: string) => byId.get(id);
    const bpmTop = getBand('bpm').max;
    const singer = String(pick - 1);
    // What the engine's measure read gives (readOn) and the chord a step reads (chordAt), built before the clock starts,
    // on the opener's measures the pinned robot sings: only the step's read is timed.
    const bars = openerMeasures(worldKey, cast, pin).flatMap(({ measure, at }) => {
      const sung = sungRead(measure, at, worldKey, roster, bpmTop, pin);
      if (!sung.has(singer)) return [];
      const section = songOf(worldKey, at.songIndex, pin).sections[at.section.index];
      const chord = chordInSection(section, at.section, measure);
      const parts: ReadonlyMap<string, Part> = partsAt(at.section, measure);
      return [
        {
          measure,
          sung,
          parts,
          seats: seatsAt(roster, ownIds(at.section)),
          place: songPlace(worldKey, at.songIndex),
          notes: chord.notes,
          tones: chord.tones,
        },
      ];
    });
    const round = (withSung: boolean): number[] => {
      const times: number[] = [];
      let sink = 0;
      for (const bar of bars) {
        for (let step = 1; step <= 16; step++) {
          const at = { measure: bar.measure, step, sixteenth: bar.measure * 16 + step - 1 };
          const start = performance.now();
          sink += entriesForStep(
            robotOf,
            worldKey,
            bpmTop,
            at,
            bar.notes,
            bar.seats,
            bar.parts,
            bar.place,
            bar.tones,
            withSung ? bar.sung : NO_SUNG
          ).length;
          times.push((performance.now() - start) * 1000);
        }
      }
      if (sink < 0) console.log(sink); // never: keeps the reads from being optimised away
      return times;
    };
    for (const { robot, home } of robots) registerMelody(robot.id, home, robot);
    try {
      round(true);
      round(false);
      const all = { with: [] as number[], without: [] as number[] };
      const rounds = { with: [] as number[], without: [] as number[] };
      for (let r = 0; r < STEP_ROUNDS; r++) {
        for (const name of ['with', 'without'] as const) {
          const times = round(name === 'with');
          all[name].push(...times);
          rounds[name].push(mean(times));
        }
      }
      // The run's own noise: how far the read without the sung bars moves round to round.
      const noise = Math.max(...rounds.without) - Math.min(...rounds.without);
      const over = mean(all.with) - mean(all.without);
      const share = (v: number) => `${((v / STEP_AT_200_US) * 100).toFixed(3)} %`;
      console.log(
        [
          '',
          `## The cost: entriesForStep a step (${preset.name}: ${roster.length} robots registered, the pin sing:${pick}, the ${bars.length} bars of its opener it sings; ${STEP_ROUNDS} rounds after a warm-up, the reads taking turns)`,
          '',
          ...COST_HEAD,
          costRow('with the sung bars', all.with),
          costRow("today: without (the measure's read with no pin)", all.without),
          '',
          `Round means, with: ${rounds.with.map(us).join(', ')}.`,
          `Round means, without: ${rounds.without.map(us).join(', ')}.`,
          `With over without: ${us(over)} a step; the run's own noise (the read without, round to round): ${us(noise)}. ` +
            `${over <= noise ? 'Not over the noise.' : 'OVER the noise: put to him at Gate T.'} The mean with is ${share(mean(all.with))} of a step at 200 BPM.`,
        ].join('\n')
      );
    } finally {
      for (const { robot } of robots) unregisterMelody(robot.id);
    }
  });
});
