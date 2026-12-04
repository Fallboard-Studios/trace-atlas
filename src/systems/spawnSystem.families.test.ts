// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Robot } from '../types/Robot';
import { DEFAULT_LOCALE, useLocaleStore } from '../stores/localeStore';
import { AudioEngine } from '../engine/AudioEngine';
import { ROBOT_SEND_FIELDS } from '../data/robotSends';
import { getSeededVal, getUniformSeededVal } from '../utils/getSeededVal';
import { SIM_SEED_COORDS, simNoiseMap } from './lifecycleSim';
import { getBand } from '../data/bands/loadingContext';
import { journeyAt, robotJourney } from '../engine/melodyJourney';
import { calmLimit, developMelody, eventSixteenths } from '../engine/melodyDevelopment';
import { founderBands } from '../data/bands/founder';
import { audibleDensityBand, currentMelodyBands, deriveMelodyFields } from './robotFieldDerivation';
import {
  founderIndices,
  generateCompanyMembership,
  generateRobotAudioBaseline,
  generateRobotRosterBaseline,
  spawnInitialCompanies,
  spawnInitialRoster,
  spawnRobot,
} from './spawnSystem';

// Every seeded draw stays real; the plain and even draws are spies so a test can read which dataIds a spawn drew.
vi.mock('../utils/getSeededVal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/getSeededVal')>();
  return { ...actual, getSeededVal: vi.fn(actual.getSeededVal), getUniformSeededVal: vi.fn(actual.getUniformSeededVal) };
});

// ========================================
// HELPERS
// ========================================

/** Runs `spawn` with the engine's voice and melody registration stubbed (jsdom has no audio graph to build them on);
 *  no draw is stubbed. */
function withEngineStubbed<T>(spawn: () => T): T {
  const engine = [
    vi.spyOn(AudioEngine, 'reserveVoice').mockReturnValue(true),
    vi.spyOn(AudioEngine, 'registerRobotMelody').mockImplementation(() => {}),
    vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {}),
    vi.spyOn(AudioEngine, 'updateRobotPan').mockImplementation(() => {}),
  ];
  try {
    return spawn();
  } finally {
    for (const spy of engine) spy.mockRestore();
  }
}

let worlds = 0;
/** A fresh locale at (x, y) under a new id (so its spawn count starts at 0), its roster spawned and nothing else: no
 *  companies and no deal, so the roster is spawnInitialRoster's own (the deal still derives a member from its own index
 *  until Task 6). */
function spawnWorld(x: number, y: number): { localeId: string; robots: Robot[] } {
  const localeId = `families-t5-${worlds++}`;
  useLocaleStore.setState((state) => ({
    locales: { ...state.locales, [localeId]: { ...DEFAULT_LOCALE, id: localeId, coordinates: { x, y }, robots: [], companies: [] } },
  }));
  withEngineStubbed(() => spawnInitialRoster(localeId));
  return { localeId, robots: useLocaleStore.getState().getLocaleById(localeId)!.robots };
}

/** What a member takes from its founder (spec §1.9, B5): the voice, the composition settings, the performance
 *  settings, the LFO links and the five sends; and its Volume (roadmap 99, after the five-axis review: the lead's lift
 *  reads voices, not Volume, so a seeded lead sits over its chairs only if a company shares one Volume). */
const INHERITED = [
  'audioAttributes', 'octaveRange', 'rhythmicDensity', 'rhythmicMotifLength', 'noteVariance', 'pitchRepeat',
  'dynamics', 'rests', 'accents', 'lfoLinks', ...ROBOT_SEND_FIELDS, 'masterVolume',
] as const satisfies readonly (keyof Robot)[];
const inheritedOf = (robot: Robot) => Object.fromEntries(INHERITED.map((field) => [field, robot[field]]));
/** A melody's rhythm: each event's onset and length (and its rest and accent stamps, which ride the same stream). */
const rhythmOf = (robot: Robot) => robot.melody.map((e) => ({ startStep: e.startStep, length: e.length, rest: e.rest, mark: e.mark }));
const notesOf = (robot: Robot) => robot.melody.map((e) => [e.noteIndex, e.octave]);

/** Member index -> founder index (the company's lowest index, B6) for one world's membership. */
function foundersOf(membership: number[][]): Map<number, number> {
  const founders = new Map<number, number>();
  for (const members of membership) {
    const founder = Math.min(...members);
    for (const member of members) if (member !== founder) founders.set(member, founder);
  }
  return founders;
}

// ========================================
// TESTS
// ========================================

// Company Families Task 5 (docs/tasks/COMPANY_FAMILIES.md; spec §1.9, §1.11; cases 6, 7 and the hand move of 9).
describe('a seeded company is a family at spawn (Company Families Task 5)', () => {
  afterEach(() => {
    vi.mocked(getSeededVal).mockClear();
    vi.mocked(getUniformSeededVal).mockClear();
  });

  // Case 6, over the 121 grid worlds, on spawnInitialRoster's output before any deal.
  describe('over the grid', () => {
    const GRID = SIM_SEED_COORDS.map(({ x, y }) => {
      const { robots } = spawnWorld(x, y);
      return { key: `${x}:${y}`, x, y, robots, founders: foundersOf(generateCompanyMembership(simNoiseMap(x, y))) };
    });
    const MEMBERS = GRID.flatMap(({ key, x, y, robots, founders }) =>
      [...founders].map(([member, founder]) => ({ key, x, y, member, founder, robot: robots[member], source: robots[founder] })),
    );

    it('every world spawns twelve robots, and the grid holds members to check (4 to 7 a world)', () => {
      for (const { key, robots, founders } of GRID) {
        expect(robots, key).toHaveLength(12);
        expect(founders.size, key).toBeGreaterThanOrEqual(4);
        expect(founders.size, key).toBeLessThanOrEqual(7);
      }
    });

    it('every member carries its founder\'s voice, composition and performance settings, LFO links, five sends and Volume', () => {
      for (const { key, member, founder, robot, source } of MEMBERS) {
        expect(inheritedOf(robot), `${key} robot ${member} from ${founder}`).toEqual(inheritedOf(source));
      }
    });

    it('every member plays its founder\'s onsets, lengths and stamps exactly', () => {
      for (const { key, member, founder, robot, source } of MEMBERS) {
        expect(rhythmOf(robot), `${key} robot ${member} from ${founder}`).toEqual(rhythmOf(source));
      }
    });

    it('a member\'s notes are its own: most members differ from their founder', () => {
      const differ = MEMBERS.filter(({ robot, source }) => JSON.stringify(notesOf(robot)) !== JSON.stringify(notesOf(source)));
      expect(differ.length / MEMBERS.length).toBeGreaterThan(0.5);
    });

    it('a member keeps its own id, name, colour, gem, composition seed and start', () => {
      for (const { key, x, y, member, founder, robot, source } of MEMBERS) {
        const noiseMap = simNoiseMap(x, y);
        expect(founder, `${key} robot ${member}`).toBeLessThan(member);
        expect(robot.id, `${key} robot ${member}`).not.toBe(source.id);
        expect(robot.compositionSeed, `${key} robot ${member}`).toBe(getUniformSeededVal(noiseMap, 'robot.compositionSeed', member));
      }
      // Across the grid the own draws really are their own, not the founder's by coincidence.
      for (const field of ['name', 'identityColor', 'gemSeed', 'compositionSeed'] as const) {
        expect(MEMBERS.some(({ robot, source }) => robot[field] !== source[field]), field).toBe(true);
      }
    });

    it('members carry lineage { founderIndex }; founders and freelancers carry none', () => {
      for (const { key, robots, founders } of GRID) {
        robots.forEach((robot, i) => {
          if (founders.has(i)) expect(robot.lineage, `${key} robot ${i}`).toEqual({ founderIndex: founders.get(i) });
          else expect(robot.lineage, `${key} robot ${i}`).toBeUndefined();
        });
      }
    });

    it('generateRobotRosterBaseline mirrors it: a member\'s baseline is its founder\'s, Volume included, with its own name', () => {
      for (const { key, x, y, robots, founders } of GRID) {
        const baselines = generateRobotRosterBaseline(simNoiseMap(x, y), 12);
        for (const [member, founder] of founders) {
          const { name, ...inherited } = baselines[member];
          const { name: _n, ...founderInherited } = baselines[founder];
          expect(inherited, `${key} robot ${member}`).toEqual(founderInherited);
          expect(name, `${key} robot ${member}`).toBe(robots[member].name);
          expect(inherited.masterVolume, `${key} robot ${member}`).toBe(robots[member].masterVolume);
        }
      }
    });
  });

  // Case 7: the copy roll and its two dataIds are retired, read by no spawn path (spied draws, not a source scan).
  describe('the copy roll is gone', () => {
    const drawnIds = () => [
      ...vi.mocked(getSeededVal).mock.calls.map((call) => call[1]),
      ...vi.mocked(getUniformSeededVal).mock.calls.map((call) => call[1]),
    ];

    it('spawnInitialRoster, spawnInitialCompanies, a lone spawnRobot and generateRobotRosterBaseline never draw robot.copyChance or robot.copySource', () => {
      const { localeId } = spawnWorld(40, 0);
      spawnInitialCompanies(localeId);
      withEngineStubbed(() => spawnRobot(localeId));
      generateRobotRosterBaseline(simNoiseMap(40, 0), 12);
      const ids = drawnIds();
      expect(ids).toContain('robot.compositionSeed'); // the spies do see spawn's draws
      expect(ids).not.toContain('robot.copyChance');
      expect(ids).not.toContain('robot.copySource');
    });

    it('a robot spawned alone, with no founder, is an original: no lineage, its own voice', () => {
      const { localeId, robots } = spawnWorld(40, 0);
      withEngineStubbed(() => spawnRobot(localeId));
      const lone = useLocaleStore.getState().getLocaleById(localeId)!.robots[12];
      expect(lone.lineage).toBeUndefined();
      for (const robot of robots) expect(lone.audioAttributes).not.toBe(robot.audioAttributes);
    });
  });

  // spawnRobot's founder option, on its own.
  describe('spawnRobot with a founder', () => {
    it('copies the founder from the store, sets the lineage, and draws the member\'s own fields at its own spawn count', () => {
      const localeId = `families-t5-${worlds++}`;
      useLocaleStore.setState((state) => ({
        locales: { ...state.locales, [localeId]: { ...DEFAULT_LOCALE, id: localeId, coordinates: { x: 80, y: -40 }, robots: [], companies: [] } },
      }));
      withEngineStubbed(() => {
        spawnRobot(localeId);
        spawnRobot(localeId);
        spawnRobot(localeId, { founderIndex: 1 });
      });
      const [, founder, member] = useLocaleStore.getState().getLocaleById(localeId)!.robots;
      expect(inheritedOf(member)).toEqual(inheritedOf(founder));
      expect(member.lineage).toEqual({ founderIndex: 1 });
      expect(member.compositionSeed).toBe(getUniformSeededVal(simNoiseMap(80, -40), 'robot.compositionSeed', 2));
    });

    it('a founder index with no robot behind it spawns an original', () => {
      const localeId = `families-t5-${worlds++}`;
      useLocaleStore.setState((state) => ({
        locales: { ...state.locales, [localeId]: { ...DEFAULT_LOCALE, id: localeId, coordinates: { x: 80, y: -40 }, robots: [], companies: [] } },
      }));
      withEngineStubbed(() => spawnRobot(localeId, { founderIndex: 5 }));
      const [robot] = useLocaleStore.getState().getLocaleById(localeId)!.robots;
      expect(robot.lineage).toBeUndefined();
    });
  });

  // docs/tasks/MELODY_JOURNEY.md Tasks 19 and 34 (spec §1.8, §1.9, success criterion 3): a family develops as a section.
  describe('the melody journey over the grid (roadmap 92 Tasks 19 and 34)', () => {
    const MEASURES = 100;
    const bpmTop = getBand('bpm').max;
    const WORLDS = SIM_SEED_COORDS.map(({ x, y }) => {
      const { localeId } = spawnWorld(x, y);
      spawnInitialCompanies(localeId);
      const { robots, companies } = useLocaleStore.getState().getLocaleById(localeId)!;
      return { key: `${x}:${y}`, x, y, robots, companies };
    });
    /** Each member's starts and lengths, measure by measure, as the engine plays them. */
    const rhythmByMeasure = (robot: Robot, worldKey: string) => {
      const journey = robotJourney(robot, worldKey, bpmTop);
      const bounds = { maxIntensity: journey.maxIntensity, maxTime: journey.maxTime, calmLimit: calmLimit(robot.melody) };
      return Array.from({ length: MEASURES }, (_, measure) =>
        developMelody(robot.melody, journeyAt(journey.key, bounds, measure).position, journey).map((e) => `${e.startStep}:${eventSixteenths(e)}`).join(' '),
      );
    };
    it('every robot of a seeded company, founder included, is on Company; every freelancer on Fleet', () => {
      for (const { key, robots, companies } of WORLDS) {
        const members = new Set(companies.flatMap((c) => c.robotIds));
        for (const robot of robots) expect(robot.journey, `${key} ${robot.id}`).toBe(members.has(robot.id) ? 'company' : 'fleet');
      }
    });

    it('a member\'s max intensity is its founder\'s', () => {
      let members = 0;
      for (const { key, robots } of WORLDS) {
        for (const robot of robots) {
          if (!robot.lineage) continue;
          members++;
          expect(robot.journeyMaxIntensity, `${key} ${robot.id}`).toBe(robots[robot.lineage.founderIndex].journeyMaxIntensity);
        }
      }
      expect(members).toBeGreaterThan(100); // precondition
    });

    it('a spawned roster equals its baseline in both settings', () => {
      for (const { key, x, y, robots } of WORLDS) {
        const baselines = generateRobotRosterBaseline(simNoiseMap(x, y), robots.length);
        expect(robots.map((r) => [r.journeyMaxIntensity, r.journey]), key).toEqual(baselines.map((b) => [b.journeyMaxIntensity, b.journey]));
      }
    });

    // Roadmap 99 Task 2: founders are always lit now (the founder band), so the share is the freelancers'.
    it('the share of freelancers that load above 0 is the band lit share, within five points', () => {
      const freelancers = WORLDS.flatMap(({ robots, companies }) => {
        const members = new Set(companies.flatMap((c) => c.robotIds));
        return robots.filter((r) => !members.has(r.id));
      });
      const lit = freelancers.filter((r) => r.journeyMaxIntensity! > 0).length / freelancers.length;
      const band = getBand('robot.journeyMaxIntensity');
      expect(lit).toBeGreaterThanOrEqual(band.lit - 0.05);
      expect(lit).toBeLessThanOrEqual(band.lit + 0.05);
    });

    it('the members of a company share one journey key and one seeded max intensity, and play the same starts and lengths at every measure of a 100-measure run', () => {
      let moved = 0;
      let home = 0;
      for (const { key, robots, companies } of WORLDS) {
        for (const company of companies) {
          const members = company.robotIds.map((id) => robots.find((r) => r.id === id)!);
          expect(new Set(members.map((r) => r.journeyMaxIntensity)).size, `${key} ${company.id} max intensity`).toBe(1);
          const journeys = members.map((robot) => robotJourney(robot, key, bpmTop));
          expect(new Set(journeys.map((j) => j.key)).size, `${key} ${company.id} key`).toBe(1);
          const [first, ...rest] = members.map((robot) => rhythmByMeasure(robot, key));
          for (const other of rest) expect(other, `${key} ${company.id}`).toEqual(first);
          if (first.some((rhythm) => rhythm !== first[0])) moved++;
          else home++;
        }
      }
      // Precondition: the run holds companies that move and companies at home. Since the founder band (roadmap 99 Task 2)
      // no seeded company has a max intensity of 0, so a company stays home only when its journey never leaves position 0
      // in the run: 2 over the grid (was over 10).
      expect(moved).toBeGreaterThan(50);
      expect(home).toBeGreaterThanOrEqual(1);
    });
  });

  // Case 9's second half (B15): a member moved by hand into another company keeps its lineage and its melody.
  it('a member moved by hand to another company keeps its lineage, and its melody does not change', () => {
    const { localeId } = spawnWorld(-200, 80); // three companies (Task 4's Results)
    spawnInitialCompanies(localeId);
    const { robots, companies } = useLocaleStore.getState().getLocaleById(localeId)!;
    expect(companies.length).toBe(3);
    const member = robots.find((r) => r.lineage !== undefined && r.companyId === companies[0].id)!;
    expect(member, 'a member of the first company').toBeDefined();

    useLocaleStore.getState().assignRobotToCompany(localeId, member.id, companies[1].id);

    const moved = useLocaleStore.getState().getLocaleById(localeId)!.robots.find((r) => r.id === member.id)!;
    expect(moved.companyId).toBe(companies[1].id);
    expect(moved.lineage).toEqual(member.lineage);
    expect(moved.melody).toBe(member.melody);
  });
});

// Roadmap 99 Task 2 (docs/tasks/COMPANY_MELODY.md; spec §1.7): a seeded founder draws its Melody fields from the founder
// band nested in the theme's, its members inherit them, a freelancer draws the theme's.
describe('the founder band at spawn (roadmap 99 Task 2)', () => {
  /** The five Melody fields a robot carries. */
  const melodyOf = (r: Pick<Robot, 'rhythmicDensity' | 'rhythmicMotifLength' | 'noteVariance' | 'pitchRepeat' | 'journeyMaxIntensity'>) => ({
    rhythmicDensity: r.rhythmicDensity,
    rhythmicMotifLength: r.rhythmicMotifLength,
    noteVariance: r.noteVariance,
    pitchRepeat: r.pitchRepeat,
    journeyMaxIntensity: r.journeyMaxIntensity,
  });

  const GRID = SIM_SEED_COORDS.map(({ x, y }) => {
    const { robots } = spawnWorld(x, y);
    const membership = generateCompanyMembership(simNoiseMap(x, y));
    const founders = new Set(membership.map((members) => Math.min(...members)));
    const members = new Set(membership.flat());
    return { key: `${x}:${y}`, x, y, robots, membership, founders, members };
  });
  const FOUNDERS = GRID.flatMap(({ key, x, y, robots, founders }) => [...founders].map((i) => ({ key, x, y, i, robot: robots[i] })));
  const FREELANCERS = GRID.flatMap(({ key, x, y, robots, members }) =>
    robots.flatMap((robot, i) => (members.has(i) ? [] : [{ key, x, y, i, robot }])),
  );

  it('founderIndices is each seeded company\'s lowest index, and nothing else', () => {
    for (const { key, x, y, membership, founders } of GRID) {
      expect(founderIndices(simNoiseMap(x, y), 12), key).toEqual(founders);
      expect(founderIndices(simNoiseMap(x, y), 12).size, key).toBe(membership.length);
    }
  });

  it('every seeded founder draws its Melody fields under the founder band, at its own index', () => {
    expect(FOUNDERS.length).toBeGreaterThan(200); // precondition: two or three companies a world
    for (const { key, x, y, i, robot } of FOUNDERS) {
      const expected = deriveMelodyFields(simNoiseMap(x, y), i, founderBands(currentMelodyBands()), robot.audioAttributes.adsr.attack);
      expect(melodyOf(robot), `${key} robot ${i}`).toEqual(expected);
    }
  });

  it('every founder and member is in the band: density at or over 40 or on the rail\'s cap, Note Variance off or at least 3, max intensity over 0, Pitch Repeat at most 40', () => {
    for (const { key, robots, members } of GRID) {
      for (const i of members) {
        const robot = robots[i];
        const cap = audibleDensityBand(currentMelodyBands()['robot.rhythmicDensity'], robot.audioAttributes.adsr.attack, currentMelodyBands().bpm).max;
        expect(robot.rhythmicDensity, `${key} robot ${i}`).toBeGreaterThanOrEqual(Math.round(Math.min(40, cap)));
        if (robot.noteVariance!.active) expect(robot.noteVariance!.value, `${key} robot ${i}`).toBeGreaterThanOrEqual(3);
        expect(robot.journeyMaxIntensity, `${key} robot ${i}`).toBeGreaterThan(0);
        expect(robot.pitchRepeat, `${key} robot ${i}`).toBeLessThanOrEqual(40);
      }
    }
  });

  it('every freelancer draws the theme\'s bands, unnarrowed: some sit under each floor over the grid', () => {
    for (const { key, x, y, i, robot } of FREELANCERS) {
      const expected = deriveMelodyFields(simNoiseMap(x, y), i, currentMelodyBands(), robot.audioAttributes.adsr.attack);
      expect(melodyOf(robot), `${key} robot ${i}`).toEqual(expected);
    }
    expect(FREELANCERS.some(({ robot }) => robot.rhythmicDensity! < 40)).toBe(true);
    expect(FREELANCERS.some(({ robot }) => robot.noteVariance!.active && robot.noteVariance!.value < 3)).toBe(true);
    expect(FREELANCERS.some(({ robot }) => robot.journeyMaxIntensity === 0)).toBe(true);
    expect(FREELANCERS.some(({ robot }) => robot.pitchRepeat! > 40)).toBe(true);
  });

  it('the band moves only the four fields: Motif Length is what the theme draws at the founder\'s index', () => {
    for (const { key, x, y, i, robot } of FOUNDERS) {
      const plain = deriveMelodyFields(simNoiseMap(x, y), i, currentMelodyBands(), robot.audioAttributes.adsr.attack);
      expect(robot.rhythmicMotifLength, `${key} robot ${i}`).toEqual(plain.rhythmicMotifLength);
    }
  });

  it('generateRobotRosterBaseline mirrors spawnInitialRoster: every robot\'s Melody fields equal its baseline\'s', () => {
    for (const { key, x, y, robots } of GRID) {
      const baselines = generateRobotRosterBaseline(simNoiseMap(x, y), robots.length);
      robots.forEach((robot, i) => expect(melodyOf(robot), `${key} robot ${i}`).toEqual(melodyOf(baselines[i])));
    }
  });

  it('a lone spawnRobot with no options is not narrowed; with founder: true it is', () => {
    const { localeId } = spawnWorld(40, 0);
    withEngineStubbed(() => {
      spawnRobot(localeId);
      spawnRobot(localeId, { founder: true });
    });
    const robots = useLocaleStore.getState().getLocaleById(localeId)!.robots;
    const noiseMap = simNoiseMap(40, 0);
    const [lone, founder] = [robots[12], robots[13]];
    expect(melodyOf(lone)).toEqual(deriveMelodyFields(noiseMap, 12, currentMelodyBands(), lone.audioAttributes.adsr.attack));
    expect(melodyOf(founder)).toEqual(deriveMelodyFields(noiseMap, 13, founderBands(currentMelodyBands()), founder.audioAttributes.adsr.attack));
    expect(lone.lineage).toBeUndefined();
    expect(founder.lineage).toBeUndefined();
  });

  it('generateRobotAudioBaseline narrows with its founder flag and not without it', () => {
    const noiseMap = simNoiseMap(40, 0);
    for (let i = 0; i < 12; i++) {
      const plain = generateRobotAudioBaseline(noiseMap, i, []);
      const founder = generateRobotAudioBaseline(noiseMap, i, [], true);
      expect(melodyOf(plain), `index ${i}`).toEqual(deriveMelodyFields(noiseMap, i, currentMelodyBands(), plain.audioAttributes.adsr.attack));
      expect(melodyOf(founder), `index ${i}`).toEqual(deriveMelodyFields(noiseMap, i, founderBands(currentMelodyBands()), founder.audioAttributes.adsr.attack));
      const { rhythmicDensity: _a, noteVariance: _b, journeyMaxIntensity: _c, pitchRepeat: _g, ...plainRest } = plain;
      const { rhythmicDensity: _d, noteVariance: _e, journeyMaxIntensity: _f, pitchRepeat: _h, ...founderRest } = founder;
      expect(founderRest, `index ${i}: nothing else moves`).toEqual(plainRest);
    }
  });
});
