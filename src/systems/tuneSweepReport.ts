// ========================================
// THE TUNE SWEEP'S TALLIES AND REPORT (docs/specs/THE_SINGER.md §1.14; docs/tasks/THE_SINGER.md Task 17)
// ========================================
// The tune sweep as text: each world's songs, each tune with its ideas chord by chord and their contours, a line a
// section, then the failed checks and the tallies, last, so the harness can print from them. Pure: reads the rows
// (tuneSweep.ts) and the odds of the style their tunes name (tuneStyles.ts), nothing else.
// scripts/sketch/tunes.harness.ts prints it.
import { readIdea, TUNE_CHECKS, tuneChecks } from './tuneSweep';
import type {
  AgainStart,
  IdeaReading,
  LandingTone,
  ReservedCount,
  TuneCheck,
  TuneSweepCasting,
  TuneSweepFuller,
  TuneFault,
  TunePosition,
  TuneSweepIdea,
  TuneSweepSection,
  TuneSweepSong,
  TuneSweepTune,
  TuneSweepWorld,
  VariationKind,
} from './tuneSweep';
import { SWEEP_BPM } from './chordSweep';
import { labelOf } from '../engine/chordWalk';
import { CASTING_JOINS as JOINS, CASTING_KINDS as KINDS } from '../engine/songSingers';
import type { TuneKind } from '../engine/tuneMaker';
import { SINGER_CASTING_ODDS, SINGER_JOIN_ODDS } from '../constants';
import { TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import { styleOf } from '../data/tuneStyles';
import type { TuneStyle } from '../data/tuneStyles';

// ========================================
// THE TALLIES
// ========================================

/** The tallies of a sweep (§1.14; THE_PITCH_WALK §1.9): its counts; the faults by check; the tunes by family; the forms
 *  the sections sing, by their passes; what the ideas drew (their busy and plain cells, their kinds, B own or swap; a
 *  swapped B draws none of these, its cells and kind are A's); what they do, read off the notes (moves by size, the
 *  heard leaps, the shifts of the moved ideas, the again starts, the variations by the note moved); the ideas and the
 *  tunes by span in semitones; the chords of the ideas by the notes that start on them (the home landing counted); B's
 *  redraws; the flat and the low ideas kept; and, of the songs swept with a roster, the castings as drawn and as
 *  sung (`nobody` where no freelancer is cast) and the added parts drawn; and the choruses swept with a roster: how
 *  many, how many have a fuller pass, and the fuller passes of all their passes. */
export interface TuneTallies {
  worlds: number;
  songs: number;
  tunes: number;
  ideas: number;
  faults: Record<TuneCheck, number>;
  failed: number;
  families: Record<TuneFamily, number>;
  forms: Record<number, Record<string, number>>;
  cells: { busy: Partial<Record<TuneCellName, number>>; plain: Partial<Record<TuneCellName, number>> };
  kinds: Record<TuneKind, number>;
  b: { own: number; swap: number };
  /** Moves inside a statement, in steps on the chord's scale, over every idea: one step, none, two, more. */
  moves: IdeaReading['moves'];
  /** The heard leap into the second phrase of every idea that has one, unsigned, by its size in steps and in semitones. */
  heardLeaps: { steps: Record<number, number>; semitones: Record<number, number> };
  /** The shifts of the moved ideas drawn, in steps the way the idea goes, by size. */
  shifts: Record<number, number>;
  /** The again ideas drawn by where the second phrase starts. */
  againStarts: Record<AgainStart, number>;
  /** The variations of every idea by the note moved. */
  variations: Record<VariationKind, number>;
  spans: Record<number, number>;
  /** The tunes by span: the lowest to the highest note of both ideas and every landing, in semitones. */
  tuneSpans: Record<number, number>;
  notesPerChord: Record<number, number>;
  /** B's redraws: the own-figure Bs there are (`of`), those that redrew (`ideas`) and the tries they took in all. */
  redraws: { ideas: number; of: number; tries: number };
  flat: number;
  low: number;
  /** The back slots the sung sections' chords reserve (THE_PITCH_WALK §1.9): the chords by how many they reserve
   *  (`byCount`), the slots reserved (`slots`), the back slots of those chords (`of`, three a chord), the chords with
   *  two reserved rubs, and the reserved second colours at one colour. */
  reserved: {
    byCount: Record<ReservedCount, number>;
    slots: number;
    of: number;
    twoRubs: number;
    secondColour: number;
  };
  /** The written notes no chord of a sung section holds, summed over every section line's unsung list (expected none). */
  unsung: number;
  casting: {
    drawn: Record<TuneSweepCasting['drawn'], number>;
    sung: Record<TuneSweepCasting['kind'], number>;
    nobody: number;
    joins: Record<TuneSweepCasting['join'], number>;
  };
  fuller: {
    choruses: number;
    withFuller: number;
    fuller: number;
    passes: number;
    /** The choruses with a fuller pass whose song adds a harmony, and those fuller passes: how often the part is heard. */
    withHarmony: number;
    harmony: number;
    /** The same for a counter-melody. */
    withCounter: number;
    counter: number;
  };
}

const zeros = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

const FAMILIES = Object.keys(TUNE_FORMS) as TuneFamily[];

/** The kinds in the order a style's `kindOdds` lays them end to end (the maker's KINDS). */
const TUNE_KINDS: readonly TuneKind[] = ['up', 'down', 'again', 'inverted'];

/** A chord's back slots (5 to 7): the three a reserved note can take (THE_PITCH_WALK §1.6). */
const BACK_SLOTS_PER_CHORD = 3;
const RESERVED_COUNTS: readonly ReservedCount[] = [0, 1, 2, 3];

const bump = <K extends string | number>(counts: Partial<Record<K, number>>, key: K) => {
  counts[key] = (counts[key] ?? 0) + 1;
};

/** The tallies of `worlds` (§1.14). Pure. */
export function tuneTallies(worlds: readonly TuneSweepWorld[]): TuneTallies {
  const songs = worlds.flatMap((world) => world.songs);
  const tunes = songs.flatMap((song) => song.tunes);
  const ideas = tunes.flatMap((tune) => [tune.ideas.A, tune.ideas.B]);
  const lines = songs.flatMap((song) => song.sections);
  const faultList = songs.flatMap((song) => tuneChecks(song));

  const faults = Object.fromEntries(TUNE_CHECKS.map((check) => [check, 0])) as Record<
    TuneCheck,
    number
  >;
  for (const fault of faultList) faults[fault.check]++;
  const families = Object.fromEntries(FAMILIES.map((family) => [family, 0])) as Record<
    TuneFamily,
    number
  >;
  for (const tune of tunes) families[tune.family]++;

  const forms: Record<number, Record<string, number>> = {};
  for (const line of lines) {
    if (!line.sings) continue;
    bump((forms[line.sings.form.length] ??= {}), line.sings.form);
  }
  const cells: TuneTallies['cells'] = { busy: {}, plain: {} };
  const kinds = zeros(TUNE_KINDS);
  const b = { own: 0, swap: 0 };
  const moves = { step: 0, repeat: 0, skip: 0, wider: 0 };
  const heardLeaps: TuneTallies['heardLeaps'] = { steps: {}, semitones: {} };
  const shifts: Record<number, number> = {};
  const againStarts = zeros<AgainStart>(['same', 'core', 'either', 'other']);
  const variations = zeros<VariationKind>(['last', 'inner', 'highest']);
  const tuneSpans: Record<number, number> = {};
  const redraws = { ideas: 0, of: 0, tries: 0 };
  for (const tune of tunes) {
    for (const letter of ['A', 'B'] as const) {
      const idea = tune.ideas[letter];
      const reading = readIdea(tune, letter);
      for (const size of Object.keys(moves) as (keyof typeof moves)[]) moves[size] += reading.moves[size];
      if (reading.heardLeap) {
        bump(heardLeaps.steps, reading.heardLeap.steps);
        bump(heardLeaps.semitones, reading.heardLeap.semitones);
      }
      if (reading.variation) variations[reading.variation]++;
      // A swapped B draws nothing but its variation: its cells, kind, shift and start are A's.
      if (idea.swap) continue;
      bump(cells.busy, idea.cells.busy);
      bump(cells.plain, idea.cells.plain);
      kinds[idea.kind]++;
      // The shift is counted the way the idea goes: a falling idea's is negative on the notes.
      if (reading.shift !== undefined)
        bump(shifts, idea.kind === 'down' ? -reading.shift : reading.shift);
      if (reading.againStart) againStarts[reading.againStart]++;
      if (letter === 'B') {
        redraws.of++;
        if (idea.redraws !== undefined) {
          redraws.ideas++;
          redraws.tries += idea.redraws;
        }
      }
    }
    b[tune.ideas.B.swap ? 'swap' : 'own']++;
    const heights = [tune.ideas.A, tune.ideas.B].flatMap((idea) =>
      [...idea.notes, idea.landings.home, idea.landings.air].map((note) => note.height)
    );
    bump(tuneSpans, Math.max(...heights) - Math.min(...heights));
  }
  const spans: Record<number, number> = {};
  const notesPerChord: Record<number, number> = {};
  for (const idea of ideas) {
    bump(spans, idea.span);
    idea.chords.forEach((_, chord) =>
      bump(
        notesPerChord,
        [...idea.notes, idea.landings.home].filter((note) => note.chord === chord).length
      )
    );
  }
  const casting: TuneTallies['casting'] = {
    drawn: zeros(KINDS),
    sung: zeros(KINDS),
    nobody: 0,
    joins: zeros(JOINS),
  };
  for (const { casting: row } of songs) {
    if (!row) continue;
    casting.drawn[row.drawn]++;
    if (row.cast === 0) casting.nobody++;
    else casting.sung[row.kind]++;
    casting.joins[row.join]++;
  }
  const fuller = { choruses: 0, withFuller: 0, fuller: 0, passes: 0, withHarmony: 0, harmony: 0, withCounter: 0, counter: 0 };
  for (const line of lines) {
    if (!line.fuller) continue;
    fuller.choruses++;
    if (line.fuller.passes.length > 0) fuller.withFuller++;
    fuller.fuller += line.fuller.passes.length;
    fuller.passes += line.fuller.of;
    if (line.fuller.part === 'harmony' && line.fuller.passes.length > 0) {
      fuller.withHarmony++;
      fuller.harmony += line.fuller.passes.length;
    }
    if (line.fuller.part === 'counter' && line.fuller.passes.length > 0) {
      fuller.withCounter++;
      fuller.counter += line.fuller.passes.length;
    }
  }
  const reserved: TuneTallies['reserved'] = {
    byCount: { 0: 0, 1: 0, 2: 0, 3: 0 },
    slots: 0,
    of: 0,
    twoRubs: 0,
    secondColour: 0,
  };
  let unsung = 0;
  for (const line of lines) {
    unsung += line.read?.unsung.length ?? 0;
    if (!line.read) continue;
    const { byChord, twoRubs, secondColour } = line.read.reserved;
    for (const count of byChord) {
      reserved.byCount[count]++;
      reserved.slots += count;
    }
    reserved.of += BACK_SLOTS_PER_CHORD * byChord.length;
    reserved.twoRubs += twoRubs;
    reserved.secondColour += secondColour;
  }
  return {
    reserved,
    unsung,
    worlds: worlds.length,
    songs: songs.length,
    tunes: tunes.length,
    ideas: ideas.length,
    faults,
    failed: faultList.length,
    families,
    forms,
    cells,
    kinds,
    b,
    moves,
    heardLeaps,
    shifts,
    againStarts,
    variations,
    spans,
    tuneSpans,
    notesPerChord,
    redraws,
    flat: ideas.filter((idea) => idea.flat).length,
    low: ideas.filter((idea) => idea.low).length,
    casting,
    fuller,
  };
}

// ========================================
// THE REPORT
// ========================================

/** The width a chord's name is padded to (`Dbmaj7` and one), and a position (`[F#4]` and one). */
const NAME_WIDTH = 8;
const POSITION_WIDTH = 6;
/** The width a contour line's pitch is padded to (`Db5` and one). */
const PITCH_WIDTH = 5;

/** A position as printed: a note `E4`, held `–`, a rest `.`. */
function positionText(position: TunePosition): string {
  switch (position.kind) {
    case 'note':
      return position.note;
    case 'held':
      return '–';
    case 'rest':
      return '.';
  }
}

/** The tone a landing takes, in words. */
const TONE_WORDS: Record<'home' | 'air', Partial<Record<LandingTone, string>>> = {
  home: {
    tonic: "the key's tonic",
    third: "the key's third",
    fifth: "the key's fifth",
    root: "the chord's root",
  },
  air: { colour: 'the colour', fifth: 'the fifth' },
};

/** The pitch each position of an idea sounds, chord by chord (its notes and its home landing, as the positions show
 *  them): a note where it starts and through its held positions; nothing on a rest. Each with the name it is first
 *  heard by. */
function soundingOf(idea: TuneSweepIdea): ({ height: number; name: string } | undefined)[][] {
  const sounding = idea.chords.map(() =>
    Array.from<{ height: number; name: string } | undefined>({ length: 8 })
  );
  for (const note of [...idea.notes, idea.landings.home]) {
    const pitch = { height: note.height, name: note.note };
    for (let p = note.slot / 2; p < (note.slot + note.slots) / 2; p++)
      sounding[note.chord][p] = pitch;
  }
  return sounding;
}

/** An idea's contour (§1.14): a line a pitch it sounds, highest first, a mark `o` under each position it sounds on, a
 *  `|` between chords. */
function contourLines(idea: TuneSweepIdea): string[] {
  const sounding = soundingOf(idea);
  const pitches = new Map<number, string>();
  for (const pitch of sounding.flat())
    if (pitch && !pitches.has(pitch.height)) pitches.set(pitch.height, pitch.name);
  return [...pitches]
    .sort(([a], [b]) => b - a)
    .map(([height, name]) => {
      const row = sounding
        .map((chord) => chord.map((pitch) => (pitch?.height === height ? 'o' : '.')).join(''))
        .join('|');
      return `    ${name.padEnd(PITCH_WIDTH)}|${row}|`;
    });
}

/** An idea's kind in words, with the shift the notes make where it is moved (`moved up +3`, `moved down -3`). */
function kindText(kind: TuneKind, shift: number | undefined): string {
  const by = shift === undefined ? [] : [`${shift > 0 ? '+' : ''}${shift}`];
  switch (kind) {
    case 'up':
      return ['moved up', ...by].join(' ');
    case 'down':
      return ['moved down', ...by].join(' ');
    default:
      return kind;
  }
}

/** An idea's heading (THE_PITCH_WALK §1.9): its letter; for B `own` or `swap`; its busy and plain cells and its kind
 *  (a swapped B's are A's, so it names neither); `flat` and `low` where it was kept so. */
function headingOf(letter: 'A' | 'B', idea: TuneSweepIdea, reading: IdeaReading): string {
  const drawn =
    letter === 'B' && idea.swap
      ? []
      : [`${idea.cells.busy} / ${idea.cells.plain}`, kindText(idea.kind, reading.shift)];
  return [
    letter,
    ...(letter === 'B' ? [idea.swap ? 'swap' : 'own'] : []),
    ...drawn,
    ...(idea.flat ? ['flat'] : []),
    ...(idea.low ? ['low'] : []),
  ].join(' · ');
}

/** An idea's lines: its heading, a line a chord, its contour, then its lowest and highest note, its peak (the chord
 *  its highest note first sounds on, counted from 0) and both landings. */
function ideaLines(letter: 'A' | 'B', idea: TuneSweepIdea, reading: IdeaReading): string[] {
  const chords = idea.chords.map(
    (chord) =>
      `    ${chord.name.padEnd(NAME_WIDTH)}${chord.positions
        .map((p) => positionText(p).padEnd(POSITION_WIDTH))
        .join('')
        .trimEnd()}`
  );
  const sounded = [...idea.notes, idea.landings.home, idea.landings.air];
  const top = Math.max(...sounded.map((note) => note.height));
  const peak = sounded.find((note) => note.height === top)!;
  const { home, air } = idea.landings;
  const summary = [
    `lowest ${idea.lowest}`,
    `highest ${idea.highest}`,
    `peak ${peak.note} on chord ${peak.chord} (${idea.chords[peak.chord].name})`,
    `home ${home.note} (${TONE_WORDS.home[home.tone]})`,
    `in the air ${air.note} (${TONE_WORDS.air[air.tone]})`,
  ].join(' · ');
  return [
    headingOf(letter, idea, reading),
    ...chords,
    '  contour',
    ...contourLines(idea),
    `  ${summary}`,
    '',
  ];
}

/** A tune's lines: its heading, its written progression, its family and forms and cells, then both ideas. */
function tuneLines(song: TuneSweepSong, tune: TuneSweepTune): string[] {
  const forms = ([2, 3, 4] as const).map((passes) => `${passes} ${tune.forms[passes]}`).join(' · ');
  return [
    `### Song ${song.songIndex} · ${tune.type}`,
    labelOf(tune.type, tune.written),
    `family ${tune.family} (${forms}) · A ${tune.ideas.A.cells.busy} · B ${tune.ideas.B.cells.busy}`,
    '',
    ...ideaLines('A', tune.ideas.A, readIdea(tune, 'A')),
    ...ideaLines('B', tune.ideas.B, readIdea(tune, 'B')),
  ];
}

/** A section's line: its place and type, then what it sings (the tune's type and its letters), or that it sings
 *  nothing. */
function sectionLine(line: TuneSweepSection): string {
  const sungBy = line.singer === 'lead' ? 'the lead' : line.singer;
  const who = [
    ...(sungBy ? [`sung by ${sungBy}`] : []),
    ...(line.out && line.out.length > 0 ? [`${line.out.join(', ')} out`] : []),
  ];
  const what = line.sings
    ? [`sings the ${line.sings.type}: ${[...line.sings.form].join(' ')}`]
    : ['sings nothing'];
  return `  ${[`${line.index} ${line.type}`, ...what, ...fullerText(line.fuller), ...who].join(' · ')}`;
}

/** A chorus's fuller passes, counted from 1, and the part its song adds on them (§1.14); nothing where it has none. */
function fullerText(fuller: TuneSweepFuller | undefined): string[] {
  if (!fuller || fuller.passes.length === 0) return [];
  const passes = fuller.passes.map((pass) => pass + 1).join(', ');
  return [`fuller ${fuller.passes.length === 1 ? 'pass' : 'passes'} ${passes} of ${fuller.of}`, fuller.part];
}

/** A song's casting line (§1.14): who sings, as sung and, where the roster allowed less, as drawn, and the part its
 *  fuller choruses add. */
function castingLine(casting: TuneSweepCasting): string {
  const kind = casting.cast === 0 ? 'nobody' : casting.kind;
  const drawn = kind === casting.drawn ? '' : ` (drawn ${casting.drawn})`;
  return `casting ${kind}${drawn} · added part ${casting.join}`;
}

/** A world's lines: its heading, then each song's tunes and its sections. */
function worldLines(world: TuneSweepWorld): string[] {
  return [
    `## ${world.worldKey}`,
    '',
    ...world.songs.flatMap((song) => [
      ...(song.tunes.length === 0 ? [`### Song ${song.songIndex}`, '', 'No tune.', ''] : []),
      ...song.tunes.flatMap((tune) => tuneLines(song, tune)),
      ...(song.casting ? [castingLine(song.casting)] : []),
      'sections',
      ...song.sections.map(sectionLine),
      '',
    ]),
  ];
}

/** A fault's place: its tune's type and idea, or its section, then its chord, each counted from 0. */
function faultLine(fault: TuneFault): string {
  const where = [
    ...(fault.section !== undefined ? [`section ${fault.section} (${fault.type})`] : []),
    ...(fault.section === undefined && fault.type
      ? [[fault.type, fault.idea].filter(Boolean).join(' ')]
      : []),
    ...(fault.chord !== undefined ? [`chord ${fault.chord}`] : []),
  ];
  return `- ${[fault.worldKey, `song ${fault.songIndex}`, ...where].join(' · ')} · ${fault.check}: ${fault.detail}`;
}

/** The failed checks, a line a fault, or `None.`. */
function checkLines(worlds: readonly TuneSweepWorld[]): string[] {
  const faults = worlds.flatMap((world) => world.songs.flatMap((song) => tuneChecks(song)));
  return ['## Checks', '', ...(faults.length > 0 ? faults.map(faultLine) : ['None.']), ''];
}

/** `counts` as `key n` pairs, the most first, then by key. */
const countsText = (counts: Partial<Record<string, number>>) =>
  Object.entries(counts)
    .sort(([a, m], [b, n]) => n! - m! || a.localeCompare(b))
    .map(([key, n]) => `${key} ${n}`)
    .join(', ');

/** `counts` keyed by a number as `key: n` pairs, by key; `none` for no counts. */
const numberedText = (counts: Record<number, number>) =>
  Object.keys(counts).length === 0
    ? 'none'
    : Object.entries(counts)
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([key, n]) => `${key}: ${n}`)
        .join(', ');

/** `n` as a share of `total`, one decimal. */
const percentText = (n: number, total: number) => `${(total > 0 ? (n / total) * 100 : 0).toFixed(1)} %`;

/** `rows` as `label n (p %, odds q %)`, each p a share of `total` and each q the odds it was drawn under. */
const sharesText = (
  rows: readonly { label: string; count: number; odds: number }[],
  total: number
) =>
  rows
    .map(
      ({ label, count, odds }) =>
        `${label} ${count} (${percentText(count, total)}, odds ${Math.round(odds * 100)} %)`
    )
    .join(', ');

/** The total of a record of counts. */
const sum = (counts: object) => (Object.values(counts) as number[]).reduce((a, b) => a + b, 0);

/** The tallies as text, each drawn share against the odds of `style`, the style the tunes were written in. */
function tallyLines(tallies: TuneTallies, style: TuneStyle): string[] {
  const { failed, faults } = tallies;
  const failedText =
    failed === 0
      ? 'no check failed'
      : `${failed} ${failed === 1 ? 'check' : 'checks'} failed (${TUNE_CHECKS.filter(
          (c) => faults[c] > 0
        )
          .map((c) => `${c} ${faults[c]}`)
          .join(', ')})`;
  const forms = Object.entries(tallies.forms)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([passes, byForm]) => `${passes}: ${countsText(byForm)}`)
    .join('; ');
  const { reserved } = tallies;
  const reservedShare = reserved.of > 0 ? reserved.slots / reserved.of : 0;
  const { casting } = tallies;
  const songsCast = Object.values(casting.drawn).reduce((a, b) => a + b, 0);
  const shares = <K extends string>(
    keys: readonly K[],
    counts: Record<K, number>,
    odds: readonly number[],
    total = songsCast
  ) => sharesText(keys.map((key, i) => ({ label: key, count: counts[key], odds: odds[i] })), total);
  const { kinds, b, moves, shifts, againStarts, variations } = tallies;
  const movesTotal = sum(moves);
  const { fourth, fifth } = style.leapSteps;
  const shiftOther = sum(shifts) - (shifts[fourth] ?? 0) - (shifts[fifth] ?? 0);
  const againDrawn = againStarts.same + againStarts.core;
  const varied = variations.last + variations.inner;
  const castingText =
    songsCast === 0
      ? []
      : [
          `Castings drawn: ${shares(KINDS, casting.drawn, SINGER_CASTING_ODDS)}.`,
          `Castings as sung: ${KINDS.map((kind) => `${kind} ${casting.sung[kind]}`).join(', ')}, nobody ${casting.nobody}.`,
          `Added parts drawn: ${shares(JOINS, casting.joins, SINGER_JOIN_ODDS)}.`,
        ];
  const { fuller } = tallies;
  const fullerTally =
    fuller.choruses === 0
      ? []
      : [
          `Fuller passes, laid at ${SWEEP_BPM} BPM: ${fuller.withFuller} of ${fuller.choruses} choruses have one ` +
            `(${((fuller.withFuller / fuller.choruses) * 100).toFixed(1)} %); ` +
            `${fuller.fuller} of ${fuller.passes} chorus passes are fuller.`,
          // The part is heard only where the song adds one and two voices sing: this is how often a harmony is.
          `Fuller passes that carry a harmony: ${fuller.harmony} of the ${fuller.fuller} fuller passes, ` +
            `in ${fuller.withHarmony} of ${fuller.choruses} choruses ` +
            `(${((fuller.withHarmony / fuller.choruses) * 100).toFixed(1)} %).`,
          `Fuller passes that carry a counter-melody: ${fuller.counter} of the ${fuller.fuller} fuller passes, ` +
            `in ${fuller.withCounter} of ${fuller.choruses} choruses ` +
            `(${((fuller.withCounter / fuller.choruses) * 100).toFixed(1)} %).`,
        ];
  return [
    '## Tallies',
    '',
    `${tallies.worlds} worlds, ${tallies.songs} songs, ${tallies.tunes} tunes, ${tallies.ideas} ideas; ${failedText}.`,
    `Families: ${FAMILIES.map((family) => `${family} ${tallies.families[family]}`).join(', ')}.`,
    `Forms by passes: ${forms}.`,
    `Cells drawn, busy: ${countsText(tallies.cells.busy)}. Cells drawn, plain: ${countsText(tallies.cells.plain)}.`,
    `Kinds drawn: ${shares(TUNE_KINDS, kinds, style.kindOdds, sum(kinds))}.`,
    `B drawn: ${shares(['own', 'swap'], b, [1 - style.bSwapOdds, style.bSwapOdds], b.own + b.swap)}.`,
    `Moves inside statements: steps ${moves.step} (${percentText(moves.step, movesTotal)}), ` +
      `repeats ${moves.repeat} (${percentText(moves.repeat, movesTotal)}), ` +
      `skips ${moves.skip} (${percentText(moves.skip, movesTotal)}), ` +
      `wider ${moves.wider} (${percentText(moves.wider, movesTotal)}).`,
    `Heard leaps into the second phrase, in steps: ${numberedText(tallies.heardLeaps.steps)}. ` +
      `In semitones: ${numberedText(tallies.heardLeaps.semitones)}.`,
    `Shifts of moved ideas, in steps: ${sharesText(
      [
        { label: `${fourth} steps`, count: shifts[fourth] ?? 0, odds: style.leapOdds.fourth },
        { label: `${fifth} steps`, count: shifts[fifth] ?? 0, odds: 1 - style.leapOdds.fourth },
      ],
      sum(shifts)
    )}${shiftOther > 0 ? `, other ${shiftOther}` : ''}.`,
    `Again starts: ${shares(
      ['same', 'core'],
      againStarts,
      [style.againSameOdds, 1 - style.againSameOdds],
      againDrawn
    )}; the same note either way ${againStarts.either}; other ${againStarts.other}.`,
    `Variations: ${shares(
      ['last', 'inner'],
      variations,
      [style.varyOdds.last, 1 - style.varyOdds.last],
      varied
    )}; under again the highest note moved up ${variations.highest}.`,
    `Spans of ideas in semitones: ${numberedText(tallies.spans)}.`,
    `Spans of tunes in semitones: ${numberedText(tallies.tuneSpans)}.`,
    `Notes a chord: ${numberedText(tallies.notesPerChord)}.`,
    `B redraws: ${tallies.redraws.ideas} of ${tallies.redraws.of} own-figure B ideas redrew, ` +
      `${tallies.redraws.tries} tries in all.`,
    `Flat ideas kept: ${tallies.flat}.`,
    `Low ideas kept: ${tallies.low}.`,
    `Reserved slots by chord (${RESERVED_COUNTS.map((count) => `${count}: ${reserved.byCount[count]}`).join(', ')}); ` +
      `${reserved.slots} of ${reserved.of} back slots in sung sections ` +
      `(${(reservedShare * 100).toFixed(1)} %); chords with two reserved rubs ${reserved.twoRubs}; ` +
      `second colours at one colour ${reserved.secondColour}.`,
    `Unsung written notes: ${tallies.unsung}.`,
    ...castingText,
    ...fullerTally,
    '',
  ];
}

/** The style a sweep's tallies print their odds against (spec §1.2): the first tune's, as the tunes of one sweep are
 *  written in one style; Hymn's for a sweep with no tune, whose shares are all nought. */
function sweptStyle(worlds: readonly TuneSweepWorld[]): TuneStyle {
  const first = worlds.flatMap((world) => world.songs).flatMap((song) => song.tunes)[0];
  return styleOf(first?.style ?? 'hymn');
}

/** The tune sweep as text (§1.14): each world in the order given, then `## Checks`, then `## Tallies`, last.
 *  Deterministic on `worlds`; reads nothing else and writes nothing to them. */
export function formatTuneSweep(worlds: readonly TuneSweepWorld[]): string {
  return [
    ...worlds.flatMap(worldLines),
    ...checkLines(worlds),
    ...tallyLines(tuneTallies(worlds), sweptStyle(worlds)),
  ].join('\n');
}
