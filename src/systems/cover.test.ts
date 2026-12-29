// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, beforeAll } from 'vitest';

import {
  anySolid,
  coverFromShapes,
  findHideSpot,
  getRowCover,
  isAllSolid,
  nearestCover,
  nearestExit,
  rowCovers,
  type HideSpot,
  type RowCover,
} from './cover';
import { placeDistrict } from './districts';
import { getRecipeRow } from './factoryPlacementSystem';
import { SIM_SEED_COORDS } from './lifecycleSim';
import {
  actorSilhouettes,
  groundSilhouettes,
  midgroundSilhouettes,
  rooftopElement,
  sceneryElement,
} from './midgroundSilhouettes';
import { getTerrainProfile, groundYAt, type Step } from './terrainProfile';
import type { Box } from '../types/Box';
import { factoryGeometry } from '../components/actors/factoryGeometry';
import { pipeBridgeLayout } from '../components/actors/scenery/pipeBridgeLayout';
import { useAttenuationStyleStore } from '../stores/attenuationStyleStore';
import { useLocaleStore } from '../stores/localeStore';
import { getLocaleNoiseMap } from '../utils/noiseMaps';
import { svgElementSolid, type SolidShape } from '../utils/svgElementSolid';
import { COVER_CELL, COVER_STEP, EDGE_PREFERENCE, LEAVE_OTHER_WAY_REACH, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import { ActorType, type Actor } from '../types/Actor';
import type { Vec2 } from '../types/Vec2';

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

describe('nearestCover: the nearest position at which a box is all solid and clear of the taken boxes', () => {
  // A 16-unit box about the position, as a robot's box is relative to its position.
  const box: Box = { x0: -8, y0: -8, x1: 8, y1: 8 };
  const from = { x: 400, y: 400 };

  // Two solid blocks on the robot's height: the nearer to its right, the farther to its left. The box is all solid at
  // x 472..488 in the nearer (the nearest 72 away) and at x 184..200 in the farther (the nearest 200 away).
  const near = rect(464, 384, 496, 416);
  const far = rect(176, 384, 208, 416);
  const twoBlocks = coverFromShapes([near, far]);
  const nearBox: Box = near.extent;

  it('returns the nearer block, at its nearest position on the search grid', () => {
    expect(nearestCover(twoBlocks, box, from, [], 1000)).toEqual({ position: { x: 472, y: 400 }, distance: 72 });
  });

  it('returns the farther block when the nearer is taken', () => {
    expect(nearestCover(twoBlocks, box, from, [nearBox], 1000)).toEqual({ position: { x: 200, y: 400 }, distance: 200 });
  });

  it('passes over a position whose box only partly overlaps a taken box', () => {
    // The nearer block's left part taken: positions 472 and 480 overlap it, 488 does not.
    const leftPart: Box = { x0: 464, y0: 384, x1: 478, y1: 416 };
    expect(nearestCover(twoBlocks, box, from, [leftPart], 1000)).toEqual({ position: { x: 488, y: 400 }, distance: 88 });
  });

  it('takes a position whose box only touches a taken box', () => {
    const touching: Box = { x0: 440, y0: 384, x1: 464, y1: 416 };
    expect(nearestCover(twoBlocks, box, from, [touching], 1000)).toEqual({ position: { x: 472, y: 400 }, distance: 72 });
  });

  it('returns a nearer hit in a later ring over the first ring that has one: a straight hit beats a diagonal', () => {
    // Each block fits the box at one position only. The diagonal one is 5 steps out each way (ring 5, 56.6 away); the
    // straight one is 6 steps to the right (ring 6, 48 away).
    const diagonal = rect(432, 432, 448, 448);
    const straight = rect(440, 392, 456, 408);
    const cover = coverFromShapes([diagonal, straight]);
    expect(nearestCover(cover, box, from, [], 1000)).toEqual({ position: { x: 448, y: 400 }, distance: 48 });
    // Alone, the diagonal one is found, so it is in reach and the search chose between the two.
    expect(nearestCover(coverFromShapes([diagonal]), box, from, [], 1000)).toEqual({
      position: { x: 440, y: 440 },
      distance: Math.hypot(40, 40),
    });
  });

  it('finds cover at exactly maxDistance, and nothing past it', () => {
    expect(nearestCover(twoBlocks, box, from, [], 72)).toEqual({ position: { x: 472, y: 400 }, distance: 72 });
    expect(nearestCover(twoBlocks, box, from, [], 71)).toBeNull();
    // The nearer taken, the farther lies past the bound.
    expect(nearestCover(twoBlocks, box, from, [nearBox], 150)).toBeNull();
    // A ring's corners lie farther than its side: the diagonal block, ring 5 and 56.6 away, is past a bound of 50
    // though ring 5 starts inside it.
    expect(nearestCover(coverFromShapes([rect(432, 432, 448, 448)]), box, from, [], 50)).toBeNull();
  });

  it('returns null when there is no cover, even with no bound', () => {
    expect(nearestCover(coverFromShapes([]), box, from, [], 1000)).toBeNull();
    expect(nearestCover(coverFromShapes([]), box, from, [], Infinity)).toBeNull();
  });

  it('returns the robot where it is, at no distance, when it already stands in cover', () => {
    const around = coverFromShapes([rect(380, 380, 420, 420)]);
    expect(nearestCover(around, box, from, [], 1000)).toEqual({ position: { x: 400, y: 400 }, distance: 0 });
  });

  it('never returns a box that leaves the world, though the world past the edge is all solid', () => {
    const everything = coverFromShapes([], () => 0);
    expect(nearestCover(everything, box, { x: 4, y: 4 }, [], 1000)).toEqual({
      position: { x: 12, y: 12 },
      distance: Math.hypot(8, 8),
    });
  });
});

describe('findHideSpot: the nearest cover, or the nearer edge when there is none or it is far nearer', () => {
  // A robot's box is lopsided about its position, as a gem's is: a mix-up of its left and right sides shows.
  const box: Box = { x0: -6, y0: -10, x1: 10, y1: 10 };
  const at = (p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });

  /** A block filling exactly the cells the box overlaps at `p`, so the box is all solid there and nowhere else. */
  function blockFor(p: Vec2): SolidShape {
    const b = at(p);
    const x0 = Math.floor(b.x0 / COVER_CELL) * COVER_CELL;
    const y0 = Math.floor(b.y0 / COVER_CELL) * COVER_CELL;
    const x1 = Math.ceil(b.x1 / COVER_CELL) * COVER_CELL;
    const y1 = Math.ceil(b.y1 / COVER_CELL) * COVER_CELL;
    // Inset a hair, so the block's edge does not take in the centres of the cells beside it.
    return rect(x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01);
  }

  const leftEdge = (y: number): HideSpot => ({ kind: 'edge', hidden: { x: -box.x1, y }, short: { x: -box.x0, y } });
  const rightEdge = (y: number): HideSpot => ({
    kind: 'edge',
    hidden: { x: WORLD_WIDTH - box.x0, y },
    short: { x: WORLD_WIDTH - box.x1, y },
  });

  describe('the edge', () => {
    it('is the spot when there is no cover: wholly past the left edge at the robot height, just inside it short', () => {
      const from = { x: 400, y: 500 };
      const spot = findHideSpot(coverFromShapes([]), box, from, []);
      expect(spot).toEqual(leftEdge(500));
      // Hidden: the box's near side on x = 0. Short: the box's far side on x = 0, wholly in the world.
      expect(at(spot.hidden).x1).toBe(0);
      expect(at(spot.short).x0).toBe(0);
    });

    it('is the nearer of the two: the right edge for a robot nearer the right', () => {
      const spot = findHideSpot(coverFromShapes([]), box, { x: 1700, y: 300 }, []);
      expect(spot).toEqual(rightEdge(300));
      expect(at(spot.hidden).x0).toBe(WORLD_WIDTH);
      expect(at(spot.short).x1).toBe(WORLD_WIDTH);
    });

    it('takes the left edge for a robot just left of the middle, the right edge just right of it', () => {
      // The two runs are equal where from.x + box.x1 = WORLD_WIDTH - box.x0 - from.x.
      const middle = (WORLD_WIDTH - box.x0 - box.x1) / 2;
      expect(findHideSpot(coverFromShapes([]), box, { x: middle - 1, y: 200 }, [])).toEqual(leftEdge(200));
      expect(findHideSpot(coverFromShapes([]), box, { x: middle + 1, y: 200 }, [])).toEqual(rightEdge(200));
    });

    it('follows the same rule in either row: shapes alone, or shapes and the ground far below', () => {
      const from = { x: 100, y: 400 };
      const frontRow = coverFromShapes([rect(900, 100, 1000, 200)]);
      const backRow = coverFromShapes([rect(900, 100, 1000, 200)], () => 1000);
      expect(findHideSpot(frontRow, box, from, [])).toEqual(leftEdge(400));
      expect(findHideSpot(backRow, box, from, [])).toEqual(leftEdge(400));
      // The ground is cover in the back row: a robot just above it, far from both edges, hides in it.
      expect(findHideSpot(backRow, box, { x: 960, y: 980 }, []).kind).toBe('cover');
    });

    it('stops short at from for a robot already partly past the edge', () => {
      // At x 2 the box spans -4..12: the line from hidden (-10) reaches from before the box is wholly inside.
      const from = { x: 2, y: 600 };
      expect(findHideSpot(coverFromShapes([]), box, from, [])).toEqual({ ...leftEdge(600), short: from });
    });

    it('is never taken: a box held at the edge leaves it the spot', () => {
      const from = { x: 400, y: 500 };
      const held = [at(leftEdge(500).hidden), at(leftEdge(500).short)];
      expect(findHideSpot(coverFromShapes([]), box, from, held)).toEqual(leftEdge(500));
    });

    it('is the spot when the only cover is taken', () => {
      const from = { x: 960, y: 500 };
      const cover = coverFromShapes([blockFor({ x: 1024, y: 500 })]);
      expect(findHideSpot(cover, box, from, []).kind).toBe('cover');
      expect(findHideSpot(cover, box, from, [at({ x: 1024, y: 500 })])).toEqual(rightEdge(500));
    });
  });

  describe('the choice: the edge only when its run is under EDGE_PREFERENCE times the distance to cover', () => {
    // Cover fits the box at one place only, 160 to the right; the left edge's run is from.x + box.x1.
    const coverDistance = 160;
    const fromAtRatio = EDGE_PREFERENCE * coverDistance - box.x1;
    const choose = (fromX: number) => {
      const from = { x: fromX, y: 500 };
      const cover = coverFromShapes([blockFor({ x: fromX + coverDistance, y: 500 })]);
      return { from, spot: findHideSpot(cover, box, from, []) };
    };

    it('takes the edge just under the ratio: cover that far lies past the search bound', () => {
      const { spot } = choose(fromAtRatio - 0.5);
      expect(spot).toEqual(leftEdge(500));
    });

    it('takes the cover at exactly the ratio', () => {
      const { from, spot } = choose(fromAtRatio);
      expect(spot.kind).toBe('cover');
      expect(spot.hidden).toEqual({ x: from.x + coverDistance, y: 500 });
    });

    it('takes the cover over the ratio', () => {
      const { from, spot } = choose(fromAtRatio + 0.5);
      expect(spot.kind).toBe('cover');
      expect(spot.hidden).toEqual({ x: from.x + coverDistance, y: 500 });
    });

    it('takes cover nearer than the edge', () => {
      const from = { x: 400, y: 500 };
      const spot = findHideSpot(coverFromShapes([blockFor({ x: 440, y: 500 })]), box, from, []);
      expect(spot.kind).toBe('cover');
      expect(spot.hidden).toEqual({ x: 440, y: 500 });
    });
  });

  describe('just short: where the robot stops, fully in view, before it slides behind', () => {
    // A wide block to the right of the robot; the box first fits wholly in it at x 1024.
    const wide = coverFromShapes([rect(1016, 480, 1200, 520)]);

    it('is hidden all solid and short with no solid cell, short the first clear position back toward from', () => {
      const from = { x: 960, y: 500 };
      const spot = findHideSpot(wide, box, from, []);
      expect(spot.kind).toBe('cover');
      expect(spot.hidden).toEqual({ x: 1024, y: 500 });
      expect(isAllSolid(wide, at(spot.hidden))).toBe(true);
      // Back from 1024 a cell at a time: the box's right side clears the block's first solid cell (1016) at 1004.
      expect(spot.short).toEqual({ x: 1004, y: 500 });
      expect(anySolid(wide, at(spot.short))).toBe(false);
      expect(anySolid(wide, at({ x: 1008, y: 500 }))).toBe(true);
    });

    it('lies on the line from hidden toward from when cover is off the robot row: the first clear step', () => {
      const cover = coverFromShapes([rect(1100, 280, 1300, 420)]);
      const from = { x: 960, y: 500 };
      const spot = findHideSpot(cover, box, from, []);
      expect(spot.kind).toBe('cover');
      expect(isAllSolid(cover, at(spot.hidden))).toBe(true);
      expect(anySolid(cover, at(spot.short))).toBe(false);
      // On the segment from hidden to from.
      const run = Math.hypot(from.x - spot.hidden.x, from.y - spot.hidden.y);
      const back = Math.hypot(spot.short.x - spot.hidden.x, spot.short.y - spot.hidden.y);
      const toFrom = Math.hypot(from.x - spot.short.x, from.y - spot.short.y);
      expect(back + toFrom).toBeCloseTo(run, 6);
      expect(spot.hidden.y).not.toBe(from.y);
      expect(spot.hidden.x).not.toBe(from.x);
      // A whole number of cells back, and one cell less still touches solid.
      expect(back / COVER_CELL).toBeCloseTo(Math.round(back / COVER_CELL), 6);
      const k = (back - COVER_CELL) / run;
      const oneLess = {
        x: spot.hidden.x + (from.x - spot.hidden.x) * k,
        y: spot.hidden.y + (from.y - spot.hidden.y) * k,
      };
      expect(anySolid(cover, at(oneLess))).toBe(true);
    });

    it('falls back to from for a robot standing in front of solid', () => {
      // The box at 1012 reaches into the block; the line from hidden (1028) meets from before it clears.
      const from = { x: 1012, y: 500 };
      const spot = findHideSpot(wide, box, from, []);
      expect(spot.kind).toBe('cover');
      expect(spot.hidden).toEqual({ x: 1028, y: 500 });
      expect(spot.short).toEqual(from);
    });

    it('is from, and hidden is too, for a robot already in cover', () => {
      const from = { x: 1100, y: 500 };
      expect(findHideSpot(wide, box, from, [])).toEqual({ kind: 'cover', hidden: from, short: from });
    });
  });

  describe('the other way: with the flag, the nearest cover the other way from the nearest, within the reach', () => {
    // From the middle of the world, so both edges are far and cover wins. The nearest block fits the box 64 to the
    // right; a block the other way, to the left, is taken when it lies within LEAVE_OTHER_WAY_REACH times that.
    const from = { x: 960, y: 500 };
    const nearest = { x: 1024, y: 500 };
    const nearestDistance = nearest.x - from.x;
    // The farthest grid position within the reach, and the first past it.
    const withinReach = Math.floor((LEAVE_OTHER_WAY_REACH * nearestDistance) / COVER_STEP) * COVER_STEP;
    const pastReach = withinReach + COVER_STEP;
    const left = (distance: number) => ({ x: from.x - distance, y: 500 });
    /** The spot a world holding only the block at `p` gives: the cover at `p`, with its own short. */
    const alone = (p: Vec2) => findHideSpot(coverFromShapes([blockFor(p)]), box, from, []);

    it('takes the far side when there is cover on both sides, with its own short; without the flag, the nearest', () => {
      const far = left(withinReach);
      const cover = coverFromShapes([blockFor(nearest), blockFor(far)]);
      expect(findHideSpot(cover, box, from, [], true)).toEqual(alone(far));
      expect(findHideSpot(cover, box, from, [], false)).toEqual(alone(nearest));
      expect(findHideSpot(cover, box, from, [])).toEqual(alone(nearest));
    });

    it('takes the nearest when the far side lies past the reach', () => {
      const cover = coverFromShapes([blockFor(nearest), blockFor(left(pastReach))]);
      expect(findHideSpot(cover, box, from, [], true)).toEqual(alone(nearest));
    });

    it('takes the nearest when nothing lies the other way: only farther the same way, or square to it', () => {
      const sameWay = coverFromShapes([blockFor(nearest), blockFor({ x: 1080, y: 500 })]);
      expect(findHideSpot(sameWay, box, from, [], true)).toEqual(alone(nearest));
      // Straight down from the robot: square to the nearest's way (no dot product under 0), and within the reach.
      const square = coverFromShapes([blockFor(nearest), blockFor({ x: 960, y: 580 })]);
      expect(findHideSpot(square, box, from, [], true)).toEqual(alone(nearest));
    });

    it('passes over the other way spot when it is taken, to the next clear one the other way, then the nearest', () => {
      // Both the other way and within the reach: a block 80 to the left, and one 80 left and 80 up (113 away).
      const first = { x: 880, y: 500 };
      const second = { x: 880, y: 420 };
      const cover = coverFromShapes([blockFor(nearest), blockFor(first), blockFor(second)]);
      expect(findHideSpot(cover, box, from, [], true).hidden).toEqual(first);
      expect(findHideSpot(cover, box, from, [at(first)], true).hidden).toEqual(second);
      expect(findHideSpot(cover, box, from, [at(first), at(second)], true).hidden).toEqual(nearest);
    });

    it('judges the other way from the nearest as finally found, not from the first hit the walk met', () => {
      // A straight block 48 to the right (ring 6) is nearer than two diagonals 56.6 away (ring 5), met first: one down
      // and to the left, the other way from it; one down and to the right, not.
      const straight = { x: 1008, y: 500 };
      const downLeft = { x: 920, y: 540 };
      const downRight = { x: 1000, y: 540 };
      const cover = coverFromShapes([blockFor(straight), blockFor(downLeft), blockFor(downRight)]);
      expect(findHideSpot(cover, box, from, []).hidden).toEqual(straight);
      expect(findHideSpot(cover, box, from, [], true).hidden).toEqual(downLeft);
    });

    it('leaves the edge the spot when it wins, with or without the flag', () => {
      // Cover 160 to the right of a robot near the left edge, just under the ratio: the edge wins.
      const fromX = EDGE_PREFERENCE * 160 - box.x1 - 0.5;
      const nearEdge = { x: fromX, y: 500 };
      const cover = coverFromShapes([blockFor({ x: fromX + 160, y: 500 })]);
      expect(findHideSpot(cover, box, nearEdge, [], true)).toEqual(leftEdge(500));
      expect(findHideSpot(coverFromShapes([]), box, { x: 400, y: 500 }, [], true)).toEqual(leftEdge(500));
    });

    it('takes the nearest, where the robot stands, when it is already hidden: the nearest has no way', () => {
      const inCover = { x: 1100, y: 500 };
      const cover = coverFromShapes([rect(1016, 480, 1200, 520), blockFor({ x: 1060, y: 440 })]);
      expect(findHideSpot(cover, box, inCover, [], true)).toEqual({ kind: 'cover', hidden: inCover, short: inCover });
    });
  });

  it('is pure: two calls agree, and neither changes its arguments', () => {
    const cover = coverFromShapes([rect(1100, 280, 1300, 420), rect(1016, 480, 1200, 520)]);
    const from = Object.freeze({ x: 960, y: 500 });
    const taken = Object.freeze([Object.freeze(at({ x: 1024, y: 500 }))]);
    const frozenBox = Object.freeze({ ...box });
    const table = cover.table.slice();
    const first = findHideSpot(cover, frozenBox, from, taken);
    expect(findHideSpot(cover, frozenBox, from, taken)).toEqual(first);
    // Entry by entry: a deep toEqual over the table's 130,000 entries takes most of a second.
    expect(cover.table.every((v, i) => v === table[i])).toBe(true);
  });
});

// Roadmap 107 Task 27o (spec §1.17 step 3): the way out from a leave's band spot, the nearest of the left, right and
// top edges, never the bottom; its `hidden` the box wholly past that edge. Ties go left, then right, then top.
describe('nearestExit: the nearest of the left, right and top edges', () => {
  // Lopsided both ways, so a mix-up of a box's sides shows.
  const box: Box = { x0: -6, y0: -10, x1: 10, y1: 14 };
  const at = (p: Vec2): Box => ({ x0: p.x + box.x0, y0: p.y + box.y0, x1: p.x + box.x1, y1: p.y + box.y1 });

  it('leaves by the left near the left: the box wholly past x = 0 at its own height', () => {
    const hidden = nearestExit(box, { x: 50, y: 500 });
    expect(hidden).toEqual({ x: -box.x1, y: 500 });
    expect(at(hidden).x1).toBe(0);
  });

  it('leaves by the right near the right: the box wholly past WORLD_WIDTH at its own height', () => {
    const hidden = nearestExit(box, { x: WORLD_WIDTH - 50, y: 500 });
    expect(hidden).toEqual({ x: WORLD_WIDTH - box.x0, y: 500 });
    expect(at(hidden).x0).toBe(WORLD_WIDTH);
  });

  it('leaves by the top near the top: the box wholly above y = 0 at its own x', () => {
    const hidden = nearestExit(box, { x: 900, y: 60 });
    expect(hidden).toEqual({ x: 900, y: -box.y1 });
    expect(at(hidden).y1).toBe(0);
  });

  it('never leaves by the bottom, however near it', () => {
    const hidden = nearestExit(box, { x: 900, y: WORLD_HEIGHT - 5 });
    expect(hidden.y).toBe(WORLD_HEIGHT - 5);
    expect(at(hidden).x1 <= 0 || at(hidden).x0 >= WORLD_WIDTH).toBe(true);
  });

  it('a corner goes to whichever run is shorter: the top over the left when the top is nearer', () => {
    // Left run: 40 + 10 = 50. Top run: 30 + 14 = 44.
    expect(nearestExit(box, { x: 40, y: 30 })).toEqual({ x: 40, y: -box.y1 });
    // Left run: 20 + 10 = 30. Top run: 30 + 14 = 44.
    expect(nearestExit(box, { x: 20, y: 30 })).toEqual({ x: -box.x1, y: 30 });
  });

  it('ties go left, then right, then top', () => {
    // Left and top runs both 50: from.x + 10 = from.y + 14.
    expect(nearestExit(box, { x: 40, y: 36 })).toEqual({ x: -box.x1, y: 36 });
    // Right and top runs both 50: WORLD_WIDTH + 6 - from.x = from.y + 14.
    expect(nearestExit(box, { x: WORLD_WIDTH - 44, y: 36 })).toEqual({ x: WORLD_WIDTH - box.x0, y: 36 });
    // Left and right runs equal: from.x + 10 = WORLD_WIDTH + 6 - from.x, the top far away.
    const middle = (WORLD_WIDTH - box.x0 - box.x1) / 2;
    expect(nearestExit(box, { x: middle, y: 1000 })).toEqual({ x: -box.x1, y: 1000 });
  });
});

// ========================================
// REAL WORLDS (the 121-seed grid, as midgroundSilhouettes.test.tsx runs it)
// ========================================
const depthOf = (a: Actor) => getRecipeRow(a.config?.district ?? 'dense', a.config?.row ?? -1)?.depth;

interface World {
  id: string;
  actors: Actor[];
  ground: Step[];
  front: RowCover;
  back: RowCover;
}

let WORLDS: World[] = [];

function registerLocale(id: string, x: number, y: number): void {
  useLocaleStore.getState().addLocale('pelagos', {
    id, attenuationStyleId: 'pelagos', name: id, coordinates: { x, y },
    dayStartTimestamp: 0, createdAtMeasure: 0, robots: [], actors: [], companies: [],
  });
}

const intersects = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * The part of `b` inside the world whose every overlapped cell has its centre inside `b`: half a cell in from each
 * side. Null when nothing is left.
 */
function cellsWithin(b: Box): Box | null {
  const h = COVER_CELL / 2;
  const r = {
    x0: Math.max(0, b.x0) + h,
    y0: Math.max(0, b.y0) + h,
    x1: Math.min(WORLD_WIDTH, b.x1) - h,
    y1: Math.min(WORLD_HEIGHT, b.y1) - h,
  };
  return r.x1 > r.x0 && r.y1 > r.y0 ? r : null;
}

/** Every box drawn at `depth`: its actors' silhouettes and its pipe bridges, each wide enough to hold the stroke. */
function drawnBoxes(actors: readonly Actor[], depth: 'foreground' | 'midground'): Box[] {
  const at = actors.filter((a) => depthOf(a) === depth);
  const bridges = pipeBridgeLayout(at.filter((a) => a.type === ActorType.FACTORY))
    .flatMap(({ bar, post }) => [bar, post])
    .map((r) => ({ x0: r.x - 1, y0: r.y - 1, x1: r.x + r.width + 1, y1: r.y + r.height + 1 }));
  return [...at.flatMap(actorSilhouettes), ...bridges];
}

/** Every box drawn in front of `row` but `except`'s own: the actors and bridges, and for the back row the ground. */
function boxesInFront(w: World, row: 'foreground' | 'background', except: Actor): Box[] {
  const actors = w.actors.filter((a) => a !== except);
  const fg = drawnBoxes(actors, 'foreground');
  return row === 'foreground' ? fg : [...fg, ...drawnBoxes(actors, 'midground'), ...groundSilhouettes(w.ground)];
}

/** A shape moved by (dx, dy). */
function movedSolid(s: SolidShape, dx: number, dy: number): SolidShape {
  const { x0, y0, x1, y1 } = s.extent;
  return { extent: { x0: x0 + dx, y0: y0 + dy, x1: x1 + dx, y1: y1 + dy }, contains: (x, y) => s.contains(x - dx, y - dy) };
}

/** The first cell, in the world, whose centre is inside one of `shapes` and inside none of `avoid`. Null when none. */
function cellOnlyIn(shapes: readonly SolidShape[], avoid: readonly Box[]): [number, number] | null {
  for (const s of shapes) {
    const c0 = Math.max(0, Math.floor(s.extent.x0 / COVER_CELL));
    const c1 = Math.min(WORLD_WIDTH / COVER_CELL, Math.ceil(s.extent.x1 / COVER_CELL));
    const r0 = Math.max(0, Math.floor(s.extent.y0 / COVER_CELL));
    const r1 = Math.min(WORLD_HEIGHT / COVER_CELL, Math.ceil(s.extent.y1 / COVER_CELL));
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const x = (c + 0.5) * COVER_CELL;
        const y = (r + 0.5) * COVER_CELL;
        if (s.contains(x, y) && !avoid.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) return [c, r];
      }
    }
  }
  return null;
}

describe('rowCovers: what OceanScene draws in front of each robot row, on the 121-seed grid', () => {
  beforeAll(() => {
    useAttenuationStyleStore.setState({
      attenuationStyles: [{ id: 'pelagos', name: 'Pelagos', locales: [], currentLocaleId: null }],
      currentAttenuationStyleId: 'pelagos',
    } as never);
    // Building both rows of every world is also the proof that no family throws, at either depth.
    WORLDS = SIM_SEED_COORDS.map(({ x, y }) => {
      const id = `cover-${x}-${y}`;
      registerLocale(id, x, y);
      const actors = placeDistrict(id);
      const { ground } = getTerrainProfile(id, getLocaleNoiseMap(id, x, y));
      const { foreground: front, background: back } = rowCovers(actors, ground);
      return { id, actors, ground, front, back };
    });
  }, 60_000);

  it('puts every cell under the ground line in the back row, and none in the front row unless a foreground shape is there', () => {
    let clearInFront = 0;
    for (const w of WORLDS) {
      const fg = drawnBoxes(w.actors, 'foreground');
      for (let c = 0; c < WORLD_WIDTH / COVER_CELL; c++) {
        const cx = (c + 0.5) * COVER_CELL;
        const r = Math.ceil(groundYAt(w.ground, cx) / COVER_CELL - 0.5);
        const column = { x0: c * COVER_CELL, y0: r * COVER_CELL, x1: (c + 1) * COVER_CELL, y1: WORLD_HEIGHT };
        expect(isAllSolid(w.back, column), `${w.id} column ${c}`).toBe(true);
        const cy = (r + 0.5) * COVER_CELL;
        if (fg.some((b) => cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1)) continue;
        expect(anySolid(w.front, cellBox(c, r)), `${w.id} front, cell ${c},${r}`).toBe(false);
        clearInFront++;
      }
    }
    expect(clearInFront).toBeGreaterThan(0);
  });

  it("holds a factory body's box all solid in the row it stands in front of", () => {
    let checked = 0;
    for (const w of WORLDS) {
      for (const a of w.actors) {
        const depth = depthOf(a);
        if (a.type !== ActorType.FACTORY || (depth !== 'foreground' && depth !== 'midground')) continue;
        const body = cellsWithin(factoryGeometry(a).box);
        if (!body) continue;
        expect(isAllSolid(w.back, body), `${w.id} ${a.id} back`).toBe(true);
        if (depth === 'foreground') expect(isAllSolid(w.front, body), `${w.id} ${a.id} front`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('keeps a midground factory out of the front row where nothing in front overlaps it', () => {
    let checked = 0;
    for (const w of WORLDS) {
      const fg = drawnBoxes(w.actors, 'foreground');
      for (const a of w.actors) {
        if (a.type !== ActorType.FACTORY || depthOf(a) !== 'midground') continue;
        const { box } = factoryGeometry(a);
        const body = cellsWithin(box);
        if (!body || fg.some((b) => intersects(b, box))) continue;
        expect(anySolid(w.front, body), `${w.id} ${a.id}`).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('leaves the background factories out of both rows', () => {
    let checked = 0;
    for (const w of WORLDS) {
      const inFront = [...drawnBoxes(w.actors, 'foreground'), ...midgroundSilhouettes(w.actors, w.ground)];
      for (const a of w.actors) {
        if (a.type !== ActorType.FACTORY || depthOf(a) !== 'background') continue;
        const { box } = factoryGeometry(a);
        const body = cellsWithin(box);
        if (!body || inFront.some((b) => intersects(b, box))) continue;
        expect(anySolid(w.back, body), `${w.id} ${a.id}`).toBe(false);
        expect(anySolid(w.front, body), `${w.id} ${a.id} front`).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("does not hold a crane's box all solid: its lattice is stroke, and a stroke is air", () => {
    let checked = 0;
    for (const w of WORLDS) {
      for (const a of w.actors) {
        if (a.type !== ActorType.SCENERY || a.config?.kind !== 'crane' || depthOf(a) !== 'foreground') continue;
        const [drawn] = actorSilhouettes(a);
        const box = drawn && cellsWithin(drawn);
        if (!box) continue;
        // A crane wholly behind the other foreground boxes (a factory in front of it) is rightly all solid.
        const others = drawnBoxes(w.actors.filter((o) => o !== a), 'foreground').map((b) => rect(b.x0, b.y0, b.x1, b.y1));
        if (isAllSolid(coverFromShapes(others), box)) continue;
        expect(isAllSolid(w.front, box), `${w.id} ${a.id}`).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("fills a scenery actor's own shapes in the row it stands in front of, and keeps midground scenery out of the front row", () => {
    let filled = 0;
    let keptOut = 0;
    for (const w of WORLDS) {
      const fg = drawnBoxes(w.actors, 'foreground');
      for (const a of w.actors) {
        const depth = depthOf(a);
        if (a.type !== ActorType.SCENERY || (depth !== 'foreground' && depth !== 'midground')) continue;
        const row = depth === 'foreground' ? 'foreground' : 'background';
        const cell = cellOnlyIn(svgElementSolid(sceneryElement(a)), boxesInFront(w, row, a));
        if (cell) {
          expect(anySolid(row === 'foreground' ? w.front : w.back, cellBox(...cell)), `${w.id} ${a.id}`).toBe(true);
          filled++;
        }
        if (depth !== 'midground') continue;
        const [drawn] = actorSilhouettes(a);
        const box = drawn && cellsWithin(drawn);
        if (!box || fg.some((b) => intersects(b, drawn))) continue;
        expect(anySolid(w.front, box), `${w.id} ${a.id} front`).toBe(false);
        keptOut++;
      }
    }
    expect(filled).toBeGreaterThan(0);
    expect(keptOut).toBeGreaterThan(0);
  }, 60_000);

  it("fills a rooftop greeble's shapes where the renderer draws them, on top of the body", () => {
    let checked = 0;
    for (const w of WORLDS) {
      for (const a of w.actors) {
        const depth = depthOf(a);
        if (a.type !== ActorType.FACTORY || (depth !== 'foreground' && depth !== 'midground')) continue;
        const geometry = factoryGeometry(a);
        const { box } = geometry;
        const roof = svgElementSolid(rooftopElement(a, geometry)).map((s) => movedSolid(s, box.x0, box.y0));
        const row = depth === 'foreground' ? 'foreground' : 'background';
        const cell = cellOnlyIn(roof, [box, ...boxesInFront(w, row, a)]);
        if (!cell) continue;
        expect(anySolid(row === 'foreground' ? w.front : w.back, cellBox(...cell)), `${w.id} ${a.id}`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  }, 60_000);

  it("fills each pipe bridge's bar and post in the row it stands in front of", () => {
    let checked = 0;
    for (const w of WORLDS) {
      for (const depth of ['foreground', 'midground'] as const) {
        const cover = depth === 'foreground' ? w.front : w.back;
        const factories = w.actors.filter((a) => a.type === ActorType.FACTORY && depthOf(a) === depth);
        for (const { bar, post } of pipeBridgeLayout(factories)) {
          for (const r of [bar, post]) {
            const inner = cellsWithin({ x0: r.x, y0: r.y, x1: r.x + r.width, y1: r.y + r.height });
            if (!inner) continue;
            expect(isAllSolid(cover, inner), `${w.id} ${depth} bridge ${JSON.stringify(r)}`).toBe(true);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  describe("getRowCover: one build per placed world and row, from the locale's actors and ground", () => {
    it('returns the same object for the same placed world, and a new one once the actors change', () => {
      const w = WORLDS[5];
      useLocaleStore.getState().setLocaleData(w.id, { actors: w.actors });
      const front = getRowCover(w.id, 'foreground');
      const back = getRowCover(w.id, 'background');
      expect(getRowCover(w.id, 'foreground')).toBe(front);
      expect(getRowCover(w.id, 'background')).toBe(back);
      expect(back).not.toBe(front);
      expect(back).toEqual(w.back);
      expect(front).toEqual(w.front);

      useLocaleStore.getState().setLocaleData(w.id, { actors: [...w.actors] });
      const replaced = getRowCover(w.id, 'background');
      expect(replaced).not.toBe(back);
      expect(replaced).toEqual(w.back);
    }, 60_000);

    it('gives an unknown locale a world with nothing solid in it', () => {
      const none = getRowCover('no-such-locale', 'background');
      expect(anySolid(none, { x0: 0, y0: 0, x1: WORLD_WIDTH, y1: WORLD_HEIGHT })).toBe(false);
    });
  });
});
