// ========================================
// THE BUSY RUN (docs/specs/HOW_BUSY.md §5.3)
// ========================================
// What Gate A reads: the song sim's worlds at one tempo, tallied into the busy run's rows. Pure: the frames' laid
// sections, the songs, the bands the song maps are drawn in, and the robots' home melodies for the notes. No store, no
// clock, no BeatClock, no Tone.
import { AUDIO_LOAD_PRESETS, BEATS_PER_MEASURE, FULLNESS_AS_WRITTEN, SPELL_EDGE_SECONDS, SPELL_MIN_SECONDS } from '../constants';
import { songPlace } from '../engine/songForm';
import { isSungBar, partsOn, sectionTune, sungBarsOn, type SungWorld } from '../engine/songSingers';
import { ratingAt, songMapOf } from '../engine/songMap';
import { BRACKET_TOPS, barsFor, bracketFloor, bracketOf, groupsOutOn, outOn, partsAt, placeInBracket, singersOutOn } from '../engine/sectionGroups';
import { calmLimit, developMelody, developmentFloor, positionAtFullness, type DevelopmentOptions } from '../engine/melodyDevelopment';
import { composeRobotMelody } from '../engine/regenerateMelody';
import { orderByArrival, reconcileSounding, robotLoadToLimits } from '../utils/audioBudget';
import { percentile, simNoiseMap, type SongRunSpread, type SongSimWorld } from './lifecycleSim';
import { generateCompositionSeed, generateRobotRosterBaseline } from './spawnSystem';
import { CAST_ROWS } from '../data/songTables';
import { getBand } from '../data/bands/loadingContext';
import type { SongBands } from '../data/bands/bandKeys';
import type { MelodyEvent } from '../types/Robot';
import type { LaidGroup, LaidSection, SectionType, Song } from '../types/song';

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
   *  first, and the share whose last has a higher average total fullness (the groups out added together on a bar), read
   *  as the engine reads a bar, a sung bar's group in front held (`fuller`; THE_SINGER §1.15), and as it is written
   *  (`fullerAsWritten`), so a fall the room rule makes is on the page (THE_SINGER Task 56). */
  chorusesRise: { songs: number; higherRating: number; fuller: number; fullerAsWritten: number };
  /** The group in front's fullness on a bar it is out, as the engine reads it, in the sections that sing (a tune is
   *  written): on a sung bar, held to 25 at the most, and on the band's, every other bar of such a section (THE_SINGER
   *  Task 56, §1.15). Each a count of bars and the mean over them, 0 for none. */
  room: { sung: { bars: number; mean: number }; band: { bars: number; mean: number } };
  /** The ending choruses read, by kind (docs/specs/THE_CATALOGUE.md §1.10). An ending is outside the song map: the
   *  choruses, the peaks and the spells partway leave it out; who is out, how thin, the notes and the rest read it. */
  endings: { thin: number; fade: number };
  /** By shape, in the order first seen: how many songs, and the place in the shape whose bars hold the song's highest
   *  rating (the first such place), by place. */
  peaks: { shapeId: string; songs: number; places: { index: number; type: SectionType; songs: number }[] }[];
  /** Who is out (§1.5), over every bar of a whole song's sections, gaps out. */
  out: {
    bars: number;
    /** The share of bars with one, two, three and four groups out. */
    groups: { one: number; two: number; three: number; four: number };
    /** The share of those bars with one, two and three singers out (THE_SINGER Task 45): a robot laid for two casts is
     *  one singer; a bar with none is in none of the three. The groups' counts above leave the singers out. `three` is
     *  always 0 in a world the form lays: the chorus and bridge singers' spells never overlap (spec §1.11), so it holds
     *  only a hand-laid fixture. */
    singers: { one: number; two: number; three: number };
    /** Robots out on a bar, the singers among them (THE_SINGER Task 45), each once. */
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
  /** How thin it is (§1.6, Q7), over every bar a group is out (a group-bar). */
  thin: {
    /** Each group's fullness on each bar it is out, unrounded. */
    fullness: SongRunSpread;
    /** The share of group-bars at `at` (FULLNESS_AS_WRITTEN) or over: over all, and a song's share as a spread. */
    asWritten: { at: number; overAll: number; bySong: SongRunSpread };
    /** The share of songs in which no group is ever at as written. */
    neverAsWritten: number;
    /** Each group's fullness on a song's first bar (§1.6's price). */
    firstBar: SongRunSpread;
  };
  /** Notes a bar (§1.7), by the bracket of the bar's rating, lowest first: the notes every robot out plays, each its
   *  home melody developed at its position at its group's fullness. */
  notes: { from: number; to: number; notes: SongRunSpread }[];
  /** A join's thinning (§1.6, A12): on the bar a group joins partway, how far the fullness of each group already out
   *  falls, in points, for the joins that fade in and those in at full. */
  joinThinning: { fades: SongRunSpread; inAtFull: SongRunSpread };
  /** By seat or own (§1.8): the spells of a group behind with a company in it, in a section that lays its own groups,
   *  and the share on their own melodies; then the same by where the rating on the spell's first bar sits in its
   *  bracket, in thirds (from and to are shares of the bracket). */
  own: { spells: number; share: number; byPlace: { from: number; to: number; spells: number; share: number }[] };
  /** The phone (§1.12, Q5): at the Light and Standard presets' caps, the real admission run bar by bar over who is out,
   *  the section's group in front handed in. The robots put out to make room for it, a song; the share of section
   *  starts on which one is; the share of bars on which a robot of the group in front waits; and, beside it, the share
   *  of bars on which the tune's singer (the laid singer that `sings`) is out and does not sound (THE_SINGER Task 45):
   *  none, now the budget ranks the singers over the group in front (Task 54). */
  phone: { cap: number; putOut: SongRunSpread; startsPuttingOut: number; frontWaits: number; singerWaits: number }[];
}

/** What the notes row reads of a robot (§5.3): its home melody, its Max Intensity, and what its changes read. */
export interface BusyPlayer {
  home: MelodyEvent[];
  maxIntensity: number;
  options: DevelopmentOptions;
}

/** Each robot of a world, by id, as the notes row plays it. */
export type BusyPlayersOf = (world: SongSimWorld) => ReadonlyMap<string, BusyPlayer>;

/**
 * Each robot of a sim world as the notes row plays it (§5.3), as melodyDevelopment.worlds.test.ts composes it: the
 * roster baseline at its roster index (generateRobotRosterBaseline, a company member's fields its founder's), its own
 * composition seed (generateCompositionSeed), its home melody composed on the world's key, its Max Intensity, and its
 * changes' floor at the top of the loaded theme's bpm band, its seed and its octave range, as the engine hands them in.
 * The world's robots are read in roster order, as runSongSim lists them. Reads the loading context's bands.
 */
export function simPlayersOf(world: SongSimWorld): ReadonlyMap<string, BusyPlayer> {
  const noiseMap = simNoiseMap(world.x, world.y);
  const baselines = generateRobotRosterBaseline(noiseMap, world.robots.length);
  const bpmTop = getBand('bpm').max;
  return new Map(
    world.robots.map((robot, i) => {
      const b = baselines[i];
      const seed = generateCompositionSeed(noiseMap, i);
      const home = composeRobotMelody({ ...b, compositionSeed: seed }, `${world.x}:${world.y}`);
      const options = { floor: developmentFloor(b.audioAttributes.adsr.attack, bpmTop), seed, octaveRange: b.octaveRange };
      return [robot.id, { home, maxIntensity: b.journeyMaxIntensity, options }];
    }),
  );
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

/** Each group out on `measure` with its fullness (§1.6), in laid order: read off its first robot's part, through
 *  `partsOn` as the engine reads it, so the group in front is held to as written on a sung bar (THE_SINGER Task 51).
 *  The singers are laid beside the groups, never inside one (THE_SINGER Task 37, `dealtRoster`), so their parts do not
 *  touch a group's read. With `held` false the bar is read as written (`partsAt`, no room rule). */
function groupFullnessOn(room: SungWorld, section: LaidSection, measure: number, held = true): { group: LaidGroup; fullness: number }[] {
  const parts = held ? partsOn(room, section, measure) : partsAt(section, measure);
  return groupsOutOn(section, measure).map((group) => ({ group, fullness: parts.get(group.ids[0])?.fullness ?? 0 }));
}

/** The groups out on `measure` added together (§1.6): each group's fullness once. */
const totalFullnessOn = (room: SungWorld, section: LaidSection, measure: number, held = true): number =>
  groupFullnessOn(room, section, measure, held).reduce((total, { fullness }) => total + fullness, 0);

/** The Robot Load presets' caps on robots sounding, Light first. */
const PRESET_CAPS: readonly number[] = Object.values(AUDIO_LOAD_PRESETS).map((load) => robotLoadToLimits(load).maxAudibleRobots);

/** The phone's caps (Q5): the Light and Standard presets'. */
const PHONE_CAPS: readonly number[] = [AUDIO_LOAD_PRESETS.light, AUDIO_LOAD_PRESETS.standard].map((load) => robotLoadToLimits(load).maxAudibleRobots);

/** The own row's places in a bracket (sectionGroups.ts's placeInBracket, the line its own odds run on): thirds. */
const OWN_PLACES = 3;

/** A robot's notes on a bar at its group's `fullness` (§1.7): its home melody developed at positionAtFullness of the
 *  fullness, its Max Intensity and its calm limit. Remembered by robot and position for one world. Throws on a robot
 *  with no player. */
function notesFor(players: ReadonlyMap<string, BusyPlayer>, worldKey: string): (id: string, fullness: number) => number {
  const memo = new Map<string, number>();
  return (id, fullness) => {
    const player = players.get(id);
    if (!player) throw new Error(`tallyBusyRun: no player for ${id} in ${worldKey}`);
    const position = positionAtFullness(fullness, player.maxIntensity, calmLimit(player.home));
    const key = `${id}:${position}`;
    let notes = memo.get(key);
    if (notes === undefined) {
      notes = developMelody(player.home, position, player.options).length;
      memo.set(key, notes);
    }
    return notes;
  };
}

/** One world's phone at `cap` (§1.12, Q5), tallied on the bars of `songs` (gaps out). */
interface PhoneRun {
  /** Robots put out for the group in front, in each of `songs`. */
  putOut: number[];
  starts: number;
  startsPuttingOut: number;
  bars: number;
  frontWaits: number;
  /** Bars on which the tune's singer is out and not sounding. */
  singerWaits: number;
}

/**
 * The real admission on every frame of `world`, in order: orderByArrival over the robots out on the measure (outOn), in
 * roster order, then reconcileSounding with the section's group in front as `frontIds`, the singers out on the bar
 * handed in as the system hands them (the laid singer that `sings` as `tuneIds`, the others as `singerIds`; THE_SINGER
 * Task 54), no Solo and no Highlight, at `cap`. A robot put out is one sounding before the bar, still out on it and not
 * sounding after: with the cap held and no Solo or Highlight, only a singer or the group in front puts a robot out. A
 * bar on which the section's tune singer is out and not sounding is one the singer waits.
 */
function phoneOf(world: SongSimWorld, songs: readonly WholeSong[], cap: number): PhoneRun {
  const rosterIds = world.robots.map((robot) => robot.id);
  const putOut = new Map(songs.map(({ songIndex }) => [songIndex, 0]));
  const run: PhoneRun = { putOut: [], starts: 0, startsPuttingOut: 0, bars: 0, frontWaits: 0, singerWaits: 0 };
  let order: readonly string[] = [];
  let sounding: readonly string[] = [];
  for (const { measure, song } of world.frames) {
    const { songIndex, section } = song;
    const out = new Set(outOn(section, measure));
    const frontIds = section.groups[0]?.ids ?? [];
    const singing = singersOutOn(section, measure);
    const tuneIds = singing.filter((s) => s.sings === true).map((s) => s.id);
    const singerIds = singing.map((s) => s.id).filter((id) => !tuneIds.includes(id));
    order = orderByArrival(order, rosterIds.filter((id) => out.has(id)));
    const next = reconcileSounding(sounding, order, { soloIds: [], highlightIds: [], frontIds, tuneIds, singerIds }, cap);
    const playing = putOut.has(songIndex) && world.songs[songIndex].sections[section.index] !== undefined;
    if (playing) {
      const sounds = new Set(next);
      const put = sounding.filter((id) => out.has(id) && !sounds.has(id)).length;
      putOut.set(songIndex, putOut.get(songIndex)! + put);
      run.bars++;
      if (frontIds.some((id) => !sounds.has(id))) run.frontWaits++;
      if (singersOutOn(section, measure).some((s) => s.sings === true && !sounds.has(s.id))) run.singerWaits++;
      if (measure === section.start) {
        run.starts++;
        if (put > 0) run.startsPuttingOut++;
      }
    }
    sounding = next;
  }
  return { ...run, putOut: [...putOut.values()] };
}

// ========================================
// THE TALLY
// ========================================

/**
 * The busy run's rows (§5.3) over runSongSim's worlds at one tempo, laid in `bands` (the bands the run was laid in,
 * which the song maps are drawn in again here): the song maps, the done-when in numbers, who is out, the spells
 * partway, how thin it is, notes a bar, a join's thinning, by seat or own, and the phone. `playersOf` gives each world's
 * robots as the notes row plays them (simPlayersOf for runSongSim's). Throws on no worlds, on worlds at more than one
 * tempo, and on a robot out with no player. Reads the frames' laid sections, the songs, the song maps, the robots'
 * companies and the players, nothing else.
 */
export function tallyBusyRun(worlds: readonly SongSimWorld[], bands: SongBands, playersOf: BusyPlayersOf): BusyRunRow {
  if (worlds.length === 0) throw new Error('tallyBusyRun: no worlds');
  const bpm = worlds[0].bpm;
  if (worlds.some((w) => w.bpm !== bpm)) throw new Error('tallyBusyRun: worlds at more than one tempo');
  const secondsPerBar = (BEATS_PER_MEASURE * 60) / bpm;
  const partwayBars = barsFor(SPELL_EDGE_SECONDS, bpm) + barsFor(SPELL_MIN_SECONDS, bpm);

  const directions = { climb: 0, level: 0, fall: 0 };
  const pointCounts = { two: 0, three: 0, four: 0 };
  const firsts: number[] = [];
  const lasts: number[] = [];
  const rise = { songs: 0, higherRating: 0, fuller: 0, fullerAsWritten: 0 };
  const frontSung: number[] = [];
  const frontBand: number[] = [];
  const endings = { thin: 0, fade: 0 };
  const peaks = new Map<string, Map<number, { type: SectionType; songs: number }>>();
  const groupBars = [0, 0, 0, 0];
  const singerBars = [0, 0, 0];
  const robotsOut: number[] = [];
  const joins: number[] = [];
  const leaves: number[] = [];
  const longEnough = { sections: 0, long: 0 };
  let shortest: number | null = null;
  let fades = 0;
  let inAtFull = 0;
  let songCount = 0;
  const fullnesses: number[] = [];
  const written = { groupBars: 0, atOrOver: 0 };
  const songShares: number[] = [];
  let neverWritten = 0;
  const firstBars: number[] = [];
  const notesByBracket: number[][] = BRACKET_TOPS.map(() => []);
  const thinning = { fades: [] as number[], inAtFull: [] as number[] };
  const ownPlaces = Array.from({ length: OWN_PLACES }, () => ({ spells: 0, own: 0 }));
  const phones = PHONE_CAPS.map((cap) => ({ cap, putOut: [] as number[], starts: 0, startsPuttingOut: 0, bars: 0, frontWaits: 0, singerWaits: 0 }));

  for (const world of worlds) {
    const worldKey = `${world.x}:${world.y}`;
    const players = playersOf(world);
    const notesOf = notesFor(players, worldKey);
    const roster = world.robots.map((robot) => ({ id: robot.id, floor: players.get(robot.id)?.options.floor ?? 0 }));
    const companyOf = new Map(world.robots.map((robot) => [robot.id, robot.companyId]));
    const wholeSongs = wholeSongsOf(world);
    for (const { songIndex, song, sections } of wholeSongs) {
      songCount++;
      const typeOf = (section: LaidSection) => song.sections[section.index].type;
      // The song as the room rule reads it (THE_SINGER §1.15): a sung bar holds the group in front, as the engine's does.
      const room: SungWorld = { worldKey, place: songPlace(worldKey, songIndex), song };

      // The song map.
      const map = songMapOf(worldKey, songPlace(worldKey, songIndex), bands);
      const [first, last] = [map[0], map[map.length - 1]];
      directions[last > first ? 'climb' : last < first ? 'fall' : 'level']++;
      pointCounts[map.length === 2 ? 'two' : map.length === 3 ? 'three' : 'four']++;
      firsts.push(first);
      lasts.push(last);

      // The done-when: the first and last chorus, and the place of the highest rating, the ending chorus left out.
      const ending = sections.find((s) => s.ending);
      if (ending?.ending) endings[ending.ending]++;
      const mapped = sections.filter((s) => !s.ending);
      const choruses = mapped.filter((s) => typeOf(s) === 'chorus');
      if (choruses.length >= 2) {
        const [a, b] = [choruses[0], choruses[choruses.length - 1]];
        const rating = (s: LaidSection) => mean(barsOf(s).map((m) => ratingAt(s, m)!));
        const fullness = (s: LaidSection, held: boolean) => mean(barsOf(s).map((m) => totalFullnessOn(room, s, m, held)));
        rise.songs++;
        if (rating(b) > rating(a)) rise.higherRating++;
        if (fullness(b, true) > fullness(a, true)) rise.fuller++;
        if (fullness(b, false) > fullness(a, false)) rise.fullerAsWritten++;
      }
      const highest = mapped.map((s) => Math.max(...barsOf(s).map((m) => ratingAt(s, m)!)));
      const peak = mapped[highest.indexOf(Math.max(...highest))];
      const places = peaks.get(song.shapeId) ?? new Map();
      const place = places.get(peak.index) ?? { type: typeOf(peak), songs: 0 };
      places.set(peak.index, { ...place, songs: place.songs + 1 });
      peaks.set(song.shapeId, places);

      // Who is out, how thin it is, the notes, the spells partway and their joins' thinning, and by seat or own.
      let songJoins = 0;
      let songLeaves = 0;
      let songGroupBars = 0;
      let songWritten = 0;
      for (const section of sections) {
        for (const m of barsOf(section)) {
          const out = groupFullnessOn(room, section, m);
          groupBars[out.length - 1]++;
          // The group in front on a bar of a section that sings: held on a sung bar, its own on the band's (THE_SINGER Task 56).
          const front = out.find(({ group }) => group === section.groups[0]);
          if (front && sectionTune(worldKey, room.place, song, section.index)) (isSungBar(room, section, m) ? frontSung : frontBand).push(front.fullness);
          // A robot laid for two casts is one singer; three casts (main, chorus, bridge) at the most.
          const singing = new Set(singersOutOn(section, m).map((singer) => singer.id));
          if (singing.size > 0) singerBars[Math.min(singing.size, singerBars.length) - 1]++;
          // The singers are out beside the groups (THE_SINGER Task 37), so they count as robots out and for their notes,
          // as the phone admits them (Task 45): the tune's bar for a singer that sings it, its own melody at the group in
          // front's fullness for another (sungBarsOn, partsAt).
          robotsOut.push(new Set([...out.flatMap(({ group }) => group.ids), ...singing]).size);
          let notes = 0;
          for (const { group, fullness } of out) {
            fullnesses.push(fullness);
            songGroupBars++;
            if (fullness >= FULLNESS_AS_WRITTEN) songWritten++;
            for (const id of group.ids) notes += notesOf(id, fullness);
          }
          if (singing.size > 0) {
            const parts = partsAt(section, m);
            const sung = sungBarsOn({ worldKey, place: songPlace(worldKey, songIndex), song }, section, m, parts, roster);
            for (const id of singing) notes += sung.get(id)?.length ?? notesOf(id, parts.get(id)?.fullness ?? 0);
          }
          notesByBracket[bracketOf(ratingAt(section, m)!)].push(notes);
        }
        const type = typeOf(section);
        if (!section.ending && (type === 'verse' || type === 'chorus')) {
          longEnough.sections++;
          if (section.bars >= partwayBars) longEnough.long++;
        }
        const end = section.start + section.bars - 1;
        // An ending's leaves are its own (THE_CATALOGUE §1.10), not spells partway.
        for (const group of section.ending ? [] : section.groups) {
          const joinsPartway = group.from > section.start;
          const leavesPartway = group.to < end;
          if (joinsPartway) {
            songJoins++;
            if (group.fadeBars) fades++;
            else inAtFull++;
            const before = new Map(groupFullnessOn(room, section, group.from - 1).map((was) => [was.group, was.fullness]));
            for (const now of groupFullnessOn(room, section, group.from)) {
              const was = before.get(now.group);
              if (was !== undefined) (group.fadeBars ? thinning.fades : thinning.inAtFull).push(was - now.fullness);
            }
          }
          if (leavesPartway) songLeaves++;
          if (joinsPartway || leavesPartway) {
            const seconds = (group.to - group.from + 1) * secondsPerBar;
            shortest = shortest === null ? seconds : Math.min(shortest, seconds);
          }
        }
        if (!('borrows' in CAST_ROWS[type])) {
          for (const group of section.groups.slice(1)) {
            if (!group.ids.some((id) => companyOf.get(id) !== undefined)) continue;
            const place = ownPlaces[Math.min(OWN_PLACES - 1, Math.floor(placeInBracket(ratingAt(section, group.from)!) * OWN_PLACES))];
            place.spells++;
            if (group.own) place.own++;
          }
        }
      }
      joins.push(songJoins);
      leaves.push(songLeaves);
      firstBars.push(...groupFullnessOn(room, sections[0], sections[0].start).map(({ fullness }) => fullness));
      written.groupBars += songGroupBars;
      written.atOrOver += songWritten;
      songShares.push(shareOf(songWritten, songGroupBars));
      if (songWritten === 0) neverWritten++;
    }

    // The phone, on every frame of the world in order.
    for (const phone of phones) {
      const run = phoneOf(world, wholeSongs, phone.cap);
      phone.putOut.push(...run.putOut);
      phone.starts += run.starts;
      phone.startsPuttingOut += run.startsPuttingOut;
      phone.bars += run.bars;
      phone.frontWaits += run.frontWaits;
      phone.singerWaits += run.singerWaits;
    }
  }

  const bars = robotsOut.length;
  const ownSpells = ownPlaces.reduce((total, place) => total + place.spells, 0);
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
    chorusesRise: {
      songs: rise.songs,
      higherRating: shareOf(rise.higherRating, rise.songs),
      fuller: shareOf(rise.fuller, rise.songs),
      fullerAsWritten: shareOf(rise.fullerAsWritten, rise.songs),
    },
    room: { sung: { bars: frontSung.length, mean: mean(frontSung) }, band: { bars: frontBand.length, mean: mean(frontBand) } },
    endings,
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
      singers: { one: shareOf(singerBars[0], bars), two: shareOf(singerBars[1], bars), three: shareOf(singerBars[2], bars) },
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
    thin: {
      fullness: spreadOf(fullnesses),
      asWritten: { at: FULLNESS_AS_WRITTEN, overAll: shareOf(written.atOrOver, written.groupBars), bySong: spreadOf(songShares) },
      neverAsWritten: shareOf(neverWritten, songCount),
      firstBar: spreadOf(firstBars),
    },
    notes: BRACKET_TOPS.map((to, bracket) => ({ from: bracketFloor(bracket), to, notes: spreadOf(notesByBracket[bracket]) })),
    joinThinning: { fades: spreadOf(thinning.fades), inAtFull: spreadOf(thinning.inAtFull) },
    own: {
      spells: ownSpells,
      share: shareOf(
        ownPlaces.reduce((total, place) => total + place.own, 0),
        ownSpells,
      ),
      byPlace: ownPlaces.map((place, k) => ({ from: k / OWN_PLACES, to: (k + 1) / OWN_PLACES, spells: place.spells, share: shareOf(place.own, place.spells) })),
    },
    phone: phones.map((phone) => ({
      cap: phone.cap,
      putOut: spreadOf(phone.putOut),
      startsPuttingOut: shareOf(phone.startsPuttingOut, phone.starts),
      frontWaits: shareOf(phone.frontWaits, phone.bars),
      singerWaits: shareOf(phone.singerWaits, phone.bars),
    })),
  };
}

// ========================================
// THE REPORT
// ========================================

/**
 * The busy run's rows as twelve markdown tables, for Results: the song maps, the choruses (the last chorus fuller with the
 * room rule and without it), the peaks (a line a tempo and shape, places by their index from 0), who is out, the spells
 * partway, how thin it is, notes a bar by bracket, a join's thinning, by seat or own, the phone (a line a tempo and cap),
 * and under them the bars with one, two and three singers out, and the group in front's mean fullness on the sung bars
 * and on the band's. Every other table has a line a tempo. Prints what
 * the rows hold and works nothing out: shares as percentages, fullness and ratings to a tenth, a spread as its least,
 * median and most (with its count where the row's count is not the table's), an empty spread or no spell as "–".
 */
export function formatBusyReport(rows: readonly BusyRunRow[]): string {
  const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
  const tenth = (v: number) => v.toFixed(1);
  const three = (s: SongRunSpread, f: (v: number) => string) => `${f(s.least)}, ${f(s.median)}, ${f(s.most)}`;
  const counted = (s: SongRunSpread, f: (v: number) => string) => (s.count > 0 ? `${s.count}: ${three(s, f)}` : '–');
  const header = (cells: string[]) => [`| ${cells.join(' | ')} |`, `|${cells.map(() => '---|').join('')}`];
  const line = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
  const first = rows[0];

  const maps = header(['BPM', 'Songs', 'Climb, level, fall', 'Two, three, four points', 'First rating (least, median, most)', 'Last rating (least, median, most)']);
  for (const r of rows) {
    const { direction: d, points: p } = r.maps;
    maps.push(line([r.bpm, r.songs, `${pct(d.climb)}, ${pct(d.level)}, ${pct(d.fall)}`, `${pct(p.two)}, ${pct(p.three)}, ${pct(p.four)}`, three(r.maps.first, tenth), three(r.maps.last, tenth)]));
  }

  const rise = header(['BPM', 'Songs with two choruses', 'Last chorus higher', 'Last chorus fuller', 'Last chorus fuller, no room rule']);
  for (const r of rows) rise.push(line([r.bpm, r.chorusesRise.songs, pct(r.chorusesRise.higherRating), pct(r.chorusesRise.fuller), pct(r.chorusesRise.fullerAsWritten)]));

  const peaks = header(['BPM', 'Shape', 'Songs', 'Where the highest rating is (section index: songs)']);
  for (const r of rows) {
    for (const shape of r.peaks) peaks.push(line([r.bpm, shape.shapeId, shape.songs, shape.places.map((p) => `#${p.index} ${p.type}: ${p.songs}`).join(', ')]));
  }

  const out = header(['BPM', 'Bars', 'One, two, three, four groups', 'Robots out (least, median, most)', ...(first?.out.overCaps ?? []).map((c) => `Over ${c.cap}`)]);
  for (const r of rows) {
    const g = r.out.groups;
    out.push(line([r.bpm, r.out.bars, `${pct(g.one)}, ${pct(g.two)}, ${pct(g.three)}, ${pct(g.four)}`, three(r.out.robots, String), ...r.out.overCaps.map((c) => pct(c.share))]));
  }

  const partway = header(['BPM', 'Joins a song (least, median, most)', 'Leaves a song', 'Verses and choruses long enough', 'Shortest spell partway, s', 'Fades, in at full']);
  for (const r of rows) {
    const p = r.partway;
    partway.push(line([r.bpm, three(p.joins, String), three(p.leaves, String), `${p.longEnough.sections}: ${pct(p.longEnough.share)}`, p.shortestSeconds === null ? '–' : Math.round(p.shortestSeconds), `${p.fades}, ${p.inAtFull}`]));
  }

  const at = first?.thin.asWritten.at ?? FULLNESS_AS_WRITTEN;
  const thin = header(['BPM', 'Group fullness (least, median, most)', `At ${at} or over`, 'A song (least, median, most)', 'Songs never at it', 'First bar (least, median, most)']);
  for (const r of rows) {
    const t = r.thin;
    thin.push(line([r.bpm, three(t.fullness, tenth), pct(t.asWritten.overAll), three(t.asWritten.bySong, pct), pct(t.neverAsWritten), three(t.firstBar, tenth)]));
  }

  const notes = header(['BPM', ...(first?.notes ?? []).map((b) => `${b.from}–${b.to}`)]);
  for (const r of rows) notes.push(line([r.bpm, ...r.notes.map((b) => counted(b.notes, String))]));

  const thinning = header(['BPM', 'Fading in: falls (least, median, most)', 'In at full: falls']);
  for (const r of rows) thinning.push(line([r.bpm, counted(r.joinThinning.fades, tenth), counted(r.joinThinning.inAtFull, tenth)]));

  const places = (first?.own.byPlace ?? []).map((p, k) => `${Math.round(p.from * 100)}–${Math.round(p.to * 100)} %${k === 0 ? ' up the bracket' : ''}`);
  const own = header(['BPM', 'Spells', 'On their own melodies', ...places]);
  for (const r of rows) own.push(line([r.bpm, r.own.spells, pct(r.own.share), ...r.own.byPlace.map((p) => `${p.spells}: ${pct(p.share)}`)]));

  const phone = header([
    'BPM',
    'Cap',
    'Put out for the group in front, a song (least, median, most)',
    'Section starts putting one out',
    'Bars a robot in front waits',
    'Bars the tune singer waits',
  ]);
  for (const r of rows) {
    for (const p of r.phone) phone.push(line([r.bpm, p.cap, three(p.putOut, String), pct(p.startsPuttingOut), pct(p.frontWaits), pct(p.singerWaits)]));
  }

  const singers = header(['BPM', 'Bars', 'One, two, three singers out (never three: spec §1.11)']);
  for (const r of rows) singers.push(line([r.bpm, r.out.bars, `${pct(r.out.singers.one)}, ${pct(r.out.singers.two)}, ${pct(r.out.singers.three)}`]));

  const meanOf = (r: { bars: number; mean: number }) => (r.bars > 0 ? tenth(r.mean) : '–');
  const room = header(['BPM', 'Sung bars', 'Group in front on a sung bar (mean)', "The band's bars", "Group in front on the band's bar (mean)"]);
  for (const r of rows) room.push(line([r.bpm, r.room.sung.bars, meanOf(r.room.sung), r.room.band.bars, meanOf(r.room.band)]));

  return [maps, rise, peaks, out, partway, thin, notes, thinning, own, phone, singers, room].map((table) => table.join('\n')).join('\n\n');
}
