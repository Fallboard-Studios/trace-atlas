// ========================================
// THE CATALOGUE'S RUN (docs/specs/THE_CATALOGUE.md §5.3)
// ========================================
// What Gate A reads of the catalogue: the song sim's worlds at one tempo, tallied into the run's rows (the deal, the
// roll, the lengths). Beside busyRun.ts and lifecycleSim.ts's song run, not inside them. Pure: the frames, the songs
// and the progression table, nothing else. No store, no clock, no BeatClock, no Tone.
import { BEATS_PER_MEASURE } from '../constants';
import { OPENER, PROGRESSIONS, SHAPES } from '../data/songTables';
import { percentile, type SongRunSpread, type SongSimWorld } from './lifecycleSim';
import type { LaidSection, SectionType, Song } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** How a whole song ends, for its length (§5.3): its plain outro, the plain outro with a doubled chorus, or an ending
 *  chorus thinning or fading. */
export type SongKind = 'outro' | 'doubled' | 'thin' | 'fade';

/** One section type's deal (§1.5, §5.3), pooled over the worlds. */
export interface DealRow {
  type: SectionType;
  /** Progressions the table tags for it. */
  tagged: number;
  /** Setlist songs (songs 1 and on) that play it. */
  songs: number;
  /** Of those, the songs whose progression for it another song of their setlist plays too. */
  sharing: number;
  /** Of those, the songs that took a progression an earlier song of their setlist had while one of the type's tagged
   *  was still unplayed there (§5.5: none until the type's count is used up). */
  early: number;
  /** The progressions of it a world plays, the opener in: a value a world. */
  played: SongRunSpread;
}

/** The catalogue's rows at one tempo (§5.3), pooled over the worlds handed in. A song is whole when the frames reach the
 *  song after it; the setlist is songs 1 and on. Seconds at the row's tempo. */
export interface CatalogueRunRow {
  bpm: number;
  worlds: number;
  /** The whole songs read, the opener among them. */
  songs: number;
  deal: {
    /** By section type, in the tables' order: each type a whole song plays. */
    types: DealRow[];
    /** Whole songs that play one progression as two of verse, chorus and bridge (A6). */
    twoOfThree: number;
  };
  /** The roll (§1.8, §1.9), over the setlist's whole songs: the share ending each way and with a doubled chorus; and of
   *  the worlds, the share whose whole songs have no master fade. */
  roll: { songs: number; outro: number; thin: number; fade: number; doubled: number; worldsWithNoFade: number };
  /** Each whole song's seconds (its sections, not its break), by shape in the tables' order and by kind; of them, the
   *  share from 2 to 7 minutes, both ends in, and how many are over 7 minutes. */
  lengths: {
    byShape: { shapeId: string; seconds: SongRunSpread }[];
    byKind: { kind: SongKind; seconds: SongRunSpread }[];
    twoToSevenShare: number;
    overSeven: number;
  };
}

// ========================================
// READING THE FRAMES
// ========================================

/** The nine section types in the tables' order. */
const SECTION_ORDER: readonly SectionType[] = ['intro', 'verseIntro', 'verse', 'verseOutro', 'chorusIntro', 'chorus', 'chorusOutro', 'bridge', 'outro'];

/** The shapes in the tables' order; a shape not in the tables follows, in the order seen. */
const SHAPE_ORDER: readonly string[] = [OPENER.id, ...SHAPES.map((s) => s.id)];

/** The kinds in the report's order. */
const KINDS: readonly SongKind[] = ['outro', 'doubled', 'thin', 'fade'];

/** The three types a song plays different progressions for (A6). */
const DIFFERING: readonly SectionType[] = ['verse', 'chorus', 'bridge'];

/** 2 and 7 minutes, in seconds. */
const TWO_MINUTES = 120;
const SEVEN_MINUTES = 420;

/** A pooled reading: how many values, and the least, the median (nearest rank) and the most; all 0 for none. */
const spreadOf = (values: readonly number[]): SongRunSpread =>
  values.length > 0
    ? { count: values.length, least: percentile(values, 0), median: percentile(values, 50), most: percentile(values, 100) }
    : { count: 0, least: 0, median: 0, most: 0 };

/** `part` of `whole`, 0 for none. */
const shareOf = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

/** Where `id` sits in `order`; past the end when it is not there. */
const rank = (order: readonly string[], id: string): number => {
  const i = order.indexOf(id);
  return i === -1 ? order.length : i;
};

/** A whole song: its index, its draws and its sections as they were laid, in order, the break out. */
interface WholeSong {
  songIndex: number;
  song: Song;
  sections: LaidSection[];
}

/** Each whole song of `world`, in order, with its sections as the frames laid them: a section is read on its first
 *  frame. */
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

/** The progression `song` plays for `type`, or none: its first section of that type's. */
const progressionFor = (song: Song, type: SectionType): string | undefined => song.sections.find((s) => s.type === type)?.progressionId;

/** How `song` ends, for its length. */
const kindOf = (song: Song): SongKind => (song.ending !== 'outro' ? song.ending : song.sections.some((s) => s.doubled) ? 'doubled' : 'outro');

// ========================================
// THE TALLY
// ========================================

/**
 * The catalogue's rows (§5.3) over runSongSim's worlds at one tempo: the deal, the roll and the lengths. Throws on no
 * worlds and on worlds at more than one tempo. Reads the frames' laid sections, the songs and the progression table's
 * tags, nothing else.
 */
export function tallyCatalogueRun(worlds: readonly SongSimWorld[]): CatalogueRunRow {
  if (worlds.length === 0) throw new Error('tallyCatalogueRun: no worlds');
  const bpm = worlds[0].bpm;
  if (worlds.some((w) => w.bpm !== bpm)) throw new Error('tallyCatalogueRun: worlds at more than one tempo');
  const secondsPerBar = (BEATS_PER_MEASURE * 60) / bpm;

  const perWorld = worlds.map(wholeSongsOf);
  const playedTypes = SECTION_ORDER.filter((type) => perWorld.some((songs) => songs.some(({ song }) => progressionFor(song, type) !== undefined)));

  const deal = playedTypes.map((type): DealRow => {
    const tagged = PROGRESSIONS.filter((p) => p.sections.includes(type)).length;
    const row = { songs: 0, sharing: 0, early: 0 };
    const played: number[] = [];
    for (const songs of perWorld) {
      played.push(new Set(songs.map(({ song }) => progressionFor(song, type)).filter((id) => id !== undefined)).size);
      const setlist = songs.filter(({ songIndex }) => songIndex >= 1).flatMap(({ song }) => progressionFor(song, type) ?? []);
      const seen = new Set<string>();
      setlist.forEach((id, i) => {
        row.songs++;
        if (setlist.some((other, j) => j !== i && other === id)) row.sharing++;
        if (seen.has(id) && seen.size < tagged) row.early++;
        seen.add(id);
      });
    }
    return { type, tagged, ...row, played: spreadOf(played) };
  });

  const all = perWorld.flat();
  const twoOfThree = all.filter(({ song }) => {
    const ids = DIFFERING.flatMap((type) => progressionFor(song, type) ?? []);
    return new Set(ids).size < ids.length;
  }).length;

  const setlist = all.filter(({ songIndex }) => songIndex >= 1).map(({ song }) => song);
  const endingShare = (ending: Song['ending']) => shareOf(setlist.filter((song) => song.ending === ending).length, setlist.length);
  const roll = {
    songs: setlist.length,
    outro: endingShare('outro'),
    thin: endingShare('thin'),
    fade: endingShare('fade'),
    doubled: shareOf(setlist.filter((song) => song.sections.some((s) => s.doubled)).length, setlist.length),
    worldsWithNoFade: shareOf(perWorld.filter((songs) => songs.every(({ song }) => song.ending !== 'fade')).length, worlds.length),
  };

  const byShape = new Map<string, number[]>();
  const byKind = new Map<SongKind, number[]>(KINDS.map((kind) => [kind, []]));
  const seconds = all.map(({ song, sections }) => {
    const s = sections.reduce((bars, section) => bars + section.bars, 0) * secondsPerBar;
    byShape.set(song.shapeId, [...(byShape.get(song.shapeId) ?? []), s]);
    byKind.get(kindOf(song))!.push(s);
    return s;
  });

  return {
    bpm,
    worlds: worlds.length,
    songs: all.length,
    deal: { types: deal, twoOfThree },
    roll,
    lengths: {
      byShape: [...byShape.keys()].sort((a, b) => rank(SHAPE_ORDER, a) - rank(SHAPE_ORDER, b)).map((shapeId) => ({ shapeId, seconds: spreadOf(byShape.get(shapeId)!) })),
      byKind: KINDS.map((kind) => ({ kind, seconds: spreadOf(byKind.get(kind)!) })),
      twoToSevenShare: shareOf(seconds.filter((s) => s >= TWO_MINUTES && s <= SEVEN_MINUTES).length, seconds.length),
      overSeven: seconds.filter((s) => s > SEVEN_MINUTES).length,
    },
  };
}

// ========================================
// THE REPORT
// ========================================

/**
 * The catalogue's rows as markdown tables, for Results: the deal (a line a tempo and section type, then a line a tempo
 * for the songs with one progression as two of verse, chorus and bridge), the roll and the lengths (a line a tempo; a
 * column a shape, then a column a kind). Prints what the rows hold and works nothing out: shares as percentages,
 * seconds as m:ss, a spread as its count then its least, median and most, an empty spread as "–".
 */
export function formatCatalogueReport(rows: readonly CatalogueRunRow[]): string {
  const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
  const mmss = (s: number) => {
    const total = Math.round(s);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };
  const three = (s: SongRunSpread, f: (v: number) => string) => `${f(s.least)}, ${f(s.median)}, ${f(s.most)}`;
  const counted = (s: SongRunSpread, f: (v: number) => string) => (s.count > 0 ? `${s.count}: ${three(s, f)}` : '–');
  const header = (cells: string[]) => [`| ${cells.join(' | ')} |`, `|${cells.map(() => '---|').join('')}`];
  const line = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;

  const deal = header(['BPM', 'Section', 'Tagged', 'Setlist songs with it', 'Sharing a progression', 'Early (before the type is used up)', 'Played a world (least, median, most)']);
  for (const r of rows) {
    for (const t of r.deal.types) deal.push(line([r.bpm, t.type, t.tagged, t.songs, t.sharing, t.early, three(t.played, String)]));
    deal.push(line([r.bpm, 'one progression as two of verse, chorus and bridge', '–', `${r.deal.twoOfThree} songs`, '–', '–', '–']));
  }

  const roll = header(['BPM', 'Setlist songs', 'Outro', 'Thinning', 'Master fade', 'Doubled chorus', 'Worlds with no master fade']);
  for (const r of rows) {
    const o = r.roll;
    roll.push(line([r.bpm, o.songs, pct(o.outro), pct(o.thin), pct(o.fade), pct(o.doubled), pct(o.worldsWithNoFade)]));
  }

  const shapes = [...new Set(rows.flatMap((r) => r.lengths.byShape.map((s) => s.shapeId)))].sort((a, b) => rank(SHAPE_ORDER, a) - rank(SHAPE_ORDER, b));
  const lengths = header(['BPM', ...shapes, ...KINDS, '2–7 min', 'Over 7 min']);
  for (const r of rows) {
    const l = r.lengths;
    const byShape = shapes.map((id) => {
      const s = l.byShape.find((x) => x.shapeId === id);
      return s ? counted(s.seconds, mmss) : '–';
    });
    lengths.push(line([r.bpm, ...byShape, ...l.byKind.map((k) => counted(k.seconds, mmss)), pct(l.twoToSevenShare), l.overSeven]));
  }

  return [deal, roll, lengths].map((table) => table.join('\n')).join('\n\n');
}
