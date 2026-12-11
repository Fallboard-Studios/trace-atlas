// ========================================
// companyLeads — the leads run (docs/tasks/COMPANY_MELODY.md Task 9, docs/specs/COMPANY_MELODY.md §5.3)
// ========================================
// Gate A's numbers. Not a test: it asserts nothing, because a measurement is not a gate. Run it with
// `npm run sketch:leads` (vitest.sketch.config.ts with this file named), so `npm test` never runs it. Over the seeded
// company leads of the 121 sim worlds (each company's founder, its lowest index: the lead when every member is out) it
// prints:
// - the lead probe of 2026-12-02 again, row for row, with the founder band and without it (a `founder: false`
//   baseline): notes a bar, three or fewer, different pitches a bar (slot and octave, as the probe counted), one pitch
//   repeated, four or more notes and three or more pitches, never develops; worlds with a one-pitch lead;
// - the chord-pulse count (a lead of one pitch) as a share of leads and of worlds, and the founders the attack rail
//   holds under the Density floor;
// - the chair intervals: each lead's home and position-2 melody, each other member of its company as a chair in each
//   role, both directions, on each role in C as the recipe voices it (the twelve chord rows until CHORD_GRAMMAR Task
//   26; CHORDS below), by pitch class against the lead's sounding note (a third,
//   fourth or fifth = 3, 4 or 5 semitones; a second or tritone = 1, 2 or 6; the same note; the same note an octave
//   away), per role and direction and per chord, as the C branch's plan Results laid them out;
// - no room: the share of chair notes whose rolled interval had no room in the chair's direction, and what it fell to;
// - the probe rows again with every founder dealt each Melody aspect, band on and off.
// Read the output and copy the rows into the plan's Results.

// ========================================
// IMPORTS
// ========================================
import { it } from 'vitest';
import { MAX_ROBOTS } from '@/constants';
import { ASPECT_IDS_BY_FAMILY } from '@/data/bands/aspects';
import { FOUNDER_BANDS, founderBands } from '@/data/bands/founder';
import { getBand } from '@/data/bands/loadingContext';
import { resolveBands } from '@/data/bands/resolveBands';
import { entriesForStep, registerMelody, unregisterMelody } from '@/engine/audioEngine/melodyRegistry';
import { chairEvents, chairInterval, leadSounding, seatChair, seatsAt, type SeatChair } from '@/engine/companySeats';
import { chordLadder, pitchClass, voiceChord } from '@/engine/harmonySystem';
import { ROLES } from '@/data/chordRoles';
import { developMelody, developmentFloor } from '@/engine/melodyDevelopment';
import { composeRobotMelody } from '@/engine/regenerateMelody';
import type { Part } from '@/engine/sectionGroups';
import { SIM_SEED_COORDS, simNoiseMap } from '@/systems/lifecycleSim';
import { deriveMelodyFields, type MelodyDrawBands } from '@/systems/robotFieldDerivation';
import {
  generateCompanyMembership,
  generateRobotAudioBaseline,
  generateRobotRosterBaseline,
  type RobotAudioBaseline,
} from '@/systems/spawnSystem';
import type { MelodyEvent, Robot } from '@/types/Robot';
import { getUniformSeededVal } from '@/utils/getSeededVal';

// ========================================
// THE LEADS
// ========================================

/** The chords a chair is tallied on: every role in C at two colours, as the recipe voices it (CHORD_GRAMMAR Task 26;
 *  the twelve chord rows until then). */
const CHORDS = ROLES.map((role) => voiceChord(role.name, 'C', 2).notes);

interface Lead {
  world: string;
  /** The founder's baseline, under the band (as spawn makes it). */
  baseline: RobotAudioBaseline;
  /** The founder's baseline drawn with the band off. */
  unbanded: RobotAudioBaseline;
  compositionSeed: number;
  /** Its company's other members, by roster index: the chairs. */
  chairs: number[];
  index: number;
  noiseMap: ReturnType<typeof simNoiseMap>;
}

const LEADS: Lead[] = SIM_SEED_COORDS.flatMap(({ x, y }) => {
  const noiseMap = simNoiseMap(x, y);
  const world = `${x}:${y}`;
  const baselines = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
  return generateCompanyMembership(noiseMap, MAX_ROBOTS).map((members) => {
    const [index, ...chairs] = [...members].sort((a, b) => a - b);
    return {
      world,
      baseline: baselines[index],
      unbanded: generateRobotAudioBaseline(noiseMap, index, baselines.slice(0, index), false),
      compositionSeed: getUniformSeededVal(noiseMap, 'robot.compositionSeed', index, 0, 1),
      chairs,
      index,
      noiseMap,
    };
  });
});

/** A lead's five Melody fields and its home melody under `fields`. */
function homeOf(lead: Lead, fields: Partial<RobotAudioBaseline>): { home: MelodyEvent[]; maxIntensity: number; density: number } {
  const robot = { ...lead.baseline, ...fields, compositionSeed: lead.compositionSeed };
  return {
    home: composeRobotMelody(robot, lead.world),
    maxIntensity: robot.journeyMaxIntensity,
    density: robot.rhythmicDensity,
  };
}

/** The five Melody fields drawn at the founder's index under `bands` (the deal's derive, as if dealt). */
function fieldsUnder(lead: Lead, bands: MelodyDrawBands): Partial<RobotAudioBaseline> {
  return deriveMelodyFields(lead.noiseMap, lead.index, bands, lead.baseline.audioAttributes.adsr.attack);
}

// ========================================
// THE PROBE (the 2026-12-02 rows)
// ========================================

interface ProbeRow {
  world: string;
  notes: number;
  pitches: number;
  maxIntensity: number;
  density: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const pct = (n: number, d: number) => (d === 0 ? '-' : `${((100 * n) / d).toFixed(1)} %`);

function probeRow(world: string, h: { home: MelodyEvent[]; maxIntensity: number; density: number }): ProbeRow {
  return {
    world,
    notes: h.home.length,
    pitches: new Set(h.home.map((e) => `${e.noteIndex}:${e.octave}`)).size,
    maxIntensity: h.maxIntensity,
    density: h.density,
  };
}

const PROBE_HEADER = [
  '| Run | Leads | Notes a bar (median) | 3 or fewer | Pitches a bar (median) | One pitch (chord pulse) | 4+ notes and 3+ pitches | Never develops | Worlds with a one-pitch lead | Founders under the Density floor |',
  '|---|---|---|---|---|---|---|---|---|---|',
];

function probeLine(label: string, rows: ProbeRow[]): string {
  const worlds = new Set(rows.map((r) => r.world)).size;
  const onePitchWorlds = new Set(rows.filter((r) => r.pitches === 1).map((r) => r.world)).size;
  const floor = FOUNDER_BANDS['robot.rhythmicDensity'].min;
  return [
    label,
    rows.length,
    median(rows.map((r) => r.notes)),
    pct(rows.filter((r) => r.notes <= 3).length, rows.length),
    median(rows.map((r) => r.pitches)),
    `${rows.filter((r) => r.pitches === 1).length} (${pct(rows.filter((r) => r.pitches === 1).length, rows.length)})`,
    pct(rows.filter((r) => r.notes >= 4 && r.pitches >= 3).length, rows.length),
    pct(rows.filter((r) => r.maxIntensity === 0).length, rows.length),
    `${onePitchWorlds} of ${worlds}`,
    `${rows.filter((r) => r.density < floor).length} (${pct(rows.filter((r) => r.density < floor).length, rows.length)})`,
  ]
    .join(' | ')
    .replace(/^/, '| ')
    .concat(' |');
}

// ========================================
// THE CHAIRS
// ========================================

type Kind = 'harmony' | 'rub' | 'same' | 'octave';
interface Tally {
  notes: number;
  kinds: Record<Kind, number>;
  rolledZero: number;
  walked: number;
  fellPart: number;
  fellToLead: number;
}
const emptyTally = (): Tally => ({ notes: 0, kinds: { harmony: 0, rub: 0, same: 0, octave: 0 }, rolledZero: 0, walked: 0, fellPart: 0, fellToLead: 0 });

/** The interval kind between the lead's sounding note and the chair's, by pitch class. */
function kindOf(leadMidi: number, chairMidi: number): Kind {
  const d = (((chairMidi - leadMidi) % 12) + 12) % 12;
  const ic = Math.min(d, 12 - d);
  if (ic === 0) return chairMidi === leadMidi ? 'same' : 'octave';
  return ic >= 3 && ic <= 5 ? 'harmony' : 'rub';
}

/** One chair's bar on one chord, tallied into `t`. */
function tallyBar(t: Tally, palette: readonly string[], bar: MelodyEvent[], role: 'second' | 'third', chair: SeatChair, range: [number, number]) {
  const ladder = chordLadder(palette);
  const moved = chairEvents(palette, bar, role, chair, range, range);
  bar.forEach((event, i) => {
    const lead = leadSounding(palette, event, range);
    const leadMidi = lead.octave * 12 + pitchClass(palette[lead.noteIndex]);
    const got = moved[i];
    const chairMidi = got.octave * 12 + pitchClass(palette[got.noteIndex]);
    t.notes++;
    t.kinds[kindOf(leadMidi, chairMidi)]++;
    const interval = chairInterval(role, chair.rolls[event.startStep - 1]);
    const rung = ladder.findIndex((slot) => pitchClass(palette[slot]) === pitchClass(palette[lead.noteIndex]));
    const start = lead.octave >= range[0] && lead.octave <= range[1] ? lead.octave : Math.floor((range[0] + range[1]) / 2);
    const from = start * ladder.length + rung;
    const room = chair.up ? (range[1] + 1) * ladder.length - 1 - from : from - range[0] * ladder.length;
    if (interval === 0) t.rolledZero++;
    else if (room === 0) t.fellToLead++;
    else if (room < interval) t.fellPart++;
    if (got.octave !== start) t.walked++;
  });
}

const share = (t: Tally, n: number) => pct(n, t.notes);

// ========================================
// THE RUN
// ========================================

it('the leads run (spec §5.3)', () => {
  const started = Date.now();
  const out: string[] = ['', `## The leads run (${SIM_SEED_COORDS.length} worlds, ${LEADS.length} seeded company leads)`, ''];

  // The probe, Classic, band on and off.
  out.push('### The lead probe (home melodies, Classic)', '', ...PROBE_HEADER);
  out.push(probeLine('band on', LEADS.map((l) => probeRow(l.world, homeOf(l, {})))));
  out.push(probeLine('band off', LEADS.map((l) => probeRow(l.world, homeOf(l, l.unbanded)))));
  out.push('');

  // The same under each Melody aspect, every founder dealt it.
  out.push('### Every founder dealt each Melody aspect (home melodies)', '', ...PROBE_HEADER);
  for (const aspect of ASPECT_IDS_BY_FAMILY.melody) {
    const bands = resolveBands('classic', { melody: aspect });
    out.push(probeLine(`${aspect}, band on`, LEADS.map((l) => probeRow(l.world, homeOf(l, fieldsUnder(l, founderBands(bands)))))));
    out.push(probeLine(`${aspect}, band off`, LEADS.map((l) => probeRow(l.world, homeOf(l, fieldsUnder(l, bands))))));
  }
  out.push('');

  // The chairs: home and position 2, each member a chair in each role, both directions, every chord.
  const byRoleDir = new Map<string, Tally>();
  const byChordRole = new Map<string, Tally>();
  const at = (map: Map<string, Tally>, key: string) => map.get(key) ?? map.set(key, emptyTally()).get(key)!;
  let chairsCounted = 0;
  for (const lead of LEADS) {
    const home = composeRobotMelody({ ...lead.baseline, compositionSeed: lead.compositionSeed }, lead.world);
    const options = { floor: developmentFloor(lead.baseline.audioAttributes.adsr.attack, getBand('bpm').max), seed: lead.compositionSeed };
    const bars = [home, developMelody(home, 2, options)];
    for (const member of lead.chairs) {
      const seeded = seatChair(lead.world, `sim-${member}`);
      chairsCounted++;
      for (const up of [true, false]) {
        const chair = { ...seeded, up };
        for (const [row, palette] of CHORDS.entries()) {
          for (const role of ['second', 'third'] as const) {
            for (const bar of bars) {
              tallyBar(at(byRoleDir, `${role} | ${up ? 'up' : 'down'}`), palette, bar, role, chair, lead.baseline.octaveRange);
              tallyBar(at(byRoleDir, `${role} | both`), palette, bar, role, chair, lead.baseline.octaveRange);
              tallyBar(at(byChordRole, `${row}|${role}`), palette, bar, role, chair, lead.baseline.octaveRange);
            }
          }
        }
      }
    }
  }
  out.push(
    `### Chair intervals (home and position 2; ${chairsCounted} chairs, each in both roles and both directions; each lead's own octave range)`,
    '',
    '| Role | Direction | Chair notes | Third, fourth or fifth | Second or tritone | Same note | Same note an octave away |',
    '|---|---|---|---|---|---|---|',
  );
  for (const [key, t] of byRoleDir) {
    out.push(`| ${key} | ${t.notes} | ${share(t, t.kinds.harmony)} | ${share(t, t.kinds.rub)} | ${share(t, t.kinds.same)} | ${share(t, t.kinds.octave)} |`);
  }
  out.push(
    '',
    '| Chord | Rungs | Second: 3rd/4th/5th | Second: 2nd/tritone | Second: same | Second: octave | Third: 3rd/4th/5th | Third: 2nd/tritone | Third: same | Third: octave |',
    '|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const [row, palette] of CHORDS.entries()) {
    const names = chordLadder(palette).length;
    const cells = (['second', 'third'] as const).flatMap((role) => {
      const t = at(byChordRole, `${row}|${role}`);
      return [share(t, t.kinds.harmony), share(t, t.kinds.rub), share(t, t.kinds.same), share(t, t.kinds.octave)];
    });
    const distinct = [...new Set(palette)].join(' ');
    out.push(`| ${distinct} | ${names} | ${cells.join(' | ')} |`);
  }
  out.push(
    '',
    '### No room (share of chair notes; a rolled 0 is not a fall)',
    '',
    '| Role | Direction | Rolled 0 | Walked into another octave | No room, fell part way | No room, fell to the lead | No room, all |',
    '|---|---|---|---|---|---|---|',
  );
  for (const [key, t] of byRoleDir) {
    out.push(
      `| ${key} | ${share(t, t.rolledZero)} | ${share(t, t.walked)} | ${share(t, t.fellPart)} | ${share(t, t.fellToLead)} | ${share(t, t.fellPart + t.fellToLead)} |`,
    );
  }
  out.push('', `(${((Date.now() - started) / 1000).toFixed(0)} s)`);
  console.log(out.join('\n'));
});

// ========================================
// THE COST (spec §5.3, §5.5; plan Task 20)
// ========================================
// `entriesForStep`'s time a step with twelve robots registered, beside today's no-seat read: the same registry and the
// same steps with no seats, a company of three out (lead, second, third) and a company of six (lead, second, third, a
// later lead, second, third), every robot out. As the engine reads it: `robotOf` a roster find, `bpmTop` the tempo
// band's top, the chord row of the measure, the seats worked out once a measure (the engine's `seatsOn` memo, so their
// roster pass is outside the step's time). The three cases are timed in turn, round after round, over the same
// measures of each world, and a case's time is its median round. The bar: no more than 1.5 µs a step per chair over the
// no-seat read; the C branch's duet miss, 1.25 µs a part, is the reference. A miss is flagged, not fixed.

/** No parts (HOW_BUSY Task 24): every robot plays as written, as the registry read before the parts existed. */
const NO_PARTS: ReadonlyMap<string, Part> = new Map();

const COST_WORLDS = 8;
const COST_MEASURES = 64;
const COST_ROUNDS = 7;
const COST_WARMUP_MEASURES = 16;

it('the cost of the seats (spec §5.3)', () => {
  const cases = [
    { label: 'no seats', company: 0 },
    { label: 'a company of three', company: 3 },
    { label: 'a company of six', company: 6 },
  ] as const;
  type CaseLabel = (typeof cases)[number]['label'];
  const perCase = new Map<CaseLabel, number[]>(cases.map((c) => [c.label, []]));
  const bpmTop = getBand('bpm').max;
  let steps = 0;

  for (const { x, y } of SIM_SEED_COORDS.slice(0, COST_WORLDS)) {
    const noiseMap = simNoiseMap(x, y);
    const worldKey = `${x}:${y}`;
    const baselines = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
    const robots = baselines.map((baseline, i) => {
      const compositionSeed = getUniformSeededVal(noiseMap, 'robot.compositionSeed', i, 0, 1);
      const robot = { ...baseline, compositionSeed, id: `cost-${i}`, name: `R${i}`, docking: 'active', activity: 'working' } as unknown as Robot;
      return { ...robot, melody: composeRobotMelody(robot, worldKey) } as Robot;
    });
    const rosters = new Map(cases.map((c) => [c.label, robots.map((r, i) => ({ ...r, companyId: i < c.company ? 'cost-co' : undefined }))]));
    for (const r of robots) registerMelody(r.id, r.melody, r);

    const runMeasures = (label: CaseLabel, from: number, count: number): number => {
      const roster = rosters.get(label)!;
      const robotOf = (id: string) => roster.find((r) => r.id === id);
      let took = 0;
      for (let measure = from; measure < from + count; measure++) {
        const seats = seatsAt(roster);
        const palette = CHORDS[measure % CHORDS.length];
        const start = performance.now();
        for (let step = 1; step <= 16; step++) {
          entriesForStep(robotOf, worldKey, bpmTop, { sixteenth: measure * 16 + step - 1, measure, step }, palette, seats, NO_PARTS, 0);
        }
        took += performance.now() - start;
      }
      return took;
    };

    for (const c of cases) runMeasures(c.label, 0, COST_WARMUP_MEASURES);
    for (let round = 0; round < COST_ROUNDS; round++) {
      for (const c of cases) {
        const ms = runMeasures(c.label, COST_WARMUP_MEASURES, COST_MEASURES);
        perCase.get(c.label)!.push((ms * 1000) / (COST_MEASURES * 16));
      }
    }
    steps += COST_MEASURES * 16;
    for (const r of robots) unregisterMelody(r.id);
  }

  // The median round of each case over every world's rounds, in µs a step.
  const medianOf = (label: CaseLabel) => median(perCase.get(label)!);
  const none = medianOf('no seats');
  // Chairs (second and third) and later leads (the fourth out sings the first lead's melody, through the same seated read).
  const seatedOf = { 'no seats': [0, 0], 'a company of three': [2, 0], 'a company of six': [4, 1] } as const;
  const out = [
    '',
    `## The cost of the seats (${COST_WORLDS} worlds, 12 robots registered, ${COST_MEASURES * 16} steps a case a round, ${COST_ROUNDS} rounds a world, ${steps} steps a case a round in all)`,
    '',
    '| Case | Chairs | Later leads | µs a step (median round) | Over no seats | A chair (over / chairs) | A seated member (over / chairs and later leads) | Bar (1.5 µs a chair) |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const c of cases) {
    const t = medianOf(c.label);
    const [chairs, later] = seatedOf[c.label];
    const over = t - none;
    const perChair = chairs === 0 ? '-' : `${(over / chairs).toFixed(2)} µs`;
    const perSeated = chairs === 0 ? '-' : `${(over / (chairs + later)).toFixed(2)} µs`;
    const bar = chairs === 0 ? '-' : over / chairs <= 1.5 ? 'met' : 'MISSED';
    out.push(`| ${c.label} | ${chairs} | ${later} | ${t.toFixed(2)} | ${chairs === 0 ? '-' : `${over.toFixed(2)} µs`} | ${perChair} | ${perSeated} | ${bar} |`);
  }
  out.push('', `(the rounds, µs a step: ${cases.map((c) => `${c.label} ${perCase.get(c.label)!.map((v) => v.toFixed(2)).join(' ')}`).join('; ')})`);
  console.log(out.join('\n'));
});
