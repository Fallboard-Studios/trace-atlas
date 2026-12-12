// ========================================
// THE TUNE SWEEP (docs/specs/THE_SINGER.md §1.14; docs/tasks/THE_SINGER.md Tasks 14 to 16)
// ========================================
// What a world's songs sing, on paper: each song's verse, chorus and bridge tunes (the written progression, the family
// and its forms, both cells, both ideas chord by chord with their lowest and highest notes and their landings) and a
// line a section saying what it sings. Read from songOf and songSingers.ts, nothing else: no store, no clock, no
// BeatClock, no Tone. Built as the chord sweep is (chordSweep.ts); the report is tuneSweepReport.ts's and
// scripts/sketch/tunes.harness.ts prints it.
import { pitchClass, PLAIN_FLATS, PLAIN_SHARPS } from '../engine/harmonySystem';
import { setlistSize, songOf, songPlace } from '../engine/songForm';
import { sectionTune, songTunes } from '../engine/songSingers';
import type { TuneType } from '../engine/songSingers';
import { coreTones, heightOf, ideaOnChords } from '../engine/tuneMaker';
import type { Idea, Tune, TuneNote, TuneSection } from '../engine/tuneMaker';
import { DEFAULT_NOTE_OCTAVE, TUNE_SLOTS_PER_CHORD } from '../constants';
import type { SongBands } from '../data/bands/bandKeys';
import { TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import type { SectionType, Song, Written } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** One of a chord's eight positions, two slots each (§1.14): a note starting there (its name and octave, `E4`), a
 *  between note (the note the type's first section gives it, or null where none), a position a note is held through,
 *  or a rest. */
export type TunePosition =
  | { kind: 'note'; note: string }
  | { kind: 'between'; heard: string | null }
  | { kind: 'held' }
  | { kind: 'rest' };

/** One note of an idea on paper as the sweep reads it: its chord, first slot and length in slots; a core note its name
 *  and octave as heard (`E4`, A's first note in octave 4) and its height in semitones over C0; a between note the note
 *  the type's first section gives it, or null. */
export interface TuneSweepNote {
  chord: number;
  slot: number;
  slots: number;
  note?: string;
  height?: number;
  between?: { heard: string | null };
}

/** The tone a landing takes (§1.4, rule 8): home on the key's tonic, third or fifth, else the chord's root; in the
 *  air on the chord's first colour or its fifth. */
export type LandingTone = 'tonic' | 'third' | 'fifth' | 'root' | 'colour';

/** A landing: a core note with the tone it takes. */
export type TuneSweepLanding = TuneSweepNote & { note: string; height: number; tone: LandingTone };

/** One idea as the sweep reads it: its cell; its notes before the landing, on paper (between notes among them); its
 *  two landings; each chord's name and eight positions (the last chord's the home landing's); its lowest and highest
 *  note and its span in semitones (its notes and both landings); `flat` where it was kept flat. */
export interface TuneSweepIdea {
  cell: TuneCellName;
  notes: TuneSweepNote[];
  landings: { home: TuneSweepLanding; air: TuneSweepLanding };
  chords: { name: string; positions: TunePosition[] }[];
  lowest: string;
  highest: string;
  span: number;
  flat?: true;
}

/** A song's tune of one type as the sweep reads it: the type, its written progression (the type's first section that
 *  is no connector), its family and that family's forms for two, three and four passes, and both ideas. */
export interface TuneSweepTune {
  type: TuneType;
  written: Written;
  family: TuneFamily;
  forms: { 2: string; 3: string; 4: string };
  ideas: { A: TuneSweepIdea; B: TuneSweepIdea };
}

/** A section's line: its place, its type, and what it sings (the tune's type and a letter a pass), absent where it
 *  sings nothing. */
export interface TuneSweepSection {
  index: number;
  type: SectionType;
  sings?: { type: TuneType; form: string };
}

/** One song of a world as the tune sweep reads it. */
export interface TuneSweepSong {
  worldKey: string;
  songIndex: number;
  place: number;
  tunes: TuneSweepTune[];
  sections: TuneSweepSection[];
}

/** A world's opener and one whole setlist. */
export interface TuneSweepWorld {
  worldKey: string;
  songs: TuneSweepSong[];
}

/** The tune types in the order a song's rows give them. */
const TUNE_TYPES: readonly TuneType[] = ['verse', 'chorus', 'bridge'];

/** The positions of a chord: two slots each. */
const POSITIONS = TUNE_SLOTS_PER_CHORD / 2;

/** The keys whose plain names are sharps (harmonySystem's SHARP_KEYS: the rest are flats). */
const SHARP_KEYS: readonly string[] = ['G', 'D', 'A', 'E', 'B'];

/** A note's name and octave: its pitch class as `section`'s chord `chord` spells it (the plain name on the key's side
 *  where the chord does not hold it), and its octave, the name's own (C to B). */
function nameOf(section: TuneSection, chord: number, height: number): string {
  const pc = ((height % 12) + 12) % 12;
  const spelt = section.chords[chord]?.notes.find((note) => pitchClass(note) === pc);
  const plain = SHARP_KEYS.includes(section.written.key) ? PLAIN_SHARPS : PLAIN_FLATS;
  return `${spelt ?? plain[pc]}${Math.floor(height / 12)}`;
}

/** The tone a home landing takes: the key's tonic, third or fifth by its pitch class, else the chord's root. */
function homeTone(written: Written, height: number): LandingTone {
  const step = (((height - pitchClass(written.key)) % 12) + 12) % 12;
  if (step === 0) return 'tonic';
  if (step === 4) return 'third';
  return step === 7 ? 'fifth' : 'root';
}

/** Idea `letter` of `tune` as the sweep reads it on `section`, every height moved `shift` octaves. */
function ideaRow(
  tune: Tune,
  letter: 'A' | 'B',
  section: TuneSection,
  shift: number
): TuneSweepIdea {
  const idea: Idea = tune[letter];
  const { written, chords } = section;
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const heightIn = (note: TuneNote) => heightOf(note, cores[note.chord]) + 12 * shift;

  // The between notes as the section's chords fill them, in order.
  const heard = ideaOnChords(tune, letter, section)
    .filter((read) => read.between)
    .map((read) => ({
      ...read,
      name: `${chords[read.chord].notes[read.noteIndex]}${read.octave + shift}`,
    }));
  const noteRow = (note: TuneNote): TuneSweepNote => {
    const at = { chord: note.chord, slot: note.slot, slots: note.slots };
    if (!note.tone) {
      const fill = heard.find((read) => read.chord === note.chord && read.slot === note.slot);
      return { ...at, between: { heard: fill?.name ?? null } };
    }
    const height = heightIn(note);
    return { ...at, note: nameOf(section, note.chord, height), height };
  };
  const landing = (note: TuneNote, tone: LandingTone): TuneSweepLanding => {
    const row = noteRow(note);
    return { ...row, note: row.note!, height: row.height!, tone };
  };

  const notes = idea.notes.map(noteRow);
  const homeHeight = heightIn(idea.landing.home);
  const landings = {
    home: landing(idea.landing.home, homeTone(written, homeHeight)),
    air: landing(idea.landing.air, idea.landing.air.tone?.place === 1 ? 'fifth' : 'colour'),
  };

  const rows = chords.map((chord) => ({
    name: chord.name,
    positions: Array.from({ length: POSITIONS }, (): TunePosition => ({ kind: 'rest' })),
  }));
  for (const note of [...notes, landings.home]) {
    const positions = rows[note.chord].positions;
    const first = note.slot / 2;
    positions[first] = note.between
      ? { kind: 'between', heard: note.between.heard }
      : { kind: 'note', note: note.note! };
    for (let p = first + 1; p < (note.slot + note.slots) / 2; p++) positions[p] = { kind: 'held' };
  }

  const sounded = [...notes, landings.home, landings.air].filter(
    (note) => note.height !== undefined
  );
  const low = sounded.reduce((a, b) => (b.height! < a.height! ? b : a));
  const high = sounded.reduce((a, b) => (b.height! > a.height! ? b : a));
  return {
    cell: idea.cell,
    notes,
    landings,
    chords: rows,
    lowest: low.note!,
    highest: high.note!,
    span: high.height! - low.height!,
    ...(idea.flat ? { flat: true as const } : {}),
  };
}

/**
 * A tune row (§1.14): `tune`, the tune of `type`, read on `section`, the type's first section that is no connector
 * (its written progression and its built chords: its chords' names and spellings, and the notes its between notes
 * take). Every note is moved so A's first note sits in octave DEFAULT_NOTE_OCTAVE, the octave a wide range sings it in
 * (tuneMaker's octaveShift); B keeps its height against A.
 */
export function tuneRow(type: TuneType, tune: Tune, section: TuneSection): TuneSweepTune {
  const cores = section.written.roles.map((role) => coreTones(role, section.written.key));
  const aFirst = tune.A.notes[0] ?? tune.A.landing.home;
  const shift = DEFAULT_NOTE_OCTAVE - Math.floor(heightOf(aFirst, cores[aFirst.chord]) / 12);
  return {
    type,
    written: { key: section.written.key, roles: [...section.written.roles] },
    family: tune.family,
    forms: { ...TUNE_FORMS[tune.family] },
    ideas: {
      A: ideaRow(tune, 'A', section, shift),
      B: ideaRow(tune, 'B', section, shift),
    },
  };
}

/** The rows of `song`, song `songIndex` of `worldKey`. */
function rowsOf(worldKey: string, songIndex: number, song: Song): TuneSweepSong {
  const place = songPlace(worldKey, songIndex);
  const tunes = songTunes(worldKey, place, song);
  return {
    worldKey,
    songIndex,
    place,
    tunes: TUNE_TYPES.flatMap((type) => {
      const tune = tunes[type];
      const first = song.sections.find((section) => section.type === type && !section.connector);
      return tune && first ? [tuneRow(type, tune, first)] : [];
    }),
    sections: song.sections.map((section, index) => {
      const sung = sectionTune(worldKey, place, song, index);
      return {
        index,
        type: section.type,
        ...(sung ? { sings: { type: sung.type, form: sung.form } } : {}),
      };
    }),
  };
}

/** Song `songIndex` of `worldKey` in `bands` (Classic's when absent) as the tune sweep reads it: a tune row for each
 *  of its verse, chorus and bridge, and a line a section. */
export function tuneSweepSong(
  worldKey: string,
  songIndex: number,
  bands?: SongBands
): TuneSweepSong {
  return rowsOf(worldKey, songIndex, songOf(worldKey, songIndex, undefined, bands));
}

/** The opener and every song of the setlist of `worldKey` in `bands` (Classic's when absent), in order. */
export function tuneSweepWorld(worldKey: string, bands?: SongBands): TuneSweepWorld {
  return {
    worldKey,
    songs: Array.from({ length: 1 + setlistSize(worldKey) }, (_, i) =>
      tuneSweepSong(worldKey, i, bands)
    ),
  };
}

/** Each of `worldKeys` swept in `bands` (Classic's when absent), in the order given. */
export function tuneSweepWorlds(worldKeys: readonly string[], bands?: SongBands): TuneSweepWorld[] {
  return worldKeys.map((worldKey) => tuneSweepWorld(worldKey, bands));
}
