// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2)
// ========================================
// What a world's songs play, on paper: every section's chords, each chord's eight notes with the reason on each slot,
// and the checks that hold on them. Read from songOf and the chord table, nothing else: no store, no clock, no
// BeatClock, no Tone. The sweep slice reads today's tables (progression ids and chord-table rows, the reasons "as
// written"); the walk, recipe and dial slices widen what it reads. scripts/sketch/chordGrammar.harness.ts prints it.
import { PROGRESSIONS } from '../data/songTables';
import { CHORD_ROW_COUNT, chordRow, pitchClass } from '../engine/harmonySystem';
import { setlistSize, songOf } from '../engine/songForm';
import type { SectionType, SongEnding } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** Why a slot of a chord's eight holds its note. As written (the sweep slice): slots 0 to 2 the skeleton, 3 and 4 the
 *  colours, 5 to 7 the back. */
export type SlotReason = 'skeleton' | 'colour' | 'back';

/** One chord of a section: its place in the section, its chord-table row, its eight notes and a reason a slot. */
export interface SweepChord {
  place: number;
  row: number;
  notes: string[];
  reasons: SlotReason[];
}

/** One section of a song as the sweep reads it: its type, its label (today the progression id), its passes, the song
 *  ending or doubled chorus it is, and its chords in playing order (one pass's). */
export interface SweepSection {
  type: SectionType;
  label: string;
  passes: number;
  ending?: 'thin' | 'fade';
  doubled?: true;
  chords: SweepChord[];
}

/** One song of a world as the sweep reads it. */
export interface SweepSong {
  worldKey: string;
  songIndex: number;
  shapeId: string;
  ending: SongEnding;
  sections: SweepSection[];
}

/** A world's opener and one whole setlist. */
export interface SweepWorld {
  worldKey: string;
  songs: SweepSong[];
}

/** The reason on each slot, as written: the skeleton, the colours, the back. */
const AS_WRITTEN: readonly SlotReason[] = [
  'skeleton',
  'skeleton',
  'skeleton',
  'colour',
  'colour',
  'back',
  'back',
  'back',
];

/** The rows of the progression `id`; none for an id the table lacks. */
const rowsOf = (id: string): readonly number[] =>
  PROGRESSIONS.find((p) => p.id === id)?.chords ?? [];

/** Song `songIndex` of `worldKey` as the sweep reads it: each section's progression id, passes and rows. A copy. */
export function sweepSong(worldKey: string, songIndex: number): SweepSong {
  const song = songOf(worldKey, songIndex);
  return {
    worldKey,
    songIndex,
    shapeId: song.shapeId,
    ending: song.ending,
    sections: song.sections.map((section) => ({
      type: section.type,
      label: section.progressionId,
      passes: section.passes,
      ...(section.ending ? { ending: section.ending } : {}),
      ...(section.doubled ? { doubled: section.doubled } : {}),
      chords: rowsOf(section.progressionId).map((row, place) => ({
        place,
        row,
        notes: chordRow(row),
        reasons: [...AS_WRITTEN],
      })),
    })),
  };
}

/** The opener and every song of the setlist of `worldKey`, in order. */
export function sweepWorld(worldKey: string): SweepWorld {
  return {
    worldKey,
    songs: Array.from({ length: 1 + setlistSize(worldKey) }, (_, i) => sweepSong(worldKey, i)),
  };
}

/** Each of `worldKeys` swept, in the order given. */
export function sweepWorlds(worldKeys: readonly string[]): SweepWorld[] {
  return worldKeys.map(sweepWorld);
}

// ========================================
// THE CHECKS
// ========================================

/** The checks of the sweep slice: eight names a row, each name spelt with one kind of accidental, four to six
 *  distinct notes, and the row one of the chord table's. */
export type SweepCheck = 'eight' | 'spelling' | 'distinct' | 'row';

/** One failed check, by world, song, section (its place in the song) and chord (its place in the section). */
export interface SweepFault {
  worldKey: string;
  songIndex: number;
  section: number;
  type: SectionType;
  chord: number;
  check: SweepCheck;
  detail: string;
}

/** A row's notes: eight. */
const ROW_NOTES = 8;
/** Distinct pitch classes a row may hold: four to six (today's twelve rows hold four, five or six). */
const DISTINCT_MIN = 4;
const DISTINCT_MAX = 6;

/** A note name: a letter A to G, then only sharps or only flats. */
const NOTE_NAME = /^[A-G](#*|b*)$/;

/** What is wrong with `chord`'s row, check by check, in the order the checks are listed. */
function chordFaults(chord: SweepChord): { check: SweepCheck; detail: string }[] {
  const faults: { check: SweepCheck; detail: string }[] = [];
  const notes = chord.notes.join(' ');
  if (chord.notes.length !== ROW_NOTES)
    faults.push({
      check: 'eight',
      detail: `${chord.notes.length} notes, not ${ROW_NOTES}: ${notes}`,
    });
  const misspelt = chord.notes.filter((name) => !NOTE_NAME.test(name));
  if (misspelt.length > 0)
    faults.push({
      check: 'spelling',
      detail: `not a letter with one kind of accidental: ${misspelt.join(' ')}`,
    });
  const distinct = new Set(chord.notes.map(pitchClass)).size;
  if (distinct < DISTINCT_MIN || distinct > DISTINCT_MAX) {
    faults.push({
      check: 'distinct',
      detail: `${distinct} distinct notes, not ${DISTINCT_MIN} to ${DISTINCT_MAX}: ${notes}`,
    });
  }
  if (!Number.isInteger(chord.row) || chord.row < 0 || chord.row >= CHORD_ROW_COUNT) {
    faults.push({
      check: 'row',
      detail: `row ${chord.row} is not a row of the chord table (0 to ${CHORD_ROW_COUNT - 1})`,
    });
  }
  return faults;
}

/** Every check that fails on `song`, by section and chord in playing order. Empty when all hold. */
export function sweepChecks(song: SweepSong): SweepFault[] {
  return song.sections.flatMap((section, s) =>
    section.chords.flatMap((chord, c) =>
      chordFaults(chord).map((fault) => ({
        worldKey: song.worldKey,
        songIndex: song.songIndex,
        section: s,
        type: section.type,
        chord: c,
        ...fault,
      }))
    )
  );
}

// ========================================
// THE TALLIES (§1.15, §5.5)
// ========================================

/** The section types in the song form's order, the order the tallies list them in. */
const TYPE_ORDER: readonly SectionType[] = [
  'intro',
  'verseIntro',
  'verse',
  'verseOutro',
  'chorusIntro',
  'chorus',
  'chorusOutro',
  'bridge',
  'outro',
];

/** One label of a type: the songs that play it, and their share of the songs that play the type. */
export interface LabelTally {
  label: string;
  songs: number;
  share: number;
}

/** One section type's labels over the worlds: the songs that play the type, and each label most shared first. */
export interface TypeTally {
  type: SectionType;
  songs: number;
  labels: LabelTally[];
}

/** The failed checks, in all and by check. */
export type FaultTally = { total: number } & Record<SweepCheck, number>;

/** What the sweep counts over its worlds. The sweep slice's columns; the walk slice adds the roles, the connectors,
 *  the key changes and the fallbacks beside them (Task 19). */
export interface SweepTallies {
  worlds: number;
  songs: number;
  /** By type, in the song form's order; a type no song plays is left out. */
  labels: TypeTally[];
  faults: FaultTally;
}

/** No label of a type in more than this share of the type's songs (spec §5.5). */
const LABEL_SHARE_MAX = 0.05;

/** The tallies over `worlds`. A song counts once for a type and once for a label, however many sections play them. */
export function sweepTallies(worlds: readonly SweepWorld[]): SweepTallies {
  const songs = worlds.flatMap((world) => world.songs);
  const typeSongs = new Map<SectionType, number>();
  const labelSongs = new Map<SectionType, Map<string, number>>();
  for (const song of songs) {
    for (const type of new Set(song.sections.map((s) => s.type)))
      typeSongs.set(type, (typeSongs.get(type) ?? 0) + 1);
    const played = new Set(song.sections.map((s) => `${s.type}\u0000${s.label}`));
    for (const key of played) {
      const [type, label] = key.split('\u0000') as [SectionType, string];
      const byLabel = labelSongs.get(type) ?? new Map<string, number>();
      byLabel.set(label, (byLabel.get(label) ?? 0) + 1);
      labelSongs.set(type, byLabel);
    }
  }
  const labels = TYPE_ORDER.filter((type) => typeSongs.has(type)).map((type) => {
    const of = typeSongs.get(type)!;
    const byLabel = [...labelSongs.get(type)!].map(([label, count]) => ({
      label,
      songs: count,
      share: count / of,
    }));
    byLabel.sort(
      (a, b) => b.songs - a.songs || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)
    );
    return { type, songs: of, labels: byLabel };
  });
  const faults: FaultTally = { total: 0, eight: 0, spelling: 0, distinct: 0, row: 0 };
  for (const fault of songs.flatMap(sweepChecks)) {
    faults.total += 1;
    faults[fault.check] += 1;
  }
  return { worlds: worlds.length, songs: songs.length, labels, faults };
}

// ========================================
// THE REPORT (§1.15)
// ========================================

/** The width a row's eight notes are padded to, so the reasons line up: eight two-letter names and seven spaces. */
const NOTES_WIDTH = 23;

const percent = (share: number) => `${(share * 100).toFixed(1)} %`;

/** A section's line: its type, its label, its passes, and the song ending or doubled chorus it is. */
function sectionLine(section: SweepSection): string {
  const parts = [
    section.type,
    section.label,
    `${section.passes} ${section.passes === 1 ? 'pass' : 'passes'}`,
  ];
  if (section.doubled) parts.push('doubled');
  if (section.ending) parts.push(`ending ${section.ending}`);
  return `  ${parts.join(' · ')}`;
}

/** A chord's line: its place, its row, its eight notes and the reason on each slot in slot order. */
const chordLine = (chord: SweepChord) =>
  `    ${chord.place}  row ${chord.row}  ${chord.notes.join(' ').padEnd(NOTES_WIDTH)}  ${chord.reasons.join(' · ')}`;

/** A world's lines: its heading, then a song's line, each section's line and its chords' lines, song by song. */
function worldLines(world: SweepWorld): string[] {
  const lines = [`## ${world.worldKey}`, ''];
  for (const song of world.songs) {
    lines.push(`song ${song.songIndex} · ${song.shapeId} · ending ${song.ending}`);
    for (const section of song.sections)
      lines.push(sectionLine(section), ...section.chords.map(chordLine));
    lines.push('');
  }
  return lines;
}

/** The failed checks, one line a fault, by world, song, section and chord. */
function checkLines(worlds: readonly SweepWorld[]): string[] {
  const faults = worlds.flatMap((world) => world.songs.flatMap(sweepChecks));
  if (faults.length === 0) return ['## Checks', '', 'None failed.', ''];
  return [
    '## Checks',
    '',
    ...faults.map(
      (f) =>
        `- ${f.worldKey} · song ${f.songIndex} · section ${f.section} (${f.type}) · chord ${f.chord} · ${f.check}: ${f.detail}`
    ),
    '',
  ];
}

/** The tallies: the counts, then a row a type with its labels and its most shared label against spec §5.5's 5 %. */
function tallyLines(tallies: SweepTallies): string[] {
  const { worlds, songs, labels, faults } = tallies;
  const byCheck = (['eight', 'spelling', 'distinct', 'row'] as const)
    .map((check) => `${faults[check]} ${check}`)
    .join(', ');
  return [
    '## Tallies',
    '',
    `${worlds} worlds, ${songs} songs; ${faults.total} checks failed${faults.total > 0 ? ` (${byCheck})` : ''}.`,
    '',
    '| Type | Songs | Labels | Most shared | Its share | Over 5 % |',
    '|---|---|---|---|---|---|',
    ...labels.map(({ type, songs: of, labels: byLabel }) => {
      const top = byLabel[0];
      return `| ${type} | ${of} | ${byLabel.length} | ${top.label} | ${percent(top.share)} | ${top.share > LABEL_SHARE_MAX ? 'yes' : 'no'} |`;
    }),
    '',
  ];
}

/** The sweep as text (§1.15): each world in the order given, then the failed checks, then the tallies. Deterministic on
 *  `worlds`; reads nothing else and writes nothing to them. */
export function formatSweep(worlds: readonly SweepWorld[]): string {
  return [
    ...worlds.flatMap(worldLines),
    ...checkLines(worlds),
    ...tallyLines(sweepTallies(worlds)),
  ].join('\n');
}
