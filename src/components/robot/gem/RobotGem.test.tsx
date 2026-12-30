// ========================================
// IMPORTS
// ========================================
import { createRef } from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';

import { RobotGem, type RobotGemOrbiters, type RobotGemGlow } from './RobotGem';
import { BODY_LINE_WIDTH, BODY_STRIP_OPACITY, ORBITER_LINE_WIDTH, ORBITER_STRIP_OPACITY } from './gemLines';
import { getRobotGem, gemWidth, GEM_CANVAS_H, type GemPart } from './polygon';
import { gemPalette, type GemPalette, type GemPartPaint } from './gemPalette';
import { quadPath } from './gemPaths';
import { POWER_FACET_VAR, POWER_GLOW_VAR, POWER_LIGHT_VAR } from './usePowerMotion';
import { NOTE_LIGHT_ATTR } from './useNoteLights';
import { GLOW_BLUR, GLOW_OPACITY, GLOW_RECOLOUR_SECONDS, GLOW_SPREAD, NOTE_LIGHT_COUNT, NOTE_LIGHT_RISE_SECONDS, NOTE_LIGHT_SCALE } from '@/constants';

// ========================================
// FIXTURES
// ========================================
const gem = getRobotGem(20261004);
const palette = gemPalette(gem, '#41ad9f', 1, [1, 0.15], 20);
// Phase 40 amendment: orbiters dock between Mid and Top, not between backing and Mid.
const parts: Array<[string, GemPart]> = [
  ['backing', gem.backing],
  ['mid--left', gem.midLeft],
  ['mid--right', gem.midRight],
  ['orbiter', gem.orbiters[0]],
  ['orbiter', gem.orbiters[1]],
  ['orbiter', gem.orbiters[2]],
  ['orbiter', gem.orbiters[3]],
  ['top', gem.top],
];

/** All four corners, no motion. The line widths and strip opacities are not props: RobotGem fixes them (gemLines.ts). */
const ALL_FOUR_STATIC: RobotGemOrbiters = {
  size: 1,
  count: 4,
  cornerOrder: [0, 1, 2, 3],
  motion: false,
};

function draw(p: GemPalette = palette, lightOpacity = 0.7, scale = 0.9, orbiters: RobotGemOrbiters = ALL_FOUR_STATIC) {
  const { container } = render(
    <svg>
      <RobotGem gem={gem} palette={p} lightOpacity={lightOpacity} scale={scale} orbiters={orbiters} />
    </svg>,
  );
  return container;
}

function partGroups(container: HTMLElement): Element[] {
  return [...container.querySelectorAll('g.gem__part')];
}

const fmt = (n: number) => Number(n.toFixed(2));
const subpaths = (d: string) => d.split('Z').map((s) => s.trim()).filter(Boolean);
/** Palette entry for parts[i] (0 = backing, which has no facets). */
const paintOf = (i: number): GemPartPaint =>
  [palette.orbiters[0], palette.midLeft, palette.midRight, palette.orbiters[0], palette.orbiters[1], palette.orbiters[2], palette.orbiters[3], palette.top][i];

// ========================================
// TESTS
// ========================================
describe('RobotGem — draw-only renderer (docs/specs/GEM_POLYGON_ROBOTS.md §1.5, ORBITING_POLYGONS.md §1.3)', () => {
  it('draws the parts in z order: backing, mid--left, mid--right, four orbiters, top', () => {
    const groups = partGroups(draw());
    expect(groups).toHaveLength(8);
    groups.forEach((g, i) => {
      const [name] = parts[i];
      // The four orbiter inner parts no longer carry the corner class themselves (Task 5: that
      // moved to the new `.gem__orbiter--{corner}` wrapper) — they're bare `.gem__part`.
      if (name === 'orbiter') expect(g.getAttribute('class')).toBe('gem__part');
      else expect(g.getAttribute('class')).toContain(`gem__${name}`);
    });
  });

  it('places each part at its layout position', () => {
    partGroups(draw()).forEach((g, i) => {
      const { x, y } = parts[i][1];
      expect(g.getAttribute('transform')).toBe(`translate(${fmt(x)} ${fmt(y)})`);
    });
  });

  // Task 9a (Phase 39): facets are merged into one path per distinct fill, lines into one path per
  // part — the moving robot layer's per-frame cost tracks element count (docs/PERFORMANCE.md).
  it('facets: one .gem__facets path per distinct fill whose subpaths cover every outline edge once; none on the backing; one face each', () => {
    partGroups(draw()).forEach((g, i) => {
      const [name, part] = parts[i];
      const paths = [...g.querySelectorAll('.gem__facets')];
      expect(g.querySelectorAll('.gem__face')).toHaveLength(1);
      if (name === 'backing') {
        expect(paths).toHaveLength(0);
        return;
      }
      const fills = paintOf(i).facets;
      expect(paths.map((p) => p.getAttribute('fill'))).toEqual([...new Set(fills)]);
      expect(paths.flatMap((p) => subpaths(p.getAttribute('d')!))).toHaveLength(part.pts.length);
    });
  });

  it('each facet subpath is the quad between an outline edge and its inset edge, in the path of its own fill', () => {
    const top = partGroups(draw())[7];
    const { pts, inner } = gem.top;
    const path = [...top.querySelectorAll('.gem__facets')].find((p) => p.getAttribute('fill') === palette.top.facets[0])!;
    expect(subpaths(path.getAttribute('d')!)).toContain(quadPath([pts[0], pts[1], inner[1], inner[0]]).replace('Z', ''));
  });

  it('boundary lines: one .gem__lines path per part holding top 4, mids 2, orbiters 1 lines; none on the backing', () => {
    const want = [0, 2, 2, 1, 1, 1, 1, 4];
    partGroups(draw()).forEach((g, i) => {
      const paths = g.querySelectorAll('.gem__lines');
      expect(paths).toHaveLength(want[i] ? 1 : 0);
      if (want[i]) expect(paths[0].getAttribute('d')!.split('M').filter(Boolean)).toHaveLength(want[i]);
    });
  });

  it('exactly four lights (NOTE_LIGHT_COUNT), only inside the top, carrying lightOpacity', () => {
    const container = draw(palette, 0.37);
    const lights = container.querySelectorAll('.gem__light');
    expect(lights).toHaveLength(NOTE_LIGHT_COUNT);
    lights.forEach((L) => {
      expect(L.closest('.gem__top')).not.toBeNull();
      expect(L.getAttribute('opacity')).toBe('0.37');
    });
  });

  it('every fill and stroke is a string from the palette — the renderer computes no colour', () => {
    const allowed = new Set<string>(['none', palette.light, palette.backing.face, palette.backing.stroke]);
    [...palette.orbiters, palette.midLeft, palette.midRight, palette.top].forEach((p) =>
      [...p.facets, p.face, p.line, p.stroke].forEach((c) => allowed.add(c)),
    );
    draw().querySelectorAll('[fill], [stroke]').forEach((el) => {
      for (const attr of ['fill', 'stroke']) {
        const v = el.getAttribute(attr);
        if (v !== null) expect(allowed.has(v)).toBe(true);
      }
    });
  });

  it('a palette change reaches the matching elements (mid--left facets follow palette.midLeft)', () => {
    const groups = partGroups(draw());
    const fills = [...groups[1].querySelectorAll('.gem__facets')].map((f) => f.getAttribute('fill'));
    expect(fills).toEqual([...new Set(palette.midLeft.facets)]);
    expect(groups[7].querySelector('.gem__face')!.getAttribute('fill')).toBe(palette.top.face);
  });

  it('scales the whole robot about the canvas centre', () => {
    const W = gemWidth(gem);
    const root = draw(palette, 1, 0.8).querySelector('g.gem')!;
    expect(root.getAttribute('transform')).toBe(`translate(${W / 2} ${GEM_CANVAS_H / 2}) scale(0.8) translate(${-W / 2} ${-GEM_CANVAS_H / 2})`);
  });

  it('drawable element count is exactly Σ(distinct facet fills + face + one lines path + one strip path per part with lines) + 2 circles per light', () => {
    const container = draw();
    const drawn = container.querySelectorAll('polygon, polyline, path, circle').length;
    const bevelled = [gem.midLeft, gem.midRight, ...gem.orbiters, gem.top];
    const expected =
      1 + // backing face
      bevelled.reduce((n, p, i) => n + new Set(paintOf(i + 1).facets).size + 1 + (p.lines.length ? 1 : 0), 0) +
      gem.top.lights.length * 2 +
      bevelled.filter((p) => p.lines.length > 0).length; // one .gem__strip per part with a line (Phase 41 T5: Mids and Top too)
    expect(drawn).toBe(expected);
  });

  it('forwards ref to the root g.gem (the useOrbiterMotion GSAP scope, Task 8)', () => {
    const ref = createRef<SVGGElement>();
    const { container } = render(
      <svg>
        <RobotGem ref={ref} gem={gem} palette={palette} lightOpacity={0.5} scale={1} orbiters={ALL_FOUR_STATIC} />
      </svg>,
    );
    expect(ref.current).toBe(container.querySelector('g.gem'));
  });
});

// ========================================
// ORBITER DIALS — static (motion: false) path, Task 5
// ========================================
describe('RobotGem — static orbiters: count, cornerOrder, size, line width, strip (spec §1.3, Task 5)', () => {
  it('count 2, cornerOrder [3, 0, 1, 2] renders exactly .gem__orbiter--br and --tl, in that DOM order, between mid--right and top (Phase 40 amendment: docked, not between backing and mid)', () => {
    const container = draw(palette, 0.7, 0.9, { ...ALL_FOUR_STATIC, count: 2, cornerOrder: [3, 0, 1, 2] });
    const root = container.querySelector('g.gem')!;
    const orbiterWrappers = [...root.querySelectorAll(':scope > .gem__orbiter')];
    expect(orbiterWrappers.map((g) => g.getAttribute('class'))).toEqual([
      'gem__orbiter gem__orbiter--br',
      'gem__orbiter gem__orbiter--tl',
    ]);

    const children = [...root.children];
    const midRightIndex = children.findIndex((c) => c.classList.contains('gem__mid--right'));
    const topIndex = children.findIndex((c) => c.classList.contains('gem__top'));
    const orbiterIndices = children
      .map((c, i) => (c.classList.contains('gem__orbiter') ? i : -1))
      .filter((i) => i >= 0);
    expect(orbiterIndices.every((i) => i > midRightIndex && i < topIndex)).toBe(true);
  });

  it.each([1, 2, 3, 4] as const)('count %d shows the first %d corners of cornerOrder, no more', (count) => {
    const cornerOrder = [2, 3, 1, 0];
    const container = draw(palette, 0.7, 0.9, { ...ALL_FOUR_STATIC, count, cornerOrder });
    const wrappers = [...container.querySelectorAll('.gem__orbiter')];
    expect(wrappers).toHaveLength(count);
    const expectedCorners = cornerOrder.slice(0, count).map((c) => ['tl', 'tr', 'bl', 'br'][c]);
    expect(wrappers.map((w) => w.getAttribute('class'))).toEqual(expectedCorners.map((c) => `gem__orbiter gem__orbiter--${c}`));
  });

  it('.gem__orbiter-local carries scale(0.75) for size 0.75, transform-origin at the part centre', () => {
    const container = draw(palette, 0.7, 0.9, { ...ALL_FOUR_STATIC, size: 0.75 });
    const local = container.querySelector('.gem__orbiter--tl .gem__orbiter-local')!;
    expect(local.getAttribute('transform')).toBe('scale(0.75)');
    const part = gem.orbiters[0];
    const cx = Number((part.x + part.w / 2).toFixed(2));
    const cy = Number((part.y + part.h / 2).toFixed(2));
    expect((local as HTMLElement).style.transformOrigin).toBe(`${cx}px ${cy}px`);
  });

  it('a different size value produces a different scale() factor, 2 dp', () => {
    const container = draw(palette, 0.7, 0.9, { ...ALL_FOUR_STATIC, size: 1.25 });
    const local = container.querySelector('.gem__orbiter--tl .gem__orbiter-local')!;
    expect(local.getAttribute('transform')).toBe('scale(1.25)');
  });

  it('every orbiter .gem__lines is ORBITER_LINE_WIDTH (1) wide', () => {
    expect(ORBITER_LINE_WIDTH).toBe(1);
    const container = draw();
    const lines = [...container.querySelectorAll('.gem__orbiter .gem__lines')];
    expect(lines).toHaveLength(4);
    lines.forEach((el) => expect(el.getAttribute('stroke-width')).toBe('1'));
  });

  it('each orbiter strip is half the line wide (0.5) at ORBITER_STRIP_OPACITY (0.8), on the same path in palette.light', () => {
    expect(ORBITER_STRIP_OPACITY).toBe(0.8);
    const container = draw();
    ['tl', 'tr', 'bl', 'br'].forEach((corner) => {
      const lines = container.querySelector(`.gem__orbiter--${corner} .gem__lines`)!;
      const strips = container.querySelectorAll(`.gem__orbiter--${corner} .gem__strip`);
      expect(strips).toHaveLength(1);
      expect(strips[0].getAttribute('d')).toBe(lines.getAttribute('d'));
      expect(strips[0].getAttribute('stroke')).toBe(palette.light);
      expect(strips[0].getAttribute('stroke-width')).toBe('0.5'); // 1 / 2
      expect(strips[0].getAttribute('opacity')).toBe(String(ORBITER_STRIP_OPACITY));
    });
  });
});

// ========================================
// BODY LINES — one fixed width on Top and both Mids (backlog 85)
// ========================================
describe('RobotGem — body lines: one fixed width and lit strips', () => {
  const LINES: Array<[string, string]> = [
    ['.gem__top', 'top'],
    ['.gem__mid--left', 'midLeft'],
    ['.gem__mid--right', 'midRight'],
  ];

  it('every body part .gem__lines is BODY_LINE_WIDTH (0.8) wide', () => {
    expect(BODY_LINE_WIDTH).toBe(0.8);
    const container = draw();
    for (const [sel] of LINES) {
      expect(container.querySelector(`${sel} .gem__lines`)!.getAttribute('stroke-width')).toBe('0.8');
    }
  });

  it('one .gem__strip per body part: same d as its .gem__lines, palette.light, 0.4 wide (half of 0.8), BODY_STRIP_OPACITY (0.6), round caps', () => {
    expect(BODY_STRIP_OPACITY).toBe(0.6);
    const container = draw();
    for (const [sel] of LINES) {
      const lines = container.querySelector(`${sel} .gem__lines`)!;
      const strips = container.querySelectorAll(`${sel} .gem__strip`);
      expect(strips).toHaveLength(1);
      const strip = strips[0];
      expect(strip.getAttribute('d')).toBe(lines.getAttribute('d'));
      expect(strip.getAttribute('stroke')).toBe(palette.light);
      expect(strip.getAttribute('stroke-width')).toBe('0.4');
      expect(strip.getAttribute('opacity')).toBe('0.6');
      expect(strip.getAttribute('fill')).toBe('none');
      expect(strip.getAttribute('stroke-linecap')).toBe('round');
    }
  });

  it('the strip sits directly after its .gem__lines and before the lights (z order)', () => {
    const container = draw();
    const top = container.querySelector('.gem__top')!;
    const classes = [...top.children].map((c) => c.getAttribute('class'));
    const linesAt = classes.indexOf('gem__lines');
    expect(classes[linesAt + 1]).toBe('gem__strip');
    expect(classes.indexOf('gem__light')).toBeGreaterThan(linesAt + 1);
  });

  it('motion: true draws the same widths', () => {
    const container = draw(palette, 0.7, 0.9, MOTION);
    expect(container.querySelector('.gem__top .gem__strip')).not.toBeNull();
    expect(container.querySelector('.gem__mid--left .gem__lines')!.getAttribute('stroke-width')).toBe('0.8');
    expect(container.querySelector('.gem__orbiter--tl .gem__lines')!.getAttribute('stroke-width')).toBe('1');
  });
});

// ========================================
// NO HALO — the halo waves went with the stations (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.9, roadmap 107 Task 30)
// ========================================
describe('RobotGem — no halo waves (roadmap 107 Task 30)', () => {
  it('in motion mode nothing sits between the backing and mid--left: no defs, no waves, no trail gradients', () => {
    const container = draw(palette, 0.7, 0.9, MOTION);
    const kids = [...container.querySelector('g.gem')!.children];
    const backingAt = kids.findIndex((c) => c.classList.contains('gem__backing'));
    expect(kids[backingAt + 1].classList.contains('gem__mid--left')).toBe(true);
    expect(container.querySelector('.gem__waves, .gem__wave')).toBeNull();
    expect(container.querySelector('defs, linearGradient')).toBeNull();
  });

  it('on cards, nothing sits between the backing and mid--left either', () => {
    const kids = [...draw().querySelector('g.gem')!.children];
    const backingAt = kids.findIndex((c) => c.classList.contains('gem__backing'));
    expect(kids[backingAt + 1].classList.contains('gem__mid--left')).toBe(true);
  });
});

// ========================================
// MOTION MODE — docked, GSAP-owned (Phase 40 amendment: single copy per corner, no depth twins)
// ========================================
const MOTION: RobotGemOrbiters = {
  size: 1.1, // ignored in motion mode — no React scale
  count: 2, // ignored in motion mode — all 4 copies present regardless
  cornerOrder: [0, 1, 2, 3],
  motion: true,
};

describe('RobotGem — motion mode: docked orbiters, GSAP-owned (Phase 40 amendment)', () => {
  it('renders exactly 4 .gem__orbiter (one per corner), ignoring count and size', () => {
    const container = draw(palette, 0.7, 0.9, MOTION);
    const wrappers = [...container.querySelectorAll('.gem__orbiter')];
    expect(wrappers).toHaveLength(4);
    expect(wrappers.map((w) => w.getAttribute('class')).sort()).toEqual(
      ['tl', 'tr', 'bl', 'br'].map((c) => `gem__orbiter gem__orbiter--${c}`).sort(),
    );
  });

  it('DOM order: backing, mid--left, mid--right, 4 orbiters, top', () => {
    const container = draw(palette, 0.7, 0.9, MOTION);
    const root = container.querySelector('g.gem')!;
    const roles = [...root.children].map((c) => {
      if (c.classList.contains('gem__orbiter')) return 'orbiter';
      if (c.classList.contains('gem__backing')) return 'backing';
      if (c.classList.contains('gem__mid--left')) return 'mid--left';
      if (c.classList.contains('gem__mid--right')) return 'mid--right';
      if (c.classList.contains('gem__top')) return 'top';
      return 'unknown';
    });
    expect(roles).toEqual(['backing', 'mid--left', 'mid--right', 'orbiter', 'orbiter', 'orbiter', 'orbiter', 'top']);
  });

  it('no .gem__orbiter or .gem__orbiter-local carries a transform, style, display or opacity attribute; the inner corner group keeps its translate', () => {
    const container = draw(palette, 0.7, 0.9, MOTION);
    container.querySelectorAll('.gem__orbiter, .gem__orbiter-local').forEach((el) => {
      expect(el.getAttribute('transform')).toBeNull();
      expect(el.getAttribute('style')).toBeNull();
      expect(el.getAttribute('display')).toBeNull();
      expect(el.getAttribute('opacity')).toBeNull();
    });
    const part = gem.orbiters[0];
    const inner = container.querySelector('.gem__orbiter--tl .gem__part')!;
    expect(inner.getAttribute('transform')).toBe(`translate(${fmt(part.x)} ${fmt(part.y)})`);
  });

  it('each of the 4 copies has its own strip and lines at the fixed orbiter width and opacity', () => {
    const container = draw(palette, 0.7, 0.9, MOTION);
    container.querySelectorAll('.gem__orbiter').forEach((wrapper) => {
      const lines = wrapper.querySelector('.gem__lines')!;
      const strip = wrapper.querySelector('.gem__strip')!;
      expect(lines.getAttribute('stroke-width')).toBe('1');
      expect(strip.getAttribute('d')).toBe(lines.getAttribute('d'));
      expect(strip.getAttribute('stroke')).toBe(palette.light);
      expect(strip.getAttribute('stroke-width')).toBe('0.5');
      expect(strip.getAttribute('opacity')).toBe('0.8');
    });
  });

  it('motion: false output keeps the same DOM order and class list as motion mode, with only the shown orbiters', () => {
    const container = draw();
    const root = container.querySelector('g.gem')!;
    expect([...root.children].map((c) => c.getAttribute('class') ?? c.tagName)).toEqual([
      'gem__part gem__backing',
      'gem__part gem__mid gem__mid--left',
      'gem__part gem__mid gem__mid--right',
      'gem__orbiter gem__orbiter--tl',
      'gem__orbiter gem__orbiter--tr',
      'gem__orbiter gem__orbiter--bl',
      'gem__orbiter gem__orbiter--br',
      'gem__part gem__top',
    ]);
  });
});

// ========================================
// POWER — the world body's flat underlay and the two power levels (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4)
// ========================================
// The power tween (usePowerMotion) writes two CSS custom properties on the root. The facets read one as their opacity
// over a flat underlay in the face colour, so lowering it flattens the bevel toward the face (the contrast, without a
// render); the lights read the other through one wrapper group. A body with no power handle (a card, the avatar) draws
// neither.
describe('RobotGem — power: the flat underlay and the power levels (Task 24h)', () => {
  const bevelled = (c: HTMLElement) => [...c.querySelectorAll('.gem__mid, .gem__orbiter-local > .gem__part, .gem__top')];

  function drawPowered(power: boolean) {
    const { container } = render(
      <svg>
        <RobotGem gem={gem} palette={palette} lightOpacity={0.7} scale={1} orbiters={MOTION} power={power} />
      </svg>,
    );
    return container;
  }

  it('each bevelled part draws one underlay, its outline in the face colour, beneath its facets', () => {
    const container = drawPowered(true);
    const partsDrawn = bevelled(container);
    expect(partsDrawn).toHaveLength(7);
    for (const part of partsDrawn) {
      const underlays = part.querySelectorAll(':scope > .gem__underlay');
      expect(underlays).toHaveLength(1);
      const underlay = underlays[0];
      expect(underlay.getAttribute('fill')).toBe(part.querySelector(':scope > .gem__face')?.getAttribute('fill'));
      expect(underlay.getAttribute('stroke')).toBeNull();
      const facets = part.querySelector(':scope > .gem__facets');
      expect(facets).not.toBeNull();
      expect(underlay.compareDocumentPosition(facets!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    const top = container.querySelector('.gem__top > .gem__underlay');
    expect(top?.getAttribute('points')).toBe(
      gem.top.pts.map(([x, y]) => `${Number(x.toFixed(2))},${Number(y.toFixed(2))}`).join(' '),
    );
  });

  it('the facets read the facet power level, and the lights sit in one group that reads the light power level', () => {
    const container = drawPowered(true);
    const facets = [...container.querySelectorAll<SVGPathElement>('.gem__facets')];
    expect(facets.length).toBeGreaterThan(0);
    for (const f of facets) expect(f.style.getPropertyValue('opacity')).toBe(`var(${POWER_FACET_VAR}, 1)`);
    const group = container.querySelectorAll<SVGGElement>('.gem__lights');
    expect(group).toHaveLength(1);
    expect(group[0].style.getPropertyValue('opacity')).toBe(`var(${POWER_LIGHT_VAR}, 1)`);
    expect(group[0].querySelectorAll('.gem__light')).toHaveLength(container.querySelectorAll('.gem__light').length);
  });

  it('without power: no underlay, no lights group, and the facets carry no power level', () => {
    const container = drawPowered(false);
    expect(container.querySelectorAll('.gem__underlay')).toHaveLength(0);
    expect(container.querySelectorAll('.gem__lights')).toHaveLength(0);
    for (const f of container.querySelectorAll<SVGPathElement>('.gem__facets')) expect(f.style.getPropertyValue('opacity')).toBe('');
  });
});

// ========================================
// NOTE LIGHTS — each of the Top's four lights reads its own flash level (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4)
// ========================================
// On a power body each light's circles sit in an inner group marked with its number from the left (Task 33g), which
// useNoteLights writes its level on as the group's own opacity (Task 27h). RobotGem gives the group no opacity
// or fill style, so it reads 1 until written and a re-render never undoes a write. The light's own group keeps the dial
// (`lightOpacity`), so the flash multiplies the dial and never sets it.
describe('RobotGem — the note lights (Tasks 27d, 27h, 33g)', () => {
  function draw(g: typeof gem, power: boolean) {
    const { container } = render(
      <svg>
        <RobotGem gem={g} palette={gemPalette(g, '#41ad9f', 1, [1, 0.15], 20)} lightOpacity={0.7} scale={1} orbiters={MOTION} power={power} />
      </svg>,
    );
    return container;
  }

  /** Each light's inner group's number, with its core circle's centre. The group carries no opacity
   *  and no fill style of its own. */
  function sidesByX(container: HTMLElement): Array<{ cx: number; cy: number; side: string | null }> {
    return [...container.querySelectorAll<SVGGElement>('.gem__light')].map((L) => {
      const inner = L.querySelectorAll<SVGGElement>(':scope > g.gem__note-light');
      expect(inner).toHaveLength(1);
      expect(inner[0].querySelectorAll('circle')).toHaveLength(2);
      expect(inner[0].style.getPropertyValue('opacity')).toBe('');
      expect(inner[0].style.getPropertyValue('fill')).toBe('');
      expect(inner[0].getAttribute('opacity')).toBeNull();
      const circle = inner[0].querySelector('circle')!;
      return { cx: Number(circle.getAttribute('cx')), cy: Number(circle.getAttribute('cy')), side: inner[0].getAttribute(NOTE_LIGHT_ATTR) };
    });
  }

  /** The same gem with its Top's lights in the order given. */
  const withLights = (lights: GemPart['lights']) => ({ ...gem, top: { ...gem.top, lights } });

  it('a power body’s four lights each hold one inner group, numbered 0 to 3 by x, whatever the list’s order', () => {
    const byXPts: GemPart['lights'] = [[5, 5], [10, 8], [15, 3], [20, 9]];
    // Three orders of the same four lights, so the number is found by x, not by place in the list.
    for (const order of [byXPts, [...byXPts].reverse(), [byXPts[2], byXPts[0], byXPts[3], byXPts[1]]]) {
      const sides = sidesByX(draw(withLights(order), true));
      expect(sides).toHaveLength(4);
      const byX = [...sides].sort((p, q) => p.cx - q.cx);
      expect(byX.map((s) => s.side)).toEqual(['0', '1', '2', '3']);
    }
  });

  it('two lights at the same x: the smaller y has the lower number', () => {
    const sides = sidesByX(draw(withLights([[10, 9], [10, 4], [20, 5], [5, 5]]), true));
    expect(sides.map((s) => [s.cx, s.cy, s.side])).toEqual([
      [10, 9, '2'],
      [10, 4, '1'],
      [20, 5, '3'],
      [5, 5, '0'],
    ]);
  });

  it('the seeded gem’s own four lights are numbered 0 to 3 once each', () => {
    const sides = sidesByX(draw(gem, true));
    expect(sides.map((s) => s.side).sort()).toEqual(['0', '1', '2', '3']);
  });

  it('the light’s own group keeps the dial opacity; the flash sits inside it', () => {
    const container = draw(gem, true);
    for (const L of container.querySelectorAll<SVGGElement>('.gem__light')) {
      expect(L.getAttribute('opacity')).toBe('0.7');
      expect(L.style.getPropertyValue('opacity')).toBe('');
    }
  });

  it('a body without power draws four lights and holds no inner group', () => {
    const container = draw(gem, false);
    expect(container.querySelectorAll('.gem__light')).toHaveLength(NOTE_LIGHT_COUNT);
    expect(container.querySelectorAll('g.gem__note-light')).toHaveLength(0);
  });

  // Task 33e (§1.15 step 4, amended 2026-12-29): the hook writes a note's colour as the group's fill style, which the
  // circles inherit, so on a power body they carry none of their own; the group's fill attribute is the light colour
  // before any note. The world body's lights are NOTE_LIGHT_SCALE times the plain ones.
  it('a power body’s note lights: the group wears the light colour, its circles no fill, at NOTE_LIGHT_SCALE the plain radii', () => {
    const palette = gemPalette(gem, '#41ad9f', 1, [1, 0.15], 20);
    const radii = (c: HTMLElement) =>
      [...c.querySelectorAll<SVGGElement>('.gem__light')].map((L) =>
        [...L.querySelectorAll('circle')].map((ci) => Number(ci.getAttribute('r'))),
      );
    const plain = draw(gem, false);
    for (const ci of plain.querySelectorAll('.gem__light circle')) expect(ci.getAttribute('fill')).toBe(palette.light);
    const plainRadii = radii(plain);

    const powered = draw(gem, true);
    for (const inner of powered.querySelectorAll('g.gem__note-light')) {
      expect(inner.getAttribute('fill')).toBe(palette.light);
      for (const ci of inner.querySelectorAll('circle')) expect(ci.getAttribute('fill')).toBeNull();
    }
    expect(radii(powered)).toEqual(plainRadii.map((rs) => rs.map((r) => r * NOTE_LIGHT_SCALE)));
  });

  it('a power body’s note lights ease a change of colour over the flash’s rise (Task 38b)', () => {
    for (const inner of draw(gem, true).querySelectorAll<SVGGElement>('g.gem__note-light')) {
      expect(inner.style.getPropertyValue('transition')).toBe(`fill ${NOTE_LIGHT_RISE_SECONDS}s`);
    }
  });

  it('a re-render keeps the level and colour the hook wrote', () => {
    const body = (lightOpacity: number) => (
      <svg>
        <RobotGem gem={gem} palette={gemPalette(gem, '#41ad9f', 1, [1, 0.15], 20)} lightOpacity={lightOpacity} scale={1} orbiters={MOTION} power />
      </svg>
    );
    const { container, rerender } = render(body(0.7));
    const inner = container.querySelector<SVGGElement>('g.gem__note-light')!;
    inner.style.opacity = '0.5';
    inner.style.fill = 'rgb(1, 2, 3)';
    rerender(body(0.4));
    expect(container.querySelector('.gem__light')!.getAttribute('opacity')).toBe('0.4');
    expect(container.querySelector('g.gem__note-light')).toBe(inner);
    expect(inner.style.getPropertyValue('opacity')).toBe('0.5');
    expect(inner.style.getPropertyValue('fill')).toBe('rgb(1, 2, 3)');
  });
});

describe('RobotGem — the glow around the body (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15, Task 27a)', () => {
  const GLOW: RobotGemGlow = { color: '#ae5378', dim: 0.5, filterId: 'glow-r1' };

  function drawGlow(glow?: RobotGemGlow, g = gem) {
    const { container } = render(
      <svg>
        <RobotGem gem={g} palette={gemPalette(g, '#41ad9f', 1, [1, 0.15], 20)} lightOpacity={0.7} scale={1} orbiters={MOTION} power glow={glow} />
      </svg>,
    );
    return container;
  }

  /** A part's outline in canvas coordinates, as one closed subpath's points. */
  const outline = (p: GemPart) => p.pts.map(([x, y]) => [fmt(x + p.x), fmt(y + p.y)]);
  /** The closed subpaths of a path's d, each as its points. */
  const subpathPoints = (d: string) =>
    d.split('Z').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/[ML]/g, ' ').trim().split(/\s+/).map((pt) => pt.split(',').map(Number)));
  const shapes = (c: HTMLElement) => [...c.querySelectorAll<SVGPathElement>('g.gem__glow > path')];
  const blurOf = (c: HTMLElement) => c.querySelector('g.gem__glow feGaussianBlur, g.gem__glow fegaussianblur');

  it('with a glow, g.gem__glow is the first child of g.gem, before the backing', () => {
    const root = drawGlow(GLOW).querySelector('g.gem')!;
    const kids = [...root.children];
    expect(kids[0].classList.contains('gem__glow')).toBe(true);
    expect(kids[1].classList.contains('gem__backing')).toBe(true);
    expect(root.querySelectorAll('.gem__glow')).toHaveLength(1);
  });

  it('it is one path tracing the backing, both Mids and the Top in canvas coordinates, and no orbiter', () => {
    const paths = shapes(drawGlow(GLOW));
    expect(paths).toHaveLength(1);
    expect(subpathPoints(paths[0].getAttribute('d')!)).toEqual([gem.backing, gem.midLeft, gem.midRight, gem.top].map(outline));
  });

  it('a different seed traces its own contour', () => {
    const other = getRobotGem(7);
    const d = shapes(drawGlow(GLOW, other))[0].getAttribute('d')!;
    expect(subpathPoints(d)).toEqual([other.backing, other.midLeft, other.midRight, other.top].map(outline));
    expect(d).not.toBe(shapes(drawGlow(GLOW))[0].getAttribute('d'));
  });

  it('the path is filled and stroked GLOW_SPREAD out, round-joined, at GLOW_OPACITY, its paint inherited from the group', () => {
    const path = shapes(drawGlow(GLOW))[0];
    expect(Number(path.getAttribute('stroke-width'))).toBe(2 * GLOW_SPREAD);
    expect(path.getAttribute('stroke-linejoin')).toBe('round');
    expect(Number(path.getAttribute('opacity'))).toBe(GLOW_OPACITY);
    expect(path.getAttribute('fill')).toBeNull();
    expect(path.getAttribute('stroke')).toBeNull();
  });

  it('the path is blurred by its own Gaussian blur of GLOW_BLUR, over the whole canvas so the blur is never clipped', () => {
    const container = drawGlow(GLOW);
    const filter = container.querySelector('g.gem__glow filter')!;
    expect(filter.getAttribute('id')).toBe('glow-r1');
    expect(filter.getAttribute('filterUnits')).toBe('userSpaceOnUse');
    expect([filter.getAttribute('x'), filter.getAttribute('y'), filter.getAttribute('width'), filter.getAttribute('height')].map(Number)).toEqual([
      0,
      0,
      gemWidth(gem),
      GEM_CANVAS_H,
    ]);
    const blur = blurOf(container)!;
    expect(blur.parentElement).toBe(filter);
    expect(Number(blur.getAttribute('stdDeviation'))).toBe(GLOW_BLUR);
    expect(shapes(container)[0].getAttribute('filter')).toBe('url(#glow-r1)');
  });

  it('the blur stays inside the canvas: the body plus the spread and three blur widths fit', () => {
    // 21286285: the least room at the sides over 5000 seeds (16.003 canvas units), the widest body.
    for (const g of [gem, getRobotGem(7), getRobotGem(21286285)]) {
      const parts = [g.backing, g.midLeft, g.midRight, g.top];
      const margin = GLOW_SPREAD + 3 * GLOW_BLUR;
      expect(Math.min(...parts.map((p) => p.y)) - margin).toBeGreaterThanOrEqual(0);
      expect(Math.max(...parts.map((p) => p.y + p.h)) + margin).toBeLessThanOrEqual(GEM_CANVAS_H);
      expect(Math.min(...parts.map((p) => p.x)) - margin).toBeGreaterThanOrEqual(0);
      expect(Math.max(...parts.map((p) => p.x + p.w)) + margin).toBeLessThanOrEqual(gemWidth(g));
    }
  });

  it('the group carries the colour as its fill and stroke style, which ease', () => {
    const group = drawGlow(GLOW).querySelector<SVGGElement>('g.gem__glow')!;
    expect(group.style.getPropertyValue('fill')).toBe('rgb(174, 83, 120)'); // #ae5378, as the style reads it
    expect(group.style.getPropertyValue('stroke')).toBe('rgb(174, 83, 120)');
    expect(group.style.getPropertyValue('transition')).toBe(`fill ${GLOW_RECOLOUR_SECONDS}s, stroke ${GLOW_RECOLOUR_SECONDS}s`);
  });

  it("the group's opacity is the battery dim times the glow's power level alone: the glow is steady (Task 27d)", () => {
    const group = drawGlow(GLOW).querySelector<SVGGElement>('g.gem__glow')!;
    expect(group.style.getPropertyValue('opacity')).toBe(`calc(0.5 * var(${POWER_GLOW_VAR}, 1))`);
  });

  it('a new colour re-renders the group', () => {
    const { container, rerender } = render(
      <svg>
        <RobotGem gem={gem} palette={palette} lightOpacity={0.7} scale={1} orbiters={MOTION} power glow={GLOW} />
      </svg>,
    );
    rerender(
      <svg>
        <RobotGem gem={gem} palette={palette} lightOpacity={0.7} scale={1} orbiters={MOTION} power glow={{ ...GLOW, color: '#123456' }} />
      </svg>,
    );
    const group = container.querySelector<SVGGElement>('g.gem__glow')!;
    expect(group.style.getPropertyValue('fill')).toBe('rgb(18, 52, 86)'); // #123456
    expect(group.style.getPropertyValue('stroke')).toBe('rgb(18, 52, 86)');
  });

  it('without a glow, none is drawn, no filter anywhere, and nothing comes before the backing', () => {
    const container = drawGlow(undefined);
    expect(container.querySelector('.gem__glow')).toBeNull();
    expect(container.querySelector('filter')).toBeNull();
    expect(container.querySelector('g.gem')!.children[0].classList.contains('gem__backing')).toBe(true);
  });

  it('the filter is the glow’s alone: nothing else in the gem carries one, and the glow has no gradient', () => {
    const container = drawGlow(GLOW);
    expect(container.querySelectorAll('filter')).toHaveLength(1);
    for (const el of container.querySelectorAll('g.gem *')) {
      if (el.closest('.gem__glow')) continue;
      expect(el.getAttribute('filter')).toBeNull();
    }
    expect(container.querySelector('g.gem__glow linearGradient, g.gem__glow radialGradient')).toBeNull();
    expect(container.querySelectorAll('radialGradient')).toHaveLength(0);
  });
});
