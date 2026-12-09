// ========================================
// THE CHORD GRAMMAR'S TABLE (docs/specs/CHORD_GRAMMAR.md §1.3, §1.4, §4)
// ========================================
// Roles and keys only: no letter and no display text. A role is a chord named by its place in a key (`ii7`), so a
// written progression stores a key and roles and never a pitch (CLAUDE.md, Melody Logic). Every row is a first cut,
// Claude's (spec §7.1); the gates strike or add rows. Nothing here computes: chordWalk.ts reads the table.

/** The twelve keys, major, by tonic (spec §1.3): black keys as flats, so a name never holds `#`. */
export type KeyName = 'C' | 'Db' | 'D' | 'Eb' | 'E' | 'F' | 'Gb' | 'G' | 'Ab' | 'A' | 'Bb' | 'B';

/** A role's chord shape, which the recipe voices (spec §1.9). `dominant7b9` is III7's alone: Gate R3's strike (plan
 *  Task 31) gave back the flat nine it held "for now" at Gate R2. */
export type Quality = 'major' | 'major7' | 'minor7' | 'dominant7' | 'dominant7b9' | 'sus';

/** The dial's three bands (spec §1.6). Not `Band`: a theme's ranges (`getBand`, `SongBands`) already own that word. */
export type DialBand = 'low' | 'mid' | 'high';

/** The section types a walk is drawn for (spec §1.4's "Sections"); the four small types are connectors, which may use
 *  any role. */
export type DrawnType = 'intro' | 'verse' | 'chorus' | 'bridge' | 'outro';

/** One row of the roles table (spec §1.4). `degree` is semitones above the key's tonic. */
export interface Role {
  /** As written in the sheet: 'I', 'ii7', 'bVII'. */
  name: string;
  /** Semitones above the key's tonic, 0 to 11. */
  degree: number;
  quality: Quality;
  /** Distance from home: 0 home, 1 the key's own chords, 2 the edge, 3 away. The dial's band caps it (spec §1.6). */
  distance: 0 | 1 | 2 | 3;
  /** Where the role may be a walk's pick. */
  sections: readonly DrawnType[];
  /** The roles that can come next. */
  next: readonly string[];
  /** A song may end on it (spec §1.8's outro swap). */
  ends: boolean;
}

/** The twelve keys in rising order from C (spec §1.3). */
export const KEYS: readonly KeyName[] = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const ALL: readonly DrawnType[] = ['intro', 'verse', 'chorus', 'bridge', 'outro'];

/** The roles table (spec §1.4, first cut): fifteen roles, three to ten targets each. The chord in each comment is
 *  the role in C, for reading only. */
export const ROLES: readonly Role[] = [
  /** C */
  {
    name: 'I',
    degree: 0,
    quality: 'major',
    distance: 0,
    sections: ALL,
    next: ['ii7', 'iii7', 'IV', 'V', 'V7', 'bV7', 'vi7', 'bVII', 'Isus', 'VI'],
    ends: true,
  },
  /** C sus (F over C) */
  { name: 'Isus', degree: 0, quality: 'sus', distance: 0, sections: ALL, next: ['I', 'IV', 'V', 'ii7', 'bVII'], ends: true },
  /** Dm7 */
  {
    name: 'ii7',
    degree: 2,
    quality: 'minor7',
    distance: 1,
    sections: ALL,
    next: ['V', 'V7', 'bV7', 'IV', 'I', 'iii7', 'bVII'],
    ends: false,
  },
  /** Em7 */
  {
    name: 'iii7',
    degree: 4,
    quality: 'minor7',
    distance: 2,
    sections: ['verse', 'bridge'],
    next: ['vi7', 'IV', 'ii7'],
    ends: false,
  },
  /** F */
  {
    name: 'IV',
    degree: 5,
    quality: 'major',
    distance: 1,
    sections: ALL,
    next: ['I', 'V', 'V7', 'bV7', 'ii7', 'vi7', 'bVII', 'Isus'],
    ends: true,
  },
  /** G */
  {
    name: 'V',
    degree: 7,
    quality: 'major',
    distance: 1,
    sections: ALL,
    next: ['I', 'vi7', 'IV', 'Isus', 'bVI'],
    ends: false,
  },
  /** G7 */
  { name: 'V7', degree: 7, quality: 'dominant7', distance: 1, sections: ALL, next: ['I', 'vi7', 'bVI'], ends: false },
  /** G♭7, the tritone substitution for G7 */
  { name: 'bV7', degree: 6, quality: 'dominant7', distance: 1, sections: ALL, next: ['I', 'vi7', 'bVI'], ends: false },
  /** Am7 */
  {
    name: 'vi7',
    degree: 9,
    quality: 'minor7',
    distance: 1,
    sections: ALL,
    next: ['IV', 'ii7', 'V', 'bVII', 'iii7', 'I', 'II7', 'III7'],
    ends: true,
  },
  /** B♭ */
  {
    name: 'bVII',
    degree: 10,
    quality: 'major',
    distance: 2,
    sections: ['chorus', 'bridge', 'intro'],
    next: ['IV', 'I', 'bVI', 'bIII', 'V'],
    ends: false,
  },
  /** A♭ maj7 */
  {
    name: 'bVI',
    degree: 8,
    quality: 'major7',
    distance: 3,
    sections: ['chorus', 'bridge'],
    next: ['bVII', 'V', 'bIII', 'IV'],
    ends: false,
  },
  /** E♭ */
  {
    name: 'bIII',
    degree: 3,
    quality: 'major',
    distance: 3,
    sections: ['bridge', 'verse'],
    next: ['bVII', 'bVI', 'IV', 'I'],
    ends: false,
  },
  /** A */
  {
    name: 'VI',
    degree: 9,
    quality: 'major',
    distance: 3,
    sections: ['verse', 'bridge'],
    next: ['ii7', 'IV', 'bVII', 'II7', 'III7'],
    ends: false,
  },
  /** D7 */
  {
    name: 'II7',
    degree: 2,
    quality: 'dominant7',
    distance: 2,
    sections: ['bridge', 'chorus'],
    next: ['V', 'V7', 'bV7', 'IV'],
    ends: false,
  },
  /** E7b9, the secondary dominant of vi7, with its flat nine (Gate R3) */
  {
    name: 'III7',
    degree: 4,
    quality: 'dominant7b9',
    distance: 3,
    sections: ['verse', 'chorus', 'bridge'],
    next: ['IV', 'ii7', 'bVII', 'vi7'],
    ends: true,
  },
];

/** A move's written bridge notes (spec §1.11, first cuts): degrees of the key, as written (`#4`), keyed `from>to`. */
export const BRIDGE_NOTES: Readonly<Record<`${string}>${string}`, readonly string[]>> = {
  'IV>V': ['#4'],
  'V>vi7': ['#5'],
  'I>ii7': ['#1'],
};

const BY_NAME: ReadonlyMap<string, Role> = new Map(ROLES.map((r) => [r.name, r]));

/** The row named `name`, or undefined for a name the table lacks (read by value, so `constructor` is not a role). */
export function roleOf(name: string): Role | undefined {
  return BY_NAME.get(name);
}
