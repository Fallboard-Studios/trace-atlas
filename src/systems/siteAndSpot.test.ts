// ========================================
// siteAndSpot — slideRest (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.14 step 3; roadmap 107 Task 24p)
// ========================================
// Where a slide out comes to rest: `reach × SLIDE_OUT_REACH_MAX` of the way from `short` toward the site's park, pulled
// back so the slide (hidden → rest over its run) is never faster than a swim, unless hidden → short already was.
import { describe, it, expect } from 'vitest';
import { bodyScaleOf, planFromPark, searchFrom, slideRest, type Ground } from './siteAndSpot';
import { coverFromShapes, findHideSpot, type RowCover } from './cover';
import { parkOf, type WorkSite } from './workSites';
import { robotBoxAt } from '../animation/layerSwitch';
import { getRobotGem } from '../components/robot/gem/polygon';
import { COVER_CELL, COVER_STEP, SLIDE_OUT_REACH_MAX, SWIM_SPEED } from '../constants';
import type { Box } from '../types/Box';
import type { Robot } from '../types/Robot';
import type { Vec2 } from '../types/Vec2';
import type { SolidShape } from '../utils/svgElementSolid';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const expectAt = (p: Vec2, q: Vec2) => {
  expect(p.x).toBeCloseTo(q.x, 6);
  expect(p.y).toBeCloseTo(q.y, 6);
};

describe('slideRest (roadmap 107 Task 24p, spec §1.14 step 3)', () => {
  // hidden below short; the park up and to the right of short, 100 from it (a 60, 80 offset), so a line from hidden
  // (a 60, 90 offset) points elsewhere.
  const spot = { hidden: { x: 0, y: 0 }, short: { x: 0, y: 10 } };
  const park = { x: 60, y: 90 };
  /** Seconds enough that the swim cap never binds here. */
  const LONG = 100;

  it('reach 0 is short', () => {
    expectAt(slideRest(spot, park, 0, LONG), spot.short);
  });

  it('reach 1 with time to spare is SLIDE_OUT_REACH_MAX of the way from short to the park', () => {
    expectAt(slideRest(spot, park, 1, LONG), { x: 60 * SLIDE_OUT_REACH_MAX, y: 10 + 80 * SLIDE_OUT_REACH_MAX });
  });

  it('a reach between scales the way along the same line', () => {
    expectAt(slideRest(spot, park, 0.5, LONG), { x: 30 * SLIDE_OUT_REACH_MAX, y: 10 + 40 * SLIDE_OUT_REACH_MAX });
  });

  it("a short run caps the distance past short so the slide's speed is SWIM_SPEED", () => {
    // From short (0, 10) straight up toward a park 200 away: reach 1 wants 120 past short.
    const far = { x: 0, y: 210 };
    const run = 0.5; // a swim's 60 in 0.5 s, 10 of it hidden → short: 50 past short
    const rest = slideRest(spot, far, 1, run);
    expectAt(rest, { x: 0, y: 60 });
    expect(distance(spot.hidden, rest) / run).toBeCloseTo(SWIM_SPEED, 6);
  });

  it('the cap pulls back along the line toward the park, not toward the site from hidden', () => {
    // The park 200 from short along the same (0.6, 0.8) line: reach 1 wants more than the cap's 50 past short.
    const farPark = { x: 120, y: 170 };
    const run = 0.5; // 60 in all, 50 past short: short + 50 × (0.6, 0.8)
    expectAt(slideRest(spot, farPark, 1, run), { x: 30, y: 10 + 40 });
  });

  it('a slide already faster than a swim keeps short', () => {
    const fast = { hidden: { x: 0, y: 0 }, short: { x: 0, y: 100 } };
    expectAt(slideRest(fast, { x: 0, y: 400 }, 1, 0.5), fast.short); // 100 in 0.5 s is 200 a second
  });

  it('a slide exactly as fast as a swim keeps short', () => {
    const even = { hidden: { x: 0, y: 0 }, short: { x: 0, y: 60 } };
    expectAt(slideRest(even, { x: 0, y: 400 }, 1, 0.5), even.short);
  });

  it('short at the park gives short', () => {
    const rest = slideRest(spot, spot.short, 1, LONG);
    expectAt(rest, spot.short);
    expect(Number.isFinite(rest.x) && Number.isFinite(rest.y)).toBe(true);
  });
});

// Roadmap 107 Task 24r (spec §1.14 step 4): the swim off's search takes the cue's other-way flag; the slide out's never
// does. On a hand-built mask with cover both ways from the park: a block the robot's box fits 30 steps to the right, the
// nearest, and one 50 steps to the left, the other way and within the reach (each clear of the box at the park).
describe('the other way reaches the swim off only (roadmap 107 Task 24r, spec §1.14 step 4)', () => {
  const robot = {
    id: 'r1', gemSeed: 20261004, position: { x: 0, y: 0 }, docking: 'docked', activity: 'waiting',
    octaveRange: [2, 4],
    audioAttributes: { adsr: { attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.6 }, filterFreq: 0, waveform: 'sine' },
  } as unknown as Robot;
  const site = { id: 's1', depth: 'foreground', park: { x: 960, y: 500 } } as WorkSite;
  const park = parkOf(robot, site);
  const box = robotBoxAt(getRobotGem(robot.gemSeed), bodyScaleOf(robot));
  /** A block filling the cells the box overlaps at `p`, inset a hair: the box is all solid there. */
  const blockFor = (p: Vec2): Box => {
    const x0 = Math.floor((p.x + box.x0) / COVER_CELL) * COVER_CELL;
    const y0 = Math.floor((p.y + box.y0) / COVER_CELL) * COVER_CELL;
    const x1 = Math.ceil((p.x + box.x1) / COVER_CELL) * COVER_CELL;
    const y1 = Math.ceil((p.y + box.y1) / COVER_CELL) * COVER_CELL;
    return { x0: x0 + 0.01, y0: y0 + 0.01, x1: x1 - 0.01, y1: y1 - 0.01 };
  };
  const rect = (b: Box): SolidShape => ({
    extent: b, contains: (x, y) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1,
  });
  const cover: RowCover = coverFromShapes([
    rect(blockFor({ x: park.x + 30 * COVER_STEP, y: park.y })),
    rect(blockFor({ x: park.x - 50 * COVER_STEP, y: park.y })),
  ]);
  const ground = {
    sites: new Map(), siteState: new Map(), midground: [], cover: { foreground: cover, background: cover },
    spots: new Map(), now: () => 0, rand: () => 0, robots: [robot],
  } as Ground;
  const nearest = findHideSpot(cover, box, park, []);
  const far = findHideSpot(cover, box, park, [], true);

  it('the mask has cover both ways from the park', () => {
    expect(nearest.kind).toBe('cover');
    expect(far.kind).toBe('cover');
    expect(far.hidden).not.toEqual(nearest.hidden);
  });

  it('searchFrom with the flag takes the other way; without it, the nearest', () => {
    const atPark = { ...robot, position: park };
    expect(searchFrom(ground, atPark, true).spot).toEqual(far);
    expect(searchFrom(ground, atPark, false).spot).toEqual(nearest);
    expect(searchFrom(ground, atPark).spot).toEqual(nearest);
  });

  it("planFromPark (the slide out's search) takes the nearest", () => {
    expect(planFromPark(ground, robot, site).spot).toEqual(nearest);
  });
});
