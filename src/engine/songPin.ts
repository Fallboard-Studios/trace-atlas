// ========================================
// THE PIN'S READERS (docs/specs/THE_CATALOGUE.md §1.6; docs/specs/CHORD_GRAMMAR.md §1.13;
// docs/tasks/CHORD_GRAMMAR.md Task 40a)
// ========================================
// What the form reads of the developer's `?pin=`: the written progressions it names by section type, the ending and
// the double it lays over every song's roll, the band it lays every section in, the song and section a world opens
// on, the parts a world tries to open on, the shape a pinned world's song 0 takes, and whether the section playing is
// followed by its song's break (`once`), and the tune candidate a song's type is written from (`candidate`); the last
// two set by the listening board, never by the address. Pure: songForm.ts lays them, and its pinFaults names what they
// ignore.
import { MAX_ROBOTS } from '../constants';
import { BAND_ORDER, type DialBand } from '../data/chordRoles';
import { OPENER, SHAPES } from '../data/songTables';
import { connectorTypeOf, parseWritten } from './chordWalk';
import type { SectionType, SongEnding, SongPin, SongSection, SongShape, TuneCandidate, Written } from '../types/song';

/** The nine section types, in the order the tables list them. */
const SECTION_TYPES: readonly SectionType[] = [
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

/** The four types connectorTypeOf names (CHORD_GRAMMAR §1.7): no shape plays one; the joins lay them, and a pin forces
 *  them (§1.13). */
export const CONNECTOR_TYPES: readonly SectionType[] = ['verseIntro', 'verseOutro', 'chorusIntro', 'chorusOutro'];

/** What a pin lays over a song's roll (THE_CATALOGUE §1.6): an ending the form knows, and a double. */
export interface PinnedRoll {
  ending?: SongEnding;
  doubled?: true;
}

/** The three endings the form knows (THE_CATALOGUE §1.8). */
const ENDINGS: readonly SongEnding[] = ['outro', 'thin', 'fade'];

/** The ending `name` is, or none: one of the three, read by value. */
export const endingOf = (name: string | undefined): SongEnding | undefined => ENDINGS.find((ending) => ending === name);

/** What `pin` lays over every song's roll (THE_CATALOGUE §1.6): its ending when the form knows it, and its double. */
export function pinnedRoll(pin: SongPin | null | undefined): PinnedRoll {
  const ending = endingOf(pin?.ending);
  return { ...(ending ? { ending } : {}), ...(pin?.doubled ? { doubled: true as const } : {}) };
}

/** The band `pin` lays every section in (docs/tasks/CHORD_GRAMMAR.md Task 40a), or none: one of the three, by value. */
export const pinnedBand = (pin: SongPin | null | undefined): DialBand | undefined => BAND_ORDER.find((band) => band === pin?.band);

/** `written` read as a whole number, or none: digits alone, so `-1`, `1.5`, `2a` and the empty string are none. */
const wholeOf = (written: string | undefined): number | undefined => (written !== undefined && /^\d+$/.test(written) ? Number(written) : undefined);

/** The song `pin` opens the world on (Task 40a), or none: a whole number, 0 the opener. */
export const pinnedSong = (pin: SongPin | null | undefined): number | undefined => wholeOf(pin?.song);

/** The section of that song `pin` opens the world on (Task 40a), counted from 1 as the `?debug` song line counts them,
 *  or none: a whole number from 1. */
export function pinnedSection(pin: SongPin | null | undefined): number | undefined {
  const section = wholeOf(pin?.section);
  return section !== undefined && section >= 1 ? section : undefined;
}

/** The robot `pin` names to sing (docs/tasks/THE_SINGER.md Task 19), its number in the roster as written, 1 the first, or
 *  none: a whole number from 1 to MAX_ROBOTS. */
export function pinnedSinger(pin: SongPin | null | undefined): number | undefined {
  const sing = wholeOf(pin?.sing);
  return sing !== undefined && sing >= 1 && sing <= MAX_ROBOTS ? sing : undefined;
}

const CASTINGS = ['one', 'two', 'three'] as const;

/** The casting `pin` names every song to play at (docs/tasks/THE_SINGER.md Task 33), or none: `one`, `two` or `three`,
 *  by value. */
export const pinnedCast = (pin: SongPin | null | undefined): (typeof CASTINGS)[number] | undefined =>
  CASTINGS.find((cast) => cast === pin?.cast);

const JOINS = ['none', 'harmony', 'counter'] as const;

/** The part `pin` names every song's fuller choruses to add (docs/tasks/THE_SINGER.md Task 60), or none: `none`,
 *  `harmony` or `counter`, by value. */
export const pinnedJoin = (pin: SongPin | null | undefined): (typeof JOINS)[number] | undefined =>
  JOINS.find((join) => join === pin?.join);

/** Whether `pin` says the section playing is followed by its song's break (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md
 *  §1.3): a listen's one section, once. */
export const pinnedOnce = (pin: SongPin | null | undefined): boolean => pin?.once === true;

/** The tune candidate `pin` holds (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3), or none: songFrom writes its
 *  type from it and puts it on the song. */
export const pinnedCandidate = (pin: SongPin | null | undefined): TuneCandidate | undefined => pin?.candidate;

/** The section type `name` is, or none: one of the nine, read by value, so an object key such as `constructor` is
 *  not one. */
export const sectionTypeOf = (name: string): SectionType | undefined => SECTION_TYPES.find((type) => type === name);

/**
 * The shape a pinned world's song 0 takes (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13): of the opener and the three
 * shapes, in the tables' order, the first that holds every one of `types`; failing that, the first that holds the
 * first of them, the type the world opens on. With none, the opener. A shape holds a drawn type in its sections, and a
 * connector type at a join of its kind (connectorTypeOf of two sections in a row).
 */
export function firstShapeFor(types: readonly SectionType[]): SongShape {
  const shapes = [OPENER, ...SHAPES];
  const holds = (shape: SongShape, type: SectionType) =>
    CONNECTOR_TYPES.includes(type)
      ? shape.sections.some((from, i) => i + 1 < shape.sections.length && connectorTypeOf(from, shape.sections[i + 1]) === type)
      : shape.sections.includes(type);
  return (
    shapes.find((shape) => types.every((type) => holds(shape, type))) ??
    shapes.find((shape) => holds(shape, types[0])) ??
    OPENER
  );
}

/** The pinned types of openingParts, in its order: the types song 0's shape is chosen for. */
export function openingOrder(pin: SongPin | null | undefined): SectionType[] {
  return openingParts(pin).filter((part): part is SectionType => part !== 'end' && part !== 'double');
}

/** A part of a pin a world can open on (THE_CATALOGUE §1.6): a pinned type, its ending, or its double. */
export type OpeningPart = SectionType | 'end' | 'double';

/** The parts a world tries to open on, in turn (THE_CATALOGUE §1.6): the pin's first part, then its pinned types, then
 *  its ending, then its double, each only when the form reads it. None without a pin. */
export function openingParts(pin: SongPin | null | undefined): OpeningPart[] {
  const over = pinnedRoll(pin);
  const parts: OpeningPart[] = [...pinnedWritten(pin).keys(), ...(over.ending ? ['end' as const] : []), ...(over.doubled ? ['double' as const] : [])];
  const first = parts.find((part) => part === pin?.opensOn);
  return first ? [first, ...parts.filter((part) => part !== first)] : parts;
}

/** Where in `sections` the part opens (THE_CATALOGUE §1.6): a type on its first section (a pinned connector type on
 *  the first connector it forces, CHORD_GRAMMAR §1.13), `end` on the section before the last, `double` on the doubled
 *  chorus; -1 where the song has none. */
export function openingAt(part: OpeningPart, sections: readonly SongSection[]): number {
  if (part === 'end') return sections.length - 2;
  if (part === 'double') return sections.findIndex((section) => section.doubled);
  return sections.findIndex((section) => section.type === part);
}

/** The written progressions a pin names that the form can read, by type, in the order the pin names them
 *  (CHORD_GRAMMAR §1.13): a section type, then a key and roles (`verse:A:I-ii7-V-I`). */
export function pinnedWritten(pin: SongPin | null | undefined): Map<SectionType, Written> {
  const pinned = new Map<SectionType, Written>();
  for (const [name, rest] of Object.entries(pin?.progressions ?? {})) {
    const type = sectionTypeOf(name);
    const written = parseWritten(rest);
    if (type && written) pinned.set(type, written);
  }
  return pinned;
}
