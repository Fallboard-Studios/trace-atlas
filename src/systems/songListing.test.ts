// ========================================
// IMPORTS
// ========================================
import { describe, expect, it } from 'vitest';

import { sectionLine as listedLine, songListing } from './songListing';
import { holdFor, sectionBars, setlistSize, songOf, type SongEnv } from '../engine/songForm';
import { labelOf } from '../engine/chordWalk';
import { resolveBands, songBandsOf } from '../data/bands/resolveBands';
import type { Song, SongPin, SongSection } from '../types/song';

// ========================================
// HELPERS
// ========================================

/** Kryndara, a preset world, and two of the grid's. */
const KEYS = ['12:68', '-84:131', '3:-7'];

/** A pin with no type: a band, a song or a section. */
const placePin = (extra: Partial<SongPin>): SongPin => ({ progressions: {}, ...extra });

/** What a section's line ends with (docs/tasks/CHORD_GRAMMAR.md Task 40a): its connector's reason, its ending, its
 *  doubling, the section it copies, and the fallback and unended marks, each after ` · `. */
function marksOf(section: SongSection): string[] {
  return [
    ...(section.connector ? [section.connector] : []),
    ...(section.ending ? [`end ${section.ending}`] : []),
    ...(section.doubled ? ['doubled'] : []),
    ...(section.variant === 'chorus' ? ['as the chorus'] : []),
    ...(section.variant === 'before' ? ['as the section before'] : []),
    ...(section.fallback ? ['fallback'] : []),
    ...(section.unended ? ['unended'] : []),
  ];
}

/** Section `k` (from 1) of a song as Task 40a lists it, read off the section alone. */
function sectionLine(section: SongSection, k: number, hold: number): string {
  const colours = section.colours === 1 ? '1 colour' : `${section.colours} colours`;
  const bars = sectionBars(section.chords.length, hold, section.passes);
  return [
    `  ${k}. ${labelOf(section.type, section.written, section.switched)}`,
    `${section.band} ${section.dial}`,
    colours,
    `x${section.passes}`,
    `${bars} bars`,
    section.chords.map((chord) => chord.name).join(' '),
    ...marksOf(section),
  ].join(' · ');
}

/** Song `n`'s lines: its own, then a line a section. */
const songLines = (song: Song, n: number, hold: number): string[] => [
  `song ${n} · ${song.shapeId} · ends ${song.ending}`,
  ...song.sections.map((section, i) => sectionLine(section, i + 1, hold)),
];

/** The listing's lines after its header, written out from songOf under `env`, songs 0 to `last`. */
function bodyOf(env: SongEnv, last: number): string[] {
  const hold = holdFor(env.bpm);
  return Array.from({ length: last + 1 }, (_, n) => songLines(songOf(env.worldKey, n, env.pin, env.bands), n, hold)).flat();
}

// ========================================
// TESTS
// ========================================

describe('songListing (docs/tasks/CHORD_GRAMMAR.md Task 40a)', () => {
  it('heads the listing with the world, the tempo, the hold and where the world opens', () => {
    expect(songListing({ bpm: 89, worldKey: '12:68' }).split('\n')[0]).toBe(
      `songs of 12:68 at 89 BPM, hold ${holdFor(89)} · opens on song 0, section 1`
    );
    const pinned = songListing({ bpm: 170, worldKey: '12:68', pin: placePin({ song: '2', section: '3' }) });
    expect(pinned.split('\n')[0]).toBe(`songs of 12:68 at 170 BPM, hold ${holdFor(170)} · opens on song 2, section 3`);
  });

  it('names the section a pinned type opens the world on', () => {
    const pin: SongPin = { progressions: { chorus: 'D:I-vi7-IV-ii7-V' }, opensOn: 'chorus' };
    const at = songOf('12:68', 0, pin).sections.findIndex((s) => s.type === 'chorus');
    expect(at).toBeGreaterThan(0);
    expect(songListing({ bpm: 89, worldKey: '12:68', pin }).split('\n')[0]).toMatch(new RegExp(`opens on song 0, section ${at + 1}$`));
  });

  it('lists every song from the opener to the setlist s last, a line a song and a line a section, as the form gives them', () => {
    for (const worldKey of KEYS) {
      for (const bpm of [60, 89, 170]) {
        const env = { bpm, worldKey };
        const lines = songListing(env).split('\n');
        expect(lines.slice(1), `${worldKey} ${bpm}`).toEqual(bodyOf(env, setlistSize(worldKey)));
      }
    }
  });

  it('reads the songs under the pin and the theme s bands', () => {
    const trench = songBandsOf(resolveBands('trench', {}));
    for (const env of [
      { bpm: 89, worldKey: '12:68', pin: placePin({ band: 'low' }) },
      { bpm: 89, worldKey: '12:68', pin: { progressions: { verse: 'A:vi7-ii7-V-I' }, opensOn: 'verse' } },
      { bpm: 89, worldKey: '12:68', bands: trench },
    ]) {
      expect(songListing(env).split('\n').slice(1), JSON.stringify(env.pin ?? 'trench')).toEqual(bodyOf(env, setlistSize('12:68')));
    }
    // A band pin puts every section in that band.
    const low = songListing({ bpm: 89, worldKey: '12:68', pin: placePin({ band: 'low' }) }).split('\n');
    const sectionLines = low.filter((line) => line.startsWith('  '));
    expect(sectionLines.length).toBeGreaterThan(20);
    for (const line of sectionLines) expect(line.split(' · ').some((part) => /^low \d+$/.test(part)), line).toBe(true);
  });

  it('lists the setlist alone when the world opens past it, the header naming the setlist s song it plays again', () => {
    const size = setlistSize('12:68');
    // Song n past the setlist plays song (n - 1) mod size + 1 again (§1.6); a song number of eleven digits too.
    for (const n of [size + 1, 9, 99999999999]) {
      const env = { bpm: 89, worldKey: '12:68', pin: placePin({ song: String(n) }) };
      const lines = songListing(env).split('\n');
      expect(lines[0], `${n}`).toBe(`songs of 12:68 at 89 BPM, hold ${holdFor(89)} · opens on song ${n} (song ${((n - 1) % size) + 1} again), section 1`);
      expect(lines.slice(1), `${n}`).toEqual(bodyOf(env, size));
    }
    // The setlist's last song is its own.
    const last = songListing({ bpm: 89, worldKey: '12:68', pin: placePin({ song: String(size) }) });
    expect(last.split('\n')[0]).toBe(`songs of 12:68 at 89 BPM, hold ${holdFor(89)} · opens on song ${size}, section 1`);
  });

  it('marks what the form wrote: every kind of connector, ending, doubled chorus and copy is on some world s lines', () => {
    const seen = new Set<string>();
    for (let x = -6; x <= 6; x += 3) {
      for (let y = -6; y <= 6; y += 3) {
        const env = { bpm: 100, worldKey: `${x}:${y}` };
        const last = setlistSize(env.worldKey);
        expect(songListing(env).split('\n').slice(1), env.worldKey).toEqual(bodyOf(env, last));
        for (let n = 0; n <= last; n += 1) for (const section of songOf(env.worldKey, n).sections) for (const mark of marksOf(section)) seen.add(mark);
      }
    }
    for (const mark of ['needed', 'breath', 'end thin', 'end fade', 'doubled', 'as the chorus', 'as the section before']) {
      expect(seen, mark).toContain(mark);
    }
  });
});

describe('songListing: a section s bars from its holds (docs/tasks/AUDIO_OVERHAUL_GROUNDWORK.md Task 19)', () => {
  /** A section of Kryndara's opener cut to three chords, the first two holds long, played twice. */
  function longFirst(): SongSection {
    const from = songOf('12:68', 0).sections.find((s) => s.chords.length >= 3)!;
    return {
      ...from,
      written: { ...from.written, roles: from.written.roles.slice(0, 3), lengths: [2, 1, 1] },
      chords: from.chords.slice(0, 3),
      passes: 2,
    };
  }

  it('lists a long chord s holds: lengths [2, 1, 1] twice is 8 bars at hold 1 and 16 at hold 2', () => {
    const barsPart = (hold: number) => listedLine(longFirst(), 1, hold).split(' · ').find((part) => part.endsWith(' bars'));
    expect(barsPart(1)).toBe('8 bars');
    expect(barsPart(2)).toBe('16 bars');
    expect(barsPart(4)).toBe('32 bars');
  });

  it('lists a chord count where no length is written', () => {
    const plain = { ...longFirst(), written: { ...longFirst().written, lengths: undefined } };
    expect(listedLine(plain, 1, 2).split(' · ')).toContain('12 bars');
  });
});
