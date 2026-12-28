import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, render, cleanup } from '@testing-library/react';
import { Profiler, useLayoutEffect } from 'react';

import { RobotBody } from './RobotBody';
import * as robotVisualHelpers from './robotVisualHelpers';
import * as orbiterDialsModule from './gem/orbiterDials';
import * as gemPaletteModule from './gem/gemPalette';
import { getRobotGem } from './gem/polygon';
import { gemPalette } from './gem/gemPalette';
import { BODY_LINE_WIDTH, BODY_STRIP_OPACITY, ORBITER_LINE_WIDTH, ORBITER_STRIP_OPACITY } from './gem/gemLines';
import { GEM_FACET_CONTRAST } from './gem/gemShading';
import { orbiterPlan } from './gem/orbiterMotion';
import type { ArcDecorator } from './gem/useHaloMotion';
import { NoteCloudLayer } from './notes/NoteCloudLayers';
import { clearNoteCloudModel, nextDrawnNote } from './notes/noteCloudModel';
import { noteColor } from './notes/noteRows';
import { NOTE_LIGHT_LEFT_VAR, NOTE_LIGHT_RIGHT_VAR } from './gem/useNoteLights';
import { useLocaleStore } from '@/stores/localeStore';
import { getActiveLocaleId } from '@/utils/localeHelpers';
import type { Locale } from '@/types/locale';
import { useUIStore } from '@/stores/uiStore';
import { timelineMap, killAllTimelines } from '@/animation/timelineMap';
import { getArcDecorator, getOrbiterWork, getPowerHandle, clearRobotMotionRegistry } from '@/animation/robotMotionRegistry';
import type { Robot } from '@/types/Robot';
import type { OscillatorLayer } from '@/types/layeredAudio';
import { emitRobotNote, hasRobotNoteListener } from '@/engine/noteEvents';
import { NOTE_LIGHT_FLOOR } from '@/constants';
import { setWorldState } from '@/systems/worldState';

const ORBITER_CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

// Phase 39 (docs/specs/GEM_POLYGON_ROBOTS.md §1.5): RobotBody composes RobotGem. The audio memo
// holds only scale, lamp intensity and the two Mid lit levels; identity, battery, daylight and the
// seed-derived geometry are read outside it.

const ADSR = { attack: 0.1, decay: 0.1, sustain: 0.8, release: 0.3 };

function makeRobot(overrides: Partial<Robot> = {}): Robot {
  return {
    id: 'r1',
    position: { x: 0, y: 0 },
    melody: [],
    audioAttributes: { adsr: ADSR, filterFreq: 0, waveform: 'sine' },
    octaveRange: [3, 4],
    masterVolume: 0.7,
    docking: 'active',
    batteryLevel: 100,
    identityColor: '#428d95',
    gemSeed: 20261004,
    ...overrides,
  } as Robot;
}

function withLayers(gains: [number, number, number], extra: Partial<Robot> = {}): Robot {
  const layers: OscillatorLayer[] = gains.map((gain) => ({ type: 'sine', gain, detune: 0, phase: 0 }));
  return makeRobot({ audioAttributes: { adsr: ADSR, filterFreq: 0, waveform: 'sine', layers }, ...extra });
}

function draw(robot: Robot, ignoreDaylight = false, motion?: 'world' | 'avatar') {
  return render(<svg><RobotBody robot={robot} ignoreDaylight={ignoreDaylight} motion={motion} /></svg>);
}

const fill = (c: HTMLElement, sel: string) => c.querySelector(sel)?.getAttribute('fill') ?? null;
const topFace = (c: HTMLElement) => fill(c, '.gem__top .gem__face');
const midFace = (c: HTMLElement, side: 'left' | 'right') => fill(c, `.gem__mid--${side} .gem__face`);
const lightOpacity = (c: HTMLElement) => Number(c.querySelector('.gem__light')?.getAttribute('opacity'));
const rootTransform = (c: HTMLElement) => c.querySelector('g.gem')?.getAttribute('transform') ?? null;
// Facets are merged into one path per tone (Task 9a); compare the sorted facet quads — pure geometry,
// independent of which facets happen to share a tone for a given colour.
const facetQuads = (c: HTMLElement, scope = '') => [...c.querySelectorAll(`${scope} .gem__facets`)].flatMap((p) => p.getAttribute('d')!.split('Z').filter(Boolean)).sort();
const facetPoints = (c: HTMLElement) => facetQuads(c);
const lightness = (css: string | null) => Number(/, ([\d.]+)%\)$/.exec(css ?? '')?.[1]);

describe('RobotBody — composes RobotGem (Phase 39, Task 7)', () => {
  afterEach(() => {
    cleanup();
    useUIStore.getState().setActiveLocaleLocalTime(null);
  });

  it('draws the robot\'s own seeded geometry and none of the old hand-drawn parts', () => {
    // rhythmicDensity 80 (Phase 40 Task 7's real dial, not the old fixed-4 placeholder) keeps all
    // four orbiters shown, so this still counts backing + 4 orbiters + 2 mids + top.
    const { container } = draw(makeRobot({ rhythmicDensity: 80 }));
    const gem = getRobotGem(20261004);
    expect(container.querySelectorAll('g.gem__part')).toHaveLength(8);
    expect(facetQuads(container, '.gem__top')).toHaveLength(gem.top.pts.length);
    expect(container.querySelector('.window, .lamp, .greeble, .greebles, .socket, .details')).toBeNull();
  });

  it('a different gemSeed draws a different robot', () => {
    const { container: a, unmount } = draw(makeRobot({ gemSeed: 1 }));
    const pointsA = facetPoints(a);
    unmount();
    const { container: b } = draw(makeRobot({ gemSeed: 2 }));
    expect(facetPoints(b)).not.toEqual(pointsA);
  });

  describe('daylight', () => {
    it('without ignoreDaylight, the body colour follows activeLocaleLocalTime', () => {
      useUIStore.getState().setActiveLocaleLocalTime(12);
      const { container: noon, unmount } = draw(makeRobot());
      const noonFill = topFace(noon);
      unmount();
      useUIStore.getState().setActiveLocaleLocalTime(0);
      const { container: midnight } = draw(makeRobot());
      expect(noonFill).not.toBeNull();
      expect(topFace(midnight)).not.toBe(noonFill);
    });

    it('with ignoreDaylight, the body colour is the same at noon and midnight', () => {
      useUIStore.getState().setActiveLocaleLocalTime(12);
      const { container: noon, unmount } = draw(makeRobot(), true);
      const noonFill = topFace(noon);
      unmount();
      useUIStore.getState().setActiveLocaleLocalTime(0);
      const { container: midnight } = draw(makeRobot(), true);
      expect(noonFill).not.toBeNull(); // null === null would pass vacuously
      expect(topFace(midnight)).toBe(noonFill);
    });

    // Code review 2026-10-11: the roster draws twelve ignoreDaylight bodies, and the clock ticks once a
    // second; a body that ignores daylight has nothing to redraw when the hour changes.
    it('with ignoreDaylight, a clock tick re-renders nothing', () => {
      useUIStore.getState().setActiveLocaleLocalTime(12);
      const robot = makeRobot();
      const counter = { renders: 0 };
      render(
        <svg>
          <Profiler id="body" onRender={() => counter.renders++}>
            <RobotBody robot={robot} ignoreDaylight />
          </Profiler>
        </svg>,
      );
      const before = counter.renders;

      act(() => useUIStore.getState().setActiveLocaleLocalTime(13));

      expect(counter.renders).toBe(before);
    });

    it('without ignoreDaylight, a clock tick does re-render (the guard above is not vacuous)', () => {
      useUIStore.getState().setActiveLocaleLocalTime(12);
      const robot = makeRobot();
      const counter = { renders: 0 };
      render(
        <svg>
          <Profiler id="body" onRender={() => counter.renders++}>
            <RobotBody robot={robot} />
          </Profiler>
        </svg>,
      );
      const before = counter.renders;

      act(() => useUIStore.getState().setActiveLocaleLocalTime(13));

      expect(counter.renders).toBeGreaterThan(before);
    });

    it('the top face at neutral daylight is the identity colour', () => {
      const { container } = draw(makeRobot(), true);
      const palette = gemPalette(getRobotGem(20261004), '#428d95', 1, [0.15, 0.15], GEM_FACET_CONTRAST);
      expect(topFace(container)).toBe(palette.top.face);
    });
  });

  describe('battery (not audio — outside the memo)', () => {
    it('critical battery dims the lights to 0.1× the full-battery value, same audio', () => {
      const { container: full, unmount } = draw(withLayers([1, 1, 1], { batteryLevel: 100 }));
      const fullOpacity = lightOpacity(full);
      unmount();
      const { container: critical } = draw(withLayers([1, 1, 1], { batteryLevel: 5 }));
      expect(lightOpacity(critical)).toBeCloseTo(fullOpacity * 0.1, 6);
    });

    it('ignoreDaylight does not change the battery dim', () => {
      const { container: a, unmount } = draw(makeRobot({ batteryLevel: 5 }));
      const normal = lightOpacity(a);
      unmount();
      const { container: b } = draw(makeRobot({ batteryLevel: 5 }), true);
      expect(Number.isFinite(normal)).toBe(true); // NaN is Object.is-equal to NaN
      expect(lightOpacity(b)).toBe(normal);
    });

    it('a low battery flattens the facets (lower contrast), floored so the bevel never vanishes', () => {
      const spread = (c: HTMLElement) => {
        const ls = [...c.querySelectorAll('.gem__top .gem__facets')].map((f) => lightness(f.getAttribute('fill')));
        return Math.max(...ls) - Math.min(...ls);
      };
      const { container: full, unmount } = draw(makeRobot({ batteryLevel: 100 }), true);
      const fullSpread = spread(full);
      unmount();
      const { container: critical } = draw(makeRobot({ batteryLevel: 5 }), true);
      expect(spread(critical)).toBeLessThan(fullSpread);
      expect(spread(critical)).toBeGreaterThan(0);
    });
  });

  describe('audio → the three live dials', () => {
    it('lights: layers[1].gain 0 vs 0.2 changes the light opacity', () => {
      // 0.2, not 1: a muted layer is excluded from the average, so 0 vs 1 with gain-1 neighbours
      // would average the same (calculateLampIntensity's own rule).
      const { container: muted, unmount } = draw(withLayers([1, 0, 1]));
      const mutedOpacity = lightOpacity(muted);
      unmount();
      const { container: audible } = draw(withLayers([1, 0.2, 1]));
      expect(lightOpacity(audible)).not.toBe(mutedOpacity);
    });

    it('lights: every layer muted at full battery still clears LAMP_MIN', () => {
      const { container } = draw(withLayers([0, 0, 0]));
      expect(lightOpacity(container)).toBeGreaterThanOrEqual(robotVisualHelpers.LAMP_MIN);
    });

    it('Mids: layers[1].gain 0 → 1 changes only mid--left; mid--right and the top stay put', () => {
      const { container: muted, unmount } = draw(withLayers([1, 0, 1]), true);
      const before = { left: midFace(muted, 'left'), right: midFace(muted, 'right'), top: topFace(muted) };
      unmount();
      const { container: lit } = draw(withLayers([1, 1, 1]), true);
      expect(midFace(lit, 'left')).not.toBe(before.left);
      expect(midFace(lit, 'right')).toBe(before.right);
      expect(topFace(lit)).toBe(before.top);
    });

    it('Mids: no layers at all → both Mids at the dark level', () => {
      const { container } = draw(makeRobot(), true);
      const dark = gemPalette(getRobotGem(20261004), '#428d95', 1, [robotVisualHelpers.MID_DARK_LEVEL, robotVisualHelpers.MID_DARK_LEVEL], GEM_FACET_CONTRAST);
      expect(midFace(container, 'left')).toBe(dark.midLeft.face);
      expect(midFace(container, 'right')).toBe(dark.midRight.face);
    });

    it('scale: a faster attack scales the body differently from a slower one', () => {
      const { container: fast, unmount } = draw(makeRobot({ audioAttributes: { adsr: { ...ADSR, attack: 0.1 }, filterFreq: 0, waveform: 'sine' } }));
      const fastTransform = rootTransform(fast);
      unmount();
      const { container: slow } = draw(makeRobot({ audioAttributes: { adsr: { ...ADSR, attack: 4 }, filterFreq: 0, waveform: 'sine' } }));
      expect(fastTransform).not.toBeNull();
      expect(rootTransform(slow)).not.toBe(fastTransform);
    });

    it('ignoreScale (card/avatar, Task 8) draws at scale 1 so the robot fits its own canvas; in-world keeps the audio scale', () => {
      // bass register × instant attack = the maximum body scale (1.3 × 1.3 = 1.69)
      const big = makeRobot({ octaveRange: [1, 3], audioAttributes: { adsr: { ...ADSR, attack: 0 }, filterFreq: 0, waveform: 'sine' } });
      const { container: world, unmount } = draw(big);
      expect(rootTransform(world)).toContain('scale(1.69');
      unmount();
      const { container: thumb } = render(<svg><RobotBody robot={big} ignoreDaylight ignoreScale /></svg>);
      expect(rootTransform(thumb)).toContain('scale(1)');
    });

    it('a waveform change never alters the geometry — nothing pops (the shape is seeded, not audio)', () => {
      const { container: sine, unmount } = draw(makeRobot());
      const sinePoints = facetPoints(sine);
      unmount();
      const { container: square } = draw(makeRobot({ audioAttributes: { adsr: ADSR, filterFreq: 0, waveform: 'square' } }));
      expect(sinePoints.length).toBeGreaterThan(0); // two empty lists would pass vacuously
      expect(facetPoints(square)).toEqual(sinePoints);
    });
  });

  // Backlog item 22 (docs/specs/archive/ROBOT_BODY_LIGHTING_RERENDER.md): the once/sec lighting tick, and
  // every non-audio input, must not recompute the audio memo. Spies on bodyShapeFromAdsr across a
  // real module boundary (robotVisualHelpers.ts) — called exactly once per memo computation.
  describe('the audio memo recomputes only for audio', () => {
    it('daylight ticks do not recompute it', () => {
      const spy = vi.spyOn(robotVisualHelpers, 'bodyShapeFromAdsr');
      useUIStore.getState().setActiveLocaleLocalTime(12);
      draw(makeRobot());
      const afterMount = spy.mock.calls.length;
      expect(afterMount).toBeGreaterThan(0);
      act(() => { useUIStore.getState().setActiveLocaleLocalTime(0); });
      act(() => { useUIStore.getState().setActiveLocaleLocalTime(18); });
      expect(spy.mock.calls.length).toBe(afterMount);
      spy.mockRestore();
    });

    it.each([
      ['batteryLevel', { batteryLevel: 5 }],
      ['identityColor', { identityColor: '#d97b29' }],
      ['gemSeed', { gemSeed: 7 }],
    ] as const)('a %s-only change does not recompute it', (_field, change) => {
      const spy = vi.spyOn(robotVisualHelpers, 'bodyShapeFromAdsr');
      const robot = makeRobot();
      const { rerender } = render(<svg><RobotBody robot={robot} /></svg>);
      const afterMount = spy.mock.calls.length;
      expect(afterMount).toBeGreaterThan(0);
      rerender(<svg><RobotBody robot={{ ...robot, ...change }} /></svg>);
      expect(spy.mock.calls.length).toBe(afterMount);
      spy.mockRestore();
    });

    it('an identity-only change recolours the body but leaves scale and geometry alone', () => {
      const { container: blue, unmount } = draw(makeRobot({ identityColor: '#428d95' }));
      const before = { face: topFace(blue), transform: rootTransform(blue), points: facetPoints(blue) };
      unmount();
      const { container: orange } = draw(makeRobot({ identityColor: '#d97b29' }));
      expect(before.points.length).toBeGreaterThan(0);
      expect(topFace(orange)).not.toBe(before.face);
      expect(rootTransform(orange)).toBe(before.transform);
      expect(facetPoints(orange)).toEqual(before.points);
    });
  });

  // Phase 40 (docs/specs/ORBITING_POLYGONS.md §1.5, Task 7): the composition memo maps the five
  // composition fields to the orbiter dials, separate from the audio memo above.
  describe('orbiter composition (Phase 40, Task 7)', () => {
    it('rhythmicDensity 80 shows 4 orbiters, 10 shows 1, in the seeded corner order', () => {
      const plan = orbiterPlan(20261004);
      const { container: low, unmount } = draw(makeRobot({ rhythmicDensity: 10 }));
      const lowWrappers = [...low.querySelectorAll('.gem__orbiter')];
      expect(lowWrappers).toHaveLength(1);
      expect(lowWrappers[0].getAttribute('class')).toBe(`gem__orbiter gem__orbiter--${ORBITER_CORNERS[plan.cornerOrder[0]]}`);
      unmount();
      const { container: high } = draw(makeRobot({ rhythmicDensity: 80 }));
      const highWrappers = [...high.querySelectorAll('.gem__orbiter')];
      expect(highWrappers).toHaveLength(4);
      expect(highWrappers.map((w) => w.getAttribute('class'))).toEqual(
        plan.cornerOrder.map((c) => `gem__orbiter gem__orbiter--${ORBITER_CORNERS[c]}`),
      );
    });

    it('rhythmicMotifLength.value 0 scales orbiters to 0.75', () => {
      const { container } = draw(makeRobot({ rhythmicMotifLength: { active: false, value: 0 } }));
      const local = container.querySelector('.gem__orbiter-local')!;
      expect(local.getAttribute('transform')).toBe('scale(0.75)');
    });

    it('motion undefined renders the static path — only the seeded count shown', () => {
      const { container } = draw(makeRobot());
      expect(container.querySelectorAll('.gem__orbiter')).toHaveLength(2); // DEFAULT_RHYTHMIC_DENSITY 50 -> count 2
    });

    it('motion="world" renders the motion: true path — all 4 docked copies', () => {
      const { container } = render(<svg><RobotBody robot={makeRobot()} motion="world" /></svg>);
      expect(container.querySelectorAll('.gem__orbiter')).toHaveLength(4);
    });

    it('motion="world" registers orbiters-world-<id>; without motion, no key is registered (Phase 40 Task 12)', () => {
      killAllTimelines();
      render(<svg><RobotBody robot={makeRobot({ id: 'r-world' })} motion="world" /></svg>);
      expect(timelineMap.has('orbiters-world-r-world')).toBe(true);
      killAllTimelines();

      render(<svg><RobotBody robot={makeRobot({ id: 'r-static' })} /></svg>);
      expect(timelineMap.has('orbiters-world-r-static')).toBe(false);
      killAllTimelines();
    });
  });

  describe('the composition memo recomputes only for composition fields', () => {
    it('daylight ticks do not recompute it', () => {
      const spy = vi.spyOn(orbiterDialsModule, 'orbiterDials');
      useUIStore.getState().setActiveLocaleLocalTime(12);
      draw(makeRobot());
      const afterMount = spy.mock.calls.length;
      expect(afterMount).toBeGreaterThan(0);
      act(() => { useUIStore.getState().setActiveLocaleLocalTime(0); });
      act(() => { useUIStore.getState().setActiveLocaleLocalTime(18); });
      expect(spy.mock.calls.length).toBe(afterMount);
      spy.mockRestore();
    });

    it('an adsr-only change does not recompute it', () => {
      const spy = vi.spyOn(orbiterDialsModule, 'orbiterDials');
      const robot = makeRobot();
      const { rerender } = render(<svg><RobotBody robot={robot} /></svg>);
      const afterMount = spy.mock.calls.length;
      expect(afterMount).toBeGreaterThan(0);
      rerender(<svg><RobotBody robot={{ ...robot, audioAttributes: { ...robot.audioAttributes, adsr: { ...ADSR, attack: 4 } } }} /></svg>);
      expect(spy.mock.calls.length).toBe(afterMount);
      spy.mockRestore();
    });

    it('a density-only change recomputes the composition memo but not the audio memo', () => {
      const compositionSpy = vi.spyOn(orbiterDialsModule, 'orbiterDials');
      const audioSpy = vi.spyOn(robotVisualHelpers, 'bodyShapeFromAdsr');
      const robot = makeRobot({ rhythmicDensity: 10 });
      const { rerender } = render(<svg><RobotBody robot={robot} /></svg>);
      const compositionAfterMount = compositionSpy.mock.calls.length;
      const audioAfterMount = audioSpy.mock.calls.length;
      rerender(<svg><RobotBody robot={{ ...robot, rhythmicDensity: 80 }} /></svg>);
      expect(compositionSpy.mock.calls.length).toBeGreaterThan(compositionAfterMount);
      expect(audioSpy.mock.calls.length).toBe(audioAfterMount);
      compositionSpy.mockRestore();
      audioSpy.mockRestore();
    });
  });

  // Phase 41 (docs/specs/ROBOT_HALO_AND_LIT_LINES.md §1.5, Task 7): the halo and body-line memos,
  // the company-colour selector, and the static wiring into RobotGem.
  describe('halo and body lines (Phase 41, Task 7)', () => {
    const localeId = getActiveLocaleId();
    const COMPANY = { id: 'c1', name: 'Acme', color: '#ae5378', robotIds: [] as string[] };

    afterEach(() => {
      useLocaleStore.getState().setLocaleData(localeId, { robots: [], companies: [] } as unknown as Partial<Locale>);
    });

    const OFF = { lane: 'a' as const, depth: 0 };
    /** Every robot LFO target linked at depth 0, with overrides — the shape spawnSystem writes. */
    const links = (overrides: Partial<NonNullable<Robot['lfoLinks']>>) => ({
      'layer0.gain': OFF, 'layer0.detune': OFF, 'layer1.gain': OFF, 'layer1.detune': OFF, 'layer2.gain': OFF, 'layer2.detune': OFF,
      ...overrides,
    }) as Robot['lfoLinks'];

    // The halo is the triangular waves (g.gem__waves): their colour is the halo colour, on the group's stroke and in
    // the halo-coloured trail gradients. Nothing audio sizes it (the volume/envelope ellipse was removed 2026-10-12).
    const wavesEl = (c: HTMLElement) => c.querySelector('g.gem__waves')!;
    const trailStopColor = (c: HTMLElement, id: string) => c.querySelector(`linearGradient[id="${id}"]`)!.querySelector('stop')!.getAttribute('stop-color');
    const lineWidth = (c: HTMLElement, sel: string) => c.querySelector(`${sel} .gem__lines`)!.getAttribute('stroke-width');

    describe('halo colour (company, else identity)', () => {
      it('a robot in a company with colour #ae5378 draws its halo in that colour', () => {
        useLocaleStore.getState().addCompany(localeId, COMPANY);
        const { container } = draw(makeRobot({ companyId: 'c1' }), false, 'world');
        expect(wavesEl(container).getAttribute('stroke')).toBe('#ae5378');
        expect(trailStopColor(container, 'halo-world-r1-trail-right')).toBe('#ae5378');
      });

      it('companyId undefined → identityColor (freelance glows in its own card colour)', () => {
        useLocaleStore.getState().addCompany(localeId, COMPANY);
        const { container } = draw(makeRobot({ identityColor: '#428d95' }), false, 'world');
        expect(wavesEl(container).getAttribute('stroke')).toBe('#428d95');
      });

      it('a companyId with no matching company → identityColor', () => {
        const { container } = draw(makeRobot({ companyId: 'ghost', identityColor: '#428d95' }), false, 'world');
        expect(wavesEl(container).getAttribute('stroke')).toBe('#428d95');
      });

      it('a company colour change reaches an already-mounted halo (nothing freezes its markup any more)', () => {
        useLocaleStore.getState().addCompany(localeId, COMPANY);
        const { container } = draw(makeRobot({ companyId: 'c1' }), false, 'world');
        act(() => { useLocaleStore.getState().updateCompany(localeId, 'c1', { color: '#123456' }); });
        expect(wavesEl(container).getAttribute('stroke')).toBe('#123456');
        expect(trailStopColor(container, 'halo-world-r1-trail-right')).toBe('#123456');
      });
    });

    describe('halo markup (world/avatar only — amendment: the halo never renders on cards)', () => {
      it('cards (no motion) render no halo at all', () => {
        const { container } = draw(makeRobot());
        expect(container.querySelector('.gem__waves')).toBeNull();
        expect(container.querySelector('linearGradient')).toBeNull();
      });

      it('nothing audio sizes or shapes the halo: volume and envelope edits leave its markup identical', () => {
        const robot = makeRobot({ masterVolume: 0 });
        const quiet = draw(robot, false, 'world').container;
        const before = wavesEl(quiet).outerHTML;
        cleanup();
        const loud = draw({ ...robot, masterVolume: 1, audioAttributes: { ...robot.audioAttributes, adsr: { ...ADSR, attack: 4 } } }, false, 'world').container;
        expect(wavesEl(loud).outerHTML).toBe(before);
      });

      it('there is no gradient ellipse and no radial gradient any more', () => {
        const { container } = draw(makeRobot(), false, 'world');
        expect(container.querySelector('.gem__halo')).toBeNull();
        expect(container.querySelector('radialGradient')).toBeNull();
      });

      it('the waves centre on the canvas and carry halo-world-<id> / halo-avatar-<id> ids', () => {
        const { container: world } = render(<svg><RobotBody robot={makeRobot({ id: 'r9' })} motion="world" /></svg>);
        expect(wavesEl(world).getAttribute('data-trail-id')).toBe('halo-world-r9-trail');
        expect(Number(wavesEl(world).getAttribute('data-cx'))).toBeGreaterThan(0);
        cleanup();
        const { container: avatar } = render(<svg><RobotBody robot={makeRobot({ id: 'r9' })} motion="avatar" /></svg>);
        expect(wavesEl(avatar).getAttribute('data-trail-id')).toBe('halo-avatar-r9-trail');
      });

      it('motion undefined → no .gem__waves and no halo timeline key (cards never render the halo)', () => {
        const { container } = draw(makeRobot({ id: 'r-static' }));
        expect(container.querySelector('.gem__waves')).toBeNull();
        expect([...timelineMap.keys()].some((k) => k.startsWith('halo-'))).toBe(false);
      });
    });

    describe('boundary lines are one fixed width (backlog 85)', () => {
      const lineEls = (c: HTMLElement) => [...c.querySelectorAll('.gem__lines, .gem__strip')].map((el) => [el.getAttribute('d'), el.getAttribute('stroke-width'), el.getAttribute('opacity')]);

      it('Top and both Mids are 0.8 wide with no lfoLinks, and still 0.8 with a gain link at depth 100', () => {
        for (const robot of [makeRobot(), makeRobot({ lfoLinks: links({ 'layer1.gain': { lane: 'b', depth: 100 } }) })]) {
          const { container } = draw(robot);
          expect(lineWidth(container, '.gem__mid--left')).toBe(String(BODY_LINE_WIDTH));
          expect(lineWidth(container, '.gem__mid--right')).toBe('0.8');
          expect(lineWidth(container, '.gem__top')).toBe('0.8');
          cleanup();
        }
      });

      it('every orbiter is 1 wide whatever Note Variance is', () => {
        for (const value of [0, 8]) {
          const { container } = draw(makeRobot({ noteVariance: { active: true, value } }));
          const lines = [...container.querySelectorAll('.gem__orbiter .gem__lines')];
          expect(lines.length).toBeGreaterThan(0);
          lines.forEach((el) => expect(el.getAttribute('stroke-width')).toBe(String(ORBITER_LINE_WIDTH)));
          cleanup();
        }
      });

      it('body strips are at BODY_STRIP_OPACITY (0.6) and orbiter strips at ORBITER_STRIP_OPACITY (0.8), regardless of gains, depth or Pitch Repeat', () => {
        const { container } = draw(withLayers([1, 0, 1], { pitchRepeat: 0, lfoLinks: links({ 'layer0.gain': { lane: 'a', depth: 100 } }) }));
        ['.gem__top', '.gem__mid--left', '.gem__mid--right'].forEach((sel) => {
          expect(container.querySelector(`${sel} .gem__strip`)!.getAttribute('opacity')).toBe(String(BODY_STRIP_OPACITY));
        });
        container.querySelectorAll('.gem__orbiter .gem__strip').forEach((strip) => {
          expect(strip.getAttribute('opacity')).toBe(String(ORBITER_STRIP_OPACITY));
        });
      });

      it('an edit to a link depth, a layer gain, Note Variance or Pitch Repeat leaves every line and strip the same width and opacity (colour still follows the lit level)', () => {
        const robot = withLayers([1, 0.2, 0.2], { lfoLinks: links({ 'layer1.gain': { lane: 'a', depth: 0 } }), noteVariance: { active: true, value: 0 }, pitchRepeat: 0 });
        const { container, rerender } = render(<svg><RobotBody robot={robot} motion="world" /></svg>);
        const before = lineEls(container);
        expect(before.length).toBeGreaterThan(0);
        rerender(<svg><RobotBody robot={
          withLayers([1, 0.9, 0.9], { lfoLinks: links({ 'layer1.gain': { lane: 'b', depth: 100 } }), noteVariance: { active: true, value: 8 }, pitchRepeat: 100 })
        } motion="world" /></svg>);
        expect(lineEls(container)).toEqual(before);
      });
    });

    describe('motion wiring: useHaloMotion and decorateArc into useOrbiterMotion (Phase 41, Task 13)', () => {
      it('motion="world": a volume or envelope edit registers no halo key — only a station arc starts the waves', () => {
        const robot = makeRobot({ id: 'r1', masterVolume: 0.5 });
        const { rerender } = render(<svg><RobotBody robot={robot} motion="world" /></svg>);
        rerender(<svg><RobotBody robot={{ ...robot, masterVolume: 0.9, audioAttributes: { ...robot.audioAttributes, adsr: { ...ADSR, attack: 3 } } }} motion="world" /></svg>);
        expect([...timelineMap.keys()].some((k) => k.startsWith('halo-'))).toBe(false);
      });

      it('motion="world": an edit to a link depth, Note Variance or Pitch Repeat registers no flicker timeline, nothing flickers any more', () => {
        const robot = makeRobot({ id: 'r1', lfoLinks: links({ 'layer0.gain': { lane: 'a', depth: 0 } }), noteVariance: { active: true, value: 0 }, pitchRepeat: 0 });
        const { rerender } = render(<svg><RobotBody robot={robot} motion="world" /></svg>);
        rerender(<svg><RobotBody robot={{ ...robot, lfoLinks: links({ 'layer0.gain': { lane: 'a', depth: 80 } }), noteVariance: { active: true, value: 8 }, pitchRepeat: 90 }} motion="world" /></svg>);
        expect([...timelineMap.keys()].some((k) => k.startsWith('flicker-'))).toBe(false);
      });

      it('without motion: no halo keys, ever, cards stay fully static', () => {
        const robot = makeRobot({ id: 'r1', masterVolume: 0.5, lfoLinks: links({ 'layer0.gain': { lane: 'a', depth: 0 } }) });
        const { rerender } = render(<svg><RobotBody robot={robot} /></svg>);
        rerender(<svg><RobotBody robot={{ ...robot, masterVolume: 0.9, lfoLinks: links({ 'layer0.gain': { lane: 'a', depth: 80 } }) }} /></svg>);
        expect([...timelineMap.keys()].some((k) => k.startsWith('halo-'))).toBe(false);
      });

      describe('the motion registry (Phase 43 Task 17, spec §1.8)', () => {
        beforeEach(() => clearRobotMotionRegistry());

        it('motion="world" registers its decorateArc and the orbiter work lock under the robot id', () => {
          draw(makeRobot({ id: 'r-reg' }), false, 'world');
          expect(typeof getArcDecorator('r-reg')).toBe('function');
          expect(getOrbiterWork('r-reg')).toBeDefined();
        });

        it('the registered decorateArc is useHaloMotion’s own — the triangular waves play on a timeline of their own (haloWaves.ts), leaving the arc timeline alone', () => {
          draw(makeRobot({ id: 'r-reg' }), false, 'world');
          const arcTl = { to: vi.fn() };
          expect(timelineMap.has('halo-waves-world-r-reg')).toBe(false);
          getArcDecorator('r-reg')!('spawn', 1, arcTl as unknown as Parameters<ArcDecorator>[2]);
          expect(arcTl.to).not.toHaveBeenCalled();
          expect(timelineMap.has('halo-waves-world-r-reg')).toBe(true);
        });

        it('motion="avatar" and cards (no motion) never register', () => {
          draw(makeRobot({ id: 'r-avatar' }), false, 'avatar');
          draw(makeRobot({ id: 'r-card' }));
          expect(getArcDecorator('r-avatar')).toBeUndefined();
          expect(getOrbiterWork('r-avatar')).toBeUndefined();
          expect(getArcDecorator('r-card')).toBeUndefined();
          expect(getOrbiterWork('r-card')).toBeUndefined();
        });

        it('the power handle (Task 24h, spec §1.13 step 4): the world body registers one and draws the underlay; the avatar and a card do neither', () => {
          const { container: world } = draw(makeRobot({ id: 'r-world' }), false, 'world');
          const { container: avatar } = draw(makeRobot({ id: 'r-avatar' }), false, 'avatar');
          const { container: card } = draw(makeRobot({ id: 'r-card' }));
          expect(getPowerHandle('r-world')).toBeDefined();
          expect(getPowerHandle('r-avatar')).toBeUndefined();
          expect(getPowerHandle('r-card')).toBeUndefined();
          expect(world.querySelectorAll('.gem__underlay').length).toBeGreaterThan(0);
          expect(avatar.querySelectorAll('.gem__underlay')).toHaveLength(0);
          expect(card.querySelectorAll('.gem__underlay')).toHaveLength(0);
        });

        it('unmount unregisters the power handle', () => {
          const { unmount } = draw(makeRobot({ id: 'r-gone' }), false, 'world');
          expect(getPowerHandle('r-gone')).toBeDefined();
          unmount();
          expect(getPowerHandle('r-gone')).toBeUndefined();
        });

        it("both are registered by the time the parent Robot's mount (layout) effect runs (Phase 43 Task 23)", () => {
          // Robot.tsx's useGSAP mount calls onRobotMounted, which plays the exit arc at once and
          // reads the decorator then — a passive-effect registration would miss the first arc.
          const seen: unknown[] = [];
          function Parent({ children }: { children: React.ReactNode }) {
            useLayoutEffect(() => {
              seen.push(getArcDecorator('r-mount'), getOrbiterWork('r-mount'), getPowerHandle('r-mount'));
            }, []);
            return <g>{children}</g>;
          }
          render(<svg><Parent><RobotBody robot={makeRobot({ id: 'r-mount' })} motion="world" /></Parent></svg>);
          expect(typeof seen[0]).toBe('function');
          expect(seen[1]).toBeDefined();
          // The power handle too (Task 24h): adopt sets a robot that was going home dark inside that mount (§1.13 step 9).
          expect(seen[2]).toBeDefined();
        });

        it('unmount deregisters both', () => {
          const { unmount } = draw(makeRobot({ id: 'r-reg' }), false, 'world');
          unmount();
          expect(getArcDecorator('r-reg')).toBeUndefined();
          expect(getOrbiterWork('r-reg')).toBeUndefined();
        });

        it('unmounting the avatar of a robot leaves its world registration in place', () => {
          const robot = makeRobot({ id: 'r-both' });
          draw(robot, false, 'world');
          const decorate = getArcDecorator('r-both');
          const work = getOrbiterWork('r-both');
          draw(robot, false, 'avatar').unmount();
          expect(getArcDecorator('r-both')).toBe(decorate);
          expect(getOrbiterWork('r-both')).toBe(work);
        });

        // A card (a roster tile, a company member) is handed the world context, so it shares the world
        // body's waves key. Leaving the roster mid-arc unmounted twelve cards, each killing its robot's
        // run; a killed run never clears what it drew, so the last frame rode the robot from then on.
        it('unmounting a card of a robot leaves its world body’s waves running', () => {
          const robot = makeRobot({ id: 'r-both' });
          draw(robot, false, 'world');
          getArcDecorator('r-both')!('spawn', 1, { to: vi.fn() } as unknown as Parameters<ArcDecorator>[2]);
          const waves = timelineMap.get('halo-waves-world-r-both');
          expect(waves).toBeDefined();

          draw(robot).unmount();

          expect(timelineMap.get('halo-waves-world-r-both') === waves).toBe(true);
        });

        it('an audio edit re-renders without re-registering — the same decorator and control stay', () => {
          const robot = makeRobot({ id: 'r-reg', masterVolume: 0.5 });
          const { rerender } = render(<svg><RobotBody robot={robot} motion="world" /></svg>);
          const decorate = getArcDecorator('r-reg');
          const work = getOrbiterWork('r-reg');
          rerender(<svg><RobotBody robot={{ ...robot, masterVolume: 0.9, rhythmicDensity: 80 }} motion="world" /></svg>);
          expect(getArcDecorator('r-reg')).toBe(decorate);
          expect(getOrbiterWork('r-reg')).toBe(work);
        });
      });

      it('motion="avatar" uses its own context throughout: orbiters-avatar-<id>, not the world key', () => {
        render(<svg><RobotBody robot={makeRobot({ id: 'r1' })} motion="avatar" /></svg>);
        expect(timelineMap.has('orbiters-avatar-r1')).toBe(true);
        expect(timelineMap.has('orbiters-world-r1')).toBe(false);
      });
    });

    describe('the composition memo recomputes only for its own inputs', () => {
      it('an envelope edit does not recompute the composition memo', () => {
        const compositionSpy = vi.spyOn(orbiterDialsModule, 'orbiterDials');
        const robot = makeRobot();
        const { rerender } = render(<svg><RobotBody robot={robot} /></svg>);
        const compositionAfterMount = compositionSpy.mock.calls.length;
        expect(compositionAfterMount).toBeGreaterThan(0);
        rerender(<svg><RobotBody robot={{ ...robot, audioAttributes: { ...robot.audioAttributes, adsr: { ...ADSR, release: 2 } } }} /></svg>);
        expect(compositionSpy.mock.calls.length).toBe(compositionAfterMount);
        compositionSpy.mockRestore();
      });

      it('a daylight tick does not recompute the composition memo (item-22 discipline)', () => {
        const compositionSpy = vi.spyOn(orbiterDialsModule, 'orbiterDials');
        useUIStore.getState().setActiveLocaleLocalTime(12);
        draw(makeRobot());
        const compositionAfterMount = compositionSpy.mock.calls.length;
        act(() => { useUIStore.getState().setActiveLocaleLocalTime(0); });
        expect(compositionSpy.mock.calls.length).toBe(compositionAfterMount);
        compositionSpy.mockRestore();
      });
    });

    describe('the company selector (spec Assumption 2)', () => {
      it('a company rename does not re-render the body; a company colour change does', () => {
        useLocaleStore.getState().addCompany(localeId, COMPANY);
        const renderSpy = vi.spyOn(gemPaletteModule, 'gemPalette');
        draw(makeRobot({ companyId: 'c1' }));
        const afterMount = renderSpy.mock.calls.length;
        expect(afterMount).toBeGreaterThan(0);
        act(() => { useLocaleStore.getState().updateCompany(localeId, 'c1', { name: 'Renamed' }); });
        expect(renderSpy.mock.calls.length).toBe(afterMount);
        act(() => { useLocaleStore.getState().updateCompany(localeId, 'c1', { color: '#654321' }); });
        expect(renderSpy.mock.calls.length).toBeGreaterThan(afterMount);
        renderSpy.mockRestore();
      });

      it('another company\'s colour change does not re-render this robot\'s body', () => {
        useLocaleStore.getState().addCompany(localeId, COMPANY);
        useLocaleStore.getState().addCompany(localeId, { id: 'c2', name: 'Other', color: '#000000', robotIds: [] });
        const renderSpy = vi.spyOn(gemPaletteModule, 'gemPalette');
        draw(makeRobot({ companyId: 'c1' }));
        const afterMount = renderSpy.mock.calls.length;
        act(() => { useLocaleStore.getState().updateCompany(localeId, 'c2', { color: '#ffffff' }); });
        expect(renderSpy.mock.calls.length).toBe(afterMount);
        renderSpy.mockRestore();
      });
    });
  });
});

// docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 (Task 27a): the world body glows behind itself in its company's colour, else
// its identity colour; the avatar and the cards draw no glow.
describe('RobotBody — the glow (the world body only)', () => {
  const localeId = getActiveLocaleId();
  const ACME = { id: 'c1', name: 'Acme', color: '#ae5378', robotIds: [] as string[] };
  const BOLT = { id: 'c2', name: 'Bolt', color: '#123456', robotIds: [] as string[] };

  afterEach(() => {
    cleanup();
    useLocaleStore.getState().setLocaleData(localeId, { robots: [], companies: [] } as unknown as Partial<Locale>);
  });

  const glowGroup = (c: HTMLElement) => c.querySelector<SVGGElement>('g.gem__glow');
  /** The glow's colour: its group's stroke, which every layer inherits (a list, so a missing glow reads as []). */
  const glowColors = (c: HTMLElement) => [...c.querySelectorAll<SVGGElement>('g.gem__glow')].map((g) => g.style.getPropertyValue('stroke'));

  it("a company member's world body glows in the company's colour, behind the backing, blurred by a filter named for the robot", () => {
    useLocaleStore.getState().addCompany(localeId, ACME);
    const { container } = draw(makeRobot({ companyId: 'c1', identityColor: '#428d95' }), false, 'world');
    expect(glowColors(container)).toEqual(['rgb(174, 83, 120)']); // #ae5378
    expect(container.querySelector('g.gem')!.children[0]).toBe(glowGroup(container));
    expect(glowGroup(container)!.querySelector('filter')!.getAttribute('id')).toBe('glow-r1');
  });

  it("a freelancer's glows in its identityColor; one with none in the fallback", () => {
    useLocaleStore.getState().addCompany(localeId, ACME);
    const { container, unmount } = draw(makeRobot({ identityColor: '#428d95' }), false, 'world');
    expect(glowColors(container)).toEqual(['rgb(66, 141, 149)']); // #428d95
    unmount();
    const { container: bare } = draw(makeRobot({ identityColor: undefined }), false, 'world');
    expect(glowColors(bare)).toEqual(['rgb(120, 204, 226)']); // FALLBACK_IDENTITY #78cce2
  });

  it('the avatar and a card draw no glow', () => {
    useLocaleStore.getState().addCompany(localeId, ACME);
    const { container: avatar, unmount } = draw(makeRobot({ companyId: 'c1' }), true, 'avatar');
    expect(glowGroup(avatar)).toBeNull();
    unmount();
    const { container: card } = draw(makeRobot({ companyId: 'c1' }), true);
    expect(glowGroup(card)).toBeNull();
  });

  it("a low battery lowers the glow's opacity (the battery dim times the power level alone: the glow is steady)", () => {
    const { container: full, unmount } = draw(makeRobot({ batteryLevel: 100 }), false, 'world');
    expect(glowGroup(full)!.style.getPropertyValue('opacity')).toBe('calc(1 * var(--gem-glow-power, 1))');
    unmount();
    const { container: low } = draw(makeRobot({ batteryLevel: 5 }), false, 'world');
    expect(glowGroup(low)!.style.getPropertyValue('opacity')).toBe('calc(0.1 * var(--gem-glow-power, 1))');
  });

  // §1.15 step 4 (Task 27d): the world body's two lights flash with its robot's own notes; the avatar and the cards
  // write neither side (the avatar listens for its note cloud alone).
  it('the world body listens to its robot’s notes and rests both note lights at the floor; the avatar and a card write neither', () => {
    const sideOf = (c: HTMLElement, v: string) => c.querySelector<SVGGElement>('g.gem')!.style.getPropertyValue(v);
    const { container: world, unmount } = draw(makeRobot(), false, 'world');
    expect(hasRobotNoteListener('r1')).toBe(true);
    expect(Number(sideOf(world, NOTE_LIGHT_LEFT_VAR))).toBeCloseTo(NOTE_LIGHT_FLOOR, 10);
    expect(Number(sideOf(world, NOTE_LIGHT_RIGHT_VAR))).toBeCloseTo(NOTE_LIGHT_FLOOR, 10);
    unmount();
    expect(hasRobotNoteListener('r1')).toBe(false);
    const { container: avatar, unmount: unmountAvatar } = draw(makeRobot(), true, 'avatar');
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    expect(sideOf(avatar, NOTE_LIGHT_LEFT_VAR)).toBe('');
    expect(sideOf(avatar, NOTE_LIGHT_RIGHT_VAR)).toBe('');
    expect(timelineMap.has('note-lights-r1')).toBe(false);
    unmountAvatar();
    const { container: card } = draw(makeRobot());
    expect(hasRobotNoteListener('r1')).toBe(false);
    expect(sideOf(card, NOTE_LIGHT_LEFT_VAR)).toBe('');
    expect(sideOf(card, NOTE_LIGHT_RIGHT_VAR)).toBe('');
  });

  it('a robot moved to another company re-renders with the new colour', () => {
    useLocaleStore.getState().addCompany(localeId, ACME);
    useLocaleStore.getState().addCompany(localeId, BOLT);
    const { container, rerender } = draw(makeRobot({ companyId: 'c1' }), false, 'world');
    expect(glowColors(container)).toEqual(['rgb(174, 83, 120)']);
    rerender(<svg><RobotBody robot={makeRobot({ companyId: 'c2' })} motion="world" /></svg>);
    expect(glowColors(container)).toEqual(['rgb(18, 52, 86)']); // #123456
  });

  it("a company's colour change reaches the mounted glow", () => {
    useLocaleStore.getState().addCompany(localeId, ACME);
    const { container } = draw(makeRobot({ companyId: 'c1' }), false, 'world');
    act(() => { useLocaleStore.getState().updateCompany(localeId, 'c1', { color: '#123456' }); });
    expect(glowColors(container)).toEqual(['rgb(18, 52, 86)']);
  });
});

// docs/specs/ROBOT_NOTE_CLOUD.md §8.4 (Crawford, 2026-11-13): the note cloud is the robot screen's alone. The desk
// avatar's body calls useNoteCloud enabled and places every note; a world body and a card never listen.
describe('RobotBody — the note cloud is the avatar’s alone', () => {
  function drawInCloud(robot: Robot, motion?: 'world' | 'avatar') {
    return render(
      <div data-note-cloud="">
        <NoteCloudLayer side="behind" />
        <svg><RobotBody robot={robot} motion={motion} /></svg>
        <NoteCloudLayer side="front" />
      </div>,
    );
  }

  beforeEach(() => {
    setWorldState('running');
    clearNoteCloudModel('r1');
  });

  afterEach(() => {
    cleanup();
    setWorldState('cold');
  });

  it('the avatar listens, and a note lands on its cloud in the freelancer complement colour', () => {
    const { container } = drawInCloud(makeRobot({ identityColor: '#428d95' }), 'avatar');
    expect(hasRobotNoteListener('r1')).toBe(true);
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    const bar = container.querySelector('.note-layer--front .note') as HTMLElement;
    expect(bar).not.toBeNull();
    const probe = document.createElement('div');
    probe.style.backgroundColor = noteColor('#428d95', undefined);
    expect(bar.style.backgroundColor).toBe(probe.style.backgroundColor);
  });

  it('a company member\'s notes wear the company colour', () => {
    useLocaleStore.getState().addCompany(getActiveLocaleId(), { id: 'cn', name: 'Notes', color: '#123456', robotIds: [] });
    const { container } = drawInCloud(makeRobot({ companyId: 'cn' }), 'avatar');
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    const bar = container.querySelector('.note-layer--front .note') as HTMLElement;
    expect(bar.style.backgroundColor).toBe('rgb(18, 52, 86)');
  });

  it('the avatar places a note at any battery level (no bands on the robot screen)', () => {
    const { container } = drawInCloud(makeRobot({ batteryLevel: 30, activity: 'working' }), 'avatar');
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    expect(container.querySelectorAll('.note')).toHaveLength(1);
  });

  it('a world body draws no cloud: a note places nothing, even inside a cloud box (it listens for its note lights alone)', () => {
    const { container } = drawInCloud(makeRobot(), 'world');
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    expect(container.querySelector('.note')).toBeNull();
  });

  it('a card (no motion) does not listen and places nothing', () => {
    const { container } = drawInCloud(makeRobot());
    expect(hasRobotNoteListener('r1')).toBe(false);
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    expect(container.querySelector('.note')).toBeNull();
  });

  it('the avatar\'s unmount drops its listener and forgets the robot\'s range', () => {
    const { unmount } = drawInCloud(makeRobot(), 'avatar');
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'C4' });
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 2, note: 'B4' });
    unmount();
    expect(hasRobotNoteListener('r1')).toBe(false);
    // a forgotten model puts the next note at mid-height; a kept one would put B at the top of C…B
    expect(nextDrawnNote('r1', { lead: 0.2, duration: 0.25, at: 3, note: 'B4' })?.row).toBe(0);
  });
});
