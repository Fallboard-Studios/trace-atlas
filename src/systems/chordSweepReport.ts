// ========================================
// THE CHORD SWEEP'S REPORT (docs/specs/CHORD_GRAMMAR.md §1.15)
// ========================================
// The sweep as text: each world, the failed checks, the marks and the tallies.
// scripts/sketch/chordGrammar.harness.ts prints it.
import { SWEEP_BPM, type SweepChord, type SweepSection, type SweepWorld } from './chordSweep';
import { admittedIn, CHECKS, colourWords, sweepChecks, type Admitted } from './chordSweepChecks';
import { CONNECTOR_KINDS, LABEL_SHARE_MAX, QUALITY_ORDER, ROLE_SHARE_MAX, sweepTallies, type SweepTallies } from './chordSweepTallies';
import { chordsOf, fifthsBetween } from '../engine/chordWalk';
import { voiceChord } from '../engine/harmonySystem';
import { BAND_ORDER, ROLES, roleOf, type KeyName } from '../data/chordRoles';

/** The width a row's eight notes are padded to, so the reasons line up: eight two-letter names and seven spaces. */
const NOTES_WIDTH = 23;
/** The widths a chord's role and name are padded to: the longest role (`bVII`) and name (`Dbmaj7`), and one. */
const ROLE_WIDTH = 5;
const NAME_WIDTH = 7;

const percent = (share: number) => `${(share * 100).toFixed(1)} %`;

/** Steps round the circle of fifths, in words. */
const STEP_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** The first chord of `from`, by the table's order, that `to` owns too (§1.7: the same root and third), named in
 *  `from` (as the recipe spells it; a name holds at either number of colours). */
function sharedName(from: KeyName, to: KeyName): string {
  const ofTo = new Set(chordsOf(to).map((c) => c.root * 12 + c.third));
  const at = chordsOf(from).findIndex((c) => ofTo.has(c.root * 12 + c.third));
  return at < 0 ? 'nothing' : voiceChord(ROLES[at].name, from, 2).name;
}

/** A key move's words: kept, or moved, how far and on what chord. */
function keyWords(from: KeyName, to: KeyName): string {
  if (from === to) return 'key kept';
  const steps = fifthsBetween(from, to);
  return `key moved ${from}→${to} (${STEP_WORDS[steps]} ${steps === 1 ? 'step' : 'steps'}; shares ${sharedName(from, to)})`;
}

/** A drawn section's line: its label, its passes, the song ending or doubled chorus it is, the section it plays, its
 *  dial and band (Task 37), its key move, and its marks. */
function sectionLine(section: SweepSection): string {
  const parts = [section.label, `${section.passes} ${section.passes === 1 ? 'pass' : 'passes'}`];
  if (section.doubled) parts.push('doubled');
  if (section.ending) parts.push(`ending ${section.ending}`);
  if (section.variant === 'chorus') parts.push('(the chorus, plainer)');
  if (section.variant === 'before') parts.push('(the section before, ended)');
  if (section.dial !== undefined && section.band) parts.push(`dial ${section.dial} ${section.band}`);
  if (section.keyFrom) parts.push(keyWords(section.keyFrom, section.written.key));
  if (section.fallback) parts.push('fallback');
  if (section.unended) parts.push('unended');
  return `  ${parts.join(' · ')}`;
}

/** A connector's line: its label and why it was written, naming the leaving chord and the arriving one. */
function connectorLine(section: SweepSection, before: SweepSection | undefined, after: SweepSection | undefined): string {
  const leaving = before?.chords[before.chords.length - 1]?.name ?? '-';
  const arriving = after?.chords[0]?.name ?? '-';
  const why: Record<NonNullable<SweepSection['connector']>, string> = {
    needed: `needed (no move ${leaving} → ${arriving})`,
    lifted: `lifted (no move ${leaving} → ${arriving} inside the band)`,
    borrowed: `borrowed (no path of 2 to 4 chords from ${leaving} to ${arriving})`,
    breath: `breath (${leaving} → ${arriving} is direct)`,
    pinned: 'pinned',
  };
  return `  ↳ ${section.label} · ${why[section.connector!]}`;
}

/** A chord's line: its place, its role, its name, its eight notes, the reason on each slot in slot order, the move it
 *  came from, and (Task 37) where its section has a band its section's colours and its role's distance, each with what
 *  the band admits (admittedIn). */
function chordLine(chord: SweepChord, section: SweepSection, admitted: Admitted): string {
  const line = `    ${chord.place}  ${chord.role.padEnd(ROLE_WIDTH)}  ${chord.name.padEnd(NAME_WIDTH)}  ${chord.notes.join(' ').padEnd(NOTES_WIDTH)}  ${chord.reasons.join(' · ')}  ${chord.from}`;
  if (!section.band) return line;
  const colours = section.colours === undefined ? [] : [`${colourWords(section.colours)} (admits ${admitted.colours.join(' or ')})`];
  const distance = `distance ${roleOf(chord.role)?.distance ?? '?'} (admits up to ${admitted.distance})`;
  return `${line}  ${[...colours, distance].join(' · ')}`;
}

/** A world's lines: its heading, then a song's line, each section's line and its chords' lines, song by song. */
function worldLines(world: SweepWorld): string[] {
  const lines = [`## ${world.worldKey}`, ''];
  for (const song of world.songs) {
    lines.push(`song ${song.songIndex} · ${song.shapeId} · ending ${song.ending}`);
    song.sections.forEach((section, s) => {
      const line = section.connector !== undefined ? connectorLine(section, song.sections[s - 1], song.sections[s + 1]) : sectionLine(section);
      const admitted = admittedIn(song.sections, s);
      lines.push(line);
      for (const chord of section.chords) lines.push(chordLine(chord, section, admitted));
    });
    lines.push('');
  }
  return lines;
}

/** The failed checks, one line a fault, by world, song, section and chord. */
function checkLines(worlds: readonly SweepWorld[]): string[] {
  const faults = worlds.flatMap((world) => world.songs.flatMap(sweepChecks));
  if (faults.length === 0) return ['## Checks', '', 'None failed.', ''];
  return [
    '## Checks',
    '',
    ...faults.map(
      (f) =>
        `- ${f.worldKey} · song ${f.songIndex} · section ${f.section} (${f.type}) · chord ${f.chord} · ${f.check}: ${f.detail}`
    ),
    '',
  ];
}

/** The marks: every fallback walk and every unended outro, by world, song and section. */
function markLines(worlds: readonly SweepWorld[]): string[] {
  const marks = worlds.flatMap((world) =>
    world.songs.flatMap((song) =>
      song.sections.flatMap((section, s) =>
        (['fallback', 'unended'] as const)
          .filter((mark) => section[mark])
          .map((mark) => `- ${song.worldKey} · song ${song.songIndex} · section ${s} (${section.type}) · ${mark}`)
      )
    )
  );
  return ['## Marks', '', ...(marks.length > 0 ? marks : ['None.']), ''];
}

/** The tallies: the counts; a row a type with its labels and its most shared label against spec §5.5's 5 %; a row a
 *  type with its roles against the 40 % line; a row a shape with its songs' bars. */
function tallyLines(tallies: SweepTallies): string[] {
  const { worlds, songs, labels, roles, connectors, faults, orders, backs, passing } = tallies;
  const byQuality = QUALITY_ORDER.filter((quality) => passing.byQuality[quality] !== undefined)
    .map((quality) => `${quality} ${passing.byQuality[quality]}`)
    .join(', ');
  const byCheck = CHECKS.map((check) => `${faults[check]} ${check}`).join(', ');
  const aSong = (n: number) => (songs > 0 ? n / songs : 0).toFixed(2);
  return [
    '## Tallies',
    '',
    `${worlds} worlds, ${songs} songs; ${faults.total} checks failed${faults.total > 0 ? ` (${byCheck})` : ''}.`,
    `Connectors: ${connectors.total}, ${aSong(connectors.total)} a song: ${CONNECTOR_KINDS.map((kind) => `${kind} ${connectors[kind]}`).join(', ')}.`,
    `Key changes: ${tallies.keyChanges}, ${aSong(tallies.keyChanges)} a song; worlds with no key change: ${tallies.worldsWithNoKeyChange} of ${worlds}.`,
    `Fallbacks: ${tallies.fallbacks}; unended outros: ${tallies.unended}.`,
    `Sections by band: ${BAND_ORDER.map((band) => `${band} ${tallies.bands[band]}`).join(', ')}.`,
    `Chords by slot order: the recipe's ${orders.recipe}, root and fifth swapped ${orders.swapped}, the upper slots reordered ${orders.reordered}, both ${orders.both}.`,
    `Back slots: ${backs.slots}, ${backs.reserved} reserved; of the ${backs.could} unreserved whose note before the chord has, ${backs.held} play it again (${percent(backs.could > 0 ? backs.held / backs.could : 0)}).`,
    `Passing tones: ${passing.tones} in ${passing.withPassing} of ${passing.chords} chords (${percent(passing.chords > 0 ? passing.withPassing / passing.chords : 0)})${byQuality ? `; by quality: ${byQuality}` : ''}.`,
    '',
    '| Type | Songs | Labels | Most shared | Its share | Over 5 % |',
    '|---|---|---|---|---|---|',
    ...labels.map(({ type, songs: of, labels: byLabel }) => {
      const top = byLabel[0];
      return `| ${type} | ${of} | ${byLabel.length} | ${top.label} | ${percent(top.share)} | ${top.share > LABEL_SHARE_MAX ? 'yes' : 'no'} |`;
    }),
    '',
    '| Type | Picks | Roles, most picked first | Most picked | Its share | Over 40 % |',
    '|---|---|---|---|---|---|',
    ...roles.map(({ type, picks, roles: byRole }) => {
      const top = byRole[0];
      const histogram = byRole.map((r) => `${r.role} ${percent(r.share)}`).join(', ');
      return `| ${type} | ${picks} | ${histogram} | ${top.role} | ${percent(top.share)} | ${top.share > ROLE_SHARE_MAX ? 'yes' : 'no'} |`;
    }),
    '',
    `| Shape | Songs | Bars at ${tallies.bpm} BPM (least, median, most) |`,
    '|---|---|---|',
    ...tallies.lengths.map(({ shapeId, songs: of, bars }) => `| ${shapeId} | ${of} | ${bars.least}, ${bars.median}, ${bars.most} |`),
    '',
  ];
}

/** The sweep as text (§1.15): each world in the order given, then the failed checks, the marks, then the tallies, the
 *  lengths at `bpm`. Deterministic on `worlds`; reads nothing else and writes nothing to them. */
export function formatSweep(worlds: readonly SweepWorld[], bpm: number = SWEEP_BPM): string {
  return [
    ...worlds.flatMap(worldLines),
    ...checkLines(worlds),
    ...markLines(worlds),
    ...tallyLines(sweepTallies(worlds, bpm)),
  ].join('\n');
}
