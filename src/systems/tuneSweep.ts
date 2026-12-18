// ========================================
// THE TUNE SWEEP (docs/specs/THE_SINGER.md §1.14; docs/tasks/THE_SINGER.md Tasks 14 to 16)
// ========================================
// What a world's songs sing, on paper: each song's verse, chorus and bridge tunes (the written progression, the family
// and its forms, both cells, both ideas chord by chord with their lowest and highest notes and their landings) and a
// line a section saying what it sings. Read from songOf and songSingers.ts, nothing else: no store, no clock, no
// BeatClock, no Tone. Built as the chord sweep is (chordSweep.ts); the report is tuneSweepReport.ts's and
// scripts/sketch/tunes.harness.ts prints it.
import { frontPcs, pitchClass, plainName, rubsAgainst } from '../engine/harmonySystem';
import { openSong, setlistSize, songOf, songPlace, stepSong } from '../engine/songForm';
import type { CastRobot, SongEnv } from '../engine/songForm';
import {
  castingOf,
  isFullerPass,
  laySingers,
  sectionTune,
  songTunes,
  TUNE_TYPES,
  tuneBarOn,
} from '../engine/songSingers';
import type { Casting, SectionTune, TuneType } from '../engine/songSingers';
import { SWEEP_BPM } from './chordSweep';
import { ideaOnChords, paperOf, pcOfHeight } from '../engine/tuneBars';
import type { TuneSection } from '../engine/tuneBars';
import {
  coreTones,
  framesOf,
  heightOf,
  stepsBetween,
  windowAround,
} from '../engine/tuneMaker';
import type { Idea, Tune, TuneNote } from '../engine/tuneMaker';
import { DEFAULT_NOTE_OCTAVE, TUNE_HALF_CLOSE_SLOTS, TUNE_SLOTS_PER_CHORD } from '../constants';
import type { SongBands } from '../data/bands/bandKeys';
import { TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import type { LaidSection, SectionType, SingerCast, Song, Written } from '../types/song';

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
 *  the type's first section gives it and its height, or null and none. */
export interface TuneSweepNote {
  chord: number;
  slot: number;
  slots: number;
  note?: string;
  height?: number;
  between?: { heard: string | null; height?: number };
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

/** One event of a bar as the engine is handed it (tuneBarOn), beside what it plays and where it came from: the note
 *  it plays as its chord spells it (`E4`, `?` for a slot the chord does not have) and its height over C0 (A's first
 *  note in octave 4, as the rows); the written note it came from, its first slot and length on paper (as read: a note
 *  whose between note is not sung sounds on through it) and a core note's name and height, or a between note's
 *  neighbours' heights. */
export interface TuneSweepEvent {
  startStep: number;
  sixteenths: number;
  noteIndex: number;
  octave: number;
  heard: string;
  height: number;
  written?: {
    slot: number;
    slots: number;
    note?: string;
    height?: number;
    between?: { before: number; after: number };
  };
}

/** One bar of a section's read: its place in the section from 0, its pass and that pass's letter, the chord it is
 *  read on (its place in the progression) and its events. */
export interface TuneSweepBar {
  bar: number;
  pass: number;
  letter: string;
  chord: number;
  events: TuneSweepEvent[];
}

/** A section's tune read at one hold: every bar of its form's passes. */
export interface TuneSweepRead {
  hold: 1 | 2 | 4;
  bars: TuneSweepBar[];
}

/** A section's tune as read (§1.14, Task 16): at a hold of 1, 2 and 4; its between notes marked and filled, a pass at
 *  a time; and each core note on paper its chord does not hold (left unsung, tuneBars's ideaOnChords), once for each
 *  letter the form sings. */
export interface TuneSweepSectionRead {
  holds: TuneSweepRead[];
  between: { marked: number; filled: number };
  unsung: { letter: string; chord: number; note: string }[];
  /** The section's reserved slots (THE_PITCH_WALK §1.9, Task 11): see TuneSweepReserved. */
  reserved: TuneSweepReserved;
}

/** How many of a chord's back slots (5 to 7) a song's tune reserves: 0 to 3. */
export type ReservedCount = 0 | 1 | 2 | 3;

/** A section's reserved slots (THE_PITCH_WALK §1.9, Task 11), read off its chords: each chord's count, in chord order;
 *  the chords with two reserved notes that rub (each against the chord's other notes, counted once a chord); and the
 *  reserved notes that are the second colour at one colour (a section at two colours has none). */
export interface TuneSweepReserved {
  byChord: ReservedCount[];
  twoRubs: number;
  secondColour: number;
}

/** A section's line: its place, its type, and what it sings (the tune's type and a letter a pass) with its read,
 *  both absent where it sings nothing. With a roster handed in (§1.14, Task 44), also who sings it, by cast (`lead`
 *  where no freelancer is cast: the lead of the group in front; `nobody` if the section sings a tune and no singer is
 *  laid for it, which the grid never shows; absent where it sings nothing), and each other singer out. */
export interface TuneSweepSection {
  index: number;
  type: SectionType;
  sings?: { type: TuneType; form: string };
  read?: TuneSweepSectionRead;
  singer?: SingerCast | 'lead' | 'nobody';
  out?: SingerCast[];
  fuller?: TuneSweepFuller;
}

/** A chorus's fuller passes (§1.14, §1.17), read off the section as the form lays it on the roster at SWEEP_BPM: how many
 *  passes it has, which of them are fuller (counted from 0: isFullerPass), and the part its song adds on them: the part
 *  the song drew where two or more singers sing it, else `none` (one voice, or nobody, adds nothing). Present on every
 *  chorus line of a sweep handed a roster, and on no other line. */
export interface TuneSweepFuller {
  of: number;
  passes: number[];
  part: Casting['join'];
}

/** A song's casting as the sweep reads it (§1.10, §1.14): the first draw as drawn and as the roster's freelancers allow
 *  it, the part its fuller choruses add, and how many singers are cast (none with no freelancer). */
export interface TuneSweepCasting {
  drawn: Casting['drawn'];
  kind: Casting['kind'];
  join: Casting['join'];
  cast: number;
}

/** One song of a world as the tune sweep reads it. `casting` is absent where no roster was handed in. */
export interface TuneSweepSong {
  worldKey: string;
  songIndex: number;
  place: number;
  casting?: TuneSweepCasting;
  tunes: TuneSweepTune[];
  sections: TuneSweepSection[];
}

/** A world's opener and one whole setlist. */
export interface TuneSweepWorld {
  worldKey: string;
  songs: TuneSweepSong[];
}

/** The positions of a chord: two slots each. */
const POSITIONS = TUNE_SLOTS_PER_CHORD / 2;

/** A note's name and octave: its pitch class as `section`'s chord `chord` spells it (the plain name on the key's side
 *  where the chord does not hold it), and its octave, the name's own (C to B). */
function nameOf(section: TuneSection, chord: number, height: number): string {
  const pc = pcOfHeight(height);
  const spelt = section.chords[chord]?.notes.find((note) => pitchClass(note) === pc);
  return `${spelt ?? plainName(pc, section.written.key)}${Math.floor(height / 12)}`;
}

/** The octaves the sweep moves every note of `tune` on `frames` (its written progression's), so A's first note sits in
 *  octave DEFAULT_NOTE_OCTAVE, the octave a wide range sings it in (tuneBars's octaveShift); B keeps its height
 *  against A. The rows and the reads count heights so. */
function aFirstShift(tune: Tune, frames: readonly (readonly number[])[]): number {
  const aFirst = tune.A.notes[0] ?? tune.A.landing.home;
  return DEFAULT_NOTE_OCTAVE - Math.floor(heightOf(aFirst, frames[aFirst.chord]) / 12);
}

/** The tone a home landing takes: the key's tonic, third or fifth by its pitch class, else the chord's root. */
function homeTone(written: Written, height: number): LandingTone {
  const step = pcOfHeight(height - pitchClass(written.key));
  if (step === 0) return 'tonic';
  if (step === 4) return 'third';
  return step === 7 ? 'fifth' : 'root';
}

/** The tone an air landing takes: the chord's fifth by its pitch class, else its first colour. */
function airTone(section: TuneSection, note: TuneNote, height: number): LandingTone {
  const { written } = section;
  const fifth = coreTones(written.roles[note.chord], written.key)[1];
  return pcOfHeight(height) === fifth ? 'fifth' : 'colour';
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
  const frames = framesOf(written);
  const heightIn = (note: TuneNote) => heightOf(note, frames[note.chord]) + 12 * shift;

  // The between notes as the section's chords fill them, in order.
  const heard = ideaOnChords(tune, letter, section)
    .filter((read) => read.between)
    .map((read) => {
      const spelt = chords[read.chord].notes[read.noteIndex];
      const octave = read.octave + shift;
      return { ...read, name: `${spelt}${octave}`, height: 12 * octave + pitchClass(spelt) };
    });
  const noteRow = (note: TuneNote): TuneSweepNote => {
    const at = { chord: note.chord, slot: note.slot, slots: note.slots };
    if (!note.tone) {
      const fill = heard.find((read) => read.chord === note.chord && read.slot === note.slot);
      return { ...at, between: fill ? { heard: fill.name, height: fill.height } : { heard: null } };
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
    air: landing(idea.landing.air, airTone(section, idea.landing.air, heightIn(idea.landing.air))),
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
 * take). Every note is moved so A's first note sits in octave DEFAULT_NOTE_OCTAVE (aFirstShift).
 */
export function tuneRow(type: TuneType, tune: Tune, section: TuneSection): TuneSweepTune {
  const shift = aFirstShift(tune, framesOf(section.written));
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

/** The holds a section is read at (spec §1.3: under 80 BPM, from 80, from 160). */
const HOLDS = [1, 2, 4] as const;

/**
 * What `sung` (sectionTune's answer) plays on `section` (§1.14, Task 16): at each hold, every bar of its form's passes
 * as tuneBarOn hands it to the engine (as written, in the tune's own octaves: no singer), each event beside the note
 * it plays and the written note it came from; its between notes marked and filled, a pass at a time; and each core note
 * its chords do not hold, once a letter. Heights as the rows read them: A's first note in octave DEFAULT_NOTE_OCTAVE.
 */
export function sectionRead(sung: SectionTune, section: TuneSection): TuneSweepSectionRead {
  const { tune, form } = sung;
  const { written, chords } = section;
  const frames = framesOf(written);
  const shift = aFirstShift(tune, frames);
  const heightIn = (note: TuneNote) => heightOf(note, frames[note.chord]) + 12 * shift;

  // Each letter's notes on paper, its landing last, and as read on the section's chords.
  const letters = [...new Set(form)];
  const papers = new Map(letters.map((letter) => [letter, paperOf(tune, letter)]));
  const reads = new Map(letters.map((letter) => [letter, ideaOnChords(tune, letter, section)]));

  /** The written note event `e` of chord `chord`'s bar `inChord` came from, at `hold`. */
  const writtenOf = (
    letter: string,
    chord: number,
    inChord: number,
    hold: number,
    e: { startStep: number }
  ): TuneSweepEvent['written'] => {
    const at = 16 * inChord + e.startStep - 1;
    const read = reads
      .get(letter)!
      .find((n) => n.chord === chord && n.slot * hold <= at && at < (n.slot + n.slots) * hold);
    if (!read) return undefined;
    const paper = papers.get(letter)!;
    const k = paper.findIndex((p) => p.chord === chord && p.slot === read.slot);
    const note = paper[k];
    const place = { slot: read.slot, slots: read.slots };
    if (note.tone) {
      const height = heightIn(note);
      return { ...place, note: nameOf(section, chord, height), height };
    }
    return { ...place, between: { before: heightIn(paper[k - 1]), after: heightIn(paper[k + 1]) } };
  };

  const holds = HOLDS.map((hold): TuneSweepRead => {
    const perPass = chords.length * hold;
    const byBar = new Map<string, TuneSweepEvent[]>();
    const bars = Array.from({ length: form.length * perPass }, (_, bar): TuneSweepBar => {
      const pass = Math.floor(bar / perPass);
      const letter = form[pass];
      const chord = Math.floor(bar / hold) % chords.length;
      const inChord = bar % hold;
      const key = `${letter}|${chord}|${inChord}`;
      let events = byBar.get(key);
      if (!events) {
        events = tuneBarOn(sung, section, { start: 0, hold }, bar).map((e) => {
          const spelt = chords[chord].notes[e.noteIndex];
          return {
            startStep: e.startStep,
            sixteenths: e.sixteenths ?? 0,
            noteIndex: e.noteIndex,
            octave: e.octave ?? 0,
            heard: spelt ? `${spelt}${(e.octave ?? 0) + shift}` : '?',
            height: spelt ? 12 * ((e.octave ?? 0) + shift) + pitchClass(spelt) : Number.NaN,
            written: writtenOf(letter, chord, inChord, hold, e),
          };
        });
        byBar.set(key, events);
      }
      return { bar, pass, letter, chord, events: events.map((e) => ({ ...e })) };
    });
    return { hold, bars };
  });

  const between = { marked: 0, filled: 0 };
  for (const letter of form) {
    between.marked += papers.get(letter)!.filter((note) => note.between).length;
    between.filled += reads.get(letter)!.filter((note) => note.between).length;
  }

  const unsung = letters.flatMap((letter) =>
    papers
      .get(letter)!
      .filter((note) => {
        if (!note.tone) return false;
        const pc = pcOfHeight(heightIn(note));
        return !chords[note.chord].notes.some((spelt) => pitchClass(spelt) === pc);
      })
      .map((note) => ({
        letter,
        chord: note.chord,
        note: nameOf(section, note.chord, heightIn(note)),
      }))
  );

  return { holds, between, unsung, reserved: reservedOf(section) };
}

/** The reserved slots of `section`'s chords (TuneSweepReserved). A chord's reserved notes rub when a half step from one
 *  of the chord's other notes, another reserved note included (rubsAgainst, as chordSweepChecks reads a rub); a reserved note is
 *  the second colour where the section is voiced at one colour and the note is the recipe's second colour there
 *  (frontPcs at two colours). Pure. */
function reservedOf(section: TuneSection): TuneSweepReserved {
  const { written, chords, colours } = section;
  const byChord: ReservedCount[] = [];
  let twoRubs = 0;
  let secondColour = 0;
  for (const chord of chords) {
    const reserved = chord.reserved ?? [];
    byChord.push(reserved.length as ReservedCount);
    const pcs = chord.notes.map(pitchClass);
    const rubbing = reserved.filter((slot) =>
      rubsAgainst(pcs[slot], pcs.filter((_, other) => other !== slot))
    );
    if (rubbing.length >= 2) twoRubs++;
    if (colours === 1 && reserved.length > 0) {
      const second = frontPcs(chord.role, written.key, 2)[4];
      secondColour += reserved.filter((slot) => pcs[slot] === second).length;
    }
  }
  return { byChord, twoRubs, secondColour };
}

/** The spells laySingers is asked for: only which singers a section lays is read, never when they leave. */
const ANY_SPELL: Pick<LaidSection, 'start' | 'bars' | 'hold' | 'groups'> = {
  start: 0,
  bars: 1,
  hold: 1,
  groups: [],
};

/** The sections of songs 0 to `last` of `worldKey` as the form lays them, stepped from the world's opener on `roster` at
 *  SWEEP_BPM in `bands` (Classic's when absent), a song's sections by their place in it (its gap last). A rating is
 *  read off a laid section, so this is how the sweep reads one. */
function laidSongs(
  worldKey: string,
  last: number,
  bands: SongBands | undefined,
  roster: readonly CastRobot[]
): LaidSection[][] {
  const env: SongEnv = { bpm: SWEEP_BPM, worldKey, ...(bands ? { bands } : {}) };
  const songs: LaidSection[][] = Array.from({ length: last + 1 }, () => []);
  let now = openSong(0, env, roster);
  while (now.songIndex <= last) {
    songs[now.songIndex].push(now.section);
    now = stepSong(now, now.section.start + now.section.bars, env, roster);
  }
  return songs;
}

/** A chorus's fuller passes (§1.17): the passes of `laid` whose first bar rates FULLER_FROM_RATING or over, and what
 *  its song adds on them. */
function fullerRow(song: Song, laid: LaidSection, casting: Casting): TuneSweepFuller {
  const passBars = song.sections[laid.index].chords.length * laid.hold;
  const of = Math.round(laid.bars / passBars);
  return {
    of,
    passes: Array.from({ length: of }, (_, pass) => pass).filter((pass) =>
      isFullerPass(song, laid, laid.start + pass * passBars)
    ),
    part: casting.kind === 'one' ? 'none' : casting.join,
  };
}

/** The rows of `song`, song `songIndex` of `worldKey`; with `roster` its casting (castingOf) and, on each section's
 *  line, who sings it and who else is out (laySingers), and, on a chorus's, its fuller passes (`laidOut`, the song's
 *  sections as laidSongs lays them). */
function rowsOf(
  worldKey: string,
  songIndex: number,
  song: Song,
  roster?: readonly CastRobot[],
  laidOut?: readonly LaidSection[]
): TuneSweepSong {
  const place = songPlace(worldKey, songIndex);
  const tunes = songTunes(worldKey, place, song);
  const casting = roster ? castingOf(worldKey, place, roster) : undefined;
  return {
    worldKey,
    songIndex,
    place,
    ...(casting
      ? {
          casting: {
            drawn: casting.drawn,
            kind: casting.kind,
            join: casting.join,
            cast: Object.keys(casting.singers).length,
          },
        }
      : {}),
    tunes: TUNE_TYPES.flatMap((type) => {
      const tune = tunes[type];
      const first = song.sections.find((section) => section.type === type && !section.connector);
      return tune && first ? [tuneRow(type, tune, first)] : [];
    }),
    sections: song.sections.map((section, index) => {
      const sung = sectionTune(worldKey, place, song, index);
      const laid = casting ? laySingers(casting, song, index, ANY_SPELL) : [];
      // A section that sings a tune is sung by the cast laySingers marks, or the lead with no freelancer; if sectionTune
      // and laySingers ever disagree, the line reads `nobody`, not a blank.
      const singer =
        casting && sung
          ? casting.singers.main === undefined
            ? ('lead' as const)
            : (laid.find((s) => s.sings)?.cast ?? ('nobody' as const))
          : undefined;
      return {
        index,
        type: section.type,
        ...(sung
          ? { sings: { type: sung.type, form: sung.form }, read: sectionRead(sung, section) }
          : {}),
        ...(casting
          ? {
              ...(singer ? { singer } : {}),
              out: laid.filter((s) => !s.sings).map((s) => s.cast),
            }
          : {}),
        ...(casting && laidOut?.[index] && section.type === 'chorus'
          ? { fuller: fullerRow(song, laidOut[index], casting) }
          : {}),
      };
    }),
  };
}

/** Song `songIndex` of `worldKey` in `bands` (Classic's when absent) as the tune sweep reads it: a tune row for each
 *  of its verse, chorus and bridge, and a line a section. With the world's `roster` (ids and companies, as the form is
 *  handed it) also the song's casting and, on each line, who sings it; without, slice 1's rows. */
export function tuneSweepSong(
  worldKey: string,
  songIndex: number,
  bands?: SongBands,
  roster?: readonly CastRobot[]
): TuneSweepSong {
  const laidOut = roster ? laidSongs(worldKey, songIndex, bands, roster)[songIndex] : undefined;
  return rowsOf(worldKey, songIndex, songOf(worldKey, songIndex, undefined, bands), roster, laidOut);
}

/** The opener and every song of the setlist of `worldKey` in `bands` (Classic's when absent), in order, on `roster`
 *  where one is handed in. */
export function tuneSweepWorld(
  worldKey: string,
  bands?: SongBands,
  roster?: readonly CastRobot[]
): TuneSweepWorld {
  const last = setlistSize(worldKey);
  const laidOut = roster ? laidSongs(worldKey, last, bands, roster) : undefined;
  return {
    worldKey,
    songs: Array.from({ length: 1 + last }, (_, i) =>
      rowsOf(worldKey, i, songOf(worldKey, i, undefined, bands), roster, laidOut?.[i])
    ),
  };
}

/** Each of `worldKeys` swept in `bands` (Classic's when absent), in the order given; `rosterOf` hands each world its
 *  roster (the harness builds it from the world's coordinates), none where it is not given. */
export function tuneSweepWorlds(
  worldKeys: readonly string[],
  bands?: SongBands,
  rosterOf?: (worldKey: string) => readonly CastRobot[]
): TuneSweepWorld[] {
  return worldKeys.map((worldKey) => tuneSweepWorld(worldKey, bands, rosterOf?.(worldKey)));
}

// ========================================
// THE CHECKS (§1.14)
// ========================================

/** The checks, in spec §1.14's order. On paper (Task 15): `core` a note that is none of its chord's four core tones;
 *  `grid` a note on an odd slot, not 2, 4, 6 or 8 slots, or across its chord's middle; `window` a note outside its
 *  idea's window; `step` a move over two rungs, or a move of two not followed by one back; `peak` the high point in A of
 *  a tune whose forms sing B; `landing` a form ending on a small letter, or an idea's two landings on one note;
 *  `breath` a note past the last chord's middle or in a half close's last slots; `alike` two tunes of a song in one
 *  cell for A. As read on a section's chords at a hold of 1, 2 and 4 (Task 16): `slot` an index outside 0 to 7, an
 *  event whose note is not the one written, or a core note its chord does not hold (left unsung); `bars` an event that
 *  sounds outside its bar's sixteen steps; `between` a between note that does not lie strictly between its
 *  neighbours. */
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

/** Each section line's events at every hold, with the line, the bar and the hold. */
const eventsOf = (song: TuneSweepSong) =>
  song.sections.flatMap((line) =>
    (line.read?.holds ?? []).flatMap(({ hold, bars }) =>
      bars.flatMap((bar) => bar.events.map((event) => ({ line, hold, bar, event })))
    )
  );

/** An event's place and where it sounds, for a fault's detail. */
const eventAt = (line: TuneSweepSection, hold: number, bar: TuneSweepBar) => ({
  type: line.type,
  section: line.index,
  chord: bar.chord,
  where: `bar ${bar.bar + 1} at a hold of ${hold}`,
});

/** The checks, each a song's faults in its own order. */
const BY_CHECK: Record<TuneCheck, (song: TuneSweepSong) => Place[]> = {
  slot: (song) => [
    ...song.sections.flatMap((line) =>
      (line.read?.unsung ?? []).map(({ letter, chord, note }) => ({
        type: line.type,
        section: line.index,
        chord,
        detail: `${note} in ${letter} is not in its chord: not sung`,
      }))
    ),
    ...eventsOf(song).flatMap(({ line, hold, bar, event }) => {
      const { where, ...at } = eventAt(line, hold, bar);
      const { noteIndex, written } = event;
      if (!Number.isInteger(noteIndex) || noteIndex < 0 || noteIndex > 7)
        return [{ ...at, detail: `slot ${noteIndex} on ${where}` }];
      if (!written)
        return [{ ...at, detail: `${event.heard} on ${where} comes from no written note` }];
      if (written.height !== undefined && written.height !== event.height)
        return [{ ...at, detail: `${event.heard} on ${where} was written ${written.note}` }];
      return [];
    }),
  ],

  bars: (song) =>
    eventsOf(song).flatMap(({ line, hold, bar, event }) => {
      const { where, ...at } = eventAt(line, hold, bar);
      const end = event.startStep + event.sixteenths - 1;
      if (event.startStep >= 1 && end <= 16) return [];
      return [
        {
          ...at,
          detail: `${event.heard} on ${where} sounds from step ${event.startStep} to ${end}`,
        },
      ];
    }),

  between: (song) =>
    eventsOf(song).flatMap(({ line, hold, bar, event }) => {
      const around = event.written?.between;
      if (!around) return [];
      const { where, ...at } = eventAt(line, hold, bar);
      const low = Math.min(around.before, around.after);
      const high = Math.max(around.before, around.after);
      if (event.height > low && event.height < high) return [];
      return [{ ...at, detail: `${event.heard} on ${where} is not between its neighbours` }];
    }),

  core: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) =>
      soundedNotes(idea).flatMap((note) => {
        const core = coreTones(tune.written.roles[note.chord], tune.written.key);
        if (core.includes(pcOfHeight(note.height!))) return [];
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
      // The row's heights are already moved, so the window is read round the row's own first note (windowAround).
      const { low, high } = windowAround(soundedNotes(idea)[0].height!);
      return soundedNotes(idea).flatMap((note) => {
        const h = note.height!;
        if (h >= low && h <= high) return [];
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
          : stepsBetween(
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
    BY_CHECK[check](song).map((place) => ({
      check,
      worldKey: song.worldKey,
      songIndex: song.songIndex,
      ...place,
    }))
  );
}
