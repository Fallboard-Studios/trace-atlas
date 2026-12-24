/**
 * The bus lifts: what a robot's bus is raised by on top of its Volume, kept per robot as the melody tick last took
 * them. Three lifts, one read (`liftOf`): the loudness floor's (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.7; backlog
 * 96), a quiet voice raised toward the floor, taken each step; the lead's (docs/specs/COMPANY_MELODY.md §1.6, A14,
 * A15; roadmap 99), a company's first lead raised over its own chairs, taken once a measure with the seats; and the tune's
 * singer's (docs/specs/THE_SINGER.md §1.16; roadmap 103), the one robot that sings the section's tune raised over the
 * loudest other robot out, taken once a measure after the lead's. All read voices alone, never Volume: Volume is the
 * user's, on top. Beside them the singer's room: every other robot dipped while that singer sings (`singerRoomOf`).
 *
 * Beside them, the group levels (docs/specs/HOW_BUSY.md §1.9, §1.10): a robot of a group behind read at three quarters
 * of its Volume, and a group fading in at its fade's share, taken each step from the measure's parts (`groupLevelOf`).
 * And the song's share (docs/specs/THE_CATALOGUE.md §1.12): one number for the world, a master fade's sink, taken each
 * step from the section the measure falls in (`songShareOf`).
 *
 * The engine (AudioEngine.ts) decides when a lift is taken (a voice, a melody registered, `?floor=off`, the step's one
 * store read) and writes the moved buses; this module works the lifts out and keeps them. killAll drops them with the
 * world (`clearBusLifts`); the listening board's band cut (`deepenSingerRoom`) and its singer B (`liftAddedAsSinger`)
 * are the page's and stay.
 */
import type { Robot } from '../../types/Robot';
import { BEATS_PER_MEASURE, DEFAULT_NOTE_OCTAVE, DEV_TUNING } from '../../constants';
import { devWarn } from '../../utils/helpers';
import type { MusicPosition } from '../beatClock';
import type { Seat } from '../companySeats';
import type { Part } from '../sectionGroups';
import { BEHIND_VOLUME, SINGER_MARGIN_DB, singerRoomDipDb } from './headroom';
import { floorLiftDb, leadLiftDb, singerLiftDb } from '../loudnessFloor';
import { ownVoiceLevel, type VoiceSettings } from '../voiceLevel';

/** What a robot's voice level reads off the store, compared each step (F14): the layers and the envelope by identity,
 *  the filter's three values and the octave range's two. */
interface FloorReads {
  layers: unknown;
  adsr: unknown;
  filterFreq: unknown;
  filterQ: unknown;
  filterType: unknown;
  low: unknown;
  high: unknown;
}

// The loudness floor's lifts: robotId → the gain its bus is raised by, beside what it was read from. Kept across a
// rebuilt voice, so the new voice is built where its robot's lift was.
const floorLifts = new Map<string, { gain: number; reads: FloorReads }>();
// The lead's lifts: robotId → the gain a company's first lead's bus is raised by over its own chairs. It already holds
// the lead's floor lift (leadLiftDb is never under it), so liftOf reads it in place of the floor lift.
const seatLifts = new Map<string, number>();
/** The measure the lead's lifts were last taken on: they are taken once a measure, with the seats. */
let seatLiftsMeasure: number | undefined;
// The tune's singer's lift (docs/specs/THE_SINGER.md §1.16; roadmap 103 Task 53): robotId → the gain the one robot that
// sings the section's tune is raised by over the loudest other robot out. Like the lead's it already holds the floor
// lift (singerLiftDb is never under it).
const singerLifts = new Map<string, number>();
/** The measure the singer's lift was last taken on: it is taken once a measure, after the leads'. */
let singerLiftsMeasure: number | undefined;
// The listening board's singer B (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §7.1, ruling 13; Crawford, 2026-12-23):
// whether the added part is lifted as the singer is, over the band, in place of half the singer's lift. False in the
// app. The page's, not the world's, so clearBusLifts keeps it.
let addedLiftedAsSinger = false;

/** Lift the added part (a harmony or a counter-melody beside the tune) as the singer is lifted, `SINGER_MARGIN_DB` over
 *  the loudest robot of the band out, in place of half the singer's lift (the listening board's singer B, ruling 13).
 *  Under the dev flag only. Taken from the next measure's lifts. */
export function liftAddedAsSinger(on: boolean, dev: boolean = DEV_TUNING): void {
  if (!dev) return;
  addedLiftedAsSinger = on;
}

/** A robot's lift as a gain: the tune's singer's while it sings the tune, else the lead's while it leads with a chair,
 *  else the floor's, else 1. */
export function liftOf(robotId: string): number {
  return singerLifts.get(robotId) ?? liftBelowSinger(robotId);
}

/** A robot's lift as it stands under the singer's: the lead's while it leads with a chair, else the floor's, else 1. */
function liftBelowSinger(robotId: string): number {
  return seatLifts.get(robotId) ?? floorLifts.get(robotId)?.gain ?? 1;
}

/** What the voice level reads off a stored robot (voiceLevel.ts), or null when the store holds no layers for it. A
 *  layer with no gain sounds, as reserveVoice builds it. */
function storedVoiceOf(robot: Robot): VoiceSettings | null {
  const audio = robot.audioAttributes;
  const layers = audio?.layers;
  if (!layers?.length) return null;
  return {
    layers: layers.map((layer) => ({ type: layer.type, gain: layer.gain ?? 1, pulseWidth: layer.pulseWidth })),
    adsr: audio.adsr,
    filterFreq: audio.filterFreq,
    filterQ: audio.filterQ,
    filterType: audio.filterType,
    octaveRange: robot.octaveRange ?? [DEFAULT_NOTE_OCTAVE, DEFAULT_NOTE_OCTAVE],
  };
}

/** What `storedVoiceOf` reads off a stored robot (or off none), for the step's comparison. */
function floorReadsOf(robot: Robot | undefined): FloorReads {
  const audio = robot?.audioAttributes;
  return {
    layers: audio?.layers,
    adsr: audio?.adsr,
    filterFreq: audio?.filterFreq,
    filterQ: audio?.filterQ,
    filterType: audio?.filterType,
    low: robot?.octaveRange?.[0],
    high: robot?.octaveRange?.[1],
  };
}

/** Whether two reads are the same: each field by identity (`Object.is`, so a NaN matches itself). */
function sameFloorReads(a: FloorReads, b: FloorReads): boolean {
  return (Object.keys(a) as (keyof FloorReads)[]).every((key) => Object.is(a[key], b[key]));
}

/**
 * The loudness floor's lifts for the step (§1.4, §1.7), from the step's read of the store: for each of `robotIds`, its
 * own voice level through `floorLiftDb`, as a gain. The level is worked out again only when what it reads has changed
 * since the robot's last look (F14), so a step with no edit costs a comparison a robot and no arithmetic, and an edit
 * is followed within one sixteenth whatever made it (a hand edit, a broadcast, the deal, a load, a swell; F15). A
 * robot the roster does not hold, or whose layers it does not hold, gets none. A robot left out of `robotIds` keeps
 * its lift as it was.
 *
 * Takes the lifts only: it hands back each robot whose lift moved, with whether it is the robot's first.
 */
export function takeFloorLifts(robotIds: Iterable<string>, roster: readonly Robot[]): ReadonlyMap<string, boolean> {
  const moved = new Map<string, boolean>();
  for (const robotId of robotIds) {
    try {
      const robot = roster.find((r) => r.id === robotId);
      const reads = floorReadsOf(robot);
      const kept = floorLifts.get(robotId);
      if (kept !== undefined && sameFloorReads(kept.reads, reads)) continue;
      const voice = robot ? storedVoiceOf(robot) : null;
      const lift = voice ? 10 ** (floorLiftDb(ownVoiceLevel(voice)) / 20) : 1;
      floorLifts.set(robotId, { gain: lift, reads });
      if ((kept?.gain ?? 1) !== lift) moved.set(robotId, kept === undefined);
    } catch (err) {
      devWarn('[AudioEngine] the floor lift failed', err);
    }
  }
  return moved;
}

/** A seated robot's level as the lift reads it (§1.6), in dB: its own voice level and its floor lift. Volume is not
 *  read: it is the user's, on top of the lift (after the five-axis review). Undefined for a robot with no voice; a
 *  voice level of NaN where the store holds no layers for it. */
function seatLevelOf(robotId: string, roster: readonly Robot[], voiced: (robotId: string) => boolean): { own: number; floor: number } | undefined {
  if (!voiced(robotId)) return undefined;
  const robot = roster.find((r) => r.id === robotId);
  const voice = robot ? storedVoiceOf(robot) : null;
  const own = voice ? ownVoiceLevel(voice) : Number.NaN;
  return { own, floor: floorLiftDb(own) };
}

/**
 * The lead's lifts for `measure` (§1.6, A14, A15), taken once a measure: the first call for a measure takes them, a
 * second hands back nothing. From the step's read of the store and the measure's `seats` (the same the notes read),
 * each company's first lead with a chair out and a voice (`voiced`) is lifted over its own chairs by voice
 * (leadLiftDb: the lead at its voice level, each chair at its voice level and floor lift), as a gain. Volume is not
 * read, so a Volume edit or swell on the lead or a chair stands across the bar line. A later lead is neither one of
 * the first lead's chairs nor lifted (Gate A). A robot no longer leading with a chair loses its lift, so its floor
 * lift stands again: take the floor's lifts for the step first.
 *
 * Takes the lifts only: it hands back each robot whose lift (as liftOf reads it) moved.
 */
export function takeSeatLifts(
  measure: number,
  roster: readonly Robot[],
  seats: ReadonlyMap<string, Seat>,
  voiced: (robotId: string) => boolean,
): ReadonlySet<string> {
  if (measure === seatLiftsMeasure) return new Set();
  seatLiftsMeasure = measure;
  const chairsOf = new Map<string, string[]>();
  for (const [robotId, seat] of seats) {
    if (seat.role !== 'lead') chairsOf.set(seat.leadId, [...(chairsOf.get(seat.leadId) ?? []), robotId]);
  }
  const next = new Map<string, number>();
  for (const [leadId, chairIds] of chairsOf) {
    try {
      const lead = seatLevelOf(leadId, roster, voiced);
      if (!lead) continue;
      const chairs = chairIds.map((id) => {
        const chair = seatLevelOf(id, roster, voiced);
        return chair ? chair.own + chair.floor : Number.NaN;
      });
      next.set(leadId, 10 ** (leadLiftDb(lead.own, chairs, lead.floor) / 20));
    } catch (err) {
      devWarn('[AudioEngine] the lead lift failed', err);
    }
  }
  return replaceSeatLifts(next);
}

/** Drop every lead's lift (`?floor=off`, A15), so each robot's floor lift stands again; hands back the robots whose
 *  lift moved. */
export function dropSeatLifts(): ReadonlySet<string> {
  return replaceSeatLifts(new Map());
}

/** Put `next` in place of the lead's lifts, and hand back each robot whose lift (as liftOf reads it) moved. */
function replaceSeatLifts(next: ReadonlyMap<string, number>): ReadonlySet<string> {
  return replaceLifts(seatLifts, next, (robotId) => floorLifts.get(robotId)?.gain ?? 1);
}

/** Put `next` in place of `lifts`, and hand back each robot whose lift moved, a robot with none in `lifts` or `next`
 *  read at `rest` (the lift beneath it). */
function replaceLifts(lifts: Map<string, number>, next: ReadonlyMap<string, number>, rest: (robotId: string) => number): ReadonlySet<string> {
  const moved = new Set<string>();
  for (const robotId of new Set([...lifts.keys(), ...next.keys()])) {
    const beneath = rest(robotId);
    if ((lifts.get(robotId) ?? beneath) !== (next.get(robotId) ?? beneath)) moved.add(robotId);
  }
  lifts.clear();
  for (const [robotId, gain] of next) lifts.set(robotId, gain);
  return moved;
}

/**
 * The tune's singer's lift for `measure` (THE_SINGER §1.16), taken once a measure, after the leads' (takeSeatLifts), so
 * every other robot is read with the lift it has: the floor's, or the lead's. `singerId` is the laid section's singer that
 * sings the tune on the bar (none where nobody does), `outIds` the robots out on it and `voiced` whether a robot has a
 * voice. The singer is lifted (singerLiftDb) over the loudest other robot out with a voice, from its own voice level.
 * Volume is not read, so a Volume edit or swell stands across the bar line. `addedIds` are the singers on an added part
 * beside it (a harmony or a counter-melody with a bar on the measure): each gets half the singer's lift, in dB, never
 * under its own floor lift and never closer to the singer than half the margin (carried: its voice level and its lift),
 * so the singer stays on top (Crawford, 2026-12-17: the added part was close, "half that boost"). On the listening
 * board (`liftAddedAsSinger`, ruling 13) each is lifted as the singer is instead: `singerLiftDb` from its own voice over
 * the band out (the robots out but for the singer and the added parts), with no hold under the singer. A singer on its own
 * melody is not handed in, so it keeps its floor lift alone; a robot no longer singing, or no longer on the added
 * part, loses the lift, so its floor lift stands again: take the floor's lifts for the step first.
 *
 * Takes the lift only: it hands back each robot whose lift (as liftOf reads it) moved.
 */
export function takeSingerLifts(
  measure: number,
  roster: readonly Robot[],
  singerId: string | undefined,
  outIds: readonly string[],
  voiced: (robotId: string) => boolean,
  addedIds: readonly string[] = [],
): ReadonlySet<string> {
  if (measure === singerLiftsMeasure) return new Set();
  singerLiftsMeasure = measure;
  const next = new Map<string, number>();
  if (singerId !== undefined) {
    try {
      const singer = seatLevelOf(singerId, roster, voiced);
      if (singer) {
        const others: number[] = [];
        for (const id of new Set(outIds)) {
          const other = id === singerId ? undefined : seatLevelOf(id, roster, voiced);
          // With the lift it has without the last singer's: the lead's, else the floor's (singerLifts still holds the
          // measure before's singer, which is no lift this one's others have).
          if (other) others.push(other.own + 20 * Math.log10(liftBelowSinger(id)));
        }
        const lifted = singerLiftDb(singer.own, others, singer.floor);
        next.set(singerId, 10 ** (lifted / 20));
        // On the listening board (liftAddedAsSinger): the band out, the robots out but for the singer and every added
        // part, each with the lift it has without the last singer's, that the added part is lifted over as the singer is.
        const band: number[] = [];
        if (addedLiftedAsSinger) {
          for (const id of new Set(outIds)) {
            const other = id === singerId || addedIds.includes(id) ? undefined : seatLevelOf(id, roster, voiced);
            if (other) band.push(other.own + 20 * Math.log10(liftBelowSinger(id)));
          }
        }
        // The added part: half the lift, under the singer by half the margin at the least, over its own floor lift; on
        // the board, the singer's lift worked out from its own voice over the band.
        for (const id of new Set(addedIds)) {
          const added = id === singerId ? undefined : seatLevelOf(id, roster, voiced);
          if (!added || Number.isNaN(added.own)) continue;
          if (addedLiftedAsSinger) {
            next.set(id, 10 ** (singerLiftDb(added.own, band, added.floor) / 20));
            continue;
          }
          const half = Math.min(lifted / 2, singer.own + lifted - SINGER_MARGIN_DB / 2 - added.own);
          next.set(id, 10 ** (Math.max(added.floor, half) / 20));
        }
      }
    } catch (err) {
      devWarn('[AudioEngine] the singer lift failed', err);
    }
  }
  return replaceSingerLifts(next);
}

/** Drop the tune's singer's lift (`?floor=off`), so its floor lift stands again; hands back the robots whose lift
 *  moved. */
export function dropSingerLifts(): ReadonlySet<string> {
  return replaceSingerLifts(new Map());
}

/** Put `next` in place of the singer's lifts, and hand back each robot whose lift (as liftOf reads it) moved. */
function replaceSingerLifts(next: ReadonlyMap<string, number>): ReadonlySet<string> {
  return replaceLifts(singerLifts, next, liftBelowSinger);
}

// The singer's room (headroom.ts SINGER_ROOM_DIP_DB; Crawford, 2026-12-12; "keep the dip", 2026-12-13): the robot that
// sings the laid section's tune on the bar the step is on, while it sings it. Every other robot sits down by
// singerRoomDipDb of the band out: SINGER_ROOM_DIP_DB for one robot out beside the singer, a step more for each further
// robot (Crawford, 2026-12-17). Not a lift (liftOf does not read it), and kept under `?floor=off`: the floor's switch is
// for the lifts.
let roomSinger: string | undefined;
// How many robots of the band are out on the bar: the robots out but for the singer and the added part. 0 with no singer.
let roomBandOut = 0;
// The robots on an added part (a harmony or a counter-melody) beside that singer: the voice that goes with the tune, so
// it is let off the dip (Crawford, 2026-12-17: "let's try 1", the added part was a little quiet).
let roomAdded: ReadonlySet<string> = new Set();
// The listening board's band cut (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §7.1, ruling 12; Crawford, 2026-12-23):
// a further dB on the room's dip, 0 in the app. The page's, not the world's, so clearBusLifts keeps it.
let roomDeeperDb = 0;

/** Take the singer's room `db` further down on every robot it dips (the listening board's band cut, ruling 12). Under the
 *  dev flag only; a finite dB at or under 0 is kept, anything else reads as 0, so it never lifts the band. Set it before
 *  a singer is taken: the buses it reaches are written as the room next moves. */
export function deepenSingerRoom(db: number, dev: boolean = DEV_TUNING): void {
  if (!dev) return;
  roomDeeperDb = Number.isFinite(db) ? Math.min(0, db) : 0;
}

/** A robot's share of the singer's room: the dip for the band out (singerRoomDipDb), taken further down by the board's
 *  band cut where one is set, as a gain for every robot but the one that sings the tune and the ones on an added part
 *  beside it, 1 for them and for everyone while nobody sings it. */
export function singerRoomOf(robotId: string): number {
  if (roomSinger === undefined || roomSinger === robotId || roomAdded.has(robotId)) return 1;
  return 10 ** ((singerRoomDipDb(roomBandOut) + roomDeeperDb) / 20);
}

/** Take the singer's room for the step: `singerId`, the laid section's singer that sings the tune on the bar (none where
 *  nobody does), `added`, the singers on an added part beside it, and `out`, the robots out on the bar: the band is
 *  those but for the singer and the added part, each robot once, and the more of it out the deeper the dip. Hands back
 *  each of `robotIds` whose share of the room moved, so the engine writes the buses the dip reaches and no more: all but
 *  the singer and the added part when it comes or goes or the band out grows or shrinks, the old singer and the new when
 *  one takes over, the added part when it comes in or goes. */
export function takeSingerRoom(
  singerId: string | undefined,
  robotIds: Iterable<string>,
  added: Iterable<string> = [],
  out: Iterable<string> = []
): ReadonlySet<string> {
  const moved = new Set<string>();
  const nextAdded = new Set(added);
  const nextBandOut = singerId === undefined ? 0 : [...new Set(out)].filter((id) => id !== singerId && !nextAdded.has(id)).length;
  const same = nextAdded.size === roomAdded.size && [...nextAdded].every((id) => roomAdded.has(id));
  if (singerId === roomSinger && same && nextBandOut === roomBandOut) return moved;
  const was = new Map<string, number>();
  for (const robotId of robotIds) was.set(robotId, singerRoomOf(robotId));
  roomSinger = singerId;
  roomAdded = nextAdded;
  roomBandOut = nextBandOut;
  for (const [robotId, share] of was) if (singerRoomOf(robotId) !== share) moved.add(robotId);
  return moved;
}

// ========================================
// THE GROUP LEVELS (docs/specs/HOW_BUSY.md §1.9, §1.10)
// ========================================

/** A robot's level from its part on a step: `volume`, what its Volume position is read at (BEHIND_VOLUME for a group
 *  behind, else 1), and `share`, the fade's share at the step's end (1 with no fade). */
export interface GroupLevel {
  volume: number;
  share: number;
}

/** What a robot is at with no part, or none kept: its own Volume, no fade. */
const LEVEL_AS_IS: GroupLevel = { volume: 1, share: 1 };

/** The melody steps in a bar, as the clock counts them (beatClock.ts's positionFromTicks). */
const STEPS_PER_BAR = BEATS_PER_MEASURE * 4;

// The group levels: robotId → its level as the step last took it. A robot at 1 and 1 is not kept.
const groupLevels = new Map<string, GroupLevel>();

/** A robot's level as the melody tick last took it (takeGroupLevels): 1 and 1 for a robot with none kept. */
export function groupLevelOf(robotId: string): GroupLevel {
  return groupLevels.get(robotId) ?? LEVEL_AS_IS;
}

/** `part`'s level on step `step` of its bar: the fade's two shares for the bar, read at the step's end. */
function levelOf(part: Part, step: number): GroupLevel {
  const [start, end] = part.fade;
  return { volume: part.behind ? BEHIND_VOLUME : 1, share: start + ((end - start) * step) / STEPS_PER_BAR };
}

/**
 * The group levels for the step (§1.9, §1.10), from the measure's parts: each robot with a part at its level there
 * (levelOf), each robot kept but no longer in a part back at 1 and 1. A function of the parts and the step alone: no
 * clock, so a tempo drag stretches a fade and a jump reads the same level as playing to it.
 *
 * Takes the levels only: it hands back each robot whose level moved, flagged when the write is a fade's first (the
 * first step of a fade's first bar, its start share 0), which the engine writes as a point.
 */
export function takeGroupLevels(at: Pick<MusicPosition, 'step'>, parts: ReadonlyMap<string, Part>): ReadonlyMap<string, boolean> {
  const next = new Map<string, GroupLevel>();
  for (const [robotId, part] of parts) next.set(robotId, levelOf(part, at.step));
  const moved = new Map<string, boolean>();
  for (const robotId of new Set([...groupLevels.keys(), ...next.keys()])) {
    const was = groupLevelOf(robotId);
    const now = next.get(robotId) ?? LEVEL_AS_IS;
    if (was.volume === now.volume && was.share === now.share) continue;
    const part = parts.get(robotId);
    moved.set(robotId, at.step === 1 && part !== undefined && part.fade[0] === 0);
  }
  replaceGroupLevels(next);
  return moved;
}

/** Put every robot at 1 and 1 (`?floor=off`, A17: every robot at its Volume); hands back the robots whose level
 *  moved. */
export function dropGroupLevels(): ReadonlySet<string> {
  const moved = new Set(groupLevels.keys());
  groupLevels.clear();
  return moved;
}

/** Keep `next`, leaving out each robot at 1 and 1. */
function replaceGroupLevels(next: ReadonlyMap<string, GroupLevel>): void {
  groupLevels.clear();
  for (const [robotId, level] of next) {
    if (level.volume !== 1 || level.share !== 1) groupLevels.set(robotId, level);
  }
}

// ========================================
// THE SONG'S SHARE (docs/specs/THE_CATALOGUE.md §1.12, A14, A15)
// ========================================

/** How the song's share moved on a step (takeSongShare): not at all, down, or up (written as a point). */
export type SongShareMove = 'held' | 'fell' | 'rose';

// The song's share of every bus, as the melody tick last took it: one number for the world, not one a robot.
let songShare = 1;

/** The song's share of every bus as the melody tick last took it (takeSongShare): 1 until one is taken. */
export function songShareOf(): number {
  return songShare;
}

/**
 * Take the song's share for the step (THE_CATALOGUE §1.12): the bar's two shares (`songShareOn`'s, at the bar's start
 * and at its end) read at the step's end, `start + (end − start) × step ÷ 16`, as a group's fade is read. A function of
 * the two shares and the step alone: no clock, so a tempo drag stretches the fade and a jump reads what playing to it
 * reads.
 *
 * Takes the share only: it hands back whether it moved, and which way. A rise is the next song's first step after a
 * master fade's break (or a jump), which the engine writes as a point before the step's note.
 */
export function takeSongShare(at: Pick<MusicPosition, 'step'>, share: readonly [number, number]): SongShareMove {
  const [start, end] = share;
  const next = start + ((end - start) * at.step) / STEPS_PER_BAR;
  const was = songShare;
  songShare = next;
  if (next === was) return 'held';
  return next > was ? 'rose' : 'fell';
}

/** Drop every lift, the floor's and the lead's, every group level and the song's share, with the world and the
 *  transport's position (killAll): measure numbers start again, and the new world starts at a share of 1
 *  (THE_CATALOGUE §1.13). The board's band cut (`deepenSingerRoom`) and singer B's lift (`liftAddedAsSinger`) are
 *  kept: they are the page's, not the world's. */
export function clearBusLifts(): void {
  floorLifts.clear();
  seatLifts.clear();
  seatLiftsMeasure = undefined;
  singerLifts.clear();
  singerLiftsMeasure = undefined;
  roomSinger = undefined;
  roomAdded = new Set();
  roomBandOut = 0;
  groupLevels.clear();
  songShare = 1;
}
