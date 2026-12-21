// ========================================
// THE CHORD SWEEP'S TALLIES (docs/specs/CHORD_GRAMMAR.md §1.15, §5.5)
// ========================================
// What the sweep counts over its worlds (chordSweep.ts's rows, chordSweepChecks.ts's faults). Pure.
import { SWEEP_BPM, type SweepSection, type SweepSong, type SweepWorld } from './chordSweep';
import { CHECKS, chordBeforeIn, heldOver, sweepChecks, type SweepCheck } from './chordSweepChecks';
import { pitchClass } from '../engine/harmonySystem';
import { holdFor, sectionBars } from '../engine/songForm';
import { holdsIn } from '../engine/tuneBars';
import { roleOf, type DialBand, type Quality } from '../data/chordRoles';
import { OPENER, SHAPES } from '../data/songTables';
import type { SectionType } from '../types/song';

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

/** The shapes in the tables' order; a shape not in the tables follows, in the order seen. */
const SHAPE_ORDER: readonly string[] = [OPENER.id, ...SHAPES.map((s) => s.id)];

/** Why a connector was written, in the order the tallies count them. */
export const CONNECTOR_KINDS = ['needed', 'breath', 'lifted', 'borrowed', 'pinned'] as const;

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

/** One section type's roles: the picks (a song's every distinct label of the type, each of its roles), and each role's
 *  picks and share of them, most picked first. */
export interface RoleTally {
  type: SectionType;
  picks: number;
  roles: { role: string; picks: number; share: number }[];
}

/** The connectors laid, every one heard, by why. */
export type ConnectorTally = { total: number } & Record<(typeof CONNECTOR_KINDS)[number], number>;

/** One shape's songs, in bars at the sweep's tempo: the least, the median (nearest rank) and the most. */
export interface LengthTally {
  shapeId: string;
  songs: number;
  bars: { least: number; median: number; most: number };
}

/** The failed checks, in all and by check. */
export type FaultTally = { total: number } & Record<SweepCheck, number>;

/** The chords by the order their front is laid in (CHORD_GRAMMAR §1.16, plan Task 36a): the recipe's own, root and
 *  fifth swapped, the upper slots (2 to 4) reordered, both. */
export interface OrderTally {
  recipe: number;
  swapped: number;
  reordered: number;
  both: number;
}

/** The back slots (Task 38a): every one counted, those a tune reserves (Task 9: neither kept nor picked, so left out of
 *  could and held), those whose note in the chord before the chord has among its own (so could keep it), and of those
 *  the ones that play it. */
export interface BackTally {
  slots: number;
  reserved: number;
  could: number;
  held: number;
}

/** The passing tones (Task 38b): the chords counted, those with a passing tone in their own row (a slot marked false),
 *  the passing tones, and the passing tones by their chord's quality (a quality with none left out). */
export interface PassingTally {
  chords: number;
  withPassing: number;
  tones: number;
  byQuality: Partial<Record<Quality, number>>;
}

/** The qualities in the table's order, the order the passing tally lists them in. */
export const QUALITY_ORDER: readonly Quality[] = ['major', 'major7', 'minor7', 'dominant7', 'dominant7b9', 'sus'];

/** What the sweep counts over its worlds (§1.15). */
export interface SweepTallies {
  worlds: number;
  songs: number;
  /** The tempo the lengths are read at. */
  bpm: number;
  /** By type, in the song form's order; a type no song plays is left out. */
  labels: TypeTally[];
  /** By type, in the song form's order. */
  roles: RoleTally[];
  connectors: ConnectorTally;
  /** The chorus's and the bridge's keys moved from the verse's and the chorus's, a song once for each type. */
  keyChanges: number;
  worldsWithNoKeyChange: number;
  /** The fallback walks and the unended outros, a song once for each type. */
  fallbacks: number;
  unended: number;
  /** By shape, in the tables' order. */
  lengths: LengthTally[];
  faults: FaultTally;
  /** Every section played, by its band (a section with none, a fixture's, uncounted). */
  bands: Record<DialBand, number>;
  /** Every chord of every section, by its slot order. */
  orders: OrderTally;
  /** Every chord's back slots, against the chord before it. */
  backs: BackTally;
  /** Every chord's passing tones. */
  passing: PassingTally;
}

/** The passing tones of `songs`, counted (PassingTally): each chord's own row's slots marked false, by its role's
 *  quality (a role the table lacks counted among the chords only). */
function passingTally(songs: readonly SweepSong[]): PassingTally {
  const passing: PassingTally = { chords: 0, withPassing: 0, tones: 0, byQuality: {} };
  for (const chord of songs.flatMap((song) => song.sections.flatMap((section) => section.chords))) {
    passing.chords += 1;
    const quality = roleOf(chord.role)?.quality;
    const tones = quality === undefined ? 0 : chord.tones.filter((tone) => tone === false).length;
    if (tones === 0 || quality === undefined) continue;
    passing.withPassing += 1;
    passing.tones += tones;
    passing.byQuality[quality] = (passing.byQuality[quality] ?? 0) + tones;
  }
  return passing;
}

/** The back slots of `songs`, counted (BackTally): each chord's against the chord it was led from (chordBeforeIn). */
function backTally(songs: readonly SweepSong[]): BackTally {
  const backs: BackTally = { slots: 0, reserved: 0, could: 0, held: 0 };
  for (const { sections } of songs) {
    sections.forEach((section, s) => {
      section.chords.forEach((chord, c) => {
        const behind = chordBeforeIn(sections, s, c);
        const own = chord.notes.slice(0, 5).map(pitchClass);
        for (const slot of [5, 6, 7]) {
          if (chord.notes[slot] === undefined) continue;
          backs.slots += 1;
          if (chord.reserved?.includes(slot)) {
            backs.reserved += 1;
            continue;
          }
          if (behind.notes[slot] === undefined || !own.includes(pitchClass(behind.notes[slot]))) continue;
          backs.could += 1;
          if (heldOver(chord, behind, slot)) backs.held += 1;
        }
      });
    });
  }
  return backs;
}

/** Which of OrderTally's kinds `order` is: slot 0 not the root is the swap; slots 2 to 4 not 2, 3, 4 the reorder. */
function orderKind(order: readonly number[]): keyof OrderTally {
  const swapped = order[0] !== 0;
  const reordered = order.slice(2).join() !== '2,3,4';
  if (swapped) return reordered ? 'both' : 'swapped';
  return reordered ? 'reordered' : 'recipe';
}

/** No label of a type in more than this share of the type's songs (spec §5.5). */
export const LABEL_SHARE_MAX = 0.05;
/** No role more than this share of its type's picks (spec §5.5). */
export const ROLE_SHARE_MAX = 0.4;

/** The sections of `song` a tally counts once: the first of each type and label (a returning chorus is one). */
function distinctSections(song: SweepSong): SweepSection[] {
  const seen = new Set<string>();
  return song.sections.filter((s) => {
    const key = `${s.type}\u0000${s.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** How many of `song`'s types moved their key (a chorus from the verse's, a bridge from the chorus's). */
const keyChangesIn = (song: SweepSong): number =>
  new Set(song.sections.filter((s) => s.keyFrom !== undefined && s.keyFrom !== s.written.key).map((s) => s.type)).size;

/** Where `id` sits in `order`; past the end when it is not there. */
const rank = (order: readonly string[], id: string): number => {
  const i = order.indexOf(id);
  return i === -1 ? order.length : i;
};

/** The least, the median (nearest rank) and the most of `values`, at least one. */
function spreadOf(values: readonly number[]): { least: number; median: number; most: number } {
  const sorted = [...values].sort((a, b) => a - b);
  return { least: sorted[0], median: sorted[Math.ceil(sorted.length / 2) - 1], most: sorted[sorted.length - 1] };
}

/** The tallies over `worlds`, the lengths at `bpm`. A song counts once for a type and once for a label, however many
 *  sections play them. */
export function sweepTallies(worlds: readonly SweepWorld[], bpm: number = SWEEP_BPM): SweepTallies {
  const songs = worlds.flatMap((world) => world.songs);
  const typeSongs = new Map<SectionType, number>();
  const labelSongs = new Map<SectionType, Map<string, number>>();
  const rolePicks = new Map<SectionType, Map<string, number>>();
  for (const song of songs) {
    for (const type of new Set(song.sections.map((s) => s.type)))
      typeSongs.set(type, (typeSongs.get(type) ?? 0) + 1);
    for (const section of distinctSections(song)) {
      const byLabel = labelSongs.get(section.type) ?? new Map<string, number>();
      byLabel.set(section.label, (byLabel.get(section.label) ?? 0) + 1);
      labelSongs.set(section.type, byLabel);
      const byRole = rolePicks.get(section.type) ?? new Map<string, number>();
      for (const role of section.written.roles) byRole.set(role, (byRole.get(role) ?? 0) + 1);
      rolePicks.set(section.type, byRole);
    }
  }
  const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const played = TYPE_ORDER.filter((type) => typeSongs.has(type));
  const labels = played.map((type) => {
    const of = typeSongs.get(type)!;
    const byLabel = [...labelSongs.get(type)!].map(([label, count]) => ({ label, songs: count, share: count / of }));
    byLabel.sort((a, b) => b.songs - a.songs || byName(a.label, b.label));
    return { type, songs: of, labels: byLabel };
  });
  const roles = played.map((type) => {
    const byRole = [...rolePicks.get(type)!];
    const picks = byRole.reduce((n, [, count]) => n + count, 0);
    const list = byRole.map(([role, count]) => ({ role, picks: count, share: count / picks }));
    list.sort((a, b) => b.picks - a.picks || byName(a.role, b.role));
    return { type, picks, roles: list };
  });

  const connectors: ConnectorTally = { total: 0, needed: 0, breath: 0, lifted: 0, borrowed: 0, pinned: 0 };
  for (const section of songs.flatMap((song) => song.sections)) {
    if (section.connector === undefined) continue;
    connectors.total += 1;
    connectors[section.connector] += 1;
  }
  const once = songs.flatMap(distinctSections);
  const hold = holdFor(bpm);
  const byShape = new Map<string, number[]>();
  for (const song of songs) {
    const bars = song.sections.reduce((n, s) => n + sectionBars(holdsIn(s), hold, s.passes), 0);
    byShape.set(song.shapeId, [...(byShape.get(song.shapeId) ?? []), bars]);
  }

  const faults = Object.fromEntries([['total', 0], ...CHECKS.map((check) => [check, 0])]) as FaultTally;
  for (const fault of songs.flatMap(sweepChecks)) {
    faults.total += 1;
    faults[fault.check] += 1;
  }
  const bands: Record<DialBand, number> = { low: 0, mid: 0, high: 0 };
  const orders: OrderTally = { recipe: 0, swapped: 0, reordered: 0, both: 0 };
  for (const section of songs.flatMap((song) => song.sections)) {
    if (section.band) bands[section.band] += 1;
    for (const chord of section.chords) orders[orderKind(chord.order)] += 1;
  }
  return {
    worlds: worlds.length,
    songs: songs.length,
    bpm,
    labels,
    roles,
    connectors,
    keyChanges: songs.reduce((n, song) => n + keyChangesIn(song), 0),
    worldsWithNoKeyChange: worlds.filter((world) => world.songs.every((song) => keyChangesIn(song) === 0)).length,
    fallbacks: once.filter((s) => s.fallback).length,
    unended: once.filter((s) => s.unended).length,
    lengths: [...byShape.keys()]
      .sort((a, b) => rank(SHAPE_ORDER, a) - rank(SHAPE_ORDER, b))
      .map((shapeId) => ({ shapeId, songs: byShape.get(shapeId)!.length, bars: spreadOf(byShape.get(shapeId)!) })),
    faults,
    bands,
    orders,
    backs: backTally(songs),
    passing: passingTally(songs),
  };
}
