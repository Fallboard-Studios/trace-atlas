import { describe, it, expect } from 'vitest';
import { worldKeyOf } from './worldKey';

// Moved with the function from the melody journey's module (docs/tasks/HOW_BUSY.md Task 32), deleted at Task 33.
describe('worldKeyOf (spec §1.3)', () => {
  it('is the coordinates as x:y', () => {
    expect(worldKeyOf({ x: 21, y: -188 })).toBe('21:-188');
    expect(worldKeyOf({ x: 0, y: 0 })).toBe('0:0');
  });
});
