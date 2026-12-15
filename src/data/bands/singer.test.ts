// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi, afterEach } from 'vitest';
import { CLASSIC } from './classic';
import { resolveBands } from './resolveBands';
import { ASPECT_FAMILIES } from './aspects';
import { THEME_IDS, THEMES } from './themes';
import type { BandTable, PickBand, RangeBand, SendBand } from './bandKeys';
import type { OctaveRegisterId } from '../octaveRegisters';
import { holdFor } from '../../engine/songForm';
import { singerAttackCap, singerBands, type SingerDrawBands } from './singer';

// ========================================
// FIXTURES
// ========================================

/** The tune's shortest note is two slots, a slot a sixteenth of a chord: 0.375 s is two of them at 0.1875 s. */
const CLASSIC_CAP = 0.375;

/** The three keys a singer narrows, picked out of a whole table. */
function singerKeys(table: BandTable): SingerDrawBands {
  return {
    'robot.attack': table['robot.attack'],
    'robot.shapedAttack': table['robot.shapedAttack'],
    'robot.octaveRegister': table['robot.octaveRegister'],
  };
}

/** A register pick with every weight given. */
function pick(bass: number, low: number, mid: number, high: number, treble: number): PickBand<OctaveRegisterId> {
  return { weights: { bass, low, mid, high, treble } };
}

/** The Envelope an aspect pick gives under Classic, as the loading context resolves it. */
function envelopeOf(option: keyof typeof ASPECT_FAMILIES.envelope.options): BandTable {
  return resolveBands('classic', { envelope: option });
}

/**
 * The cap read the long way, from the song form's own `holdFor`: the shortest slot (15 s of a bar at one BPM, times
 * the hold, over the tempo) anywhere in the band, found by walking it, and just under each edge the walk could miss,
 * times the tune's shortest note, two slots. Independent of singerAttackCap's own arithmetic.
 */
function capByWalking(band: RangeBand): number {
  const samples: number[] = [band.max];
  for (let bpm = band.min; bpm < band.max; bpm += 0.01) samples.push(bpm);
  for (const edge of [80, 160]) if (band.min < edge && edge <= band.max) samples.push(edge - 1e-9);
  let shortest = Infinity;
  for (const bpm of samples) shortest = Math.min(shortest, (15 * holdFor(bpm)) / bpm);
  return 2 * shortest;
}

// ========================================
// TESTS
// ========================================

describe('singerAttackCap (docs/specs/THE_SINGER.md §1.9): two of the tune slots at the band shortest slot', () => {
  it('is 0.375 s for 40 to 100 BPM, which crosses 80 (Classic)', () => {
    expect(singerAttackCap({ min: 40, max: 100 })).toBe(CLASSIC_CAP);
    expect(singerAttackCap(CLASSIC.bpm)).toBe(CLASSIC_CAP);
  });

  it('is 0.375 s for a band that crosses 160', () => {
    expect(singerAttackCap({ min: 100, max: 200 })).toBe(CLASSIC_CAP);
  });

  it('is two slots at the top of a band that crosses neither edge: 0.667 s for 25 to 45, 0.429 s for 110 to 140', () => {
    expect(singerAttackCap({ min: 25, max: 45 })).toBeCloseTo(2 / 3, 6);
    expect(singerAttackCap({ min: 110, max: 140 })).toBeCloseTo(3 / 7, 6);
  });

  it('a band that starts on 80 does not cross it: 80 to 100 is 0.6 s', () => {
    expect(singerAttackCap({ min: 80, max: 100 })).toBeCloseTo(0.6, 9);
  });

  it('a band that ends on an edge crosses it: 60 to 80 and 120 to 160 are 0.375 s', () => {
    expect(singerAttackCap({ min: 60, max: 80 })).toBe(CLASSIC_CAP);
    expect(singerAttackCap({ min: 120, max: 160 })).toBe(CLASSIC_CAP);
  });

  it('a one-tempo band is its own tempo, on the edge too: 50 is 0.6 s, 80 and 160 are 0.75 s', () => {
    expect(singerAttackCap({ min: 50, max: 50 })).toBeCloseTo(0.6, 9);
    expect(singerAttackCap({ min: 80, max: 80 })).toBe(0.75);
    expect(singerAttackCap({ min: 160, max: 160 })).toBe(0.75);
  });

  it('a band wholly over 160 is two slots at its top: 160 to 200 is 0.6 s', () => {
    expect(singerAttackCap({ min: 160, max: 200 })).toBeCloseTo(0.6, 9);
  });

  it('a band wide enough to cross both edges is the shorter crossing: 40 to 300 is 0.375 s', () => {
    expect(singerAttackCap({ min: 40, max: 300 })).toBe(CLASSIC_CAP);
  });

  it('agrees with the song form hold, read by walking the band, for every theme tempo and a grid of bands', () => {
    const bands: RangeBand[] = THEME_IDS.map((id) => resolveBands(id, {}).bpm);
    for (let min = 20; min <= 200; min += 10) for (const width of [0, 5, 20, 45, 120]) bands.push({ min, max: min + width });
    for (const band of bands) expect(singerAttackCap(band), `${band.min} to ${band.max}`).toBeCloseTo(capByWalking(band), 6);
  });

  it('is never longer than the cap of any tempo inside the band (a singer reaches its peak at every tempo it can have)', () => {
    for (const band of [{ min: 40, max: 100 }, { min: 25, max: 45 }, { min: 110, max: 140 }, { min: 70, max: 170 }]) {
      const cap = singerAttackCap(band);
      for (let bpm = band.min; bpm <= band.max; bpm += 0.5) expect(cap, `${bpm} BPM`).toBeLessThanOrEqual((2 * 15 * holdFor(bpm)) / bpm + 1e-9);
    }
  });
});

describe('singerAttackCap — the hold edges are the constants', () => {
  afterEach(() => {
    vi.doUnmock('../../constants');
    vi.resetModules();
  });

  it('a moved edge moves the cap: edges at 60 and 120 make 40 to 100 BPM 0.5 s', async () => {
    vi.resetModules();
    vi.doMock('../../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../../constants')>()),
      HOLD_SLOW_BELOW_BPM: 60,
      HOLD_FAST_FROM_BPM: 120,
    }));
    const moved = await import('./singer');
    expect(moved.singerAttackCap({ min: 40, max: 100 })).toBeCloseTo(0.5, 9); // 15 / 60 a slot just under 60, doubled
    expect(moved.singerAttackCap({ min: 60, max: 100 })).toBeCloseTo(0.6, 9); // 60 is 2 bars now: 30 / 100, doubled
  });
});

describe('singerBands — the attack held under the cap (spec §1.9)', () => {
  const classic = singerKeys(CLASSIC);

  it('an attack band under the cap is the same object (Plucked, 0.015 to 0.03 s)', () => {
    const plucked = singerKeys(envelopeOf('plucked'));
    expect(singerBands(plucked, CLASSIC.bpm)['robot.attack']).toBe(plucked['robot.attack']);
  });

  it('a band whose top is the cap is under it, and the same object', () => {
    const table = { ...classic, 'robot.attack': { min: 0.1, max: CLASSIC_CAP } };
    expect(singerBands(table, CLASSIC.bpm)['robot.attack']).toBe(table['robot.attack']);
  });

  it('a band across the cap keeps its bottom and takes the cap as its top (Classic 0.015 to 2 s)', () => {
    expect(singerBands(classic, CLASSIC.bpm)['robot.attack']).toStrictEqual({ min: CLASSIC['robot.attack'].min, max: CLASSIC_CAP });
  });

  it('a Swelling singer draws 0.3 to 0.375 s', () => {
    expect(singerBands(singerKeys(envelopeOf('swelling')), CLASSIC.bpm)['robot.attack']).toStrictEqual({ min: 0.3, max: CLASSIC_CAP });
  });

  it('a band over the cap collapses onto it, the singer winning (Bowed, 0.4 to 1.2 s, is 0.375 s)', () => {
    expect(singerBands(singerKeys(envelopeOf('bowed')), CLASSIC.bpm)['robot.attack']).toStrictEqual({ min: CLASSIC_CAP, max: CLASSIC_CAP });
  });

  it('a band that starts on the cap is one value, the cap', () => {
    const table = { ...classic, 'robot.attack': { min: CLASSIC_CAP, max: 1.2 } };
    expect(singerBands(table, CLASSIC.bpm)['robot.attack']).toStrictEqual({ min: CLASSIC_CAP, max: CLASSIC_CAP });
  });

  it('a lit band is held the same, its share kept: a Swelling shaped attack is 0.3 to 0.375 s at 0.4', () => {
    const swelling = singerBands(singerKeys(envelopeOf('swelling')), CLASSIC.bpm)['robot.shapedAttack'];
    expect(swelling).toStrictEqual({ min: 0.3, max: CLASSIC_CAP, lit: 0.4 });
    const bowed = singerBands(singerKeys(envelopeOf('bowed')), CLASSIC.bpm)['robot.shapedAttack'];
    expect(bowed).toStrictEqual({ min: CLASSIC_CAP, max: CLASSIC_CAP, lit: 0.3 });
  });

  it('a lit band under the cap is the same object (Classic shaped attack, 0.03 to 0.25 s)', () => {
    expect(singerBands(classic, CLASSIC.bpm)['robot.shapedAttack']).toBe(classic['robot.shapedAttack']);
  });

  it('reads the cap from the tempo band handed in, not from the table: 110 to 140 BPM lets an attack run to 0.429 s', () => {
    const fast = singerBands(classic, { min: 110, max: 140 })['robot.attack'];
    expect(fast.min).toBe(classic['robot.attack'].min);
    expect(fast.max).toBeCloseTo(3 / 7, 6);
    expect(singerBands(classic, { min: 25, max: 45 })['robot.attack'].max).toBeCloseTo(2 / 3, 6);
  });
});

describe('singerBands — the bass register never picked (spec §1.9)', () => {
  const NOT_BASS: OctaveRegisterId[] = ['low', 'mid', 'high', 'treble'];

  function registerOf(weights: PickBand<OctaveRegisterId>): PickBand<OctaveRegisterId> {
    return singerBands({ 'robot.octaveRegister': weights }, CLASSIC.bpm)['robot.octaveRegister'];
  }

  it('the bass weight is 0 and the others are as they were (Classic five unit weights)', () => {
    expect(registerOf(CLASSIC['robot.octaveRegister'])).toStrictEqual(pick(0, 1, 1, 1, 1));
  });

  it('keeps every other weight, whatever it is', () => {
    expect(registerOf(pick(3, 2, 0.5, 0, 5))).toStrictEqual(pick(0, 2, 0.5, 0, 5));
  });

  it('a pick with no bass weight is the same object (a theme set high)', () => {
    const high = THEMES[THEME_IDS.find((id) => THEMES[id]['robot.octaveRegister']?.weights.bass === 0) ?? 'classic']['robot.octaveRegister'];
    expect(high).toBeDefined();
    expect(registerOf(high as PickBand<OctaveRegisterId>)).toBe(high);
  });

  it('a pick that weighs bass alone gives low', () => {
    expect(registerOf(pick(1, 0, 0, 0, 0))).toStrictEqual(pick(0, 1, 0, 0, 0));
    expect(registerOf(pick(4.5, 0, 0, 0, 0))).toStrictEqual(pick(0, 1, 0, 0, 0));
  });

  it('a pick that weighs bass and low (set low in the register) keeps low as it was', () => {
    expect(registerOf(pick(1, 1, 0, 0, 0))).toStrictEqual(pick(0, 1, 0, 0, 0));
    expect(registerOf(pick(5, 2, 0, 0, 0))).toStrictEqual(pick(0, 2, 0, 0, 0));
  });

  it('leaves a register that could be drawn in every case, for every theme', () => {
    for (const id of THEME_IDS) {
      const weights = registerOf(resolveBands(id, {})['robot.octaveRegister']).weights;
      expect(weights.bass, id).toBe(0);
      expect(
        NOT_BASS.reduce((sum, register) => sum + weights[register], 0),
        id,
      ).toBeGreaterThan(0);
    }
  });
});

describe('singerBands — everything else is left alone', () => {
  it('every key it does not narrow is the same object, and a whole table comes back whole', () => {
    const out = singerBands(CLASSIC, CLASSIC.bpm);
    expect(Object.keys(out)).toStrictEqual(Object.keys(CLASSIC));
    for (const key of Object.keys(CLASSIC) as (keyof BandTable)[]) {
      if (key === 'robot.attack' || key === 'robot.shapedAttack' || key === 'robot.octaveRegister') continue;
      expect(out[key], key).toBe(CLASSIC[key]);
    }
  });

  it('a table that holds only some of the three keys has those narrowed and gains none (an Envelope table has no register)', () => {
    const envelope = {
      'robot.attack': CLASSIC['robot.attack'],
      'robot.decay': CLASSIC['robot.decay'],
      'robot.shapedAttack': envelopeOf('bowed')['robot.shapedAttack'],
    };
    const out = singerBands(envelope, CLASSIC.bpm);
    expect(Object.keys(out)).toStrictEqual(['robot.attack', 'robot.decay', 'robot.shapedAttack']);
    expect(out['robot.attack']).toStrictEqual({ min: CLASSIC['robot.attack'].min, max: CLASSIC_CAP });
    expect(out['robot.decay']).toBe(envelope['robot.decay']);
    expect(out['robot.shapedAttack']).toStrictEqual({ min: CLASSIC_CAP, max: CLASSIC_CAP, lit: 0.3 });
  });

  it('a table with a register alone has the register narrowed and gains no attack (a Voice table)', () => {
    const voice = { 'robot.octaveRegister': CLASSIC['robot.octaveRegister'], 'robot.waveform': CLASSIC['robot.waveform'] };
    const out = singerBands(voice, CLASSIC.bpm);
    expect(Object.keys(out)).toStrictEqual(['robot.octaveRegister', 'robot.waveform']);
    expect(out['robot.octaveRegister']).toStrictEqual(pick(0, 1, 1, 1, 1));
    expect(out['robot.waveform']).toBe(voice['robot.waveform']);
  });

  it('does not write into the table it is handed', () => {
    const table = singerKeys(envelopeOf('bowed'));
    const before = structuredClone(table);
    singerBands(table, CLASSIC.bpm);
    expect(table).toStrictEqual(before);
  });
});

describe('singerBands — over every theme and every Envelope pick', () => {
  const picks = [undefined, ...(Object.keys(ASPECT_FAMILIES.envelope.options) as (keyof typeof ASPECT_FAMILIES.envelope.options)[])];

  it.each(THEME_IDS)('%s: no attack or shaped attack runs past the cap of its own tempo band, none is empty, and bass is never picked', (theme) => {
    for (const option of picks) {
      const table = resolveBands(theme, option ? { envelope: option } : {});
      const cap = singerAttackCap(table.bpm);
      const out = singerBands(singerKeys(table), table.bpm);
      for (const key of ['robot.attack', 'robot.shapedAttack'] as const) {
        const band: RangeBand | SendBand = out[key];
        expect(band.max, `${theme} ${option ?? 'none'} ${key}`).toBeLessThanOrEqual(cap);
        expect(band.min, `${theme} ${option ?? 'none'} ${key}`).toBeLessThanOrEqual(band.max);
        expect(band.min, `${theme} ${option ?? 'none'} ${key}`).toBe(Math.min(table[key].min, cap));
      }
      expect(out['robot.octaveRegister'].weights.bass, `${theme} ${option ?? 'none'}`).toBe(0);
    }
  });
});
