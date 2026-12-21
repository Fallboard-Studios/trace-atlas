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
import { holdsIn, ideaOnChords, paperOf, pcOfHeight, placeIn } from '../engine/tuneBars';
import type { TuneSection } from '../engine/tuneBars';
import {
  coreTones,
  directionOf,
  framesOf,
  heightOf,
  nearestStep,
  stepDegrees,
  stepScale,
  stepsBetween,
  tuneWindow,
} from '../engine/tuneMaker';
import type { Idea, IdeaCells, Tune, TuneKind, TuneNote } from '../engine/tuneMaker';
import { BEATS_PER_MEASURE, DEFAULT_NOTE_OCTAVE, TUNE_SLOTS_PER_CHORD } from '../constants';
import type { SongBands } from '../data/bands/bandKeys';
import { cellNotes, strongBeats, TUNE_SLOTS_PER_BEAT } from '../data/tuneCells';
import { TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import { styleOf } from '../data/tuneStyles';
import type {
  LaidSection,
  SectionType,
  SingerCast,
  Song,
  SongCharacter,
  Written,
} from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** One of a chord's eight positions, two slots each (§1.14): a note starting there (its name and octave, `E4`), a
 *  position a note is held through, or a rest. */
export type TunePosition = { kind: 'note'; note: string } | { kind: 'held' } | { kind: 'rest' };

/** One note of an idea on paper as the sweep reads it: its chord, first slot and length in slots; its name and octave
 *  as heard (`E4`, A's first note in octave 4) and its height in semitones over C0. */
export interface TuneSweepNote {
  chord: number;
  slot: number;
  slots: number;
  note: string;
  height: number;
}

/** The tone a landing takes (§1.4, rule 8): home on the key's tonic, third or fifth, else the chord's root; in the
 *  air on the chord's first colour or its fifth. */
export type LandingTone = 'tonic' | 'third' | 'fifth' | 'root' | 'colour';

/** A landing: a core note with the tone it takes. */
export type TuneSweepLanding = TuneSweepNote & { tone: LandingTone };

/** One idea as the sweep reads it: its two cells (a swapped B's are A's, kept as they are: it plays the plain cell
 *  first and the busy cell second), its kind (THE_PITCH_WALK §1.9); its notes before the landing, on paper; its two landings;
 *  each chord's name and eight positions (the last chord's the home landing's); its lowest and highest note and its
 *  span in semitones (its notes and both landings); `flat` where it was kept flat, `low` where B was kept with its
 *  peak not over A's, `redraws` the tries either took, `swap` where B is the swap. */
export interface TuneSweepIdea {
  cells: IdeaCells;
  kind: TuneKind;
  notes: TuneSweepNote[];
  landings: { home: TuneSweepLanding; air: TuneSweepLanding };
  chords: { name: string; positions: TunePosition[] }[];
  lowest: string;
  highest: string;
  span: number;
  flat?: true;
  low?: true;
  redraws?: number;
  swap?: true;
}

/** A song's tune of one type as the sweep reads it: the type, the style that wrote it (the checks and the report read
 *  its numbers), its written progression (the type's first section that is no connector), its family and that family's
 *  forms for two, three and four passes, and both ideas. */
export interface TuneSweepTune {
  type: TuneType;
  style: SongCharacter;
  written: Written;
  family: TuneFamily;
  forms: { 2: string; 3: string; 4: string };
  ideas: { A: TuneSweepIdea; B: TuneSweepIdea };
}

/** One event of a bar as the engine is handed it (tuneBarOn), beside what it plays and where it came from: the note
 *  it plays as its chord spells it (`E4`, `?` for a slot the chord does not have) and its height over C0 (A's first
 *  note in octave 4, as the rows); the written note it came from, its first slot and length on paper (as read) and its
 *  name and height. */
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
    note: string;
    height: number;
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

/** A section's tune as read (§1.14, Task 16): at a hold of 1, 2 and 4; and each note on paper its chord does not hold
 *  (left unsung, tuneBars's ideaOnChords), once for each letter the form sings. */
export interface TuneSweepSectionRead {
  holds: TuneSweepRead[];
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

/** The first slot of each strong beat of a chord's measure: no note may run across one (the `grid` check). */
const STRONG_SLOTS = strongBeats(BEATS_PER_MEASURE).map((beat) => beat * TUNE_SLOTS_PER_BEAT);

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
function airTone(written: Written, note: TuneNote, height: number): LandingTone {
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

  const noteRow = (note: TuneNote): TuneSweepNote => {
    const height = heightIn(note);
    return {
      chord: note.chord,
      slot: note.slot,
      slots: note.slots,
      note: nameOf(section, note.chord, height),
      height,
    };
  };
  const landing = (note: TuneNote, tone: LandingTone): TuneSweepLanding => {
    return { ...noteRow(note), tone };
  };

  const notes = idea.notes.map(noteRow);
  const homeHeight = heightIn(idea.landing.home);
  const landings = {
    home: landing(idea.landing.home, homeTone(written, homeHeight)),
    air: landing(idea.landing.air, airTone(written, idea.landing.air, heightIn(idea.landing.air))),
  };

  const rows = chords.map((chord) => ({
    name: chord.name,
    positions: Array.from({ length: POSITIONS }, (): TunePosition => ({ kind: 'rest' })),
  }));
  for (const note of [...notes, landings.home]) {
    const positions = rows[note.chord].positions;
    const first = note.slot / 2;
    positions[first] = { kind: 'note', note: note.note };
    for (let p = first + 1; p < (note.slot + note.slots) / 2; p++) positions[p] = { kind: 'held' };
  }

  const sounded = [...notes, landings.home, landings.air];
  const low = sounded.reduce((a, b) => (b.height < a.height ? b : a));
  const high = sounded.reduce((a, b) => (b.height > a.height ? b : a));
  return {
    cells: { busy: idea.cells.busy, plain: idea.cells.plain },
    kind: idea.kind,
    notes,
    landings,
    chords: rows,
    lowest: low.note,
    highest: high.note,
    span: high.height - low.height,
    ...(idea.flat ? { flat: true as const } : {}),
    ...(idea.low ? { low: true as const } : {}),
    ...(idea.redraws !== undefined ? { redraws: idea.redraws } : {}),
    ...(idea.swap ? { swap: true as const } : {}),
  };
}

/**
 * A tune row (§1.14): `tune`, the tune of `type`, read on `section`, the type's first section that is no connector
 * (its written progression and its built chords: its chords' names and spellings). Every note is moved so A's first
 * note sits in octave DEFAULT_NOTE_OCTAVE (aFirstShift).
 */
export function tuneRow(type: TuneType, tune: Tune, section: TuneSection): TuneSweepTune {
  const shift = aFirstShift(tune, framesOf(section.written));
  return {
    type,
    style: tune.style,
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
 * it plays and the written note it came from; and each note its chords do not hold, once a letter. Heights as the
 * rows read them: A's first note in octave DEFAULT_NOTE_OCTAVE.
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
    const height = heightIn(paper[k]);
    return { slot: read.slot, slots: read.slots, note: nameOf(section, chord, height), height };
  };

  const holds = HOLDS.map((hold): TuneSweepRead => {
    // A pass is its holds (each chord its length, groundwork §1.6), and a bar's chord and the bar inside it placeIn's.
    const perPass = holdsIn(section) * hold;
    const byBar = new Map<string, TuneSweepEvent[]>();
    const bars = Array.from({ length: form.length * perPass }, (_, bar): TuneSweepBar => {
      const pass = Math.floor(bar / perPass);
      const letter = form[pass];
      const { chord, bar: inChord } = placeIn(section, { start: 0, hold }, bar);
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

  const unsung = letters.flatMap((letter) =>
    papers
      .get(letter)!
      .filter((note) => {
        const pc = pcOfHeight(heightIn(note));
        return !chords[note.chord].notes.some((spelt) => pitchClass(spelt) === pc);
      })
      .map((note) => ({
        letter,
        chord: note.chord,
        note: nameOf(section, note.chord, heightIn(note)),
      }))
  );

  return { holds, unsung, reserved: reservedOf(section) };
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
  const passBars = holdsIn(song.sections[laid.index]) * laid.hold;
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

/** The checks, in THE_PITCH_WALK §1.9's order. On paper: `scale` a written note none of its chord's step scale, or a
 *  first note (an own-figure B's, a step over A's, excepted) or a landing none of its core tones; `grid` a note on an
 *  odd slot, not 2, 4, 6 or 8 slots, or across a strong beat; `window` a note outside the tune's one window, read
 *  from A's first note and direction (an own-figure A's top less its style's headroom); `step` counted in steps on the
 *  chord's step scale: a move inside a statement that is not a step, a repeat or a skip paid back by a step, a
 *  statement's first move that is not a step against the idea's direction, a start that is not what its place and
 *  kind give (a moved idea's shift its style's leap steps); `shape` a statement whose moves are not the figure's cut to
 *  its cell (inverted under that kind), the last statement allowed one note off by a step, or a swapped B that is not A
 *  with its cells traded; `peak` an own-figure B no higher than A in a tune whose forms sing B, or an idea whose highest
 *  note sounds in more than one statement; `landing` a form ending on a small letter, or an idea's two landings on one
 *  note; `breath` a note past the last chord's middle or in a half close's last slots (its style's); `alike` two tunes
 *  of a song in one busy cell for A. As read on a section's chords at a hold of 1, 2 and 4: `slot` an index outside 0
 *  to 7, an event whose note is not the one written, or a note its chord does not hold (left unsung); `bars` an event
 *  that sounds outside its bar's sixteen steps. */
export type TuneCheck =
  | 'slot'
  | 'scale'
  | 'grid'
  | 'bars'
  | 'window'
  | 'step'
  | 'shape'
  | 'peak'
  | 'landing'
  | 'breath'
  | 'alike';

/** The checks in the order they are listed and counted. */
export const TUNE_CHECKS: readonly TuneCheck[] = [
  'slot',
  'scale',
  'grid',
  'bars',
  'window',
  'step',
  'shape',
  'peak',
  'landing',
  'breath',
  'alike',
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

// ----------------------------------------
// The walk, as `step` and `shape` read it (THE_PITCH_WALK §1.4, §1.5, §1.9)
// ----------------------------------------

/** One statement of an idea's body: the chord it is played on and its notes, in order. The last chord of the
 *  progression is the landing's and holds no statement. */
interface Statement {
  chord: number;
  notes: TuneSweepNote[];
  heights: number[];
}

/** A problem a check finds in a statement: the note it is at (its place in the statement) and what is wrong. */
interface Problem {
  k: number;
  what: string;
}

/** An idea as `step` and `shape` read it: its statements, its first note, the way it goes and its two phrases. */
interface Walk {
  tune: TuneSweepTune;
  letter: 'A' | 'B';
  idea: TuneSweepIdea;
  statements: Statement[];
  dir: 1 | -1;
  first: number;
  /** The first phrase's chords, 0 to `firstPhrase - 1`: the first half of the body, rounded up. */
  firstPhrase: number;
}

const scales = new Map<string, number[]>();
/** The step scale of chord `chord` of `tune`'s written progression (memoised by role and key). */
function scaleOf(tune: TuneSweepTune, chord: number): number[] {
  const { key, roles } = tune.written;
  const id = `${key}|${roles[chord]}`;
  let scale = scales.get(id);
  if (!scale) {
    scale = stepScale(roles[chord], key);
    scales.set(id, scale);
  }
  return scale;
}

/** The moves in steps of `heights` on `scale`. */
const movesOf = (scale: readonly number[], heights: readonly number[]): number[] =>
  heights.slice(1).map((height, i) => stepsBetween(scale, heights[i], height));

const mirror = (moves: readonly number[]): number[] => moves.map((m) => (m === 0 ? 0 : -m));

/** `idea`'s statements and the facts they are read against; none for an idea with no body. */
function walkOf(tune: TuneSweepTune, letter: 'A' | 'B'): Walk | undefined {
  const idea = tune.ideas[letter];
  const landingChord = tune.written.roles.length - 1;
  const statements: Statement[] = [];
  for (const note of idea.notes) {
    if (note.chord >= landingChord) continue;
    const at = statements.at(-1);
    if (at && at.chord === note.chord) {
      at.notes.push(note);
      at.heights.push(note.height);
    } else {
      statements.push({ chord: note.chord, notes: [note], heights: [note.height] });
    }
  }
  if (statements.length === 0) return undefined;
  return {
    tune,
    letter,
    idea,
    statements,
    dir: directionOf(idea.kind) === 'down' ? -1 : 1,
    first: statements[0].heights[0],
    firstPhrase: firstPhraseOf(tune.written),
  };
}

/** The note of statement `j`, `heights`, that moving one step (`way`) leaves clean under `check`, with the heights as
 *  they were before it moved: where the last statement of a body had one note changed by one step (rule 8), the note
 *  the variation changed. None if no one-step change cleans it. */
function mendedBy(
  walk: Walk,
  j: number,
  heights: readonly number[],
  check: (heights: readonly number[]) => Problem[]
): { k: number; heights: number[] } | undefined {
  const scale = scaleOf(walk.tune, walk.statements[j].chord);
  for (let k = 0; k < heights.length; k++) {
    for (const way of [-1, 1]) {
      const moved = [...heights];
      moved[k] = stepDegrees(scale, heights[k], way);
      if (check(moved).length === 0) return { k, heights: moved };
    }
  }
  return undefined;
}

/** A statement's problems under `check`, or none where `check` finds none after one note of it moves one step either
 *  way: the last statement of a body has one note changed by one step (rule 8), so it passes if it would be clean
 *  without that change. */
function allowingVariation(
  walk: Walk,
  j: number,
  heights: readonly number[],
  check: (heights: readonly number[]) => Problem[]
): Problem[] {
  const problems = check(heights);
  if (problems.length === 0 || j !== walk.statements.length - 1) return problems;
  return mendedBy(walk, j, heights, check) ? [] : problems;
}

/** What a statement's first move should be: a step against the idea's direction, except in an inverted idea's second
 *  phrase, which is the figure mirrored (rule 7). */
function firstMoveOf(walk: Walk, chord: number): number {
  return walk.idea.kind === 'inverted' && chord >= walk.firstPhrase ? walk.dir : -walk.dir;
}

/** Statement `j`'s start, `start`, read against what its place and the idea's kind give (rules 6 and 7), apart from
 *  the third-time turn (`startProblem`); the problem, if any. */
function bareStartProblem(walk: Walk, j: number, start: number): string | undefined {
  const { tune, statements, first, idea, dir, firstPhrase } = walk;
  const chord = statements[j].chord;
  const scale = scaleOf(tune, chord);
  const off = (want: number) =>
    `starts ${stepsBetween(scale, want, start)} steps from where it belongs`;
  if (chord < firstPhrase) {
    const before = statements[j - 1].heights[0];
    const want =
      idea.kind === 'down'
        ? stepDegrees(scale, nearestStep(scale, before), -1)
        : nearestStep(scale, first);
    return start === want ? undefined : off(want);
  }
  if (idea.kind === 'up' || idea.kind === 'down') {
    const shift = dir * stepsBetween(scale, first, start);
    const prev = statements[j - 1];
    if (prev.chord < firstPhrase) {
      const { fourth, fifth } = styleOf(tune.style).leapSteps;
      return shift === fourth || shift === fifth
        ? undefined
        : `starts ${shift} steps from the figure's first note, not ${fourth} or ${fifth}`;
    }
    const before = dir * stepsBetween(scaleOf(tune, prev.chord), first, prev.heights[0]);
    return shift === before + 1
      ? undefined
      : `starts ${shift} steps from the figure's first note, not a step further than the chord before`;
  }
  const same = nearestStep(scale, first);
  if (idea.kind === 'inverted') return start === same ? undefined : off(same);
  const core = nearestStep(coreTones(tune.written.roles[chord], tune.written.key), first);
  return start === same || start === core ? undefined : off(same);
}

/**
 * Statement `j`'s start, `start`, read against what its place and the idea's kind give (rules 6 and 7); the problem, if
 * any. A start that would sound a note a third time running is a step the direction's way (or, where that leaves the
 * window, the other): the start is then read as the note it was before that step. The first statement's start is the
 * idea's first note, which `scale` reads.
 */
function startProblem(walk: Walk, j: number, start: number): string | undefined {
  const problem = bareStartProblem(walk, j, start);
  if (problem === undefined) return undefined;
  const scale = scaleOf(walk.tune, walk.statements[j].chord);
  const tail = walk.statements[j - 1].heights.slice(-2);
  const stepped = [-1, 1].some((way) => {
    const was = stepDegrees(scale, start, way);
    return (
      tail.length === 2 &&
      tail[0] === was &&
      tail[1] === was &&
      bareStartProblem(walk, j, was) === undefined
    );
  });
  return stepped ? undefined : problem;
}

/** The problems of statement `j` read with `heights` as its notes, for `step`: a move that is no step, a skip not
 *  paid back, a first move the wrong way, a start where it does not belong. */
function stepProblems(walk: Walk, j: number, heights: readonly number[]): Problem[] {
  const scale = scaleOf(walk.tune, walk.statements[j].chord);
  const moves = movesOf(scale, heights);
  const problems: Problem[] = [];
  moves.forEach((move, i) => {
    if (Math.abs(move) > 2) problems.push({ k: i + 1, what: `is a move of ${move} steps` });
    const before = moves[i - 1];
    if (before !== undefined && Math.abs(before) === 2 && move !== -Math.sign(before)) {
      problems.push({ k: i + 1, what: `follows a move of ${before} with ${move}, not one back` });
    }
  });
  if (moves.length > 0 && moves[0] !== firstMoveOf(walk, walk.statements[j].chord)) {
    problems.push({
      k: 1,
      what: `is a first move of ${moves[0]}, not a step against the direction`,
    });
  }
  if (j > 0) {
    const what = startProblem(walk, j, heights[0]);
    if (what) problems.push({ k: 0, what });
  }
  return problems;
}

/** The notes `cell` plays in a statement of `idea` on chord `chord`: the busy cell in the first phrase and the plain
 *  cell in the second, the other way round in a swap (§1.5). */
function cellOf(walk: Walk, chord: number): TuneCellName {
  const { cells, swap } = walk.idea;
  const first = chord < walk.firstPhrase;
  return first === !swap ? cells.busy : cells.plain;
}

/** The problems of statement `j` read with `heights`, for `shape`: moves that are not the figure's (`figure`, in
 *  steps on its own chord) cut to the statement's cell, mirrored in an inverted idea's second phrase; in a swapped B,
 *  a start that is not A's (`from`). */
function shapeProblems(
  walk: Walk,
  j: number,
  heights: readonly number[],
  figure: readonly number[],
  from?: Walk
): Problem[] {
  const chord = walk.statements[j].chord;
  const moves = movesOf(scaleOf(walk.tune, chord), heights);
  const mirrored = walk.idea.kind === 'inverted' && chord >= walk.firstPhrase;
  const want = mirrored ? mirror(figure) : figure;
  const problems: Problem[] = [];
  for (let i = 0; i < Math.min(moves.length, want.length); i++) {
    if (moves[i] !== want[i]) {
      problems.push({ k: i + 1, what: `moves ${moves[i]}, not the figure's ${want[i]}` });
    }
  }
  // A swapped B starts where A's statement does, give or take the step either one takes to avoid a third note running
  // (rule 5); the last statement's start may carry the variation, and `step` reads it.
  const aStart = from?.statements[j];
  if (
    aStart &&
    j < walk.statements.length - 1 &&
    Math.abs(stepsBetween(scaleOf(walk.tune, chord), aStart.heights[0], heights[0])) > 1
  ) {
    problems.push({ k: 0, what: `starts a step or more from where A's does` });
  }
  return problems;
}

/** The figure `walk`'s statements are read against, in steps on its own chord: the idea's own first statement, or, in a
 *  swapped B, A's (`a`, the walk of A); `from` is A's walk where B is the swap. */
function figureOf(walk: Walk, a: Walk | undefined): { figure: number[]; from: Walk | undefined } {
  const from = walk.idea.swap === true ? a : undefined;
  const own = from ?? walk;
  const first = own.statements[0];
  return { figure: movesOf(scaleOf(own.tune, first.chord), first.heights), from };
}

// ----------------------------------------
// What an idea does, read off its notes for the tallies and the heading (THE_PITCH_WALK §1.9)
// ----------------------------------------

/** The note a variation moved (rule 8): the last, an inner one, or an `again` idea's highest. */
export type VariationKind = 'last' | 'inner' | 'highest';

/** An `again` idea's second-phrase start: the same note, the chord's core tone nearest the figure's first note, both
 *  (the two are one note, so the draw cannot be read), or neither. */
export type AgainStart = 'same' | 'core' | 'either' | 'other';

/** What one idea does, read off its notes on the chord's step scale as `shape` reads them: its moves inside a statement
 *  by size (a step is one, a repeat none, a skip two, wider more); the heard leap into the second phrase (the last note
 *  before it to its first note), in steps on the second phrase's first chord and in semitones, both unsigned; for a
 *  moved idea the shift (the figure's first note to the second phrase's first note, in steps, the way the notes go, so
 *  down is negative); for an `again` idea its start; and the note its variation moved. The shift and the start are read
 *  from the note before the variation moved it. Each is absent where the idea has no such place to read. */
export interface IdeaReading {
  moves: Record<'step' | 'repeat' | 'skip' | 'wider', number>;
  heardLeap?: { steps: number; semitones: number };
  shift?: number;
  againStart?: AgainStart;
  variation?: VariationKind;
}

/** The note statement `j` of `walk`'s last has had one step added or taken, if it is the last statement and one note
 *  moved by one step makes it clean under `step` and `shape`. None for a statement with nothing to read it against (the
 *  figure itself) or one that is clean as it stands. */
function variationOf(
  walk: Walk,
  a: Walk | undefined
): { kind: VariationKind; k: number; heights: number[] } | undefined {
  const { figure, from } = figureOf(walk, a);
  const j = walk.statements.length - 1;
  if (j === 0 && !from) return undefined;
  const heights = walk.statements[j].heights;
  const problems = (hs: readonly number[]) => [
    ...stepProblems(walk, j, hs),
    ...shapeProblems(walk, j, hs, figure, from),
  ];
  if (problems(heights).length === 0) return undefined;
  const mended = mendedBy(walk, j, heights, problems);
  if (!mended) return undefined;
  if (walk.idea.kind === 'again') return { kind: 'highest', ...mended };
  if (mended.k === heights.length - 1) return { kind: 'last', ...mended };
  // The maker never moves a statement's first note outside `again`: a first note read so is no variation.
  return mended.k > 0 ? { kind: 'inner', ...mended } : undefined;
}

/** What idea `letter` of `tune` does (see IdeaReading). Pure; reads only the rows. */
export function readIdea(tune: TuneSweepTune, letter: 'A' | 'B'): IdeaReading {
  const moves = { step: 0, repeat: 0, skip: 0, wider: 0 };
  const reading: IdeaReading = { moves };
  const walk = walkOf(tune, letter);
  if (!walk) return reading;
  for (const { chord, heights } of walk.statements) {
    for (const move of movesOf(scaleOf(tune, chord), heights)) {
      const size = Math.abs(move);
      moves[size === 0 ? 'repeat' : size === 1 ? 'step' : size === 2 ? 'skip' : 'wider']++;
    }
  }
  const varied = variationOf(walk, letter === 'B' ? walkOf(tune, 'A') : undefined);
  if (varied) reading.variation = varied.kind;

  const into = walk.statements.findIndex((statement) => statement.chord >= walk.firstPhrase);
  if (into <= 0) return reading;
  const { chord, heights } = walk.statements[into];
  const scale = scaleOf(tune, chord);
  const before = walk.statements[into - 1].heights.at(-1)!;
  reading.heardLeap = {
    steps: Math.abs(stepsBetween(scale, before, heights[0])),
    semitones: Math.abs(heights[0] - before),
  };
  // The variation may have moved this statement's first note (it is the last statement's too): read it as it was.
  const start =
    varied && varied.k === 0 && into === walk.statements.length - 1 ? varied.heights[0] : heights[0];
  const { kind } = walk.idea;
  const { first } = walk;
  if (kind === 'up' || kind === 'down') reading.shift = stepsBetween(scale, first, start);
  if (kind === 'again') {
    const same = nearestStep(scale, first);
    const core = nearestStep(coreTones(tune.written.roles[chord], tune.written.key), first);
    if (start === same && start === core) reading.againStart = 'either';
    else if (start === same) reading.againStart = 'same';
    else reading.againStart = start === core ? 'core' : 'other';
  }
  return reading;
}

/** The faults of `check` over each idea's walk, `place` giving each its fault. */
function walkFaults(
  song: TuneSweepSong,
  read: (walk: Walk, other: Walk | undefined) => { chord: number; detail: string }[]
): Place[] {
  return song.tunes.flatMap((tune) => {
    const walks = { A: walkOf(tune, 'A'), B: walkOf(tune, 'B') };
    return (['A', 'B'] as const).flatMap((letter) => {
      const walk = walks[letter];
      if (!walk) return [];
      return read(walk, letter === 'B' ? walks.A : undefined).map(({ chord, detail }) => ({
        type: tune.type,
        idea: letter,
        chord,
        detail,
      }));
    });
  });
}

/** A fault for each problem of statement `j`, named by the note it is at. */
const faultsFor = (walk: Walk, j: number, problems: readonly Problem[]) =>
  problems.map(({ k, what }) => ({
    chord: walk.statements[j].chord,
    detail: `${walk.statements[j].notes[Math.min(k, walk.statements[j].notes.length - 1)].note} ${what}`,
  }));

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
      if (written.height !== event.height)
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

  scale: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) => {
      const { roles, key } = tune.written;
      const faults = (note: TuneSweepNote, what: string): Place => ({
        type: tune.type,
        idea: letter,
        chord: note.chord,
        detail: `${note.note} ${what}`,
      });
      const core = (note: TuneSweepNote) =>
        coreTones(roles[note.chord], key).includes(pcOfHeight(note.height));
      const body = idea.notes.flatMap((note) =>
        scaleOf(tune, note.chord).includes(pcOfHeight(note.height))
          ? []
          : [faults(note, `is none of ${idea.chords[note.chord].name}'s step scale`)]
      );
      // The first note is a core tone, an own-figure B's excepted: it is a step over A's (§1.5).
      const first = idea.notes[0];
      const firstOff =
        first && !(letter === 'B' && !idea.swap) && !core(first)
          ? [
              faults(
                first,
                `is the first note, none of ${idea.chords[first.chord].name}'s core tones`
              ),
            ]
          : [];
      const landings = [idea.landings.home, idea.landings.air].flatMap((note) =>
        core(note) ? [] : [faults(note, `is none of ${idea.chords[note.chord].name}'s core tones`)]
      );
      return [...body, ...firstOff, ...landings];
    }),

  grid: (song) =>
    ideasOf(song).flatMap(({ tune, letter, idea }) =>
      allNotes(idea).flatMap((note) => {
        // A note may run across a beat inside its group, never across a strong beat's first slot (§1.4).
        const acrossStrong = STRONG_SLOTS.some(
          (strong) => note.slot < strong && note.slot + note.slots > strong
        );
        const wrong = [
          note.slot % 2 !== 0 ? `starts on slot ${note.slot}` : '',
          ![2, 4, 6, 8].includes(note.slots) ? `is ${note.slots} slots` : '',
          acrossStrong ? 'crosses a strong beat' : '',
        ].filter(Boolean);
        if (wrong.length === 0) return [];
        return [
          {
            type: tune.type,
            idea: letter,
            chord: note.chord,
            detail: `${note.note} ${wrong.join(', ')}`,
          },
        ];
      })
    ),

  window: (song) =>
    song.tunes.flatMap((tune) => {
      // The row's heights are already moved, so the one window is read round A's own first note and direction
      // (tuneWindow): both ideas and both landings keep inside it, an own-figure A a headroom under its top. The window
      // and the headroom are the tune's own style's.
      const { A, B } = tune.ideas;
      const style = styleOf(tune.style);
      const { low, high } = tuneWindow(allNotes(A)[0].height, style, directionOf(A.kind));
      return (['A', 'B'] as const).flatMap((letter) => {
        const top = letter === 'A' && !B.swap ? high - style.aHeadroom : high;
        return allNotes(tune.ideas[letter]).flatMap((note) => {
          if (note.height >= low && note.height <= top) return [];
          const why =
            note.height >= low && note.height <= high
              ? 'is over the headroom an own-figure A keeps'
              : 'is outside the window';
          return [
            { type: tune.type, idea: letter, chord: note.chord, detail: `${note.note} ${why}` },
          ];
        });
      });
    }),

  step: (song) =>
    walkFaults(song, (walk) =>
      walk.statements.flatMap((statement, j) =>
        faultsFor(
          walk,
          j,
          allowingVariation(walk, j, statement.heights, (heights) => stepProblems(walk, j, heights))
        )
      )
    ),

  shape: (song) => [
    ...walkFaults(song, (walk, a) => {
      // A swapped B plays A's figure, so its moves are read against A's; any other idea's against its own first
      // statement's, which is the figure itself.
      const { figure } = figureOf(walk, a);
      const swapped = walk.idea.swap === true && a !== undefined;
      return walk.statements.flatMap((statement, j) => {
        const counts = cellNotes(cellOf(walk, statement.chord)).length;
        const half = statement.chord === walk.firstPhrase - 1;
        const wrongCount = half
          ? statement.notes.length > counts
          : statement.notes.length !== counts;
        const cut = wrongCount
          ? [
              {
                chord: statement.chord,
                detail: `${statement.notes[0].note} plays ${statement.notes.length} notes in a cell of ${counts}`,
              },
            ]
          : [];
        if (!swapped && j === 0) return cut;
        const problems = allowingVariation(walk, j, statement.heights, (heights) =>
          shapeProblems(walk, j, heights, figure, swapped ? a : undefined)
        );
        return [...cut, ...faultsFor(walk, j, problems)];
      });
    }),
    ...song.tunes.flatMap((tune) => {
      const { A, B } = tune.ideas;
      if (!B.swap) return [];
      const walks = { A: walkOf(tune, 'A'), B: walkOf(tune, 'B') };
      const wrong = [
        A.cells.busy !== B.cells.busy || A.cells.plain !== B.cells.plain
          ? `B is the swap and its cells are not A's`
          : '',
        A.kind !== B.kind ? `B is the swap and its kind is ${B.kind}, not A's ${A.kind}` : '',
        walks.A && walks.B && walks.A.first !== walks.B.first
          ? `B is the swap and starts on ${B.notes[0].note}, not A's ${A.notes[0].note}`
          : '',
      ].filter(Boolean);
      return wrong.map((detail) => ({ type: tune.type, idea: 'B' as const, detail }));
    }),
  ],

  peak: (song) =>
    song.tunes.flatMap((tune) => {
      const { A, B } = tune.ideas;
      const top = (idea: TuneSweepIdea) => Math.max(...allNotes(idea).map((note) => note.height));
      // A swapped B is A heard the other way round and holds no high point: only an own-figure B must be over A's.
      const unheld =
        !B.swap && Object.values(tune.forms).some((form) => /b/i.test(form)) && top(B) <= top(A)
          ? [
              {
                type: tune.type,
                idea: 'B' as const,
                detail: `B's high point ${B.highest} is not over A's ${A.highest}${B.low ? ' (low)' : ''}`,
              },
            ]
          : [];
      // Each idea's highest note sounds in one statement: its high point is reached once.
      const twice = (['A', 'B'] as const).flatMap((letter) => {
        const walk = walkOf(tune, letter);
        const idea = tune.ideas[letter];
        if (!walk) return [];
        const highest = top(idea);
        const sounding = walk.statements.filter((s) => s.heights.includes(highest));
        return sounding.length > 1
          ? [
              {
                type: tune.type,
                idea: letter,
                chord: sounding[1].chord,
                detail: `its highest note ${idea.highest} sounds in ${sounding.length} statements`,
              },
            ]
          : [];
      });
      return [...unheld, ...twice];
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
      const quiet = TUNE_SLOTS_PER_CHORD - styleOf(tune.style).halfCloseSlots;
      return allNotes(idea).flatMap((note) => {
        const end = note.slot + note.slots;
        // The breath is read from the chord's middle, which is Hymn's landing length, not the style's (spec §7.3).
        if (note.chord === last && end > TUNE_SLOTS_PER_CHORD / 2)
          return [
            {
              type: tune.type,
              idea: letter,
              chord: note.chord,
              detail: `${note.note} sounds in the breath`,
            },
          ];
        if (note.chord === halfClose && last > 0 && end > quiet)
          return [
            {
              type: tune.type,
              idea: letter,
              chord: note.chord,
              detail: `${note.note} sounds in the half close`,
            },
          ];
        return [];
      });
    }),

  alike: (song) =>
    song.tunes.flatMap((tune, j) => {
      const twin = song.tunes
        .slice(0, j)
        .find((other) => other.ideas.A.cells.busy === tune.ideas.A.cells.busy);
      return twin
        ? [
            {
              type: tune.type,
              idea: 'A' as const,
              detail: `A's busy cell ${tune.ideas.A.cells.busy} is the ${twin.type}'s too`,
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
