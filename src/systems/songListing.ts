// ========================================
// THE SONG LISTING (docs/tasks/CHORD_GRAMMAR.md Task 40a)
// ========================================
// Every song a world plays, on paper, as the developer's `?debug` prints it to the console when the world starts:
// each song's shape and ending, each section's label, band and dial, colours, passes, bars at the tempo, chord names
// and marks. Read from songOf under the pin and the theme's bands, nothing else: no store, no clock, no Tone. A dev
// readout, not user-facing copy: spawnInitialRoster prints it on the dev server alone.
import { holdFor, openingPlace, sectionBars, setlistSize, songOf, type SongEnv } from '../engine/songForm';
import { labelOf } from '../engine/chordWalk';
import { holdsIn } from '../engine/tuneBars';
import type { Song, SongSection } from '../types/song';

/** What a section's line ends with: its connector's reason (`needed`, `breath`, `lifted`, `borrowed`, `pinned`), its
 *  ending (`end thin`, `end fade`), its doubling, the section it copies, and the fallback and unended marks. */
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

/** Section `k` (from 1, as the `?debug` song line counts) at `hold`: `  3. chorus in G · I V vi7 IV · mid 52 · 2
 *  colours · x3 · 24 bars · Gadd9 D Em7 C`, then its marks. Exported for its test alone: songOf writes no length,
 *  so a section with one is hand-made there (groundwork Task 19). */
export function sectionLine(section: SongSection, k: number, hold: number): string {
  const colours = section.colours === 1 ? '1 colour' : `${section.colours} colours`;
  return [
    `  ${k}. ${labelOf(section.type, section.written, section.switched)}`,
    `${section.band} ${section.dial}`,
    colours,
    `x${section.passes}`,
    `${sectionBars(holdsIn(section), hold, section.passes)} bars`,
    section.chords.map((chord) => chord.name).join(' '),
    ...marksOf(section),
  ].join(' · ');
}

/** Song `n` at `hold`: its line (`song 2 · bridge · ends thin`), then a line a section. */
const songLines = (song: Song, n: number, hold: number): string[] => [
  `song ${n} · ${song.shapeId} · ends ${song.ending}`,
  ...song.sections.map((section, i) => sectionLine(section, i + 1, hold)),
];

/** Song `n` as the header names it: past the setlist's `size` songs, the setlist's song it plays again (§1.6: song n
 *  is song (n − 1) mod size + 1), as `song 9 (song 1 again)`. */
const openedSong = (n: number, size: number): string => (n > size ? `song ${n} (song ${((n - 1) % size) + 1} again)` : `song ${n}`);

/**
 * The songs of `env`'s world as one block of lines (Task 40a): a header with the world, the tempo, the hold and where
 * it opens (openingPlace: `songs of 12:68 at 89 BPM, hold 2 · opens on song 0, section 1`; a song past the setlist
 * named with the setlist's song it plays again), then every song from the opener to the setlist's last, each as
 * songLines. Read from songOf under `env`'s pin and bands. Pure.
 */
export function songListing(env: SongEnv): string {
  const hold = holdFor(env.bpm);
  const opens = openingPlace(env);
  const size = setlistSize(env.worldKey);
  const header = `songs of ${env.worldKey} at ${env.bpm} BPM, hold ${hold} · opens on ${openedSong(opens.songIndex, size)}, section ${opens.index + 1}`;
  const songs = Array.from({ length: size + 1 }, (_, n) => songLines(songOf(env.worldKey, n, env.pin, env.bands), n, hold));
  return [header, ...songs.flat()].join('\n');
}
