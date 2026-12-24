// ========================================
// IMPORTS
// ========================================
import { depthOf, rooftopElement, sceneryElement } from './midgroundSilhouettes';
import { getTerrainProfile, groundYAt, type Step } from './terrainProfile';
import type { Box } from '../types/Box';
import type { Robot } from '../types/Robot';
import { factoryGeometry } from '../components/actors/factoryGeometry';
import { pipeBridgeLayout, type BridgeRect } from '../components/actors/scenery/pipeBridgeLayout';
import { useLocaleStore } from '../stores/localeStore';
import { getLocaleNoiseMap } from '../utils/noiseMaps';
import { svgElementSolid, type SolidShape } from '../utils/svgElementSolid';
import { COVER_CELL, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import { ActorType, type Actor } from '../types/Actor';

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
    const { box } = factoryGeometry(actor);
    const roof = svgElementSolid(rooftopElement(actor)).map((s) => shiftedSolid(s, box.x0, box.y0));
    return [rectSolid(box.x0, box.y0, box.x1, box.y1), ...roof];
  }
  if (actor.type === ActorType.SCENERY) return svgElementSolid(sceneryElement(actor));
  return [];
}

/** Everything solid OceanScene draws at one depth: its factories and scenery, then its pipe bridges (bar and post). */
function depthSolids(actors: readonly Actor[], depth: 'foreground' | 'midground'): SolidShape[] {
  const at = actors.filter((a) => depthOf(a) === depth);
  const bridges = pipeBridgeLayout(at.filter((a) => a.type === ActorType.FACTORY))
    .flatMap(({ bar, post }) => [bridgeSolid(bar), bridgeSolid(post)]);
  return [...at.flatMap(actorSolids), ...bridges];
}

/**
 * What OceanScene draws in front of one robot row (spec §1.3). The front row has the foreground actors and bridges in
 * front of it; the back row has those, the midground actors and bridges, and the ground line. Pure.
 */
export function rowCover(actors: readonly Actor[], ground: readonly Step[], row: CoverRow): RowCover {
  const front = depthSolids(actors, 'foreground');
  if (row === 'foreground') return coverFromShapes(front);
  return coverFromShapes([...front, ...depthSolids(actors, 'midground')], (x) => groundYAt(ground, x));
}

/** Both rows of one placed world, built on first ask and kept for as long as the locale holds the same actors. */
const rowCache = new WeakMap<Actor[], Partial<Record<CoverRow, RowCover>>>();

/** A world with nothing solid in it, for a locale that does not exist. Built on first ask. */
let nothingSolid: RowCover | undefined;

/**
 * A locale's mask for one robot row, from its placed actors and its ground, cached per placed `actors` array (as
 * `getStations` caches): a re-placed world builds anew. An unknown locale has nothing solid in it.
 */
export function getRowCover(localeId: string, row: CoverRow): RowCover {
  const locale = useLocaleStore.getState().getLocaleById(localeId);
  if (!locale) return (nothingSolid ??= coverFromShapes([]));
  let rows = rowCache.get(locale.actors);
  if (!rows) {
    rows = {};
    rowCache.set(locale.actors, rows);
  }
  const cached = rows[row];
  if (cached) return cached;
  const noiseMap = getLocaleNoiseMap(localeId, locale.coordinates.x, locale.coordinates.y);
  const cover = rowCover(locale.actors, getTerrainProfile(localeId, noiseMap).ground, row);
  rows[row] = cover;
  return cover;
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
