// The reserved slot's carry from songOf into the chord sweep (THE_PITCH_WALK Task 8). Its own file, because it mocks
// songOf for the whole file: songOf forwards to the real one, and one test hands it a song of its own.
import { describe, expect, it, vi } from 'vitest';
import { sweepSong } from './chordSweep';
import { songOf } from '../engine/songForm';

vi.mock('../engine/songForm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/songForm')>();
  return { ...actual, songOf: vi.fn(actual.songOf) };
});

const KRYNDARA = '12:68';

describe('sweepSong carries the reserved slot (Task 8)', () => {
  it("carries a chord's reserved slots from songOf into the sweep, and reads them 'reserved'", () => {
    const real = songOf(KRYNDARA, 0);
    const handed = JSON.parse(JSON.stringify(real)) as typeof real;
    handed.sections[0].chords[0].reserved = [5];
    vi.mocked(songOf).mockReturnValueOnce(handed);
    const chord = sweepSong(KRYNDARA, 0).sections[0].chords[0];
    expect(chord.reserved).toEqual([5]);
    expect(chord.reasons[5]).toBe('reserved');
  });
});
