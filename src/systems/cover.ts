// ========================================
// IMPORTS
// ========================================
import type { Box } from '../types/Box';
import type { SolidShape } from '../utils/svgElementSolid';
import { COVER_CELL, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';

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
