// ========================================
// IMPORTS
// ========================================
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  diffWorldAgainstSeed,
  fillWorldFromSeed,
  generateWorldSeedBaseline,
  type WorldIdentity,
} from './seedBaseline';
import * as globalAudioSeed from './globalAudioSeed';
import { generateAttenuationStyleBpm } from './bpmSeed';
import { quantizeGlobalAudioForCapture, roundLfoBankForCapture } from './sessionCapture';
import { roundToDecimals } from './math';
import { evictAttenuationStyleNoiseMap, getAttenuationStyleNoiseMap } from './noiseMaps';
import {
  EDITED_USER_COMPANY,
  FIXTURE_COORDINATES,
  fullyEditedWorld,
  untouchedWorld,
} from '../testUtils/worldLinkFixtures';
import { GLOBAL_LFO_TARGET_IDS, LFO_LANE_IDS } from '../types/lfo';
import type { SessionPayload } from '../types/session';
import { getBand } from '../data/bands/loadingContext';
import { DEFAULT_LOADING, useLoadingStore } from '../stores/loadingStore';

// ========================================
// MOCKS
// ========================================

// band-table T23 (docs/specs/OFF_SCREEN.md assumptions 10 and 15): the world baseline regenerates inside the identity's
// own bands. Every real column is {} until the listen (plan Task 34), so Calm moves the LPF cutoff (a plain field, no
// ripple) and Bold moves bpm, over the spread originals.
vi.mock('../data/bands/themes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/bands/themes')>();
  return {
    ...actual,
    THEMES: { ...actual.THEMES, float: { 'filterLPF.frequency': { min: 500, max: 600 } }, anchor: { bpm: { min: 150, max: 160 } } },
  };
});

// ========================================
// FIXTURES
// ========================================

const NAME = 'n40dh8p8';
const SCRATCH_ID = '__world-link__';

/** The seed identity of a Classic world: what every world was before the themes. */
const classicWorld = (name: string) => ({ attenuationStyleName: name, theme: 'classic', aspects: {} }) as const;
const CALM: WorldIdentity = { attenuationStyleName: NAME, coordinates: FIXTURE_COORDINATES, theme: 'float', aspects: {} };
const BOLD: WorldIdentity = { attenuationStyleName: NAME, coordinates: FIXTURE_COORDINATES, theme: 'anchor', aspects: {} };

/** The eight generators called directly, under an id of the test's own choosing, with the rig and the lanes through
 *  the capture step a save applies (sessionCapture.ts). */
function directBaseline(id: string, name: string) {
  return {
    globalAudio: quantizeGlobalAudioForCapture(
      globalAudioSeed.generateGlobalAudioSettings(id, name)
    ),
    lfoBank: roundLfoBankForCapture(globalAudioSeed.generateLfoBankSettings(id, name)),
    globalLfoLinks: globalAudioSeed.generateGlobalLfoLinks(id, name),
    bpm: generateAttenuationStyleBpm(id, name),
    swellFrequency: globalAudioSeed.generateSwellFrequency(id, name),
    swellDuration: globalAudioSeed.generateSwellDuration(id, name),
    humanize: globalAudioSeed.generateHumanize(id, name),
    tuneAmount: globalAudioSeed.generateTuneAmount(id, name),
    pingVarianceAutomation: globalAudioSeed.generatePingVarianceAutomation(id, name),
  };
}

/** One sample off the map the cache holds for `id`, built under `name` only if `id` is not cached. */
function firstSample(id: string, name: string): number {
  return getAttenuationStyleNoiseMap(id, name)(0.37, 0.61);
}

// ========================================
// TEST SUITE
// ========================================

describe('generateWorldSeedBaseline', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    for (const id of [SCRATCH_ID, 'any-id', 'ref-n40', 'ref-other'])
      evictAttenuationStyleNoiseMap(id);
  });

  it('equals the eight generators called directly with any id and the same name, as a save captures them, field for field', () => {
    const baseline = generateWorldSeedBaseline(classicWorld(NAME));
    expect(baseline).toEqual(directBaseline('any-id', NAME));
    expect(Object.keys(baseline).sort()).toEqual(
      [
        'bpm',
        'globalAudio',
        'globalLfoLinks',
        'humanize',
        'lfoBank',
        'pingVarianceAutomation',
        'swellDuration',
        'swellFrequency',
        'tuneAmount',
      ].sort()
    );
  });

  it('returns an equal value on a second consecutive call', () => {
    expect(generateWorldSeedBaseline(classicWorld(NAME))).toEqual(generateWorldSeedBaseline(classicWorld(NAME)));
  });

  it('reads the exact name: a different name gives a different baseline', () => {
    expect(generateWorldSeedBaseline(classicWorld('Pelagos 7!'))).toEqual(directBaseline('any-id', 'Pelagos 7!'));
    expect(generateWorldSeedBaseline(classicWorld('Pelagos 7!'))).not.toEqual(generateWorldSeedBaseline(classicWorld(NAME)));
  });

  it('leaves compressorBeforeDelay at whatever the generator returns (false)', () => {
    expect(generateWorldSeedBaseline(classicWorld(NAME)).globalAudio.compressorBeforeDelay).toBe(false);
  });

  it('evicts its scratch noise map: the scratch id builds a fresh map for another name afterwards', () => {
    generateWorldSeedBaseline(classicWorld(NAME));
    const underScratch = firstSample(SCRATCH_ID, 'OTHER');
    expect(underScratch).not.toBe(firstSample('ref-n40', NAME));
    expect(underScratch).toBe(firstSample('ref-other', 'OTHER'));
  });

  it('still evicts the scratch map when a generator throws', () => {
    vi.spyOn(globalAudioSeed, 'generateHumanize').mockImplementationOnce(() => {
      throw new Error('generator failed');
    });
    expect(() => generateWorldSeedBaseline(classicWorld(NAME))).toThrow('generator failed');
    expect(firstSample(SCRATCH_ID, 'OTHER')).toBe(firstSample('ref-other', 'OTHER'));
  });
});

describe('diffWorldAgainstSeed / fillWorldFromSeed', () => {
  const identity: WorldIdentity = { attenuationStyleName: NAME, coordinates: FIXTURE_COORDINATES, theme: 'classic', aspects: {} };
  const baseline = generateWorldSeedBaseline(classicWorld(NAME));

  it('fixture precondition: the seed puts a sync on lane b and the Delay, none on lane c', () => {
    expect(baseline.lfoBank.b.sync).toBeDefined();
    expect(baseline.globalAudio.delay.sync).toBeDefined();
    expect('sync' in baseline.lfoBank.c).toBe(false);
  });

  it('fills an empty diff to the untouched world, and that world diffs back to {}', () => {
    const filled = fillWorldFromSeed(identity, {}, baseline);
    expect(filled).toEqual(untouchedWorld());
    expect(diffWorldAgainstSeed(filled, baseline)).toEqual({});
    expect(Object.keys(diffWorldAgainstSeed(filled, baseline))).toEqual([]);
  });

  it('fills the identity exactly and stamps version 3 and the identity\'s theme and aspects', () => {
    const filled = fillWorldFromSeed(
      { attenuationStyleName: ' Pelagos 7! ', coordinates: { x: -3, y: 0 }, theme: 'anchor', aspects: { melody: ['hypnotic'] } },
      {},
      baseline
    );
    expect(filled.version).toBe(3);
    expect(filled.attenuationStyleName).toBe(' Pelagos 7! ');
    expect(filled.coordinates).toEqual({ x: -3, y: 0 });
    expect(filled.theme).toBe('anchor');
    expect(filled.aspects).toStrictEqual({ melody: ['hypnotic'] });
  });

  it('a delay.feedback change carries the whole delay block and nothing else', () => {
    const p = untouchedWorld();
    p.globalAudio.delay = { ...p.globalAudio.delay, feedback: p.globalAudio.delay.feedback + 0.3 };
    const diff = diffWorldAgainstSeed(p, baseline);
    expect(Object.keys(diff)).toEqual(['globalAudio']);
    expect(Object.keys(diff.globalAudio!)).toEqual(['delay']);
    expect(diff.globalAudio!.delay).toEqual(p.globalAudio.delay);
    expect(diff.globalAudio!.delay!.sync).toEqual(baseline.globalAudio.delay.sync);
  });

  it('a lane that lost its seeded sync travels whole, and fills back without a sync key', () => {
    const p = untouchedWorld();
    const { sync: _sync, ...free } = p.lfoBank!.b;
    p.lfoBank!.b = free;
    const diff = diffWorldAgainstSeed(p, baseline);
    expect(Object.keys(diff)).toEqual(['lfoBank']);
    expect(Object.keys(diff.lfoBank!)).toEqual(['b']);
    expect(diff.lfoBank!.b).toEqual(free);
    const filled = fillWorldFromSeed(identity, diff, baseline);
    expect('sync' in filled.lfoBank!.b).toBe(false);
    expect(filled).toEqual(p);
  });

  it('a Delay block that lost its seeded sync fills back without one (no deep merge inside a block)', () => {
    const p = untouchedWorld();
    const { sync: _sync, ...free } = p.globalAudio.delay;
    p.globalAudio.delay = free;
    const filled = fillWorldFromSeed(identity, diffWorldAgainstSeed(p, baseline), baseline);
    expect('sync' in filled.globalAudio.delay).toBe(false);
    expect(filled).toEqual(p);
  });

  it('compressorBeforeDelay: true travels as that one key', () => {
    const p = untouchedWorld();
    p.globalAudio.compressorBeforeDelay = true;
    const diff = diffWorldAgainstSeed(p, baseline);
    expect(diff).toEqual({ globalAudio: { compressorBeforeDelay: true } });
  });

  it('one changed global link travels whole, keyed by its target', () => {
    const p = untouchedWorld();
    p.globalLfoLinks!['eq3.low'] = { lane: 'c', depth: 40 };
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({
      globalLfoLinks: { 'eq3.low': { lane: 'c', depth: 40 } },
    });
  });

  it('bpm equal to the seed is absent, and bpm + 1 is present', () => {
    const p = untouchedWorld();
    expect('bpm' in diffWorldAgainstSeed(p, baseline)).toBe(false);
    p.bpm = baseline.bpm + 1;
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({ bpm: baseline.bpm + 1 });
  });

  it('a swellFrequency carried forward from another style is a diff', () => {
    const other = generateWorldSeedBaseline(classicWorld('Pelagos 7!'));
    expect(other.swellFrequency).not.toBe(baseline.swellFrequency);
    const p = untouchedWorld();
    p.swellFrequency = other.swellFrequency;
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({ swellFrequency: other.swellFrequency });
  });

  it('each pacing scalar is compared on its own', () => {
    const p = untouchedWorld();
    p.humanize = baseline.humanize + 2;
    p.pingVarianceAutomation = baseline.pingVarianceAutomation === 0.9 ? 0.1 : 0.9;
    p.swellDuration = baseline.swellDuration + 3;
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({
      humanize: p.humanize,
      pingVarianceAutomation: p.pingVarianceAutomation,
      swellDuration: p.swellDuration,
    });
  });

  // The world tune's dial (docs/specs/WORLD_MELODY.md §1.15; roadmap 95 Task 31): on the link only when it differs
  // from the draw of the world's name.
  it('the tune dial: equal to the name seed it is absent, a step off it is present, and the fill gives back the diff value, else the seed', () => {
    const p = untouchedWorld();
    expect(p.tuneAmount).toBe(baseline.tuneAmount);
    expect(Number.isInteger(baseline.tuneAmount)).toBe(true);
    expect('tuneAmount' in diffWorldAgainstSeed(p, baseline)).toBe(false);
    expect(fillWorldFromSeed(identity, {}, baseline).tuneAmount).toBe(baseline.tuneAmount);

    p.tuneAmount = baseline.tuneAmount + 1;
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({ tuneAmount: baseline.tuneAmount + 1 });
    expect(fillWorldFromSeed(identity, diffWorldAgainstSeed(p, baseline), baseline)).toEqual(p);
  });

  it('the tune dial at 0, the tune turned off, is a value: it is carried, and filled back as 0, not as the seed', () => {
    const p = untouchedWorld();
    p.tuneAmount = 0;
    expect(baseline.tuneAmount).toBeGreaterThan(0);
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({ tuneAmount: 0 });
    expect(fillWorldFromSeed(identity, { tuneAmount: 0 }, baseline).tuneAmount).toBe(0);
  });

  // Review follow-up (2026-10-26): every case above moves a fractional scalar across a whole number (0.9 <-> 0.1), so a
  // comparison made after rounding to whole numbers would still pass them. One slider step (1 %) must count.
  it('a pacing scalar one slider step off its seed is a diff (ping variance by 0.01)', () => {
    const p = untouchedWorld();
    const seeded = baseline.pingVarianceAutomation;
    p.pingVarianceAutomation =
      seeded >= 0.5 ? roundToDecimals(seeded - 0.01, 2) : roundToDecimals(seeded + 0.01, 2);
    expect(Math.round(p.pingVarianceAutomation)).toBe(Math.round(seeded)); // precondition: same whole number
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({
      pingVarianceAutomation: p.pingVarianceAutomation,
    });
    expect(fillWorldFromSeed(identity, diffWorldAgainstSeed(p, baseline), baseline)).toEqual(p);
  });

  // Review follow-up (2026-10-26): an old or hand-edited save can hold an LFO Bank with a lane missing, and a saved row's
  // Share sends it here as stored. The missing lane is no edit: it must write no key, not `c: undefined`.
  it('a payload missing one LFO lane writes no key for it, beside a lane that did change', () => {
    const p: SessionPayload = untouchedWorld();
    const laneB = { ...p.lfoBank!.b, rate: 0 };
    p.lfoBank = { ...p.lfoBank!, b: laneB };
    delete (p.lfoBank as Partial<NonNullable<SessionPayload['lfoBank']>>).c;
    const diff = diffWorldAgainstSeed(p, baseline);
    expect(diff).toEqual({ lfoBank: { b: laneB } });
    expect(Object.keys(diff.lfoBank!)).toEqual(['b']);
  });

  it('a pacing scalar or record the payload lacks writes no key (never an undefined value)', () => {
    const p: SessionPayload = untouchedWorld();
    p.globalAudio.reverb = { ...p.globalAudio.reverb, decay: p.globalAudio.reverb.decay + 1 };
    delete p.bpm;
    delete p.humanize;
    delete p.tuneAmount;
    delete p.lfoBank;
    delete p.globalLfoLinks;
    const diff = diffWorldAgainstSeed(p, baseline);
    expect(Object.keys(diff)).toEqual(['globalAudio']);
    expect(Object.keys(diff.globalAudio!)).toEqual(['reverb']);
  });

  it('copies a robot override map with one entry, and writes no key for empty robots or companies', () => {
    const p = untouchedWorld();
    p.robotOverrides = { 'robot-3': { pan: -0.4 } };
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({
      robotOverrides: { 'robot-3': { pan: -0.4 } },
    });
    expect(Object.keys(diffWorldAgainstSeed(untouchedWorld(), baseline))).toEqual([]);
  });

  it('copies company diffs and user companies when present', () => {
    const p = untouchedWorld();
    p.companyDiffs = { 'company-2': { name: 'Night Shift' } };
    p.userCreatedCompanies = [EDITED_USER_COMPANY];
    expect(diffWorldAgainstSeed(p, baseline)).toEqual({
      companyDiffs: { 'company-2': { name: 'Night Shift' } },
      userCreatedCompanies: [EDITED_USER_COMPANY],
    });
  });

  it('fills only the blocks, lanes and targets a diff carries; the rest stay the seed', () => {
    const reverb = { ...baseline.globalAudio.reverb, decay: 9 };
    const laneB = { ...baseline.lfoBank.b, rate: 0 };
    const filled = fillWorldFromSeed(
      identity,
      { globalAudio: { reverb }, lfoBank: { b: laneB } },
      baseline
    );
    expect(filled.globalAudio).toEqual({ ...baseline.globalAudio, reverb });
    expect(filled.lfoBank).toEqual({ ...baseline.lfoBank, b: laneB });
    expect(filled.globalLfoLinks).toEqual(baseline.globalLfoLinks);
    expect(filled.bpm).toBe(baseline.bpm);
    expect(filled.robotOverrides).toEqual({});
    expect(filled.companyDiffs).toEqual({});
    expect(filled.userCreatedCompanies).toEqual([]);
  });

  describe('the fully edited world', () => {
    const edited = fullyEditedWorld();
    const diff = diffWorldAgainstSeed(edited, baseline);

    it('carries every Audio Rig key, every lane, the two moved targets and every scalar', () => {
      expect(Object.keys(diff).sort()).toEqual(
        [
          'bpm',
          'companyDiffs',
          'globalAudio',
          'globalLfoLinks',
          'humanize',
          'lfoBank',
          'pingVarianceAutomation',
          'robotOverrides',
          'swellDuration',
          'swellFrequency',
          'tuneAmount',
          'userCreatedCompanies',
        ].sort()
      );
      expect(Object.keys(diff.globalAudio!).sort()).toEqual(
        Object.keys(baseline.globalAudio).sort()
      );
      expect(Object.keys(diff.lfoBank!).sort()).toEqual([...LFO_LANE_IDS].sort());
      expect(Object.keys(diff.globalLfoLinks!).sort()).toEqual(['eq3.low', 'hpf.Q']);
      expect(Object.keys(diff.robotOverrides!)).toHaveLength(12);
    });

    it('round-trips: the fill of its diff deep-equals it', () => {
      expect(fillWorldFromSeed(identity, diff, baseline)).toEqual(edited);
    });

    it('never writes a key with an undefined value at any level it owns', () => {
      for (const value of Object.values(diff)) expect(value).not.toBeUndefined();
      for (const value of Object.values(diff.globalAudio!)) expect(value).not.toBeUndefined();
      for (const value of Object.values(diff.lfoBank!)) expect(value).not.toBeUndefined();
      for (const target of GLOBAL_LFO_TARGET_IDS) {
        if (target in diff.globalLfoLinks!) expect(diff.globalLfoLinks![target]).toBeDefined();
      }
    });
  });
});

// ========================================
// THE IDENTITY'S BANDS (band-table T23)
// ========================================

describe('generateWorldSeedBaseline under the identity\'s theme (band-table T23, spec assumptions 10 and 15)', () => {
  const CLASSIC_WORLD: WorldIdentity = { ...classicWorld(NAME), coordinates: FIXTURE_COORDINATES };

  afterEach(() => {
    useLoadingStore.getState().setLoading(DEFAULT_LOADING);
    evictAttenuationStyleNoiseMap(SCRATCH_ID);
  });

  it('a Calm baseline differs from Classic\'s exactly at the band Calm moves: the LPF cutoff lands in 500-600 Hz, every other field is equal', () => {
    const classic = generateWorldSeedBaseline(classicWorld(NAME));
    const calm = generateWorldSeedBaseline(CALM);
    expect(calm.globalAudio.filterLPF.frequency).toBeGreaterThanOrEqual(500);
    expect(calm.globalAudio.filterLPF.frequency).toBeLessThanOrEqual(600);
    expect(classic.globalAudio.filterLPF.frequency).toBeGreaterThanOrEqual(2000);
    expect({ ...calm, globalAudio: { ...calm.globalAudio, filterLPF: classic.globalAudio.filterLPF } }).toEqual(classic);
  });

  it('a Bold baseline draws its tempo from Bold\'s band, where Classic\'s is at most 100', () => {
    expect(generateWorldSeedBaseline(BOLD).bpm).toBeGreaterThanOrEqual(150);
    expect(generateWorldSeedBaseline(classicWorld(NAME)).bpm).toBeLessThanOrEqual(100);
  });

  it('aspects never enter the world baseline: a Calm world with Melody picks has the Calm baseline', () => {
    expect(generateWorldSeedBaseline({ ...CALM, aspects: { melody: ['hypnotic', 'wandering'] } })).toEqual(generateWorldSeedBaseline(CALM));
  });

  it('restores the loaded world\'s bands afterwards: with Bold loaded, generating a Calm baseline leaves the context on Bold', () => {
    useLoadingStore.getState().setLoading({ theme: 'anchor', aspects: {} });
    generateWorldSeedBaseline(CALM);
    expect(getBand('bpm')).toStrictEqual({ min: 150, max: 160 });
    expect(getBand('filterLPF.frequency')).toStrictEqual({ min: 2000, max: 20000 });
  });

  it('an untweaked Calm payload diffs to {} against its own baseline, and against Classic\'s only at the LPF block', () => {
    const calmBaseline = generateWorldSeedBaseline(CALM);
    const payload = fillWorldFromSeed(CALM, {}, calmBaseline);
    expect(diffWorldAgainstSeed(payload, calmBaseline)).toEqual({});
    const againstClassic = diffWorldAgainstSeed(payload, generateWorldSeedBaseline(classicWorld(NAME)));
    expect(Object.keys(againstClassic)).toEqual(['globalAudio']);
    expect(Object.keys(againstClassic.globalAudio!)).toEqual(['filterLPF']);
  });

  it('fillWorldFromSeed writes the identity\'s theme and aspects, so a payload names its loading; Classic writes classic and {}', () => {
    const calm = fillWorldFromSeed({ ...CALM, aspects: { melody: ['hypnotic', 'wandering'] } }, {}, generateWorldSeedBaseline(CALM));
    expect(calm.version).toBe(3);
    expect(calm.theme).toBe('float');
    expect(calm.aspects).toStrictEqual({ melody: ['hypnotic', 'wandering'] });
    const classic = fillWorldFromSeed(CLASSIC_WORLD, {}, generateWorldSeedBaseline(CLASSIC_WORLD));
    expect(classic.theme).toBe('classic');
    expect(classic.aspects).toStrictEqual({});
  });
});
