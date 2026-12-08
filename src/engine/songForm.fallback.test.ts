// ========================================
// THE WALK'S FALLBACK ON THE SONG (docs/specs/CHORD_GRAMMAR.md §1.5 step 4, §1.15; docs/tasks/CHORD_GRAMMAR.md Task 19)
// ========================================
// A walk that finds no cycle falls back to `I IV V I` and the sweep marks it, so the song carries the mark. walkOf is
// wrapped so the bridge's, the chorus's and the outro's walks come back marked: the live table almost never falls
// back, so the mark is put there by hand. In a file of its own, because the wrapper reaches every songOf of the module.
import { describe, expect, it, vi } from 'vitest';

vi.mock('./chordWalk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./chordWalk')>();
  return {
    ...actual,
    walkOf: vi.fn((...args: Parameters<typeof actual.walkOf>) => {
      const walked = actual.walkOf(...args);
      return ['bridge', 'chorus', 'outro'].includes(args[0]) ? { ...walked, fallback: true as const } : walked;
    }),
  };
});

import { setlistSize, songOf } from './songForm';
import { sweepSong } from '../systems/chordSweep';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import { worldKeyOf } from '../utils/worldKey';

/** The first setlist song of the grid of `shapeId` that ends as `ending`, by its world and place. */
function firstSong(shapeId: string, ending: string): { key: string; index: number } {
  for (const key of SIM_SEED_COORDS.map(worldKeyOf)) {
    for (let index = 1; index <= setlistSize(key); index++) {
      const song = songOf(key, index);
      if (song.shapeId === shapeId && song.ending === ending) return { key, index };
    }
  }
  throw new Error(`no ${shapeId} song ending ${ending} on the grid`);
}

describe('a walk that falls back is marked on its sections (CHORD_GRAMMAR Task 19)', () => {
  it('marks the bridge and every chorus, the ending chorus included, and nothing else', () => {
    const { key, index } = firstSong('bridge', 'thin');
    const sections = songOf(key, index).sections;
    expect(sections.some((s) => s.type === 'bridge')).toBe(true);
    expect(sections.some((s) => s.ending === 'thin')).toBe(true);
    for (const section of sections) {
      const marked = section.connector === undefined && (section.type === 'bridge' || section.type === 'chorus');
      expect(section.fallback, `${section.type}${section.ending ? ` (ending ${section.ending})` : ''}`).toBe(marked ? true : undefined);
    }
  });

  it('marks an outro of its own walk', () => {
    const songs = SIM_SEED_COORDS.map(worldKeyOf).flatMap((key) => [0, 1, 2].map((index) => songOf(key, index)));
    const own = songs.flatMap((s) => s.sections).find((s) => s.type === 'outro' && s.variant === undefined);
    expect(own?.fallback).toBe(true);
  });

  it('does not mark an intro that plays the chorus, nor an outro that plays the section before it', () => {
    const songs = SIM_SEED_COORDS.map(worldKeyOf).flatMap((key) => [0, 1, 2].map((index) => songOf(key, index)));
    const intro = songs.flatMap((s) => s.sections).find((s) => s.type === 'intro' && s.variant === 'chorus');
    const outro = songs.flatMap((s) => s.sections).find((s) => s.type === 'outro' && s.variant === 'before');
    expect(intro?.fallback).toBeUndefined();
    expect(outro?.fallback).toBeUndefined();
    expect(intro && outro).toBeTruthy();
  });

  it('the sweep carries the mark onto its sections', () => {
    const { key, index } = firstSong('bridge', 'outro');
    const song = songOf(key, index);
    expect(sweepSong(key, index).sections.map((s) => s.fallback)).toEqual(song.sections.map((s) => s.fallback));
    expect(sweepSong(key, index).sections.some((s) => s.fallback)).toBe(true);
  });
});
