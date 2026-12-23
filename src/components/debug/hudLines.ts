// ========================================
// IMPORTS
// ========================================
import { formatUptime, peakToDb, STALL_RATE_THRESHOLD } from '../../utils/audioHealth';
import { effectsLoadToLimits } from '../../utils/audioBudget';
import { BYPASS_KEYS } from '../../engine/audioEngine/bypassCell';
import type { DiagInfo, DiagSnapshot } from '../../engine/audioDiagnostics';
import { heldSection, songOf, songPlace } from '../../engine/songForm';
import { chordPlaceIn } from '../../engine/tuneBars';
import { groupsOutOn, outOn, ownIds, partsAt, singersOutOn, songShareOn } from '../../engine/sectionGroups';
import { isSungBar, partsOn, passIndexOn, passLetterOn, sectionTune, singerPartOn, type SungWorld } from '../../engine/songSingers';
import { ratingAt } from '../../engine/songMap';
import { worldKeyOf } from '../../utils/worldKey';
import { seatsAt, type SeatRole } from '../../engine/companySeats';
import { pinFormOf, whereOf } from '../../engine/chordWalk';
import type { Robot } from '../../types/Robot';
import type { SongBands } from '../../data/bands/bandKeys';
import type { BuiltChord, LaidSection, SongPin, SongSection, SongState } from '../../types/song';

// ========================================
// TYPES
// ========================================

/** What the seats line reads of a robot (roadmap 99): what `seatsAt` reads, and the name it prints. */
export type HudRobot = Pick<Robot, 'id' | 'name' | 'companyId' | 'docking' | 'activity'>;

/** What world this session loaded — printed so a screenshot of the HUD identifies it — and where it is in its setlist:
 *  the locale's song and the current measure (roadmap 97), each absent when there is none; its roster in order, for
 *  the seats (roadmap 99); the dev server's `?pin=` (docs/specs/THE_CATALOGUE.md §1.6), absent or null for none; and
 *  the installed theme's song bands, which the song's dials are read in (docs/specs/CHORD_GRAMMAR.md §1.6), Classic's
 *  when absent. */
export interface HudWorld {
  seed: string | null;
  x: number | undefined;
  y: number | undefined;
  song?: SongState;
  measure?: number;
  robots?: readonly HudRobot[];
  pin?: SongPin | null;
  bands?: SongBands;
}

// ========================================
// HELPERS
// ========================================

const DASH = '-';
const ms = (value: number | null): string => (value === null ? DASH : `${Math.round(value)}ms`);
const isKnown = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value);
const count = (value: number | undefined): string => (isKnown(value) ? String(Math.round(value)) : DASH);

// ========================================
// FUNCTIONS
// ========================================

/** 'bad' when any of the failure signatures from docs/todo/scratchy-audio-phones.md is showing. */
export function hudStatus({ timing }: DiagSnapshot): 'ok' | 'bad' {
  if (timing.ctxState !== 'running') return 'bad';
  if (timing.clockRate !== null && timing.clockRate < STALL_RATE_THRESHOLD) return 'bad';
  if (timing.fps !== null && timing.fps === 0) return 'bad';
  if (timing.underrunActive) return 'bad';
  if (timing.silentActive || timing.masterNonFinite || timing.preNonFinite) return 'bad';
  return 'ok';
}

/** The Audio Load budget in one line: both dials, robots sounding out of the cap, robots standing by, notes used out of
 *  the live ceiling, and how many of the ten global effects are in the signal path. */
function budgetLine({ robotLoad, effectsLoad, soundingRobots, maxAudibleRobots, audibleRobots, voices, maxVoices, fxConnected }: DiagInfo): string {
  const pct = (load: number): string => (isKnown(load) ? `${Math.round(load * 100)}%` : DASH);
  const standingBy = isKnown(audibleRobots) && isKnown(soundingRobots) ? String(Math.max(0, audibleRobots - soundingRobots)) : DASH;
  return `load ${pct(robotLoad)}·fx ${pct(effectsLoad)} · sounding ${count(soundingRobots)}/${count(maxAudibleRobots)} · standing by ${standingBy} · poly ${count(voices)}/${count(maxVoices)} · fx in ${count(fxConnected)}/${BYPASS_KEYS.length}`;
}

/** The LFO Bank in one line (docs/tasks/LFO_BANK.md): how many of the 4 shared lanes are
 *  currently running (rate > 0), and how many modulation targets (global + every active robot's)
 *  are linked into the bank out of the total that could be. */
function bankLine({ bankRunning, linksOn, linksTotal }: DiagInfo): string {
  return `bank ${count(bankRunning)}/4   links ${count(linksOn)}/${count(linksTotal)}`;
}

/**
 * Which LFO tiers the Effects dial is holding off, in one line: drift, the global filter (LPF/HPF) links, and each
 * robot's own bus-filter links (Robot Articulation T14b). Derived from the dial through the same thresholds the budget
 * system applies, so reading it at a dropout says whether the bus links were running. A dash for an unknown dial,
 * since `effectsLoadToLimits` would read NaN as Full and the HUD must not guess. Ends ` · fx off` while the engine holds
 * the pedals and colour effects dark (Light tier standing cost H1), ` · rev off` while it holds the Reverb off (T19),
 * and ` · fx+rev off` for both (two tokens would run past the HUD's 52 columns); read from the engine, not the dial.
 */
function tiersLine({ effectsLoad, effectsHeldOff, reverbHeldOff }: DiagInfo): string {
  const held = [effectsHeldOff && 'fx', reverbHeldOff && 'rev'].filter(Boolean).join('+');
  const fx = held ? ` · ${held} off` : '';
  if (!isKnown(effectsLoad)) return `lfo drift - · filter - · bus -${fx}`;
  const { driftEnabled, filterLfosEnabled, busFilterLfosEnabled } = effectsLoadToLimits(effectsLoad);
  const state = (on: boolean): string => (on ? 'on' : 'off');
  return `lfo drift ${state(driftEnabled)} · filter ${state(filterLfosEnabled)} · bus ${state(busFilterLfosEnabled)}${fx}`;
}

/** A linear level as dB with one decimal; `-inf` for silence, `-` when there is no reading. */
function db(level: number | undefined): string {
  if (!isKnown(level)) return DASH;
  const value = peakToDb(level);
  return value === -Infinity ? '-inf' : `${value.toFixed(1)}dB`;
}

/**
 * The output taps in one line (docs/specs/archive/AUDIO_OUTPUT_DIAGNOSTIC.md): master peak and RMS, the pre-chain peak,
 * and whether either tap saw a non-finite sample. Comparing `out` with `pre` at a dropout says whether the
 * silence is inside the FX chain (pre live, out silent) or upstream of it (both silent).
 */
function outputLine({ outputMaster, outputPre }: DiagInfo): string {
  const nonFinite = (outputMaster?.nonFinite ?? 0) + (outputPre?.nonFinite ?? 0);
  const finite = nonFinite > 0 ? 'NaN!' : outputMaster || outputPre ? 'ok' : DASH;
  return `out ${db(outputMaster?.peak)} rms ${db(outputMaster?.rms)}  pre ${db(outputPre?.peak)}  fin ${finite}`;
}

/** Seconds as whole milliseconds; `-` when the value is not a finite number. */
const msNum = (seconds: number): string => (Number.isFinite(seconds) ? String(Math.round(seconds * 1000)) : DASH);
const withUnit = (value: string): string => (value === DASH ? DASH : `${value}ms`);

/**
 * The browser's own playback statistics in one line (`AudioContext.playbackStats`): underruns so far, their total
 * duration, and the average (min-max) output latency. Rising underruns while the `out` level is normal mean the
 * graph is fine and the output could not be fed; a flat count with silence points downstream of the app.
 * `n/a` when the browser has no playbackStats (Chrome before 146).
 */
function underrunLine({ playback }: DiagInfo): string {
  if (!playback) return 'underruns n/a';
  const events = Number.isFinite(playback.underrunEvents) ? String(Math.round(playback.underrunEvents)) : DASH;
  const range =
    Number.isFinite(playback.minimumLatency) && Number.isFinite(playback.maximumLatency)
      ? `${msNum(playback.minimumLatency)}-${msNum(playback.maximumLatency)}`
      : DASH;
  return `underruns ${events} (${withUnit(msNum(playback.underrunDuration))}) · lat ${withUnit(msNum(playback.averageLatency))} (${range})`;
}

/** The sections of the song `world` is playing, as the form gives them under the world's pin and in its bands; none
 *  without a song or coordinates (the shape is read from the world's key). */
function sectionsOf({ song, x, y, pin, bands }: HudWorld): readonly SongSection[] | undefined {
  if (!song || x === undefined || y === undefined) return undefined;
  return songOf(worldKeyOf({ x, y }), song.songIndex, pin, bands).sections;
}

/** The song `world` is playing as its sung bars are read (THE_SINGER §1.15): the world's key, the song's place in it and
 *  the song, under the world's pin and in its bands. None without a song or coordinates. */
function sungWorldOf({ song, x, y, pin, bands }: HudWorld): SungWorld | undefined {
  if (!song || x === undefined || y === undefined) return undefined;
  const worldKey = worldKeyOf({ x, y });
  return { worldKey, place: songPlace(worldKey, song.songIndex), song: songOf(worldKey, song.songIndex, pin, bands) };
}

/**
 * Where the world is in its setlist, in one line (docs/specs/SONG_FORM.md §7.1 A17): the song's number (0 is the
 * opener), the section's type and its place in the song's shape, the bar in the section, the hold and the robots the
 * section has out on the bar (`outOn`, docs/specs/HOW_BUSY.md §1.14), as `song 2 · chorus 4/8 · bar 5/16 · hold 2 ·
 * out 7`. In a gap, `song 2 · gap · bar 3/9`. A dash with no song, no measure or no coordinates (the shape is read from
 * the world's key). What the song rolled is said where it applies (docs/specs/THE_CATALOGUE.md §1.14): ` · x2` on its
 * doubled chorus, ` · end thin` on a thinning ending, ` · end fade NN` on a master fade, NN the song's share at the
 * bar's start in percent (`songShareOn`, rounded). In a pinned world (§1.6) the song is the pinned one: a pinned ending
 * or doubling is marked after the tail it caused (` · pin end:fade`, ` · pin double`), and a section that plays a
 * pinned written progression ends with its pin form, ` · pin verse:A:I-ii7-V-I` (docs/specs/CHORD_GRAMMAR.md §1.13),
 * a connector the pin forced among them (` · pin verseOutro:A:ii7-V7`).
 * A tailed line may run past the overlay's 52 columns, and wraps.
 */
function songLine(world: HudWorld): string {
  const { song, measure, pin } = world;
  const sections = sectionsOf(world);
  if (!song || measure === undefined || !sections) return `song ${DASH}`;
  const { section } = song;
  const bar = `bar ${measure - section.start + 1}/${section.bars}`;
  const played = sections[section.index];
  if (!played) return `song ${song.songIndex} · gap · ${bar}`;
  const { type } = played;
  const asTyped = pin?.progressions[type];
  const pinned = asTyped !== undefined && pinFormOf(type, played.written) === `${type}:${asTyped}`;
  const tail = [...rolledTails(played, section, measure, pin), ...(pinned ? [`pin ${type}:${asTyped}`] : [])]
    .map((t) => ` · ${t}`)
    .join('');
  return `song ${song.songIndex} · ${type} ${section.index + 1}/${sections.length} · ${bar} · hold ${section.hold} · out ${outOn(section, measure).length}${tail}`;
}

/** What the song rolled onto `played`, as the song line's tails (§1.14): `x2`, `end thin` or `end fade NN`, each
 *  followed by its pin's mark where the pin asked for it. */
function rolledTails(played: SongSection, section: LaidSection, measure: number, pin: SongPin | null | undefined): string[] {
  const tails: string[] = [];
  if (played.doubled) tails.push('x2', ...(pin?.doubled ? ['pin double'] : []));
  if (played.ending) {
    const share = played.ending === 'fade' ? ` ${Math.round(songShareOn(section, measure)[0] * 100)}` : '';
    tails.push(`end ${played.ending}${share}`, ...(pin?.ending === played.ending ? [`pin end:${played.ending}`] : []));
  }
  return tails;
}

/**
 * The chord playing, in one line (docs/specs/THE_CATALOGUE.md §1.14, A16; docs/specs/CHORD_GRAMMAR.md §1.14): its place
 * in the section's chords, the section's type and key, the chord's role and name and its eight notes, as `chord 2/4 ·
 * verse in A · ii7 Bm7 · B F# D A E B D F#`, read from the locale's laid section as chordAt reads it (chordPlaceIn:
 * chord floor((measure − first bar) ÷ hold), round the section's chords). A connector searched between two keys names
 * both, leaving then arriving: `chord 1/2 · verseOutro A→D · V7 E7 · …`, even one that switched on the leaving chord
 * and so reads every role in D (`switched.at` 0); in one key it reads as a drawn section does. In a break, the chord
 * held, the section it holds on its last chord, as chordAt reads it (heldSection): the song's last, `chord held ·
 * outro in D · I D · …`, or under the pin's `once` the section the break follows (AUDIO_OVERHAUL_LISTENING_BOARD
 * §1.3), `chord held · chorus in D · vi7 Bm7 · …`. A dash with no song, no measure or no coordinates.
 */
function chordLine(world: HudWorld): string {
  const { song, measure } = world;
  const sections = sectionsOf(world);
  if (!song || measure === undefined || !sections || sections.length === 0) return `chord ${DASH}`;
  const { section } = song;
  const played = sections[section.index];
  const where = (s: SongSection) => whereOf(s.type, s.written, s.switched);
  const named = (chord: Pick<BuiltChord, 'role' | 'name' | 'notes'>) => `${chord.role} ${chord.name} · ${chord.notes.join(' ')}`;
  if (!played) {
    const held = heldSection(sections, section);
    return `chord held · ${where(held)} · ${named(held.chords[held.chords.length - 1])}`;
  }
  const place = chordPlaceIn(played, section, measure);
  return `chord ${place + 1}/${played.chords.length} · ${where(played)} · ${named(played.chords[place])}`;
}

/**
 * What the song asks for on the bar, in one line (docs/specs/HOW_BUSY.md §1.14, A18), from the locale's laid section
 * as the engine reads it: the rating (`ratingAt`), then each group out on the bar (`groupsOutOn`) by its first robot's
 * name, the group in front first, with its fullness (`partsOn`) rounded, as `busy 58 · Solar Seeker 28 · Glass Pilot
 * 18`. `room` after the group in front's number on every sung bar (THE_SINGER §1.15), whether or not its number moved:
 * `Solar Seeker 25 room`, on no other group and on no other bar. `own` after a group laid on its own melodies that
 * holds a company member (freelancers have no seat to leave, so a group of freelancers alone is never marked);
 * `fade k/N` on bar k of a fade in of N bars. With no roster a group is named by its first robot's id. A dash in a gap,
 * with no song or with no measure.
 */
function busyLine(world: HudWorld): string {
  const { song, measure, robots } = world;
  if (!song || measure === undefined) return `busy ${DASH}`;
  const { section } = song;
  const rating = ratingAt(section, measure);
  if (rating === undefined) return `busy ${DASH}`;
  // The room rule (THE_SINGER §1.15): the song's own bar is read as the engine reads it. With no coordinates there is
  // no song to read a tune from, so the bar is the band's.
  const sung = sungWorldOf(world);
  const room = sung !== undefined && isSungBar(sung, section, measure);
  const parts = sung ? partsOn(sung, section, measure) : partsAt(section, measure);
  const front = section.groups[0];
  const byId = new Map((robots ?? []).map((r) => [r.id, r]));
  const groups = groupsOutOn(section, measure).map((group) => {
    const { ids, own, fadeBars, from } = group;
    const [first] = ids;
    const name = byId.get(first)?.name ?? first;
    const fullness = Math.round(parts.get(first)?.fullness ?? 0);
    const held = room && group === front ? ' room' : '';
    const owned = own && ids.some((id) => byId.get(id)?.companyId !== undefined) ? ' own' : '';
    const fade = fadeBars && measure - from < fadeBars ? ` fade ${measure - from + 1}/${fadeBars}` : '';
    return `${name} ${fullness}${held}${owned}${fade}`;
  });
  return `busy ${[String(rating), ...groups].join(' · ')}`;
}

/** A seat as the seats line prints it: the lead L (a later lead too), the chairs by their number. */
const SEAT_MARK: Record<SeatRole, string> = { lead: 'L', second: '2', third: '3' };

/**
 * Who sits where, in one line (docs/specs/COMPANY_MELODY.md A21), from the `seatsAt` the engine reads: each company
 * out by its first lead, in roster order, as `<name> L · <name> 2 · <name> 3`, a later lead marked L in its place;
 * companies joined by ` | `, as `seats A L · B 2 | X L · Y 2`. A company the locale's section laid on its own melodies
 * has no seats (`ownIds`, docs/specs/HOW_BUSY.md §1.8), as the engine and `useIsChair` read it. A dash with nobody
 * seated or no roster.
 */
function seatsLine({ robots, song }: HudWorld): string {
  if (!robots) return `seats ${DASH}`;
  const names = new Map(robots.map((r) => [r.id, r.name]));
  const companies = new Map<string, string[]>();
  for (const [id, seat] of seatsAt(robots, song ? ownIds(song.section) : undefined)) {
    const row = companies.get(seat.leadId) ?? [];
    row.push(`${names.get(id)} ${SEAT_MARK[seat.role]}`);
    companies.set(seat.leadId, row);
  }
  if (companies.size === 0) return `seats ${DASH}`;
  return `seats ${[...companies.values()].map((row) => row.join(' · ')).join(' | ')}`;
}

/**
 * Who sings, in one line (THE_SINGER §1.16), from the laid section's singers out on the bar (`singersOutOn`): the tune's
 * singer (the one that `sings`) by name, the section's type, the letter of the pass playing and the pass of its passes,
 * then each other singer out with what it plays (`singerPartOn`), as `sings Tidal Wisp chorus b 3/4 · Iron Rover own`.
 * The letter is the pass's own (`passLetterOn`), so a doubled chorus's second form starts again on its first. `sings
 * rest` where nothing sings the tune on the bar (a section with no tune, the tune's singer home, a pass past the form),
 * the singers out after it. A robot laid for two casts shows once, and never as the other of the tune's singer. With no
 * roster entry a singer is named by its id. A dash with no singer laid, in a gap, and with no song, measure or
 * coordinates.
 */
function singsLine(world: HudWorld): string {
  const { song, measure, robots } = world;
  const sung = sungWorldOf(world);
  if (!song || measure === undefined || !sung || song.section.singers.length === 0) return `sings ${DASH}`;
  const { section } = song;
  const played = sung.song.sections[section.index];
  if (!played) return `sings ${DASH}`;
  const names = new Map((robots ?? []).map((r) => [r.id, r.name]));
  const nameOf = (id: string): string => names.get(id) ?? id;
  const out = singersOutOn(section, measure);
  const tuneSinger = out.find((s) => s.sings === true);
  const tune = sectionTune(sung.worldKey, sung.place, sung.song, section.index);
  const letter = tune ? passLetterOn(tune, played, section, measure) : undefined;
  const voice =
    tuneSinger && tune && letter
      ? `${nameOf(tuneSinger.id)} ${tune.type} ${letter} ${passIndexOn(played, section, measure) + 1}/${played.passes}`
      : 'rest';
  const others = [...new Map(out.filter((s) => s.id !== tuneSinger?.id).map((s) => [s.id, s])).values()];
  const parts = others.map((s) => `${nameOf(s.id)} ${singerPartOn(sung, section, measure, s)}`);
  return `sings ${[voice, ...parts].join(' · ')}`;
}

/** The HUD's text, one string per line. `uptimeMs` is the time since diagnostics started. */
export function buildHudLines(snapshot: DiagSnapshot, world: HudWorld, uptimeMs: number): string[] {
  const { timing, info } = snapshot;
  const seed = world.seed ?? 'random';
  const coords = world.x === undefined || world.y === undefined ? DASH : `${world.x},${world.y}`;
  const clock = timing.clockRate === null ? DASH : `x${timing.clockRate.toFixed(2)}`;
  const fps = timing.fps === null ? DASH : String(Math.round(timing.fps));

  const lines = [
    `${seed} @ ${coords}   up ${formatUptime(uptimeMs)}`,
    `ctx ${timing.ctxState}   clock ${clock}   transport ${info.transport}   events ${info.transportEvents === null ? DASH : count(info.transportEvents)}`,
    `latency ${info.latencyHint}   ahead ${info.lookAheadMs}ms   base ${ms(info.baseLatencyMs)}   output ${ms(info.outputLatencyMs)}`,
    `voices ${info.voices}/${info.maxVoices}   audible ${info.audibleRobots}/${info.totalRobots}`,
    budgetLine(info),
    bankLine(info),
    tiersLine(info),
    `fps ${fps}   lag ${ms(timing.lagMs)} (max ${ms(timing.maxLagMs)})`,
    outputLine(info),
    underrunLine(info),
    songLine(world),
    chordLine(world),
    busyLine(world),
    seatsLine(world),
    singsLine(world),
  ];

  if (timing.events.length === 0) {
    lines.push('no events yet');
  } else {
    for (const event of timing.events) lines.push(`${formatUptime(event.atMs)} ${event.text}`);
  }
  return lines;
}
