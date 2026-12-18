// The worlds sweep of docs/specs/THE_PITCH_WALK.md §5.1 over the 121 sim worlds and the three preset worlds, in its own
// file so it runs beside the unit file (as companySeats.worlds.test.ts does). Each world: its opener and one whole
// setlist, under Classic's bands.
import { describe, expect, it } from 'vitest';

import { setlistSize, songOf, songPlace } from './songForm';
import { sectionNeeds, sectionTune, songTunes } from './songSingers';
import { pitchClass } from './harmonySystem';
import { ideaOnChords, paperOf } from './tuneBars';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import { worldKeyOf } from '../utils/worldKey';
import type { SectionType, Song, Written } from '../types/song';

/** The three preset worlds (scripts/sketch/tunes.harness.ts's PRESETS), by their coordinates. */
const PRESET_COORDS = [
  { x: 12, y: 68 },
  { x: -84, y: 131 },
  { x: 143, y: -57 },
];

const WORLD_KEYS = [...PRESET_COORDS, ...SIM_SEED_COORDS].map(worldKeyOf);

/** Every song of a world: the opener (0) and each setlist slot, with its place. */
function songsOf(worldKey: string): { index: number; song: Song; place: number }[] {
  const out: { index: number; song: Song; place: number }[] = [];
  for (let index = 0; index <= setlistSize(worldKey); index++) {
    out.push({ index, song: songOf(worldKey, index), place: songPlace(worldKey, index) });
  }
  return out;
}

/** The written progression each tune type sings in a song: its first section that is no connector (songTunes' rule). */
function writtenByTypeOf(song: Song): Partial<Record<'verse' | 'chorus' | 'bridge', Written>> {
  const out: Partial<Record<'verse' | 'chorus' | 'bridge', Written>> = {};
  for (const type of ['verse', 'chorus', 'bridge'] as const) {
    const first = song.sections.find((s) => s.type === type && !s.connector);
    if (first) out[type] = first.written;
  }
  return out;
}

/** The type of the shape's section before `index`, a connector skipped. */
function beforeTypeOf(song: Song, index: number): SectionType | undefined {
  for (let i = index - 1; i >= 0; i--) if (!song.sections[i].connector) return song.sections[i].type;
  return undefined;
}

describe('songOf over every world (spec §5.1: the reserve and the tunes)', () => {
  it('every sung section reads every paper note of every letter of its form (a between note included)', () => {
    const unread: string[] = [];
    let sung = 0;
    for (const worldKey of WORLD_KEYS) {
      for (const { index, song, place } of songsOf(worldKey)) {
        song.sections.forEach((section, at) => {
          const sings = sectionTune(worldKey, place, song, at);
          if (!sings) return;
          sung++;
          for (const letter of new Set(sings.form)) {
            const reads = ideaOnChords(sings.tune, letter, section);
            for (const note of paperOf(sings.tune, letter)) {
              if (!reads.some((r) => r.chord === note.chord && r.slot === note.slot)) {
                unread.push(`${worldKey} song ${index} section ${at} ${letter} chord ${note.chord} slot ${note.slot}${note.tone ? '' : ' (between)'}`);
              }
            }
          }
        });
      }
    }
    expect(sung).toBeGreaterThan(0);
    expect(unread.slice(0, 5)).toEqual([]);
    expect(unread).toHaveLength(0);
  });

  it("each sung section's reserved slots are the pitch classes sectionNeeds gives of songTunes' tunes, chord by chord", () => {
    const misses: string[] = [];
    for (const worldKey of WORLD_KEYS) {
      for (const { index, song, place } of songsOf(worldKey)) {
        const tunes = songTunes(worldKey, place, song);
        const writtenByType = writtenByTypeOf(song);
        song.sections.forEach((section, at) => {
          const before = beforeTypeOf(song, at);
          const beforeType = (['verse', 'chorus', 'bridge'] as const).find((type) => type === before);
          const needs = sectionNeeds(section, tunes, writtenByType, beforeType);
          // A chord's `reserved` names its back slots; the reserve is the pitch classes those slots hold, in order.
          const reserved = section.chords.map((chord) => (chord.reserved ?? []).map((slot) => pitchClass(chord.notes[slot])));
          const expected = needs ?? section.chords.map(() => []);
          if (JSON.stringify(reserved) !== JSON.stringify(expected)) {
            misses.push(`${worldKey} song ${index} section ${at} (${section.type})`);
          }
        });
      }
    }
    expect(misses.slice(0, 5)).toEqual([]);
    expect(misses).toHaveLength(0);
  });
});
