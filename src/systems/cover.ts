// ========================================
// cover (roadmap 107 Tasks 4 to 7b; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.3)
// ========================================
// Where a robot can go out of sight. For each robot row, a mask of the world at COVER_CELL units a
// cell, a cell solid when its centre lies inside an opaque filled shape OceanScene draws in front of
// that row: the renderers' own JSX read by svgElementSolid, the bridges and the ground from their
// own layout. A summed-area table answers "is this box all solid" in four reads. findHideSpot
// searches it for the nearest cover, or the world's nearer edge, and the spot just short of it where
// the robot stops before it slides behind.
//
// Runtime only: the masks are cached per placed world (getRowCover), never stored in state.

// ========================================
// IMPORTS
// ========================================
import { drawnAtDepth, placedWorld, rooftopElement, sceneryElement } from './midgroundSilhouettes';
import { groundYAt, type Step } from './terrainProfile';
import type { Box } from '../types/Box';
import type { Robot } from '../types/Robot';
import { factoryGeometry } from '../components/actors/factoryGeometry';
import type { BridgeRect } from '../components/actors/scenery/pipeBridgeLayout';
import { svgElementSolid, type SolidShape } from '../utils/svgElementSolid';
import { COVER_CELL, COVER_STEP, EDGE_PREFERENCE, LEAVE_OTHER_WAY_REACH, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import { ActorType, type Actor } from '../types/Actor';
import type { Vec2 } from '../types/Vec2';

// ========================================
// TYPES
// ========================================
/**
 * What is solid in front of one robot row, at COVER_CELL units a cell (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.3).
 * Derived from the placed world on demand and cached, never stored in state.
 */
export interface RowCover {
  readonly cols: number;
  readonly rows: number;
  /**
   * The summed-area table, (cols + 1) × (rows + 1), row-major: entry (c, r) counts the solid cells in columns below c
   * and rows below r, so any box of cells is four reads.
   */
  readonly table: Int32Array;
}

/** A robot row: the one a robot swims in, and the mask of what is drawn in front of it. */
export type CoverRow = NonNullable<Robot['layer']>;

/** A position at which a robot's box is hidden by cover, and its distance from where the search began. */
export interface CoverHit {
  position: Vec2;
  distance: number;
}

/**
 * Where a robot hides, as robot positions (spec §1.3): fully hidden at `hidden`, behind cover or wholly past the
 * world's edge, and fully in view at `short`, where it stops before the slide.
 */
export interface HideSpot {
  kind: 'cover' | 'edge';
  hidden: Vec2;
  short: Vec2;
}

/** A box of cells, its far edges exclusive. */
interface CellSpan {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
}

// ========================================
// CONSTANTS
// ========================================
const COLS = WORLD_WIDTH / COVER_CELL;
const ROWS = WORLD_HEIGHT / COVER_CELL;

// ========================================
// BUILD
// ========================================
/**
 * The mask of the world in which a cell is solid when its centre is inside any of `shapes`, or at or under `groundY`
 * at its x when one is given (spec §1.3, §7.1 A12), with its summed-area table.
 */
export function coverFromShapes(shapes: readonly SolidShape[], groundY?: (x: number) => number): RowCover {
  const solid = new Uint8Array(COLS * ROWS);

  for (const shape of shapes) {
    // Only the cells the shape's extent reaches can hold its inside; `contains` decides each one.
    const c0 = Math.max(0, Math.floor(shape.extent.x0 / COVER_CELL));
    const c1 = Math.min(COLS, Math.ceil(shape.extent.x1 / COVER_CELL));
    const r0 = Math.max(0, Math.floor(shape.extent.y0 / COVER_CELL));
    const r1 = Math.min(ROWS, Math.ceil(shape.extent.y1 / COVER_CELL));
    for (let r = r0; r < r1; r++) {
      const cy = (r + 0.5) * COVER_CELL;
      for (let c = c0; c < c1; c++) {
        const i = r * COLS + c;
        if (!solid[i] && shape.contains((c + 0.5) * COVER_CELL, cy)) solid[i] = 1;
      }
    }
  }

  if (groundY) {
    for (let c = 0; c < COLS; c++) {
      const gy = groundY((c + 0.5) * COVER_CELL);
      for (let r = 0; r < ROWS; r++) {
        if ((r + 0.5) * COVER_CELL >= gy) solid[r * COLS + c] = 1;
      }
    }
  }

  const stride = COLS + 1;
  const table = new Int32Array(stride * (ROWS + 1));
  for (let r = 0; r < ROWS; r++) {
    let rowSum = 0;
    for (let c = 0; c < COLS; c++) {
      rowSum += solid[r * COLS + c];
      table[(r + 1) * stride + c + 1] = table[r * stride + c + 1] + rowSum;
    }
  }
  return { cols: COLS, rows: ROWS, table };
}

// ========================================
// A WORLD'S ROWS
// ========================================
/** A solid rect, inside on its edges, as svgElementSolid reads a drawn `<rect>`. */
function rectSolid(x0: number, y0: number, x1: number, y1: number): SolidShape {
  return { extent: { x0, y0, x1, y1 }, contains: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 };
}

const bridgeSolid = (r: BridgeRect) => rectSolid(r.x, r.y, r.x + r.width, r.y + r.height);

/** A shape moved by (dx, dy). */
function shiftedSolid(s: SolidShape, dx: number, dy: number): SolidShape {
  const { x0, y0, x1, y1 } = s.extent;
  return { extent: { x0: x0 + dx, y0: y0 + dy, x1: x1 + dx, y1: y1 + dy }, contains: (x, y) => s.contains(x - dx, y - dy) };
}

/**
 * The solid shapes one factory or scenery actor draws: a factory's body as the solid rect it is drawn as, then its
 * rooftop greeble from the renderer, moved into the body's frame; a scenery actor from its family's renderer.
 */
function actorSolids(actor: Actor): SolidShape[] {
  if (actor.type === ActorType.FACTORY) {
    const geometry = factoryGeometry(actor);
    const { box } = geometry;
    const roof = svgElementSolid(rooftopElement(actor, geometry)).map((s) => shiftedSolid(s, box.x0, box.y0));
    return [rectSolid(box.x0, box.y0, box.x1, box.y1), ...roof];
  }
  if (actor.type === ActorType.SCENERY) return svgElementSolid(sceneryElement(actor));
  return [];
}

/** Everything solid OceanScene draws at one depth: its factories and scenery, then its pipe bridges (bar and post). */
function depthSolids(actors: readonly Actor[], depth: 'foreground' | 'midground'): SolidShape[] {
  const drawn = drawnAtDepth(actors, depth);
  return [...drawn.actors.flatMap(actorSolids), ...drawn.bridges.map(bridgeSolid)];
}

/**
 * What OceanScene draws in front of each robot row (spec §1.3). The front row has the foreground actors and bridges in
 * front of it; the back row has those, the midground actors and bridges, and the ground line. Each depth's renderers
 * are read once for both rows. Pure.
 */
export function rowCovers(actors: readonly Actor[], ground: readonly Step[]): Record<CoverRow, RowCover> {
  const front = depthSolids(actors, 'foreground');
  return {
    foreground: coverFromShapes(front),
    background: coverFromShapes([...front, ...depthSolids(actors, 'midground')], (x) => groundYAt(ground, x)),
  };
}

/** Both rows of one placed world, built together on first ask and kept while the locale holds the same actors. */
const rowCache = new WeakMap<Actor[], Record<CoverRow, RowCover>>();

/** A world with nothing solid in it, for a locale that does not exist. Built on first ask. */
let nothingSolid: RowCover | undefined;

/**
 * A locale's mask for one robot row, from its placed actors and its ground. Both rows are built on the first ask for
 * either and cached per placed `actors` array (as `getStations` caches): a re-placed world builds anew. An unknown
 * locale has nothing solid in it.
 */
export function getRowCover(localeId: string, row: CoverRow): RowCover {
  const world = placedWorld(localeId);
  if (!world) return (nothingSolid ??= coverFromShapes([]));
  let rows = rowCache.get(world.actors);
  if (!rows) {
    rows = rowCovers(world.actors, world.ground);
    rowCache.set(world.actors, rows);
  }
  return rows[row];
}

// ========================================
// READS
// ========================================
/** The cells a box in scene units overlaps, clipped to the world. */
function spanOf(cover: RowCover, box: Box): CellSpan {
  return {
    c0: Math.max(0, Math.floor(box.x0 / COVER_CELL)),
    r0: Math.max(0, Math.floor(box.y0 / COVER_CELL)),
    c1: Math.min(cover.cols, Math.ceil(box.x1 / COVER_CELL)),
    r1: Math.min(cover.rows, Math.ceil(box.y1 / COVER_CELL)),
  };
}

/** The solid cells in a span: four reads of the table. */
function solidIn(cover: RowCover, { c0, r0, c1, r1 }: CellSpan): number {
  const stride = cover.cols + 1;
  const t = cover.table;
  return t[r1 * stride + c1] - t[r0 * stride + c1] - t[r1 * stride + c0] + t[r0 * stride + c0];
}

/**
 * Whether every cell `box` overlaps is solid (spec §1.3). A box that leaves the world is never all solid: what lies
 * past the edge hides nothing.
 */
export function isAllSolid(cover: RowCover, box: Box): boolean {
  if (box.x0 < 0 || box.y0 < 0 || box.x1 > WORLD_WIDTH || box.y1 > WORLD_HEIGHT) return false;
  const span = spanOf(cover, box);
  const cells = (span.c1 - span.c0) * (span.r1 - span.r0);
  return span.c1 > span.c0 && span.r1 > span.r0 && solidIn(cover, span) === cells;
}

/** Whether any cell `box` overlaps inside the world is solid (spec §1.3). */
export function anySolid(cover: RowCover, box: Box): boolean {
  const span = spanOf(cover, box);
  return span.c1 > span.c0 && span.r1 > span.r0 && solidIn(cover, span) > 0;
}

// ========================================
// THE SEARCH
// ========================================
/** Whether two boxes share any area: boxes that only touch do not. */
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The ring past which every position's box, `box` relative to it, leaves the world. */
function lastRingInWorld(box: Box, from: Vec2): number {
  const reach = Math.max(
    Math.abs(from.x + box.x0),
    Math.abs(from.x + box.x1 - WORLD_WIDTH),
    Math.abs(from.y + box.y0),
    Math.abs(from.y + box.y1 - WORLD_HEIGHT),
  );
  return Math.ceil(reach / COVER_STEP);
}

/** The grid offsets, in steps, on ring `ring` about the origin: the square `ring` steps out each way. */
function* ringOffsets(ring: number): Generator<[number, number]> {
  if (ring === 0) {
    yield [0, 0];
    return;
  }
  for (let i = -ring; i <= ring; i++) {
    yield [i, -ring];
    yield [i, ring];
  }
  for (let j = 1 - ring; j < ring; j++) {
    yield [-ring, j];
    yield [ring, j];
  }
}

/**
 * The nearest position at which `box` (relative to the position) is all solid in `cover` and overlaps no box in
 * `taken`, no farther than `maxDistance` from `from` (spec §1.3 steps 1 and 3). Candidates lie on a COVER_STEP grid
 * about `from`, searched ring by ring outward. A ring holds positions from `ring × COVER_STEP` to √2 times that away,
 * so a later ring can hold a nearer hit than the first ring to have one: the search goes on until a ring starts past
 * the nearest hit. Equal distances keep the first found. Null when nothing qualifies. Pure.
 */
export function nearestCover(
  cover: RowCover,
  box: Box,
  from: Vec2,
  taken: readonly Box[],
  maxDistance: number,
): CoverHit | null {
  const lastRing = Math.min(Math.floor(maxDistance / COVER_STEP), lastRingInWorld(box, from));
  let best: CoverHit | null = null;
  for (let ring = 0; ring <= lastRing; ring++) {
    if (best && ring * COVER_STEP > best.distance) break;
    for (const [i, j] of ringOffsets(ring)) {
      const dx = i * COVER_STEP;
      const dy = j * COVER_STEP;
      const distance = Math.hypot(dx, dy);
      if (distance > maxDistance || (best && distance >= best.distance)) continue;
      const x = from.x + dx;
      const y = from.y + dy;
      const at: Box = { x0: x + box.x0, y0: y + box.y0, x1: x + box.x1, y1: y + box.y1 };
      if (!isAllSolid(cover, at) || taken.some((t) => overlaps(at, t))) continue;
      best = { position: { x, y }, distance };
    }
  }
  return best;
}

/** `box`, relative to a position, placed at `p`. */
const boxAt = (box: Box, p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });

/**
 * The nearest cover as `nearestCover` finds it, and in the same walk the nearest hit clear of `taken`, no farther than
 * `reach` times the nearest's distance, whose offset from `from` points the other way from the nearest's (their dot
 * product under 0): spec §1.14 step 4. The walk goes on past `maxDistance` only for that second hit, so a hit there is
 * never the nearest. Until the nearest is final (a ring starts past it) the hits met are kept and judged once it is,
 * since a later ring can still hold a nearer hit with another way. Equal distances keep the first found. `other` is
 * null with none in reach, or with the nearest at distance 0 (no way to point). Null when there is no nearest. Pure.
 */
function nearestEitherWay(
  cover: RowCover,
  box: Box,
  from: Vec2,
  taken: readonly Box[],
  maxDistance: number,
  reach: number,
): { nearest: CoverHit; other: CoverHit | null } | null {
  const lastRing = Math.min(Math.floor((reach * maxDistance) / COVER_STEP), lastRingInWorld(box, from));
  let nearest: CoverHit | null = null;
  let other: CoverHit | null = null;
  let unjudged: CoverHit[] | null = [];

  const isOtherWay = (hit: CoverHit, to: CoverHit) =>
    (hit.position.x - from.x) * (to.position.x - from.x) + (hit.position.y - from.y) * (to.position.y - from.y) < 0;
  const judge = (hit: CoverHit, to: CoverHit) => {
    if (hit.distance <= reach * to.distance && (!other || hit.distance < other.distance) && isOtherWay(hit, to)) {
      other = hit;
    }
  };

  for (let ring = 0; ring <= lastRing; ring++) {
    const start = ring * COVER_STEP;
    if (!nearest && start > maxDistance) break;
    if (nearest && start > reach * nearest.distance) break;
    if (nearest && unjudged && start > nearest.distance) {
      for (const hit of unjudged) judge(hit, nearest);
      unjudged = null;
    }
    for (const [i, j] of ringOffsets(ring)) {
      const dx = i * COVER_STEP;
      const dy = j * COVER_STEP;
      const distance = Math.hypot(dx, dy);
      if (distance > reach * (nearest ? nearest.distance : maxDistance)) continue;
      const position = { x: from.x + dx, y: from.y + dy };
      const at = boxAt(box, position);
      if (!isAllSolid(cover, at) || taken.some((t) => overlaps(at, t))) continue;
      const hit = { position, distance };
      if (unjudged) {
        if (distance <= maxDistance && (!nearest || distance < nearest.distance)) nearest = hit;
        unjudged.push(hit);
      } else if (nearest) {
        judge(hit, nearest);
      }
    }
  }
  if (!nearest) return null;
  for (const hit of unjudged ?? []) judge(hit, nearest);
  return { nearest, other };
}

/**
 * The nearer of the world's left and right edges at the robot's own height (spec §1.3 step 2): `hidden` the box wholly
 * past it (its near side on the edge), `short` the box wholly inside it (its far side on the edge), or `from` when
 * `from` lies between the two. Its distance is the horizontal run from `from` to `hidden`.
 */
function nearestEdge(box: Box, from: Vec2): { spot: HideSpot; distance: number } {
  const left = { hidden: -box.x1, short: -box.x0 };
  const right = { hidden: WORLD_WIDTH - box.x0, short: WORLD_WIDTH - box.x1 };
  const leftRun = Math.abs(from.x - left.hidden);
  const rightRun = Math.abs(right.hidden - from.x);
  const edge = leftRun <= rightRun ? left : right;
  const distance = Math.min(leftRun, rightRun);
  const shortRun = Math.abs(edge.short - edge.hidden);
  const short = shortRun < distance ? { x: edge.short, y: from.y } : { ...from };
  return { spot: { kind: 'edge', hidden: { x: edge.hidden, y: from.y }, short }, distance };
}

/**
 * The way out from a leave's band spot (spec §1.17 step 3): the `hidden` of the nearest of the left, right and top
 * edges from `from`, never the bottom. The left and right as nearestEdge's (the box wholly past the side at `from`'s
 * height), the top the box wholly above y = 0 at `from`'s x; the run to each is the straight distance from `from`. Ties
 * go left, then right, then top. Pure.
 */
export function nearestExit(box: Box, from: Vec2): Vec2 {
  const ways = [
    { hidden: { x: -box.x1, y: from.y }, run: Math.abs(from.x + box.x1) },
    { hidden: { x: WORLD_WIDTH - box.x0, y: from.y }, run: Math.abs(WORLD_WIDTH - box.x0 - from.x) },
    { hidden: { x: from.x, y: -box.y1 }, run: Math.abs(from.y + box.y1) },
  ];
  let best = ways[0];
  for (const way of ways) if (way.run < best.run) best = way;
  return best.hidden;
}

/**
 * Just short of `hidden` (spec §1.3 step 4): the first position on the line from `hidden` toward `from`, stepped a
 * COVER_CELL at a time, at which `box` overlaps no solid cell; `from` when the line reaches it first.
 */
function shortOf(cover: RowCover, box: Box, from: Vec2, hidden: Vec2): Vec2 {
  const run = Math.hypot(from.x - hidden.x, from.y - hidden.y);
  for (let t = COVER_CELL; t < run; t += COVER_CELL) {
    const k = t / run;
    const p = { x: hidden.x + (from.x - hidden.x) * k, y: hidden.y + (from.y - hidden.y) * k };
    if (!anySolid(cover, boxAt(box, p))) return p;
  }
  return { ...from };
}

/**
 * Where a robot at `from` hides in the row `cover` is drawn for (spec §1.3): the nearest cover clear of `taken`, or
 * the nearer edge when there is no cover or the edge's run is under EDGE_PREFERENCE times the distance to cover. The
 * cover search stops at the edge's run over EDGE_PREFERENCE, since nothing farther can win. `box` is the robot's
 * drawn box relative to its position, at its row's scale; `from`, `hidden` and `short` are robot positions. The edge
 * is never taken. With `otherWay` (a leave's draw, spec §1.14 step 4) and cover winning, the nearest cover the other
 * way from the nearest within LEAVE_OTHER_WAY_REACH times its distance, found in the same walk, when there is one;
 * the choice between the edge and cover is the nearest's either way. Pure.
 */
export function findHideSpot(cover: RowCover, box: Box, from: Vec2, taken: readonly Box[], otherWay = false): HideSpot {
  const edge = nearestEdge(box, from);
  const maxDistance = edge.distance / EDGE_PREFERENCE;
  const found = otherWay
    ? nearestEitherWay(cover, box, from, taken, maxDistance, LEAVE_OTHER_WAY_REACH)
    : { nearest: nearestCover(cover, box, from, taken, maxDistance), other: null };
  // The bound already keeps out any cover the edge beats; the comparison is the rule as written, a guard against the
  // bound's rounding when EDGE_PREFERENCE is not a power of two.
  if (!found?.nearest || edge.distance < EDGE_PREFERENCE * found.nearest.distance) return edge.spot;
  const spot = found.other ?? found.nearest;
  return { kind: 'cover', hidden: spot.position, short: shortOf(cover, box, from, spot.position) };
}
