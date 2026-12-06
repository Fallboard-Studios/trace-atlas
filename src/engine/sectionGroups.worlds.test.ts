// ========================================
// IMPORTS
// ========================================
// The worlds sweep of docs/specs/HOW_BUSY.md §5.1: every section of the opener and one whole setlist of the 121 sim
// worlds at four tempos, laid by openSong and stepSong over the sim's roster, every bar read. In its own file so it runs
// beside the unit file (as companySeats.worlds.test.ts does). No docking sim: the sections alone, so it stays quick.
import { describe, expect, it } from 'vitest';
import { castGroups, castOf, openSong, setlistSize, songGroups, songOf, songPlace, stepSong, type CastRobot } from './songForm';
import { groupsOutOn, partsAt, typeRollOf } from './sectionGroups';
import { ratingAt } from './songMap';
import { CAST_ROWS } from '../data/songTables';
import { SPELL_EDGE_SECONDS, SPELL_MIN_SECONDS } from '../constants';
import { SIM_SEED_COORDS, buildSongSimRoster, simNoiseMap } from '../systems/lifecycleSim';
import type { LaidGroup, LaidSection, Song } from '../types/song';

// ========================================
// THE SECTIONS
// ========================================

/** The four tempos of the sweep (§5.1): one in each hold band but the fast one, and the fast one. */
const TEMPOS = [25, 60, 100, 160] as const;

/** Sections a world could lay through its opener and one setlist; past it, stepSong is not moving on. */
const SECTIONS_MAX = 500;

/** Each world's roster as the sim starts it: its ids and companies in roster order. */
const ROSTERS: { worldKey: string; roster: CastRobot[] }[] = SIM_SEED_COORDS.map(({ x, y }) => {
  const worldKey = `${x}:${y}`;
  const { roster } = buildSongSimRoster(simNoiseMap(x, y), { bpm: 60, worldKey });
  return { worldKey, roster: roster.map(({ id, companyId }) => ({ id, ...(companyId !== undefined ? { companyId } : {}) })) };
});

interface Swept {
  label: string;
  worldKey: string;
  bpm: number;
  roster: readonly CastRobot[];
  songIndex: number;
  song: Song;
  section: LaidSection;
}

const laidByTempo = new Map<number, Swept[]>();

/** Every section of the opener and one whole setlist of every world at `bpm`, gaps in: openSong on measure 0, then
 *  stepSong on each section's bar line after its last, to the first bar of the song after the setlist. */
function sweptAt(bpm: number): Swept[] {
  const memo = laidByTempo.get(bpm);
  if (memo) return memo;
  const swept = ROSTERS.flatMap(({ worldKey, roster }) => {
    const env = { bpm, worldKey };
    const end = 1 + setlistSize(worldKey);
    const sections: Swept[] = [];
    let now = openSong(0, env, roster);
    while (now.songIndex < end) {
      if (sections.length === SECTIONS_MAX) throw new Error(`${worldKey} at ${bpm} BPM: over ${SECTIONS_MAX} sections`);
      const { songIndex, section } = now;
      sections.push({ label: `${worldKey} @${bpm} song ${songIndex} section ${section.index}`, worldKey, bpm, roster, songIndex, song: songOf(worldKey, songIndex), section });
      now = stepSong(now, section.start + section.bars, env, roster);
      if (now.section.start !== section.start + section.bars) throw new Error(`${worldKey} at ${bpm} BPM: the next section is not on the bar line`);
    }
    return sections;
  });
  laidByTempo.set(bpm, swept);
  return swept;
}

/** The section's bars, first to last. */
const barsOf = (section: LaidSection): number[] => Array.from({ length: section.bars }, (_, bar) => section.start + bar);

/** The section's type, or none in a gap. */
const typeOf = (s: Swept) => s.song.sections[s.section.index]?.type;

/** The ending chorus (docs/specs/THE_CATALOGUE.md §1.10): it borrows the section before's groups and thins them on chord
 *  changes, by its own rule, not How Busy's; THE_CATALOGUE Task 19 gives it rows of its own. */
const isEnding = (s: Swept) => s.section.ending !== undefined;

/** A borrower lays no spells of its own (§1.5, A8), and nor does the ending chorus. */
const borrows = (s: Swept) => isEnding(s) || 'borrows' in CAST_ROWS[typeOf(s)!];

/** Whether two lists hold the same robots in the same order. */
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/** `bars` bars in seconds at `bpm`: four beats a bar. */
const secondsOf = (bars: number, bpm: number) => (bars * 240) / bpm;

/** Collects every section's miss of `check` at `bpm`, so a miss names the world, the song and the section, and the run
 *  makes one assertion. Reads nothing = a miss. */
function sweep(bpm: number, check: (s: Swept) => string | null): string[] {
  const swept = sweptAt(bpm);
  if (swept.length === 0) return ['no sections laid'];
  const misses: string[] = [];
  for (const s of swept) {
    const miss = check(s);
    if (miss) misses.push(`${s.label}: ${miss}`);
  }
  return misses.slice(0, 20);
}

/** The join rating of laid group `group` behind in `s` (§1.5): its type's roll, by the group's place in the order the
 *  song's groups behind come out. Undefined when the group is none of them. */
function joinOf(s: Swept, group: LaidGroup): number | undefined {
  const type = typeOf(s)!;
  const roll = typeRollOf(s.worldKey, songPlace(s.worldKey, s.songIndex), type);
  const [, ...behind] = songGroups(s.roster, s.songIndex, { song: s.song, index: s.section.index });
  const at = behind.findIndex((ids) => sameIds(ids, group.ids));
  const k = roll.order.filter((place) => place < behind.length).indexOf(at);
  return at < 0 || k < 0 ? undefined : roll.joins[k];
}

// ========================================
// TESTS
// ========================================
describe('the worlds sweep: every section of the opener and one setlist of the 121 sim worlds (HOW_BUSY §5.1)', () => {
  it.each(TEMPOS)('at %i BPM lays every world through its setlist, with spells partway to check', (bpm) => {
    const swept = sweptAt(bpm);
    expect(new Set(swept.map((s) => s.worldKey)).size).toBe(121);
    const gaps = swept.filter((s) => typeOf(s) === undefined);
    expect(gaps.length).toBeGreaterThanOrEqual(121 * 4);
    // Partway spells exist at every tempo of the sweep (Checkpoint C), so the edge rows below read something.
    const partway = swept.flatMap((s) => s.section.groups.filter((g) => g.from > s.section.start || g.to < s.section.start + s.section.bars - 1));
    expect(partway.length).toBeGreaterThan(0);
  });

  it.each(TEMPOS)('at %i BPM every bar of a section has its group in front out, and nobody is out in a gap', (bpm) => {
    let bars = 0;
    expect(
      sweep(bpm, (s) => {
        const { section } = s;
        if (typeOf(s) === undefined) {
          if (section.groups.length > 0) return 'a gap with groups';
          return barsOf(section).some((m) => groupsOutOn(section, m).length > 0) ? 'somebody out in a gap' : null;
        }
        const [front] = section.groups;
        if (!front) return 'no group in front';
        // The ending chorus's group in front is the section before's (THE_CATALOGUE §1.10), read by the cast of the
        // section before.
        const castAt = isEnding(s) ? section.index - 1 : section.index;
        const cast = castOf(s.song, castAt, castGroups(s.roster, s.songIndex));
        if (!sameIds(front.ids, cast)) return `the group in front is ${front.ids.join(' ')}, the cast ${cast.join(' ')}`;
        for (const m of barsOf(section)) {
          bars++;
          if (groupsOutOn(section, m)[0] !== front) return `bar ${m}: the group in front is not out first`;
        }
        return null;
      }),
    ).toEqual([]);
    expect(bars).toBeGreaterThan(121 * 20);
  });

  it.each(TEMPOS)('at %i BPM every rating is a whole number from 0 to 100', (bpm) => {
    expect(
      sweep(bpm, (s) => {
        if (typeOf(s) === undefined) return null;
        for (const m of barsOf(s.section)) {
          const rating = ratingAt(s.section, m);
          if (rating === undefined || !Number.isInteger(rating) || rating < 0 || rating > 100) return `bar ${m}: rating ${rating}`;
        }
        return null;
      }),
    ).toEqual([]);
  });

  it.each(TEMPOS)('at %i BPM no group behind is out under its join rating but in a dip, the lead of an end or a borrower', (bpm) => {
    expect(
      sweep(bpm, (s) => {
        if (typeOf(s) === undefined || borrows(s)) return null;
        const { section } = s;
        const last = section.start + section.bars - 1;
        const ratings = new Map(barsOf(section).map((m) => [m, ratingAt(section, m)!]));
        for (const group of section.groups.slice(1)) {
          const join = joinOf(s, group);
          if (join === undefined) return `group ${group.ids.join(' ')} is none of the song's groups behind`;
          const wanted = barsOf(section).filter((m) => ratings.get(m)! >= join);
          if (!wanted.some((m) => group.from <= m && m <= group.to)) return `group ${group.ids.join(' ')} is out and never wanted (join ${join})`;
          for (let m = group.from; m <= group.to; m++) {
            if (ratings.get(m)! >= join) continue;
            const inDip = wanted.some((w) => w < m) && wanted.some((w) => w > m);
            const inFirstLead = group.from === section.start && secondsOf(m - section.start, bpm) < SPELL_EDGE_SECONDS;
            const inLastLead = group.to === last && secondsOf(last - m, bpm) < SPELL_EDGE_SECONDS;
            if (!inDip && !inFirstLead && !inLastLead) return `group ${group.ids.join(' ')} out on bar ${m} at ${ratings.get(m)} under its join ${join}`;
          }
        }
        return null;
      }),
    ).toEqual([]);
  });

  it.each(TEMPOS)('at %i BPM no spell with an edge partway is under the least, and no edge partway is inside the lead of an end', (bpm) => {
    expect(
      sweep(bpm, (s) => {
        const { section } = s;
        // A thinning ending's groups leave on chord changes, by THE_CATALOGUE §1.11's rule, not by the lead and the least.
        if (isEnding(s)) return null;
        const last = section.start + section.bars - 1;
        for (const group of section.groups) {
          const spell = `${group.from}-${group.to} in ${section.start}-${last}`;
          if (group.from < section.start || group.to > last || group.from > group.to) return `spell ${spell} outside the section`;
          const startsPartway = group.from > section.start;
          const endsPartway = group.to < last;
          if (startsPartway && secondsOf(group.from - section.start, bpm) < SPELL_EDGE_SECONDS) return `spell ${spell} starts inside the lead`;
          if (endsPartway && secondsOf(last - group.to, bpm) < SPELL_EDGE_SECONDS) return `spell ${spell} ends inside the lead`;
          if ((startsPartway || endsPartway) && secondsOf(group.to - group.from + 1, bpm) < SPELL_MIN_SECONDS) return `spell ${spell} is under the least`;
        }
        return null;
      }),
    ).toEqual([]);
  });

  it.each(TEMPOS)('at %i BPM no world lays more groups than its song has, and no robot is in two', (bpm) => {
    expect(
      sweep(bpm, (s) => {
        const { groups } = s.section;
        const songs = songGroups(s.roster, s.songIndex).length;
        if (groups.length > songs) return `${groups.length} groups laid of ${songs}`;
        const ids = groups.flatMap((g) => g.ids);
        return new Set(ids).size !== ids.length ? 'a robot in two groups' : null;
      }),
    ).toEqual([]);
  });

  it.each(TEMPOS)('at %i BPM every fullness is from 0 to 100, none more than double another off a fade, and a group s robots share it', (bpm) => {
    let compared = 0;
    expect(
      sweep(bpm, (s) => {
        const { section } = s;
        for (const m of barsOf(section)) {
          const parts = partsAt(section, m);
          const out = groupsOutOn(section, m);
          const fullness: number[] = [];
          let fading = false;
          for (const group of out) {
            const first = parts.get(group.ids[0]);
            if (!first) return `bar ${m}: no part for ${group.ids[0]}`;
            if (group.ids.some((id) => parts.get(id)?.fullness !== first.fullness)) return `bar ${m}: group ${group.ids.join(' ')} splits its fullness`;
            if (!(first.fullness >= 0 && first.fullness <= 100)) return `bar ${m}: fullness ${first.fullness}`;
            fullness.push(first.fullness);
            if (first.fade[0] !== 1 || first.fade[1] !== 1) fading = true;
          }
          if (fading || fullness.length < 2) continue;
          compared++;
          if (Math.max(...fullness) > 2 * Math.min(...fullness) + 1e-9) return `bar ${m}: fullness ${fullness.map((f) => f.toFixed(1)).join(', ')}`;
        }
        return null;
      }),
    ).toEqual([]);
    expect(compared).toBeGreaterThan(121);
  });
});
