// ========================================
// siteAndSpot — slideRest (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.14 step 3; roadmap 107 Task 24p)
// ========================================
// Where a slide out comes to rest: `reach × SLIDE_OUT_REACH_MAX` of the way from `short` toward the site's park, pulled
// back so the slide (hidden → rest over its run) is never faster than a swim, unless hidden → short already was.
import { describe, it, expect } from 'vitest';
import { slideRest } from './siteAndSpot';
import { SLIDE_OUT_REACH_MAX, SWIM_SPEED } from '../constants';
import type { Vec2 } from '../types/Vec2';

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
