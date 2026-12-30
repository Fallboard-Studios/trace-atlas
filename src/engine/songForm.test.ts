import alea from 'alea';
import { describe, expect, it, vi } from 'vitest';

import {
  castGroups,
  castOf,
  chordAt,
  chordInSection,
  entranceOf,
  endingPasses,
  forecast,
  gapBars,
  heldSection,
  holdFor,
  laySongAt,
  openingPlace,
  openSong,
  passChoices,
  pinFaults,
  runEnd,
  sectionBars,
  songGroups,
  songOf,
  songPlace,
  spellOf,
  stepSong,
  type CastRobot,
  type SongEnv,
} from './songForm';
import { worldKeyOf } from '../utils/worldKey';
import { placeName, sectionMapsOf, songMapOf, type MapSection } from './songMap';
import { breathOf, concrete, connectorOf, connectorTypeOf, fifthsBetween, labelOf, parseWritten, sharesChord } from './chordWalk';
import { pitchClass, slotOrder, voiceChord, type BackDraws } from './harmonySystem';
import { borrowGroups, endingGroups, groupsOutOn, layGroups, outOn, songShareOn } from './sectionGroups';
import { sectionOf as sectionFrom } from './songWalks';
import { castingOf, laySingers, sectionNeeds, sectionTune, songStyles, songTunes, songWrittenByType, type TuneType } from './songSingers';
import { TUNE_STYLES } from '../data/tuneStyles';
import { bandOf, dialOf } from './songDial';
import { CLASSIC } from '../data/bands/classic';
import { resolveBands, songBandsOf } from '../data/bands/resolveBands';
import type { SongBands } from '../data/bands/bandKeys';
import { CAST_ROWS, OPENER, SHAPES } from '../data/songTables';
import { KEYS, roleOf, type DialBand } from '../data/chordRoles';
import {
  BACK_KEPT_ODDS,
  DOUBLE_CHORUS_ODDS,
  ENDING_ODDS,
  GAP_BARS_MIN,
  GAP_SECONDS,
  INTRO_VARIANT_ODDS,
  OUTRO_VARIANT_ODDS,
  SETLIST_MAX,
  SETLIST_MIN,
  SLOT_ORDER_ODDS,
} from '../constants';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import type {
  CastRole,
  LaidGroup,
  LaidSection,
  SectionType,
  Song,
  SongPin,
  SongSection,
  SongShape,
  SongState,
  TuneCandidate,
  BuiltChord,
  Written,
} from '../types/song';

// The song form (docs/specs/SONG_FORM.md). Pure: a world's key and the measure, the tempo and the companies handed in.

// ========================================
// THE HOLD, THE PASSES AND A SECTION'S BARS (§1.4)
// ========================================

/** Seconds a bar lasts: four beats. */
const barSeconds = (bpm: number) => 240 / bpm;

describe('holdFor (spec §1.4, the hold table)', () => {
  // [tempo, hold, seconds one chord lasts], as §1.4's table has them (thresholds 80 and 160, Gate A, 2026-12-03).
  const TABLE: [number, 1 | 2 | 4, number][] = [
    [20, 1, 12],
    [25, 1, 9.6],
    [40, 1, 6],
    [79, 1, 3.0],
    [80, 2, 6],
    [120, 2, 4],
    [159, 2, 3.0],
    [160, 4, 6],
    [200, 4, 4.8],
  ];

  it.each(TABLE)('at %i BPM a chord holds %i bar(s) and lasts %f s', (bpm, hold, seconds) => {
    expect(holdFor(bpm)).toBe(hold);
    expect(holdFor(bpm) * barSeconds(bpm)).toBeCloseTo(seconds, 1);
  });

  it('changes on the thresholds, not either side of them: 79.99 is 1, 80 is 2, 159.99 is 2, 160 is 4', () => {
    expect(holdFor(79.99)).toBe(1);
    expect(holdFor(80)).toBe(2);
    expect(holdFor(159.99)).toBe(2);
    expect(holdFor(160)).toBe(4);
  });

  it('from 40 BPM up a chord lasts 3 to 6 seconds, at every whole tempo to 200', () => {
    for (let bpm = 40; bpm <= 200; bpm += 1) {
      const seconds = holdFor(bpm) * barSeconds(bpm);
      expect(seconds, `${bpm} BPM`).toBeGreaterThanOrEqual(3);
      expect(seconds, `${bpm} BPM`).toBeLessThanOrEqual(6);
    }
  });
});

describe('passChoices (spec §1.4, the passes table)', () => {
  it.each(['verse', 'chorus'] as const)('a %s may draw 2 or 3 passes on a progression of more than four chords', (type) => {
    expect(passChoices(type, 5)).toEqual([2, 3]);
    expect(passChoices(type, 6)).toEqual([2, 3]);
  });

  it.each(['verse', 'chorus'] as const)('a %s may draw 3 or 4 passes on a progression of four chords or fewer', (type) => {
    expect(passChoices(type, 4)).toEqual([3, 4]);
    expect(passChoices(type, 2)).toEqual([3, 4]);
    expect(passChoices(type, 1)).toEqual([3, 4]);
  });

  it.each([
    ['bridge', 2],
    ['intro', 2],
    ['outro', 1],
    ['verseIntro', 1],
    ['verseOutro', 1],
    ['chorusIntro', 1],
    ['chorusOutro', 1],
  ] as const)('a %s has %i pass(es), whatever its length', (type, passes) => {
    for (const chords of [2, 4, 5]) expect(passChoices(type, chords)).toEqual([passes]);
  });

  it('hands back a list the caller cannot use to change the next answer', () => {
    const first = passChoices('verse', 5) as number[];
    try {
      first.push(9);
      first[0] = 9;
    } catch {
      // A frozen list is fine too.
    }
    expect(passChoices('verse', 5)).toEqual([2, 3]);
  });
});

describe('sectionBars (spec §1.4)', () => {
  it('is its chords times its hold times its passes', () => {
    expect(sectionBars(4, 1, 3)).toBe(12);
    expect(sectionBars(5, 2, 2)).toBe(20);
    expect(sectionBars(2, 4, 1)).toBe(8);
    expect(sectionBars(3, 2, 2)).toBe(12);
  });

  // §1.4's second table on the chord grammar's walks (docs/specs/CHORD_GRAMMAR.md §1.5, §1.8): each section type's
  // chords (chords x passes) over the chord counts its walk can draw. An intro plays its own walk of 3 or 4 or its
  // chorus's of 4 to 8; an outro its own of 4 or the section before's of 4 to 8; a connector 2 to 4 (§1.7).
  it.each([
    ['intro', [3, 4, 5, 6, 7, 8], [6, 8, 10, 12, 14, 16]],
    ['verse', [4, 5, 6, 7, 8], [10, 12, 14, 15, 16, 18, 21, 24]],
    ['chorus', [4, 5, 6, 7, 8], [10, 12, 14, 15, 16, 18, 21, 24]],
    ['bridge', [4], [8]],
    ['outro', [4, 5, 6, 7, 8], [4, 5, 6, 7, 8]],
    ['verseIntro', [2, 3, 4], [2, 3, 4]],
    ['verseOutro', [2, 3, 4], [2, 3, 4]],
    ['chorusIntro', [2, 3, 4], [2, 3, 4]],
    ['chorusOutro', [2, 3, 4], [2, 3, 4]],
  ] as const)('a %s on walks of %j chords plays %j chords', (type: SectionType, walks, chordCounts) => {
    const counts = new Set<number>();
    for (const chords of walks) for (const passes of passChoices(type, chords)) counts.add(sectionBars(chords, 1, passes));
    expect([...counts].sort((a, b) => a - b)).toEqual(chordCounts);
  });
});

// ========================================
// THE BREAK (docs/specs/THE_CATALOGUE.md §1.7)
// ========================================

/** §1.7's table: [tempo, the break's bars]. Five seconds in whole bars, two at the least. */
const BREAK_TABLE: [number, number][] = [
  [20, 2],
  [48, 2],
  [60, 2],
  [71, 2],
  [72, 2],
  [100, 2],
  [120, 3],
  [160, 3],
  [200, 4],
];

describe('gapBars (THE_CATALOGUE §1.7, the break)', () => {
  it.each(BREAK_TABLE)('at %i BPM the break is %i bars', (bpm, bars) => {
    expect(gapBars(bpm)).toBe(bars);
  });

  it('is five seconds rounded to whole bars from 72 BPM up, and two bars under it', () => {
    for (let bpm = 20; bpm <= 200; bpm += 1) {
      const fiveSeconds = Math.round((5 * bpm) / 240);
      expect(gapBars(bpm), `${bpm} BPM`).toBe(bpm < 72 ? 2 : fiveSeconds);
    }
  });

  it('is two bars far under the slider floor, and grows past its top', () => {
    expect(gapBars(1)).toBe(2);
    expect(gapBars(5)).toBe(2);
    expect(gapBars(300)).toBe(6);
  });
});

// ========================================
// THE SETLIST (§1.6)
// ========================================

const WORLD_KEYS = SIM_SEED_COORDS.map(worldKeyOf);

/** A setlist's size read from songOf alone: the s in 3 or 4 for which the slots repeat every s songs. Reads nothing
 *  else of the module, so a wrong size fails here rather than hiding in a helper. */
function setlistSizeOf(key: string): number {
  const repeatsEvery = (s: number) =>
    Array.from({ length: s }, (_, i) => i + 1).every((n) => JSON.stringify(songOf(key, n)) === JSON.stringify(songOf(key, n + s)));
  const size = [SETLIST_MIN, SETLIST_MAX].find(repeatsEvery);
  if (size === undefined) throw new Error(`${key}: the slots repeat every ${SETLIST_MIN} or ${SETLIST_MAX} songs`);
  return size;
}

/** A setlist's slots: songs 1 to its size. */
const slotsOf = (key: string): Song[] => Array.from({ length: setlistSizeOf(key) }, (_, i) => songOf(key, i + 1));

/** Every song of a key a test reads: the opener and the setlist's slots. */
const songsOf = (key: string): Song[] => [songOf(key, 0), ...slotsOf(key)];

/** A song's drawn sections, in order: every section that is not a connector (CHORD_GRAMMAR §1.7). */
const drawnOf = (song: Song): SongSection[] => song.sections.filter((s) => !s.connector);

// The chord grammar, Task 13 (docs/specs/CHORD_GRAMMAR.md §1.3, §1.5): a section carries its written progression and
// its chords, one a role, walked from the world's key.
describe('songOf on keyed walks (CHORD_GRAMMAR Task 13)', () => {
  it('gives every section of Kryndara s opener a written progression in one of the keys, its roles the table s, and a chord a role', () => {
    const opener = songOf('12:68', 0);
    expect(opener.sections.length).toBeGreaterThan(0);
    for (const section of opener.sections) {
      expect(KEYS, section.type).toContain(section.written.key);
      expect(section.written.roles.length, section.type).toBeGreaterThan(0);
      for (const role of section.written.roles) expect(roleOf(role), `${section.type} ${role}`).toBeDefined();
      expect(section.chords.map((c) => c.role), section.type).toEqual(section.written.roles);
    }
  });
});

// The chord grammar, Task 26 (docs/specs/CHORD_GRAMMAR.md §1.8, §1.9): every chord built by the voicing recipe.

/** The colours a section's chords are voiced with (§1.6, §1.8, §1.9): one on an intro that plays the chorus's
 *  progression (plainer, whatever the dial says); else its band's, one in the low band and two in the high, and in the
 *  mid band the one or two its type drew (read off the section: the bands' describe holds a type's to one a song). */
const coloursOf = (section: SongSection): 1 | 2 => {
  if (section.type === 'intro' && section.variant === 'chorus') return 1;
  if (section.band === 'low') return 1;
  if (section.band === 'high') return 2;
  return section.colours;
};

/** The key chord `c` of `section` is read in: a connector that switches reads its first `at` in the leaving key. */
const keyOfChord = (section: SongSection, c: number) =>
  section.switched && c < section.switched.at ? section.switched.from : section.written.key;

/** The role chord `c` of section `i` of `song` moves from: the role before it in the section, round from the last for
 *  a drawn section (its cycle), the section before's last for a connector's first. */
function roleBefore(song: Song, i: number, c: number): string {
  const { roles } = song.sections[i].written;
  if (c > 0) return roles[c - 1];
  if (!song.sections[i].connector) return roles[roles.length - 1];
  const before = song.sections[i - 1].written.roles;
  return before[before.length - 1];
}

/** The reserve a built chord was laid from (THE_PITCH_WALK §1.6): its reserved slots' pitch classes, in slot order. The
 *  chord's `reserved` names the slots (voiceChord), so the notes there are read back. */
function reserveOf(chord: BuiltChord): number[] {
  return (chord.reserved ?? []).map((slot) => pitchClass(chord.notes[slot]));
}

/** The chord chord `c` of section `i` of `song` is led from (CHORD_GRAMMAR §1.9, Task 34): the chord before it in the
 *  section, round from the last for a drawn section (its cycle), the section before's last for a connector's first. */
function chordBefore(song: Song, i: number, c: number): BuiltChord {
  const { chords } = song.sections[i];
  if (c > 0) return chords[c - 1];
  if (!song.sections[i].connector) return chords[chords.length - 1];
  const before = song.sections[i - 1].chords;
  return before[before.length - 1];
}

/** A chord's back slots, slots 5 to 7, as one string. */
const backOf = (chord: Pick<BuiltChord, 'notes'>) => chord.notes.slice(5).join(' ');

describe('every chord through the recipe (CHORD_GRAMMAR Task 26)', () => {
  it('voices every chord of every section of world 12:68 s opener as voiceChord gives its role in its key at its colours, led from the chord before', () => {
    const opener = songOf('12:68', 0);
    opener.sections.forEach((section, i) => {
      const backs = backsOf('12:68', 0, opener, i);
      section.chords.forEach((chord, c) => {
        const { from: _from, ...voiced } = chord;
        // In the chord's own slot order (Task 36a) and on its back draws (Task 38a): their describes check them.
        expect(voiced, `#${i} ${section.type} chord ${c}`).toEqual(
          voiceChord(section.written.roles[c], keyOfChord(section, c), coloursOf(section), ledFrom('12:68', 0, opener, i, c), chord.order, backs[c], reserveOf(chord)),
        );
      });
    });
    // Not vacuous: the opener lays a connector between two sections.
    expect(opener.sections.some((s) => s.connector)).toBe(true);
  });

  // Task 5 (THE_PITCH_WALK §1.6): a connector takes no reserve; its chords never carry `reserved`, in any grid song.
  it('lays no reserved slot in any connector of any grid song (THE_PITCH_WALK §1.6, Task 5)', () => {
    let connectors = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song) => {
        song.sections.forEach((section) => {
          if (!section.connector) return;
          connectors += 1;
          section.chords.forEach((chord) => expect(chord).not.toHaveProperty('reserved'));
        });
      });
    }
    expect(connectors).toBeGreaterThan(0);
  });

  // Task 34 (CHORD_GRAMMAR §1.9): the back slots lead from the chord before, each section's first chord from its own
  // last (the cycle) and each connector's first from the chord it leaves; kept and picked on their draws since Task
  // 38a; recomputed here and compared.
  it('voices every chord of every grid song the same way, led from the chord before, each named by its move, never a transposed row', () => {
    const seen = { chords: 0, plainer: 0, switched: 0, connectors: 0, cycled: 0, ledIn: 0 };
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          if (coloursOf(section) === 1) seen.plainer += 1;
          if (section.switched) seen.switched += 1;
          if (section.connector) seen.connectors += 1;
          const backs = backsOf(key, n, song, i);
          section.chords.forEach((chord, c) => {
            const where = `${key} song ${n} #${i} ${section.type} chord ${c}`;
            const { from, ...voiced } = chord;
            const role = section.written.roles[c];
            const before = ledFrom(key, n, song, i, c);
            expect(voiced, where).toEqual(voiceChord(role, keyOfChord(section, c), coloursOf(section), before, chord.order, backs[c], reserveOf(chord)));
            expect(from, where).toBe(`${roleBefore(song, i, c)} → ${role}`);
            seen.chords += 1;
          });
          // The lead reaches the first chord: a note kept where the chord it is led from moves it off its plain voicing.
          const plain = voiceChord(section.written.roles[0], keyOfChord(section, 0), coloursOf(section), undefined, undefined, backs[0], reserveOf(section.chords[0]));
          if (backOf(section.chords[0]) !== backOf(plain)) seen[section.connector ? 'ledIn' : 'cycled'] += 1;
        });
      });
    }
    // Every case met: intros borrowed from the chorus, connectors, connectors that switch key part way, and first
    // chords the lead moves, of sections (round the cycle) and of connectors (from the chord they leave).
    expect(seen.plainer).toBeGreaterThan(0);
    expect(seen.connectors).toBeGreaterThan(0);
    expect(seen.switched).toBeGreaterThan(0);
    expect(seen.chords).toBeGreaterThan(1000);
    expect(seen.cycled).toBeGreaterThan(100);
    expect(seen.ledIn).toBeGreaterThan(10);
  });

  // Pinned at Task 23 on the walk slice's one band; re-pinned at Task 33, each section in its own band, and at Task 40,
  // the bV7 strike: I, ii7, IV and II7 each lost a target, so a walk through them draws other roles after them, and
  // the joins those walks need moved with them. Song 0's chorus is I bVII I bVII; a needed connector joins it to its
  // verse, and the verse goes to the last chorus direct; song 1's verse and chorus keep their keys, a key apart; song
  // 2's chorus goes to its bridge, one step off, with no connector between; song 3 joins its chorus to its verse direct
  // and still breathes into its ending chorus.
  it('keeps world 12:68 s keys and roles as the bands lay them (its setlist pinned at Task 23, re-pinned at Tasks 33 and 40)', () => {
    const labels = (n: number) => songOf('12:68', n).sections.map((s) => labelOf(s.type, s.written, s.switched));
    expect(labels(0)).toEqual([
      'intro in D · bVII V IV I',
      'chorusIntro in D · V Isus',
      'chorus in D · I bVII I bVII',
      'chorusOutro in D · IV ii7',
      'verse in D · iii7 vi7 I iii7 ii7',
      'chorus in D · I bVII I bVII',
      'outro in D · I bVII I vi7',
    ]);
    expect(labels(1)).toEqual([
      'intro in D · V IV vi7 V vi7',
      'verseIntro in G · I IV',
      'verse in G · ii7 IV Isus ii7 IV Isus',
      'verseOutro G→D · bVII V',
      'chorus in D · V IV vi7 V vi7',
      'verse in G · ii7 IV Isus ii7 IV Isus',
      'verseOutro G→D · bVII bVI',
      'chorus in D · V IV vi7 V vi7',
      'outro in D · V I IV Isus',
    ]);
    expect(labels(2)).toEqual([
      'intro in B · IV Isus I',
      'verseIntro in B · vi7 I',
      'verse in B · iii7 IV V I',
      'verseOutro in B · V Isus',
      'chorus in B · I ii7 V7 vi7',
      'bridge in E · vi7 iii7 ii7 IV',
      'chorus in B · I ii7 V7 vi7',
      'chorus in B · I ii7 V7 vi7',
    ]);
    expect(labels(3)).toEqual([
      'verse in F · I V Isus ii7 IV',
      'chorus in F · V vi7 III7 ii7 IV bVII',
      'verse in F · I V Isus ii7 IV',
      'verseOutro in F · I vi7',
      'chorus in F · V vi7 III7 ii7 IV bVII',
    ]);
  });
});

// Task 34 (CHORD_GRAMMAR §1.9): a section's chords are led one from the next and its first from its last, so a pass
// flows into the next. The first leads from a last that was itself led from it, so the cycle is gone round again until
// the first chord comes back as it went in; one that never does plays its first chord as a chord with no predecessor.
// Since Task 38a a back slot is led by keeping the chord before's note on its draw, the rest picked; since Task 38b the
// picks reach a passing tone before root, fifth and third, and a passing tone is never kept.
describe('a section s back slots led round its cycle (CHORD_GRAMMAR §1.9, Tasks 34, 38a and 38b)', () => {
  const LOW = { dial: 10, band: 'low' as DialBand };
  const backs = (section: SongSection) => section.chords.map(backOf);
  /** Every chord's back draws alike: `draws`, once a role. */
  const each = (roles: readonly string[], draws: BackDraws) => roles.map(() => draws);

  it('goes round again until the first chord comes back as it went in: I V in C at one colour plays D C F, then A C F', () => {
    // Slot 5 never keeps; 6 and 7 keep where they can; each pick its group's first. With no chord before the I is D F C
    // (F a passing tone, B a second rub passed over); the V from it keeps nothing (F and C are none of G major's own)
    // and picks A, then its passing tones C and F, the key's (C rubs B, F rubs nothing; Task 38c): A C F; the I from
    // that keeps C and picks D and its passing tone F (never kept): D C F. Round again the V from D C F keeps nothing
    // and picks A C F once more, and the I from it D C F: settled.
    const draws: BackDraws = [[0.9, 0], [0, 0], [0, 0]];
    const roles = ['I', 'V'];
    const section = sectionFrom('verse', { written: { key: 'C', roles }, backDraws: each(roles, draws) }, 2, LOW);
    expect(section.colours).toBe(1);
    expect(backs(section)).toEqual(['D C F', 'A C F']);
    expect(backOf(voiceChord('I', 'C', 1, undefined, undefined, draws))).toBe('D F C');
    expect(backOf(voiceChord('I', 'C', 1, section.chords[1], undefined, draws))).toBe('D C F');
  });

  it('plays a cycle that never comes back with its first chord voiced as with no chord before: I V bVII IV in C at one colour', () => {
    // Every slot keeps where it can and each pick is its group's last. Round the cycle the I goes G C D, C D G, C G D and
    // C D G again: it never comes back as it went in. So the I is voiced as with no chord before, the rest led from it,
    // and the cycle's lead breaks at the top.
    const draws: BackDraws = [[0, 0.99], [0, 0.99], [0, 0.99]];
    const roles = ['I', 'V', 'bVII', 'IV'];
    const section = sectionFrom('verse', { written: { key: 'C', roles }, backDraws: each(roles, draws) }, 2, LOW);
    expect(backs(section)).toEqual(['D B E', 'D B A', 'D C A', 'G C A']);
    expect(backOf(voiceChord('I', 'C', 1, undefined, undefined, draws))).toBe('D B E');
    expect(backOf(voiceChord('I', 'C', 1, section.chords[3], undefined, draws))).toBe('G C D');
  });

  it('keeps a one-chord section on its own notes, its colour first, then a passing tone', () => {
    // Bm7 at one colour: its colour A; C#, a passing tone that rubs D; G#, a second rub, passed over for the root.
    const roles = ['ii7'];
    expect(backs(sectionFrom('verse', { written: { key: 'A', roles } }, 1, LOW))).toEqual(['A C# B']);
    expect(backs(sectionFrom('verse', { written: { key: 'A', roles }, backDraws: each(roles, [[0, 0], [0, 0], [0, 0]]) }, 1, LOW))).toEqual(['A C# B']);
  });
});

// Task 5 (CHORD_GRAMMAR §1.6, THE_PITCH_WALK §1.6): sectionOf takes each chord's reserve by its place in the
// progression, and chordsOf keeps the reserved slots fixed in every round of the cycle.
describe('a section s reserves reach its chords by place (THE_PITCH_WALK §1.6, Task 5)', () => {
  const LOW = { dial: 10, band: 'low' as DialBand };
  /** Every chord's back draws alike: `draws`, once a role. */
  const each = (roles: readonly string[], draws: BackDraws) => roles.map(() => draws);

  it('lays the I its reserved B in slot 5, and the V takes none', () => {
    const written = { key: 'C' as const, roles: ['I', 'V'] };
    const section = sectionFrom('verse', { written }, 2, LOW, [[11], []]);
    expect(section.chords[0].reserved).toEqual([5]);
    expect(backOf(section.chords[0]).split(' ')[0]).toBe('B');
    expect(section.chords[1].reserved).toBeUndefined();
  });

  it('a section with no reserves, absent or empty, is deep-equal to the section with none passed', () => {
    const roles = ['I', 'V'];
    const plain = sectionFrom('verse', { written: { key: 'C', roles } }, 2, LOW);
    expect(sectionFrom('verse', { written: { key: 'C', roles } }, 2, LOW, [[], []])).toEqual(plain);
  });

  it('a reserve on the V alone leaves the I settling as today, led from the V it leads to', () => {
    // The cycle of the I V fixture above at one colour, its draws the same; the V alone reserves F, key C's degree 4 (a
    // passing tone the V's back slots may play, not one of G major's notes).
    const draws: BackDraws = [[0.9, 0], [0, 0], [0, 0]];
    const roles = ['I', 'V'];
    const written = { key: 'C' as const, roles };
    const section = sectionFrom('verse', { written, backDraws: each(roles, draws) }, 2, LOW, [[], [5]]);
    expect(section.chords[0].reserved).toBeUndefined();
    expect(section.chords[1].reserved).toEqual([5]);
    expect(backOf(section.chords[1]).split(' ')[0]).toBe('F');
    expect(section.chords[0].notes).toEqual(voiceChord('I', 'C', 1, section.chords[1], undefined, draws).notes);
  });

  it('a cycle that never settles falls back to its first, voiced with no chord before, reserve laid', () => {
    // The fixture above that never comes back as it went in: the I, reserving B, is still voiced as with no chord before.
    const draws: BackDraws = [[0, 0.99], [0, 0.99], [0, 0.99]];
    const roles = ['I', 'V', 'bVII', 'IV'];
    const written = { key: 'C' as const, roles };
    const section = sectionFrom('verse', { written, backDraws: each(roles, draws) }, 2, LOW, [[11], [], [], []]);
    expect(section.chords[0].reserved).toEqual([5]);
    expect(section.chords[0].notes).toEqual(voiceChord('I', 'C', 1, undefined, undefined, draws, [11]).notes);
  });
});

// The slot order (CHORD_GRAMMAR §1.16; the plan's Task 36a, Crawford 2026-12-09): each chord's front laid in an order
// its song draws, one draw pair a chord on a stream of its own, `<world>:song:<place>:order:<type>`; slots 2 to 4, when
// they reorder, keep the most of the chord before's notes where it had them.

/** Where a section of `song` takes its order draws: its own type's stream; a copy its source's (the chorus's for an
 *  intro that plays the chorus's and for the ending chorus, the section before's for an outro that plays it); a
 *  connector its join's, `<from>-<to>`. */
function orderSourceOf(song: Song, i: number): string {
  const section = song.sections[i];
  if (section.connector) return `${song.sections[i - 1].type}-${song.sections[i + 1].type}`;
  if (section.variant === 'chorus') return 'chorus';
  if (section.variant === 'before') {
    const drawnBefore = song.sections.slice(0, i).filter((s) => !s.connector);
    return drawnBefore[drawnBefore.length - 1].type;
  }
  return section.type;
}

/** The draw pairs on the order stream `source` of song `n` of `key`, `count` of them. */
function orderDrawsOf(key: string, n: number, source: string, count: number): [number, number][] {
  const rand = alea(`${key}:song:${placeName(songPlace(key, n))}:order:${source}`);
  return Array.from({ length: count }, () => [rand(), rand()]);
}

/** The five orders of slots 2 to 4 other than the recipe's. */
const UPPER_ORDERS = ['2,4,3', '3,2,4', '3,4,2', '4,2,3', '4,3,2'];

/** How many of `before`'s slots 2 to 4 `chord` plays the same pitch in. */
const keptOf = (chord: Pick<BuiltChord, 'notes'>, before: Pick<BuiltChord, 'notes'>) =>
  [2, 3, 4].filter((slot) => pitchClass(chord.notes[slot]) === pitchClass(before.notes[slot])).length;

/** Whether `chord`'s root and fifth are swapped, and whether its slots 2 to 4 are reordered. */
const swappedOf = (chord: BuiltChord) => chord.order[0] === 1;
const reorderedOf = (chord: BuiltChord) => chord.order.slice(2).join() !== '2,3,4';

describe('the slot order (CHORD_GRAMMAR §1.16, Task 36a)', () => {
  it('lays every chord s front as its recipe s in the order on the chord, root and fifth in the first two slots: over the grid', () => {
    const faults: string[] = [];
    let chords = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          section.chords.forEach((chord, c) => {
            chords += 1;
            const where = `${key} song ${n} #${i} ${section.type} chord ${c}: ${chord.notes.join(' ')} on ${chord.order}`;
            const recipe = voiceChord(chord.role, keyOfChord(section, c), coloursOf(section)).notes;
            if ([...chord.order].sort().join() !== '0,1,2,3,4') faults.push(`${where}: not an order of 0 to 4`);
            else if (chord.order[0] > 1) faults.push(`${where}: root and fifth not in the first two slots`);
            else if (chord.notes.slice(0, 5).join() !== chord.order.map((slot) => recipe[slot]).join()) faults.push(`${where}: not the recipe s front in its order`);
          });
        });
      });
    }
    expect(faults).toEqual([]);
    expect(chords).toBeGreaterThan(1000);
  });

  it('swaps root and fifth at SLOT_ORDER_ODDS.rootFifth and reorders slots 2 to 4 at SLOT_ORDER_ODDS.upper, each within 0.03: each draw counted once a song', () => {
    let drawn = 0;
    let swapped = 0;
    let reordered = 0;
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        const seen = new Set<string>();
        song.sections.forEach((section, i) => {
          const source = orderSourceOf(song, i);
          if (seen.has(source)) return;
          seen.add(source);
          for (const chord of section.chords) {
            drawn += 1;
            if (swappedOf(chord)) swapped += 1;
            if (reorderedOf(chord)) reordered += 1;
          }
        });
      }
    }
    expect(drawn).toBeGreaterThan(5000);
    expect(Math.abs(swapped / drawn - SLOT_ORDER_ODDS.rootFifth)).toBeLessThanOrEqual(0.03);
    expect(Math.abs(reordered / drawn - SLOT_ORDER_ODDS.upper)).toBeLessThanOrEqual(0.03);
  });

  it('draws each chord s order on its section s order stream, one pair a chord, and picks it from the chord before: every grid chord', () => {
    const faults: string[] = [];
    const sources = new Set<string>();
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          const source = orderSourceOf(song, i);
          sources.add(section.connector ? 'join' : section.variant ? `${section.type} as ${source}` : section.ending ? 'ending' : section.type);
          const draws = orderDrawsOf(key, n, source, section.chords.length);
          section.chords.forEach((chord, c) => {
            const expected = slotOrder(chord.role, keyOfChord(section, c), coloursOf(section), draws[c], SLOT_ORDER_ODDS, ledFrom(key, n, song, i, c));
            if (chord.order.join() !== expected.join()) faults.push(`${key} song ${n} #${i} ${section.type} chord ${c}: ${chord.order} not ${expected}`);
          });
        });
      });
    }
    expect(faults).toEqual([]);
    // Every kind of section met: drawn types, copies of the chorus and of the section before, endings and joins.
    for (const kind of ['verse', 'chorus', 'bridge', 'intro', 'outro', 'intro as chorus', 'ending', 'join']) expect([...sources]).toContain(kind);
    expect([...sources].some((s) => s.startsWith('outro as '))).toBe(true);
  });

  it('keeps, wherever slots 2 to 4 reorder, as many of the chord before s notes in place as any other order could', () => {
    let reordered = 0;
    let keeping = 0;
    const faults: string[] = [];
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          section.chords.forEach((chord, c) => {
            // A first chord voiced as with no chord before (a cycle that never settles) keeps nothing in place.
            const before = ledFrom(key, n, song, i, c);
            if (!reorderedOf(chord) || !before) return;
            reordered += 1;
            const kept = keptOf(chord, before);
            const could = UPPER_ORDERS.map((upper) => {
              const order = [...chord.order.slice(0, 2), ...upper.split(',').map(Number)];
              return keptOf(voiceChord(chord.role, keyOfChord(section, c), coloursOf(section), undefined, order), before);
            });
            if (kept < Math.max(...could)) faults.push(`${key} song ${n} #${i} ${section.type} chord ${c}: keeps ${kept}, not ${Math.max(...could)}`);
            if (kept > 0) keeping += 1;
          });
        });
      });
    }
    expect(faults).toEqual([]);
    // Not vacuous: most reorders hold a note the chord before held in the same slot.
    expect(reordered).toBeGreaterThan(1000);
    expect(keeping / reordered).toBeGreaterThan(0.5);
  });

  it('plays a section s orders wherever its song plays its draws: every chorus at the same colours alike, and each copy swapping and reordering where its source does', () => {
    const met = { sameColours: 0, copies: 0, joins: 0 };
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        const bySource = new Map<string, number>();
        song.sections.forEach((section, i) => {
          const source = orderSourceOf(song, i);
          const j = bySource.get(source);
          if (j === undefined) return void bySource.set(source, i);
          const first = song.sections[j];
          const where = `${key} song ${n} #${i} ${section.type} as ${source}`;
          expect(section.chords.map(swappedOf), where).toEqual(first.chords.slice(0, section.chords.length).map(swappedOf));
          expect(section.chords.map(reorderedOf), where).toEqual(first.chords.slice(0, section.chords.length).map(reorderedOf));
          if (section.connector) met.joins += 1;
          else if (section.type !== first.type || section.variant || section.ending) met.copies += 1;
          // A connector is led from the chord it leaves, which another of its join may voice otherwise.
          const sameLead = !section.connector || chordBefore(song, i, 0).notes.join() === chordBefore(song, j, 0).notes.join();
          if (sameLead && coloursOf(section) === coloursOf(first) && labelOf(section.type, section.written) === labelOf(first.type, first.written)) {
            met.sameColours += 1;
            expect(section.chords.map((chord) => chord.order), where).toEqual(first.chords.map((chord) => chord.order));
          }
        });
      });
    }
    expect(met.sameColours).toBeGreaterThan(100);
    expect(met.copies).toBeGreaterThan(100);
    expect(met.joins).toBeGreaterThan(10);
  });

  // A fresh copy of the module on the odds mocked to 0, unmocked after: every chord in the recipe's order, and the
  // songs otherwise as the real odds lay them (the order streams are their own, so no other draw moves).
  it('lays every chord in the recipe s order on odds of 0, and the same songs otherwise', async () => {
    vi.resetModules();
    vi.doMock('../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../constants')>()),
      SLOT_ORDER_ODDS: { rootFifth: 0, upper: 0 },
    }));
    try {
      const plain = await import('./songForm');
      const withoutChords = (song: Song) => song.sections.map(({ chords: _chords, ...rest }) => rest);
      let swapped = 0;
      for (const key of WORLD_KEYS.slice(0, 20)) {
        for (let n = 0; n <= 4; n += 1) {
          const real = songOf(key, n);
          const flat = plain.songOf(key, n);
          expect(withoutChords(flat), `${key} song ${n}`).toEqual(withoutChords(real));
          for (const section of flat.sections) {
            for (const chord of section.chords) expect(chord.order, `${key} song ${n} ${section.type}`).toEqual([0, 1, 2, 3, 4]);
          }
          swapped += real.sections.flatMap((s) => s.chords).filter(swappedOf).length;
        }
      }
      // Not vacuous: the real odds swap some.
      expect(swapped).toBeGreaterThan(0);
    } finally {
      vi.doUnmock('../constants');
      vi.resetModules();
    }
  });
});

// The back slots kept and picked (CHORD_GRAMMAR §1.9; the plan's Task 38a, Crawford 2026-12-09): slots 5 to 7 for
// colour, each keeping the chord before's note on a draw and the rest picked colours first, no note twice; the draws
// three pairs a chord, a keep and a pick a slot, on a stream of their own, `<world>:song:<place>:back:<source>`, its
// source as the slot order's.

/** The draw pairs on the back stream `source` of song `n` of `key`: three a chord, `count` chords. */
function backDrawsOf(key: string, n: number, source: string, count: number): BackDraws[] {
  const rand = alea(`${key}:song:${placeName(songPlace(key, n))}:back:${source}`);
  return Array.from({ length: count }, () => [[rand(), rand()], [rand(), rand()], [rand(), rand()]]);
}

/** The back draws of section `i` of song `n` of `key`, one set a chord, on its order source's back stream. */
const backsOf = (key: string, n: number, song: Song, i: number): BackDraws[] =>
  backDrawsOf(key, n, orderSourceOf(song, i), song.sections[i].chords.length);

/** The chord chord `c` of section `i` of song `n` of `key` was voiced from (Tasks 34 and 38a): chordBefore, but none for
 *  the first chord of a drawn section whose cycle never settles, voiced as with no chord before. Read off the song:
 *  that first chord, led from the last on its own draws, plays otherwise than it does. */
function ledFrom(key: string, n: number, song: Song, i: number, c: number): BuiltChord | undefined {
  const before = chordBefore(song, i, c);
  const section = song.sections[i];
  if (c > 0 || section.connector) return before;
  const [first] = section.chords;
  const count = section.chords.length;
  const source = orderSourceOf(song, i);
  const order = slotOrder(first.role, keyOfChord(section, 0), coloursOf(section), orderDrawsOf(key, n, source, count)[0], SLOT_ORDER_ODDS, before);
  const led = voiceChord(first.role, keyOfChord(section, 0), coloursOf(section), before, order, backDrawsOf(key, n, source, count)[0], reserveOf(first));
  return led.notes.join(' ') === first.notes.join(' ') ? before : undefined;
}

describe('the back slots kept and picked (CHORD_GRAMMAR §1.9, Task 38a)', () => {
  it('holds no note twice in any chord s back slots: every grid chord', () => {
    const faults: string[] = [];
    let chords = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          section.chords.forEach((chord, c) => {
            chords += 1;
            if (new Set(chord.notes.slice(5).map(pitchClass)).size !== 3) faults.push(`${key} song ${n} #${i} ${section.type} chord ${c}: ${chord.notes.join(' ')}`);
          });
        });
      });
    }
    expect(faults).toEqual([]);
    expect(chords).toBeGreaterThan(5000);
  });

  it('draws each chord s back slots on its section s back stream, three pairs a chord, kept from the chord before: every grid chord', () => {
    const faults: string[] = [];
    let plain = 0;
    let firsts = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          const draws = backsOf(key, n, song, i);
          if (!section.connector) firsts += 1;
          section.chords.forEach((chord, c) => {
            // A cycle that never settles plays its first chord as with no chord before (Task 34's rule, kept).
            const before = ledFrom(key, n, song, i, c);
            if (!before) plain += 1;
            const voiced = voiceChord(chord.role, keyOfChord(section, c), coloursOf(section), before, chord.order, draws[c], reserveOf(chord));
            if (chord.notes.join(' ') !== voiced.notes.join(' ')) faults.push(`${key} song ${n} #${i} ${section.type} chord ${c}: ${chord.notes.join(' ')}, not ${voiced.notes.join(' ')}`);
          });
        });
      });
    }
    expect(faults).toEqual([]);
    // Some cycles never settle; nearly all do (about one drawn section in a hundred at Task 38a).
    expect(plain).toBeGreaterThan(0);
    expect(plain / firsts).toBeLessThan(0.03);
  });

  it('keeps the chord before s note where the new chord has it about half the time, more where a pick lands on it too: over the grid', () => {
    let could = 0;
    let held = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song) => {
        song.sections.forEach((section, i) => {
          section.chords.forEach((chord, c) => {
            const before = chordBefore(song, i, c);
            const own = chord.notes.slice(0, 5).map(pitchClass);
            for (const slot of [5, 6, 7]) {
              // A reserved slot holds its tune's note, not a keep (THE_PITCH_WALK §1.6): counted among the unreserved.
              if (chord.reserved?.includes(slot)) continue;
              const pc = pitchClass(before.notes[slot]);
              if (!own.includes(pc)) continue;
              could += 1;
              if (pitchClass(chord.notes[slot]) === pc) held += 1;
            }
          });
        });
      });
    }
    expect(could).toBeGreaterThan(10000);
    expect(held / could).toBeGreaterThanOrEqual(BACK_KEPT_ODDS);
    expect(held / could).toBeLessThan(BACK_KEPT_ODDS + 0.25);
  });
});

describe('songOf (spec §1.6, the setlist)', () => {
  it('gives the same songs for a key whichever is asked first (two fresh copies of the module)', async () => {
    vi.resetModules();
    const forward = await import('./songForm');
    vi.resetModules();
    const backward = await import('./songForm');
    for (const key of WORLD_KEYS.slice(0, 12)) {
      const ahead = Array.from({ length: 10 }, (_, n) => forward.songOf(key, n));
      const behind = Array.from({ length: 10 }, (_, n) => backward.songOf(key, 9 - n)).reverse();
      expect(behind, key).toEqual(ahead);
    }
  });

  it('plays the opener as song 0, and never as a slot', () => {
    for (const key of WORLD_KEYS) {
      expect(songOf(key, 0).shapeId, key).toBe(OPENER.id);
      for (const slot of slotsOf(key)) expect(slot.shapeId, key).not.toBe(OPENER.id);
    }
  });

  it('cycles the setlist from song 1: songOf(k, n) equals songOf(k, n + size) for n from 1 to 3 laps', () => {
    for (const key of WORLD_KEYS) {
      const size = setlistSizeOf(key);
      for (let n = 1; n <= 3 * size; n += 1) expect(songOf(key, n + size), `${key} song ${n}`).toEqual(songOf(key, n));
    }
  });

  it('has 3 or 4 slots, and both sizes occur on the grid', () => {
    const sizes = new Set(WORLD_KEYS.map(setlistSizeOf));
    expect([...sizes].sort()).toEqual([SETLIST_MIN, SETLIST_MAX]);
  });

  it('deals the shapes round: every shape is in a setlist before one repeats', () => {
    for (const key of WORLD_KEYS) {
      const shapeIds = slotsOf(key).map((s) => s.shapeId);
      const firstLap = shapeIds.slice(0, SHAPES.length);
      expect(new Set(firstLap).size, key).toBe(SHAPES.length);
      for (const id of shapeIds) expect(SHAPES.map((s) => s.id), key).toContain(id);
    }
  });

  it('deals the shapes in an order the world draws: each shape opens some setlist on the grid', () => {
    const openers = new Set(WORLD_KEYS.map((key) => songOf(key, 1).shapeId));
    expect(openers.size).toBe(SHAPES.length);
  });

  it('never has two songs of a setlist alike in every draw', () => {
    for (const key of WORLD_KEYS) {
      const slots = slotsOf(key).map((s) => JSON.stringify(s));
      expect(new Set(slots).size, key).toBe(slots.length);
    }
  });

  // A setlist of four deals one shape twice, and a slot that draws alike to an earlier one draws again. A match is
  // about one in 350 of those, too rare for the grid to hold one, so this reads 5,000 more keys. Each key builds a whole
  // setlist, tunes included (THE_PITCH_WALK §1.6): about 34 s alone, so the limit leaves room for a full run's load,
  // which about doubles it (raised from 60 s, Checkpoint A of docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md). A thousand
  // keys a test, not all in one: that came near the 60 s a worker may go without yielding (vitest.setup.ts, backlog 108).
  it.each([0, 1000, 2000, 3000, 4000])('never has two songs of a setlist alike, over 5,000 keys beyond the grid: the thousand from %i', (from) => {
    for (let i = from; i < from + 1000; i += 1) {
      const key = `setlist-probe:${i}`;
      const slots = slotsOf(key).map((s) => JSON.stringify(s));
      expect(new Set(slots).size, key).toBe(slots.length);
    }
  }, 120_000);

  // Tables that allow one song of a shape: a setlist of four deals that shape every slot, every walk is one written
  // progression in one key, and every slot matches the first. A fresh copy of the module on a mocked walk, tables and
  // constants, unmocked after.
  it('throws, naming the slot and the shape, when the tables allow too few songs to fill a setlist', async () => {
    vi.resetModules();
    vi.doMock('../data/songTables', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../data/songTables')>()),
      OPENER: { id: 'opener', sections: ['outro'] },
      SHAPES: [{ id: 'only', sections: ['outro'] }],
    }));
    vi.doMock('./chordWalk', async (importOriginal) => ({
      ...(await importOriginal<typeof import('./chordWalk')>()),
      walkOf: () => ({ key: 'C', roles: ['ii7', 'V', 'I'] }),
    }));
    vi.doMock('../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../constants')>()),
      SETLIST_MIN: 4,
      SETLIST_MAX: 4,
    }));
    try {
      const narrow = await import('./songForm');
      expect(() => narrow.songOf('narrow', 1)).toThrow(/slot 1 of narrow matched an earlier song \d+ times; the tables allow too few only songs/);
    } finally {
      vi.doUnmock('../data/songTables');
      vi.doUnmock('./chordWalk');
      vi.doUnmock('../constants');
      vi.resetModules();
    }
  });

  it('lays each song out on its shape: its drawn sections are the shape s, in order, an ending chorus in the outro s place', () => {
    const shapes = new Map([OPENER, ...SHAPES].map((s) => [s.id, s.sections]));
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        expect(drawnOf(song).map((s) => (s.ending ? 'outro' : s.type)), key).toEqual(shapes.get(song.shapeId));
      }
    }
  });

  // A connector's roles are searched over the whole table, tags aside, and its chords led from the join (the joins'
  // describe holds them): this reads the drawn sections.
  it('keeps one written progression for a section type in a song, its roles tagged for that type, and its chords built from it', () => {
    for (const key of WORLD_KEYS) {
      for (const [n, song] of songsOf(key).entries()) {
        const byType = new Map<SectionType, string>();
        const drawn = drawnOf(song);
        for (const section of drawn) {
          const where = `${key} ${song.shapeId} ${section.type}`;
          const label = labelOf(section.type, section.written);
          expect(byType.get(section.type) ?? label, where).toBe(label);
          byType.set(section.type, label);
          // An intro that plays its chorus holds the chorus's roles, tagged for a chorus; an outro that plays the
          // section before it holds that section's, tagged for its type, but for a last role swapped to end it (§1.8).
          const before = drawn[drawn.indexOf(section) - 1]?.type;
          const tagged = section.variant === 'chorus' ? ['chorus'] : section.variant === 'before' ? [before, section.type] : [section.type];
          for (const role of section.written.roles) {
            expect(roleOf(role)!.sections.some((type) => tagged.includes(type)), `${where} ${role}`).toBe(true);
          }
          expect(section.chords.map((c) => c.role), where).toEqual(section.written.roles);
          const backs = backsOf(key, n, song, song.sections.indexOf(section));
          section.chords.forEach((chord, i) => expect(chord, `${where} chord ${i}`).toEqual(builtFrom(section.written, i, coloursOf(section), ordersOf(section), backs, reservesOf(section))));
        }
      }
    }
  });

  it('draws each section passes from its own choices, every chorus of a song the same, two verses one apart at most', () => {
    // The ending chorus takes its passes from its length (THE_CATALOGUE §1.10), not from a draw; a doubled chorus twice
    // the draw's (§1.9).
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        for (const section of song.sections) {
          const chords = section.chords.length;
          if (section.ending) expect(section.passes, `${key} ending`).toBe(endingPasses(section.ending, chords));
          else if (section.doubled) expect(passChoices(section.type, chords), `${key} doubled`).toContain(section.passes / 2);
          else expect(passChoices(section.type, chords), `${key} ${section.type}`).toContain(section.passes);
        }
        const choruses = song.sections.filter((s) => s.type === 'chorus' && !s.ending && !s.doubled).map((s) => s.passes);
        expect(new Set(choruses).size, `${key} ${song.shapeId} choruses`).toBeLessThanOrEqual(1);
        const verses = song.sections.filter((s) => s.type === 'verse').map((s) => s.passes);
        if (verses.length > 1) expect(Math.max(...verses) - Math.min(...verses), `${key} verses`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('draws the verses each on its own: two verses of one song differ somewhere on the grid', () => {
    const differ = WORLD_KEYS.some((key) =>
      songsOf(key).some((song) => new Set(song.sections.filter((s) => s.type === 'verse').map((s) => s.passes)).size > 1),
    );
    expect(differ).toBe(true);
  });

  it('draws every chord count a verse and a chorus may walk, and every pass count they may draw, somewhere on the grid', () => {
    const counts = new Map<SectionType, Set<number>>([
      ['verse', new Set()],
      ['chorus', new Set()],
    ]);
    const passes = new Map<SectionType, Set<number>>([
      ['verse', new Set()],
      ['chorus', new Set()],
    ]);
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        for (const s of song.sections) {
          counts.get(s.type)?.add(s.chords.length);
          // The passes a draw picks: not an ending chorus's or a doubled chorus's (THE_CATALOGUE §1.9, §1.10).
          if (!s.ending && !s.doubled) passes.get(s.type)?.add(s.passes);
        }
      }
    }
    // What the walk allows: 4 to 6 chords (WALK_CHORDS, Gate R2), and the choices on those counts (2, 3 and 4).
    for (const type of ['verse', 'chorus'] as const) {
      const walks = [4, 5, 6];
      expect([...counts.get(type)!].sort(), type).toEqual(walks);
      const allowed = new Set(walks.flatMap((chords) => passChoices(type, chords)));
      expect([...passes.get(type)!].sort(), type).toEqual([...allowed].sort());
    }
  });

  it('hands back a copy: changing a song leaves the next read unchanged', () => {
    const key = WORLD_KEYS[0];
    const before = JSON.stringify(songOf(key, 1));
    const song = songOf(key, 1);
    song.sections[0].passes = 99;
    expect(JSON.stringify(songOf(key, 1))).toBe(before);
  });
});

// ========================================
// THE WALKS (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7, §1.8, §1.12; the plan's Task 13)
// ========================================

/** The nine section types, from the cast table (one row a type). */
const ALL_TYPES = Object.keys(CAST_ROWS) as SectionType[];

/** Chord `i` of `written` as a section voices it (CHORD_GRAMMAR §1.9, Task 26): the recipe's at `colours`, in the slot
 *  orders `orders` (Task 36a; the recipe's own where none) and on the back draws `backs` (Task 38a; none, nothing kept),
 *  named by the move from the role before it in the section, the first from the last. */
const builtFrom = (
  written: Written,
  i: number,
  colours: 1 | 2 = 2,
  orders?: readonly (readonly number[])[],
  backs?: readonly BackDraws[],
  reserves?: readonly (readonly number[])[],
): BuiltChord => {
  const { roles } = written;
  return { ...playedOf(written, colours, orders, backs, reserves)[i], from: `${roles[(i + roles.length - 1) % roles.length]} → ${roles[i]}` };
};

/** The slot orders of a section's chords (Task 36a), for builtFrom. */
const ordersOf = (section: SongSection) => section.chords.map((chord) => chord.order);

/** The reserves of a section's chords (THE_PITCH_WALK §1.6), for builtFrom: each chord's reserved pitch classes. */
const reservesOf = (section: SongSection) => section.chords.map(reserveOf);

/** What section `i` of song `n` of `key` needs of its chords (THE_PITCH_WALK §1.6): sectionNeeds on the song's own tunes
 *  (songTunes), the expectation the built reserves are checked against. Read off the tunes, never off the chords. */
function needsOf(key: string, n: number, song: Song, i: number): number[][] {
  const section = song.sections[i];
  const tunes = songTunes(key, songPlace(key, n), song);
  const writtenByType = songWrittenByType(song);
  const before = song.sections.slice(0, i).reverse().find((s) => !s.connector)?.type;
  const beforeType = (['verse', 'chorus', 'bridge'] as const).find((type) => type === before);
  return sectionNeeds(section, tunes, writtenByType, songStyles(song), beforeType) ?? section.chords.map(() => []);
}

/** Passes played to hear a section's voicing settle: a back slot that settles does so within five rounds. */
const PASSES_TO_SETTLE = 12;
const played = new Map<string, Omit<BuiltChord, 'from'>[]>();

/** A section's chords as the recipe voices `written` at `colours` (CHORD_GRAMMAR §1.9, Task 34), each in its slot order
 *  from `orders` (Task 36a: no order moves a back slot) on its back draws from `backs` (Task 38a), read by playing it:
 *  pass after pass from a first chord with none before it, each chord led from the one before, until a pass plays as
 *  the one before it did. A cycle that never stops moving is heard as its first pass. */
function playedOf(
  written: Written,
  colours: 1 | 2,
  orders?: readonly (readonly number[])[],
  backs?: readonly BackDraws[],
  reserves?: readonly (readonly number[])[],
): Omit<BuiltChord, 'from'>[] {
  const id = `${written.key} ${written.roles.join(' ')} ${colours} ${orders?.join(';') ?? ''} ${backs?.flat(2).join(',') ?? ''} ${reserves?.join(';') ?? ''}`;
  const known = played.get(id);
  if (known) return known;
  const { key, roles } = written;
  const n = roles.length;
  const heard: Omit<BuiltChord, 'from'>[] = [];
  for (let k = 0; k < n * PASSES_TO_SETTLE; k += 1) {
    heard.push(voiceChord(roles[k % n], key, colours, heard[k - 1], orders?.[k % n], backs?.[k % n], reserves?.[k % n]));
  }
  const last = heard.slice(-n);
  const stopped = JSON.stringify(last) === JSON.stringify(heard.slice(-2 * n, -n));
  played.set(id, stopped ? last : heard.slice(0, n));
  return played.get(id)!;
}

/** Every song of the grid that plays a section of `type`, with its key and its first such section. */
const withType = (type: SectionType) =>
  WORLD_KEYS.flatMap((key) => songsOf(key).flatMap((song) => {
    const section = song.sections.find((s) => s.type === type && !s.ending);
    return section ? [{ key, song, section }] : [];
  }));

/** The first section of `type` in `song`. */
const sectionOf = (song: Song, type: SectionType): SongSection | undefined => song.sections.find((s) => s.type === type);

describe('the walks (CHORD_GRAMMAR §1.5, §1.7, §1.8, Task 13)', () => {
  it('takes the verse s key from its own stream: an even pick of the twelve on the stream s first draw', () => {
    for (const key of WORLD_KEYS.slice(0, 30)) {
      songsOf(key).forEach((song, n) => {
        const place = songPlace(key, n);
        const draw = alea(`${key}:song:${placeName(place)}:walk:verse`)();
        expect(sectionOf(song, 'verse')!.written.key, `${key} song ${n}`).toBe(KEYS[Math.floor(draw * KEYS.length)]);
      });
    }
  });

  it('spreads the verse s key over the twelve: every key somewhere on the grid, none in over a quarter of the songs', () => {
    const verses = withType('verse');
    const byKey = new Map<string, number>();
    for (const { section } of verses) byKey.set(section.written.key, (byKey.get(section.written.key) ?? 0) + 1);
    expect([...byKey.keys()].sort()).toEqual([...KEYS].sort());
    for (const [key, count] of byKey) expect(count / verses.length, key).toBeLessThanOrEqual(0.25);
  });

  it('moves the chorus s key from the verse s, the bridge s from the chorus s: kept, or within three fifths and sharing a chord', () => {
    let moved = 0;
    let kept = 0;
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        const pairs: [SectionType, SectionType][] = [['verse', 'chorus'], ['chorus', 'bridge']];
        for (const [from, to] of pairs) {
          const a = sectionOf(song, from)?.written.key;
          const b = sectionOf(song, to)?.written.key;
          if (!a || !b) continue;
          if (a === b) kept += 1;
          else {
            moved += 1;
            expect(fifthsBetween(a, b), `${key} ${from} ${a} → ${to} ${b}`).toBeLessThanOrEqual(3);
            expect(sharesChord(a, b), `${key} ${from} ${a} → ${to} ${b}`).toBe(true);
          }
        }
      }
    }
    // Kept more often than not (KEY_KEPT_ODDS, 2 in 3), and moved somewhere.
    expect(moved).toBeGreaterThan(0);
    expect(kept / (kept + moved)).toBeGreaterThan(0.55);
    expect(kept / (kept + moved)).toBeLessThan(0.78);
  });

  it('plays a two-verses song in no key but its verse s and its chorus s', () => {
    let seen = 0;
    for (const key of WORLD_KEYS) {
      for (const song of slotsOf(key).filter((s) => s.shapeId === 'two-verses')) {
        seen += 1;
        const keys = new Set([sectionOf(song, 'verse')!.written.key, sectionOf(song, 'chorus')!.written.key]);
        for (const section of song.sections) expect(keys.has(section.written.key), `${key} ${section.type}`).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('gives the verse, the chorus and the bridge of every song roles of their own, key aside', () => {
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        const played = (['verse', 'chorus', 'bridge'] as const).flatMap((type) => sectionOf(song, type)?.written.roles.join(' ') ?? []);
        expect(new Set(played).size, `${key} ${song.shapeId}: ${played.join(' | ')}`).toBe(played.length);
      }
    }
  });

  it('plays the chorus s written progression in about 3 intros of 4, and else a walk of 3 or 4 in the key of the section after it', () => {
    const intros = withType('intro');
    let variants = 0;
    for (const { key, song, section } of intros) {
      const where = `${key} ${song.shapeId}`;
      const chorus = sectionOf(song, 'chorus')!;
      if (section.variant === 'chorus') {
        variants += 1;
        expect(section.written, where).toEqual(chorus.written);
      } else {
        expect(section.variant, where).toBeUndefined();
        expect([3, 4], where).toContain(section.written.roles.length);
        const after = song.sections[song.sections.indexOf(section) + 1];
        expect(section.written.key, where).toBe(after.written.key);
      }
    }
    expect(intros.length).toBeGreaterThan(300);
    expect(Math.abs(variants / intros.length - INTRO_VARIANT_ODDS)).toBeLessThanOrEqual(0.1);
  });

  it('ends every outro on a role that ends: the section before s written ended about 3 times in 4, else a walk of 4 in its key', () => {
    const outros = withType('outro');
    let variants = 0;
    for (const { key, song, section } of outros) {
      const where = `${key} ${song.shapeId} ${section.written.roles.join(' ')}`;
      const drawn = drawnOf(song);
      const before = drawn[drawn.indexOf(section) - 1];
      // None on the grid is left unended (a role before with none of I, vi7, IV and Isus next).
      expect(section.unended, where).toBeUndefined();
      expect(roleOf(section.written.roles[section.written.roles.length - 1])!.ends, where).toBe(true);
      expect(section.written.key, where).toBe(before.written.key);
      if (section.variant === 'before') {
        variants += 1;
        expect(section.written.roles.slice(0, -1), where).toEqual(before.written.roles.slice(0, -1));
      } else {
        expect(section.written.roles, where).toHaveLength(4);
      }
    }
    expect(outros.length).toBeGreaterThan(150);
    expect(Math.abs(variants / outros.length - OUTRO_VARIANT_ODDS)).toBeLessThanOrEqual(0.1);
  });

  it('keeps an outro that already ends as written, and swaps one that does not for the first of I, vi7, IV and Isus its role before moves to', () => {
    let swapped = 0;
    for (const { key, song, section } of withType('outro').filter(({ section }) => section.variant === 'before')) {
      const drawn = drawnOf(song);
      const before = drawn[drawn.indexOf(section) - 1].written.roles;
      const last = before[before.length - 1];
      const want = roleOf(last)!.ends
        ? last
        : ['I', 'vi7', 'IV', 'Isus'].find((name) => roleOf(before[before.length - 2])!.next.includes(name));
      expect(section.written.roles[section.written.roles.length - 1], `${key} ${before.join(' ')}`).toBe(want);
      if (want !== last) swapped += 1;
    }
    expect(swapped).toBeGreaterThan(0);
  });

  it('builds every drawn section s chords from its written progression, every chord the same each time the song comes round', () => {
    for (const key of WORLD_KEYS.slice(0, 40)) {
      const size = setlistSizeOf(key);
      for (let n = 1; n <= size; n += 1) {
        const again = songOf(key, n + size);
        songOf(key, n).sections.forEach((section, i) => {
          expect(again.sections[i].chords, `${key} song ${n} #${i}`).toEqual(section.chords);
          if (section.connector) return;
          const backs = backDrawsOf(key, n, orderSourceOf(songOf(key, n), i), section.chords.length);
          expect(section.chords, `${key} song ${n} #${i}`).toEqual(
            section.written.roles.map((_, c) => builtFrom(section.written, c, coloursOf(section), ordersOf(section), backs, reservesOf(section))),
          );
        });
      }
    }
  });

  // A song's passes, ending and doubled chorus come from its slot's own stream (spec §1.6), never from a walk's: read
  // here from the slot's stream by hand, so a walk drawn from it (a chorus redrawn for matching its verse) fails.
  it('picks every section s passes, the ending and the doubled chorus from the song s own stream, whatever its walks drew', () => {
    let checked = 0;
    for (const key of WORLD_KEYS) {
      slotsOf(key).forEach((song, i) => {
        const shape = SHAPES.find((s) => s.id === song.shapeId)!;
        const rand = alea(`${key}:song:slot:${i}`);
        const chorusDraw = rand();
        const draws = shape.sections.map(() => rand());
        const [endingDraw, doubledDraw] = [rand(), rand()];
        const [outro, thin] = ENDING_ODDS;
        const ending = endingDraw < outro ? 'outro' : endingDraw < outro + thin ? 'thin' : 'fade';
        // A slot redrawn for matching an earlier song reads on past these: none on the grid.
        expect(song.ending, `${key} slot ${i}`).toBe(ending);
        drawnOf(song).forEach((section, s) => {
          if (section.ending) return;
          const choices = passChoices(section.type, section.chords.length);
          const draw = section.type === 'chorus' ? chorusDraw : draws[s];
          const passes = choices[Math.min(choices.length - 1, Math.floor(draw * choices.length))];
          expect(section.passes, `${key} slot ${i} #${s}`).toBe(section.doubled ? 2 * passes : passes);
          checked += 1;
        });
        const canDouble = ending === 'outro' && shape.sections.filter((t) => t === 'chorus').length >= 2;
        expect(song.sections.some((s) => s.doubled), `${key} slot ${i}`).toBe(canDouble && doubledDraw < DOUBLE_CHORUS_ODDS);
      });
    }
    expect(checked).toBeGreaterThan(1500);
  });

  // Two songs are alike only when every section's label matches as well as the shape, the ending and the passes
  // (CHORD_GRAMMAR §1.12): here every walk is one progression, in the key the song gives it, so the slots of one shape
  // and one ending differ by their verses' keys alone, and none is redrawn.
  it('holds two songs alike only when their labels match: the same roles in other keys are other songs', async () => {
    vi.resetModules();
    vi.doMock('../data/songTables', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../data/songTables')>()),
      OPENER: { id: 'opener', sections: ['outro'] },
      SHAPES: [{ id: 'only', sections: ['outro'] }],
    }));
    vi.doMock('./chordWalk', async (importOriginal) => ({
      ...(await importOriginal<typeof import('./chordWalk')>()),
      walkOf: (_type: SectionType, key: string) => ({ key, roles: ['ii7', 'V', 'I'] }),
    }));
    vi.doMock('../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../constants')>()),
      SETLIST_MIN: 4,
      SETLIST_MAX: 4,
    }));
    try {
      const keyed = await import('./songForm');
      /** A world's four slots, or none where two of them match and the setlist throws. */
      const read = (k: string): Song[] | undefined => {
        try {
          return [1, 2, 3, 4].map((n) => keyed.songOf(k, n));
        } catch {
          return undefined;
        }
      };
      const setlists = WORLD_KEYS.map(read);
      // A world whose four outros fall in four keys holds four songs; one whose outros share a key cannot.
      const whole = setlists.find((songs) => songs !== undefined)!;
      expect(whole).toBeDefined();
      expect(new Set(whole.map((s) => s.sections[0].written.roles.join(' '))).size).toBe(1);
      expect(new Set(whole.map((s) => s.sections[0].written.key)).size).toBe(4);
      expect(setlists.some((songs) => songs === undefined)).toBe(true);
    } finally {
      vi.doUnmock('../data/songTables');
      vi.doUnmock('./chordWalk');
      vi.doUnmock('../constants');
      vi.resetModules();
    }
  });
});

// ========================================
// THE CAST (§1.7)
// ========================================

/** A hand-built roster from one letter a robot, in roster order: a company's letter, or '-' for a freelancer. Robot i
 *  is `r${i}`. */
function rosterOf(letters: string): CastRobot[] {
  return letters
    .split(' ')
    .map((c, i) => (c === '-' ? { id: `r${i}` } : { id: `r${i}`, companyId: `co-${c}` }));
}

/** Robot ids from roster indexes. */
const ids = (indexes: number[]) => indexes.map((i) => `r${i}`);

/** The four groups as roster indexes, [chorus, verse, bridge, elsewhere]. */
type Groups = [number[], number[], number[], number[]];

const asGroups = ([chorus, verse, bridge, elsewhere]: Groups): Record<CastRole, string[]> => ({
  chorus: ids(chorus),
  verse: ids(verse),
  bridge: ids(bridge),
  elsewhere: ids(elsewhere),
});

const R = {
  // §1.7's second table, its five rows.
  four: rosterOf('B A A - C B D A C B D -'),
  three: rosterOf('A A B B C C A - B - C -'),
  two: rosterOf('A A A B B B - - - A B -'),
  one: rosterOf('- A - A - A - A - - - -'),
  none: rosterOf('- - - - - - - - - - - -'),
  // The rosters the table does not name.
  five: rosterOf('A B C D E A B C D E - A'),
  sixOfTwo: rosterOf('A B C D E F A B C D E F'),
  threeNoFree: rosterOf('A A A A B B B B C C C C'),
  twoNoFree: rosterOf('A A A A A A A B B B B B'),
  elevenAndOne: rosterOf('A A A A A - A A A A A A'),
  allTwelve: rosterOf('A A A A A A A A A A A A'),
  // Seven companies: past the table's sixth, the companies go on turn about to the verse and the bridge (Claude's
  // reading of "a fifth joins the verse group and a sixth the bridge group").
  seven: rosterOf('A B C D E F G A B C D E'),
};

// ========================================
// THE JOINS (docs/specs/CHORD_GRAMMAR.md §1.7; the plan's Task 14)
// ========================================

/** The join between two drawn sections of the song at `place`, read by hand as the grammar reads it (§1.7): from the
 *  leaving section's last chord in its key to the arriving section's first in its, on the join's own stream; when
 *  direct, the breath on the same stream. Undefined when the join is direct and takes no breath. */
const joinOf = (key: string, place: number, a: SongSection, b: SongSection) => {
  const rand = alea(`${key}:song:${placeName(place)}:join:${a.type}-${b.type}`);
  const leaving = concrete(a.written.roles[a.written.roles.length - 1], a.written.key);
  const arriving = concrete(b.written.roles[0], b.written.key);
  const tail = b.written.roles.slice(-2);
  return (
    connectorOf(leaving, a.written.key, arriving, b.written.key, b.band, rand, tail) ??
    breathOf(arriving, b.written.key, b.band, rand)
  );
};

describe('the joins (CHORD_GRAMMAR §1.7, Task 14)', () => {
  it('lays a verseOutro, needed, between a verse and a chorus with no move from the one to the other', () => {
    let seen = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        const drawn = drawnOf(song);
        drawn.forEach((a, i) => {
          const b = drawn[i + 1];
          if (a.type !== 'verse' || b?.type !== 'chorus') return;
          const join = joinOf(key, songPlace(key, n), a, b);
          if (join?.why !== 'needed') return;
          seen += 1;
          const at = song.sections.indexOf(a);
          const where = `${key} song ${n} ${labelOf(a.type, a.written)} → ${labelOf(b.type, b.written)}`;
          expect(song.sections[at + 1], where).toMatchObject({ type: 'verseOutro', connector: 'needed', written: join.written, passes: 1 });
          expect(song.sections[at + 2], where).toBe(b);
        });
      });
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('joins every two drawn sections directly or through one connector of 2 to 4 chords, of the pair s type, that lands on a move to the arriving chord', () => {
    const kinds = new Map<string, number>();
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((song, n) => {
        const place = songPlace(key, n);
        song.sections.forEach((section, i) => {
          const a = song.sections[i - 1];
          const b = song.sections[i + 1];
          const where = `${key} song ${n} #${i} ${section.type}`;
          if (!section.connector) {
            // A drawn section and the next drawn one: direct, with no breath on the join's stream.
            if (!b || b.connector || (section.type === 'chorus' && b.type === 'chorus')) return;
            expect(joinOf(key, place, section, b), where).toBeUndefined();
            return;
          }
          kinds.set(section.connector, (kinds.get(section.connector) ?? 0) + 1);
          // One connector, between two drawn sections, the one the join's stream gives.
          expect([a.connector, b.connector], where).toEqual([undefined, undefined]);
          expect(section.type, where).toBe(connectorTypeOf(a.type, b.type));
          expect(joinOf(key, place, a, b), where).toMatchObject({ written: section.written, why: section.connector });
          expect(section.passes, where).toBe(1);
          expect(section.chords.length, where).toBeGreaterThanOrEqual(2);
          expect(section.chords.length, where).toBeLessThanOrEqual(4);
          // Its last chord, read in the arriving key, has a direct move to the arriving section's first.
          const roles = section.written.roles;
          const lastKey = section.switched && section.switched.at >= roles.length ? section.switched.from : section.written.key;
          const last = concrete(roles[roles.length - 1], lastKey);
          const to = b.written.key;
          expect(connectorOf(last, to, concrete(b.written.roles[0], to), to, b.band, () => 0, []), where).toBeUndefined();
          // It stands where the section it leads into stands on the dial, and is voiced at its colours (Task 33).
          expect([section.dial, section.band, section.colours], where).toEqual([b.dial, b.band, b.colours]);
          // Its chords are its roles, each in the key its reading is in, led from the chord before it: the first from
          // the last chord of the section it leaves, its back slots too (Task 34), on the join's back stream (Task 38a).
          const backs = backDrawsOf(key, n, `${a.type}-${b.type}`, roles.length);
          section.chords.forEach((chord, c) => {
            const keyOf = section.switched && c < section.switched.at ? section.switched.from : section.written.key;
            const before = c === 0 ? a.chords[a.chords.length - 1] : section.chords[c - 1];
            expect(chord, `${where} chord ${c}`).toEqual({
              ...voiceChord(roles[c], keyOf, b.colours, before, chord.order, backs[c]),
              from: `${before.role} → ${roles[c]}`,
            });
          });
        });
      });
    }
    // Needed connectors and breaths; none lifted or borrowed on the grid, in each section's band (Task 33).
    expect([...kinds.keys()].sort()).toEqual(['breath', 'needed']);
  });

  it('lays the same connector where a join comes again in a song in the same band, and when the song comes round', () => {
    const musicOf = ({ dial: _dial, ...music }: SongSection) => music;
    let again = 0;
    for (const key of WORLD_KEYS) {
      const size = setlistSizeOf(key);
      for (let n = 1; n <= size; n += 1) {
        const song = songOf(key, n);
        expect(songOf(key, n + size).sections, `${key} song ${n}`).toEqual(song.sections);
        const byJoin = new Map<string, Omit<SongSection, 'dial'> | undefined>();
        const drawn = drawnOf(song);
        drawn.slice(0, -1).forEach((a, i) => {
          const b = drawn[i + 1];
          const next = song.sections[song.sections.indexOf(a) + 1];
          // The connector's music: its dial is the section's it leads into, which sits elsewhere in the song (Task 32).
          const between = next === b ? undefined : musicOf(next);
          // The join's stream is the two types' (§1.7), and the band it searches and breathes in the arriving
          // section's, at its colours (Task 33); its first chord is led from the leaving section's last, voiced at
          // that section's colours (Task 34): a join comes again as itself where those come again.
          const join = `${labelOf(a.type, a.written)} at ${a.colours} → ${labelOf(b.type, b.written)} in ${b.band} at ${b.colours}`;
          if (byJoin.has(join)) {
            again += 1;
            expect(between, `${key} song ${n} ${join}`).toEqual(byJoin.get(join));
          }
          byJoin.set(join, between);
        });
      }
    }
    expect(again).toBeGreaterThan(50);
  });
});

describe('castGroups (spec §1.7, the four groups on song 0)', () => {
  it.each<[string, CastRobot[], Groups]>([
    // Four or more: the first, the second, the third, and the fourth with the freelancers.
    ['four companies and freelancers', R.four, [[0, 5, 9], [1, 2, 7], [4, 8], [3, 6, 10, 11]]],
    // Three: the first, the second, the third, and the freelancers.
    ['three companies and freelancers', R.three, [[0, 1, 6], [2, 3, 8], [4, 5, 10], [7, 9, 11]]],
    // Two: the first, the other, and the freelancers twice.
    ['two companies and freelancers', R.two, [[0, 1, 2, 9], [3, 4, 5, 10], [6, 7, 8, 11], [6, 7, 8, 11]]],
    // One with freelancers: the company, every second freelancer from the first, the others, the bridge group.
    ['one company and freelancers', R.one, [[1, 3, 5, 7], [0, 4, 8, 10], [2, 6, 9, 11], [2, 6, 9, 11]]],
    // None: every third robot from the second, from the first, from the third, and the bridge group.
    ['no company', R.none, [[1, 4, 7, 10], [0, 3, 6, 9], [2, 5, 8, 11], [2, 5, 8, 11]]],
    // A fifth company joins the verse group; a sixth the bridge group.
    ['five companies and a freelancer', R.five, [[0, 5, 11], [1, 4, 6, 9], [2, 7], [3, 8, 10]]],
    ['six companies of two', R.sixOfTwo, [[0, 6], [1, 4, 7, 10], [2, 5, 8, 11], [3, 9]]],
    // A group with nobody in it gives its sections to the verse group.
    ['three companies, no freelancers', R.threeNoFree, [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [4, 5, 6, 7]]],
    ['two companies, no freelancers', R.twoNoFree, [[0, 1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11], [7, 8, 9, 10, 11], [7, 8, 9, 10, 11]]],
    ['one company of eleven and a freelancer', R.elevenAndOne, [[0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11], [5], [5], [5]]],
    // One company that holds every robot is cast as if there were none.
    ['one company of all twelve', R.allTwelve, [[1, 4, 7, 10], [0, 3, 6, 9], [2, 5, 8, 11], [2, 5, 8, 11]]],
    ['seven companies', R.seven, [[0, 7], [1, 4, 6, 8, 11], [2, 5, 9], [3, 10]]],
  ])('casts %s', (_name, roster, groups) => {
    expect(castGroups(roster, 0)).toEqual(asGroups(groups));
  });

  it('casts the smallest rosters with nobody left out of a group: none, one robot, two freelancers', () => {
    expect(castGroups([], 0)).toEqual(asGroups([[], [], [], []]));
    expect(castGroups(rosterOf('-'), 0)).toEqual(asGroups([[0], [0], [0], [0]]));
    expect(castGroups(rosterOf('- -'), 0)).toEqual(asGroups([[1], [0], [0], [0]]));
    expect(castGroups(rosterOf('A -'), 0)).toEqual(asGroups([[0], [1], [1], [1]]));
  });

  it('reads nothing of a robot but its id and its company', () => {
    const watched = R.four.map(
      (robot) =>
        new Proxy(robot, {
          get(target, prop) {
            if (prop !== 'id' && prop !== 'companyId') throw new Error(`castGroups read ${String(prop)}`);
            return target[prop as keyof CastRobot];
          },
        }),
    );
    expect(castGroups(watched, 0)).toEqual(castGroups(R.four, 0));
  });
});

describe('castGroups (spec §1.7, the turn by song)', () => {
  it('turns three companies one place a song: chorus, verse, bridge on song 0; bridge, chorus, verse on song 1', () => {
    // Company A is r0, B is r2, C is r4 (R.three).
    const roleOf = (song: number) => {
      const groups = castGroups(R.three, song);
      const role = (first: string) => (['chorus', 'verse', 'bridge'] as const).find((r) => groups[r].includes(first));
      return [role('r0'), role('r2'), role('r4')];
    };
    expect(roleOf(0)).toEqual(['chorus', 'verse', 'bridge']);
    expect(roleOf(1)).toEqual(['bridge', 'chorus', 'verse']);
    expect(roleOf(2)).toEqual(['verse', 'bridge', 'chorus']);
    expect(roleOf(3)).toEqual(roleOf(0));
    expect(castGroups(R.three, 3)).toEqual(castGroups(R.three, 0));
  });

  it('turns two companies: the other has the chorus on song 1, the freelancers stay where they are', () => {
    expect(castGroups(R.two, 1)).toEqual(asGroups([[3, 4, 5, 10], [0, 1, 2, 9], [6, 7, 8, 11], [6, 7, 8, 11]]));
  });

  it('turns six companies of two the whole list round: song 1 starts on the second company', () => {
    expect(castGroups(R.sixOfTwo, 1)).toEqual(asGroups([[1, 7], [2, 5, 8, 11], [3, 0, 9, 6].sort((a, b) => a - b), [4, 10]]));
  });

  it.each(['four', 'three', 'two', 'five', 'sixOfTwo', 'threeNoFree', 'twoNoFree', 'seven'] as const)(
    'with %s, no two songs in a row have the same company on the chorus',
    (name) => {
      const companyOf = (id: string) => R[name].find((r) => r.id === id)?.companyId;
      for (let song = 0; song < 12; song += 1) {
        const now = new Set(castGroups(R[name], song).chorus.map(companyOf));
        const next = new Set(castGroups(R[name], song + 1).chorus.map(companyOf));
        expect([...now].filter((c) => next.has(c)), `${name} song ${song}`).toEqual([]);
      }
    },
  );

  it.each(['one', 'none', 'elevenAndOne', 'allTwelve'] as const)('with %s, nothing turns: every song casts alike', (name) => {
    for (let song = 1; song < 6; song += 1) expect(castGroups(R[name], song)).toEqual(castGroups(R[name], 0));
  });
});

/** A song of `shape`: castOf reads only its sections' types, so each plays nothing. */
const songOfShape = (shape: SongShape): Song => ({
  shapeId: shape.id,
  character: 'hymn',
  sections: shape.sections.map((type) => ({ type, written: { key: 'C', roles: [] }, chords: [], passes: 1, dial: 0, band: 'low' as const, colours: 1 as const })),
  ending: 'outro',
});

/** Songs with connectors laid in (docs/specs/CHORD_GRAMMAR.md §1.7): the opener and the three shapes as they were
 *  before the chord grammar took their small sections out, each small section a connector at a join. Fixtures: the
 *  cast reads a connector as it read a small section. */
const CONNECTED: readonly SongShape[] = [
  OPENER,
  { id: 'two-verses', sections: ['intro', 'verse', 'verseOutro', 'chorus', 'verse', 'verseOutro', 'chorus', 'outro'] },
  { id: 'bridge', sections: ['intro', 'verse', 'chorusIntro', 'chorus', 'bridge', 'chorusIntro', 'chorus', 'outro'] },
  { id: 'back-to-verse', sections: ['verseIntro', 'verse', 'chorus', 'chorusOutro', 'verseIntro', 'verse', 'outro'] },
];

describe('castOf (spec §1.7, a section players)', () => {
  const groups = castGroups(R.four, 0);
  const [opener, twoVerses, bridge, backToVerse] = CONNECTED.map(songOfShape);

  it('casts a section with groups of its own from them: the intro, verse, chorus and bridge', () => {
    expect(castOf(opener, 0, groups)).toEqual(groups.elsewhere);
    expect(castOf(opener, 1, groups)).toEqual(groups.chorus);
    expect(castOf(opener, 2, groups)).toEqual(groups.verse);
    expect(castOf(bridge, 4, groups)).toEqual(groups.bridge);
  });

  it('gives a verse outro the verse players and a chorus intro the chorus players', () => {
    expect(twoVerses.sections[2].type).toBe('verseOutro');
    expect(castOf(twoVerses, 2, groups)).toEqual(groups.verse);
    expect(bridge.sections[2].type).toBe('chorusIntro');
    expect(castOf(bridge, 2, groups)).toEqual(groups.chorus);
    expect(bridge.sections[5].type).toBe('chorusIntro');
    expect(castOf(bridge, 5, groups)).toEqual(groups.chorus);
  });

  it('gives a verse intro the verse players and a chorus outro the chorus players', () => {
    expect(castOf(backToVerse, 0, groups)).toEqual(groups.verse);
    expect(castOf(backToVerse, 3, groups)).toEqual(groups.chorus);
    expect(castOf(backToVerse, 4, groups)).toEqual(groups.verse);
  });

  it('gives an outro the players of the section before it, whichever that is', () => {
    expect(castOf(opener, 4, groups)).toEqual(groups.chorus);
    expect(castOf(twoVerses, 7, groups)).toEqual(groups.chorus);
    expect(castOf(backToVerse, 6, groups)).toEqual(groups.verse);
  });

  it('casts nobody past the last section: the gap', () => {
    expect(castOf(opener, opener.sections.length, groups)).toEqual([]);
    expect(castOf(opener, -1, groups)).toEqual([]);
  });

  it.each(Object.keys(R) as (keyof typeof R)[])(
    'with %s, casts every section of every shape, songs 0 to 5, in roster order and never empty',
    (name) => {
      const order = R[name].map((r) => r.id);
      for (let songIndex = 0; songIndex < 6; songIndex += 1) {
        const songGroups = castGroups(R[name], songIndex);
        for (const song of [opener, twoVerses, bridge, backToVerse]) {
          song.sections.forEach((section, i) => {
            const cast = castOf(song, i, songGroups);
            const where = `${name} song ${songIndex} ${song.shapeId} ${i} ${section.type}`;
            expect(cast.length, where).toBeGreaterThan(0);
            expect(cast, where).toEqual([...cast].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
            expect(new Set(cast).size, where).toBe(cast.length);
          });
        }
      }
    },
  );
});

// ========================================
// A SONG'S PLACE AND ITS GROUPS (docs/specs/HOW_BUSY.md §1.3 A2, §1.5 A5)
// ========================================

describe('songPlace (HOW_BUSY §1.3, A2: a song keeps its place when it comes round again)', () => {
  it('is 0 for the opener, and the opener is never a slot', () => {
    for (const key of WORLD_KEYS) {
      expect(songPlace(key, 0), key).toBe(0);
      expect(songPlace(key, -1), key).toBe(0);
      for (let n = 1; n <= 12; n += 1) expect(songPlace(key, n), `${key} song ${n}`).toBeGreaterThan(0);
    }
  });

  it('is the slot the song plays: songOf at the place is the song, and every slot has its own place', () => {
    for (const key of WORLD_KEYS) {
      const size = setlistSizeOf(key);
      const places = Array.from({ length: size }, (_, i) => songPlace(key, i + 1));
      expect(new Set(places).size, key).toBe(size);
      for (let n = 1; n <= 3 * size; n += 1) {
        const place = songPlace(key, n);
        expect(place, `${key} song ${n}`).toBeLessThanOrEqual(size);
        expect(songOf(key, place), `${key} song ${n}`).toEqual(songOf(key, n));
        expect(songPlace(key, n + size), `${key} song ${n}`).toBe(place);
      }
    }
  });

  it('gives song 5 of a four-slot setlist song 1 s place, and so song 1 s map (A2)', () => {
    const key = WORLD_KEYS.find((k) => setlistSizeOf(k) === 4);
    if (!key) throw new Error('the grid has a four-slot setlist');
    expect(songPlace(key, 5)).toBe(songPlace(key, 1));
    expect(songPlace(key, 5)).toBe(1);
    const bands = songBandsOf(CLASSIC);
    expect(songMapOf(key, songPlace(key, 5), bands)).toEqual(songMapOf(key, songPlace(key, 1), bands));
    expect(songMapOf(key, songPlace(key, 5), bands)).not.toEqual(songMapOf(key, songPlace(key, 2), bands));
  });
});

describe('songGroups (HOW_BUSY §1.5, A5: the cast s distinct groups, each once)', () => {
  it.each<[string, CastRobot[], number[][]]>([
    ['four groups: four companies and freelancers', R.four, [[0, 5, 9], [1, 2, 7], [4, 8], [3, 6, 10, 11]]],
    ['four groups: three companies and freelancers', R.three, [[0, 1, 6], [2, 3, 8], [4, 5, 10], [7, 9, 11]]],
    ['three groups: two companies and freelancers', R.two, [[0, 1, 2, 9], [3, 4, 5, 10], [6, 7, 8, 11]]],
    ['three groups: one company and freelancers', R.one, [[1, 3, 5, 7], [0, 4, 8, 10], [2, 6, 9, 11]]],
    ['three groups: no company', R.none, [[1, 4, 7, 10], [0, 3, 6, 9], [2, 5, 8, 11]]],
    ['three groups: one company of all twelve', R.allTwelve, [[1, 4, 7, 10], [0, 3, 6, 9], [2, 5, 8, 11]]],
    ['three groups: three companies, no freelancers', R.threeNoFree, [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]]],
    // The fill gives the bridge and elsewhere the verse group: counted once, not three times.
    ['two groups: two companies, no freelancers', R.twoNoFree, [[0, 1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11]]],
    ['two groups: one company of eleven and a freelancer', R.elevenAndOne, [[0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11], [5]]],
    ['four groups: seven companies', R.seven, [[0, 7], [1, 4, 6, 8, 11], [2, 5, 9], [3, 10]]],
  ])('has %s, in the order chorus, verse, bridge, elsewhere', (_name, roster, groups) => {
    expect(songGroups(roster, 0)).toEqual(groups.map(ids));
  });

  it('gives the smallest rosters their groups: none for nobody, one robot one, a group with nobody in it none', () => {
    expect(songGroups([], 0)).toEqual([]);
    expect(songGroups(rosterOf('-'), 0)).toEqual([ids([0])]);
    expect(songGroups(rosterOf('- -'), 0)).toEqual([ids([1]), ids([0])]);
    expect(songGroups(rosterOf('A -'), 0)).toEqual([ids([0]), ids([1])]);
  });

  it('turns with the cast: on song 1 of three companies the second company has the chorus, so its group is first', () => {
    // R.three's companies: A is r0, B is r2, C is r4. On song 1 B has the chorus, C the verse, A the bridge.
    expect(songGroups(R.three, 1)).toEqual([ids([2, 3, 8]), ids([4, 5, 10]), ids([0, 1, 6]), ids([7, 9, 11])]);
  });

  it.each(Object.keys(R) as (keyof typeof R)[])(
    'with %s, songs 0 to 5: every robot in exactly one group, in roster order, and every group one the cast hands out',
    (name) => {
      const order = R[name].map((r) => r.id);
      for (let songIndex = 0; songIndex < 6; songIndex += 1) {
        const where = `${name} song ${songIndex}`;
        const groups = songGroups(R[name], songIndex);
        expect(groups.flat().sort(), where).toEqual([...order].sort());
        for (const group of groups) {
          expect(group.length, where).toBeGreaterThan(0);
          expect(group, where).toEqual([...group].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
        }
        const cast = castGroups(R[name], songIndex);
        const roles = (['chorus', 'verse', 'bridge', 'elsewhere'] as const).map((role) => cast[role]);
        for (const group of groups) expect(roles, where).toContainEqual(group);
        for (const list of roles) expect(groups, where).toContainEqual(list);
        // Each in the place of the first role that hands it out.
        const firstRole = (group: string[]) => roles.findIndex((list) => JSON.stringify(list) === JSON.stringify(group));
        expect(groups.map(firstRole), where).toEqual([...groups.map(firstRole)].sort((a, b) => a - b));
      }
    },
  );

  it('leaves castGroups and castOf as they were: reading the groups changes neither answer', () => {
    const before = castGroups(R.four, 2);
    songGroups(R.four, 2);
    expect(castGroups(R.four, 2)).toEqual(before);
  });
});

describe('songGroups with a section (HOW_BUSY §1.5: the section s own group first)', () => {
  const [opener, twoVerses, bridge, backToVerse] = CONNECTED.map(songOfShape);

  it('puts the group castOf gives a verse, a chorus, a bridge and an intro first, the rest in their order', () => {
    // R.four on song 0: chorus [0, 5, 9], verse [1, 2, 7], bridge [4, 8], elsewhere [3, 6, 10, 11].
    const [chorus, verse, bridgeGroup, elsewhere] = [[0, 5, 9], [1, 2, 7], [4, 8], [3, 6, 10, 11]].map(ids);
    expect(songGroups(R.four, 0, { song: opener, index: 0 })).toEqual([elsewhere, chorus, verse, bridgeGroup]);
    expect(songGroups(R.four, 0, { song: opener, index: 1 })).toEqual([chorus, verse, bridgeGroup, elsewhere]);
    expect(songGroups(R.four, 0, { song: opener, index: 2 })).toEqual([verse, chorus, bridgeGroup, elsewhere]);
    expect(songGroups(R.four, 0, { song: bridge, index: 4 })).toEqual([bridgeGroup, chorus, verse, elsewhere]);
  });

  it('gives a borrower its neighbour s group first, as castOf reads it', () => {
    const [chorus, verse] = [[0, 5, 9], [1, 2, 7]].map(ids);
    expect(songGroups(R.four, 0, { song: twoVerses, index: 2 })[0]).toEqual(verse);
    expect(songGroups(R.four, 0, { song: bridge, index: 2 })[0]).toEqual(chorus);
    expect(songGroups(R.four, 0, { song: backToVerse, index: 0 })[0]).toEqual(verse);
    expect(songGroups(R.four, 0, { song: opener, index: 4 })[0]).toEqual(chorus);
  });

  it('keeps the plain order past the last section: the gap has no group of its own', () => {
    expect(songGroups(R.four, 0, { song: opener, index: opener.sections.length })).toEqual(songGroups(R.four, 0));
  });

  it.each(Object.keys(R) as (keyof typeof R)[])(
    'with %s, every section of every shape, songs 0 to 5: castOf s group first, the same lists, the others in order',
    (name) => {
      for (let songIndex = 0; songIndex < 6; songIndex += 1) {
        const plain = songGroups(R[name], songIndex);
        const cast = castGroups(R[name], songIndex);
        for (const song of [opener, twoVerses, bridge, backToVerse]) {
          song.sections.forEach((section, index) => {
            const where = `${name} song ${songIndex} ${song.shapeId} ${index} ${section.type}`;
            const front = castOf(song, index, cast);
            const groups = songGroups(R[name], songIndex, { song, index });
            expect(groups[0], where).toEqual(front);
            expect(groups.slice(1), where).toEqual(plain.filter((g) => JSON.stringify(g) !== JSON.stringify(front)));
          });
        }
      }
    },
  );
});

// ========================================
// THE STEP (§1.8, §1.11)
// ========================================

/** Kryndara, one of the three preset worlds (spec §1.1). */
const KEY = '12:68';
const envAt = (bpm: number): SongEnv => ({ bpm, worldKey: KEY });
const chordsOf = (section: SongSection) => section.chords.length;

/** Classic's three song bands, and Trench's (HOW_BUSY §1.3): its high end is lower than Classic's. */
const CLASSIC_SONG = songBandsOf(CLASSIC);
const TRENCH_SONG = songBandsOf(resolveBands('trench', {}));

/** A song's sections as the maps read them (HOW_BUSY §1.4): each one's type, and its chords times its passes. The ending
 *  chorus is outside the song map (THE_CATALOGUE §1.10, A12), so it is not among them. */
const mapSectionsOf = (song: Song): MapSection[] =>
  song.sections.filter((s) => !s.ending).map((s) => ({ type: s.type, chords: chordsOf(s) * s.passes }));

/** A laid section's group in front: the first of its groups (HOW_BUSY §1.5); none in a gap. */
const inFront = (section: Pick<LaidSection, 'groups'>): string[] => section.groups[0]?.ids ?? [];

/** The roster the groups of song `songIndex` are dealt from (THE_SINGER Task 37): without the song's singers, who are laid
 *  beside them (laySingers). */
const dealtOf = (worldKey: string, songIndex: number, roster: CastRobot[]): CastRobot[] => {
  const sung = new Set(Object.values(castingOf(worldKey, songPlace(worldKey, songIndex), roster).singers));
  return roster.filter((robot) => !sung.has(robot.id));
};

/** An oracle written from §1.4 and §1.11, not read from the step: section `index` of song `songIndex` laid out on
 *  `start` at `bpm` with `roster`; one past the last section is the gap. With HOW_BUSY §1.4, §1.5 and A8 (Task 12): its
 *  section map at its song's place under `bands`; a section with a group of its own its groups and take from
 *  layGroups, the song's groups with its own first; a borrower the groups its neighbour, laid beside it at the same
 *  tempo and roster, has out on the edge bar, for its whole length, and the neighbour's take; the gap no map, no take
 *  and no groups. With THE_CATALOGUE §1.10 to §1.12 (Task 15): the ending chorus the groups the section before, laid
 *  beside it, has out on its last bar (endingGroups), its take, and a map from its last point, down to 10 thinning and
 *  flat fading, outside the song map; the gap after a master fade faded. With CHORD_GRAMMAR Task 40b: a section with a
 *  group of its own after its song's first hands layGroups the groups out on the last bar of the section it follows,
 *  the one before it past any borrower of the next, laid beside it. */
function expectedSection(
  songIndex: number,
  index: number,
  start: number,
  bpm: number,
  roster: CastRobot[],
  bands: SongBands = CLASSIC_SONG,
): LaidSection {
  const song = songOf(KEY, songIndex, undefined, bands);
  const hold = holdFor(bpm);
  // THE_SINGER Task 37: the song's singers are dealt out of the groups and laid beside them (laySingers).
  const casting = castingOf(KEY, songPlace(KEY, songIndex), roster);
  const sung = new Set(Object.values(casting.singers));
  const dealt = roster.filter((robot) => !sung.has(robot.id));
  if (index === song.sections.length) {
    const bars = Math.max(GAP_BARS_MIN, Math.round((GAP_SECONDS * bpm) / 240));
    return { index, start, bars, hold, map: [], take: 0, groups: [], singers: [], ...(song.ending === 'fade' ? { faded: true as const } : {}) };
  }
  const section = song.sections[index];
  const bars = chordsOf(section) * hold * section.passes;
  if (section.ending) {
    const prior = song.sections[index - 1];
    const before = expectedSection(songIndex, index - 1, start - chordsOf(prior) * hold * prior.passes, bpm, roster, bands);
    const from = before.map[before.map.length - 1];
    const map = [from, section.ending === 'thin' ? Math.min(from, THIN_TO) : from];
    const groups = endingGroups(before, section.ending, start, bars, hold);
    const ended = { index, start, bars, hold, map, take: before.take, groups, ending: section.ending };
    return { ...ended, singers: laySingers(casting, song, index, ended) };
  }
  const place = songPlace(KEY, songIndex);
  const map = sectionMapsOf(KEY, place, mapSectionsOf(song), bands)[index];
  const row = CAST_ROWS[section.type];
  if ('borrows' in row) {
    const at = row.borrows === 'next' ? index + 1 : index - 1;
    const beside = song.sections[at];
    const besideBars = chordsOf(beside) * hold * beside.passes;
    const neighbour = expectedSection(songIndex, at, row.borrows === 'next' ? start + bars : start - besideBars, bpm, roster, bands);
    const borrowed = { index, start, bars, hold, map, take: neighbour.take, groups: borrowGroups(neighbour, row.borrows, start, bars) };
    return { ...borrowed, singers: laySingers(casting, song, index, borrowed) };
  }
  const groups = songGroups(dealt, songIndex, { song, index });
  let at = index - 1;
  let from = start;
  for (; at >= 0; at -= 1) {
    from -= chordsOf(song.sections[at]) * hold * song.sections[at].passes;
    const followedRow = CAST_ROWS[song.sections[at].type];
    if (!('borrows' in followedRow && followedRow.borrows === 'next')) break;
  }
  const followed = at >= 0 ? expectedSection(songIndex, at, from, bpm, roster, bands) : undefined;
  const held = followed ? groupsOutOn(followed, followed.start + followed.bars - 1).map((g) => g.ids) : [];
  const own = { index, start, bars, hold, map, ...layGroups({ worldKey: KEY, place, index, type: section.type, start, bars, map, bpm, groups, held }) };
  return { ...own, singers: laySingers(casting, song, index, own) };
}

/** The oracle's first `count` sections from the opener laid out on `start`, at a steady tempo and roster. */
function expectedRun(count: number, start: number, bpm: number, roster: CastRobot[], bands: SongBands = CLASSIC_SONG): SongState[] {
  const run: SongState[] = [];
  let songIndex = 0;
  let index = 0;
  let at = start;
  for (let i = 0; i < count; i += 1) {
    const section = expectedSection(songIndex, index, at, bpm, roster, bands);
    run.push({ songIndex, section });
    at += section.bars;
    if (index === songOf(KEY, songIndex, undefined, bands).sections.length) {
      songIndex += 1;
      index = 0;
    } else {
      index += 1;
    }
  }
  return run;
}

/** Steps `song` once a measure from `from` to `to` inclusive, and lists each state it hands back that is not the one
 *  it was given. Walks the measures, never the step's output, so a broken step fails rather than hangs. */
function stepEach(song: SongState, from: number, to: number, env: SongEnv, roster: CastRobot[]) {
  const seen: SongState[] = [song];
  let now = song;
  for (let m = from; m <= to; m += 1) {
    const next = stepSong(now, m, env, roster);
    if (next !== now) seen.push(next);
    now = next;
  }
  return { seen, last: now };
}

describe('openSong (spec §1.11)', () => {
  it.each([30, 60, 150])('lays out the opener first section on its start at %i BPM: the intro, the elsewhere group in front', (bpm) => {
    const opened = openSong(7, envAt(bpm), R.four);
    expect(opened).toEqual({ songIndex: 0, section: expectedSection(0, 0, 7, bpm, R.four) });
    expect(opened.section.hold).toBe(holdFor(bpm));
    expect(inFront(opened.section)).toEqual(castGroups(dealtOf(KEY, 0, R.four), 0).elsewhere);
  });
});

describe('laySongAt (AUDIO_OVERHAUL_GROUNDWORK §1.5)', () => {
  it.each([60, 150])('lays every place of the opener and the next song as the step lays it there, starts aligned, at %i BPM', (bpm) => {
    // The walk from the opener on 7 through song 1's gap: every section of both songs (the opener's intro a borrower) and
    // both breaks.
    const env = envAt(bpm);
    const count = songOf(KEY, 0).sections.length + 1 + songOf(KEY, 1).sections.length + 1;
    const end = expectedRun(count, 7, bpm, R.four)[count - 1].section.start;
    const { seen } = stepEach(openSong(7, env, R.four), 7, end, env, R.four);
    expect(seen).toHaveLength(count);
    expect(seen[count - 1].songIndex).toBe(1);
    for (const state of seen) {
      const place = { songIndex: state.songIndex, index: state.section.index };
      expect(laySongAt(place, state.section.start, env, R.four), JSON.stringify(place)).toEqual(state);
    }
  });

  it.each([0, 1])('lays one past song %i last section as its break: nobody out, nobody singing', (songIndex) => {
    const sections = songOf(KEY, songIndex).sections.length;
    const laid = laySongAt({ songIndex, index: sections }, 40, envAt(60), R.four);
    expect(laid.songIndex).toBe(songIndex);
    expect(laid.section).toMatchObject({ index: sections, start: 40, bars: gapBars(60), groups: [], singers: [] });
  });
});

describe('stepSong (spec §1.8, §1.11)', () => {
  it('hands back the object it was given inside a section, and before its first bar', () => {
    const opened = openSong(7, envAt(60), R.four);
    for (let m = 0; m < 7 + opened.section.bars; m += 1) expect(stepSong(opened, m, envAt(60), R.four), `${m}`).toBe(opened);
  });

  it('lays out the next section on the bar line after the last, from the opener through its gap and two more songs', () => {
    const opened = openSong(7, envAt(60), R.four);
    const run = expectedRun(30, 7, 60, R.four);
    const end = run[run.length - 1].section.start;
    const { seen } = stepEach(opened, 7, end, envAt(60), R.four);
    expect(seen).toEqual(run);
    // The run reached song 2, so the walk passed two gaps.
    expect(run[run.length - 1].songIndex).toBeGreaterThanOrEqual(2);
  });

  it('follows a song last section with its gap, which has nobody out, then the next song first section', () => {
    const opened = openSong(0, envAt(60), R.four);
    const sections = songOf(KEY, 0).sections.length;
    const run = expectedRun(sections + 2, 0, 60, R.four);
    const gap = run[sections];
    expect(gap.songIndex).toBe(0);
    expect(gap.section.index).toBe(sections);
    expect(gap.section.groups).toEqual([]);
    const after = stepSong(opened, gap.section.start + gap.section.bars, envAt(60), R.four);
    expect(after).toEqual(run[sections + 1]);
    expect(after.songIndex).toBe(1);
    expect(after.section.index).toBe(0);
  });

  it('never brings the opener back: the songs after it count up one at a time, through six songs', () => {
    const run = expectedRun(60, 0, 120, R.four);
    const { seen } = stepEach(openSong(0, envAt(120), R.four), 0, run[run.length - 1].section.start, envAt(120), R.four);
    const songs = [...new Set(seen.map((s) => s.songIndex))];
    expect(songs).toEqual(Array.from({ length: songs.length }, (_, i) => i));
    expect(songs.length).toBeGreaterThanOrEqual(6);
    for (const n of songs.slice(1)) expect(songOf(KEY, n).shapeId).not.toBe(OPENER.id);
  });

  it.each([1, 13, 37, 200, 999])('lands a jump to measure %i on the same section as stepping each measure', (to) => {
    const opened = openSong(0, envAt(60), R.four);
    expect(stepSong(opened, to, envAt(60), R.four)).toEqual(stepEach(opened, 1, to, envAt(60), R.four).last);
  });

  it.each(BREAK_TABLE)('lays every song s break at %i BPM in the same %i bars, with nobody out (THE_CATALOGUE §1.7)', (bpm, bars) => {
    // The break after each of the first five songs, read by jumping to it: no song has a break of its own.
    const run = expectedRun(60, 0, bpm, R.four);
    const gaps = run.filter((s) => s.section.index === songOf(KEY, s.songIndex).sections.length);
    expect(gaps.length).toBeGreaterThanOrEqual(5);
    for (const gap of gaps) {
      const laid = stepSong(openSong(0, envAt(bpm), R.four), gap.section.start, envAt(bpm), R.four);
      expect(laid.section.index, `song ${gap.songIndex}`).toBe(gap.section.index);
      expect(laid.section.bars, `song ${gap.songIndex}`).toBe(bars);
      expect(laid.section.groups).toEqual([]);
    }
  });

  it('never gives the break under two bars, even far under the slider floor', () => {
    const run = expectedRun(20, 0, 5, R.four);
    const gap = run.find((s) => s.section.index === songOf(KEY, s.songIndex).sections.length)!;
    const laid = stepSong(openSong(0, envAt(5), R.four), gap.section.start, envAt(5), R.four);
    expect(laid.section.index).toBe(gap.section.index);
    expect(laid.section.bars).toBe(2);
  });

  it('keeps a section bars and hold through a tempo change inside it; the next takes the hold of the tempo then', () => {
    const opened = openSong(0, envAt(60), R.four);
    const end = opened.section.bars;
    for (let m = 1; m < end; m += 1) expect(stepSong(opened, m, envAt(170), R.four)).toBe(opened);
    const next = stepSong(opened, end, envAt(170), R.four);
    expect(next.section).toEqual(expectedSection(0, 1, end, 170, R.four));
    expect(next.section.hold).toBe(4);
    expect(opened.section.hold).toBe(1);
  });

  it('keeps a section groups through a company edit inside it; the next section reads the companies then', () => {
    const opened = openSong(0, envAt(60), R.four);
    // r6 (company D, in front for the intro) joins company B, the chorus.
    const moved = R.four.map((r) => (r.id === 'r6' ? { ...r, companyId: 'co-B' } : r));
    const end = opened.section.bars;
    for (let m = 1; m < end; m += 1) expect(stepSong(opened, m, envAt(60), moved)).toBe(opened);
    expect(inFront(opened.section)).toContain('r6');
    const next = stepSong(opened, end, envAt(60), moved);
    // The intro's join to the chorus lays a chorus intro, which has the chorus's players out (CHORD_GRAMMAR §1.7).
    expect(songOf(KEY, 0).sections[1].type).toBe('chorusIntro');
    expect(inFront(next.section)).toEqual(castGroups(moved, 0).chorus);
    expect(inFront(next.section)).toContain('r6');
  });

  it('leaves the state it was given as it was', () => {
    const opened = openSong(0, envAt(60), R.four);
    const before = JSON.stringify(opened);
    stepSong(opened, 500, envAt(150), R.three);
    expect(JSON.stringify(opened)).toBe(before);
  });
});

// ========================================
// THE FORECAST AND THE CHORDS (§1.8, §1.10)
// ========================================

/** Whether a state is in its song's gap. */
const inGap = (s: SongState) => s.section.index === songOf(KEY, s.songIndex).sections.length;

/** A chord as the tests compare it: its role, its name and its notes. */
const heard = (chord: Pick<BuiltChord, 'role' | 'name' | 'notes'>) => `${chord.role} ${chord.name} ${chord.notes.join(' ')}`;

/** The chord of a measure inside `state`'s section, written from §1.10: chord floor((m - first bar) / hold) of its
 *  section, round and round; in a gap, the song's last section's last chord. The song in `bands`, Classic's when
 *  absent. */
function oracleChord(state: SongState, m: number, bands?: SongBands): string {
  const song = songOf(KEY, state.songIndex, undefined, bands);
  const section = song.sections[state.section.index] ?? song.sections[song.sections.length - 1];
  const chords = section.chords;
  if (state.section.index === song.sections.length) return heard(chords[chords.length - 1]);
  return heard(chords[Math.floor((m - state.section.start) / state.section.hold) % chords.length]);
}

describe('forecast (spec §1.8)', () => {
  it('equals what stepSong then lays out, section for section through the next song first, from every section of three songs', () => {
    const run = expectedRun(40, 0, 60, R.four);
    // Every state of the run whose next song's first section is still inside the run.
    const lastFirst = run.map((s, i) => (s.section.index === 0 ? i : -1)).filter((i) => i >= 0).pop()!;
    for (let i = 0; i < lastFirst; i += 1) {
      const nextFirst = run.findIndex((s, j) => j > i && s.section.index === 0);
      expect(forecast(run[i], envAt(60), R.four), `from ${i}`).toEqual(run.slice(i + 1, nextFirst + 1).map((s) => s.section));
    }
  });

  it('includes the gap, and from inside a gap is the next song first section alone', () => {
    const run = expectedRun(20, 0, 60, R.four);
    const gapAt = run.findIndex(inGap);
    const fromLast = forecast(run[gapAt - 1], envAt(60), R.four);
    expect(fromLast).toEqual([run[gapAt].section, run[gapAt + 1].section]);
    expect(fromLast[0].groups).toEqual([]);
    expect(forecast(run[gapAt], envAt(60), R.four)).toEqual([run[gapAt + 1].section]);
  });

  it('lays the sections to come out at the tempo and the companies handed in, not those of the section playing', () => {
    const opened = openSong(0, envAt(60), R.four);
    const moved = R.four.map((r) => (r.id === 'r6' ? { ...r, companyId: 'co-B' } : r));
    const ahead = forecast(opened, envAt(170), moved);
    expect(ahead[0]).toEqual(expectedSection(0, 1, opened.section.bars, 170, moved));
    expect(ahead.every((s) => s.hold === 4)).toBe(true);
    expect(inFront(ahead[0])).toContain('r6');
  });
});

// ========================================
// THE PIN'S ONCE (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3; docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 3)
// ========================================

describe("the pin's once: the section playing is followed by its song's break (LISTENING_BOARD §1.3, Task 3)", () => {
  const ONCE: SongPin = { progressions: {}, once: true };
  const onceAt = (bpm: number): SongEnv => ({ ...envAt(bpm), pin: ONCE });
  const song1 = songOf(KEY, 1);
  const chorusAt = song1.sections.findIndex((s) => s.type === 'chorus');
  const START = 40;
  /** The ids a laid section has out: its groups' and its singers'. */
  const outIn = (section: LaidSection): string[] => [...section.groups.flatMap((g) => g.ids), ...(section.singers ?? []).map((s) => s.id)];

  it("song 1 has a chorus that is neither its first section nor its last, so the step from it is the test's point", () => {
    expect(chorusAt).toBeGreaterThan(0);
    expect(chorusAt).toBeLessThan(song1.sections.length - 1);
  });

  it.each([60, 150])('steps from song 1 s chorus to its break on the bar after its last, nobody out, at %i BPM', (bpm) => {
    const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, onceAt(bpm), R.four);
    const end = chorus.section.start + chorus.section.bars;
    expect(stepSong(chorus, end - 1, onceAt(bpm), R.four)).toBe(chorus);
    const next = stepSong(chorus, end, onceAt(bpm), R.four);
    expect(next.songIndex).toBe(1);
    expect(next.section).toMatchObject({ index: song1.sections.length, start: end, bars: gapBars(bpm), groups: [], singers: [] });
  });

  it('steps from every section of song 1 to its break, not only from its first', () => {
    for (let index = 0; index < song1.sections.length; index += 1) {
      const laid = laySongAt({ songIndex: 1, index }, START, onceAt(60), R.four);
      const next = stepSong(laid, laid.section.start + laid.section.bars, onceAt(60), R.four);
      expect({ songIndex: next.songIndex, index: next.section.index }, `from ${index}`).toEqual({ songIndex: 1, index: song1.sections.length });
    }
  });

  it('after the break, the next song s first section, as without once', () => {
    const gap = laySongAt({ songIndex: 1, index: song1.sections.length }, START, onceAt(60), R.four);
    const next = stepSong(gap, gap.section.start + gap.section.bars, onceAt(60), R.four);
    expect({ songIndex: next.songIndex, index: next.section.index }).toEqual({ songIndex: 2, index: 0 });
  });

  it('without once, the same chorus steps to the next section of its song', () => {
    for (const env of [envAt(60), { ...envAt(60), pin: { progressions: {} } }]) {
      const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, env, R.four);
      const next = stepSong(chorus, chorus.section.start + chorus.section.bars, env, R.four);
      expect({ songIndex: next.songIndex, index: next.section.index }).toEqual({ songIndex: 1, index: chorusAt + 1 });
    }
  });

  it('a world opened on song 1 s chorus by the board s pin (song, section, once) plays it, then the break', () => {
    const env: SongEnv = { ...envAt(60), pin: { progressions: {}, song: '1', section: String(chorusAt + 1), once: true } };
    const opened = openSong(START, env, R.four);
    expect({ songIndex: opened.songIndex, index: opened.section.index }).toEqual({ songIndex: 1, index: chorusAt });
    const next = stepSong(opened, opened.section.start + opened.section.bars, env, R.four);
    expect({ songIndex: next.songIndex, index: next.section.index }).toEqual({ songIndex: 1, index: song1.sections.length });
  });

  it('forecasts the break then the next song s first from the chorus: nothing more of song 1', () => {
    const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, onceAt(60), R.four);
    const ahead = forecast(chorus, onceAt(60), R.four);
    expect(ahead.map((s) => s.index)).toEqual([song1.sections.length, 0]);
    expect(ahead[0]).toEqual(stepSong(chorus, chorus.section.start + chorus.section.bars, onceAt(60), R.four).section);
    expect(ahead[0].groups).toEqual([]);
  });

  it("writes every out robot's run end inside the chorus under once", () => {
    const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, onceAt(60), R.four);
    const last = chorus.section.start + chorus.section.bars - 1;
    const sections = [chorus.section, ...forecast(chorus, onceAt(60), R.four)];
    const out = outIn(chorus.section);
    expect(out.length).toBeGreaterThan(0);
    for (const id of out) expect(runEnd(sections, id), id).toBeLessThanOrEqual(last);
  });

  it('without once, some robot out in the chorus runs on past its last bar (so the run end above is once s doing)', () => {
    const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, envAt(60), R.four);
    const last = chorus.section.start + chorus.section.bars - 1;
    const sections = [chorus.section, ...forecast(chorus, envAt(60), R.four)];
    expect(outIn(chorus.section).some((id) => (runEnd(sections, id) ?? 0) > last)).toBe(true);
  });

  // Task 3a: the break under once records the section it follows, and is faded only after a master fade's ending
  // chorus, so the last notes of a listen ring out (spec §1.3, ruling 7).
  describe('a break under once records the section it follows, and is faded only after a fade (Task 3a)', () => {
    /** World 12:68's first song that ends in a master fade. */
    const FADE_SONG = 3;
    const fadeSong = songOf(KEY, FADE_SONG);
    const fadeChorusAt = fadeSong.sections.findIndex((s) => s.type === 'chorus' && !s.ending);
    const endingAt = fadeSong.sections.findIndex((s) => s.ending);
    /** The section laid after `index` of song `songIndex` laid on START, on the bar after its last. */
    const breakAfter = (songIndex: number, index: number, env: SongEnv): LaidSection => {
      const laid = laySongAt({ songIndex, index }, START, env, R.four);
      return stepSong(laid, laid.section.start + laid.section.bars, env, R.four).section;
    };

    it('song 3 is the first song of 12:68 to end in a master fade, with a chorus before its ending chorus, which is its last', () => {
      expect([0, 1, 2].map((n) => songOf(KEY, n).ending)).not.toContain('fade');
      expect(fadeSong.ending).toBe('fade');
      expect(fadeChorusAt).toBeGreaterThanOrEqual(0);
      expect(fadeChorusAt).toBeLessThan(endingAt);
      expect(endingAt).toBe(fadeSong.sections.length - 1);
    });

    it('under once, the break after song 3 s chorus records it, is not faded, and its share is whole on its first bar', () => {
      const gap = breakAfter(FADE_SONG, fadeChorusAt, onceAt(60));
      expect(gap.index).toBe(fadeSong.sections.length);
      expect(gap.after).toBe(fadeChorusAt);
      expect(gap.faded).toBeUndefined();
      expect(songShareOn(gap, gap.start)).toEqual([1, 1]);
      expect(songShareOn(gap, gap.start + gap.bars - 1)).toEqual([1, 1]);
    });

    it('under once, the break after song 3 s ending chorus is faded and records nothing', () => {
      const gap = breakAfter(FADE_SONG, endingAt, onceAt(60));
      expect(gap.index).toBe(fadeSong.sections.length);
      expect(gap.faded).toBe(true);
      expect(gap.after).toBeUndefined();
    });

    it('without once, the break after song 3 s ending chorus is faded and records nothing, as before', () => {
      for (const env of [envAt(60), { ...envAt(60), pin: { progressions: {} } }]) {
        const gap = breakAfter(FADE_SONG, endingAt, env);
        expect(gap.faded).toBe(true);
        expect(gap.after).toBeUndefined();
      }
    });

    it('without once, no section stepped to across song 3 records a section it follows', () => {
      for (let index = 0; index <= fadeSong.sections.length; index += 1) {
        expect(breakAfter(FADE_SONG, index, envAt(60)).after, `after ${index}`).toBeUndefined();
      }
    });

    it('two breaks on the same bar under one pin, after two different sections, each record their own', () => {
      const other = fadeChorusAt === 0 ? 1 : 0;
      const chorus = laySongAt({ songIndex: FADE_SONG, index: fadeChorusAt }, START, onceAt(60), R.four);
      const end = chorus.section.start + chorus.section.bars;
      const otherBars = laySongAt({ songIndex: FADE_SONG, index: other }, START, onceAt(60), R.four).section.bars;
      const first = laySongAt({ songIndex: FADE_SONG, index: other }, end - otherBars, onceAt(60), R.four);
      expect(first.section.start + first.section.bars).toBe(end);
      const fromChorus = stepSong(chorus, end, onceAt(60), R.four).section;
      const fromOther = stepSong(first, end, onceAt(60), R.four).section;
      expect(fromChorus.start).toBe(fromOther.start);
      expect(fromChorus.after).toBe(fadeChorusAt);
      expect(fromOther.after).toBe(other);
    });

    it('the forecast from song 3 s chorus under once holds the break the step lays, its record included', () => {
      const chorus = laySongAt({ songIndex: FADE_SONG, index: fadeChorusAt }, START, onceAt(60), R.four);
      const ahead = forecast(chorus, onceAt(60), R.four);
      expect(ahead[0]).toEqual(stepSong(chorus, chorus.section.start + chorus.section.bars, onceAt(60), R.four).section);
      expect(ahead[0].after).toBe(fadeChorusAt);
    });
  });

  // Task 3b: a break holds the chord the section it follows ended on, so a note sounded in it takes its letter from
  // the chord the listen ended on (spec §1.3).
  describe('a break holds the chord the section it follows ended on (Task 3b)', () => {
    const chorusChords = song1.sections[chorusAt].chords;
    const lastChords = song1.sections[song1.sections.length - 1].chords;
    const chorusLast = heard(chorusChords[chorusChords.length - 1]);
    const chorusFirst = heard(chorusChords[0]);
    const songLast = heard(lastChords[lastChords.length - 1]);
    /** The break laid after song 1's chorus under once. */
    const chorusBreak = (): SongState => {
      const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, onceAt(60), R.four);
      return stepSong(chorus, chorus.section.start + chorus.section.bars, onceAt(60), R.four);
    };

    it("song 1 s chorus ends on a chord that is neither the song s last nor the chorus s first, so the test tells them apart", () => {
      expect(chorusLast).not.toBe(songLast);
      expect(chorusLast).not.toBe(chorusFirst);
    });

    it('under once, chordAt through the break after song 1 s chorus is the chorus s last chord, on its first bar and its last', () => {
      const gap = chorusBreak();
      expect(gap.section.after).toBe(chorusAt);
      for (const measure of [gap.section.start, gap.section.start + gap.section.bars - 1]) {
        expect(heard(chordAt(gap, measure, onceAt(60))), `${measure}`).toBe(chorusLast);
      }
    });

    it('the break s held section is the one its after names, else the song s last', () => {
      const gap = chorusBreak().section;
      expect(heldSection(song1.sections, gap)).toBe(song1.sections[chorusAt]);
      expect(heldSection(song1.sections, { ...gap, after: undefined })).toBe(song1.sections[song1.sections.length - 1]);
    });

    // Task 3c (from the review of Tasks 1 to 3b): the walk stepNotes takes one measure ahead of the tick, and an
    // `after` laid under one pin read under another whose song has fewer sections.
    it('under once, chordAt walked from the chorus into the break after it is the chorus s last chord (Task 3c)', () => {
      const chorus = laySongAt({ songIndex: 1, index: chorusAt }, START, onceAt(60), R.four);
      const gap = chorusBreak().section;
      for (const measure of [gap.start, gap.start + gap.bars - 1]) {
        expect(heard(chordAt(chorus, measure, onceAt(60))), `${measure}`).toBe(chorusLast);
      }
    });

    it('a break whose after its song has no section at holds the song s last section, at both ends (Task 3c)', () => {
      const last = song1.sections[song1.sections.length - 1];
      for (const after of [song1.sections.length, song1.sections.length + 3, -1]) {
        expect(heldSection(song1.sections, { after }), `after ${after}`).toBe(last);
      }
    });

    it('chordAt in a break whose after its song has no section at is the song s last chord, and does not throw (Task 3c)', () => {
      const gap: SongState = {
        songIndex: 1,
        section: { index: song1.sections.length, start: 300, bars: 9, hold: 4, map: [], take: 0, groups: [], singers: [], after: song1.sections.length },
      };
      for (const measure of [300, 308]) {
        expect(heard(chordAt(gap, measure, envAt(60))), `${measure}`).toBe(songLast);
      }
    });
  });
});

// ========================================
// THE LAID SECTION'S MAP, TAKE AND GROUPS (docs/specs/HOW_BUSY.md §1.4, §1.5, A8; Task 12)
// ========================================

describe('a laid section holds its map, its take and its groups (HOW_BUSY Task 12)', () => {
  /** A bound no walk below reaches: four songs at 120 BPM are a few hundred measures. */
  const WALK_CAP = 5_000;

  /** Every state stepSong hands back from the opener laid on measure 0 through the first section of song `songs`, at
   *  a steady env and roster. Walks the measures up to WALK_CAP, so a broken step fails rather than hangs. */
  function walkLaid(env: SongEnv, roster: CastRobot[], songs = 4): SongState[] {
    const seen = [openSong(0, env, roster)];
    for (let m = 1; m <= WALK_CAP && seen[seen.length - 1].songIndex < songs; m += 1) {
      const next = stepSong(seen[seen.length - 1], m, env, roster);
      if (next !== seen[seen.length - 1]) seen.push(next);
    }
    expect(seen[seen.length - 1].songIndex, `${env.worldKey} @${env.bpm}`).toBe(songs);
    return seen;
  }

  /** The grid's first worlds, two tempos either side of the 80 BPM hold step, and rosters of four groups and of three.
   *  Forty-eight worlds since Gate R2's shorter walks (24 drew no borrower whose neighbour has a group not out on its
   *  edge bar). */
  const SWEEP = WORLD_KEYS.slice(0, 48).flatMap((worldKey) =>
    [60, 120].flatMap((bpm) => [R.four, R.two, R.none].map((roster) => ({ env: { bpm, worldKey }, roster }))),
  );
  const walks = () => SWEEP.map(({ env, roster }) => ({ env, roster, laid: walkLaid(env, roster) }));

  /** The section a laid section follows (CHORD_GRAMMAR Task 40b): the one before it in its song, passing over a borrower
   *  of the next, as the walk laid it; none for a song's first section. */
  function followedIn(laid: SongState[], at: number, worldKey: string): SongState | undefined {
    const { songIndex } = laid[at];
    for (let i = at - 1; i >= 0 && laid[i].songIndex === songIndex; i -= 1) {
      const type = songOf(worldKey, songIndex).sections[laid[i].section.index].type;
      const row = CAST_ROWS[type];
      if (!('borrows' in row) || row.borrows !== 'next') return laid[i];
    }
    return undefined;
  }

  /** The groups out on a laid section's last bar, by their robots. */
  const heldOn = (section: LaidSection) => groupsOutOn(section, section.start + section.bars - 1).map((g) => g.ids);

  it('a section with a group of its own holds the map sectionMapsOf gives at its song s place, and the groups and take layGroups gives', () => {
    let partway = 0;
    let own = 0;
    let fades = 0;
    let checked = 0;
    let playedOn = 0;
    for (const { env, roster, laid } of walks()) {
      laid.forEach(({ songIndex, section }, at) => {
        const song = songOf(env.worldKey, songIndex);
        const type = song.sections[section.index]?.type;
        // The ending chorus is outside the song map, read in THE_CATALOGUE Task 15's block.
        if (type === undefined || song.sections[section.index].ending) return;
        const where = `${env.worldKey} @${env.bpm} song ${songIndex} ${section.index} ${type}`;
        const place = songPlace(env.worldKey, songIndex);
        const map = sectionMapsOf(env.worldKey, place, mapSectionsOf(song), CLASSIC_SONG)[section.index];
        expect(section.map, where).toEqual(map);
        if ('borrows' in CAST_ROWS[type]) return;
        const dealt = dealtOf(env.worldKey, songIndex, roster);
        const groups = songGroups(dealt, songIndex, { song, index: section.index });
        const input = { worldKey: env.worldKey, place, index: section.index, type, start: section.start, bars: section.bars, map, bpm: env.bpm, groups };
        // Task 40b: the groups out on the last bar of the section it follows, as the walk laid it.
        const followed = followedIn(laid, at, env.worldKey);
        const want = layGroups(followed ? { ...input, held: heldOn(followed.section) } : input);
        expect({ groups: section.groups, take: section.take }, where).toEqual(want);
        if (JSON.stringify(want) !== JSON.stringify(layGroups(input))) playedOn += 1;
        // The group in front is the section's own group, as castOf finds it.
        expect(section.groups[0].ids, where).toEqual(castOf(song, section.index, castGroups(dealt, songIndex)));
        checked += 1;
        partway += section.groups.filter((g) => g.from > section.start || g.to < section.start + section.bars - 1).length;
        own += section.groups.filter((g) => g.own).length;
        fades += section.groups.filter((g) => g.fadeBars !== undefined).length;
      });
    }
    // Not vacuous: groups behind joined and left partway, some on their own melodies, some fading in, and a group
    // before played on.
    expect(checked).toBeGreaterThan(1000);
    expect(partway).toBeGreaterThan(0);
    expect(own).toBeGreaterThan(0);
    expect(fades).toBeGreaterThan(0);
    expect(playedOn).toBeGreaterThan(50);
  });

  it('keeps a robot out over every join inside a song, so only a song s last section goes home to nothing (CHORD_GRAMMAR Task 40b)', () => {
    let joins = 0;
    let handedOver = 0;
    let ranOn = 0;
    for (const { env, laid } of walks()) {
      laid.forEach(({ songIndex, section }, at) => {
        const before = laid[at - 1];
        const sections = songOf(env.worldKey, songIndex).sections.length;
        // A song's first section follows the break, and the break follows the song's last.
        if (!before || before.songIndex !== songIndex || section.index >= sections) return;
        const where = `${env.worldKey} @${env.bpm} song ${songIndex} ${before.section.index} -> ${section.index}`;
        const leaving = outOn(before.section, before.section.start + before.section.bars - 1);
        const arriving = outOn(section, section.start);
        const kept = leaving.filter((id) => arriving.includes(id));
        expect(kept, where).not.toEqual([]);
        joins += 1;
        if (!arriving.includes(before.section.groups[0].ids[0])) return;
        if (section.groups[0].ids.join() === before.section.groups[0].ids.join()) return;
        // The leaving section's group in front out in the arriving one, behind: its run goes on over the join.
        handedOver += 1;
        const id = before.section.groups[0].ids[0];
        const run = runEnd(laid.slice(at - 1).map((s) => s.section), id)!;
        expect(run, where).toBeGreaterThanOrEqual(section.start);
        if (run < section.start + section.bars - 1) ranOn += 1;
      });
    }
    // Not vacuous: over a thousand joins, the group in front handed over at many, and leaving partway after at some.
    expect(joins).toBeGreaterThan(1000);
    expect(handedOver).toBeGreaterThan(50);
    expect(ranOn).toBeGreaterThan(10);
  });

  it('a borrower holds the groups its neighbour, as laid, has out on its edge bar, for its whole length, with the neighbour s take and no fade', () => {
    const types = new Map<SectionType, number>();
    let edgeMattered = 0;
    let behind = 0;
    for (const { env, laid } of walks()) {
      laid.forEach(({ songIndex, section }, at) => {
        const type = songOf(env.worldKey, songIndex).sections[section.index]?.type;
        if (type === undefined) return;
        const row = CAST_ROWS[type];
        if (!('borrows' in row)) return;
        const where = `${env.worldKey} @${env.bpm} song ${songIndex} ${section.index} ${type}`;
        // The walk ends on a song's first section: a verse intro there has its verse past the walk.
        if (row.borrows === 'next' && at === laid.length - 1) return;
        const beside = laid[row.borrows === 'next' ? at + 1 : at - 1];
        expect([beside.songIndex, beside.section.index], where).toEqual([songIndex, section.index + (row.borrows === 'next' ? 1 : -1)]);
        const neighbour = beside.section;
        const edge = row.borrows === 'next' ? neighbour.start : neighbour.start + neighbour.bars - 1;
        const out = groupsOutOn(neighbour, edge);
        const want: LaidGroup[] = out.map((g) => ({
          ids: g.ids,
          from: section.start,
          to: section.start + section.bars - 1,
          weight: g.weight,
          ...(g.own ? { own: true as const } : {}),
        }));
        expect(section.groups, where).toEqual(want);
        expect(section.take, where).toBe(neighbour.take);
        expect(section.groups[0].ids, where).toEqual(neighbour.groups[0].ids);
        types.set(type, (types.get(type) ?? 0) + 1);
        if (out.length < neighbour.groups.length) edgeMattered += 1;
        if (section.groups.length > 1) behind += 1;
      });
    }
    // Not vacuous: every kind of borrower (the outro and the four connectors the joins lay, CHORD_GRAMMAR §1.7),
    // groups behind borrowed, and a neighbour's group not out on its edge bar left out.
    expect([...types.keys()].sort()).toEqual(['chorusIntro', 'chorusOutro', 'outro', 'verseIntro', 'verseOutro']);
    expect(behind).toBeGreaterThan(0);
    expect(edgeMattered).toBeGreaterThan(0);
  });

  it('the gap has no map and no groups', () => {
    let gaps = 0;
    for (const { env, laid } of walks().slice(0, 12)) {
      for (const { songIndex, section } of laid) {
        if (section.index !== songOf(env.worldKey, songIndex).sections.length) continue;
        expect([section.map, section.groups], `${env.worldKey} song ${songIndex}`).toEqual([[], []]);
        gaps += 1;
      }
    }
    expect(gaps).toBeGreaterThan(12);
  });

  it('keeps its map, take and groups through a tempo drag, a company edit and a theme change inside it; the next is laid from those then', () => {
    const opened = openSong(0, envAt(60), R.four);
    const kept = structuredClone(opened);
    const moved = R.four.map((r) => (r.id === 'r6' ? { ...r, companyId: 'co-B' } : r));
    const changed: SongEnv = { ...envAt(170), bands: TRENCH_SONG };
    const end = opened.section.bars;
    for (let m = 1; m < end; m += 1) expect(stepSong(opened, m, changed, moved), `${m}`).toBe(opened);
    expect(opened).toEqual(kept);
    const next = stepSong(opened, end, changed, moved);
    expect(next.section).toEqual(expectedSection(0, 1, end, 170, moved, TRENCH_SONG));
    // Not vacuous: the theme moved the next section's map and the edit its groups.
    expect(next.section.map).not.toEqual(expectedSection(0, 1, end, 170, moved).map);
    expect(next.section.groups[0].ids).toContain('r6');
  });

  it('lays Classic s maps with no bands handed in, and a theme s songs and maps from its bands', () => {
    for (const worldKey of WORLD_KEYS.slice(0, 12)) {
      const plain = walkLaid({ bpm: 120, worldKey }, R.four, 2);
      const classic = walkLaid({ bpm: 120, worldKey, bands: CLASSIC_SONG }, R.four, 2);
      const trench = walkLaid({ bpm: 120, worldKey, bands: TRENCH_SONG }, R.four, 2);
      expect(plain, worldKey).toEqual(classic);
      for (const { songIndex, section } of trench) {
        // The theme's songs (its bands walk their chords, CHORD_GRAMMAR Task 33), so its sections' bars, and its maps.
        const song = songOf(worldKey, songIndex, undefined, TRENCH_SONG);
        if (section.index === song.sections.length) continue;
        const laidFrom = song.sections[section.index];
        expect(section.bars, `${worldKey} song ${songIndex} ${section.index}`).toBe(chordsOf(laidFrom) * holdFor(120) * laidFrom.passes);
        if (laidFrom.ending) continue;
        const want = sectionMapsOf(worldKey, songPlace(worldKey, songIndex), mapSectionsOf(song), TRENCH_SONG)[section.index];
        expect(section.map, `${worldKey} song ${songIndex} ${section.index}`).toEqual(want);
      }
      expect(trench.map((s) => s.section.map), worldKey).not.toEqual(classic.map((s) => s.section.map));
    }
  });

  it('forecast equals what stepSong then lays, groups and all, under a theme, at another tempo and roster', () => {
    const env: SongEnv = { bpm: 120, worldKey: KEY, bands: TRENCH_SONG };
    const laid = walkLaid(env, R.two, 3);
    const lastFirst = laid.map((s, i) => (s.section.index === 0 ? i : -1)).filter((i) => i >= 0).pop()!;
    for (let i = 0; i < lastFirst; i += 1) {
      const nextFirst = laid.findIndex((s, j) => j > i && s.section.index === 0);
      expect(forecast(laid[i], env, R.two), `from ${i}`).toEqual(laid.slice(i + 1, nextFirst + 1).map((s) => s.section));
    }
  });

  it('lays each section of each song as its own on a bar, whichever section had been laid on that bar before', () => {
    const env = envAt(120);
    const intro = openSong(0, env, R.four).section;
    // The opener's intro handed in as song 0's, as song 1's and as song 0's second section: the section after each is
    // laid on the same bar.
    const after0 = stepSong({ songIndex: 0, section: intro }, intro.bars, env, R.four);
    const after1 = stepSong({ songIndex: 1, section: intro }, intro.bars, env, R.four);
    const afterSecond = stepSong({ songIndex: 0, section: { ...intro, index: 1 } }, intro.bars, env, R.four);
    expect(after0).toEqual({ songIndex: 0, section: expectedSection(0, 1, intro.bars, 120, R.four) });
    expect(after1).toEqual({ songIndex: 1, section: expectedSection(1, 1, intro.bars, 120, R.four) });
    expect(afterSecond).toEqual({ songIndex: 0, section: expectedSection(0, 2, intro.bars, 120, R.four) });
    expect(after1.section).not.toEqual(after0.section);
    expect(afterSecond.section).not.toEqual(after0.section);
  });

  it('hands back a copy: changing a laid section leaves the next one laid the same way unchanged', () => {
    const opened = openSong(0, envAt(120), R.four);
    const ahead = forecast(opened, envAt(120), R.four);
    const kept = structuredClone({ opened, ahead });
    for (const section of [opened.section, ...ahead]) {
      section.map.push(1);
      section.groups[0]?.ids.push('x');
      section.groups.push({ ids: ['x'], from: 0, to: 0, weight: 1 });
      section.singers.push({ id: 'x', cast: 'main', from: 0, to: 0 });
    }
    expect(openSong(0, envAt(120), R.four)).toEqual(kept.opened);
    expect(forecast(kept.opened, envAt(120), R.four)).toEqual(kept.ahead);
  });

  it('lays each section its own singers, and the gap none: nobody is out in the break (THE_SINGER Task 37)', () => {
    const lists = new Set<unknown>();
    let singing = 0;
    for (const { env, laid } of walks().slice(0, 12)) {
      for (const state of laid) {
        if (state.section.index === songOf(env.worldKey, state.songIndex).sections.length) {
          expect(state.section.singers).toEqual([]);
        }
        lists.add(state.section.singers);
        singing += state.section.singers.length;
      }
    }
    expect(singing).toBeGreaterThan(0);
    expect(lists.size).toBeGreaterThan(12);
  });

  it('is plain JSON: every laid section round-trips through JSON.stringify', () => {
    for (const { laid } of walks().slice(0, 12)) {
      for (const state of laid) expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
    }
  });
});

// ========================================
// A ROBOT'S SPELL, ITS RUN AND ITS ENTRANCE (HOW_BUSY §1.11)
// ========================================

/** A section laid out on `start` for `bars`, each of `spells` a group out from its first bar to its last: what spellOf,
 *  runEnd and entranceOf read. With no spells, a gap. */
const spelled = (start: number, bars: number, ...spells: [ids: string[], from: number, to: number][]): LaidSection => ({
  index: 0,
  start,
  bars,
  hold: 1,
  map: spells.length > 0 ? [50, 50] : [],
  take: spells.length > 0 ? 1 : 0,
  groups: spells.map(([ids, from, to]) => ({ ids, from, to, weight: 1 })),
  singers: [],
});

/** World -23:69's opener at 80 BPM (a hold of 2, the lead 8 bars) laid by the form from bar 100 on seven robots,
 *  two of company A, two of B, one of C and two freelancers, with the forecast from its intro: the fixture case pins
 *  its spells. Its chorus lays a group that leaves partway, its chorus outro leaves that group out, and its verse lays
 *  one that joins partway. (World 4:18 until the joins, CHORD_GRAMMAR Task 14: its connectors moved 4:18's maps and
 *  left nothing partway there; -64:-114 until the bands, Task 33, which walked its opener with no connector; -89:171
 *  until the bV7 strike, Task 40, which joined its chorus to its verse with no connector. -23:69 lays the same
 *  pattern, C out only at the end of the opener, and song 1 opens on a verse with C out where -89:171's intro had the
 *  freelancers.) */
const SPELL_ENV: SongEnv = { bpm: 80, worldKey: '-23:69' };
const SPELL_ROSTER: CastRobot[] = (
  [['a1', 'A'], ['a2', 'A'], ['b1', 'B'], ['b2', 'B'], ['c1', 'C'], ['f1', undefined], ['f2', undefined]] as const
).map(([id, companyId]) => ({ id, companyId }));
const SPELLS: LaidSection[] = (() => {
  const song = openSong(100, SPELL_ENV, SPELL_ROSTER);
  return [song.section, ...forecast(song, SPELL_ENV, SPELL_ROSTER)];
})();

describe("a robot's spell, run and entrance on world -23:69 (HOW_BUSY Task 13)", () => {
  it('the fixture: the opener of world -23:69 from bar 100 at 80 BPM, each section its groups and their spells', () => {
    const A = ['a1', 'a2'];
    const B = ['b1', 'b2'];
    const C = ['c1'];
    expect(songOf(SPELL_ENV.worldKey, 0).sections.map((s) => s.type)).toEqual([
      'intro', 'chorus', 'chorusOutro', 'verse', 'verseOutro', 'chorus', 'outro',
    ]);
    // THE_SINGER Task 37: the two freelancers are the song's singers (f1 the main, f2 the chorus singer), so the groups
    // are dealt without them. The freelancers' group is empty and falls back to the verse's, company B, and company C
    // takes the chorus's partway spell (was F's, 120 to 138). The singers' spells are the second expectation.
    expect(SPELLS.map((s) => [s.index, s.start, s.bars, s.groups.map((g) => [g.ids, g.from, g.to])])).toEqual([
      [0, 100, 20, [[B, 100, 119]]],
      [1, 120, 30, [[A, 120, 149], [B, 120, 149], [C, 120, 138]]],
      [2, 150, 4, [[A, 150, 153], [B, 150, 153]]],
      [3, 154, 20, [[B, 154, 173], [A, 162, 173]]],
      [4, 174, 4, [[B, 174, 177], [A, 174, 177]]],
      [5, 178, 30, [[A, 178, 207], [B, 178, 207], [C, 178, 207]]],
      [6, 208, 10, [[A, 208, 217], [B, 208, 217], [C, 208, 217]]],
      [7, 218, 2, []],
      [0, 220, 30, [[C, 220, 249]]],
    ]);
    expect(SPELLS.map((s) => [s.index, s.singers.map((g) => [g.id, g.cast, g.from, g.to])])).toEqual([
      [0, [['f1', 'main', 100, 119]]],
      [1, [['f1', 'main', 120, 149], ['f2', 'chorus', 120, 149]]],
      [2, [['f1', 'main', 150, 153], ['f2', 'chorus', 150, 153]]],
      [3, [['f1', 'main', 154, 173]]],
      [4, [['f1', 'main', 174, 177]]],
      [5, [['f1', 'main', 178, 207], ['f2', 'chorus', 178, 207]]],
      [6, [['f1', 'main', 208, 217], ['f2', 'chorus', 208, 217]]],
      [7, []],
      [0, [['f1', 'main', 220, 249]]],
    ]);
  });
});

describe('spellOf (HOW_BUSY §1.11)', () => {
  it('is the first and last bar of the spell of the group the robot is in', () => {
    const section = spelled(0, 20, [['x', 'y'], 0, 19], [['z'], 6, 13]);
    expect(spellOf(section, 'y')).toEqual({ from: 0, to: 19 });
    expect(spellOf(section, 'z')).toEqual({ from: 6, to: 13 });
    // The chorus singer f2 is out for the whole chorus (THE_SINGER Task 37; was the freelancers' group, 120 to 138).
    expect(spellOf(SPELLS[1], 'f2')).toEqual({ from: 120, to: 149 });
    expect(spellOf(SPELLS[3], 'a1')).toEqual({ from: 162, to: 173 });
  });

  it('is none for a robot in no group of the section, and for everyone in a gap', () => {
    expect(spellOf(spelled(0, 20, [['x'], 0, 19]), 'z')).toBeUndefined();
    expect(spellOf(spelled(0, 4), 'x')).toBeUndefined();
    expect(spellOf(SPELLS[0], 'a1')).toBeUndefined();
    expect(spellOf(SPELLS[2], 'c1')).toBeUndefined();
    expect(spellOf(SPELLS[7], 'a1')).toBeUndefined();
    expect(spellOf(SPELLS[7], 'f1')).toBeUndefined();
  });

  it('is a singer s spell where the robot sings in the section, the main singer the whole of it (THE_SINGER Task 37)', () => {
    expect(spellOf(SPELLS[2], 'f1')).toEqual({ from: 150, to: 153 });
  });
});

describe('runEnd (HOW_BUSY §1.11)', () => {
  it("is its spell's last bar when that ends partway, whatever the next section has", () => {
    expect(runEnd([spelled(0, 20, [['x'], 0, 19], [['y'], 0, 12]), spelled(20, 10, [['x', 'y'], 20, 29])], 'y')).toBe(12);
    // The main singer f1 is out from the chorus to the song's last bar, through the chorus outro, the verse and the last
    // chorus (THE_SINGER Task 37; the freelancers' group left on 138).
    expect(runEnd(SPELLS.slice(1), 'f1')).toBe(217);
  });

  it("runs on through the next section's spell when this one ends on its section's last bar and that one starts on its first", () => {
    expect(runEnd([spelled(0, 20, [['x'], 4, 19]), spelled(20, 10, [['x'], 20, 29]), spelled(30, 10, [['x'], 30, 34])], 'x')).toBe(34);
    // Company A joins the verse on 162 and stays to its end; the verse outro, the last chorus and the outro have it
    // out whole.
    expect(runEnd(SPELLS.slice(3), 'a1')).toBe(217);
    expect(runEnd(SPELLS.slice(3), 'b2')).toBe(217);
    // The main singer's intro spell ends on 119 and its chorus spell starts on 120, its first bar: it runs on to 217.
    expect(runEnd(SPELLS, 'f1')).toBe(217);
  });

  it('stops at a spell in the next section that starts partway', () => {
    expect(runEnd([spelled(0, 20, [['x'], 0, 19]), spelled(20, 10, [['y'], 20, 29], [['x'], 24, 29])], 'x')).toBe(19);
    // Company A's chorus and its chorus outro end on 153 and its verse spell starts on 162.
    expect(runEnd(SPELLS.slice(1), 'a2')).toBe(153);
  });

  it('stops where the next section has no spell for the robot, and at the gap', () => {
    expect(runEnd([spelled(0, 20, [['x'], 0, 19]), spelled(20, 10, [['y'], 20, 29])], 'x')).toBe(19);
    expect(runEnd([spelled(0, 20, [['x'], 0, 19]), spelled(20, 4), spelled(24, 10, [['x'], 24, 33])], 'x')).toBe(19);
    // Company C is out for the whole of the last chorus and the outro, and nobody is out in the break.
    expect(runEnd(SPELLS.slice(5), 'c1')).toBe(217);
  });

  it('ends on the last section when every section has the robot out to its end', () => {
    expect(runEnd([spelled(0, 10, [['x'], 0, 9])], 'x')).toBe(9);
    expect(runEnd([spelled(0, 10, [['x'], 0, 9]), spelled(10, 10, [['x'], 10, 19])], 'x')).toBe(19);
  });

  it('is none for a robot with no spell in the first section, and for everyone in a gap, whatever comes after', () => {
    expect(runEnd([spelled(0, 20, [['y'], 0, 19]), spelled(20, 10, [['x'], 20, 29])], 'x')).toBeUndefined();
    expect(runEnd([spelled(0, 4), spelled(4, 10, [['x'], 4, 13])], 'x')).toBeUndefined();
  });
});

describe('entranceOf (HOW_BUSY §1.11)', () => {
  it('is the first bar of a spell later in the section playing, before any in the sections to come', () => {
    expect(entranceOf([spelled(0, 20, [['x'], 0, 19], [['y'], 12, 19]), spelled(20, 10, [['y'], 20, 29])], 'y', 3)).toBe(12);
    // Company A joins the verse on 162, not the verse outro on 174.
    expect(entranceOf(SPELLS.slice(3), 'a1', 157)).toBe(162);
  });

  it('passes a spell over in the section playing, for the first in the sections to come', () => {
    expect(entranceOf([spelled(0, 20, [['x'], 0, 19], [['y'], 0, 8]), spelled(20, 10, [['y'], 20, 29])], 'y', 10)).toBe(20);
    // The main singer f1 is out on 140 already: its spell from the chorus's first bar is still running (THE_SINGER Task 37).
    expect(entranceOf(SPELLS.slice(1), 'f1', 140)).toBe(120);
    // Company C's chorus spell ends on 138, so on 140 its next spell is the last chorus's.
    expect(entranceOf(SPELLS.slice(1), 'c1', 140)).toBe(178);
    // Company B's intro spell ends on 119: on 120 its next is the chorus's.
    expect(entranceOf(SPELLS, 'b1', 120)).toBe(120);
    // The next song's first section is one of the sections to come.
    expect(entranceOf(SPELLS.slice(7), 'c1', 219)).toBe(220);
  });

  it('holds a spell to its last bar: on it, the spell is not over yet; after it, it is', () => {
    const sections = [spelled(0, 20, [['x'], 0, 19], [['y'], 0, 8]), spelled(20, 10, [['y'], 20, 29])];
    expect(entranceOf(sections, 'y', 8)).toBe(0);
    expect(entranceOf(sections, 'y', 9)).toBe(20);
  });

  it('is none when no spell is to come, or there is no section', () => {
    expect(entranceOf([spelled(0, 20, [['x'], 0, 19], [['y'], 0, 8])], 'y', 9)).toBeUndefined();
    expect(entranceOf([spelled(0, 20, [['x'], 0, 19]), spelled(20, 4)], 'z', 0)).toBeUndefined();
    expect(entranceOf([], 'x', 0)).toBeUndefined();
    // The break has nobody out: from inside it the only section is the gap, and the main singer's next spell is song 1's
    // first bar, 220 (THE_SINGER Task 37).
    expect(entranceOf(SPELLS.slice(7, 8), 'f1', 218)).toBeUndefined();
    expect(entranceOf(SPELLS.slice(6), 'f1', 218)).toBe(220);
  });
});

// ========================================
// THE SINGERS' SPELLS (THE_SINGER Task 35)
// ========================================

/** A laid section with the singers `[id, cast, from, to]` laid on it, main first. */
const sang = (section: LaidSection, ...singers: [id: string, cast: 'main' | 'chorus' | 'bridge', from: number, to: number][]): LaidSection => ({
  ...section,
  singers: singers.map(([id, cast, from, to]) => ({ id, cast, from, to })),
});

describe("the singers' spells (THE_SINGER Task 35): spellOf, runEnd and entranceOf read them", () => {
  it("spellOf answers a singer's spell where the robot is one of the section's singers, and a group's as before", () => {
    const section = sang(spelled(0, 20, [['x'], 0, 19]), ['m', 'main', 0, 19], ['c', 'chorus', 4, 9]);
    expect(spellOf(section, 'm')).toEqual({ from: 0, to: 19 });
    expect(spellOf(section, 'c')).toEqual({ from: 4, to: 9 });
    expect(spellOf(section, 'x')).toEqual({ from: 0, to: 19 });
  });

  it('spellOf is none for a robot in neither a group nor the singers, and for a singer laid nowhere', () => {
    const section = sang(spelled(0, 20, [['x'], 0, 19]), ['m', 'main', 0, 19]);
    expect(spellOf(section, 'z')).toBeUndefined();
    expect(spellOf(spelled(0, 20), 'm')).toBeUndefined();
  });

  it('runEnd of a main singer laid in every section of a song is the song\'s last bar', () => {
    const sections = SPELLS.slice(0, 7).map((s) => sang(s, ['m', 'main', s.start, s.start + s.bars - 1]));
    expect(runEnd(sections, 'm')).toBe(217);
  });

  it('entranceOf a chorus singer is its chorus\'s first bar', () => {
    const verse = spelled(0, 20);
    const chorus = sang(spelled(20, 10), ['c', 'chorus', 20, 29]);
    expect(entranceOf([verse, chorus], 'c', 0)).toBe(20);
    expect(entranceOf([verse, chorus], 'c', 20)).toBe(20);
  });
});


describe('the singers laid, the cast dealt without them (THE_SINGER Task 37)', () => {
  /** The opener's song 0 at `env` from measure 0, as the step and the forecast lay it: its sections, then the gap. */
  const songZeroOf = (env: SongEnv, roster: CastRobot[]): LaidSection[] => {
    const first = openSong(0, env, roster);
    return [first.section, ...forecast(first, env, roster)].slice(0, songOf(env.worldKey, 0).sections.length + 1);
  };

  it("a laid section's groups hold none of its song's singers, and its singers are laySingers' for it", () => {
    const leaks: string[] = [];
    const mismatches: string[] = [];
    const emptied: string[] = [];
    let checked = 0;
    let singing = 0;
    for (const worldKey of WORLD_KEYS.slice(0, 40)) {
      for (const roster of [R.four, R.three, R.two, R.one, R.none]) {
        for (const bpm of [60, 120]) {
          const env: SongEnv = { bpm, worldKey };
          const song = songOf(worldKey, 0);
          const casting = castingOf(worldKey, songPlace(worldKey, 0), roster);
          const singerIds = Object.values(casting.singers);
          songZeroOf(env, roster).forEach((laid) => {
            const where = `${worldKey} @${bpm} section ${laid.index}`;
            const held = laid.groups.flatMap((group) => group.ids);
            if (singerIds.some((id) => held.includes(id))) leaks.push(where);
            if (laid.index < song.sections.length) {
              if (laid.groups.length === 0) emptied.push(where);
              if (JSON.stringify(laid.singers) !== JSON.stringify(laySingers(casting, song, laid.index, laid))) mismatches.push(where);
            }
            singing += laid.singers.length;
            checked += 1;
          });
        }
      }
    }
    expect(leaks).toEqual([]);
    expect(emptied).toEqual([]);
    expect(mismatches).toEqual([]);
    // Not vacuous: sections were laid, and singers were laid among them.
    expect(checked).toBeGreaterThan(500);
    expect(singing).toBeGreaterThan(500);
  });

  it('no group of a section is empty under cast:one, cast:two or cast:three, in the grid (THE_SINGER Task 37)', () => {
    const emptied: string[] = [];
    const leaks: string[] = [];
    let checked = 0;
    for (const cast of ['one', 'two', 'three'] as const) {
      const pin: SongPin = { progressions: {}, cast };
      for (const worldKey of WORLD_KEYS) {
        for (const roster of [R.four, R.two, R.none, R.one]) {
          const env: SongEnv = { bpm: 60, worldKey, pin };
          const song = songOf(worldKey, 0, pin);
          const sung = new Set(Object.values(castingOf(worldKey, songPlace(worldKey, 0), roster, pin).singers));
          const first = openSong(0, env, roster);
          for (const laid of [first.section, ...forecast(first, env, roster)].slice(0, song.sections.length)) {
            const where = `${cast} ${worldKey} section ${laid.index}`;
            if (laid.groups.length === 0) emptied.push(where);
            if (laid.groups.some((group) => group.ids.some((id) => sung.has(id)))) leaks.push(where);
            checked += 1;
          }
        }
      }
    }
    expect(emptied).toEqual([]);
    expect(leaks).toEqual([]);
    expect(checked).toBeGreaterThan(1000);
  }, 120_000);

  it('a section laid after a roster change has the new singers, and the sections laid before it keep theirs', () => {
    const env: SongEnv = { bpm: 120, worldKey: KEY };
    const before = openSong(0, env, R.none);
    expect(before.section.singers.find((s) => s.cast === 'main')?.id).toBe('r0');
    // Robot r0 joins a company: the first freelancer without one, r1, is the main singer from the next section on.
    const joined: CastRobot[] = R.none.map((robot) => (robot.id === 'r0' ? { ...robot, companyId: 'co-Z' } : robot));
    const after = stepSong(before, before.section.start + before.section.bars, env, joined);
    expect(after.section.singers.find((s) => s.cast === 'main')?.id).toBe('r1');
    expect(before.section.singers.find((s) => s.cast === 'main')?.id).toBe('r0');
    expect(after.section.groups.flatMap((group) => group.ids)).not.toContain('r1');
  });

  /** The opener's song 0 as the live step lays it, a section at a time: each state `stepSong` hands back on the bar line
   *  after the one before, through the gap. */
  const liveRun = (env: SongEnv, roster: CastRobot[]): SongState[] => {
    const run = [openSong(0, env, roster)];
    const count = songOf(env.worldKey, 0).sections.length + 1;
    while (run.length < count) {
      const last = run[run.length - 1];
      run.push(stepSong(last, last.section.start + last.section.bars, env, roster));
    }
    return run;
  };

  it('the forecast and the live read agree on a singer\'s spell past the section playing, and on its run', () => {
    const disagree: string[] = [];
    let spells = 0;
    let runs = 0;
    for (const worldKey of WORLD_KEYS.slice(0, 40)) {
      for (const roster of [R.four, R.two, R.none]) {
        for (const bpm of [60, 120]) {
          const env: SongEnv = { bpm, worldKey };
          const live = liveRun(env, roster);
          const singerIds = Object.values(castingOf(worldKey, songPlace(worldKey, 0), roster).singers);
          for (let i = 0; i < live.length - 1; i += 1) {
            const ahead = forecast(live[i], env, roster);
            ahead.forEach((section, j) => {
              const seen = live[i + 1 + j]?.section;
              if (!seen) return;
              const where = `${worldKey} @${bpm} from ${i} to ${i + 1 + j}`;
              if (JSON.stringify(section.singers) !== JSON.stringify(seen.singers)) disagree.push(`${where}: singers`);
              for (const id of singerIds) {
                if (JSON.stringify(spellOf(section, id)) !== JSON.stringify(spellOf(seen, id))) disagree.push(`${where}: ${id}`);
                if (spellOf(seen, id)) spells += 1;
              }
            });
            for (const id of singerIds) {
              const fromForecast = runEnd([live[i].section, ...ahead], id);
              const fromLive = runEnd(live.slice(i).map((state) => state.section), id);
              if (fromForecast !== fromLive) disagree.push(`${worldKey} @${bpm} from ${i}: ${id} run ${fromForecast} v ${fromLive}`);
              if (fromLive !== undefined) runs += 1;
            }
          }
        }
      }
    }
    expect(disagree).toEqual([]);
    // Not vacuous: singers' spells past the section playing were compared, and runs were read through the forecast.
    expect(spells).toBeGreaterThan(1000);
    expect(runs).toBeGreaterThan(500);
  }, 120_000);

  it('a song is as long as it was: every section\'s first bar and bars are the form\'s own, whoever sings', () => {
    const wrong: string[] = [];
    let checked = 0;
    for (const worldKey of WORLD_KEYS.slice(0, 40)) {
      for (const roster of [R.four, R.two, R.none]) {
        for (const bpm of [60, 120]) {
          const env: SongEnv = { bpm, worldKey };
          const song = songOf(worldKey, 0);
          const hold = holdFor(bpm);
          let start = 0;
          liveRun(env, roster).forEach(({ section: laid }, index) => {
            const written = song.sections[index];
            const bars = written ? sectionBars(written.chords.length, hold, written.passes) : gapBars(bpm);
            if (laid.start !== start || laid.bars !== bars || laid.hold !== hold) wrong.push(`${worldKey} @${bpm} section ${index}: ${laid.start}+${laid.bars} v ${start}+${bars}`);
            start += bars;
            checked += 1;
          });
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(checked).toBeGreaterThan(500);
  }, 120_000);
});

describe('chordAt (spec §1.10; CHORD_GRAMMAR §1.9)', () => {
  /** The chorus of Kryndara's opener, laid by hand on measure 101 with a hold of 2. */
  const chorusIndex = songOf(KEY, 0).sections.findIndex((s) => s.type === 'chorus');
  const chorus = songOf(KEY, 0).sections[chorusIndex];
  const chords = chorus.chords.map(heard);
  const laid: SongState = {
    songIndex: 0,
    section: { index: chorusIndex, start: 101, bars: chords.length * 2 * chorus.passes, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] },
  };
  const read =(state: SongState | undefined, m: number, env: SongEnv) => heard(chordAt(state, m, env));

  it('on world 12:68, plays the opener s intro as the form opens it: its first chord on its first bar, its second on the hold s next bar, and its first section of two passes round again', () => {
    // At 80 BPM, a hold of 2.
    const env = envAt(80);
    const opened = openSong(0, env, R.four);
    const opener = songOf(KEY, 0);
    const intro = opener.sections[0];
    const played = intro.chords.map(heard);
    const { start, hold } = opened.section;
    expect([intro.type, opened.section.index]).toEqual(['intro', 0]);
    // Not vacuous: two chords told apart, a hold of more than one bar.
    expect(played[0]).not.toBe(played[1]);
    expect(hold).toBeGreaterThan(1);
    expect(read(opened, start, env)).toBe(played[0]);
    expect(read(opened, start + hold - 1, env)).toBe(played[0]);
    expect(read(opened, start + hold, env)).toBe(played[1]);
    // The intro plays one pass; the first section of the opener with more goes round again, read from the intro.
    const again = expectedRun(20, 0, 80, R.four).find((s) => s.songIndex === 0 && (opener.sections[s.section.index]?.passes ?? 0) > 1)!;
    const round = opener.sections[again.section.index].chords.map(heard);
    const pass = round.length * again.section.hold;
    expect(round[0]).not.toBe(round[round.length - 1]);
    expect(read(opened, again.section.start + pass - 1, env)).toBe(round[round.length - 1]);
    expect(read(opened, again.section.start + pass, env)).toBe(round[0]);
  });

  it('plays the section s first chord on its first bar, a chord for the hold, and starts again each pass', () => {
    expect(new Set(chords).size).toBeGreaterThan(1);
    for (let bar = 0; bar < laid.section.bars; bar += 1) {
      expect(read(laid, 101 + bar, envAt(60)), `bar ${bar}`).toBe(chords[Math.floor(bar / 2) % chords.length]);
    }
    expect(read(laid, 101, envAt(60))).toBe(chords[0]);
    expect(read(laid, 101 + chords.length * 2, envAt(60))).toBe(chords[0]);
  });

  it('counts the chord from the section first bar, not from the measure: a hold of 4 on measure 6', () => {
    const odd: SongState = { ...laid, section: { ...laid.section, start: 6, hold: 4, bars: chords.length * 4 * chorus.passes } };
    expect(read(odd, 6, envAt(150))).toBe(chords[0]);
    expect(read(odd, 9, envAt(150))).toBe(chords[0]);
    expect(read(odd, 10, envAt(150))).toBe(chords[1]);
  });

  it('plays the first chord before the section first bar', () => {
    expect(read(laid, 100, envAt(60))).toBe(chords[0]);
    expect(read(laid, 0, envAt(60))).toBe(chords[0]);
  });

  it('hands back a copy of the chord s notes, never the song s own', () => {
    const played = chordAt(laid, 101, envAt(60));
    expect(played.notes).not.toBe(chorus.chords[0].notes);
    played.notes[0] = 'X9';
    expect(heard(chordAt(laid, 101, envAt(60)))).toBe(chords[0]);
  });

  it('reads a measure past the section playing from the forecast, through the gap and into the next song', () => {
    const run = expectedRun(20, 0, 60, R.four);
    const from = run.findIndex(inGap) - 2;
    const nextFirst = run.findIndex((s, j) => j > from && s.section.index === 0);
    for (const state of run.slice(from + 1, nextFirst + 1)) {
      for (let bar = 0; bar < state.section.bars; bar += 1) {
        const m = state.section.start + bar;
        expect(read(run[from], m, envAt(60)), `song ${state.songIndex} section ${state.section.index} bar ${bar}`).toBe(
          oracleChord(state, m),
        );
      }
    }
  });

  it('holds the last chord the song played through its gap, whether playing or forecast', () => {
    const song = songOf(KEY, 0);
    const last = song.sections[song.sections.length - 1].chords;
    const lastChord = heard(last[last.length - 1]);
    const run = expectedRun(20, 0, 60, R.four);
    const gap = run.find(inGap)!;
    for (let bar = 0; bar < gap.section.bars; bar += 1) {
      expect(read(gap, gap.section.start + bar, envAt(60))).toBe(lastChord);
      expect(read(run[0], gap.section.start + bar, envAt(60))).toBe(lastChord);
    }
  });

  it('agrees with stepping: the chord of every measure of three songs is the same read from the opener or from the section playing', () => {
    const run = expectedRun(30, 0, 60, R.four);
    const end = run[run.length - 1].section.start;
    let now = run[0];
    for (let m = 0; m < end; m += 1) {
      now = stepSong(now, m, envAt(60), R.four);
      expect(read(run[0], m, envAt(60)), `${m}`).toBe(read(now, m, envAt(60)));
    }
  });

  it('is I in C, as the recipe voices it at two colours, with no song', () => {
    const home = heard(voiceChord('I', 'C', 2));
    expect(chordAt(undefined, 0, envAt(60)).from).toBe('first pick');
    expect(read(undefined, 0, envAt(60))).toBe(home);
    expect(read(undefined, 977, envAt(60))).toBe(home);
  });
});

// ========================================
// A SONG'S ENDING (docs/specs/THE_CATALOGUE.md §1.8, §1.10)
// ========================================

/** The shapes by id, the opener's among them. */
const SHAPE_OF = new Map([OPENER, ...SHAPES].map((s) => [s.id, s]));

/** 3,000 keys beyond the grid, for the roll's shares. */
const ROLL_SWEEP = Array.from({ length: 3000 }, (_, i) => `roll-probe:${i}`);

/** Every slot of every key of `keys`: the songs a roll is read over (the opener is always plain). */
const slotsOver = (keys: readonly string[]): Song[] => keys.flatMap(slotsOf);

/** The share of `songs` that `test` holds for. */
const shareWhere = (songs: readonly Song[], test: (song: Song) => boolean) => songs.filter(test).length / songs.length;

/** The first song on the grid, through two laps of each setlist, whose ending is `kind`, with its key and its number. */
function firstWithEnding(kind: 'thin' | 'fade', after?: SectionType): { key: string; n: number; song: Song } {
  for (const key of WORLD_KEYS) {
    for (let n = 1; n <= 2 * setlistSizeOf(key); n += 1) {
      const song = songOf(key, n);
      const before = song.sections[song.sections.length - 2];
      if (song.ending === kind && (!after || before.type === after)) return { key, n, song };
    }
  }
  throw new Error(`no song on the grid ends ${kind}`);
}

describe('endingPasses (THE_CATALOGUE §1.10, the ending chorus s passes)', () => {
  it.each([
    [4, 4, 3],
    [5, 3, 2],
    [8, 2, 2],
  ])('on a progression of %i chords: %i passes thinning, %i fading', (chords, thin, fade) => {
    expect(endingPasses('thin', chords)).toBe(thin);
    expect(endingPasses('fade', chords)).toBe(fade);
  });

  it('is two passes at the least, however long the progression', () => {
    for (const chords of [9, 12, 16, 40]) {
      expect(endingPasses('thin', chords)).toBe(2);
      expect(endingPasses('fade', chords)).toBe(2);
    }
  });

  it('runs about 16 chords thinning and 12 fading: the target over the chords, rounded', () => {
    expect(endingPasses('thin', 1)).toBe(16);
    expect(endingPasses('thin', 3)).toBe(5);
    expect(endingPasses('fade', 1)).toBe(12);
    expect(endingPasses('fade', 3)).toBe(4);
  });
});

describe("a song's ending (THE_CATALOGUE §1.8, §1.10, Task 12)", () => {
  it('ends a song with a fade ending on a chorus: the song s own chorus progression, marked fade, its passes from endingPasses', () => {
    const { key, song } = firstWithEnding('fade');
    const last = song.sections[song.sections.length - 1];
    const chorus = song.sections.find((s) => s.type === 'chorus' && !s.ending)!;
    expect(last.type, key).toBe('chorus');
    expect(last.ending, key).toBe('fade');
    expect(last.written, key).toEqual(chorus.written);
    expect(last.chords, key).toEqual(chorus.chords);
    expect(last.passes, key).toBe(endingPasses('fade', chordsOf(chorus)));
  });

  it('ends a song with a thinning ending on a chorus marked thin, on the song s chorus progression', () => {
    const { key, song } = firstWithEnding('thin');
    const last = song.sections[song.sections.length - 1];
    const chorus = song.sections.find((s) => s.type === 'chorus' && !s.ending)!;
    expect([last.type, last.ending, last.written], key).toEqual(['chorus', 'thin', chorus.written]);
    expect(last.passes, key).toBe(endingPasses('thin', chordsOf(chorus)));
  });

  it('lays a song with an ending out on its shape with a chorus in the outro s place, and a plain song on its shape', () => {
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        const shape = SHAPE_OF.get(song.shapeId)!.sections;
        const types = drawnOf(song).map((s) => s.type);
        if (song.ending === 'outro') {
          expect(types, key).toEqual(shape);
          expect(song.sections.some((s) => s.ending), key).toBe(false);
        } else {
          expect(shape[shape.length - 1], key).toBe('outro');
          expect(types, key).toEqual([...shape.slice(0, -1), 'chorus']);
          expect(song.sections.filter((s) => s.ending).length, key).toBe(1);
        }
      }
    }
  });

  it('keeps the sections before an ending as the same draws give them: only the last section differs from a plain song s', () => {
    // A plain song of the same shape and progressions would have its outro last; the passes before it are the song's.
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key).filter((s) => s.ending !== 'outro')) {
        for (const section of song.sections.slice(0, -1)) {
          expect(section.ending, key).toBeUndefined();
          expect(passChoices(section.type, chordsOf(section)), key).toContain(section.passes);
        }
      }
    }
  });

  // About 19 s alone; a full run's load about doubles it (raised from 30 s, Checkpoint A of
  // docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md).
  it('always ends the opener on its plain outro', () => {
    for (const key of [...WORLD_KEYS, ...ROLL_SWEEP]) {
      const opener = songOf(key, 0);
      expect(opener.ending, key).toBe('outro');
      expect(opener.sections[opener.sections.length - 1].type, key).toBe('outro');
    }
  }, 60_000);

  it('rolls the three endings in ENDING_ODDS shares over 3,000 keys, within 0.03', () => {
    const songs = slotsOver(ROLL_SWEEP);
    const [outro, thin, fade] = ENDING_ODDS;
    expect(Math.abs(shareWhere(songs, (s) => s.ending === 'outro') - outro)).toBeLessThan(0.03);
    expect(Math.abs(shareWhere(songs, (s) => s.ending === 'thin') - thin)).toBeLessThan(0.03);
    expect(Math.abs(shareWhere(songs, (s) => s.ending === 'fade') - fade)).toBeLessThan(0.03);
  }, 30_000);

  // Thinning and fading have the same first-cut odds, so the shares cannot tell them apart: odds of all one kind can.
  // A fresh copy of the module on mocked constants, unmocked after.
  it.each([
    [[1, 0, 0], 'outro'],
    [[0, 1, 0], 'thin'],
    [[0, 0, 1], 'fade'],
  ] as const)('reads ENDING_ODDS in the order outro, thin, fade: on %j every slot ends %s', async (odds, kind) => {
    vi.resetModules();
    vi.doMock('../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../constants')>()),
      ENDING_ODDS: odds,
    }));
    try {
      const form = await import('./songForm');
      for (const key of WORLD_KEYS.slice(0, 20)) {
        for (let n = 1; n <= 4; n += 1) expect(form.songOf(key, n).ending, `${key} song ${n}`).toBe(kind);
        expect(form.songOf(key, 0).ending, key).toBe('outro');
      }
    } finally {
      vi.doUnmock('../constants');
      vi.resetModules();
    }
  });

  it('gives a song that comes round again the same ending', () => {
    for (const key of WORLD_KEYS) {
      const size = setlistSizeOf(key);
      for (let n = 1; n <= size; n += 1) {
        for (let lap = 1; lap <= 3; lap += 1) expect(songOf(key, n + lap * size).ending, `${key} song ${n}`).toBe(songOf(key, n).ending);
      }
    }
  });

  it.each(['thin', 'fade'] as const)(
    'plays the chorus s rows round through a %s ending chorus, and holds its last row in the break',
    (kind) => {
      const { key, n } = firstWithEnding(kind);
      const env: SongEnv = { bpm: 60, worldKey: key };
      // Step from the opener to song n's ending chorus, then through it and its break.
      let now = openSong(0, env, R.four);
      for (let m = 0; !(now.songIndex === n && songOf(key, n).sections[now.section.index]?.ending); m += 1) {
        now = stepSong(now, m, env, R.four);
      }
      const ending = now.section;
      const chords = songOf(key, n).sections[ending.index].chords.map(heard);
      const read = (m: number) => heard(chordAt(now, m, env));
      for (let bar = 0; bar < ending.bars; bar += 1) {
        expect(read(ending.start + bar), `${key} bar ${bar}`).toBe(chords[Math.floor(bar / ending.hold) % chords.length]);
      }
      const gap = stepSong(now, ending.start + ending.bars, env, R.four);
      expect(gap.section.index).toBe(songOf(key, n).sections.length);
      for (let bar = 0; bar < gap.section.bars; bar += 1) {
        expect(read(gap.section.start + bar)).toBe(chords[chords.length - 1]);
      }
    },
  );
});

/** Song `n` of `key` laid section by section as the step lays it at `bpm` on R.four, from the opener on measure 0: each
 *  laid section by its index, its gap at one past its last. */
function laidSongOf(key: string, n: number, bpm: number, bands?: SongBands): Map<number, LaidSection> {
  const env: SongEnv = { bpm, worldKey: key, bands };
  const laid = new Map<number, LaidSection>();
  let now = openSong(0, env, R.four);
  for (let m = 0; now.songIndex <= n; m += 1) {
    now = stepSong(now, m, env, R.four);
    if (now.songIndex === n) laid.set(now.section.index, now.section);
  }
  return laid;
}

/** ENDING_THIN_TO, as spec §7.3 has it. */
const THIN_TO = 10;

describe('the ending chorus laid (THE_CATALOGUE §1.10 to §1.12, Task 15)', () => {
  it.each(['thin', 'fade'] as const)(
    'lays a %s ending chorus with the groups the section before has out on its last bar, that section s take, and its kind',
    (kind) => {
      const { key, n, song } = firstWithEnding(kind);
      const at = song.sections.length - 1;
      for (const bpm of [60, 100, 170]) {
        const laid = laidSongOf(key, n, bpm);
        const ending = laid.get(at)!;
        const before = laid.get(at - 1)!;
        const where = `${key} song ${n} at ${bpm}`;
        expect(ending.ending, where).toBe(kind);
        expect(ending.take, where).toBe(before.take);
        expect(ending.groups.map((g) => g.ids), where).toEqual(groupsOutOn(before, before.start + before.bars - 1).map((g) => g.ids));
        expect(ending.groups, where).toEqual(endingGroups(before, kind, ending.start, ending.bars, ending.hold));
        expect([ending.groups[0].from, ending.groups[0].to], where).toEqual([ending.start, ending.start + ending.bars - 1]);
      }
    },
  );

  it('maps a thinning ending from the last point of the section before down to 10', () => {
    for (const key of WORLD_KEYS) {
      for (let n = 1; n <= setlistSizeOf(key); n += 1) {
        const song = songOf(key, n);
        if (song.ending !== 'thin') continue;
        const laid = laidSongOf(key, n, 100);
        const before = laid.get(song.sections.length - 2)!;
        const from = before.map[before.map.length - 1];
        expect(laid.get(song.sections.length - 1)!.map, `${key} song ${n}`).toEqual([from, Math.min(from, THIN_TO)]);
      }
    }
  });

  it('maps a thinning ending flat where the section before already ends under 10', () => {
    // Bands no theme has: every song falls from 0 to 5 to 5 to 8, so a verse's last point (its lean under the song
    // map) is under 10; a chorus leans over it. A back-to-verse song's ending chorus follows its verse.
    const quiet: SongBands = { direction: { weights: { climb: 0, level: 0, fall: 1 } }, low: { min: 0, max: 5 }, high: { min: 5, max: 8 } };
    const { key, n, song } = firstWithEnding('thin', 'verse');
    const laid = laidSongOf(key, n, 100, quiet);
    const before = laid.get(song.sections.length - 2)!;
    const from = before.map[before.map.length - 1];
    expect(from).toBeLessThan(THIN_TO);
    expect(laid.get(song.sections.length - 1)!.map).toEqual([from, from]);
  });

  it('maps a fading ending flat at the last point of the section before', () => {
    const { key, n, song } = firstWithEnding('fade');
    const laid = laidSongOf(key, n, 100);
    const before = laid.get(song.sections.length - 2)!;
    const from = before.map[before.map.length - 1];
    expect(laid.get(song.sections.length - 1)!.map).toEqual([from, from]);
  });

  it('lays the sections before an ending on the maps the song has with its last section taken away', () => {
    for (const kind of ['thin', 'fade'] as const) {
      const { key, n, song } = firstWithEnding(kind);
      const laid = laidSongOf(key, n, 100);
      const without = mapSectionsOf({ ...song, sections: song.sections.slice(0, -1) });
      const maps = sectionMapsOf(key, songPlace(key, n), without, CLASSIC_SONG);
      for (let i = 0; i < song.sections.length - 1; i += 1) expect(laid.get(i)!.map, `${key} song ${n} #${i}`).toEqual(maps[i]);
    }
  });

  it('marks the break after a master fade faded, and not the break after a thinning fade or a plain outro', () => {
    const seen = new Set<string>();
    for (const key of WORLD_KEYS.slice(0, 40)) {
      for (let n = 0; n <= setlistSizeOf(key); n += 1) {
        const song = songOf(key, n);
        const gap = laidSongOf(key, n, 100).get(song.sections.length)!;
        expect(gap.faded, `${key} song ${n} ${song.ending}`).toBe(song.ending === 'fade' ? true : undefined);
        seen.add(song.ending);
      }
    }
    expect([...seen].sort()).toEqual(['fade', 'outro', 'thin']);
  });

  it('round-trips a laid ending chorus and its break through JSON', () => {
    const { key, n, song } = firstWithEnding('fade');
    const laid = laidSongOf(key, n, 100);
    for (const index of [song.sections.length - 1, song.sections.length]) {
      expect(JSON.parse(JSON.stringify(laid.get(index)))).toEqual(laid.get(index));
    }
  });

  it('marks no section but the ending chorus with an ending, and no section but a fade s break faded', () => {
    const { key, n, song } = firstWithEnding('fade');
    const laid = laidSongOf(key, n, 100);
    for (let i = 0; i < song.sections.length - 1; i += 1) {
      expect(laid.get(i)!.ending).toBeUndefined();
      expect(laid.get(i)!.faded).toBeUndefined();
    }
    expect(laid.get(song.sections.length - 1)!.faded).toBeUndefined();
  });
});

/** A song's choruses, the ending chorus not among them. */
const chorusesOf = (song: Song) => song.sections.filter((s) => s.type === 'chorus' && !s.ending);

/** Whether a song can double its last chorus (THE_CATALOGUE §1.9): not the opener, a plain ending, two choruses. */
const canDouble = (song: Song, n: number) => n > 0 && song.ending === 'outro' && chorusesOf(song).length >= 2;

describe('the doubled chorus (THE_CATALOGUE §1.9, Task 13)', () => {
  it('somewhere on the grid doubles a song s last chorus: marked doubled, twice its first chorus s passes', () => {
    const doubled = WORLD_KEYS.flatMap(slotsOf).filter((song) => song.sections.some((s) => s.doubled));
    expect(doubled.length).toBeGreaterThan(0);
    for (const song of doubled) {
      const choruses = chorusesOf(song);
      const last = choruses[choruses.length - 1];
      expect(last.doubled, song.shapeId).toBe(true);
      expect(last.passes, song.shapeId).toBe(2 * choruses[0].passes);
      expect(choruses.slice(0, -1).every((s) => !s.doubled), song.shapeId).toBe(true);
      expect(song.sections.filter((s) => s.doubled).length, song.shapeId).toBe(1);
    }
  });

  it('never doubles the opener, a song with a fade ending, or a back-to-verse song', () => {
    for (const key of [...WORLD_KEYS, ...ROLL_SWEEP.slice(0, 1000)]) {
      songsOf(key).forEach((song, n) => {
        if (!canDouble(song, n)) expect(song.sections.some((s) => s.doubled), `${key} song ${n} ${song.shapeId}`).toBe(false);
      });
      expect(songOf(key, 0).sections.some((s) => s.doubled), key).toBe(false);
    }
    // back-to-verse has one chorus.
    expect(SHAPE_OF.get('back-to-verse')!.sections.filter((t) => t === 'chorus')).toHaveLength(1);
  });

  it('doubles about one in four of the songs that can, over 3,000 keys, within 0.03', () => {
    const can = ROLL_SWEEP.flatMap((key) => slotsOf(key).filter((song) => canDouble(song, 1)));
    expect(can.length).toBeGreaterThan(2000);
    expect(Math.abs(shareWhere(can, (s) => s.sections.some((x) => x.doubled)) - DOUBLE_CHORUS_ODDS)).toBeLessThan(0.03);
  }, 30_000);

  it('gives a song that comes round again the same doubled chorus', () => {
    for (const key of WORLD_KEYS) {
      const size = setlistSizeOf(key);
      for (let n = 1; n <= size; n += 1) {
        const doubled = songOf(key, n).sections.map((s) => s.doubled ?? false);
        expect(songOf(key, n + 2 * size).sections.map((s) => s.doubled ?? false), `${key} song ${n}`).toEqual(doubled);
      }
    }
  });

  it('lays a doubled chorus in twice the bars of the song s first chorus at the same tempo', () => {
    const key = WORLD_KEYS.find((k) => slotsOf(k).some((song) => song.sections.some((s) => s.doubled)))!;
    const n = 1 + slotsOf(key).findIndex((song) => song.sections.some((s) => s.doubled));
    const env: SongEnv = { bpm: 100, worldKey: key };
    const sections = songOf(key, n).sections;
    const firstAt = sections.findIndex((s) => s.type === 'chorus');
    const doubledAt = sections.findIndex((s) => s.doubled);
    const laid = new Map<number, LaidSection>();
    let now = openSong(0, env, R.four);
    for (let m = 0; !(now.songIndex > n); m += 1) {
      now = stepSong(now, m, env, R.four);
      if (now.songIndex === n) laid.set(now.section.index, now.section);
    }
    expect(laid.get(doubledAt)!.bars).toBe(2 * laid.get(firstAt)!.bars);
  });
});

// ========================================
// THE PIN (docs/specs/THE_CATALOGUE.md §1.6)
// ========================================

/** A pin as `?pin=` parses it: `progressions` by type, opened on the first type named unless `opensOn` says. */
const pinOf = (progressions: Record<string, string>, extra: Partial<SongPin> = {}): SongPin => ({
  progressions,
  opensOn: Object.keys(progressions)[0] ?? 'end',
  ...extra,
});

/** Song n of `key` for n from 0 through two laps of its setlist. */
const twoLaps = (key: string, pin?: SongPin | null): Song[] =>
  Array.from({ length: 1 + 2 * setlistSizeOf(key) }, (_, n) => songOf(key, n, pin));

/** Written progressions to pin, in their pin form (CHORD_GRAMMAR §1.13): four chords, five, and four in another key. */
const FOUR = 'A:I-ii7-V-I';
const FIVE = 'D:I-vi7-IV-ii7-V';
const AWAY = 'E:vi7-IV-I-V';

/** The passes a chorus pinned to `count` chords plays where the unpinned song's chorus `was` played: the same draw's
 *  pick from the pinned count's choices, twice that doubled, and an ending chorus's by its own length. */
function pinnedPasses(was: SongSection, count: number): number {
  if (was.ending) return endingPasses(was.ending, count);
  const own = was.doubled ? was.passes / 2 : was.passes;
  const at = passChoices('chorus', was.chords.length).indexOf(own);
  const passes = passChoices('chorus', count)[at];
  return was.doubled ? 2 * passes : passes;
}

// The intro ruling (THE_PITCH_WALK §1.6, 2026-12-18): an intro that plays its song's chorus on a walk that is not the
// chorus's tune's takes no reserve, so it must not sing that tune either: its tune notes are not on its chords.
describe('an intro on its own walk under a pin (THE_PITCH_WALK §1.6, the intro ruling)', () => {
  it('sings nothing where its key and roles are not the pinned chorus tune\'s', () => {
    const pin = pinOf({ chorus: FOUR });
    const pinned = parseWritten(FOUR)!;
    let differing = 0;
    const sang: string[] = [];
    for (const key of WORLD_KEYS) {
      for (let n = 0; n <= setlistSizeOf(key); n++) {
        const song = songOf(key, n, pin);
        song.sections.forEach((section, i) => {
          if (section.type !== 'intro' || section.variant !== 'chorus') return;
          const sameWalk = section.written.key === pinned.key && section.written.roles.join() === pinned.roles.join();
          if (sameWalk) return;
          differing += 1;
          if (sectionTune(key, songPlace(key, n), song, i)) sang.push(`${key} song ${n} #${i}`);
        });
      }
    }
    expect(differing).toBeGreaterThan(0);
    expect(sang).toEqual([]);
  });
});

describe('songOf with a pin (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13)', () => {
  it('plays the pinned written progression in every section of the pinned type, in every song, the opener included; the rest as the key gives', () => {
    const pin = pinOf({ chorus: FOUR });
    const written = parseWritten(FOUR)!;
    for (const key of WORLD_KEYS) {
      const plain = twoLaps(key);
      twoLaps(key, pin).forEach((song, n) => {
        expect(song.shapeId, `${key} song ${n}`).toBe(plain[n].shapeId);
        // The drawn sections: a connector beside a pinned section is the join's to the pinned progression.
        drawnOf(song).forEach((section, i) => {
          const was = drawnOf(plain[n])[i];
          const where = `${key} song ${n} #${i}`;
          if (section.type === 'chorus') {
            expect(section.written, where).toEqual(written);
            const backs = backDrawsOf(key, n, 'chorus', written.roles.length);
            // The reserve is the pinned tune's needs (sectionNeeds of songTunes), read apart from the chords it checks.
            const needs = needsOf(key, n, song, song.sections.indexOf(section));
            expect(section.chords, where).toEqual(written.roles.map((_, c) => builtFrom(written, c, coloursOf(section), ordersOf(section), backs, needs)));
            // Its slot orders drawn on its type's order stream, one pair a pinned chord (Task 36a), round its cycle (the
            // first chord of one that never settles with none before it, Task 38a).
            const draws = orderDrawsOf(key, n, 'chorus', written.roles.length);
            const at = song.sections.indexOf(section);
            expect(ordersOf(section), where).toEqual(
              written.roles.map((role, c) => slotOrder(role, written.key, coloursOf(section), draws[c], SLOT_ORDER_ODDS, ledFrom(key, n, song, at, c))),
            );
            expect(section.passes, where).toBe(pinnedPasses(was, 4));
          } else {
            // Every other drawn section as the unpinned song has it, an intro playing its song's chorus among them: a
            // pin names a section type (§1.13), so that intro keeps the chorus it was walked with. Its row out (Task
            // 35) moves with the join after it. Its chords' reserve (THE_PITCH_WALK §1.6) came from the chorus's tune,
            // which the pin rewrote; the intro no longer shares that tune, so its reserve is none and its chords are
            // not compared (its roles are).
            // An outro that plays the section before (variant `before`) reserves from that section's tune, which a pin of
            // the section type rewrites too, so it is compared the same way.
            if (section.variant === 'chorus' || section.variant === 'before') {
              const { chords: _chords, ...rest } = section;
              const { chords: _was, ...wasRest } = was;
              expect(rest, where).toEqual(wasRest);
              expect(section.chords.map((c) => c.role), where).toEqual(was.chords.map((c) => c.role));
              expect(section.chords.map(reserveOf), where).toEqual(needsOf(key, n, song, song.sections.indexOf(section)));
            } else {
              expect(section, where).toEqual(was);
            }
          }
        });
      });
    }
  });

  it('keeps the walked chorus in an intro that plays its song s chorus, under a chorus pin', () => {
    const pin = pinOf({ chorus: FOUR });
    let seen = 0;
    for (const key of WORLD_KEYS) {
      songsOf(key).forEach((plain, n) => {
        const song = songOf(key, n, pin);
        const intro = song.sections.find((s) => s.type === 'intro' && s.variant === 'chorus');
        if (!intro) return;
        seen += 1;
        expect(intro.written, `${key} song ${n}`).toEqual(plain.sections.find((s) => s.type === 'chorus')!.written);
        expect(intro.written, `${key} song ${n}`).not.toEqual(parseWritten(FOUR));
      });
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('plays verse:A:I-ii7-V-I in every verse of every song, in A', () => {
    const pin = pinOf({ verse: FOUR });
    for (const key of WORLD_KEYS.slice(0, 40)) {
      for (const song of twoLaps(key, pin)) {
        for (const verse of song.sections.filter((s) => s.type === 'verse')) expect(verse.written, key).toEqual({ key: 'A', roles: ['I', 'ii7', 'V', 'I'] });
      }
    }
  });

  it('forces a pinned connector type at every join of its kind, the typed chords in the typed key: verseOutro:A:ii7-V7 after every verse', () => {
    const pin = pinOf({ verseOutro: 'A:ii7-V7' });
    const typed = parseWritten('A:ii7-V7')!;
    let forced = 0;
    for (const key of WORLD_KEYS.slice(0, 40)) {
      const plain = twoLaps(key);
      twoLaps(key, pin).forEach((song, n) => {
        const where = `${key} song ${n}`;
        // The drawn sections and every other join are the unpinned song's: only the verse's joins change, and with them
        // the row out of the section before each (Task 35).
        expect(drawnOf(song), where).toEqual(drawnOf(plain[n]));
        const others = (s: Song) => s.sections.filter((section) => section.type !== 'verseOutro');
        expect(others(song), where).toEqual(others(plain[n]));
        song.sections.forEach((section, i) => {
          if (section.type !== 'verse' || i === song.sections.length - 1) return;
          const connector = song.sections[i + 1];
          expect([connector.type, connector.connector, connector.passes, connector.written, connector.switched], where).toEqual([
            'verseOutro', 'pinned', 1, typed, undefined,
          ]);
          // Voiced by the recipe in A at the colours of the section it leads into, led from the verse's last chord,
          // its back slots too (Task 34), its slot orders drawn on its type's order stream (Task 36a) and its back
          // slots on its type's back stream (Task 38a).
          const colours = song.sections[i + 2].colours;
          expect(connector.colours, where).toBe(colours);
          const leaves = section.chords[section.chords.length - 1];
          const [one, two] = orderDrawsOf(key, n, 'verseOutro', 2);
          const [backOne, backTwo] = backDrawsOf(key, n, 'verseOutro', 2);
          const firstOrder = slotOrder('ii7', 'A', colours, one, SLOT_ORDER_ODDS, leaves);
          const first = { ...voiceChord('ii7', 'A', colours, leaves, firstOrder, backOne), from: `${leaves.role} → ii7` };
          const secondOrder = slotOrder('V7', 'A', colours, two, SLOT_ORDER_ODDS, first);
          const second = { ...voiceChord('V7', 'A', colours, first, secondOrder, backTwo), from: 'ii7 → V7' };
          expect(connector.chords, where).toEqual([first, second]);
          forced += 1;
        });
      });
    }
    expect(forced).toBeGreaterThan(200);
  });

  it('forces the connector where the rule had the join direct, and in place of the one the rule wrote', () => {
    const pin = pinOf({ verseOutro: 'A:ii7-V7' });
    const joins = { direct: 0, replaced: 0 };
    for (const key of WORLD_KEYS.slice(0, 40)) {
      songsOf(key).forEach((plain, n) => {
        plain.sections.forEach((section, i) => {
          if (section.type !== 'verse' || i === plain.sections.length - 1) return;
          if (plain.sections[i + 1].type === 'verseOutro') joins.replaced += 1;
          else joins.direct += 1;
        });
        expect(songOf(key, n, pin).sections.filter((s) => s.type === 'verseOutro').every((s) => s.connector === 'pinned'), `${key} song ${n}`).toBe(true);
      });
    }
    expect(joins.direct).toBeGreaterThan(0);
    expect(joins.replaced).toBeGreaterThan(0);
  });

  it('plays a typed move the table lacks: verse:C:I-bIII-I in every verse', () => {
    const pin = pinOf({ verse: 'C:I-bIII-I' });
    for (const key of WORLD_KEYS.slice(0, 20)) {
      for (const verse of songOf(key, 1, pin).sections.filter((s) => s.type === 'verse')) {
        expect(verse.written, key).toEqual({ key: 'C', roles: ['I', 'bIII', 'I'] });
        expect(verse.chords.map((c) => c.role), key).toEqual(['I', 'bIII', 'I']);
      }
    }
  });

  it('reads the world s own songs without a pin, before and after a pinned read', () => {
    const pin = pinOf({ chorus: FOUR, verseOutro: 'A:ii7-V7' }, { ending: 'thin', doubled: true, opensOn: 'chorus' });
    for (const key of WORLD_KEYS.slice(40, 60)) {
      const before = JSON.stringify(twoLaps(key));
      expect(JSON.stringify(twoLaps(key, pin)), key).not.toBe(before);
      expect(JSON.stringify(twoLaps(key)), key).toBe(before);
      expect(JSON.stringify(twoLaps(key, null)), key).toBe(before);
    }
  });

  it('picks a pinned section s passes by the song s own draw from the pinned progression s choices: five chords in a chorus play 2 or 3', () => {
    const pin = pinOf({ chorus: FIVE });
    const seen = new Set<number>();
    for (const key of WORLD_KEYS) {
      const plain = twoLaps(key);
      twoLaps(key, pin).forEach((song, n) => {
        drawnOf(song).forEach((section, i) => {
          if (section.type !== 'chorus') return;
          expect(section.written.roles).toHaveLength(5);
          expect(section.passes, `${key} song ${n} #${i}`).toBe(pinnedPasses(drawnOf(plain[n])[i], 5));
          if (!section.ending && !section.doubled) seen.add(section.passes);
        });
      });
    }
    expect([...seen].sort()).toEqual([2, 3]);
  });

  it('pins two types at once, in keys of their own: no key move or difference is asked of a pin', () => {
    const pin = pinOf({ verse: FOUR, bridge: AWAY });
    for (const key of WORLD_KEYS.slice(0, 20)) {
      const plain = twoLaps(key);
      twoLaps(key, pin).forEach((song, n) => {
        drawnOf(song).forEach((section, i) => {
          if (section.type === 'verse') expect(section.written, key).toEqual(parseWritten(FOUR));
          else if (section.type === 'bridge') expect(section.written, key).toEqual(parseWritten(AWAY));
          // The chorus keeps its walk. Song 0 is another shape under a bridge pin (Task 4), so it is read from song 1 on.
          else if (section.type === 'chorus' && n > 0) expect(section, `${key} song ${n} #${i}`).toEqual(drawnOf(plain[n])[i]);
        });
      });
    }
    // Not vacuous: some song on these keys has a bridge.
    expect(WORLD_KEYS.slice(0, 20).some((key) => twoLaps(key, pin).some((song) => song.sections.some((s) => s.type === 'bridge')))).toBe(true);
  });

  it('changes no song for an unknown type, a rest that is not a key and roles, an unknown ending, and for a pin of null', () => {
    // A known ending and a double change songs from Task 17 (THE_CATALOGUE §1.6), read in its block.
    const pins: (SongPin | null)[] = [
      null,
      pinOf({ refrain: FOUR }),
      pinOf({ chorus: 'no-such-progression' }),
      pinOf({ chorus: 'H:I-IV-V-I' }),
      pinOf({ chorus: 'A:I-IV-XX-I' }),
      pinOf({ chorus: 'A' }),
      pinOf({ chorus: 'A:' }),
      pinOf({ constructor: FOUR, toString: FOUR }),
      pinOf({}, { ending: 'loud', opensOn: 'end' }),
    ];
    for (const key of WORLD_KEYS.slice(0, 20)) {
      const plain = twoLaps(key);
      for (const pin of pins) expect(twoLaps(key, pin), `${key} ${JSON.stringify(pin)}`).toEqual(plain);
    }
  });

  it('hands back a copy: changing a pinned song leaves the next pinned read unchanged', () => {
    const pin = pinOf({ chorus: FOUR });
    const key = WORLD_KEYS[0];
    const before = JSON.stringify(songOf(key, 1, pin));
    const song = songOf(key, 1, pin);
    song.sections[0].passes = 99;
    song.sections[3].written = { key: 'C', roles: ['I'] };
    song.sections[3].chords = [];
    expect(JSON.stringify(songOf(key, 1, pin))).toBe(before);
  });
});

describe('pinFaults (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13)', () => {
  it('names a section type the tables do not know, and a rest that is not a key and roles, one fault a part', () => {
    const faults = pinFaults(pinOf({ refrain: FOUR, chorus: 'no-such-progression', bridge: AWAY, verse: 'A:I-XX' }));
    expect(faults).toHaveLength(3);
    expect(faults[0]).toMatch(/refrain/);
    expect(faults[1]).toMatch(/no-such-progression/);
    expect(faults[2]).toMatch(/A:I-XX/);
    expect(faults.every((f) => typeof f === 'string')).toBe(true);
    // A part with both sides unknown is one fault, for its type.
    expect(pinFaults(pinOf({ refrain: 'nothing' }))).toEqual([expect.stringMatching(/refrain/)]);
  });

  it('names every typed move the table lacks, one fault a move, the part still read', () => {
    expect(pinFaults(pinOf({ verse: 'C:I-bIII-IV' }))).toEqual(['pin: verse plays I → bIII, a move the table lacks']);
    expect(pinFaults(pinOf({ chorus: 'G:V7-IV-iii7-II7', verseOutro: 'A:Isus-vi7' }))).toEqual([
      'pin: chorus plays V7 → IV, a move the table lacks',
      'pin: chorus plays IV → iii7, a move the table lacks',
      'pin: chorus plays iii7 → II7, a move the table lacks',
      'pin: verseOutro plays Isus → vi7, a move the table lacks',
    ]);
    // A part the form cannot read is named for that, not for its moves.
    expect(pinFaults(pinOf({ verse: 'H:I-bIII' }))).toEqual([expect.stringMatching(/"H:I-bIII" is not a key and roles/)]);
  });

  it('names a part that comes round when its last chord cannot move to its first (Gate R2)', () => {
    // A verse and a chorus play three or four passes of four chords, a bridge and an intro two: each comes round.
    expect(pinFaults(pinOf({ verse: FOUR }))).toEqual(['pin: verse comes round I → I, a move the table lacks']);
    expect(pinFaults(pinOf({ chorus: 'C:bVI-V-I-V7-IV' }))).toEqual([
      'pin: chorus plays V7 → IV, a move the table lacks',
      'pin: chorus comes round IV → bVI, a move the table lacks',
    ]);
    expect(pinFaults(pinOf({ bridge: 'Eb:ii7-V-I-ii7' }))).toEqual(['pin: bridge comes round ii7 → ii7, a move the table lacks']);
    expect(pinFaults(pinOf({ intro: 'G:Isus-ii7' }))).toEqual(['pin: intro comes round ii7 → Isus, a move the table lacks']);
    // One chord comes round to itself.
    expect(pinFaults(pinOf({ verse: 'C:I' }))).toEqual(['pin: verse comes round I → I, a move the table lacks']);
  });

  it('names no coming round for a part that plays once, or one whose last chord moves to its first', () => {
    // An outro and the four connectors play once: none comes back to its first chord (V7 → ii7, I → I).
    expect(pinFaults(pinOf({ verseOutro: 'A:ii7-V7', outro: 'C:I-IV-V-I', chorusIntro: 'D:ii7-V7' }))).toEqual([]);
    // V → I, I → vi7, V7 → I: each closes its walk.
    expect(pinFaults(pinOf({ verse: 'D:I-vi7-IV-ii7-V', chorus: 'E:vi7-IV-I', bridge: 'A:I-IV-V7' }))).toEqual([]);
  });

  it('names nothing for a pin the tables know, for the three endings and a double, or for no pin', () => {
    expect(pinFaults(pinOf({ chorus: FIVE, verse: FIVE, bridge: AWAY, verseOutro: 'A:ii7-V7' }))).toEqual([]);
    for (const ending of ['outro', 'thin', 'fade']) expect(pinFaults(pinOf({}, { ending, doubled: true, opensOn: 'end' }))).toEqual([]);
    expect(pinFaults(null)).toEqual([]);
  });

  it('names an ending that is none of the three (THE_CATALOGUE Task 17)', () => {
    const faults = pinFaults(pinOf({ chorus: FIVE }, { ending: 'loud' }));
    expect(faults).toEqual([expect.stringMatching(/loud/)]);
  });

  it('names a type that is only an object key: constructor and __proto__ are not section types', () => {
    const pin = pinOf({});
    Object.defineProperty(pin.progressions, '__proto__', { value: FOUR, enumerable: true });
    Object.defineProperty(pin.progressions, 'constructor', { value: FOUR, enumerable: true });
    expect(pinFaults(pin)).toHaveLength(2);
  });
});

describe('a section laid under a pin (THE_CATALOGUE §1.6, Task 3)', () => {
  const PIN = pinOf({ chorus: FIVE });
  const pinnedAt = (bpm: number): SongEnv => ({ bpm, worldKey: KEY, pin: PIN });
  const five = parseWritten(FIVE)!;
  // In the pinned chorus's slot orders (Task 36a), drawn on the chorus's order stream, and on its back draws (Task 38a).
  const pinnedChorus = songOf(KEY, 0, PIN).sections.find((s) => s.type === 'chorus')!;
  const fiveOrders = ordersOf(pinnedChorus);
  const fiveBacks = backDrawsOf(KEY, 0, 'chorus', five.roles.length);
  const fiveChords = five.roles.map((_, c) => heard(builtFrom(five, c, 2, fiveOrders, fiveBacks, reservesOf(pinnedChorus))));

  it('has the pinned progression s bars, and chordAt under the same env goes round its chords', () => {
    for (const bpm of [30, 60, 120, 180]) {
      const env = pinnedAt(bpm);
      // The world opens on the pinned chorus (Task 4); the last chorus is read from it through the forecast.
      const opened = openSong(0, env, R.four);
      const song = songOf(KEY, 0, PIN);
      const choruses = [opened.section, ...forecast(opened, env, R.four)].filter((s) => song.sections[s.index]?.type === 'chorus');
      expect(choruses.length, `${bpm}`).toBe(2);
      for (const laid of choruses) {
        expect(laid.bars, `${bpm}`).toBe(sectionBars(5, holdFor(bpm), song.sections[laid.index].passes));
        for (let m = laid.start; m < laid.start + laid.bars; m += 1) {
          expect(heard(chordAt(opened, m, env)), `${bpm} m${m}`).toBe(fiveChords[Math.floor((m - laid.start) / laid.hold) % 5]);
        }
      }
    }
  });

  it('lays the key s own sections under no pin or a null one, before and after a pinned read of the same key, start and tempo', () => {
    const plainEnv = envAt(60);
    const lay = (env: SongEnv, start: number) => {
      const intro = openSong(start, env, R.four);
      return [intro.section, ...forecast(intro, env, R.four)];
    };
    // Unpinned first, then pinned, then unpinned: on 7000.
    const before = JSON.stringify(lay(plainEnv, 7000));
    const pinned = lay(pinnedAt(60), 7000);
    expect(JSON.stringify(lay(plainEnv, 7000))).toBe(before);
    expect(JSON.stringify(lay({ ...plainEnv, pin: null }, 7000))).toBe(before);
    expect(JSON.stringify(pinned)).not.toBe(before);
    // Pinned first, then unpinned: on 8000, where nothing has been laid before.
    const pinnedFirst = JSON.stringify(lay(pinnedAt(60), 8000));
    const plainAfter = lay(plainEnv, 8000);
    expect(JSON.stringify(plainAfter)).not.toBe(pinnedFirst);
    expect(plainAfter.map((s) => s.bars)).toEqual(JSON.parse(before).map((s: LaidSection) => s.bars));
    // And the pinned chorus, the section the pinned world opens on (Task 4), has five chords' bars either way round.
    const chorusBars = (sections: LaidSection[]) => sections[0].bars;
    expect(songOf(KEY, 0, PIN).sections[pinned[0].index].type).toBe('chorus');
    expect(chorusBars(JSON.parse(pinnedFirst))).toBe(chorusBars(pinned));
    expect(chorusBars(pinned) % 5).toBe(0);
  });

  it('reads the song under its pin for the chord and the next section: the chord through two songs equals the pinned songs read by hand', () => {
    const env = pinnedAt(60);
    const run = [openSong(0, env, R.four)];
    while (run.length < 30) run.push(stepSong(run[run.length - 1], run[run.length - 1].section.start + run[run.length - 1].section.bars, env, R.four));
    for (const state of run) {
      const sections = songOf(KEY, state.songIndex, PIN).sections;
      const section = sections[state.section.index];
      if (!section) continue;
      expect(state.section.bars).toBe(sectionBars(section.chords.length, state.section.hold, section.passes));
      expect(heard(chordAt(run[0], state.section.start, env))).toBe(heard(section.chords[0]));
    }
  });
});

// A written progression to pin for each type a shape plays, and the shape a pinned world's song 0 takes for it: the
// first of the opener and the three shapes, in the tables' order, that holds the type (THE_CATALOGUE §1.6). The four
// small types are in no shape (CHORD_GRAMMAR §1.7): pinned, they are read below, and the connector pin is the plan's
// Task 16.
const OPENS_ON: [SectionType, string, string][] = [
  ['intro', 'C:I-IV-V', 'opener'],
  ['verse', 'G:I-vi7-IV-V', 'opener'],
  ['chorus', FIVE, 'opener'],
  ['bridge', AWAY, 'bridge'],
  ['outro', 'Bb:IV-V-Isus-I', 'opener'],
];

/** The four small section types: no shape plays one (CHORD_GRAMMAR §1.7). A pinned one is forced at its joins, and
 *  song 0 takes the first shape, in the tables' order, with a join of its kind: two-verses has the first intro → verse. */
const SMALL_TYPES: readonly SectionType[] = ['verseIntro', 'verseOutro', 'chorusIntro', 'chorusOutro'];
const SMALL_SHAPES: Record<string, string> = { verseIntro: 'two-verses', verseOutro: 'opener', chorusIntro: 'opener', chorusOutro: 'opener' };

describe('a pinned world s first song and the section it opens on (THE_CATALOGUE §1.6, Task 4)', () => {
  const OPEN_KEYS = ['12:68', '-84:131', '143:-57', ...WORLD_KEYS.slice(0, 9)];

  it('holds the table above: each pin is a key and roles, and its shape is the first that holds its type', () => {
    for (const [type, written, shapeId] of OPENS_ON) {
      expect(parseWritten(written), type).toBeDefined();
      expect([OPENER, ...SHAPES].find((s) => s.sections.includes(type))!.id, type).toBe(shapeId);
    }
    expect([...OPENS_ON.map(([type]) => type), ...SMALL_TYPES].sort()).toEqual([...ALL_TYPES].sort());
  });

  // No shape holds a small type: the joins lay them (CHORD_GRAMMAR §1.7). A pinned one is forced at every join of its
  // kind (§1.13), and the world opens on the first it forces.
  it.each(SMALL_TYPES)('with %s pinned alone, forces it at every join of its kind in song 0 and opens on the first', (type) => {
    const pin = pinOf({ [type]: 'C:ii7-V' });
    for (const key of OPEN_KEYS) {
      const song = songOf(key, 0, pin);
      expect(song.shapeId, key).toBe(SMALL_SHAPES[type]);
      const forced = song.sections.filter((s) => s.type === type);
      expect(forced.length, key).toBeGreaterThan(0);
      for (const s of forced) expect([s.connector, s.written], key).toEqual(['pinned', { key: 'C', roles: ['ii7', 'V'] }]);
      const opened = openSong(40, { bpm: 60, worldKey: key, pin }, R.four);
      expect([opened.songIndex, opened.section.index, opened.section.start], key).toEqual([0, song.sections.indexOf(forced[0]), 40]);
      expect(opened.section.bars, key).toBe(sectionBars(2, holdFor(60), 1));
    }
  });

  it.each(OPENS_ON)('under %s:%s opens on a section of that type playing it, in a song 0 of the %s shape', (type, written, shapeId) => {
    const pin = pinOf({ [type]: written });
    const parsed = parseWritten(written)!;
    for (const key of OPEN_KEYS) {
      for (const bpm of [30, 60, 120, 180]) {
        const env: SongEnv = { bpm, worldKey: key, pin };
        const opened = openSong(40, env, R.four);
        const song = songOf(key, 0, pin);
        const where = `${key} @${bpm}`;
        expect(song.shapeId, where).toBe(shapeId);
        expect(opened.songIndex, where).toBe(0);
        expect(opened.section.start, where).toBe(40);
        // The first section of its type.
        expect(opened.section.index, where).toBe(song.sections.findIndex((s) => s.type === type));
        expect(song.sections[opened.section.index].written, where).toEqual(parsed);
        expect(opened.section.bars, where).toBe(sectionBars(parsed.roles.length, holdFor(bpm), song.sections[opened.section.index].passes));
      }
    }
  });

  // Since the bands (CHORD_GRAMMAR Task 33) a type's walk reads the band of its sections, which sit elsewhere in
  // another shape: the verse is the opener's where the verse's band is, and the chorus where the verse's and the
  // chorus's both are (its key moves from the verse's by its band).
  it('draws song 0 from the opener s stream and place 0 s walks: in another shape, its verse and chorus are the opener s where their bands are', () => {
    const same = { verse: 0, chorus: 0 };
    for (const key of WORLD_KEYS) {
      const opener = songOf(key, 0);
      const song = songOf(key, 0, pinOf({ bridge: AWAY }));
      expect(song.shapeId).toBe('bridge');
      const sameBand = (type: SectionType) => walkBandIn(song, type) === walkBandIn(opener, type);
      for (const type of ['verse', 'chorus'] as const) {
        if (!sameBand('verse') || (type === 'chorus' && !sameBand('chorus'))) continue;
        same[type] += 1;
        const own = opener.sections.find((s) => s.type === type)!;
        expect(song.sections.filter((s) => s.type === type).every((s) => labelOf(type, s.written) === labelOf(type, own.written)), `${key} ${type}`).toBe(true);
        // The chorus takes the stream's first draw, as the opener's does, on the same progression.
        if (type === 'chorus') expect(song.sections.find((s) => s.type === 'chorus')!.passes, key).toBe(own.passes);
      }
    }
    expect(Math.min(same.verse, same.chorus)).toBeGreaterThan(20);
  });

  it('keeps songs 1 and on as they are: only the pinned type s sections change', () => {
    const pin = pinOf({ bridge: AWAY });
    for (const key of WORLD_KEYS.slice(0, 20)) {
      const plain = twoLaps(key);
      const pinned = twoLaps(key, pin);
      for (let n = 1; n < pinned.length; n += 1) {
        expect(pinned[n].shapeId, key).toBe(plain[n].shapeId);
        // The drawn sections: a connector beside the bridge is the join's to the pinned progression.
        drawnOf(pinned[n]).forEach((s, i) => {
          if (s.type === 'bridge') expect(s.written).toEqual(parseWritten(AWAY));
          else expect(s, `${key} song ${n} #${i}`).toEqual(drawnOf(plain[n])[i]);
        });
      }
    }
  });

  it('takes the first shape that holds every pinned type, else the first that holds the type it opens on', () => {
    // Both in the bridge shape alone: song 0 is it, opened on the first part (the chorus) though the opener has one.
    const first = (pin: SongPin, type: SectionType) => songOf(KEY, 0, pin).sections.findIndex((s) => s.type === type);
    const both = pinOf({ chorus: FOUR, bridge: AWAY });
    expect(songOf(KEY, 0, both).shapeId).toBe('bridge');
    const opened = openSong(0, { ...envAt(60), pin: both }, R.four);
    expect(songOf(KEY, 0, both).sections[opened.section.index].type).toBe('chorus');
    expect(opened.section.index).toBe(first(both, 'chorus'));
    // A connector type is held by a shape's joins (CHORD_GRAMMAR §1.13): the bridge shape's intro → verse holds a verse
    // intro, so it holds both, and the world opens on the pin's first part, whichever it is.
    const apart = pinOf({ bridge: AWAY, verseIntro: 'C:ii7-V' });
    expect(songOf(KEY, 0, apart).shapeId).toBe('bridge');
    expect(openSong(0, { ...envAt(60), pin: apart }, R.four).section.index).toBe(first(apart, 'bridge'));
    const turned = pinOf({ verseIntro: 'C:ii7-V', bridge: AWAY });
    expect(songOf(KEY, 0, turned).shapeId).toBe('bridge');
    expect(openSong(0, { ...envAt(60), pin: turned }, R.four).section.index).toBe(first(turned, 'verseIntro'));
    expect(first(turned, 'verseIntro')).toBe(1);
    // The pin's first part is what it opens on, whatever order its types are kept in.
    const named = pinOf({ verseIntro: 'C:ii7-V', bridge: AWAY }, { opensOn: 'bridge' });
    expect(songOf(KEY, 0, named).shapeId).toBe('bridge');
    expect(openSong(0, { ...envAt(60), pin: named }, R.four).section.index).toBe(first(named, 'bridge'));
  });

  // With every type in the bridge shape, sections or joins, the tables never reach the fallbacks: shapes laid by hand
  // where none holds both types do.
  it('falls back to the first shape that holds the type it opens on, by sections or by joins, else the opener', async () => {
    vi.resetModules();
    vi.doMock('../data/songTables', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../data/songTables')>()),
      SHAPES: [
        { id: 'with-verse-intro', sections: ['intro', 'verse', 'outro'] },
        { id: 'with-bridge', sections: ['verse', 'bridge', 'outro'] },
      ],
    }));
    try {
      const keyed = await import('./songForm');
      const shapeOf = (pin: SongPin) => keyed.songOf(KEY, 0, pin).shapeId;
      // The opener (intro, chorus, verse, chorus, outro) has no bridge and no intro → verse.
      expect(shapeOf(pinOf({ bridge: AWAY, verseIntro: 'C:ii7-V' }))).toBe('with-bridge');
      expect(shapeOf(pinOf({ verseIntro: 'C:ii7-V', bridge: AWAY }))).toBe('with-verse-intro');
      // Every type in one shape: that shape, the first in the tables' order.
      expect(shapeOf(pinOf({ verse: FOUR, bridge: AWAY }))).toBe('with-bridge');
      expect(shapeOf(pinOf({ chorus: FOUR, verseOutro: 'A:ii7-V7' }))).toBe('opener');
      // An unknown type alone: the opener.
      expect(shapeOf(pinOf({ refrain: FOUR }))).toBe('opener');
    } finally {
      vi.doUnmock('../data/songTables');
      vi.resetModules();
    }
  });

  it('skips a part it ignores: an unknown progression first opens on the next part; an unknown type alone, the opener s intro', () => {
    const skipped = pinOf({ chorus: 'no-such-progression', bridge: AWAY });
    expect(songOf(KEY, 0, skipped).shapeId).toBe('bridge');
    const bridgeAt = songOf(KEY, 0, skipped).sections.findIndex((s) => s.type === 'bridge');
    expect(openSong(0, { ...envAt(60), pin: skipped }, R.four).section.index).toBe(bridgeAt);
    const pin = pinOf({ refrain: FOUR });
    expect(songOf(KEY, 0, pin)).toEqual(songOf(KEY, 0));
    expect(openSong(0, { ...envAt(60), pin }, R.four)).toEqual(openSong(0, envAt(60), R.four));
    // An ending written first, then a type: song 0 takes the type's shape and opens on the section before its last
    // (THE_CATALOGUE Task 17; before it, the ending was not read and it opened on the type).
    const endFirst = pinOf({ bridge: AWAY }, { ending: 'thin', opensOn: 'end' });
    const song = songOf(KEY, 0, endFirst);
    expect(song.shapeId).toBe('bridge');
    expect(openSong(0, { ...envAt(60), pin: endFirst }, R.four).section.index).toBe(song.sections.length - 2);
  });

  it('with a type no shape holds pinned first, plays the opener and opens on the next pinned type it has', async () => {
    // A fixture whose shapes have no intro (the shipped tables' small types are read above, with no other part).
    vi.resetModules();
    vi.doMock('../data/songTables', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../data/songTables')>()),
      OPENER: { id: 'opener', sections: ['verse', 'chorus', 'outro'] },
      SHAPES: [{ id: 'fixture', sections: ['verse', 'chorus', 'bridge', 'chorus', 'outro'] }],
    }));
    try {
      const form = await import('./songForm');
      const pin = pinOf({ intro: 'C:I-IV-V', chorus: FOUR });
      expect(form.songOf(KEY, 0, pin).shapeId).toBe('opener');
      // Its chorus: the verse's join to it may lay a verse outro first.
      const chorusAt = form.songOf(KEY, 0, pin).sections.findIndex((s) => s.type === 'chorus');
      expect(chorusAt).toBeGreaterThan(0);
      expect(form.openSong(0, { ...envAt(60), pin }, R.four).section.index).toBe(chorusAt);
      // Nothing it has: the song's first section.
      expect(form.openSong(0, { ...envAt(60), pin: pinOf({ intro: 'C:I-IV-V' }) }, R.four).section.index).toBe(0);
    } finally {
      vi.doUnmock('../data/songTables');
      vi.resetModules();
    }
  });

  it.each(OPENS_ON)('from %s:%s, stepSong lays the rest of song 0, its gap and song 1 in turn, and forecast equals what it lays', (type, id) => {
    const pin = pinOf({ [type]: id });
    for (const key of OPEN_KEYS.slice(0, 4)) {
      for (const bpm of [30, 120]) {
        const env: SongEnv = { bpm, worldKey: key, pin };
        const opened = openSong(0, env, R.four);
        const song0 = songOf(key, 0, pin);
        const ahead = forecast(opened, env, R.four);
        const stepped: SongState[] = [];
        let now = opened;
        for (let i = 0; i < ahead.length; i += 1) {
          now = stepSong(now, now.section.start + now.section.bars, env, R.four);
          stepped.push(now);
        }
        const where = `${key} @${bpm}`;
        // Song 0's sections after the opening one, its gap (one past its last), then song 1's first.
        const indexes = [...Array.from({ length: song0.sections.length - opened.section.index }, (_, i) => opened.section.index + 1 + i), 0];
        expect(stepped.map((s) => s.section.index), where).toEqual(indexes);
        expect(stepped.map((s) => s.songIndex), where).toEqual([...indexes.slice(1).map(() => 0), 1]);
        expect(stepped.map((s) => s.section), where).toEqual(ahead);
        expect(stepped[stepped.length - 2].section.groups, where).toEqual([]);
      }
    }
  });

  it.each(OPENS_ON.filter(([type]) => 'borrows' in CAST_ROWS[type]))(
    'opened on %s:%s, a borrower has the groups its neighbour has out on the bar beside it, laid on the bars around it',
    (type, id) => {
      const pin = pinOf({ [type]: id });
      for (const key of OPEN_KEYS) {
        for (const bpm of [30, 60, 120]) {
          const env: SongEnv = { bpm, worldKey: key, pin };
          const opened = openSong(500, env, R.four).section;
          const song0 = songOf(key, 0, pin);
          const row = CAST_ROWS[type] as { borrows: 'next' | 'before' };
          let neighbour: LaidSection;
          if (row.borrows === 'next') {
            neighbour = forecast({ songIndex: 0, section: opened }, env, R.four)[0];
          } else {
            // The section before it, laid by the step on the bars before the world's first: a hand-laid bar before it.
            const before = song0.sections[opened.index - 1];
            const beforeStart = 500 - sectionBars(chordsOf(before), holdFor(bpm), before.passes);
            const hand: SongState = {
              songIndex: 0,
              section: { index: opened.index - 2, start: beforeStart - 1, bars: 1, hold: holdFor(bpm), map: [50, 50], take: 1, groups: [], singers: [] },
            };
            neighbour = stepSong(hand, beforeStart, env, R.four).section;
          }
          const where = `${key} @${bpm}`;
          expect(neighbour.index, where).toBe(opened.index + (row.borrows === 'next' ? 1 : -1));
          expect(row.borrows === 'next' ? neighbour.start : neighbour.start + neighbour.bars, where).toBe(row.borrows === 'next' ? 500 + opened.bars : 500);
          const edge = row.borrows === 'next' ? neighbour.start : neighbour.start + neighbour.bars - 1;
          const want = groupsOutOn(neighbour, edge).map((g) => ({
            ids: g.ids,
            from: 500,
            to: 500 + opened.bars - 1,
            weight: g.weight,
            ...(g.own ? { own: true as const } : {}),
          }));
          expect(opened.groups, where).toEqual(want);
          expect(opened.groups.length, where).toBeGreaterThan(0);
          expect(opened.take, where).toBe(neighbour.take);
        }
      }
    },
  );
});

describe("the pin's end: and double (THE_CATALOGUE §1.6, Task 17)", () => {
  const PIN_KEYS = ['12:68', '-84:131', '143:-57', ...WORLD_KEYS.slice(0, 20)];

  it('under end:fade ends every song of a world on a fading ending chorus, the opener included', () => {
    const pin = pinOf({}, { ending: 'fade', opensOn: 'end' });
    for (const key of PIN_KEYS) {
      twoLaps(key, pin).forEach((song, n) => {
        const last = song.sections[song.sections.length - 1];
        expect([song.ending, last.type, last.ending], `${key} song ${n}`).toEqual(['fade', 'chorus', 'fade']);
      });
    }
  });

  it.each(['outro', 'thin'] as const)('under end:%s gives every song that ending, the opener included', (ending) => {
    const pin = pinOf({}, { ending, opensOn: 'end' });
    for (const key of PIN_KEYS) {
      const plain = twoLaps(key);
      twoLaps(key, pin).forEach((song, n) => {
        const where = `${key} song ${n}`;
        expect(song.ending, where).toBe(ending);
        const last = song.sections[song.sections.length - 1];
        if (ending === 'outro') expect(last.type, where).toBe('outro');
        else expect([last.type, last.ending], where).toEqual(['chorus', 'thin']);
        // The drawn sections before the last are the song's own: only its last moves (and the join into it), and its
        // doubled chorus where it had one and an ending moves it off (a pin keeps the roll's double only beside a plain
        // ending).
        drawnOf(song).slice(0, -1).forEach((section, i) => {
          const was = drawnOf(plain[n])[i];
          expect({ ...section, doubled: undefined, passes: section.doubled ? section.passes / 2 : section.passes }, `${where} #${i}`).toEqual({
            ...was,
            doubled: undefined,
            passes: was.doubled ? was.passes / 2 : was.passes,
          });
        });
      });
    }
  });

  it('under double doubles the last chorus of every song with two choruses, the opener included, and no other', () => {
    const pin = pinOf({}, { doubled: true, opensOn: 'double' });
    let doubled = 0;
    for (const key of PIN_KEYS) {
      twoLaps(key, pin).forEach((song, n) => {
        const choruses = song.sections.filter((s) => s.type === 'chorus' && !s.ending);
        const where = `${key} song ${n} ${song.shapeId}`;
        if (choruses.length < 2) {
          expect(song.sections.some((s) => s.doubled), where).toBe(false);
          return;
        }
        expect(choruses.map((s) => s.doubled ?? false), where).toEqual([...choruses.slice(1).map(() => false), true]);
        expect(choruses[choruses.length - 1].passes, where).toBe(2 * choruses[0].passes);
        doubled += 1;
      });
      expect(songOf(key, 0, pin).sections.some((s) => s.doubled), key).toBe(true);
    }
    expect(doubled).toBeGreaterThan(PIN_KEYS.length);
  });

  it('under end:fade and double gives every song both: the ending chorus last, and its own last chorus doubled', () => {
    const pin = pinOf({}, { ending: 'fade', doubled: true, opensOn: 'end' });
    for (const key of PIN_KEYS) {
      twoLaps(key, pin).forEach((song, n) => {
        const where = `${key} song ${n} ${song.shapeId}`;
        const last = song.sections[song.sections.length - 1];
        expect([last.type, last.ending, last.doubled], where).toEqual(['chorus', 'fade', undefined]);
        const own = song.sections.filter((s) => s.type === 'chorus' && !s.ending);
        if (own.length >= 2) expect(own[own.length - 1].doubled, where).toBe(true);
      });
    }
  });

  it('opens a world pinned end:thin on the opener s last chorus, and lays the ending chorus next', () => {
    const pin = pinOf({}, { ending: 'thin', opensOn: 'end' });
    for (const key of PIN_KEYS) {
      for (const bpm of [30, 60, 120, 180]) {
        const env: SongEnv = { bpm, worldKey: key, pin };
        const opened = openSong(40, env, R.four);
        const song = songOf(key, 0, pin);
        const where = `${key} @${bpm}`;
        expect(song.shapeId, where).toBe(OPENER.id);
        expect(opened.section.index, where).toBe(song.sections.length - 2);
        expect(song.sections[opened.section.index].type, where).toBe('chorus');
        const next = stepSong(opened, opened.section.start + opened.section.bars, env, R.four);
        expect([next.songIndex, next.section.index, next.section.ending], where).toEqual([0, song.sections.length - 1, 'thin']);
      }
    }
  });

  it('opens a world pinned double on the doubled chorus', () => {
    const pin = pinOf({}, { doubled: true, opensOn: 'double' });
    for (const key of PIN_KEYS) {
      const opened = openSong(40, { bpm: 60, worldKey: key, pin }, R.four);
      expect(songOf(key, 0, pin).sections[opened.section.index].doubled, key).toBe(true);
    }
  });

  it('opens on what the next part names where song 0 has no doubled chorus, then on its first section', async () => {
    // Every shipped shape a pinned type can give song 0 has two choruses, so this needs a fixture opener with one:
    // no double to open on, so the verse.
    vi.resetModules();
    vi.doMock('../data/songTables', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../data/songTables')>()),
      OPENER: { id: 'opener', sections: ['intro', 'verse', 'chorus', 'outro'] },
    }));
    const key = PIN_KEYS[0];
    try {
      const form = await import('./songForm');
      const typeThenDouble = pinOf({ verse: FOUR }, { doubled: true, opensOn: 'double' });
      const song = form.songOf(key, 0, typeThenDouble);
      expect(song.shapeId).toBe('opener');
      expect(song.sections.some((s) => s.doubled)).toBe(false);
      expect(form.openSong(40, { bpm: 60, worldKey: key, pin: typeThenDouble }, R.four).section.index).toBe(1);
    } finally {
      vi.doUnmock('../data/songTables');
      vi.resetModules();
    }
    // An unknown ending opens nowhere in particular: the opener's first section, as with no pin.
    const loud = pinOf({}, { ending: 'loud', opensOn: 'end' });
    expect(openSong(40, { bpm: 60, worldKey: key, pin: loud }, R.four)).toEqual(openSong(40, { bpm: 60, worldKey: key }, R.four));
  });

  it('gives what the key rolls with no pin, before and after a pinned read of the same key', () => {
    const pin = pinOf({}, { ending: 'fade', doubled: true, opensOn: 'end' });
    for (const key of PIN_KEYS) {
      const before = JSON.stringify(twoLaps(key));
      twoLaps(key, pin);
      expect(JSON.stringify(twoLaps(key)), key).toBe(before);
      expect(JSON.stringify(twoLaps(key, null)), key).toBe(before);
    }
  });

  it('changes nothing under end:loud, and pinFaults names it', () => {
    const pin = pinOf({}, { ending: 'loud', opensOn: 'end' });
    for (const key of PIN_KEYS) expect(twoLaps(key, pin), key).toEqual(twoLaps(key));
    expect(pinFaults(pin)).toEqual([expect.stringMatching(/loud/)]);
  });
});

// ========================================
// THE DIAL (CHORD_GRAMMAR §1.6, Task 32)
// ========================================

/** Song bands that draw every song map as one climb from `from` to `to`: no spread in either end. */
const rampBands = (from: number, to: number): SongBands => ({
  direction: { weights: { climb: 1, level: 0, fall: 0 } },
  low: { min: from, max: from },
  high: { min: to, max: to },
});

/** The first of 200 fixture keys whose song map at place 1 under `bands` has two points: a straight line, no bend. */
const twoPointKey = (bands: SongBands): string =>
  Array.from({ length: 200 }, (_, i) => `dial-fixture:${i}`).find((key) => songMapOf(key, 1, bands).length === 2)!;

/** A five-section fixture shape: the intro, a verse, the chorus at the song's centre, a verse, the outro. */
const DIAL_FIVE: SongShape = { id: 'dial-five', sections: ['intro', 'verse', 'chorus', 'verse', 'outro'] };

/** The type leans the dial adds (MAP_ROWS, HOW_BUSY §1.4), written out: the oracle reads no table. */
const LEAN: Partial<Record<SectionType, number>> = { intro: -10, verse: -5, chorus: 10, bridge: -5, outro: -10 };

/** A song map read at `share` of its length (0 to 1), its points evenly spaced, straight lines between. */
function mapAt(map: readonly number[], share: number): number {
  const at = share * (map.length - 1);
  const from = Math.min(map.length - 2, Math.floor(at));
  return map[from] + (map[from + 1] - map[from]) * (at - from);
}

/** The dial of section `index` of `shape` by spec §1.6, worked out from the song map alone. */
const dialOracle = (map: readonly number[], shape: SongShape, index: number): number =>
  Math.round(Math.min(100, Math.max(0, mapAt(map, (index + 0.5) / shape.sections.length) + (LEAN[shape.sections[index]] ?? 0))));

/** The band a dial falls in, by spec §1.6's table, written out. */
const bandOracle = (dial: number) => (dial <= 33 ? 'low' : dial <= 66 ? 'mid' : 'high');

/** Every song of `key` through one lap of its setlist, the opener first. */
const lapOf = (key: string, bands?: SongBands): Song[] =>
  Array.from({ length: 1 + setlistSizeOf(key) }, (_, i) => songOf(key, i, undefined, bands));

describe('dialOf (CHORD_GRAMMAR §1.6, Task 32)', () => {
  const ramp = rampBands(20, 80);
  const key = twoPointKey(ramp);

  it('reads the map at each section s centre by count and adds its type s lean: the chorus at the centre of [20, 80] is 60, the intro 16', () => {
    // Not vacuous: the fixture's map is the straight line from 20 to 80.
    expect(songMapOf(key, 1, ramp)).toEqual([20, 80]);
    // The chorus, third of five, at half the song: 50, plus 10.
    expect(dialOf(key, 1, DIAL_FIVE, 2, ramp)).toBe(60);
    // The intro, first of five, at a tenth of the song: 26, less 10.
    expect(dialOf(key, 1, DIAL_FIVE, 0, ramp)).toBe(16);
    // The verses at three and seven tenths: 38 and 62, less 5 each.
    expect(dialOf(key, 1, DIAL_FIVE, 1, ramp)).toBe(33);
    expect(dialOf(key, 1, DIAL_FIVE, 3, ramp)).toBe(57);
    // The outro at nine tenths: 74, less 10.
    expect(dialOf(key, 1, DIAL_FIVE, 4, ramp)).toBe(64);
  });

  it('rounds: the intro, first of four, at an eighth of [20, 80] is 27.5 less 10, so 18', () => {
    const four: SongShape = { id: 'dial-four', sections: ['intro', 'verse', 'chorus', 'outro'] };
    expect(dialOf(key, 1, four, 0, ramp)).toBe(18);
  });

  it('keeps the dial inside 0 to 100: an intro on a map at 0 reads 0, a chorus on a map at 100 reads 100', () => {
    const floor = rampBands(0, 0);
    const top = rampBands(100, 100);
    expect(dialOf(twoPointKey(floor), 1, DIAL_FIVE, 0, floor)).toBe(0);
    expect(dialOf(twoPointKey(top), 1, DIAL_FIVE, 2, top)).toBe(100);
  });

  it('reads the map of the song s own place in the bands handed in, a map of three or four points included', () => {
    const shape = SHAPES[0];
    const seen = new Set<number>();
    for (const worldKey of WORLD_KEYS.slice(0, 40)) {
      for (const place of [0, 1, 2]) {
        for (const bands of [CLASSIC_SONG, TRENCH_SONG]) {
          const map = songMapOf(worldKey, place, bands);
          seen.add(map.length);
          shape.sections.forEach((_, index) =>
            expect(dialOf(worldKey, place, shape, index, bands), `${worldKey} ${place} ${index}`).toBe(dialOracle(map, shape, index)),
          );
        }
      }
    }
    expect([...seen].sort()).toEqual([2, 3, 4]);
  });
});

describe('bandOf (CHORD_GRAMMAR §1.6, Task 32)', () => {
  it('splits the dial at 33/34 and 66/67: low, mid and high', () => {
    expect([0, 33, 34, 66, 67, 100].map(bandOf)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
  });
});

describe('songOf gains bands: every section carries its dial and band (CHORD_GRAMMAR §1.6, Task 32)', () => {
  it('gives every section of every grid song its dial by the oracle and its band, a connector the dial of the section it leads into', () => {
    let connectors = 0;
    for (const key of WORLD_KEYS) {
      lapOf(key).forEach((song, n) => {
        const shape = SHAPE_OF.get(song.shapeId)!;
        const map = songMapOf(key, songPlace(key, n), CLASSIC_SONG);
        const drawn = song.sections.filter((s) => s.connector === undefined);
        // The drawn sections are the shape's, one for one (the ending chorus in the outro's place).
        expect(drawn.length, `${key} song ${n}`).toBe(shape.sections.length);
        drawn.forEach((s, i) => expect(s.dial, `${key} song ${n} section ${i}`).toBe(dialOracle(map, shape, i)));
        song.sections.forEach((s, i) => {
          expect(s.band, `${key} song ${n} section ${i}`).toBe(bandOracle(s.dial));
          if (s.connector === undefined) return;
          connectors += 1;
          expect(s.dial, `${key} song ${n} connector ${i}`).toBe(song.sections[i + 1].dial);
        });
      });
    }
    // Not vacuous: the grid lays connectors, and its dials reach all three bands.
    expect(connectors).toBeGreaterThan(0);
    const bands = new Set(WORLD_KEYS.flatMap((key) => lapOf(key).flatMap((song) => song.sections.map((s) => s.band))));
    expect([...bands].sort()).toEqual(['high', 'low', 'mid']);
  });

  it('gives a pinned song, a forced connector among its sections, its dials the same way', () => {
    const pin: SongPin = { progressions: { verse: 'A:vi7-ii7-V-I', verseOutro: 'A:ii7-V7' }, opensOn: 'verse' };
    for (const key of WORLD_KEYS.slice(0, 20)) {
      [0, 1].forEach((n) => {
        const song = songOf(key, n, pin);
        const shape = SHAPE_OF.get(song.shapeId)!;
        const map = songMapOf(key, songPlace(key, n), CLASSIC_SONG);
        song.sections
          .filter((s) => s.connector === undefined)
          .forEach((s, i) => expect(s.dial, `${key} song ${n} section ${i}`).toBe(dialOracle(map, shape, i)));
        song.sections.forEach((s, i) => s.connector && expect(s.dial).toBe(song.sections[i + 1].dial));
      });
    }
  });

  it('agrees with Classic s bands when handed none', () => {
    for (const key of WORLD_KEYS.slice(0, 40)) expect(lapOf(key), key).toEqual(lapOf(key, CLASSIC_SONG));
  });

  it('reads Trench s bands into the dials and, since Task 33, into the music: some songs walk other roles, keys or chords', () => {
    const music = (song: Song) => song.sections.map(({ written, chords }) => ({ written, chords }));
    let dials = 0;
    let songs = 0;
    for (const key of WORLD_KEYS.slice(0, 40)) {
      const classic = lapOf(key);
      lapOf(key, TRENCH_SONG).forEach((song, n) => {
        const drawn = (s: Song) => s.sections.filter((section) => section.connector === undefined).map((section) => section.dial);
        if (drawn(song).join() !== drawn(classic[n]).join()) dials += 1;
        if (JSON.stringify(music(song)) !== JSON.stringify(music(classic[n]))) songs += 1;
      });
    }
    expect(dials).toBeGreaterThan(0);
    expect(songs).toBeGreaterThan(0);
  });

  it('remembers each song on its bands: two bands asked in turn give each its own dials, again and again', () => {
    const key = WORLD_KEYS[3];
    const ramp = rampBands(0, 0);
    const top = rampBands(100, 100);
    const low = songOf(key, 1, undefined, ramp);
    const high = songOf(key, 1, undefined, top);
    expect(low.sections.every((s) => s.band === 'low')).toBe(true);
    expect(high.sections.some((s) => s.band === 'high')).toBe(true);
    expect(songOf(key, 1, undefined, ramp)).toEqual(low);
    expect(songOf(key, 1, undefined, top)).toEqual(high);
  });

  it('tells apart two bands that differ in one value, each of the seven in turn', () => {
    const base: SongBands = { direction: { weights: { climb: 1, level: 1, fall: 1 } }, low: { min: 10, max: 30 }, high: { min: 70, max: 90 } };
    const w = base.direction.weights;
    const variants: [string, SongBands][] = [
      ['climb', { ...base, direction: { weights: { ...w, climb: 4 } } }],
      ['level', { ...base, direction: { weights: { ...w, level: 4 } } }],
      ['fall', { ...base, direction: { weights: { ...w, fall: 4 } } }],
      ['low.min', { ...base, low: { min: 0, max: 30 } }],
      ['low.max', { ...base, low: { min: 10, max: 45 } }],
      ['high.min', { ...base, high: { min: 50, max: 90 } }],
      ['high.max', { ...base, high: { min: 70, max: 100 } }],
    ];
    /** Song 1's dials by the oracle, in `bands`. */
    const expected = (key: string, bands: SongBands) => {
      const song = songOf(key, 1);
      const shape = SHAPE_OF.get(song.shapeId)!;
      const map = songMapOf(key, songPlace(key, 1), bands);
      return shape.sections.map((_, i) => dialOracle(map, shape, i));
    };
    const drawnDials = (song: Song) => song.sections.filter((s) => s.connector === undefined).map((s) => s.dial);
    for (const [name, variant] of variants) {
      // A grid world whose song 1 has dials that differ in the two bands, so a memo that mixes them up is seen.
      const key = WORLD_KEYS.find((k) => expected(k, base).join() !== expected(k, variant).join());
      expect(key, name).toBeDefined();
      expect(drawnDials(songOf(key!, 1, undefined, base)), name).toEqual(expected(key!, base));
      expect(drawnDials(songOf(key!, 1, undefined, variant)), name).toEqual(expected(key!, variant));
    }
  });

  it('hands back a copy: a section changed by a caller changes nothing of the next read', () => {
    const key = WORLD_KEYS[5];
    const first = songOf(key, 2, undefined, TRENCH_SONG);
    const dial = first.sections[0].dial;
    first.sections[0].dial = -1;
    expect(songOf(key, 2, undefined, TRENCH_SONG).sections[0].dial).toBe(dial);
  });
});

describe('chordAt and the lay read the song in the env s bands (CHORD_GRAMMAR §1.6, Task 32)', () => {
  it('opens a pinned world on the type it names in the song of the env s bands, where the bands move it (Task 33)', () => {
    const pin = pinOf({ verse: FOUR });
    let moved = 0;
    for (const worldKey of WORLD_KEYS) {
      const verseAt = (bands?: SongBands) => songOf(worldKey, 0, pin, bands).sections.findIndex((s) => s.type === 'verse');
      const opened = openSong(0, { bpm: 60, worldKey, pin, bands: TRENCH_SONG }, R.four);
      expect(opened.section.index, worldKey).toBe(verseAt(TRENCH_SONG));
      if (verseAt(TRENCH_SONG) !== verseAt()) moved += 1;
    }
    // Not vacuous: on some worlds Trench's joins put the verse at another index than Classic's do.
    expect(moved).toBeGreaterThan(0);
  });

  it('reads the chords of the song in the env s bands, live and from the forecast (Task 33: the bands walk the chords)', () => {
    const env: SongEnv = { ...envAt(60), bands: TRENCH_SONG };
    const run = expectedRun(20, 0, 60, R.four, TRENCH_SONG);
    const end = run[run.length - 1].section.start;
    let moved = 0;
    for (let m = 0; m < end; m += 1) {
      const state = [...run].reverse().find((s) => s.section.start <= m)!;
      const live = heard(chordAt(state, m, env));
      expect(live, `m${m}`).toBe(oracleChord(state, m, TRENCH_SONG));
      expect(heard(chordAt(run[0], m, env)), `m${m} from the forecast`).toBe(live);
      if (live !== heard(chordAt(run[0], m, envAt(60)))) moved += 1;
    }
    // Not vacuous: Trench's song plays other chords than Classic's on some bars.
    expect(moved).toBeGreaterThan(0);
  });
});

// ========================================
// THE BANDS APPLIED (docs/specs/CHORD_GRAMMAR.md §1.6, §1.7; the plan's Task 33)
// ========================================

/** The distinct pitch classes of a chord's chord-tone slots: four at one colour, five at two (§1.9). */
const distinctTones = (chord: Pick<BuiltChord, 'notes' | 'tones'>): number =>
  new Set(chord.notes.filter((_, slot) => chord.tones[slot]).map(pitchClass)).size;

describe('the bands applied (CHORD_GRAMMAR §1.6, Task 33)', () => {
  it('walks a world whose map is flat at 10 in the low band: every role at distance 0 or 1, every chord one colour', () => {
    const flat = rampBands(10, 10);
    let chords = 0;
    let songs = 0;
    for (const key of WORLD_KEYS.slice(0, 40)) {
      for (const [n, song] of lapOf(key, flat).entries()) {
        // A map of three or four points bends its middle (SONG_MAP_BEND): only a song whose map is flat at 10 is read.
        if (!songMapOf(key, songPlace(key, n), flat).every((point) => point === 10)) continue;
        songs += 1;
        for (const [i, section] of song.sections.entries()) {
          const where = `${key} song ${n} #${i} ${labelOf(section.type, section.written, section.switched)}`;
          expect(section.band, where).toBe('low');
          // A connector lifted past its band is the one a band lets through, and the sweep marks it (§1.7).
          if (section.connector !== 'lifted') {
            for (const role of section.written.roles) expect(roleOf(role)!.distance, `${where} ${role}`).toBeLessThanOrEqual(1);
          }
          for (const chord of section.chords) {
            expect(distinctTones(chord), `${where} ${chord.name}`).toBe(4);
            chords += 1;
          }
        }
      }
    }
    expect(songs).toBeGreaterThan(50);
    expect(chords).toBeGreaterThan(500);
  });

  it('keeps every role of every walk inside its section s band, a copy inside its source s (the grid under Classic)', () => {
    const seen = { sections: 0, copies: 0, bands: new Set<DialBand>() };
    for (const key of WORLD_KEYS) {
      lapOf(key).forEach((song, n) => {
        song.sections.forEach((section, i) => {
          const where = `${key} song ${n} #${i} ${labelOf(section.type, section.written, section.switched)} ${section.band}`;
          // A copy plays its source's written progression: the chorus's for an intro variant and the ending chorus,
          // the section before's for an outro variant, its last role swapped for one that ends (distance 0 or 1).
          const source = section.variant === 'chorus' || section.ending ? 'chorus' : section.variant === 'before' ? drawnOf(song)[drawnOf(song).indexOf(section) - 1].type : undefined;
          const band = source ? walkBandIn(song, source) : section.band;
          if (source) seen.copies += 1;
          seen.sections += 1;
          seen.bands.add(section.band);
          for (const role of section.written.roles) expect(roleOf(role)!.distance, `${where} ${role}`).toBeLessThanOrEqual(DISTANCE[band]);
          // A walk two sections share keeps inside the lower band.
          if (!source && !section.connector) expect(ORDER.indexOf(walkBandIn(song, section.type)), where).toBeLessThanOrEqual(ORDER.indexOf(section.band));
        });
      });
    }
    expect(seen.copies).toBeGreaterThan(100);
    expect([...seen.bands].sort()).toEqual(['high', 'low', 'mid']);
  });

  it('voices every chord at its section s colours: four tones at one, five at two; the mid band draws both, one a type a song', () => {
    const mid = new Map<string, number>();
    const introBands = new Set<DialBand>();
    for (const key of WORLD_KEYS) {
      lapOf(key).forEach((song, n) => {
        const midOf = new Map<SectionType, 1 | 2>();
        song.sections.forEach((section, i) => {
          const where = `${key} song ${n} #${i} ${section.type} ${section.band}`;
          const colours = section.connector ? song.sections[i + 1].colours : coloursOf(section);
          expect(section.colours, where).toBe(colours);
          for (const chord of section.chords) expect(distinctTones(chord), `${where} ${chord.name}`).toBe(colours === 1 ? 4 : 5);
          if (section.type === 'intro' && section.variant === 'chorus') introBands.add(section.band);
          if (section.band !== 'mid' || section.connector || section.variant === 'chorus') return;
          mid.set(String(colours), (mid.get(String(colours)) ?? 0) + 1);
          // The ending chorus draws as the chorus does: one draw a type a song.
          expect(midOf.get(section.type) ?? colours, where).toBe(colours);
          midOf.set(section.type, colours!);
        });
      });
    }
    // The mid band's draw gives both, not far from evenly; the plainer intro sits in more than one band.
    expect(mid.get('1')! / (mid.get('1')! + mid.get('2')!)).toBeGreaterThan(0.35);
    expect(mid.get('1')! / (mid.get('1')! + mid.get('2')!)).toBeLessThan(0.65);
    expect(introBands.size).toBeGreaterThan(1);
  });

  it('moves a key only within its type s band s steps and onto a key that shares a chord; the low band never moves one', () => {
    const moves = { low: 0, mid: 0, high: 0, moved: 0 };
    for (const key of WORLD_KEYS) {
      lapOf(key).forEach((song, n) => {
        const pairs: [SectionType, SectionType][] = [['verse', 'chorus'], ['chorus', 'bridge']];
        for (const [from, to] of pairs) {
          const a = sectionOf(song, from)?.written.key;
          const b = sectionOf(song, to)?.written.key;
          if (!a || !b) continue;
          const band = walkBandIn(song, to);
          const where = `${key} song ${n} ${from} ${a} → ${to} ${b} in ${band}`;
          moves[band] += 1;
          expect(fifthsBetween(a, b), where).toBeLessThanOrEqual(STEPS[band]);
          if (a === b) continue;
          moves.moved += 1;
          expect(sharesChord(a, b), where).toBe(true);
        }
      });
    }
    // Every band reached at a join that may move, and keys moved somewhere.
    expect(Math.min(moves.low, moves.mid, moves.high)).toBeGreaterThan(0);
    expect(moves.moved).toBeGreaterThan(0);
  });

  it('draws each kind of section s mid-band colours on its own stream: every kind plays at one colour and at two on the grid', () => {
    // A kind is a type with its marks: an outro that ends the section before draws on the outro's stream after its
    // variant draw, as an own walk draws after its walk. Connectors take the colours of what they lead into, and an
    // intro playing the chorus's is at one in every band: neither draws.
    const seen = new Map<string, Set<number>>();
    for (const key of WORLD_KEYS) {
      for (const song of lapOf(key)) {
        for (const section of song.sections) {
          if (section.band !== 'mid' || section.connector || section.variant === 'chorus') continue;
          const kind = [section.type, section.variant, section.ending && 'ending'].filter(Boolean).join(':');
          seen.set(kind, (seen.get(kind) ?? new Set()).add(section.colours));
        }
      }
    }
    expect([...seen.keys()]).toContain('outro:before');
    for (const [kind, colours] of seen) expect([...colours].sort(), kind).toEqual([1, 2]);
  });

  it('opens rich and plains out on a falling song: every opener s first chorus has as many colours as its last section, or more', () => {
    const falling: SongBands = { direction: { weights: { climb: 0, level: 0, fall: 1 } }, low: { min: 10, max: 20 }, high: { min: 85, max: 95 } };
    let richer = 0;
    for (const key of WORLD_KEYS) {
      const opener = songOf(key, 0, undefined, falling);
      const first = opener.sections.find((s) => s.type === 'chorus')!;
      const last = opener.sections[opener.sections.length - 1];
      expect(first.colours, key).toBeGreaterThanOrEqual(last.colours);
      if (first.colours > last.colours) richer += 1;
    }
    expect(richer).toBeGreaterThan(WORLD_KEYS.length / 2);
  });
});

/** The distance a band lets a walk reach and the steps it lets a key move (§1.6's table), written out. */
const DISTANCE: Record<DialBand, number> = { low: 1, mid: 2, high: 3 };
const STEPS: Record<DialBand, number> = { low: 0, mid: 1, high: 3 };
const ORDER: readonly DialBand[] = ['low', 'mid', 'high'];

/** The band `type`'s walk reads in `song` (§1.6, Task 33): the lowest of the bands of its own drawn sections, the
 *  ending chorus (a copy at the outro's place) aside. */
function walkBandIn(song: Song, type: SectionType): DialBand {
  const own = song.sections.filter((s) => s.type === type && !s.connector && !s.ending);
  return ORDER[Math.min(...own.map((s) => ORDER.indexOf(s.band)))];
}

// ========================================
// THE PIN'S BAND, SONG AND SECTION (CHORD_GRAMMAR Task 40a)
// ========================================

/** A pin of a band, a song or a section with no type: nothing in it to open on. */
const placePin = (extra: Partial<SongPin>): SongPin => ({ progressions: {}, ...extra });

/** The colours a band voices every chord at where it admits one count (§1.6's table, written out); the mid band's two
 *  are drawn. */
const ONE_COUNT: Partial<Record<DialBand, number>> = { low: 1, high: 2 };

describe('the pin s band (CHORD_GRAMMAR Task 40a)', () => {
  it('lays every section of every song in the pinned band: its dial as read, its colours and reach the band s, the shape the world s own', () => {
    let moved = 0;
    for (const key of WORLD_KEYS.slice(0, 24)) {
      const plain = lapOf(key);
      for (const band of ORDER) {
        const pin = placePin({ band });
        plain.forEach((was, n) => {
          const song = songOf(key, n, pin);
          const where = `${key} song ${n} band:${band}`;
          expect(song.shapeId, where).toBe(was.shapeId);
          expect(song.ending, where).toBe(was.ending);
          // The drawn sections keep their types and the dials the song map gave them; only the band is the pin's.
          expect(drawnOf(song).map((s) => [s.type, s.dial]), where).toEqual(drawnOf(was).map((s) => [s.type, s.dial]));
          song.sections.forEach((section, i) => {
            const at = `${where} #${i} ${labelOf(section.type, section.written, section.switched)}`;
            expect(section.band, at).toBe(band);
            // An intro playing the chorus's is plainer in every band (§1.8).
            if (ONE_COUNT[band] !== undefined && section.variant !== 'chorus') expect(section.colours, at).toBe(ONE_COUNT[band]);
            // A connector lifted past its band is the one a band lets through (§1.7).
            if (section.connector !== 'lifted') {
              for (const role of section.written.roles) expect(roleOf(role)!.distance, `${at} ${role}`).toBeLessThanOrEqual(DISTANCE[band]);
            }
          });
          if (JSON.stringify(song.sections.map((s) => s.written)) !== JSON.stringify(was.sections.map((s) => s.written))) moved += 1;
        });
      }
    }
    // The band reaches the walks: songs play other progressions than the dial gave them.
    expect(moved).toBeGreaterThan(20);
  });

  it('keeps a pinned type s colour draw in the mid band: a pinned chorus plays the colours the unpinned chorus plays, one or two', () => {
    const seen = { 1: 0, 2: 0 };
    for (const key of WORLD_KEYS.slice(0, 24)) {
      const plain = lapOf(key).map((_, n) => songOf(key, n, placePin({ band: 'mid' })));
      plain.forEach((was, n) => {
        const song = songOf(key, n, pinOf({ chorus: FOUR }, { band: 'mid' }));
        drawnOf(song).forEach((section, i) => {
          if (section.type !== 'chorus') return;
          const where = `${key} song ${n} #${i}`;
          expect(section.written, where).toEqual(parseWritten(FOUR));
          // The colour draw is the chorus's walk's (§1.6), whatever progression the pin plays in its place.
          expect(section.colours, where).toBe(drawnOf(was)[i].colours);
          seen[section.colours] += 1;
        });
      });
    }
    // The mid band draws both counts, so a pinned chorus that lost its draw would play one where the walk drew two.
    expect(seen[1]).toBeGreaterThan(0);
    expect(seen[2]).toBeGreaterThan(0);
  });

  it('ignores a band that is none of the three: the song is the unpinned one', () => {
    for (const band of ['loud', 'Low', '', 'mid ']) {
      expect(songOf(KEY, 1, placePin({ band })), JSON.stringify(band)).toEqual(songOf(KEY, 1));
    }
  });
});

describe('the pin s song and section: where the world opens (CHORD_GRAMMAR Task 40a)', () => {
  const at = (pin: SongPin, bpm = 60): SongEnv => ({ ...envAt(bpm), pin });

  it('opens on song n s first section under song:n, past the setlist round as the step goes', () => {
    for (const bpm of [60, 150]) {
      for (const n of [1, 2, 3, 9]) {
        const env = at(placePin({ song: String(n) }), bpm);
        expect(openSong(7, env, R.four), `${bpm} ${n}`).toEqual({ songIndex: n, section: expectedSection(n, 0, 7, bpm, R.four) });
        expect(openingPlace(env), `${bpm} ${n}`).toEqual({ songIndex: n, index: 0 });
      }
    }
    // Song 0 is the opener, as without.
    expect(openSong(7, at(placePin({ song: '0' })), R.four)).toEqual(openSong(7, envAt(60), R.four));
  });

  it('opens on section k of the song under section:k, counted from 1 as the song line counts, connectors and the ending chorus among them', () => {
    const sections = songOf(KEY, 2).sections;
    expect(sections.some((s) => s.connector)).toBe(true);
    for (let k = 1; k <= sections.length; k += 1) {
      const env = at(placePin({ song: '2', section: String(k) }));
      expect(openSong(7, env, R.four), `${k}`).toEqual({ songIndex: 2, section: expectedSection(2, k - 1, 7, 60, R.four) });
      expect(openingPlace(env), `${k}`).toEqual({ songIndex: 2, index: k - 1 });
    }
    // With no song named, song 0's.
    expect(openSong(7, at(placePin({ section: '2' })), R.four)).toEqual({ songIndex: 0, section: expectedSection(0, 1, 7, 60, R.four) });
  });

  it('opens on the song s first section for a section past its last or one that is not a whole number from 1', () => {
    const last = songOf(KEY, 2).sections.length;
    for (const section of [String(last + 1), '99', '0', '-1', '1.5', 'x', '2a']) {
      expect(openSong(7, at(placePin({ song: '2', section })), R.four), section).toEqual({ songIndex: 2, section: expectedSection(2, 0, 7, 60, R.four) });
    }
  });

  it('opens on song 0 for a song that is not a whole number', () => {
    for (const song of ['-1', '1.5', 'x', '2a', '']) {
      expect(openSong(7, at(placePin({ song })), R.four), JSON.stringify(song)).toEqual(openSong(7, envAt(60), R.four));
    }
  });

  it('opens on the section asked for over the pinned type it would open on; with a song alone, on that song s pinned type', () => {
    const typed = pinOf({ chorus: FOUR });
    const opened = openSong(7, at(typed), R.four);
    expect(songOf(KEY, 0, typed).sections[opened.section.index].type).toBe('chorus');
    expect(opened.section.index).toBeGreaterThan(0);
    // The section asked for wins.
    expect(openingPlace(at(pinOf({ chorus: FOUR }, { section: '1' })))).toEqual({ songIndex: 0, index: 0 });
    // A song alone opens on that song's first pinned chorus.
    const later = pinOf({ chorus: FOUR }, { song: '2' });
    const there = openSong(7, at(later), R.four);
    expect(there.songIndex).toBe(2);
    expect(there.section.index).toBe(songOf(KEY, 2, later).sections.findIndex((s) => s.type === 'chorus'));
  });

  it('steps on from where it opened: the song after song n is n + 1', () => {
    const env = at(placePin({ song: '2', section: '2' }));
    const opened = openSong(7, env, R.four);
    const sections = songOf(KEY, 2).sections.length;
    let now = opened;
    // Through the rest of song 2 and its gap.
    for (let i = 1; i <= sections; i += 1) now = stepSong(now, now.section.start + now.section.bars, env, R.four);
    expect(now).toEqual({ songIndex: 3, section: expectedSection(3, 0, now.section.start, 60, R.four) });
  });
});

describe('pinFaults: the pin s band, song and section (CHORD_GRAMMAR Task 40a)', () => {
  it('names a band, a song and a section it cannot read', () => {
    expect(pinFaults(placePin({ band: 'loud' }))).toEqual(['pin: "loud" is not a band (low, mid or high); "band:loud" is ignored']);
    for (const song of ['x', '-1', '1.5']) {
      expect(pinFaults(placePin({ song })), song).toEqual([`pin: "${song}" is not a song number (0 is the opener); "song:${song}" is ignored`]);
    }
    for (const section of ['0', '-1', '1.5', 'x']) {
      expect(pinFaults(placePin({ section })), section).toEqual([`pin: "${section}" is not a section number (1 is the first); "section:${section}" is ignored`]);
    }
  });

  it('names a section past the song s last when handed the world, read in the pin s band', () => {
    const sections = songOf(KEY, 2).sections.length;
    const past = placePin({ song: '2', section: String(sections + 1) });
    expect(pinFaults(past)).toEqual([]);
    expect(pinFaults(past, { worldKey: KEY })).toEqual([`pin: song 2 has ${sections} sections; "section:${sections + 1}" is ignored`]);
    // Song 0 when none is named.
    const far = placePin({ section: '40' });
    expect(pinFaults(far, { worldKey: KEY })).toEqual([`pin: song 0 has ${songOf(KEY, 0).sections.length} sections; "section:40" is ignored`]);
    // The song's sections as the pin's band lays them: Kryndara's song 1 has fewer in the low band than the dial gives
    // it, so the section after the low band's last is past the end only in the low band.
    const lowCount = songOf(KEY, 1, placePin({ band: 'low' })).sections.length;
    expect(songOf(KEY, 1).sections.length).toBeGreaterThan(lowCount);
    const low = placePin({ band: 'low', song: '1', section: String(lowCount + 1) });
    expect(pinFaults(low, { worldKey: KEY })).toEqual([`pin: song 1 has ${lowCount} sections; "section:${lowCount + 1}" is ignored`]);
  });

  it('names nothing for a band, a song and a section it reads, with the world or without', () => {
    const last = songOf(KEY, 2).sections.length;
    for (const band of ORDER) {
      const pin = placePin({ band, song: '2', section: String(Math.min(last, songOf(KEY, 2, placePin({ band })).sections.length)) });
      expect(pinFaults(pin), band).toEqual([]);
      expect(pinFaults(pin, { worldKey: KEY }), band).toEqual([]);
    }
    expect(pinFaults(placePin({ song: '0', section: '1' }), { worldKey: KEY })).toEqual([]);
  });
});

describe("pinFaults: a candidate whose type the pinned song does not play (listening board Task 10, the board's spec §1.3)", () => {
  /** A candidate of `type` in Hymn's style: only its type is read here. */
  const candidateOf = (type: TuneType): TuneCandidate => ({ type, style: TUNE_STYLES.hymn, stream: 'board:task10', key: 'task10' });
  const SONGS = [0, 1, 2, 3, 4];
  const plays = (n: number, type: TuneType) => songWrittenByType(songOf(KEY, n))[type] !== undefined;
  const withBridge = SONGS.filter((n) => plays(n, 'bridge'));
  const noBridge = SONGS.filter((n) => !plays(n, 'bridge'));

  it('names a bridge candidate pinned on a song with no bridge, by its type and the song s number', () => {
    expect(noBridge.length).toBeGreaterThan(0);
    for (const n of noBridge) {
      const pin = placePin({ song: String(n), candidate: candidateOf('bridge') });
      expect(pinFaults(pin, { worldKey: KEY }), `song ${n}`).toEqual([`pin: song ${n} has no bridge; the bridge candidate is not heard`]);
    }
  });

  it('names nothing for a candidate whose type the song plays, nor without a candidate', () => {
    expect(withBridge.length).toBeGreaterThan(0);
    for (const n of withBridge) {
      expect(pinFaults(placePin({ song: String(n), candidate: candidateOf('bridge') }), { worldKey: KEY }), `song ${n}`).toEqual([]);
    }
    for (const n of SONGS.filter((n) => plays(n, 'chorus'))) {
      expect(pinFaults(placePin({ song: String(n), candidate: candidateOf('chorus') }), { worldKey: KEY }), `song ${n}`).toEqual([]);
      expect(pinFaults(placePin({ song: String(n) }), { worldKey: KEY }), `song ${n}`).toEqual([]);
    }
  });

  it('reads song 0 when the pin names none, and the world only when handed it', () => {
    const fault = ['pin: song 0 has no bridge; the bridge candidate is not heard'];
    expect(pinFaults(placePin({ candidate: candidateOf('bridge') }), { worldKey: KEY })).toEqual(plays(0, 'bridge') ? [] : fault);
    for (const n of noBridge) expect(pinFaults(placePin({ song: String(n), candidate: candidateOf('bridge') })), `song ${n}`).toEqual([]);
  });

  it('adds its line after the faults the pin already had, which are unchanged', () => {
    const [n] = noBridge;
    const bad = placePin({ song: String(n), band: 'loud', sing: '13' });
    const before = pinFaults(bad, { worldKey: KEY });
    expect(before).toHaveLength(2);
    expect(pinFaults({ ...bad, candidate: candidateOf('bridge') }, { worldKey: KEY })).toEqual([
      ...before,
      `pin: song ${n} has no bridge; the bridge candidate is not heard`,
    ]);
  });
});

describe('the pin s singer (THE_SINGER Task 19)', () => {
  it('names a singer that is not a robot s number, 1 to MAX_ROBOTS', () => {
    for (const sing of ['0', 'x', '1.5', '13', '-1', '2a', '']) {
      expect(pinFaults(placePin({ sing })), JSON.stringify(sing)).toEqual([`pin: "${sing}" is not a robot's number (1 to 12); "sing:${sing}" is ignored`]);
    }
  });

  it('names nothing for a robot s number, the first and the last among them, with the world or without', () => {
    for (const sing of ['1', '4', '12']) {
      expect(pinFaults(placePin({ sing })), sing).toEqual([]);
      expect(pinFaults(placePin({ sing, section: '3' }), { worldKey: KEY }), sing).toEqual([]);
    }
  });

  it('names a cast that is not one, two or three (THE_SINGER Task 33)', () => {
    for (const cast of ['four', 'zero', '2', 'One', '']) {
      expect(pinFaults(placePin({ cast })), JSON.stringify(cast)).toEqual([`pin: "${cast}" is not a casting (one, two or three); "cast:${cast}" is ignored`]);
    }
    for (const cast of ['one', 'two', 'three']) {
      expect(pinFaults(placePin({ cast })), cast).toEqual([]);
      expect(pinFaults(placePin({ cast, section: '3' }), { worldKey: KEY }), cast).toEqual([]);
    }
  });

  it('names a cast beside a sing, which plays one voice and ignores it', () => {
    expect(pinFaults(placePin({ cast: 'two', sing: '4' }))).toEqual(['pin: "cast:two" is ignored beside "sing:4", which casts one singer']);
    // A sing the form cannot read is ignored, so the cast stands: only the sing is named.
    expect(pinFaults(placePin({ cast: 'two', sing: '13' }))).toEqual([`pin: "13" is not a robot's number (1 to 12); "sing:13" is ignored`]);
    // A bad cast beside a sing: the bad cast is named, and nothing is said of it twice.
    expect(pinFaults(placePin({ cast: 'four', sing: '4' }))).toEqual(['pin: "four" is not a casting (one, two or three); "cast:four" is ignored']);
  });

  it('moves nothing of the song or the sections laid: cast:two alone plays the world with no pin (THE_SINGER Task 33)', () => {
    const cast = placePin({ cast: 'two' });
    for (let n = 0; n <= 4; n += 1) expect(songOf(KEY, n, cast), `song ${n}`).toEqual(songOf(KEY, n));
    for (const bpm of [60, 150]) {
      const env: SongEnv = { ...envAt(bpm), pin: cast };
      const opened = openSong(7, env, R.four);
      expect(opened, `${bpm}`).toEqual(openSong(7, envAt(bpm), R.four));
      expect(openingPlace(env), `${bpm}`).toEqual({ songIndex: 0, index: 0 });
    }
  });

  it('names a join that is not none, harmony or counter (THE_SINGER Task 60)', () => {
    for (const join of ['duet', 'two', 'Harmony', '']) {
      expect(pinFaults(placePin({ join })), JSON.stringify(join)).toEqual([`pin: "${join}" is not a join (none, harmony or counter); "join:${join}" is ignored`]);
    }
    for (const join of ['none', 'harmony', 'counter']) {
      expect(pinFaults(placePin({ join })), join).toEqual([]);
      expect(pinFaults(placePin({ join, cast: 'two', section: '3' }), { worldKey: KEY }), join).toEqual([]);
    }
  });

  it('names a join beside a sing, which plays one voice and adds nothing (THE_SINGER Task 60)', () => {
    expect(pinFaults(placePin({ join: 'harmony', sing: '4' }))).toEqual(['pin: "join:harmony" is ignored beside "sing:4", which casts one singer']);
    // A sing the form cannot read is ignored, so the join stands: only the sing is named.
    expect(pinFaults(placePin({ join: 'harmony', sing: '13' }))).toEqual([`pin: "13" is not a robot's number (1 to 12); "sing:13" is ignored`]);
    // A bad join beside a sing: the bad join is named, and nothing is said of it twice.
    expect(pinFaults(placePin({ join: 'duet', sing: '4' }))).toEqual(['pin: "duet" is not a join (none, harmony or counter); "join:duet" is ignored']);
    // A cast and a join together are the gates' pair.
    expect(pinFaults(placePin({ cast: 'two', join: 'harmony' }))).toEqual([]);
  });

  it('moves nothing of the song or the sections laid: join:harmony alone plays the world with no pin (THE_SINGER Task 60)', () => {
    const join = placePin({ join: 'harmony' });
    for (let n = 0; n <= 4; n += 1) expect(songOf(KEY, n, join), `song ${n}`).toEqual(songOf(KEY, n));
    for (const bpm of [60, 150]) {
      const env: SongEnv = { ...envAt(bpm), pin: join };
      expect(openSong(7, env, R.four), `${bpm}`).toEqual(openSong(7, envAt(bpm), R.four));
      expect(openingPlace(env), `${bpm}`).toEqual({ songIndex: 0, index: 0 });
    }
  });

  it('moves no song and no bar: sing:4 lays robot 4 as the main singer out of the groups, and nothing else (THE_SINGER Task 37; was "moves nothing", Task 19)', () => {
    const sing = placePin({ sing: '4' });
    for (let n = 0; n <= 4; n += 1) expect(songOf(KEY, n, sing), `song ${n}`).toEqual(songOf(KEY, n));
    for (const bpm of [60, 150]) {
      const env: SongEnv = { ...envAt(bpm), pin: sing };
      const opened = openSong(7, env, R.four);
      const plain = openSong(7, envAt(bpm), R.four);
      // Robot 4 of R.four is `r3`, a freelancer: the voice of song 0, so out of every group it is in.
      expect(opened.section.singers.find((s) => s.cast === 'main')?.id, `${bpm}`).toBe('r3');
      expect(opened.section.groups.flatMap((g) => g.ids), `${bpm}`).not.toContain('r3');
      expect(opened.section.map, `${bpm}`).toEqual(plain.section.map);
      expect(opened.section.bars, `${bpm}`).toBe(plain.section.bars);
      expect(forecast(opened, env, R.four).map((s) => [s.index, s.start, s.bars]), `${bpm}`).toEqual(
        forecast(plain, envAt(bpm), R.four).map((s) => [s.index, s.start, s.bars]),
      );
      expect(openingPlace(env), `${bpm}`).toEqual({ songIndex: 0, index: 0 });
    }
  });
});

// ========================================
// THE SONG'S CHARACTER (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3; groundwork plan Task 12)
// ========================================

describe('Groundwork Task 12: a song carries a character', () => {
  it("every song songOf gives on the grid is 'hymn', and no section carries a character of its own", () => {
    for (const key of WORLD_KEYS) {
      for (let n = 0; n <= setlistSizeOf(key); n += 1) {
        const song = songOf(key, n);
        expect(song.character, `${key} song ${n}`).toBe('hymn');
        expect(song.sections.filter((s) => 'character' in s), `${key} song ${n}`).toEqual([]);
      }
    }
  });

  it("a pinned song is 'hymn' too: no pin part draws a character", () => {
    const pinned = songOf(KEY, 1, pinOf({ verse: FOUR }, { ending: 'fade', band: 'high' }));
    expect(pinned.character).toBe('hymn');
    expect(pinned.sections.filter((s) => 'character' in s)).toEqual([]);
  });
});

describe('Groundwork Task 18: chordInSection reads a chord s length (§1.6)', () => {
  // A hand-made section: the first three chords of a section of Kryndara's opener that plays three told apart, the
  // first written two holds long. Nothing writes a length in this phase.
  const from = songOf(KEY, 0).sections.find((s) => new Set(s.chords.slice(0, 3).map(heard)).size === 3)!;
  const section: SongSection = {
    ...from,
    chords: from.chords.slice(0, 3),
    written: { ...from.written, roles: from.written.roles.slice(0, 3), lengths: [2, 1, 1] },
  };
  const played = section.chords.map(heard);

  it('plays the first chord for two holds, then the second and third for one each, then round again', () => {
    for (const hold of [1, 2, 4] as const) {
      const laid = { start: 40, hold };
      const want = [0, 0, 1, 2, 0].flatMap((c) => Array.from({ length: hold }, () => played[c]));
      const heardOn = want.map((_, m) => heard(chordInSection(section, laid, 40 + m)));
      expect(heardOn, `hold ${hold}`).toEqual(want);
    }
  });
});
