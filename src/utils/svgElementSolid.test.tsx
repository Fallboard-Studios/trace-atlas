// ========================================
// IMPORTS
// ========================================
import { describe, it, expect } from 'vitest';
import Alea from 'alea';
import type { ReactNode } from 'react';

import { svgElementSolid, type SolidShape } from './svgElementSolid';
import { svgElementExtent } from './svgElementExtent';
import { ROOFTOP_RENDERERS } from '../components/actors/greebles/rooftopGreebles';
import type { GreebleRendererContext, RooftopGreeble } from '../components/actors/greebles/greebleTypes';
import { SCENERY_RENDERERS, SCENERY_GEM_ACCENTS } from '../components/actors/scenery/Scenery';
import { deriveSceneryParams } from '../components/actors/scenery/sceneryParams';
import type { SceneryContext } from '../components/actors/scenery/sceneryTypes';
import { ActorType, type Actor, type SceneryKind } from '../types/Actor';

// ========================================
// HELPERS
// ========================================
const FILL = '#345';

const solidAt = (shapes: readonly SolidShape[], x: number, y: number) => shapes.some((s) => s.contains(x, y));

/**
 * Sample a grid over `area` and check the shapes contain a point exactly when `margin` says it is
 * inside (> 0) and not when outside (< 0). Points within `edge` of the boundary are not judged.
 */
function expectRegion(
  node: ReactNode,
  margin: (x: number, y: number) => number,
  area: { x0: number; y0: number; x1: number; y1: number },
  edge = 0.05,
) {
  const shapes = svgElementSolid(node);
  let inside = 0;
  let outside = 0;
  for (let x = area.x0; x <= area.x1; x += 0.37) {
    for (let y = area.y0; y <= area.y1; y += 0.41) {
      const m = margin(x, y);
      if (Math.abs(m) < edge) continue;
      expect(solidAt(shapes, x, y), `(${x.toFixed(2)}, ${y.toFixed(2)})`).toBe(m > 0);
      if (m > 0) inside++;
      else outside++;
    }
  }
  // The grid really straddles the shape.
  expect(inside).toBeGreaterThan(20);
  expect(outside).toBeGreaterThan(20);
}

/** Inside an axis-aligned box: the distance to its nearest side, negative outside. */
const boxMargin = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) =>
  Math.min(x - x0, x1 - x, y - y0, y1 - y);

/** Inside a convex polygon given clockwise on screen (y down): the least signed edge distance. */
const convexMargin = (pts: [number, number][]) => (x: number, y: number) =>
  Math.min(...pts.map(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay);
  }));

const COLORS = { body: { h: 0, s: 0, l: 50 }, accent: { h: 180, s: 50, l: 50 }, greeble: { h: 0, s: 0, l: 40 }, illuminated: { h: 50, s: 80, l: 70 } };

// ========================================
// TESTS — SHAPES
// ========================================
describe('svgElementSolid — each shape contains exactly the points inside it (roadmap 107 Task 3)', () => {
  it('a rect', () => {
    expectRegion(<rect x={10} y={20} width={30} height={8} fill={FILL} />, boxMargin(10, 20, 40, 28), { x0: 0, y0: 10, x1: 50, y1: 40 });
  });

  it('a circle — not the corners of its box', () => {
    const node = <circle cx={20} cy={30} r={10} fill={FILL} />;
    expectRegion(node, (x, y) => 10 - Math.hypot(x - 20, y - 30), { x0: 5, y0: 15, x1: 35, y1: 45 });
    expect(solidAt(svgElementSolid(node), 11.5, 21.5)).toBe(false);
  });

  it('an ellipse, and one under a rotate', () => {
    expectRegion(<ellipse cx={0} cy={0} rx={12} ry={4} fill={FILL} />,
      (x, y) => 1 - Math.hypot(x / 12, y / 4), { x0: -15, y0: -6, x1: 15, y1: 6 }, 0.02);
    // Turned 90° about the origin: tall, not wide.
    expectRegion(<g transform="rotate(90 0 0)"><ellipse cx={0} cy={0} rx={12} ry={4} fill={FILL} /></g>,
      (x, y) => 1 - Math.hypot(x / 4, y / 12), { x0: -6, y0: -15, x1: 6, y1: 15 }, 0.02);
  });

  it('a polygon — a point in its box but outside it is not contained', () => {
    // A right triangle: (0,0) → (20,0) → (0,20), clockwise on screen.
    const node = <polygon points="0,0 20,0 0,20" fill={FILL} />;
    expectRegion(node, convexMargin([[0, 0], [20, 0], [0, 20]]), { x0: -5, y0: -5, x1: 25, y1: 25 });
    expect(solidAt(svgElementSolid(node), 15, 15)).toBe(false);
  });

  it('a concave polygon leaves its notch empty', () => {
    // A U: the notch x 10..20, y 0..20 is air.
    const shapes = svgElementSolid(<polygon points="0,0 10,0 10,20 20,20 20,0 30,0 30,30 0,30" fill={FILL} />);
    expect(solidAt(shapes, 5, 5)).toBe(true);
    expect(solidAt(shapes, 15, 10)).toBe(false);
    expect(solidAt(shapes, 15, 25)).toBe(true);
    expect(solidAt(shapes, 25, 5)).toBe(true);
  });

  it("a rotated group's rect, through nested rotations", () => {
    // 40 × 10 turned 90° about the origin covers x −10..0, y 0..40; its unturned place is air.
    const node = <g transform="rotate(90 0 0)"><rect x={0} y={0} width={40} height={10} fill={FILL} /></g>;
    expectRegion(node, boxMargin(-10, 0, 0, 40), { x0: -20, y0: -10, x1: 45, y1: 50 });
    expect(solidAt(svgElementSolid(node), 20, 5)).toBe(false);
    // 45° then 45° about (50, 50) is 90°.
    const nested = (
      <g transform="rotate(45 50 50)">
        <g transform="rotate(45, 50, 50)"><rect x={50} y={50} width={40} height={10} fill={FILL} /></g>
      </g>
    );
    expectRegion(nested, boxMargin(40, 50, 50, 90), { x0: 30, y0: 40, x1: 100, y1: 100 });
  });

  it('an M/L/A/Z path — the dome over its chord, not the corners of its box', () => {
    // Along the chord y = 10 from (0,10) to (20,10), then the arc back to (0,10) over the top.
    const node = <path d="M 0,10 L 20,10 A 10,10 0 0 0 0,10 Z" fill={FILL} />;
    expect(svgElementExtent(node)).toEqual({ x0: 0, y0: 0, x1: 20, y1: 10 });
    expectRegion(node, (x, y) => Math.min(10 - Math.hypot(x - 10, y - 10), 10 - y), { x0: -3, y0: -3, x1: 23, y1: 15 });
    expect(solidAt(svgElementSolid(node), 1, 1)).toBe(false);
  });

  it('a path of two subpaths fills both, and a straight-line path is a polygon', () => {
    const shapes = svgElementSolid(<path d="M 0,0 L 10,0 L 10,10 L 0,10 Z M 20,0 L 30,0 L 30,10 Z" fill={FILL} />);
    expect(solidAt(shapes, 5, 5)).toBe(true);
    expect(solidAt(shapes, 15, 5)).toBe(false);
    expect(solidAt(shapes, 28, 2)).toBe(true);
    expect(solidAt(shapes, 22, 8)).toBe(false);
  });

  it("each shape's extent is its drawn box, and a stroke adds nothing", () => {
    const node = <rect x={0} y={0} width={10} height={10} fill={FILL} stroke="#000" strokeWidth={6} />;
    const [shape] = svgElementSolid(node);
    expect(shape.extent).toEqual({ x0: 0, y0: 0, x1: 10, y1: 10 });
    expect(shape.contains(5, 5)).toBe(true);
    expect(shape.contains(-2, 5)).toBe(false);
    expect(shape.contains(5, 12)).toBe(false);
  });

  it('one shape per filled element, through fragments, arrays, groups and function components', () => {
    function Box({ w }: { w: number }) {
      return <rect x={0} y={0} width={w} height={1} fill={FILL} />;
    }
    const shapes = svgElementSolid(
      <>
        <g><Box w={7} /></g>
        {[<circle key="c" cx={100} cy={0} r={4} fill={FILL} />]}
        <polygon points="0,50 5,60 -3,55" fill={FILL} />
      </>,
    );
    expect(shapes.map((s) => s.extent)).toEqual([
      { x0: 0, y0: 0, x1: 7, y1: 1 },
      { x0: 96, y0: -4, x1: 104, y1: 4 },
      { x0: -3, y0: 50, x1: 5, y1: 60 },
    ]);
  });

  it("a fill inherited from a group counts; an element's own fill wins over the group's", () => {
    expect(svgElementSolid(<g fill={FILL}><rect x={0} y={0} width={4} height={4} /></g>)).toHaveLength(1);
    expect(svgElementSolid(<g fill="none"><rect x={0} y={0} width={4} height={4} fill={FILL} /></g>)).toHaveLength(1);
    expect(svgElementSolid(<g fill={FILL}><rect x={0} y={0} width={4} height={4} fill="none" /></g>)).toEqual([]);
  });
});

// ========================================
// TESTS — NOT SOLID
// ========================================
describe('svgElementSolid — what is not solid', () => {
  const rect = (props: Record<string, unknown>) => <rect x={0} y={0} width={10} height={10} {...props} />;

  it('nothing drawn → no shapes', () => {
    expect(svgElementSolid(null)).toEqual([]);
    expect(svgElementSolid(<g />)).toEqual([]);
  });

  it('fill="none" and no fill — a stroke-only shape is air', () => {
    expect(svgElementSolid(rect({ fill: 'none', stroke: '#000', strokeWidth: 4 }))).toEqual([]);
    expect(svgElementSolid(rect({ stroke: '#000', strokeWidth: 4 }))).toEqual([]);
    expect(svgElementSolid(<path d="M 0,0 A 5,5 0 0 1 10,0" fill="none" stroke="#000" />)).toEqual([]);
  });

  it('opacity or fill-opacity under 1, its own or a group’s', () => {
    expect(svgElementSolid(rect({ fill: FILL, opacity: 0.5 }))).toEqual([]);
    expect(svgElementSolid(rect({ fill: FILL, fillOpacity: 0.9 }))).toEqual([]);
    expect(svgElementSolid(rect({ fill: FILL, 'fill-opacity': '0.4' }))).toEqual([]);
    expect(svgElementSolid(<g opacity={0.5}><g>{rect({ fill: FILL })}</g></g>)).toEqual([]);
    expect(svgElementSolid(<g fillOpacity={0.5}>{rect({ fill: FILL })}</g>)).toEqual([]);
    // Fully opaque is solid.
    expect(svgElementSolid(rect({ fill: FILL, opacity: 1, fillOpacity: '1' }))).toHaveLength(1);
  });

  it('decoration — plumes, floodlight beams and pools — and defs', () => {
    expect(svgElementSolid(
      <>
        <polygon data-vent="plume" points="0,-500 10,-500 5,0" fill={FILL} />
        <polygon data-floodlight="beam" points="0,0 900,900 0,900" fill={FILL} />
        <ellipse data-floodlight="pool" cx={0} cy={0} rx={300} ry={10} fill={FILL} />
        <g data-vent="plume">{rect({ fill: FILL })}</g>
        <defs>{rect({ fill: FILL })}</defs>
      </>,
    )).toEqual([]);
  });

  it('a line has no inside, and a shape of no size draws nothing', () => {
    expect(svgElementSolid(<line x1={0} y1={0} x2={10} y2={10} fill={FILL} stroke="#000" strokeWidth={8} />)).toEqual([]);
    expect(svgElementSolid(<rect x={0} y={0} width={0} height={10} fill={FILL} />)).toEqual([]);
    expect(svgElementSolid(<circle cx={0} cy={0} r={0} fill={FILL} />)).toEqual([]);
    expect(svgElementSolid(<ellipse cx={0} cy={0} rx={5} ry={0} fill={FILL} />)).toEqual([]);
  });

  it('throws on what svgElementExtent throws on', () => {
    expect(() => svgElementSolid(<g transform="scale(2)">{rect({ fill: FILL })}</g>)).toThrow(/transform/);
    expect(() => svgElementSolid(<g transform="translate(5 5)">{rect({ fill: FILL })}</g>)).toThrow(/transform/);
    expect(() => svgElementSolid(<path d="M 0,0 Q 5,5 10,0 Z" fill={FILL} />)).toThrow(/path/);
    expect(() => svgElementSolid(<polyline points="0,0 1,1" fill={FILL} />)).toThrow(/polyline/);
    expect(() => svgElementSolid(<text x={0} y={0}>hi</text>)).toThrow(/text/);
    expect(() => svgElementSolid(<g transform="rotate(30 0 0)"><path d="M 0,0 A 5,5 0 0 1 10,0 Z" fill={FILL} /></g>)).toThrow(/arc/);
    // Even when the element would not be solid.
    expect(() => svgElementSolid(<path d="M 0,0 C 1,1 2,2 3,3" fill="none" stroke="#000" />)).toThrow(/path/);
  });
});

// ========================================
// TESTS — THE RENDERERS
// ========================================
describe("svgElementSolid — the world's renderers", () => {
  /** Each shape inside the measured box; returns how many there were. */
  const within = (shapes: readonly SolidShape[], node: ReactNode, where: string) => {
    const box = svgElementExtent(node);
    for (const { extent } of shapes) {
      expect(box, where).not.toBeNull();
      expect(extent.x0, where).toBeGreaterThanOrEqual(box!.x0 - 1e-9);
      expect(extent.y0, where).toBeGreaterThanOrEqual(box!.y0 - 1e-9);
      expect(extent.x1, where).toBeLessThanOrEqual(box!.x1 + 1e-9);
      expect(extent.y1, where).toBeLessThanOrEqual(box!.y1 + 1e-9);
    }
    return shapes.length;
  };

  const TYPES = Object.keys(ROOFTOP_RENDERERS) as RooftopGreeble[];

  it.each(TYPES)('rooftop greeble %s reads, inside its measured box', (type) => {
    let count = 0;
    for (const [bw, bh] of [[30, 40], [110, 90], [240, 520]]) {
      for (let seed = 0; seed < 8; seed++) {
        const ctx: GreebleRendererContext = {
          buildingWidth: bw, buildingHeight: bh, roofY: 1, seed: seed * 7919 + 13, colors: COLORS, lMultiplier: 1,
          frontCornerX: bw * 0.5, eastLMultiplier: 0.9, westLMultiplier: 0.6,
        };
        const node = ROOFTOP_RENDERERS[type](ctx);
        count += within(svgElementSolid(node), node, `${type} ${bw}×${bh} seed ${seed}`);
      }
    }
    expect(count).toBeGreaterThan(0);
  });

  const KINDS = Object.keys(SCENERY_RENDERERS) as SceneryKind[];

  it.each(KINDS)('scenery %s reads, inside its measured box', (kind) => {
    let count = 0;
    for (let i = 0; i < 8; i++) {
      const prng = Alea(`solid-${kind}-${i}`);
      for (const derelict of [false, true]) {
        const actor: Actor = {
          id: `solid-${kind}-${i}`,
          type: ActorType.SCENERY,
          position: { x: Math.round(300 + prng() * 1300), y: Math.round(880 + prng() * 160) },
          isActive: false,
          config: { kind, district: 'dense', row: 0, ...(derelict ? { derelict: true as const } : {}) },
        };
        const ctx: SceneryContext = {
          actor, params: deriveSceneryParams(actor), cap: 1, eastL: 0.9, westL: 0.6, nightDepth: 0,
          accent: { primary: 200, secondary: 30 }, gems: SCENERY_GEM_ACCENTS,
        };
        const node = SCENERY_RENDERERS[kind]!(ctx);
        count += within(svgElementSolid(node), node, `${actor.id} derelict ${derelict}`);
      }
    }
    expect(count).toBeGreaterThan(0);
  });
});
