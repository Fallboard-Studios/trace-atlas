// ========================================
// siteAndSpot — slideRest (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.14 step 3; roadmap 107 Task 24p)
// ========================================
// Where a slide out comes to rest: `reach × SLIDE_OUT_REACH_MAX` of the way from `short` toward the site's park, pulled
// back so the slide (hidden → rest over its run) is never faster than a swim, unless hidden → short already was.
import { describe, it, expect } from 'vitest';
import {
  bandSpot, bodyScaleOf, chooseAmong, chooseSlideOut, planFromPark, searchFrom, slideRest, stopOff, type Ground,
  type SiteSlot,
} from './siteAndSpot';
import { coverFromShapes, findHideSpot, type RowCover } from './cover';
import { parkOf, type WorkSite } from './workSites';
import { robotBoxAt } from '../animation/layerSwitch';
import { positionForCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { getRobotGem } from '../components/robot/gem/polygon';
import {
  COVER_CELL, COVER_STEP, LEAVE_BAND, SLIDE_OUT_REACH_MAX, SLIDE_OUT_STOP_MARGIN, SLIDE_OUT_STOP_REACH, SWIM_SPEED, WORLD_WIDTH,
} from '../constants';
import type { Box } from '../types/Box';
import { JobType, type Robot } from '../types/Robot';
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

// Roadmap 107 Task 27l, amended by Task 33d (spec §1.16 step 2 as amended 2026-12-29): a slide out's stop-off, near its
// job. A robot position whose centre is `to.x` of the way along park.x ± SLIDE_OUT_STOP_REACH, kept inside the side
// margins, and `to.y` of the way along park.y ± SLIDE_OUT_STOP_REACH, kept inside the top margin and no lower than the
// lowest park in the site's row.
describe('stopOff (roadmap 107 Tasks 27l and 33d, spec §1.16 step 2)', () => {
  const robot = { id: 'r1', gemSeed: 20261004 } as unknown as Robot;
  const gem = getRobotGem(robot.gemSeed);
  const stub = (id: string, park: Vec2, depth: WorkSite['depth'] = 'foreground') => ({ id, depth, park }) as WorkSite;
  const M = SLIDE_OUT_STOP_MARGIN;
  const R = SLIDE_OUT_STOP_REACH;
  // A front site well inside the world, a front park far lower than it, and a back park lower still, which the front
  // row's spots never reach.
  const mid = stub('f1', { x: 900, y: 500 });
  const lowFront = stub('f2', { x: 1200, y: 500 + R + 200 });
  const back = stub('b1', { x: 600, y: 500 + R + 400 }, 'background');
  const sites = [mid, lowFront, back];
  const at = (x: number, y: number) => positionForCentre({ x, y }, gem);

  it('to (0, 0) is the park less the reach on each axis', () => {
    expectAt(stopOff(robot, mid, sites, { x: 0, y: 0 }), at(900 - R, 500 - R));
  });

  it("to (1, 1) is the park plus the reach on each axis, a lower park in the row letting it reach that far", () => {
    expectAt(stopOff(robot, mid, sites, { x: 1, y: 1 }), at(900 + R, 500 + R));
  });

  it("a lone site's own park is the bottom", () => {
    expectAt(stopOff(robot, mid, [mid], { x: 0.5, y: 1 }), at(900, 500));
    expectAt(stopOff(robot, mid, [mid], { x: 0.5, y: 0.5 }), at(900, 500 - R / 2));
  });

  it('a lower park in the row closer than the reach is the bottom', () => {
    const near = stub('f3', { x: 1300, y: 500 + R / 3 });
    expectAt(stopOff(robot, mid, [mid, near], { x: 0.5, y: 1 }), at(900, 500 + R / 3));
  });

  it("the other row's parks are left out", () => {
    expectAt(stopOff(robot, mid, [mid, back], { x: 0.5, y: 1 }), at(900, 500));
    expectAt(stopOff(robot, back, sites, { x: 0.5, y: 1 }), at(600, 500 + R + 400));
  });

  it('a site near a side keeps the side margin', () => {
    const left = stub('l', { x: 150, y: 500 });
    const right = stub('r', { x: WORLD_WIDTH - 150, y: 500 });
    expectAt(stopOff(robot, left, [left], { x: 0, y: 1 }), at(M, 500));
    expectAt(stopOff(robot, left, [left], { x: 1, y: 1 }), at(150 + R, 500));
    expectAt(stopOff(robot, right, [right], { x: 1, y: 1 }), at(WORLD_WIDTH - M, 500));
    expectAt(stopOff(robot, right, [right], { x: 0, y: 1 }), at(WORLD_WIDTH - 150 - R, 500));
  });

  it('a site near the top keeps the top margin', () => {
    const high = stub('h', { x: 900, y: 150 });
    expectAt(stopOff(robot, high, [high], { x: 0.5, y: 0 }), at(900, M));
  });

  it('over a spread of draws the spot is never more than the reach from the park on either axis', () => {
    const park = at(900, 500);
    for (let i = 0; i < 100; i++) {
      const p = stopOff(robot, mid, sites, { x: (i * 37) % 100 / 100, y: (i * 61) % 100 / 100 });
      expect(Math.abs(p.x - park.x)).toBeLessThanOrEqual(R + 1e-9);
      expect(Math.abs(p.y - park.y)).toBeLessThanOrEqual(R + 1e-9);
    }
  });
});

// Roadmap 107 Task 27o (spec §1.17 step 2): a leave's band spot. The band is three strips LEAVE_BAND deep, the left, the
// top (between the side strips) and the right, the side strips from the top down to the lowest park in the robot's row.
// `along` walks it up the left strip from that bottom, across the top and down the right; `depth` is how far in from the
// strip's edge. The point is the robot's centre.
describe('bandSpot (roadmap 107 Task 27o, spec §1.17 step 2)', () => {
  const robot = { id: 'r1', gemSeed: 20261004 } as unknown as Robot;
  const gem = getRobotGem(robot.gemSeed);
  const stub = (id: string, park: Vec2, depth: WorkSite['depth'] = 'foreground') => ({ id, depth, park }) as WorkSite;
  // Front parks at y 400 and 700; a back park lower than both, at 900, which the front row's band never reaches.
  const sites = [stub('f1', { x: 300, y: 400 }), stub('f2', { x: 1500, y: 700 }), stub('b1', { x: 900, y: 900 }, 'background')];
  const B = LEAVE_BAND;
  const bottom = 700;
  const top = WORLD_WIDTH - 2 * B;
  const length = 2 * bottom + top;
  /** The fraction of the band's length `s` units along it. */
  const at = (s: number, len = length) => s / len;
  const expectCentre = (to: { along: number; depth: number }, centre: Vec2, row: 'foreground' | 'background' = 'foreground') =>
    expectAt(bandSpot(robot, row, sites, to), positionForCentre(centre, gem));

  it("along 0 is the left strip at the row's lowest park; depth 0 is on the edge", () => {
    expectCentre({ along: 0, depth: 0 }, { x: 0, y: bottom });
  });

  it('walks up the left strip, depth in from the left edge', () => {
    expectCentre({ along: at(bottom - 100), depth: 0.5 }, { x: 0.5 * B, y: 100 });
  });

  it('turns across the top strip past the top-left corner, depth down from the top', () => {
    expectCentre({ along: at(bottom + 100), depth: 0.5 }, { x: B + 100, y: 0.5 * B });
    expectCentre({ along: at(bottom + top - 100), depth: 0.25 }, { x: WORLD_WIDTH - B - 100, y: 0.25 * B });
  });

  it('turns down the right strip past the top-right corner, depth in from the right edge', () => {
    expectCentre({ along: at(bottom + top + 100), depth: 0.25 }, { x: WORLD_WIDTH - 0.25 * B, y: 100 });
  });

  it('along near 1 is the right strip near the bottom; depth near 1 is nearly LEAVE_BAND in', () => {
    const spot = bandSpot(robot, 'foreground', sites, { along: 1 - 1e-12, depth: 1 - 1e-12 });
    expectAt(spot, positionForCentre({ x: WORLD_WIDTH - B, y: bottom }, gem));
  });

  it("a back-row robot's band runs down to the back row's lowest park only", () => {
    const backLength = 2 * 900 + top;
    expectCentre({ along: 0, depth: 0 }, { x: 0, y: 900 }, 'background');
    expectCentre({ along: at(900 + top + 50, backLength), depth: 0 }, { x: WORLD_WIDTH, y: 50 }, 'background');
  });

  it('the centre is never more than LEAVE_BAND in from the left, right or top, nor below the lowest park', () => {
    // positionForCentre is a fixed offset, so the centre is the spot less the offset at the origin.
    const offset = positionForCentre({ x: 0, y: 0 }, gem);
    for (let i = 0; i < 200; i++) {
      const to = { along: (i * 0.618034) % 1, depth: (i * 0.414214) % 1 };
      const spot = bandSpot(robot, 'foreground', sites, to);
      const cx = spot.x - offset.x;
      const cy = spot.y - offset.y;
      expect(Math.min(cx, WORLD_WIDTH - cx, cy)).toBeLessThanOrEqual(B + 1e-9);
      expect(Math.min(cx, WORLD_WIDTH - cx, cy)).toBeGreaterThanOrEqual(-1e-9);
      expect(cy).toBeLessThanOrEqual(bottom + 1e-9);
    }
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

// Roadmap 107 Task 26 (spec §1.6 step 1, amended 2026-12-25): the slide out's site and spot, one function for the loop
// and the sim — a ready site by chooseAmong, else the nearest site's park with nothing held, then planFromPark.
describe('chooseSlideOut (roadmap 107 Task 26, spec §1.6)', () => {
  const robot = {
    id: 'r1', gemSeed: 20261004, position: { x: 900, y: 1200 }, layer: 'foreground', docking: 'undocking', activity: 'offstage',
    octaveRange: [2, 4],
    audioAttributes: { adsr: { attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.6 }, filterFreq: 0, waveform: 'sine' },
  } as unknown as Robot;
  const stub = (id: string, jobs: JobType[], park: Vec2, depth: WorkSite['depth'] = 'foreground') =>
    ({ id, depth, jobs, park }) as WorkSite;
  // b nearest the robot (centre near x 900), a far; a in the back row.
  const a = stub('a', [JobType.VentExtraction], { x: 200, y: 300 }, 'background');
  const b = stub('b', [JobType.AcousticSurvey], { x: 1000, y: 300 });
  const groundWith = (sites: WorkSite[], siteState = new Map<string, SiteSlot>()) =>
    ({
      sites: new Map(sites.map((s) => [s.id, s])), siteState, midground: [],
      cover: { foreground: coverFromShapes([]), background: coverFromShapes([]) },
      spots: new Map(), now: () => 5, rand: () => 0, robots: [robot],
    }) as Ground;

  it('a ready site as chooseAmong chooses it, its job, and the spot from its park in its row', () => {
    const ground = groundWith([a, b]);
    const pick = chooseAmong(ground, robot, [a, b], () => true)!;
    const chosen = chooseSlideOut(ground, robot)!;
    expect(chosen.site.id).toBe(pick.siteId);
    expect(chosen.job).toBe(pick.job);
    expect(chosen.found).toEqual(planFromPark(ground, robot, chosen.site));
  });

  it('reads readiness at the ground\'s clock: a site resting past now, or held, is not ready', () => {
    // a rests until 10 (now is 5), b is held: neither is ready, so the nearest site's park with no job.
    const ground = groundWith([a, b], new Map([['a', { readyAt: 10 }], ['b', { heldBy: 'r9', readyAt: 0 }]]));
    const chosen = chooseSlideOut(ground, robot)!;
    expect(chosen.site.id).toBe('b');
    expect(chosen.job).toBeNull();
    expect(chosen.found).toEqual(planFromPark(ground, robot, b));
    // Rested by 5, a is ready and taken.
    const rested = groundWith([a, b], new Map([['a', { readyAt: 5 }], ['b', { heldBy: 'r9', readyAt: 0 }]]));
    expect(chooseSlideOut(rested, robot)).toMatchObject({ site: { id: 'a' }, job: JobType.VentExtraction });
  });

  it('a world with no site gives null', () => {
    expect(chooseSlideOut(groundWith([]), robot)).toBeNull();
  });
});
