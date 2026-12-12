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
import { coreTones, heightOf, ideaOnChords, rungsBetween } from '../engine/tuneMaker';
import type { Idea, Tune, TuneNote, TuneSection } from '../engine/tuneMaker';
import {
  DEFAULT_NOTE_OCTAVE,
  TUNE_HALF_CLOSE_SLOTS,
  TUNE_SLOTS_PER_CHORD,
  TUNE_WINDOW,
} from '../constants';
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

// ========================================
// THE CHECKS (§1.14)
// ========================================

/** The checks, in spec §1.14's order. On paper (Task 15): `core` a note that is none of its chord's four core tones;
 *  `grid` a note on an odd slot, not 2, 4, 6 or 8 slots, or across its chord's middle; `window` a note outside its
 *  idea's window; `step` a move over two rungs, or a move of two not followed by one back; `peak` the high point in A of
 *  a tune whose forms sing B; `landing` a form ending on a small letter, or an idea's two landings on one note;
 *  `breath` a note past the last chord's middle or in a half close's last slots; `alike` two tunes of a song in one
 *  cell for A. As read (Task 16): `slot`, `bars`, `between`. */
export type TuneCheck =
  | 'slot'
  | 'core'
  | 'grid'
  | 'bars'
  | 'window'
  | 'step'
  | 'peak'
  | 'landing'
  | 'breath'
  | 'alike'
  | 'between';

/** The checks in the order they are listed and counted. */
export const TUNE_CHECKS: readonly TuneCheck[] = [
  'slot',
  'core',
  'grid',
  'bars',
  'window',
  'step',
  'peak',
  'landing',
  'breath',
  'alike',
  'between',
];

/** One failed check: its world and song, and its place: the tune's type, the idea and the chord (its place in the
 *  progression), or the section (its place in the song); with what failed. */
export interface TuneFault {
  check: TuneCheck;
  worldKey: string;
  songIndex: number;
  type?: TuneType | SectionType;
  idea?: 'A' | 'B';
  chord?: number;
  section?: number;
  detail: string;
}

/** A fault's place, before its world and song. */
type Place = Omit<TuneFault, 'check' | 'worldKey' | 'songIndex'>;

/** Each idea of a song's tunes, with its tune and letter. */
const ideasOf = (song: TuneSweepSong) =>
  song.tunes.flatMap((tune) =>
    (['A', 'B'] as const).map((letter) => ({ tune, letter, idea: tune.ideas[letter] }))
  );

/** An idea's notes on paper and both landings. */
const allNotes = (idea: TuneSweepIdea): TuneSweepNote[] => [
  ...idea.notes,
  idea.landings.home,
  idea.landings.air,
];

/** Those with a height: its core notes and both landings. */
const soundedNotes = (idea: TuneSweepIdea) =>
  allNotes(idea).filter((note) => note.height !== undefined);

/** The first phrase's chords (§1.4): the first half of the body, rounded up. */
const firstPhraseOf = (written: Written) => Math.ceil((written.roles.length - 1) / 2);

const pcOf = (height: number) => ((height % 12) + 12) % 12;

/** The checks on paper, each a song's faults in its own order. */
const ON_PAPER: Partial<Record<TuneCheck, (song: TuneSweepSong) => Place[]>> = {
  core: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) =>
      soundedNotes(idea).flatMap((note) => {
        const core = coreTones(tune.written.roles[note.chord], tune.written.key);
        if (core.includes(pcOf(note.height!))) return [];
        const chord = idea.chords[note.chord].name;
        return [
          {
            type: tune.type,
            idea: letter,
            chord: note.chord,
            detail: `${note.note} is none of ${chord}'s core tones`,
          },
        ];
      })
    ),

  grid: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) =>
      allNotes(idea).flatMap((note) => {
        const middle = TUNE_SLOTS_PER_CHORD / 2;
        const wrong = [
          note.slot % 2 !== 0 ? `starts on slot ${note.slot}` : '',
          ![2, 4, 6, 8].includes(note.slots) ? `is ${note.slots} slots` : '',
          note.slot < middle && note.slot + note.slots > middle ? 'crosses the middle' : '',
        ].filter(Boolean);
        if (wrong.length === 0) return [];
        const name = note.note ?? 'a between note';
        return [
          {
            type: tune.type,
            idea: letter,
            chord: note.chord,
            detail: `${name} ${wrong.join(', ')}`,
          },
        ];
      })
    ),

  window: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) => {
      const first = soundedNotes(idea)[0].height!;
      return soundedNotes(idea).flatMap((note) => {
        const h = note.height!;
        if (h >= first - TUNE_WINDOW.under && h <= first + TUNE_WINDOW.over) return [];
        return [
          {
            type: tune.type,
            idea: letter,
            chord: note.chord,
            detail: `${note.note} is outside the window`,
          },
        ];
      });
    }),

  step: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) => {
      const { written } = tune;
      const firstPhrase = firstPhraseOf(written);
      const notes = idea.notes.filter((note) => note.height !== undefined);
      // A's later first-phrase chords start the figure again on a core tone: a start, not a move (Task 3).
      const isStart = (note: TuneSweepNote, k: number) =>
        k === 0 ||
        (letter === 'A' && note.slot === 0 && note.chord >= 1 && note.chord < firstPhrase);
      const moves = notes.map((note, k) =>
        isStart(note, k)
          ? undefined
          : rungsBetween(
              coreTones(written.roles[note.chord], written.key),
              notes[k - 1].height!,
              note.height!
            )
      );
      return notes.flatMap((note, k) => {
        const move = moves[k];
        const before = moves[k - 1];
        const wrong = [
          move !== undefined && Math.abs(move) > 2 ? `is a move of ${move} rungs` : '',
          move !== undefined &&
          before !== undefined &&
          Math.abs(before) === 2 &&
          move !== -Math.sign(before)
            ? `follows a move of ${before} with ${move}, not one back`
            : '',
        ].filter(Boolean);
        return wrong.map((what) => ({
          type: tune.type,
          idea: letter,
          chord: note.chord,
          detail: `${note.note} ${what}`,
        }));
      });
    }),

  peak: (song) =>
    song.tunes.flatMap((tune) => {
      if (!Object.values(tune.forms).some((form) => /b/i.test(form))) return [];
      const top = (idea: TuneSweepIdea) =>
        Math.max(...soundedNotes(idea).map((note) => note.height!));
      if (top(tune.ideas.B) > top(tune.ideas.A)) return [];
      return [
        {
          type: tune.type,
          idea: 'A' as const,
          detail: `the high point is in A (${tune.ideas.A.highest})`,
        },
      ];
    }),

  landing: (song) => [
    ...song.tunes.flatMap((tune) =>
      Object.values(tune.forms)
        .filter((form) => /[a-z]$/.test(form))
        .map((form) => ({ type: tune.type, detail: `the form ${form} ends in the air` }))
    ),
    ...song.sections.flatMap((line) =>
      line.sings && /[a-z]$/.test(line.sings.form)
        ? [
            {
              type: line.type,
              section: line.index,
              detail: `sings ${line.sings.form}, ending in the air`,
            },
          ]
        : []
    ),
    ...ideasOf(song).flatMap(({ tune, letter, idea }) =>
      idea.landings.home.height === idea.landings.air.height
        ? [
            {
              type: tune.type,
              idea: letter,
              chord: idea.landings.home.chord,
              detail: `both landings on ${idea.landings.home.note}`,
            },
          ]
        : []
    ),
  ],

  breath: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) => {
      const last = tune.written.roles.length - 1;
      const halfClose = firstPhraseOf(tune.written) - 1;
      const quiet = TUNE_SLOTS_PER_CHORD - TUNE_HALF_CLOSE_SLOTS;
      return allNotes(idea).flatMap((note) => {
        const end = note.slot + note.slots;
        const name = note.note ?? 'a between note';
        if (note.chord === last && end > TUNE_SLOTS_PER_CHORD / 2)
          return [
            {
              type: tune.type,
              idea: letter,
              chord: note.chord,
              detail: `${name} sounds in the breath`,
            },
          ];
        if (note.chord === halfClose && last > 0 && end > quiet)
          return [
            {
              type: tune.type,
              idea: letter,
              chord: note.chord,
              detail: `${name} sounds in the half close`,
            },
          ];
        return [];
      });
    }),

  alike: (song) =>
    song.tunes.flatMap((tune, j) => {
      const twin = song.tunes.slice(0, j).find((other) => other.ideas.A.cell === tune.ideas.A.cell);
      return twin
        ? [
            {
              type: tune.type,
              idea: 'A' as const,
              detail: `A's cell ${tune.ideas.A.cell} is the ${twin.type}'s too`,
            },
          ]
        : [];
    }),
};

/** The faults of one song's rows (§1.14), each with its check, world, song and place, in the order of TUNE_CHECKS. */
export function tuneChecks(song: TuneSweepSong): TuneFault[] {
  return TUNE_CHECKS.flatMap((check) =>
    (ON_PAPER[check]?.(song) ?? []).map((place) => ({
      check,
      worldKey: song.worldKey,
      songIndex: song.songIndex,
      ...place,
    }))
  );
}
