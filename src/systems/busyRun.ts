// ========================================
// THE BUSY RUN (docs/specs/HOW_BUSY.md §5.3)
// ========================================
// What Gate A reads: the song sim's worlds at one tempo, tallied into the busy run's rows. Pure: the frames' laid
// sections, the songs, and the bands the song maps are drawn in. No store, no clock, no BeatClock, no Tone.
import { AUDIO_LOAD_PRESETS, BEATS_PER_MEASURE, SPELL_EDGE_SECONDS, SPELL_MIN_SECONDS } from '../constants';
import { songPlace } from '../engine/songForm';
import { ratingAt, songMapOf } from '../engine/songMap';
import { barsFor, groupsOutOn, partsAt } from '../engine/sectionGroups';
import { robotLoadToLimits } from '../utils/audioBudget';
import { percentile, type SongRunSpread, type SongSimWorld } from './lifecycleSim';
import type { SongBands } from '../data/bands/bandKeys';
import type { LaidSection, SectionType, Song } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** The busy run's rows at one tempo, pooled over the worlds handed in (§5.3). A song is whole when the frames reach the
 *  song after it; the rows read whole songs only, the opener among them. Seconds at the row's tempo. */
export interface BusyRunRow {
  bpm: number;
  worlds: number;
  /** The whole songs tallied. */
  songs: number;
  /** The song maps (§1.3), one a whole song. */
  maps: {
    /** Read off the map's ends: a climb ends higher than it starts, a fall lower, a level song where it started. */
    direction: { climb: number; level: number; fall: number };
    /** The share with two, three and four points. */
    points: { two: number; three: number; four: number };
    /** Its first and last rating, unrounded. */
    first: SongRunSpread;
    last: SongRunSpread;
  };
  /** Of the songs with two choruses or more (§5.5), the share whose last chorus has a higher average rating than its
   *  first, and the share whose last has a higher average total fullness (the groups out added together on a bar). */
  chorusesRise: { songs: number; higherRating: number; fuller: number };
  /** By shape, in the order first seen: how many songs, and the place in the shape whose bars hold the song's highest
   *  rating (the first such place), by place. */
  peaks: { shapeId: string; songs: number; places: { index: number; type: SectionType; songs: number }[] }[];
  /** Who is out (§1.5), over every bar of a whole song's sections, gaps out. */
  out: {
    bars: number;
    /** The share of bars with one, two, three and four groups out. */
    groups: { one: number; two: number; three: number; four: number };
    /** Robots out on a bar. */
    robots: SongRunSpread;
    /** The share of bars with more robots out than each Robot Load preset's cap sounds (Light, Standard, Full). */
    overCaps: { cap: number; share: number }[];
  };
  /** Spells with an edge partway (§1.5). */
  partway: {
    /** Spells that start partway, a song; spells that end partway, a song. */
    joins: SongRunSpread;
    leaves: SongRunSpread;
    /** Of the verses and choruses, how many, and the share with the bars for a spell partway: the lead, then the
     *  least spell, each in bars at the tempo. */
    longEnough: { sections: number; share: number };
    /** The shortest spell with an edge partway, in seconds; none where no spell is partway. */
    shortestSeconds: number | null;
    /** The spells that start partway and fade in, and those in at full (§1.10). */
    fades: number;
    inAtFull: number;
  };
}

// ========================================
// READING THE FRAMES
// ========================================

/** A pooled reading: how many values, and the least, the median (nearest rank) and the most; all 0 for none. */
const spreadOf = (values: readonly number[]): SongRunSpread =>
  values.length > 0
    ? { count: values.length, least: percentile(values, 0), median: percentile(values, 50), most: percentile(values, 100) }
    : { count: 0, least: 0, median: 0, most: 0 };

/** `part` of `whole`, 0 for none. */
const shareOf = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

/** A whole song: its index, its draws and its sections as they were laid, in order, gaps out. */
interface WholeSong {
  songIndex: number;
  song: Song;
  sections: LaidSection[];
}

/** Each whole song of `world` with its sections as the frames laid them: a section is read on its first frame. */
function wholeSongsOf(world: SongSimWorld): WholeSong[] {
  const { frames, songs } = world;
  const whole = frames[frames.length - 1].song.songIndex;
  const bySong = new Map<number, LaidSection[]>();
  for (const { song } of frames) {
    if (song.songIndex >= whole || songs[song.songIndex].sections[song.section.index] === undefined) continue;
    const list = bySong.get(song.songIndex) ?? [];
    if (list[list.length - 1]?.index !== song.section.index) list.push(song.section);
    bySong.set(song.songIndex, list);
  }
  return [...bySong].map(([songIndex, sections]) => ({ songIndex, song: songs[songIndex], sections }));
}

/** Every bar of a laid section, first to last. */
const barsOf = (section: LaidSection): number[] => Array.from({ length: section.bars }, (_, bar) => section.start + bar);

/** The average of `values`, 0 for none. */
const mean = (values: readonly number[]): number => (values.length > 0 ? values.reduce((total, v) => total + v, 0) / values.length : 0);

/** The groups out on `measure` added together (§1.6): each group's fullness once, read off its first robot's part. */
function totalFullnessOn(section: LaidSection, measure: number): number {
  const parts = partsAt(section, measure);
  return groupsOutOn(section, measure).reduce((total, group) => total + (parts.get(group.ids[0])?.fullness ?? 0), 0);
}

/** The Robot Load presets' caps on robots sounding, Light first. */
const PRESET_CAPS: readonly number[] = Object.values(AUDIO_LOAD_PRESETS).map((load) => robotLoadToLimits(load).maxAudibleRobots);

// ========================================
// THE TALLY
// ========================================

/**
 * The busy run's first rows (§5.3) over runSongSim's worlds at one tempo, laid in `bands` (the bands the run was laid
 * in, which the song maps are drawn in again here): the song maps, the done-when in numbers, who is out, and the spells
 * partway. Throws on no worlds, and on worlds at more than one tempo. Reads the frames' laid sections, the songs and
 * the song maps, nothing else.
 */
export function tallyBusyRun(worlds: readonly SongSimWorld[], bands: SongBands): BusyRunRow {
  if (worlds.length === 0) throw new Error('tallyBusyRun: no worlds');
  const bpm = worlds[0].bpm;
  if (worlds.some((w) => w.bpm !== bpm)) throw new Error('tallyBusyRun: worlds at more than one tempo');
  const secondsPerBar = (BEATS_PER_MEASURE * 60) / bpm;
  const partwayBars = barsFor(SPELL_EDGE_SECONDS, bpm) + barsFor(SPELL_MIN_SECONDS, bpm);

  const directions = { climb: 0, level: 0, fall: 0 };
  const pointCounts = { two: 0, three: 0, four: 0 };
  const firsts: number[] = [];
  const lasts: number[] = [];
  const rise = { songs: 0, higherRating: 0, fuller: 0 };
  const peaks = new Map<string, Map<number, { type: SectionType; songs: number }>>();
  const groupBars = [0, 0, 0, 0];
  const robotsOut: number[] = [];
  const joins: number[] = [];
  const leaves: number[] = [];
  const longEnough = { sections: 0, long: 0 };
  let shortest: number | null = null;
  let fades = 0;
  let inAtFull = 0;
  let songCount = 0;

  for (const world of worlds) {
    const worldKey = `${world.x}:${world.y}`;
    for (const { songIndex, song, sections } of wholeSongsOf(world)) {
      songCount++;
      const typeOf = (section: LaidSection) => song.sections[section.index].type;

      // The song map.
      const map = songMapOf(worldKey, songPlace(worldKey, songIndex), bands);
      const [first, last] = [map[0], map[map.length - 1]];
      directions[last > first ? 'climb' : last < first ? 'fall' : 'level']++;
      pointCounts[map.length === 2 ? 'two' : map.length === 3 ? 'three' : 'four']++;
      firsts.push(first);
      lasts.push(last);

      // The done-when: the first and last chorus, and the place of the highest rating.
      const choruses = sections.filter((s) => typeOf(s) === 'chorus');
      if (choruses.length >= 2) {
        const [a, b] = [choruses[0], choruses[choruses.length - 1]];
        const rating = (s: LaidSection) => mean(barsOf(s).map((m) => ratingAt(s, m)!));
        const fullness = (s: LaidSection) => mean(barsOf(s).map((m) => totalFullnessOn(s, m)));
        rise.songs++;
        if (rating(b) > rating(a)) rise.higherRating++;
        if (fullness(b) > fullness(a)) rise.fuller++;
      }
      const highest = sections.map((s) => Math.max(...barsOf(s).map((m) => ratingAt(s, m)!)));
      const peak = sections[highest.indexOf(Math.max(...highest))];
      const places = peaks.get(song.shapeId) ?? new Map();
      const place = places.get(peak.index) ?? { type: typeOf(peak), songs: 0 };
      places.set(peak.index, { ...place, songs: place.songs + 1 });
      peaks.set(song.shapeId, places);

      // Who is out, and the spells partway.
      let songJoins = 0;
      let songLeaves = 0;
      for (const section of sections) {
        for (const m of barsOf(section)) {
          const out = groupsOutOn(section, m);
          groupBars[out.length - 1]++;
          robotsOut.push(new Set(out.flatMap((g) => g.ids)).size);
        }
        const type = typeOf(section);
        if (type === 'verse' || type === 'chorus') {
          longEnough.sections++;
          if (section.bars >= partwayBars) longEnough.long++;
        }
        const end = section.start + section.bars - 1;
        for (const group of section.groups) {
          const joinsPartway = group.from > section.start;
          const leavesPartway = group.to < end;
          if (joinsPartway) {
            songJoins++;
            if (group.fadeBars) fades++;
            else inAtFull++;
          }
          if (leavesPartway) songLeaves++;
          if (joinsPartway || leavesPartway) {
            const seconds = (group.to - group.from + 1) * secondsPerBar;
            shortest = shortest === null ? seconds : Math.min(shortest, seconds);
          }
        }
      }
      joins.push(songJoins);
      leaves.push(songLeaves);
    }
  }

  const bars = robotsOut.length;
  return {
    bpm,
    worlds: worlds.length,
    songs: songCount,
    maps: {
      direction: {
        climb: shareOf(directions.climb, songCount),
        level: shareOf(directions.level, songCount),
        fall: shareOf(directions.fall, songCount),
      },
      points: {
        two: shareOf(pointCounts.two, songCount),
        three: shareOf(pointCounts.three, songCount),
        four: shareOf(pointCounts.four, songCount),
      },
      first: spreadOf(firsts),
      last: spreadOf(lasts),
    },
    chorusesRise: { songs: rise.songs, higherRating: shareOf(rise.higherRating, rise.songs), fuller: shareOf(rise.fuller, rise.songs) },
    peaks: [...peaks].map(([shapeId, places]) => ({
      shapeId,
      songs: [...places.values()].reduce((total, p) => total + p.songs, 0),
      places: [...places].sort(([a], [b]) => a - b).map(([index, p]) => ({ index, type: p.type, songs: p.songs })),
    })),
    out: {
      bars,
      groups: {
        one: shareOf(groupBars[0], bars),
        two: shareOf(groupBars[1], bars),
        three: shareOf(groupBars[2], bars),
        four: shareOf(groupBars[3], bars),
      },
      robots: spreadOf(robotsOut),
      overCaps: PRESET_CAPS.map((cap) => ({ cap, share: shareOf(robotsOut.filter((n) => n > cap).length, bars) })),
    },
    partway: {
      joins: spreadOf(joins),
      leaves: spreadOf(leaves),
      longEnough: { sections: longEnough.sections, share: shareOf(longEnough.long, longEnough.sections) },
      shortestSeconds: shortest,
      fades,
      inAtFull,
    },
  };
}
