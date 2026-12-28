// ========================================
// IMPORTS
// ========================================
import { memo, type Ref } from 'react';

import { gemWidth, GEM_CANVAS_H, type GemPart, type GemPoint, type RobotGem as RobotGemGeometry } from './polygon';
import { GEM_LIGHT_COLOR, type GemPalette, type GemPartPaint } from './gemPalette';
import { facetPaths, linesPath } from './gemPaths';
import { WAVE_COUNTER_INDEX, WAVE_LINE_WIDTH, WAVE_PATH_COUNT, WAVE_TRAIL_SIDES, trailGradient } from './haloWaves';
import { BODY_LINE_WIDTH, BODY_STRIP_OPACITY, ORBITER_LINE_WIDTH, ORBITER_STRIP_OPACITY, STRIP_WIDTH_FRACTION } from './gemLines';
import { POWER_FACET_VAR, POWER_GLOW_VAR, POWER_LIGHT_VAR } from './usePowerMotion';
import { NOTE_LIGHT_LEFT_VAR, NOTE_LIGHT_RIGHT_VAR } from './useNoteLights';
import { GLOW_BLUR, GLOW_OPACITY, GLOW_RECOLOUR_SECONDS, GLOW_SPREAD } from '@/constants';

// ========================================
// TYPES
// ========================================
/** The orbiter dials (count, size) and seeded layout RobotBody computes (docs/specs/ORBITING_POLYGONS.md §1.3).
 *  `motion: false` (cards) renders the first `count` corners of `cornerOrder`, statically, at
 *  `scale(size)`. `motion: true` (world/avatar) renders all four corners, one copy each, ignoring
 *  `count` and `size` — `useOrbiterMotion` owns which copy is shown (attached) and its transform
 *  (Phase 40 amendment: no more depth copies — orbiters dock on the hull, they no longer pass in front of or
 *  behind it). */
export interface RobotGemOrbiters {
  size: number;
  count: 1 | 2 | 3 | 4;
  cornerOrder: readonly number[];
  motion: boolean;
}

/** The halo RobotBody computes (docs/specs/ROBOT_HALO_AND_LIT_LINES.md §1.1/§1.4): the colour of the triangular
 *  waves drawn on a station arc — the company colour, else the robot's identity colour. `gradientId` is per rendered
 *  instance (`halo-${context}-${robotId}`) and prefixes the waves' trail gradients: the world and the avatar show one
 *  robot at once and a shared id would paint the wrong gradient.
 *  Amendment (2026-10-06, Crawford): the halo appears only during a spawn/despawn arc, so `RobotGem` renders its
 *  markup only in the motion contexts (world/avatar, `orbiters.motion`) — cards get none. The old gradient ellipse and
 *  its volume/envelope dial are gone (2026-10-12); nothing here is sized by audio. */
export interface RobotGemHalo {
  color: string;
  gradientId: string;
}

/** The glow RobotBody computes for the world body (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15): a soft light around the
 *  body's edge in its company's colour, else its identity colour. `dim` is the battery dim, which the group's opacity
 *  multiplies by the power handle's glow level; `filterId` names its blur, one per robot (the world draws each robot
 *  once). Identity, not audio: nothing audio reaches it. */
export interface RobotGemGlow {
  color: string;
  dim: number;
  filterId: string;
}

interface RobotGemProps {
  /** getRobotGem(robot.gemSeed) — runtime-only geometry. */
  gem: RobotGemGeometry;
  /** Every colour, resolved (gemPalette) — this component computes none. */
  palette: GemPalette;
  /** Light opacity: lamp intensity × battery dim. */
  lightOpacity: number;
  /** Body scale from octave range/envelope, about the canvas centre. */
  scale: number;
  /** Orbiter dials and layout (docs/specs/ORBITING_POLYGONS.md §1.1–§1.3). */
  orbiters: RobotGemOrbiters;
  /** The gradient halo behind the Mids (docs/specs/ROBOT_HALO_AND_LIT_LINES.md §1.4). */
  halo: RobotGemHalo;
  /** The world body, which has a power handle (usePowerMotion, docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4): each
   *  bevelled part draws a flat underlay beneath its facets, the facets read the facet power level and the lights the
   *  light power level. Cards and the avatar leave it off and draw as before. */
  power?: boolean;
  /** The world body's glow (§1.15), drawn first, behind the backing. Cards and the avatar leave it off. */
  glow?: RobotGemGlow;
  /** Forwarded to the root `g.gem` — the `useOrbiterMotion` hook's GSAP scope (Task 8). */
  ref?: Ref<SVGGElement>;
}

// ========================================
// HELPERS
// ========================================
const FACET_STROKE_WIDTH = 0.25;
const BACKING_STROKE_WIDTH = 0.5;
const LIGHT_HALO_R = 3;
const LIGHT_HALO_OPACITY = 0.18;
const LIGHT_CORE_R = 1.4;

const r2 = (n: number) => Number(n.toFixed(2));
const points = (pts: readonly GemPoint[]) => pts.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' ');
const ORBITER_CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

/** A power body's facets and lights read the power tween's two levels (usePowerMotion), 1 when it has written none. */
const FACET_POWER_STYLE = { opacity: `var(${POWER_FACET_VAR}, 1)` };
const LIGHT_POWER_STYLE = { opacity: `var(${POWER_LIGHT_VAR}, 1)` };
/** A power body's note lights (useNoteLights, docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4): each light's circles sit
 *  in an inner group reading its side's flash level, 1 when none is written. Group opacities multiply, so the flash
 *  multiplies the light's dial (its own group's `lightOpacity`) and never sets it. */
const NOTE_LIGHT_STYLE = {
  left: { opacity: `var(${NOTE_LIGHT_LEFT_VAR}, 1)` },
  right: { opacity: `var(${NOTE_LIGHT_RIGHT_VAR}, 1)` },
} as const;

/** Each light's side: the one with the smaller x is left, the other right (a tie: the first in the list is left). */
function lightSides(lights: readonly GemPoint[]): Array<'left' | 'right'> {
  const leftAt = lights.reduce((best, [x], i) => (x < lights[best][0] ? i : best), 0);
  return lights.map((_, i) => (i === leftAt ? 'left' : 'right'));
}

function BevelledPart({ part, paint, className, lightOpacity, lightColor, lineWidth, strip, power }: {
  part: GemPart;
  paint: GemPartPaint;
  className: string;
  lightOpacity?: number;
  lightColor?: string;
  lineWidth: number;
  /** The lit centre stroke in `palette.light`, ⅓ of the line's width. */
  strip?: { opacity: number; color: string };
  /** The world body (it has a power handle): a flat underlay beneath the facets, and the power levels read. */
  power?: boolean;
}) {
  const { pts, inner } = part;
  const lines = linesPath(part.lines);
  const sides = power ? lightSides(part.lights) : null;
  const lights = part.lights.map(([x, y], i) => {
    const circles = (
      <>
        <circle cx={r2(x)} cy={r2(y)} r={LIGHT_HALO_R} fill={lightColor} opacity={LIGHT_HALO_OPACITY} />
        <circle cx={r2(x)} cy={r2(y)} r={LIGHT_CORE_R} fill={lightColor} />
      </>
    );
    return (
      <g key={i} className="gem__light" opacity={lightOpacity}>
        {sides ? (
          <g className="gem__note-light" style={NOTE_LIGHT_STYLE[sides[i]]}>
            {circles}
          </g>
        ) : (
          circles
        )}
      </g>
    );
  });
  // Merged paths, not one element per facet/line: the moving robot layer re-rasterizes every
  // child each frame, so its cost tracks element count (docs/PERFORMANCE.md, Phase 39 Task 9).
  return (
    <g className={`gem__part ${className}`.trim()} transform={`translate(${r2(part.x)} ${r2(part.y)})`}>
      {/* The power body's underlay (Task 24h): the outline in the face colour, hidden while the facets are opaque.
          As the power tween lowers their opacity each facet blends toward it, which flattens the bevel. */}
      {power && <polygon className="gem__underlay" points={points(pts)} fill={paint.face} />}
      {facetPaths(pts, inner, paint.facets).map(({ fill, d }) => (
        <path
          key={fill}
          className="gem__facets"
          d={d}
          fill={fill}
          stroke={paint.stroke}
          strokeWidth={FACET_STROKE_WIDTH}
          strokeLinejoin="round"
          style={power ? FACET_POWER_STYLE : undefined}
        />
      ))}
      <polygon className="gem__face" points={points(inner)} fill={paint.face} />
      {lines && (
        <path
          className="gem__lines"
          d={lines}
          fill="none"
          stroke={paint.line}
          strokeWidth={lineWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {lines && strip && (
        <path
          className="gem__strip"
          d={lines}
          fill="none"
          stroke={strip.color}
          strokeWidth={r2(lineWidth * STRIP_WIDTH_FRACTION)}
          opacity={strip.opacity}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {power && lights.length > 0 ? (
        <g className="gem__lights" style={LIGHT_POWER_STYLE}>
          {lights}
        </g>
      ) : (
        lights
      )}
    </g>
  );
}

/**
 * One orbiter copy. Static (`motion: false`, cards): at `scale(size)` about its own centre,
 * React-owned. Animated (`motion: true`): no transform/style on either outer group —
 * `useOrbiterMotion`'s GSAP `gsap.set` is the only writer of position, scale, opacity and display
 * (the attach/detach flight).
 */
function OrbiterCopy({ gem, palette, orbiters, corner, motion, power }: {
  gem: RobotGemGeometry;
  palette: GemPalette;
  orbiters: RobotGemOrbiters;
  corner: number;
  motion: boolean;
  power?: boolean;
}) {
  const part = gem.orbiters[corner];
  const cx = r2(part.x + part.w / 2);
  const cy = r2(part.y + part.h / 2);
  const localProps = motion ? {} : { transform: `scale(${r2(orbiters.size)})`, style: { transformOrigin: `${cx}px ${cy}px` } };
  return (
    <g className={`gem__orbiter gem__orbiter--${ORBITER_CORNERS[corner]}`}>
      <g className="gem__orbiter-local" {...localProps}>
        <BevelledPart
          part={part}
          paint={palette.orbiters[corner]}
          className=""
          lineWidth={ORBITER_LINE_WIDTH}
          strip={{ opacity: ORBITER_STRIP_OPACITY, color: palette.light }}
          power={power}
        />
      </g>
    </g>
  );
}

const ALL_CORNERS = [0, 1, 2, 3] as const;

/** The fixed body's outline (backing, both Mids, Top) in canvas coordinates, one closed subpath a part. Never an
 *  orbiter: they fly on and off the body. */
const bodyOutline = (gem: RobotGemGeometry) =>
  [gem.backing, gem.midLeft, gem.midRight, gem.top]
    .map((p) => `M${p.pts.map(([x, y]) => `${r2(x + p.x)},${r2(y + p.y)}`).join(' L')} Z`)
    .join(' ');

/**
 * The glow (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 steps 1 and 2): the fixed body's own outline as one path, filled and
 * stroked GLOW_SPREAD past the edge, then blurred by a Gaussian blur of GLOW_BLUR behind the backing. The body hides the
 * shape's inside, so what shows is a soft light that follows the contour and falls off smoothly. The gem's one filter,
 * by Crawford's ruling (2026-12-27: stepped strokes read as bands); its region is the whole canvas in user space, which
 * the body plus the spread and the blur fit inside, so the blur is never clipped. The group carries the colour as its
 * fill and stroke style with a transition, so a recolour eases. The group's opacity is the battery dim times the power
 * handle's glow level (1 until written); no note reaches it (§1.15 step 4: the glow is steady).
 */
function GlowLayer({ gem, glow }: { gem: RobotGemGeometry; glow: RobotGemGlow }) {
  return (
    <g
      className="gem__glow"
      style={{
        opacity: `calc(${glow.dim} * var(${POWER_GLOW_VAR}, 1))`,
        fill: glow.color,
        stroke: glow.color,
        transition: `fill ${GLOW_RECOLOUR_SECONDS}s, stroke ${GLOW_RECOLOUR_SECONDS}s`,
      }}
    >
      <filter id={glow.filterId} filterUnits="userSpaceOnUse" x={0} y={0} width={gemWidth(gem)} height={GEM_CANVAS_H}>
        <feGaussianBlur stdDeviation={GLOW_BLUR} />
      </filter>
      <path
        d={bodyOutline(gem)}
        strokeWidth={2 * GLOW_SPREAD}
        strokeLinejoin="round"
        opacity={GLOW_OPACITY}
        filter={`url(#${glow.filterId})`}
      />
    </g>
  );
}

/**
 * The halo subtree: the waves' trail gradients (`<defs>`) and `g.gem__waves`, the lines themselves —
 * `RobotGem` only ever mounts this when `orbiters.motion` is true (cards never spawn/despawn, so cards never render
 * a halo at all, Phase 41 amendment). Every attribute `playHaloWaves` writes (`d`, `opacity`, `stroke-width`, the trail
 * strips) is a constant prop here, so a re-render never rewrites what GSAP owns. `data-cx`/`data-cy` carry the canvas
 * centre the waves grow from.
 */
function HaloLayer({ cx, cy, halo }: { cx: number; cy: number; halo: RobotGemHalo }) {
  return (
    <>
      <defs>
        {/* The waves' trails: for each of the two colours (the halo's, and the counter wave's), a gradient for each half
            of the trail behind a line (haloWaves.ts `trailGradient`, in objectBoundingBox units). The trail shapes
            themselves are made by `playHaloWaves` for the length of a run, not drawn at rest. */}
        {([['trail', halo.color], ['trail-counter', GEM_LIGHT_COLOR]] as const).flatMap(([name, color]) =>
          WAVE_TRAIL_SIDES.map((side) => {
            const v = trailGradient(side);
            return (
              <linearGradient key={`${name}-${side}`} id={`${halo.gradientId}-${name}-${side}`} className="gem__wave-trail-gradient" x1={v.x1} y1={v.y1} x2={v.x2} y2={v.y2}>
                <stop offset="0%" stopColor={color} stopOpacity={1} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            );
          }),
        )}
      </defs>
      {/* The triangular waves (haloWaves.ts): empty, invisible paths until `playHaloWaves` writes their `d`,
          opacity and stroke width each frame of a station arc. */}
      <g className="gem__waves" data-cx={cx} data-cy={cy} data-trail-id={`${halo.gradientId}-trail`} data-trail-counter-id={`${halo.gradientId}-trail-counter`} fill="none" stroke={halo.color} strokeWidth={WAVE_LINE_WIDTH} strokeLinejoin="miter">
        {Array.from({ length: WAVE_PATH_COUNT }, (_, i) => (
          <path
            key={i}
            className={i === WAVE_COUNTER_INDEX ? 'gem__wave gem__wave--counter' : 'gem__wave'}
            data-wave={i}
            d=""
            opacity={0}
            // The counter wave (travelling inward) wears the gem's light colour, not the halo's.
            stroke={i === WAVE_COUNTER_INDEX ? GEM_LIGHT_COLOR : undefined}
          />
        ))}
      </g>
    </>
  );
}

// ========================================
// COMPONENT
// ========================================
/**
 * RobotGem — draw-only memo for a gem polygon robot (Roadmap Phase 39/40/41). Z order is DOM order:
 * backing, halo (its <defs> trail gradients then the waves), mid--left, mid--right, docked orbiters, top
 * — the waves read as light from behind the body, orbiters sit nestled between Mid and Top (Phase 40
 * amendment). Geometry from getRobotGem, colours from gemPalette, orbiter dials/layout and the halo (Phase 41)
 * from RobotBody; nothing here derives any of them. Every boundary line is one fixed width (gemLines.ts). No SVG
 * filter anywhere: the trails are plain linear gradients (spec Assumption 5).
 */
export const RobotGem = memo(function RobotGem({ gem, palette, lightOpacity, scale, orbiters, halo, power, glow, ref }: RobotGemProps) {
  const cx = gemWidth(gem) / 2;
  const cy = GEM_CANVAS_H / 2;
  const { backing } = gem;
  const shownCorners = orbiters.cornerOrder.slice(0, orbiters.count);

  return (
    <g ref={ref} className="gem" transform={`translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})`}>
      {glow && <GlowLayer gem={gem} glow={glow} />}
      <g className="gem__part gem__backing" transform={`translate(${r2(backing.x)} ${r2(backing.y)})`}>
        <polygon
          className="gem__face"
          points={points(backing.pts)}
          fill={palette.backing.face}
          stroke={palette.backing.stroke}
          strokeWidth={BACKING_STROKE_WIDTH}
        />
      </g>
      {orbiters.motion && <HaloLayer cx={cx} cy={cy} halo={halo} />}
      <BevelledPart
        part={gem.midLeft}
        paint={palette.midLeft}
        className="gem__mid gem__mid--left"
        lineWidth={BODY_LINE_WIDTH}
        strip={{ opacity: BODY_STRIP_OPACITY, color: palette.light }}
        power={power}
      />
      <BevelledPart
        part={gem.midRight}
        paint={palette.midRight}
        className="gem__mid gem__mid--right"
        lineWidth={BODY_LINE_WIDTH}
        strip={{ opacity: BODY_STRIP_OPACITY, color: palette.light }}
        power={power}
      />
      {orbiters.motion
        ? ALL_CORNERS.map((corner) => (
            <OrbiterCopy key={ORBITER_CORNERS[corner]} gem={gem} palette={palette} orbiters={orbiters} corner={corner} motion power={power} />
          ))
        : shownCorners.map((corner) => (
            <OrbiterCopy key={ORBITER_CORNERS[corner]} gem={gem} palette={palette} orbiters={orbiters} corner={corner} motion={false} power={power} />
          ))}
      <BevelledPart
        part={gem.top}
        paint={palette.top}
        className="gem__top"
        lightOpacity={lightOpacity}
        lightColor={palette.light}
        lineWidth={BODY_LINE_WIDTH}
        strip={{ opacity: BODY_STRIP_OPACITY, color: palette.light }}
        power={power}
      />
    </g>
  );
});
