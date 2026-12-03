// ========================================
// THE SONG FORM (docs/specs/SONG_FORM.md)
// ========================================
// A world plays songs built from sections. Pure: what a world plays is worked out from its key, the measure, and the
// tempo and companies handed in. No store, no clock, no Tone, no GSAP; the memos only save redrawing.
import alea from 'alea';
import {
  GAP_SECONDS_MAX,
  GAP_SECONDS_MIN,
  HOLD_FAST_FROM_BPM,
  HOLD_SLOW_BELOW_BPM,
  LONG_PROGRESSION_OVER,
  PASSES_BRIDGE,
  PASSES_INTRO,
  PASSES_LONG,
  PASSES_SHORT,
  SETLIST_MAX,
  SETLIST_MIN,
} from '../constants';
import { OPENER, PROGRESSIONS, SHAPES } from '../data/songTables';
import type { Progression, SectionType, Song, SongShape } from '../types/song';

// ========================================
// THE HOLD, THE PASSES AND A SECTION'S BARS (§1.4)
// ========================================

/** Bars one chord lasts at `bpm` (§1.4): 1 under HOLD_SLOW_BELOW_BPM, 4 from HOLD_FAST_FROM_BPM, 2 between. */
export function holdFor(bpm: number): 1 | 2 | 4 {
  if (bpm < HOLD_SLOW_BELOW_BPM) return 1;
  return bpm < HOLD_FAST_FROM_BPM ? 2 : 4;
}

/**
 * The pass counts a section of `type` may draw on a progression of `chordCount` chords (§1.4's passes table). A verse
 * and a chorus draw from PASSES_LONG on a progression of more than LONG_PROGRESSION_OVER chords and PASSES_SHORT on a
 * shorter one; a bridge and an intro have one count each; an outro and the four small sections play once. A new list
 * each call.
 */
export function passChoices(type: SectionType, chordCount: number): number[] {
  switch (type) {
    case 'verse':
    case 'chorus':
      return chordCount > LONG_PROGRESSION_OVER ? [...PASSES_LONG] : [...PASSES_SHORT];
    case 'bridge':
      return [PASSES_BRIDGE];
    case 'intro':
      return [PASSES_INTRO];
    case 'outro':
    case 'verseIntro':
    case 'verseOutro':
    case 'chorusIntro':
    case 'chorusOutro':
      return [1];
  }
}

/** A section's bars (§1.4): its progression's chords times its hold times its passes. */
export function sectionBars(chordCount: number, hold: number, passes: number): number {
  return chordCount * hold * passes;
}

// ========================================
// THE SETLIST (§1.6)
// ========================================

/** The order a song draws its progressions in: one draw for each section type, used or not. */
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

/** An even pick from `list` on a draw from 0 to 1. */
const pick = <T>(list: readonly T[], draw: number): T => list[Math.min(list.length - 1, Math.floor(draw * list.length))];

/** A whole number from `min` to `max`, evenly, on a draw from 0 to 1. */
const wholeBetween = (min: number, max: number, draw: number): number =>
  Math.min(max, min + Math.floor(draw * (max - min + 1)));

/**
 * One song of `shape` from `rand` (§1.6). A fixed number of draws for a shape, whatever they are used for: one a
 * section type for its progression, one for the chorus's passes, one a section of the shape for its passes (a verse
 * reads its own, so each verse draws; the rest have one choice), and one for the gap.
 */
function drawSong(rand: () => number, shape: SongShape): Song {
  const progressionOf = new Map<SectionType, Progression>();
  for (const type of SECTION_TYPES) {
    const draw = rand();
    const tagged = PROGRESSIONS.filter((p) => p.sections.includes(type));
    if (tagged.length > 0) progressionOf.set(type, pick(tagged, draw));
  }
  const chorusDraw = rand();
  const sectionDraws = shape.sections.map(() => rand());
  const gapDraw = rand();

  const sections = shape.sections.map((type, i) => {
    const progression = progressionOf.get(type);
    if (!progression) throw new Error(`songForm: no progression is tagged for a ${type} (${shape.id})`);
    const choices = passChoices(type, progression.chords.length);
    const passes = pick(choices, type === 'chorus' ? chorusDraw : sectionDraws[i]);
    return { type, progressionId: progression.id, passes };
  });
  return { shapeId: shape.id, sections, gapSeconds: wholeBetween(GAP_SECONDS_MIN, GAP_SECONDS_MAX, gapDraw) };
}

/** Whether two songs are alike in every draw. */
function sameSong(a: Song, b: Song): boolean {
  return (
    a.shapeId === b.shapeId &&
    a.gapSeconds === b.gapSeconds &&
    a.sections.length === b.sections.length &&
    a.sections.every((s, i) => s.progressionId === b.sections[i].progressionId && s.passes === b.sections[i].passes)
  );
}

/** A world's opener and setlist, drawn whole on the first read of its key. */
interface Setlist {
  opener: Song;
  slots: Song[];
}

const setlistsByKey = new Map<string, Setlist>();

/**
 * The opener and the setlist of `worldKey` (§1.6). Three streams on the key: the setlist's (its size, then the shapes'
 * order, dealt round so every shape is in before one repeats), one a slot, and the opener's. A slot that comes out
 * alike in every draw to an earlier one draws again from its own stream. Memoised per key.
 */
function setlistOf(worldKey: string): Setlist {
  const memo = setlistsByKey.get(worldKey);
  if (memo) return memo;

  const rand = alea(`${worldKey}:song:setlist`);
  const size = wholeBetween(SETLIST_MIN, SETLIST_MAX, rand());
  const order = [...SHAPES];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = wholeBetween(0, i, rand());
    [order[i], order[j]] = [order[j], order[i]];
  }

  const slots: Song[] = [];
  for (let i = 0; i < size; i += 1) {
    const slotRand = alea(`${worldKey}:song:slot:${i}`);
    const shape = order[i % order.length];
    let song = drawSong(slotRand, shape);
    while (slots.some((earlier) => sameSong(earlier, song))) song = drawSong(slotRand, shape);
    slots.push(song);
  }
  const setlist = { opener: drawSong(alea(`${worldKey}:song:opener`), OPENER), slots };
  setlistsByKey.set(worldKey, setlist);
  return setlist;
}

/**
 * Song `songIndex` of the world `worldKey` (§1.6): its shape, a progression for each section type, each section's
 * passes and its gap in whole seconds. Song 0 is the opener; songs 1 and on take the setlist's 3 or 4 slots in turn,
 * round and round. The same key gives the same songs whichever is asked first. A copy, so the memo stays as drawn.
 */
export function songOf(worldKey: string, songIndex: number): Song {
  const { opener, slots } = setlistOf(worldKey);
  const song = songIndex < 1 ? opener : slots[(songIndex - 1) % slots.length];
  return { ...song, sections: song.sections.map((s) => ({ ...s })) };
}
