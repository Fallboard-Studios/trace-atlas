import { describe, it, expect } from 'vitest';
import { worldKeyOf } from './worldKey';

// Moved with the function from melodyJourney.test.ts (docs/tasks/HOW_BUSY.md Task 32).
describe('worldKeyOf (spec §1.3)', () => {
  it('is the coordinates as x:y', () => {
    expect(worldKeyOf({ x: 21, y: -188 })).toBe('21:-188');
    expect(worldKeyOf({ x: 0, y: 0 })).toBe('0:0');
  });
});
