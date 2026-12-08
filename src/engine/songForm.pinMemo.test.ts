// ========================================
// A PINNED SONG, READ ONCE (docs/specs/CHORD_GRAMMAR.md §1.13; the review of Tasks 1-23, performance)
// ========================================
// chordAt reads songOf every step and the HUD every frame; with a `?pin=` each read worked the song out again from the
// world's memo (about 64 µs against 0.5 µs). voiceChord is wrapped to count the chords built, so a read that builds
// none is a read from the memo. In a file of its own, because the wrapper reaches every songOf of the module.
import { describe, expect, it, vi } from 'vitest';

vi.mock('./harmonySystem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./harmonySystem')>();
  return { ...actual, voiceChord: vi.fn(actual.voiceChord) };
});

import { voiceChord } from './harmonySystem';
import { setlistSize, songOf } from './songForm';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import { worldKeyOf } from '../utils/worldKey';
import type { SongPin, SongSection } from '../types/song';

const VERSE_PIN: SongPin = { progressions: { verse: 'A:vi7-ii7-V-I' }, opensOn: 'verse' };
const CHORUS_PIN: SongPin = { progressions: { chorus: 'D:I-IV-V-I' }, opensOn: 'chorus' };
const built = () => vi.mocked(voiceChord).mock.calls.length;

describe('a pinned song is worked out once a place and pin', () => {
  const [first, second] = SIM_SEED_COORDS.map(worldKeyOf);

  it('builds no chord on a second read of the same pinned song, and reads the same song', () => {
    const was = songOf(first, 1, VERSE_PIN);
    const before = built();
    expect(before, 'precondition: the wrapper counts the chords songOf builds').toBeGreaterThan(0);
    expect(songOf(first, 1, VERSE_PIN)).toEqual(was);
    expect(built()).toBe(before);
  });

  it('builds no chord for the same place round the setlist again, and none for an equal pin written afresh', () => {
    const was = songOf(second, 2, VERSE_PIN);
    const before = built();
    expect(songOf(second, 2 + setlistSize(second), VERSE_PIN)).toEqual(was);
    expect(songOf(second, 2, { progressions: { verse: 'A:vi7-ii7-V-I' }, opensOn: 'verse' })).toEqual(was);
    expect(built()).toBe(before);
  });

  it('reads each pin, the opener and the unpinned song as their own', () => {
    for (const index of [0, 1]) {
      const verse = songOf(first, index, VERSE_PIN);
      const chorus = songOf(first, index, CHORUS_PIN);
      const plain = songOf(first, index);
      expect(verse.sections.find((s) => s.type === 'verse')?.written, `${index}`).toEqual({ key: 'A', roles: ['vi7', 'ii7', 'V', 'I'] });
      expect(chorus.sections.find((s) => s.type === 'chorus')?.written, `${index}`).toEqual({ key: 'D', roles: ['I', 'IV', 'V', 'I'] });
      expect(plain.sections.find((s) => s.type === 'verse')?.written, `${index}`).not.toEqual(verse.sections.find((s) => s.type === 'verse')?.written);
    }
    expect(songOf(first, 1, VERSE_PIN)).not.toEqual(songOf(first, 2, VERSE_PIN));
  });

  it('hands out a copy: a section changed by the reader is not the next read s', () => {
    // The type says readonly; a careless reader casts it away.
    const read = songOf(first, 1, VERSE_PIN).sections as SongSection[];
    read[0].passes = 99;
    read.push(read[0]);
    const again = songOf(first, 1, VERSE_PIN);
    expect(again.sections[0].passes).not.toBe(99);
    expect(again.sections.length).toBe(read.length - 1);
  });
});
