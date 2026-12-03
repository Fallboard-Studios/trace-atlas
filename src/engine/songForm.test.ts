import { describe, expect, it, vi } from 'vitest';

import { castGroups, castOf, holdFor, passChoices, sectionBars, songOf, type CastRobot } from './songForm';
import { worldKeyOf } from './melodyJourney';
import { OPENER, PROGRESSIONS, SHAPES } from '../data/songTables';
import { GAP_SECONDS_MAX, GAP_SECONDS_MIN, SETLIST_MAX, SETLIST_MIN } from '../constants';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import type { CastRole, SectionType, Song, SongShape } from '../types/song';

// The song form (docs/specs/SONG_FORM.md). Pure: a world's key and the measure, the tempo and the companies handed in.

// ========================================
// THE HOLD, THE PASSES AND A SECTION'S BARS (§1.4)
// ========================================

/** Seconds a bar lasts: four beats. */
const barSeconds = (bpm: number) => 240 / bpm;

describe('holdFor (spec §1.4, the hold table)', () => {
  // [tempo, hold, seconds one chord lasts], as §1.4's table has them.
  const TABLE: [number, 1 | 2 | 4, number][] = [
    [20, 1, 12],
    [25, 1, 9.6],
    [30, 1, 8],
    [59, 1, 4.1],
    [60, 2, 8],
    [119, 2, 4.0],
    [120, 4, 8],
    [160, 4, 6],
    [200, 4, 4.8],
  ];

  it.each(TABLE)('at %i BPM a chord holds %i bar(s) and lasts %f s', (bpm, hold, seconds) => {
    expect(holdFor(bpm)).toBe(hold);
    expect(holdFor(bpm) * barSeconds(bpm)).toBeCloseTo(seconds, 1);
  });

  it('changes on the thresholds, not either side of them: 59.99 is 1, 60 is 2, 119.99 is 2, 120 is 4', () => {
    expect(holdFor(59.99)).toBe(1);
    expect(holdFor(60)).toBe(2);
    expect(holdFor(119.99)).toBe(2);
    expect(holdFor(120)).toBe(4);
  });

  it('from 30 BPM up a chord lasts 4 to 8 seconds, at every whole tempo to 200', () => {
    for (let bpm = 30; bpm <= 200; bpm += 1) {
      const seconds = holdFor(bpm) * barSeconds(bpm);
      expect(seconds, `${bpm} BPM`).toBeGreaterThanOrEqual(4);
      expect(seconds, `${bpm} BPM`).toBeLessThanOrEqual(8);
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

  // §1.4's second table: with the drafted progressions, each section type's chords (chords x passes) at 4 and at 8
  // seconds a chord.
  it.each([
    ['intro', [6], 24, 48],
    ['verse', [10, 12, 15, 16], 40, 128],
    ['chorus', [12, 16], 48, 128],
    ['bridge', [8], 32, 64],
    ['outro', [4], 16, 32],
    ['verseIntro', [2], 8, 16],
    ['verseOutro', [2], 8, 16],
    ['chorusIntro', [2], 8, 16],
    ['chorusOutro', [2], 8, 16],
  ] as const)('a %s plays %j chords, %i to %i s', (type: SectionType, chordCounts, shortest, longest) => {
    const counts = new Set<number>();
    for (const p of PROGRESSIONS.filter((q) => q.sections.includes(type))) {
      for (const passes of passChoices(type, p.chords.length)) counts.add(sectionBars(p.chords.length, 1, passes));
    }
    expect([...counts].sort((a, b) => a - b)).toEqual(chordCounts);
    expect(Math.min(...counts) * 4).toBe(shortest);
    expect(Math.max(...counts) * 8).toBe(longest);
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
  // about one in 350 of those, too rare for the grid to hold one, so this reads 5,000 more keys.
  it('never has two songs of a setlist alike, over 5,000 keys beyond the grid', () => {
    for (let i = 0; i < 5000; i += 1) {
      const key = `setlist-probe:${i}`;
      const slots = slotsOf(key).map((s) => JSON.stringify(s));
      expect(new Set(slots).size, key).toBe(slots.length);
    }
  });

  it('lays each song out on its shape: its sections are the shape s, in order', () => {
    const shapes = new Map([OPENER, ...SHAPES].map((s) => [s.id, s.sections]));
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) expect(song.sections.map((s) => s.type), key).toEqual(shapes.get(song.shapeId));
    }
  });

  it('keeps one progression for a section type in a song, and it is tagged for that type', () => {
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        const byType = new Map<SectionType, string>();
        for (const section of song.sections) {
          const progression = PROGRESSIONS.find((p) => p.id === section.progressionId);
          expect(progression?.sections, `${key} ${section.type}`).toContain(section.type);
          expect(byType.get(section.type) ?? section.progressionId, `${key} ${section.type}`).toBe(section.progressionId);
          byType.set(section.type, section.progressionId);
        }
      }
    }
  });

  it('draws each section passes from its own choices, every chorus of a song the same, two verses one apart at most', () => {
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        for (const section of song.sections) {
          const chords = PROGRESSIONS.find((p) => p.id === section.progressionId)!.chords.length;
          expect(passChoices(section.type, chords), `${key} ${section.type}`).toContain(section.passes);
        }
        const choruses = song.sections.filter((s) => s.type === 'chorus').map((s) => s.passes);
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

  it('draws a gap of whole seconds from 10 to 20, reaching both ends on the grid', () => {
    const gaps = new Set<number>();
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        expect(Number.isInteger(song.gapSeconds), key).toBe(true);
        expect(song.gapSeconds, key).toBeGreaterThanOrEqual(GAP_SECONDS_MIN);
        expect(song.gapSeconds, key).toBeLessThanOrEqual(GAP_SECONDS_MAX);
        gaps.add(song.gapSeconds);
      }
    }
    expect(gaps.has(GAP_SECONDS_MIN)).toBe(true);
    expect(gaps.has(GAP_SECONDS_MAX)).toBe(true);
  });

  it('uses every progression, and every pass count a verse and a chorus may draw, somewhere on the grid', () => {
    const used = new Set<string>();
    const passes = new Map<SectionType, Set<number>>([
      ['verse', new Set()],
      ['chorus', new Set()],
    ]);
    for (const key of WORLD_KEYS) {
      for (const song of songsOf(key)) {
        for (const s of song.sections) {
          used.add(s.progressionId);
          passes.get(s.type)?.add(s.passes);
        }
      }
    }
    expect([...used].sort()).toEqual(PROGRESSIONS.map((p) => p.id).sort());
    // What the tables allow: the union of each tagged progression's choices (verse 2, 3, 4; chorus 3, 4 today).
    for (const type of ['verse', 'chorus'] as const) {
      const allowed = new Set(
        PROGRESSIONS.filter((p) => p.sections.includes(type)).flatMap((p) => passChoices(type, p.chords.length)),
      );
      expect([...passes.get(type)!].sort(), type).toEqual([...allowed].sort());
    }
  });

  it('hands back a copy: changing a song leaves the next read unchanged', () => {
    const key = WORLD_KEYS[0];
    const before = JSON.stringify(songOf(key, 1));
    const song = songOf(key, 1);
    song.gapSeconds = 99;
    song.sections[0].passes = 99;
    expect(JSON.stringify(songOf(key, 1))).toBe(before);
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

/** A song of `shape`: castOf reads only its sections' types. */
const songOfShape = (shape: SongShape): Song => ({
  shapeId: shape.id,
  sections: shape.sections.map((type) => ({ type, progressionId: 'unread', passes: 1 })),
  gapSeconds: 10,
});

describe('castOf (spec §1.7, a section players)', () => {
  const groups = castGroups(R.four, 0);
  const [opener, twoVerses, bridge, backToVerse] = [OPENER, ...SHAPES].map(songOfShape);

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
