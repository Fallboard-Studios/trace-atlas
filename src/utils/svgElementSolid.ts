// ========================================
// svgElementSolid (roadmap 107 Task 3)
// ========================================
// The solid shapes a piece of renderer JSX draws, read straight from its elements' props — no DOM —
// beside svgElementExtent, which measures the same elements' box. Used for cover (systems/cover.ts):
// a robot hides where its box lies wholly inside what is drawn in front of its row.
//
// Solid means opaque and filled: rect, circle, ellipse, polygon and M/L/A/Z paths, through
// `rotate(deg cx cy)` groups, each with a fill (its own or inherited from a group) that is not
// `none`, and no `opacity` or `fill-opacity` under 1 on it or any group around it. A stroke adds
// nothing, a line has no inside, and light and water (SILHOUETTE_DECORATION) and `defs` are skipped.
// It throws on everything svgElementExtent throws on, whether or not the element would be solid.
// An arc's inside is read from its curve cut into half-degree chords.

// ========================================
// IMPORTS
// ========================================
import { Fragment, isValidElement, type ReactNode } from 'react';

import type { Vec2 } from '../types/Vec2';
import {
  arcCentre,
  CONTAINERS,
  groupFrame,
  IDENTITY,
  isDecoration,
  NOT_DRAWN,
  num,
  PATH_TOKEN,
  polygonPoints,
  shapeExtent,
  type Extent,
  type Frame,
  type Props,
} from './svgElementExtent';

// ========================================
// TYPES
// ========================================
/** One opaque filled shape: its box and whether a scene point lies inside it. */
export interface SolidShape {
  extent: Extent;
  contains: (x: number, y: number) => boolean;
}

/** What a shape inherits from the groups around it. */
interface Paint {
  frame: Frame;
  /** The nearest fill set on the way down, if any. */
  fill: unknown;
  /** An `opacity` or `fill-opacity` under 1 somewhere on the way down. */
  translucent: boolean;
}

type Inside = (local: Vec2) => boolean;

// ========================================
// CONSTANTS
// ========================================
/** The chord an arc is cut into, radians: its sag is under 4e-5 of the radius. */
const ARC_STEP = Math.PI / 360;

const UNPAINTED: Paint = { frame: IDENTITY, fill: undefined, translucent: false };

// ========================================
// HELPERS
// ========================================
const isSet = (v: unknown) => v !== undefined && v !== null;

const underOne = (v: unknown) => isSet(v) && Number(v) < 1;

/** A frame's inverse: every frame is a rotation by `deg` then a shift, so undo the shift and turn back. */
function unmapOf(frame: Frame): (x: number, y: number) => Vec2 {
  const shift = frame.map({ x: 0, y: 0 });
  const c = Math.cos((-frame.deg * Math.PI) / 180);
  const s = Math.sin((-frame.deg * Math.PI) / 180);
  return (x, y) => {
    const dx = x - shift.x;
    const dy = y - shift.y;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  };
}

/** The nonzero winding number of `p` about closed rings (SVG's default fill rule). */
function winding(rings: readonly Vec2[][], p: Vec2): number {
  let w = 0;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const side = (b.x - a.x) * (p.y - a.y) - (p.x - a.x) * (b.y - a.y);
      if (a.y <= p.y) {
        if (b.y > p.y && side > 0) w++;
      } else if (b.y <= p.y && side < 0) {
        w--;
      }
    }
  }
  return w;
}

/** The points along an unrotated arc after `p0`, ending exactly on `p1`. */
function arcSamples(p0: Vec2, rx: number, ry: number, large: boolean, sweep: boolean, p1: Vec2): Vec2[] {
  const arc = arcCentre(p0, rx, ry, large, sweep, p1);
  if (!arc) return [p1];
  const n = Math.max(2, Math.ceil(Math.abs(arc.dt) / ARC_STEP));
  const out: Vec2[] = [];
  for (let k = 1; k < n; k++) {
    const t = arc.t0 + (arc.dt * k) / n;
    out.push({ x: arc.cx + arc.rx * Math.cos(t), y: arc.cy + arc.ry * Math.sin(t) });
  }
  out.push(p1);
  return out;
}

/** An M/L/A/Z path's subpaths as closed rings, in its own coordinates. Assumes shapeExtent accepted it. */
function pathRings(d: string): Vec2[][] {
  const tokens = d.match(PATH_TOKEN) ?? [];
  const rings: Vec2[][] = [];
  let start: Vec2 = { x: 0, y: 0 };
  let at = start;
  let ring: Vec2[] = [];
  const close = () => {
    if (ring.length >= 3) rings.push(ring);
    ring = [];
  };
  let i = 0;
  let cmd = '';
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === 'M') {
      close();
      start = at = { x: next(), y: next() };
      ring = [at];
      cmd = 'L'; // Further pairs after a moveto are linetos.
    } else if (cmd === 'L') {
      at = { x: next(), y: next() };
      ring.push(at);
    } else if (cmd === 'A') {
      const rx = next(); const ry = next(); next(); const large = next() === 1; const sweep = next() === 1;
      const end = { x: next(), y: next() };
      ring.push(...arcSamples(at, rx, ry, large, sweep, end));
      at = end;
    } else {
      // Z: the subpath closes; drawing on without a moveto starts again from its start.
      close();
      at = start;
      ring = [start];
    }
  }
  close();
  return rings;
}

/** Whether a point in the shape's own coordinates is inside it; null when it has no inside. */
function insideOf(type: string, p: Props): Inside | null {
  switch (type) {
    case 'rect': {
      const x = num(p.x); const y = num(p.y); const w = num(p.width); const h = num(p.height);
      if (w <= 0 || h <= 0) return null;
      return (q) => q.x >= x && q.x <= x + w && q.y >= y && q.y <= y + h;
    }
    case 'circle': {
      const cx = num(p.cx); const cy = num(p.cy); const r = num(p.r);
      if (r <= 0) return null;
      return (q) => (q.x - cx) ** 2 + (q.y - cy) ** 2 <= r * r;
    }
    case 'ellipse': {
      const cx = num(p.cx); const cy = num(p.cy); const rx = num(p.rx); const ry = num(p.ry);
      if (rx <= 0 || ry <= 0) return null;
      return (q) => ((q.x - cx) / rx) ** 2 + ((q.y - cy) / ry) ** 2 <= 1;
    }
    case 'polygon': {
      const ring = polygonPoints(p.points);
      if (ring.length < 3) return null;
      return (q) => winding([ring], q) !== 0;
    }
    case 'path': {
      const rings = pathRings(String(p.d ?? ''));
      if (!rings.length) return null;
      return (q) => winding(rings, q) !== 0;
    }
    default:
      // A line: a stroke, with no inside.
      return null;
  }
}

function walk(node: ReactNode, paint: Paint, out: SolidShape[]): void {
  if (node === null || node === undefined || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, paint, out);
    return;
  }
  if (!isValidElement(node)) throw new Error('svgElementSolid: not a React element');

  const props = node.props as Props;
  const { type } = node;
  if (type === Fragment) return walk(props.children as ReactNode, paint, out);
  if (typeof type === 'function') {
    if ((type as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent) {
      throw new Error('svgElementSolid: class components are not expanded');
    }
    return walk((type as (p: Props) => ReactNode)(props), paint, out);
  }
  if (typeof type !== 'string') throw new Error('svgElementSolid: cannot expand a memo/forwardRef component');
  if (NOT_DRAWN.has(type) || isDecoration(props)) return;

  const own: Paint = {
    frame: paint.frame,
    fill: isSet(props.fill) ? props.fill : paint.fill,
    translucent: paint.translucent || underOne(props.opacity) || underOne(props.fillOpacity) || underOne(props['fill-opacity']),
  };
  if (CONTAINERS.has(type)) {
    return walk(props.children as ReactNode, { ...own, frame: groupFrame(paint.frame, props.transform) }, out);
  }

  // Measured first, so it throws exactly where svgElementExtent does.
  const extent = shapeExtent(type, props, paint.frame);
  if (!extent || !isSet(own.fill) || own.fill === 'none' || own.translucent) return;
  const inside = insideOf(type, props);
  if (!inside) return;
  const unmap = unmapOf(paint.frame);
  out.push({ extent, contains: (x, y) => inside(unmap(x, y)) });
}

// ========================================
// API
// ========================================
/**
 * Every opaque filled shape the JSX `node` draws, in its own coordinates, in drawing order. Pure.
 * Throws on anything svgElementExtent can't measure.
 */
export function svgElementSolid(node: ReactNode): SolidShape[] {
  const out: SolidShape[] = [];
  walk(node, UNPAINTED, out);
  return out;
}
