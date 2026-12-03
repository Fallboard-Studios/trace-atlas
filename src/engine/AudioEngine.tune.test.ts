/**
 * @vitest-environment jsdom
 */
// ========================================
// THE WORLD TUNE'S CAST IN THE ENGINE (docs/specs/WORLD_MELODY_B.md §1.5, §1.7; roadmap 95 feature B)
// ========================================
// Feature B's engine cases, in a file of their own (spec Q7: AudioEngine.test.ts is left for Crawford's re-org). The
// harness mocks only what the cast and the dip touch: Tone's few constructors a voice is built from (so a bus gain can
// be read where it was built), and the active locale's id. The world, its spans, its presentations and its order of
// singers are the real ones, so every measure a case reads is found with tunePlaceAt, and the expected singers are
// tuneOrder's.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { robotBusGain } from './audioEngine/headroom';
import { tiedAwayShare, worldTune } from './worldTune';
import { developmentFloor } from './melodyDevelopment';
import { getBand } from '../data/bands/loadingContext';
import { TUNE_OPENER_TIED_AWAY_MAX } from '../constants';

vi.mock('../utils/localeHelpers', () => ({ getActiveLocaleId: vi.fn(() => 'testLocale') }));

// The engine's dev warnings are quiet here (a bus filter on a context with no biquad says so once a voice).
vi.mock('../utils/helpers', async () => {
  const actual = await vi.importActual<typeof import('../utils/helpers')>('../utils/helpers');
  return { ...actual, devWarn: vi.fn() };
});

// Tone, as far as reserveVoice builds a voice: a node that connects, and a Gain that keeps the value it was built at.
vi.mock('tone', () => {
  const node = () => ({ connect: vi.fn().mockReturnThis(), disconnect: vi.fn(), dispose: vi.fn(), toDestination: vi.fn() });
  return {
    now: vi.fn(() => 0),
    Time: vi.fn((duration: string | number) => ({ toSeconds: () => (typeof duration === 'number' ? duration : 0.25) })),
    getTransport: vi.fn(() => ({ state: 'stopped', scheduleRepeat: vi.fn(() => 1), clear: vi.fn(), cancel: vi.fn(), stop: vi.fn() })),
    getContext: vi.fn(() => ({ now: vi.fn(() => 0), setTimeout: vi.fn(() => 1), clearTimeout: vi.fn(), rawContext: {} })),
    getDestination: vi.fn(() => ({})),
    connect: vi.fn(),
    Synth: vi.fn(() => ({ ...node(), triggerAttackRelease: vi.fn(), set: vi.fn(), oscillator: { detune: { value: 0 } }, volume: { value: 0 } })),
    Gain: vi.fn((value?: number) => ({ ...node(), gain: { value: value ?? 1, rampTo: vi.fn() } })),
    Panner: vi.fn(() => ({ ...node(), pan: { value: 0 } })),
    Filter: vi.fn(() => ({ ...node(), frequency: { value: 1000 }, Q: { value: 1 } })),
  };
});

// ========================================
// THE HARNESS
// ========================================
const ADSR = { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 };
const LAYER = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as never;
/** reserveVoice builds its Gains in a fixed order (the layers', the bus, then two send gains and three room sends):
 *  the bus is sixth from the end, as AudioEngine.test.ts reads it. */
const BUS_GAIN_FROM_END = 6;
/** The melody tick's time in the cases. */
const TIME = 10;

/** A stored robot that can sing: out at work, nothing muted, a quick attack. */
const robot = (id: string, extra: Record<string, unknown> = {}) => ({
  id, audioMode: 'none', docking: 'active', activity: 'transit', compositionSeed: 0.3,
  audioAttributes: { adsr: ADSR, waveform: 'sine', filterFreq: 100 },
  masterVolume: 0.8, melody: [], octaveRange: [3, 5], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right',
  ...extra,
});
type TuneRobot = ReturnType<typeof robot> & Record<string, unknown>;
/** Three freelancers and three robots of one company. */
const roster = (): TuneRobot[] => [
  robot('f1'), robot('f2'), robot('f3'),
  robot('c1', { companyId: 'co-1' }), robot('c2', { companyId: 'co-1' }), robot('c3', { companyId: 'co-1' }),
];
const COORDINATES = { x: 0, y: 80 };
const keyOf = (c: { x: number; y: number }) => `${c.x}:${c.y}`;

/** The first attack, in steps of 10 ms, whose floor at the top of the bpm band ties away a share of `key`'s tune that
 *  `test` accepts (tiedAwayShare): how a case gets a robot slow by exactly as much as it needs. A miss throws. */
function attackWithTiedAway(key: string, test: (share: number) => boolean): number {
  const bpmTop = getBand('bpm').max;
  for (let attack = 0.01; attack < 20; attack += 0.01) if (test(tiedAwayShare(worldTune(key), developmentFloor(attack, bpmTop)))) return attack;
  throw new Error(`no attack ties away a share of ${key}'s tune that the case accepts`);
}
/** Too slow to open a span (Task 19, Gate B): its floor ties away more than the cut of the tune world's tune. */
const TOO_SLOW_ATTACK = attackWithTiedAway(keyOf(COORDINATES), (share) => share > TUNE_OPENER_TIED_AWAY_MAX);

/** The engine with `robots` in the active locale at `coordinates`, a voice reserved for each; not started, so nothing
 *  has pushed the dial (each case sets it). */
async function setUp(robots: TuneRobot[] = roster(), coordinates = COORDINATES) {
  const engine = await import('./AudioEngine');
  const presentation = await import('./tunePresentation');
  const Tone = await import('tone');
  const { useLocaleStore: store } = await import('../stores/localeStore');
  const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
  const helpers = await import('../utils/localeHelpers');
  vi.mocked(helpers.getActiveLocaleId).mockReturnValue(DEFAULT_LOCALE_ID);
  store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: robots as never, coordinates });
  for (const r of robots) engine.AudioEngine.reserveVoice(r.id, LAYER, ADSR);
  const gain = Tone.Gain as unknown as { mock: { calls: unknown[][] } };
  const key = keyOf(coordinates);
  /** Writes the roster back with `change` applied to the robots named (every robot when none is). */
  const put = (change: Record<string, unknown>, ...ids: string[]) => {
    const now = store.getState().locales[DEFAULT_LOCALE_ID].robots as unknown as TuneRobot[];
    store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: now.map((r) => (ids.length === 0 || ids.includes(r.id) ? { ...r, ...change } : r)) as never });
  };
  /** Reserves a voice for `robotId` at `volume` and hands back the gain its bus was built at. */
  const builtAt = (robotId: string, volume = 0.8) => {
    engine.AudioEngine.reserveVoice(robotId, LAYER, ADSR, undefined, undefined, undefined, volume);
    return gain.mock.calls[gain.mock.calls.length - BUS_GAIN_FROM_END][0] as number;
  };
  /** The melody tick's first step of `measure`: where the measure's dip is taken. */
  const firstStep = (measure: number) => engine.AudioEngine.processMelodyStep({ sixteenth: measure * 16, measure, step: 1 }, TIME);
  /** The order of singers for the span `measure` is in, at `amount`. */
  const orderAt = (measure: number, amount = 100) => {
    const place = presentation.tunePlaceAt(key, amount, measure);
    if (!place) throw new Error(`measure ${measure} has no place at ${amount}`);
    return presentation.tuneOrder(key, robots, place.carried);
  };
  /** The first measure from `from` that `test` accepts, within 3,000. A miss throws: a case never reads nothing. */
  const firstMeasure = (test: (m: number) => boolean, from = 1) => {
    for (let m = from; m < from + 3000; m++) if (test(m)) return m;
    throw new Error('no such measure within 3,000');
  };
  return { ...engine, presentation, store, put, builtAt, firstStep, orderAt, firstMeasure, key };
}

beforeEach(() => {
  vi.resetModules();
});

// ========================================
// TASK 10: THE CAST, ALTERNATING ONLY, AND THE DIP'S SET
// ========================================
describe('tuneCastAt: alternating, as feature A heard it (roadmap 95 feature B Task 10)', () => {
  it('casts a span first measure as alternating: the order first robot on the primary, in the clear after silence', async () => {
    const { AudioEngine, tuneCastAt, presentation, orderAt, key } = await setUp();
    expect(tuneCastAt(0)).toBeNull();
    AudioEngine.setTuneAmount(100);
    expect(tuneCastAt(0)).toEqual({ presentation: 'alternating', parts: [{ robotId: orderAt(0)[0], sings: 0 }], clear: true });
    const place = presentation.tunePlaceAt(key, 100, 2)!;
    expect(place.bar).toBeNull();
    expect(tuneCastAt(2)).toEqual({ presentation: 'alternating', parts: [{ robotId: orderAt(0)[0], sings: 'own' }], clear: false });
  });

  it('equals feature A over 400 measures of eight worlds on every span but duet, wandering and sparse (Tasks 12, 13 and 14 cast those for real): the one part, the bar, clear, and the dip each measure', async () => {
    const WORLDS = [{ x: 0, y: 80 }, { x: 21, y: -188 }, { x: 0, y: 0 }, { x: 3, y: 7 }, { x: -40, y: 12 }, { x: 100, y: 100 }, { x: 7, y: -3 }, { x: -12, y: -77 }];
    let tuneBars = 0;
    let clearBars = 0;
    let silent = 0;
    for (const coordinates of WORLDS) {
      vi.resetModules();
      const { AudioEngine, tuneCastAt, tuneLeadAt, presentation, firstStep, builtAt, key } = await setUp(roster(), coordinates);
      AudioEngine.setTuneAmount(50);
      for (let m = 0; m < 400; m++) {
        const label = `${key} m${m}`;
        const place = presentation.tunePlaceAt(key, 50, m);
        firstStep(m);
        if (place === null) {
          expect(tuneCastAt(m), label).toBeNull();
          expect(tuneLeadAt(m), label).toBeNull();
          expect(builtAt('late'), label).toBe(robotBusGain(0.8));
          silent++;
          continue;
        }
        // A duet, wandering or sparse span is Tasks 12, 13 and 14's own cast, not feature A's shape: their own
        // describes cover them below.
        if (place.presentation !== 'alternating') continue;
        // Every robot can sing, so feature A's lead is the quick-first order's first (every robot quick here), for
        // the whole span.
        const lead = presentation.tuneOrder(key, roster(), place.carried)[0];
        expect(tuneCastAt(m), label).toEqual({ presentation: 'alternating', parts: [{ robotId: lead, sings: place.bar ?? 'own' }], clear: place.clear });
        expect(tuneLeadAt(m), label).toEqual({ robotId: lead, bar: place.bar, clear: place.clear });
        expect(builtAt(lead), label).toBe(robotBusGain(0.8));
        if (place.bar !== null) tuneBars++;
        if (place.clear) clearBars++;
      }
    }
    // Preconditions: tune bars, clear bars and spans without the tune are all read.
    expect(tuneBars).toBeGreaterThan(300);
    expect(clearBars).toBeGreaterThan(10);
    expect(silent).toBeGreaterThan(300);
    // ~5 s alone and several times that in a full run: past the 5 s default, so the case names its own.
  }, 30_000);

  it('with the dial at 0 has no cast and no dip', async () => {
    const { AudioEngine, tuneCastAt, firstStep, builtAt } = await setUp();
    AudioEngine.setTuneAmount(0);
    for (const m of [0, 1, 5, 40]) {
      firstStep(m);
      expect(tuneCastAt(m)).toBeNull();
      expect(builtAt('late')).toBe(robotBusGain(0.8));
      expect(builtAt('f1')).toBe(robotBusGain(0.8));
    }
  });

  it('has no cast when nobody can sing, and no dip', async () => {
    const { AudioEngine, tuneCastAt, put, firstStep, builtAt } = await setUp();
    AudioEngine.setTuneAmount(100);
    put({ audioMode: 'mute' });
    firstStep(0);
    expect(tuneCastAt(0)).toBeNull();
    expect(builtAt('late')).toBe(robotBusGain(0.8));
  });
});

// ========================================
// TASK 19: WHAT GATE B MOVED — A SPAN NO QUICK ROBOT CAN OPEN CARRIES NO TUNE
// ========================================
describe('Gate B: a span only too-slow robots can open carries no tune (roadmap 95 feature B Task 19; Crawford, 2026-11-30: a slow first hearing is "too smeared")', () => {
  const ALL = ['f1', 'f2', 'f3', 'c1', 'c2', 'c3'];
  const TOO_SLOW = TOO_SLOW_ATTACK;
  const SLOW_OK = attackWithTiedAway(keyOf(COORDINATES), (share) => share > 0 && share <= TUNE_OPENER_TIED_AWAY_MAX);
  /** The roster with the robots named given `attack`. */
  const withAttack = (attack: number, ids: readonly string[], base: TuneRobot[] = roster()) =>
    base.map((r) => (ids.includes(r.id) ? { ...r, audioAttributes: { ...r.audioAttributes, adsr: { ...ADSR, attack } } } : r));
  const slowed = (ids: readonly string[]) => withAttack(TOO_SLOW, ids);

  it('casts nothing on any measure of a carrying span when every robot out is too slow: no part, no dip', async () => {
    const { AudioEngine, tuneCastAt, presentation, firstStep, builtAt, key } = await setUp(slowed(ALL));
    AudioEngine.setTuneAmount(100);
    const { span } = presentation.tunePlaceAt(key, 100, 0)!;
    for (let m = span.start; m < span.end; m++) {
      firstStep(m);
      expect(tuneCastAt(m), `m${m}`).toBeNull();
      expect(builtAt('late'), `m${m}`).toBe(robotBusGain(0.8));
    }
  });

  it('lets a slow robot within the cut open the span, ahead of too-slow robots earlier in the order', async () => {
    const { tunePlaceAt, tuneOrder } = await import('./tunePresentation');
    const key = keyOf(COORDINATES);
    const order = tuneOrder(key, roster(), tunePlaceAt(key, 100, 0)!.carried);
    const withinCut = order[order.length - 1];
    const { AudioEngine, tuneCastAt } = await setUp(withAttack(SLOW_OK, [withinCut], slowed(ALL.filter((id) => id !== withinCut))));
    AudioEngine.setTuneAmount(100);
    expect(tuneCastAt(0)?.parts[0].robotId).toBe(withinCut);
  });

  it('lets a span with one quick robot out open as before, the quick robot first', async () => {
    const { AudioEngine, tuneCastAt } = await setUp(slowed(ALL.filter((id) => id !== 'c2')));
    AudioEngine.setTuneAmount(100);
    expect(tuneCastAt(0)?.parts[0].robotId).toBe('c2');
  });

  it('decides once for the span: a quick robot that comes out mid-span waits for the next span', async () => {
    const { AudioEngine, tuneCastAt, put, presentation, key, firstMeasure } = await setUp(slowed(ALL.filter((id) => id !== 'c2')));
    AudioEngine.setTuneAmount(100);
    put({ audioMode: 'mute' }, 'c2');
    const { span } = presentation.tunePlaceAt(key, 100, 0)!;
    expect(tuneCastAt(span.start)).toBeNull();
    put({ audioMode: 'none' }, 'c2');
    for (let m = span.start + 1; m < span.end; m++) expect(tuneCastAt(m), `m${m}`).toBeNull();
    const next = firstMeasure((m) => presentation.tunePlaceAt(key, 100, m)?.span.start === m);
    expect(next).toBeGreaterThanOrEqual(span.end);
    expect(tuneCastAt(next)?.parts.some((part) => part.robotId === 'c2')).toBe(true);
  });

  it('under ?lead= a slow robot named by the switch still opens the span: the listening switch wins', async () => {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'getLeadOverride').mockReturnValue(3);
    const { AudioEngine, tuneCastAt } = await setUp(slowed(ALL));
    AudioEngine.setTuneAmount(100);
    expect(tuneCastAt(0)?.parts[0].robotId).toBe('f3');
  });
});

// ========================================
// TASK 12: DUET, AND THE FALLBACK (spec B §1.4, §1.5, B4, B7, B8)
// ========================================
describe('tuneCastAt: duet, and the fallback (roadmap 95 feature B Task 12)', () => {
  it('casts both robots of a duet, exempt from the dip throughout, each playing the tune and never both of one company', async () => {
    const { AudioEngine, tuneCastAt, presentation, firstMeasure, key, firstStep, builtAt } = await setUp();
    AudioEngine.setTuneAmount(100);
    const start = firstMeasure((m) => {
      const place = presentation.tunePlaceAt(key, 100, m);
      return place !== null && place.span.start === m && place.presentation === 'duet' && place.span.end - m >= 10;
    });
    const cast0 = tuneCastAt(start)!;
    expect(cast0.presentation).toBe('duet');
    expect(cast0.parts).toHaveLength(2);
    const [first, second] = cast0.parts;
    expect(first.sings).toBe(0);
    expect(second.sings).toBe('rest');
    const firstRobot = roster().find((r) => r.id === first.robotId)!;
    const secondRobot = roster().find((r) => r.id === second.robotId)!;
    expect(firstRobot.companyId === undefined || secondRobot.companyId === undefined || firstRobot.companyId !== secondRobot.companyId).toBe(true);
    firstStep(start);
    expect(builtAt(first.robotId)).toBe(robotBusGain(0.8));
    expect(builtAt(second.robotId)).toBe(robotBusGain(0.8));
    // The cycle's second bar: the second part sings the secondary.
    const cast1 = tuneCastAt(start + 1)!;
    expect(cast1.parts.find((p) => p.robotId === second.robotId)?.sings).toBe(1);
  });

  it('is alternating for the whole span when only one group can sing at the first measure, even when a second comes out mid-span (the fallback is decided once, B4)', async () => {
    const { AudioEngine, tuneCastAt, presentation, firstMeasure, key, put } = await setUp();
    AudioEngine.setTuneAmount(100);
    const start = firstMeasure((m) => {
      const place = presentation.tunePlaceAt(key, 100, m);
      return place !== null && place.span.start === m && place.presentation === 'duet' && place.span.end - m >= 6;
    });
    // Only the company's robots (one group) can sing at the first measure: no second of another group to duet with.
    put({ audioMode: 'mute' }, 'f1', 'f2', 'f3');
    expect(tuneCastAt(start)?.presentation).toBe('alternating');
    // A freelancer (another group) comes out mid-span: the span stays alternating, decided already.
    put({ audioMode: 'none' }, 'f1');
    expect(tuneCastAt(start + 2)?.presentation).toBe('alternating');
  });

  it('replaces a duet second part that can no longer trigger, from that measure', async () => {
    const { AudioEngine, tuneCastAt, presentation, firstMeasure, key, put } = await setUp();
    AudioEngine.setTuneAmount(100);
    const start = firstMeasure((m) => {
      const place = presentation.tunePlaceAt(key, 100, m);
      return place !== null && place.span.start === m && place.presentation === 'duet' && place.span.end - m >= 10;
    });
    const cast0 = tuneCastAt(start)!;
    const [first, second] = cast0.parts;
    const firstGroup = (roster().find((r) => r.id === first.robotId)!.companyId ?? first.robotId) as string;
    const replacement = roster().find((r) => r.id !== first.robotId && r.id !== second.robotId && (r.companyId ?? r.id) !== firstGroup);
    if (!replacement) throw new Error('no robot of another group left to replace the second part with');
    put({ audioMode: 'mute' });
    put({ audioMode: 'none' }, first.robotId, second.robotId, replacement.id);
    put({ audioMode: 'mute' }, second.robotId);
    const cast1 = tuneCastAt(start + 2)!;
    expect(cast1.parts).toHaveLength(2);
    expect(cast1.parts[0].robotId).toBe(first.robotId);
    expect(cast1.parts[1].robotId).toBe(replacement.id);
  });

  it('sings the first part alone when nobody is left to replace the second', async () => {
    const { AudioEngine, tuneCastAt, presentation, firstMeasure, key, put } = await setUp();
    AudioEngine.setTuneAmount(100);
    const start = firstMeasure((m) => {
      const place = presentation.tunePlaceAt(key, 100, m);
      return place !== null && place.span.start === m && place.presentation === 'duet' && place.span.end - m >= 10;
    });
    const cast0 = tuneCastAt(start)!;
    const [first, second] = cast0.parts;
    put({ audioMode: 'mute' });
    put({ audioMode: 'none' }, first.robotId, second.robotId);
    put({ audioMode: 'mute' }, second.robotId);
    const cast1 = tuneCastAt(start + 2)!;
    expect(cast1.parts).toHaveLength(1);
    expect(cast1.parts[0].robotId).toBe(first.robotId);
  });
});

// ========================================
// TASK 13: WANDERING, AND canSing BY THE PART'S LENGTH (spec B §1.5, B9, B13)
// ========================================
describe('tuneCastAt: wandering, a rotation (roadmap 95 feature B Task 13)', () => {
  /** The first measure of a wandering span at least `bars` bars long. */
  const wanderingStart = (
    ctx: { presentation: Awaited<ReturnType<typeof setUp>>['presentation']; firstMeasure: Awaited<ReturnType<typeof setUp>>['firstMeasure']; key: string },
    bars = 10,
  ) =>
    ctx.firstMeasure((m) => {
      const place = ctx.presentation.tunePlaceAt(ctx.key, 100, m);
      return place !== null && place.span.start === m && place.presentation === 'wandering' && place.span.end - m >= bars;
    });

  it('bar 0 is sung by a quick robot; with the same robots out no robot sings twice before every able one has, and a second read agrees', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt } = ctx;
    AudioEngine.setTuneAmount(100);
    const start = wanderingStart(ctx);
    const singers: string[] = [];
    for (let m = start; m < start + 6; m++) singers.push(tuneCastAt(m)!.parts[0].robotId);
    // Bar 0's singer sings first; the first six bars, with all six robots out, cover each exactly once.
    expect(new Set(singers)).toEqual(new Set(roster().map((r) => r.id)));
    expect(singers).toHaveLength(6);
    // A second read of the same bars (a fresh engine) gives the same singers.
    vi.resetModules();
    const again = await setUp();
    again.AudioEngine.setTuneAmount(100);
    const replay = Array.from({ length: 6 }, (_, i) => again.tuneCastAt(start + i)!.parts[0].robotId);
    expect(replay).toEqual(singers);
  });

  it('exempts each bar\'s singer alone, and sings that bar\'s own melody (tunePartsAt\'s)', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt, firstStep, builtAt } = ctx;
    AudioEngine.setTuneAmount(100);
    const start = wanderingStart(ctx);
    for (const m of [start, start + 1, start + 2]) {
      firstStep(m);
      const cast = tuneCastAt(m)!;
      expect(cast.parts).toHaveLength(1);
      const [part] = cast.parts;
      expect([0, 1]).toContain(part.sings);
      if (m === start) expect(part.sings).toBe(0);
      for (const r of roster()) {
        expect(builtAt(r.id), r.id).toBe(robotBusGain(0.8));
      }
    }
  });

  it('is alternating for the whole span when only one robot can sing at the first measure, even once a second comes out mid-span', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt, put } = ctx;
    AudioEngine.setTuneAmount(100);
    const start = wanderingStart(ctx, 6);
    const everyone = roster().map((r) => r.id);
    put({ audioMode: 'mute' }, ...everyone.slice(1));
    expect(tuneCastAt(start)?.presentation).toBe('alternating');
    put({ audioMode: 'none' }, everyone[1]);
    expect(tuneCastAt(start + 2)?.presentation).toBe('alternating');
  });

  it('a robot leaving on the bar right after a one-bar part may still sing it (canSing by the part\'s length)', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt, put, orderAt } = ctx;
    AudioEngine.setTuneAmount(100);
    const start = wanderingStart(ctx);
    // Every robot is quick here, so the quick-first order's first is bar 0's singer.
    const [first] = orderAt(start);
    // Leaving the measure right after this one-bar part does not take it from the robot (1-bar window, B13): a
    // 2-bar window (alternating's, duet's) would have passed over it.
    put({ exitsAtMeasure: start + 1 }, first);
    expect(tuneCastAt(start)?.parts[0]?.robotId).toBe(first);
  });
});

// ========================================
// TASK 14: SPARSE (spec B §1.4, §1.5, §1.7, B10, B11)
// ========================================
describe('tuneCastAt: sparse (roadmap 95 feature B Task 14)', () => {
  /** The first measure of a sparse span at least `bars` bars long. */
  const sparseStart = (
    ctx: { presentation: Awaited<ReturnType<typeof setUp>>['presentation']; firstMeasure: Awaited<ReturnType<typeof setUp>>['firstMeasure']; key: string },
    bars = 6,
  ) =>
    ctx.firstMeasure((m) => {
      const place = ctx.presentation.tunePlaceAt(ctx.key, 100, m);
      return place !== null && place.span.start === m && place.presentation === 'sparse' && place.span.end - m >= bars;
    });

  it('sings its two edges with two different robots when two can; the same robot again when it is the only one able', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt, presentation, key } = ctx;
    AudioEngine.setTuneAmount(100);
    const start = sparseStart(ctx);
    const { span } = presentation.tunePlaceAt(key, 100, start)!;
    const first = tuneCastAt(start)!.parts[0].robotId;
    const last = tuneCastAt(span.end - 1)!.parts[0].robotId;
    expect(last).not.toBe(first);

    vi.resetModules();
    const solo = await setUp();
    solo.AudioEngine.setTuneAmount(100);
    const soloStart = sparseStart(solo);
    const { span: soloSpan } = solo.presentation.tunePlaceAt(solo.key, 100, soloStart)!;
    const alone = roster()[0].id;
    solo.put({ audioMode: 'mute' }, ...roster().slice(1).map((r) => r.id));
    expect(solo.tuneCastAt(soloStart)?.parts[0]?.robotId).toBe(alone);
    expect(solo.tuneCastAt(soloSpan.end - 1)?.parts[0]?.robotId).toBe(alone);
  });

  it('sits the middle bars at everyone\'s own level and melody, with no part and no dip; the edges exempt their own singer', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt, presentation, key, firstStep, builtAt } = ctx;
    AudioEngine.setTuneAmount(100);
    const start = sparseStart(ctx);
    const { span } = presentation.tunePlaceAt(key, 100, start)!;
    firstStep(start);
    expect(tuneCastAt(start)).not.toBeNull();
    const first = tuneCastAt(start)!.parts[0].robotId;
    expect(builtAt(first)).toBe(robotBusGain(0.8));

    const middle = start + 1;
    expect(middle).toBeLessThan(span.end - 1);
    firstStep(middle);
    expect(tuneCastAt(middle)).toBeNull();
    for (const r of roster()) expect(builtAt(r.id), r.id).toBe(robotBusGain(0.8));

    firstStep(span.end - 1);
    expect(tuneCastAt(span.end - 1)).not.toBeNull();
    const last = tuneCastAt(span.end - 1)!.parts[0].robotId;
    expect(builtAt(last)).toBe(robotBusGain(0.8));
  });

  it('is in the clear on its first bar alone, after a span without the tune (a longer sparse span kills the mutant: clear on its first two)', async () => {
    const ctx = await setUp();
    const { AudioEngine, tuneCastAt, presentation, key } = ctx;
    AudioEngine.setTuneAmount(50);
    const start = ctx.firstMeasure((m) => {
      const place = presentation.tunePlaceAt(key, 50, m);
      return place !== null && place.span.start === m && place.presentation === 'sparse' && place.clear && place.span.end - m >= 6;
    });
    const { span } = presentation.tunePlaceAt(key, 50, start)!;
    expect(tuneCastAt(start)?.clear).toBe(true);
    expect(tuneCastAt(span.end - 1)?.clear).toBe(false);
  });
});

// ========================================
// TASK 11: QUICK FIRST (spec B §1.5, B6)
// ========================================
// Moved here from AudioEngine.test.ts's "the order picks the lead, however slow" (Crawford, 2026-11-29, "Order,
// ties away"), which Task 34a pinned for feature A: that describe block's premise, that the order's first robot
// leads whatever its speed, is exactly what this task turns back. Each case below pins what the rule now is.
describe('tuneCastAt: quick first, every first hearing (roadmap 95 feature B Task 11)', () => {
  /** `id` with a slow attack: its floor ties a note of the tune world's tune away at every bpm the band holds. */
  const slow = (id: string, extra: Record<string, unknown> = {}) =>
    robot(id, { audioAttributes: { adsr: { ...ADSR, attack: 1.2 }, waveform: 'sine', filterFreq: 100 }, ...extra });

  it('hands a span\'s first hearing to a quick robot later in the order, over a slow one earlier, every cycle (was: "hands the tune to the first robot of the order … though a later one is quicker")', async () => {
    const robots = [slow('f1'), slow('f2'), slow('f3'), slow('c1', { companyId: 'co-1' }), robot('c2', { companyId: 'co-1' }), slow('c3', { companyId: 'co-1' })];
    const { AudioEngine, tuneCastAt, orderAt } = await setUp(robots);
    AudioEngine.setTuneAmount(100);
    // Precondition: the quick robot is not the order's first, as feature A's moved case had it.
    expect(orderAt(0).indexOf('c2')).toBeGreaterThan(0);
    for (const m of [0, 4, 8, 12]) expect(tuneCastAt(m)?.parts[0]?.robotId, `measure ${m}`).toBe('c2');
  });

  it('with only robots too slow to open it able to sing, the span carries no tune (Task 19, Gate B; was: "the first slow robot in the order leads")', async () => {
    const robots = roster().map((r) => ({ ...r, audioAttributes: { ...r.audioAttributes, adsr: { ...ADSR, attack: TOO_SLOW_ATTACK } } }));
    const { AudioEngine, tuneCastAt } = await setUp(robots);
    AudioEngine.setTuneAmount(100);
    expect(tuneCastAt(0)).toBeNull();
  });

  it('passes over a quick robot that cannot sing for the next quick robot in the order, not a slow one ahead of both in tuneOrder (was: "passes over a slow robot … not for the quickest")', async () => {
    const { tunePlaceAt, tuneOrder } = await import('./tunePresentation');
    const base = roster();
    const key = keyOf(COORDINATES);
    const place = tunePlaceAt(key, 100, 0)!;
    // Two robots quick, in tuneOrder's own order (whichever that is for this world); everyone else slow, so there is
    // always a slow robot ahead of both in tuneOrder.
    const [quick1, quick2] = tuneOrder(key, base, place.carried);
    const robots = base.map((r) => ([quick1, quick2].includes(r.id) ? r : slow(r.id, { companyId: (r as Record<string, unknown>).companyId })));
    const { AudioEngine, tuneCastAt, put } = await setUp(robots);
    AudioEngine.setTuneAmount(100);
    put({ audioMode: 'mute' }, quick1);
    expect(tuneCastAt(0)?.parts[0]?.robotId).toBe(quick2);
  });

  it('a world whose tune has no sixteenths lets a floor-2 robot lead first', async () => {
    const { worldTune, tiesAway } = await import('./worldTune');
    const { developmentFloor } = await import('./melodyDevelopment');
    const { getBand } = await import('../data/bands/loadingContext');
    const bpmTop = getBand('bpm').max;
    const attackForFloor = (target: number) => {
      for (let attack = 0.01; attack < 10; attack += 0.01) if (developmentFloor(attack, bpmTop) === target) return attack;
      throw new Error(`no attack gives floor ${target}`);
    };
    const floor2 = attackForFloor(2);
    const floor3 = attackForFloor(3);
    let coordinates: { x: number; y: number } | undefined;
    for (let x = -20; x <= 20 && !coordinates; x++) {
      for (let y = -20; y <= 20 && !coordinates; y++) {
        const tune = worldTune(keyOf({ x, y }));
        if (!tiesAway(tune, 2) && tiesAway(tune, 3)) coordinates = { x, y };
      }
    }
    if (!coordinates) throw new Error('no world within range whose shortest note is 2 sixteenths');
    const audio = (attack: number) => ({ adsr: { ...ADSR, attack }, waveform: 'sine', filterFreq: 100 });
    const robots = [
      robot('f1', { audioAttributes: audio(floor3) }),
      robot('f2', { audioAttributes: audio(floor3) }),
      robot('f3', { audioAttributes: audio(floor2) }),
      robot('c1', { companyId: 'co-1', audioAttributes: audio(floor3) }),
      robot('c2', { companyId: 'co-1', audioAttributes: audio(floor3) }),
      robot('c3', { companyId: 'co-1', audioAttributes: audio(floor3) }),
    ];
    const { AudioEngine, tuneCastAt, orderAt } = await setUp(robots, coordinates);
    AudioEngine.setTuneAmount(100);
    expect(orderAt(0).indexOf('f3')).toBeGreaterThan(0);
    expect(tuneCastAt(0)?.parts[0]?.robotId).toBe('f3');
  });

  it('keeps the cycle\'s lead though a robot is made quick mid-cycle, and casts that robot from the next cycle (was: "… does not take the next cycle from the order", which the dynamic ranking turns back)', async () => {
    const { AudioEngine, tuneCastAt, put, orderAt, firstMeasure, presentation, key } = await setUp();
    AudioEngine.setTuneAmount(100);
    const start = firstMeasure((m) => {
      const place = presentation.tunePlaceAt(key, 100, m);
      return place !== null && place.span.start === m && place.span.end - m >= 8 && place.presentation === 'alternating';
    });
    const [first] = orderAt(start);
    const later = orderAt(start).find((id) => id !== first)!;
    const slowAudio = { adsr: { ...ADSR, attack: 1.2 }, waveform: 'sine', filterFreq: 100 };
    const quickAudio = { adsr: ADSR, waveform: 'sine', filterFreq: 100 };
    // The order's first robot is the only quick one, so a quick robot opens the span (Task 19: a span no quick robot
    // can open carries no tune).
    put({ audioAttributes: slowAudio }, ...roster().map((r) => r.id).filter((id) => id !== first));
    expect(tuneCastAt(start)?.parts[0]?.robotId).toBe(first);
    // Mid cycle, a later robot of the order made the only quick one, and the lead slow.
    put({ audioAttributes: quickAudio }, later);
    put({ audioAttributes: slowAudio }, first);
    for (const m of [start + 1, start + 2, start + 3]) expect(tuneCastAt(m)?.parts[0]?.robotId, `measure ${m}`).toBe(first);
    // The next cycle re-reads the quick-first order: the now-quick robot leads it.
    expect(tuneCastAt(start + 4)?.parts[0]?.robotId).toBe(later);
  });
});

// ========================================
// TASK 17: THE ENGINE READS THE NAMED PRESENTATION (spec B §1.8, B14)
// ========================================
describe('tuneCastAt: the listening switch names a presentation (roadmap 95 feature B Task 17)', () => {
  it('casts a duet on span 0 under a named presentation, with nothing in the clear', async () => {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isTuneAlways').mockReturnValue(true);
    vi.spyOn(debug, 'getTunePresentationOverride').mockReturnValue('duet');
    const { AudioEngine, tuneCastAt } = await setUp();
    AudioEngine.setTuneAmount(0);
    const cast = tuneCastAt(0);
    expect(cast?.presentation).toBe('duet');
    expect(cast?.parts).toHaveLength(2);
    expect(cast?.clear).toBe(false);
  });

  it('casts span 0 as a wandering rotation too, under that name, with the dial off', async () => {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isTuneAlways').mockReturnValue(true);
    vi.spyOn(debug, 'getTunePresentationOverride').mockReturnValue('wandering');
    const { AudioEngine, tuneCastAt } = await setUp();
    AudioEngine.setTuneAmount(0);
    const cast = tuneCastAt(0);
    expect(cast?.presentation).toBe('wandering');
    expect(cast?.parts).toHaveLength(1);
  });

  it('under always alone (no named presentation) span 0 is still alternating, as without the switch', async () => {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isTuneAlways').mockReturnValue(true);
    vi.spyOn(debug, 'getTunePresentationOverride').mockReturnValue(null);
    const { AudioEngine, tuneCastAt } = await setUp();
    AudioEngine.setTuneAmount(0);
    expect(tuneCastAt(0)?.presentation).toBe('alternating');
  });
});
