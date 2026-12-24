// ========================================
// IMPORTS
// ========================================
import { describe, it, expect } from 'vitest';

import { anySolid, coverFromShapes, isAllSolid } from './cover';
import type { Box } from '../types/Box';
import type { SolidShape } from '../utils/svgElementSolid';
import { COVER_CELL, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';

// ========================================
// HELPERS
// ========================================
/** A solid rect, inside on its edges. */
function rect(x0: number, y0: number, x1: number, y1: number): SolidShape {
  return { extent: { x0, y0, x1, y1 }, contains: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 };
}

/** A solid circle: its extent's corners are outside it. */
function circle(cx: number, cy: number, r: number): SolidShape {
  return {
    extent: { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r },
    contains: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r,
  };
}

/** The box of cell (col, row), in scene units. */
function cellBox(col: number, row: number): Box {
  return { x0: col * COVER_CELL, y0: row * COVER_CELL, x1: (col + 1) * COVER_CELL, y1: (row + 1) * COVER_CELL };
}

/** A small seeded generator, so the random boxes are the same every run. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// ========================================
// TESTS
// ========================================
describe('coverFromShapes: a cell is solid exactly when its centre is inside a shape or under the ground', () => {
  it('reads a box inside a solid rect as all solid', () => {
    const cover = coverFromShapes([rect(100, 200, 300, 400)]);
    expect(isAllSolid(cover, { x0: 120, y0: 220, x1: 280, y1: 380 })).toBe(true);
    expect(anySolid(cover, { x0: 120, y0: 220, x1: 280, y1: 380 })).toBe(true);
  });

  it('reads a box crossing the rect edge as not all solid, though some of it is', () => {
    const cover = coverFromShapes([rect(100, 200, 300, 400)]);
    const crossing = { x0: 280, y0: 220, x1: 320, y1: 380 };
    expect(isAllSolid(cover, crossing)).toBe(false);
    expect(anySolid(cover, crossing)).toBe(true);
  });

  it('finds no solid cell in a box touching only air', () => {
    const cover = coverFromShapes([rect(100, 200, 300, 400)]);
    expect(anySolid(cover, { x0: 400, y0: 200, x1: 500, y1: 400 })).toBe(false);
    expect(isAllSolid(cover, { x0: 400, y0: 200, x1: 500, y1: 400 })).toBe(false);
  });

  it('leaves air a cell whose corner a shape covers but whose centre it does not', () => {
    // Cell (1, 1) spans 4..8; its corner (4, 4) is inside this rect, its centre (6, 6) is not.
    const cover = coverFromShapes([rect(2.5, 2.5, 5, 5)]);
    expect(anySolid(cover, cellBox(1, 1))).toBe(false);
    expect(anySolid(cover, cellBox(0, 0))).toBe(false);
  });

  it('makes solid a cell whose centre alone a shape covers', () => {
    const cover = coverFromShapes([rect(5.5, 5.5, 6.5, 6.5)]);
    expect(isAllSolid(cover, cellBox(1, 1))).toBe(true);
    expect(anySolid(cover, { x0: 0, y0: 0, x1: 4, y1: 100 })).toBe(false);
  });

  it('reads a shape by its inside, not its extent: a circle leaves its extent corners air', () => {
    const cover = coverFromShapes([circle(400, 400, 100)]);
    expect(isAllSolid(cover, { x0: 360, y0: 360, x1: 440, y1: 440 })).toBe(true);
    expect(anySolid(cover, { x0: 300, y0: 300, x1: 320, y1: 320 })).toBe(false);
  });

  it('makes every cell at or under the ground solid, and none above it', () => {
    // A slope: the ground drops 1 unit in y for each 4 in x, starting at y = 600.
    const groundY = (x: number) => 600 + x / 4;
    const cover = coverFromShapes([], groundY);
    for (let col = 0; col < WORLD_WIDTH / COVER_CELL; col += 7) {
      for (let row = 0; row < WORLD_HEIGHT / COVER_CELL; row += 3) {
        const cx = (col + 0.5) * COVER_CELL;
        const cy = (row + 0.5) * COVER_CELL;
        expect(anySolid(cover, cellBox(col, row))).toBe(cy >= groundY(cx));
      }
    }
  });

  it('counts a cell whose centre lies exactly on the ground line as under it', () => {
    const cover = coverFromShapes([], () => 6);
    expect(anySolid(cover, cellBox(3, 1))).toBe(true);
    expect(anySolid(cover, cellBox(3, 0))).toBe(false);
  });

  it('reads a box that covers no cell, a zero-width box on a cell boundary, as neither all solid nor any', () => {
    const cover = coverFromShapes([], () => 0);
    expect(isAllSolid(cover, { x0: 8, y0: 100, x1: 8, y1: 140 })).toBe(false);
    expect(anySolid(cover, { x0: 8, y0: 100, x1: 8, y1: 140 })).toBe(false);
  });

  it('fills nothing with no shapes and no ground', () => {
    const cover = coverFromShapes([]);
    expect(anySolid(cover, { x0: 0, y0: 0, x1: WORLD_WIDTH, y1: WORLD_HEIGHT })).toBe(false);
  });
});

describe('isAllSolid and anySolid: the summed-area table answers as a cell-by-cell count would', () => {
  const shapes = [rect(100, 100, 260, 220), circle(700, 500, 90), rect(1500, 40, 1504, 1000), circle(1910, 1070, 30)];
  const groundY = (x: number) => 900 - x / 10;
  const cover = coverFromShapes(shapes, groundY);

  /** Solid by the definition, cell by cell. */
  function solidCell(col: number, row: number): boolean {
    const cx = (col + 0.5) * COVER_CELL;
    const cy = (row + 0.5) * COVER_CELL;
    return cy >= groundY(cx) || shapes.some((s) => s.contains(cx, cy));
  }

  /** The cells a box overlaps, counted one by one: [solid, total]. */
  function count(box: Box): [number, number] {
    const c0 = Math.max(0, Math.floor(box.x0 / COVER_CELL));
    const c1 = Math.min(WORLD_WIDTH / COVER_CELL, Math.ceil(box.x1 / COVER_CELL));
    const r0 = Math.max(0, Math.floor(box.y0 / COVER_CELL));
    const r1 = Math.min(WORLD_HEIGHT / COVER_CELL, Math.ceil(box.y1 / COVER_CELL));
    let solid = 0;
    let total = 0;
    for (let col = c0; col < c1; col++) {
      for (let row = r0; row < r1; row++) {
        total++;
        if (solidCell(col, row)) solid++;
      }
    }
    return [solid, total];
  }

  it('agrees on random boxes inside the world', () => {
    const rand = lcg(107);
    for (let i = 0; i < 400; i++) {
      const w = 1 + rand() * 200;
      const h = 1 + rand() * 200;
      const x0 = rand() * (WORLD_WIDTH - w);
      const y0 = rand() * (WORLD_HEIGHT - h);
      const box = { x0, y0, x1: x0 + w, y1: y0 + h };
      const [solid, total] = count(box);
      expect(anySolid(cover, box), JSON.stringify(box)).toBe(solid > 0);
      expect(isAllSolid(cover, box), JSON.stringify(box)).toBe(total > 0 && solid === total);
    }
  });

  it('agrees on boxes inside the rect, where the answer is mostly all solid', () => {
    const rand = lcg(7);
    let allSolid = 0;
    for (let i = 0; i < 200; i++) {
      const x0 = 100 + rand() * 120;
      const y0 = 100 + rand() * 80;
      const box = { x0, y0, x1: x0 + rand() * 40, y1: y0 + rand() * 40 };
      const [solid, total] = count(box);
      expect(isAllSolid(cover, box), JSON.stringify(box)).toBe(total > 0 && solid === total);
      if (total > 0 && solid === total) allSolid++;
    }
    expect(allSolid).toBeGreaterThan(100);
  });

  it('reads a box whose last row or column is its only solid one', () => {
    // The thin bar at x 1500..1504 fills column 375 only (centre 1502).
    expect(anySolid(cover, { x0: 1480, y0: 200, x1: 1501, y1: 240 })).toBe(true);
    expect(anySolid(cover, { x0: 1480, y0: 200, x1: 1500, y1: 240 })).toBe(false);
    // The rect's top row of cells is row 25 (centre 102); a box ending in row 25 sees it.
    expect(anySolid(cover, { x0: 120, y0: 60, x1: 160, y1: 101 })).toBe(true);
    expect(anySolid(cover, { x0: 120, y0: 60, x1: 160, y1: 100 })).toBe(false);
  });
});

describe('a box that leaves the world', () => {
  const cover = coverFromShapes([], () => 0);

  it('is never all solid, though every cell of the world is', () => {
    expect(isAllSolid(cover, { x0: 0, y0: 0, x1: WORLD_WIDTH, y1: WORLD_HEIGHT })).toBe(true);
    expect(isAllSolid(cover, { x0: -10, y0: 100, x1: 30, y1: 140 })).toBe(false);
    expect(isAllSolid(cover, { x0: WORLD_WIDTH - 30, y0: 100, x1: WORLD_WIDTH + 10, y1: 140 })).toBe(false);
    expect(isAllSolid(cover, { x0: 100, y0: -10, x1: 140, y1: 30 })).toBe(false);
    expect(isAllSolid(cover, { x0: 100, y0: WORLD_HEIGHT - 30, x1: 140, y1: WORLD_HEIGHT + 10 })).toBe(false);
    expect(isAllSolid(cover, { x0: -200, y0: -200, x1: -100, y1: -100 })).toBe(false);
  });

  it('counts its solid cells inside the world only', () => {
    expect(anySolid(cover, { x0: -10, y0: 100, x1: 30, y1: 140 })).toBe(true);
    expect(anySolid(cover, { x0: -200, y0: -200, x1: -100, y1: -100 })).toBe(false);
    expect(anySolid(cover, { x0: WORLD_WIDTH, y0: 0, x1: WORLD_WIDTH + 50, y1: 50 })).toBe(false);
  });
});
