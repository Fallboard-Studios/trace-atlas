// ========================================
// IMPORTS
// ========================================
import { currentSongBands } from '../data/bands/loadingContext';
import { AudioEngine } from '../engine/AudioEngine';
import { deepenSingerRoom, liftAddedAsSinger } from '../engine/audioEngine/busLifts';
import {
  cancelSchedule,
  getTickSeconds,
  positionAt,
  scheduleRepeat,
  subscribeToMeasure,
} from '../engine/beatClock';
import { melodyWorldKey } from '../engine/regenerateMelody';
import { holdFor, songOf, songPlace } from '../engine/songForm';
import { sectionTune, type SectionTune } from '../engine/songSingers';
import type { ThemeId } from '../data/bands/themes';
import { currentWorldIdentity } from '../utils/worldIdentity';
import { startAudioBudget } from '../systems/audioBudgetSystem';
import { bootWorld } from '../systems/worldBoot';
import {
  initializeLocale,
  startLocaleSystems,
  tearDownPausedWorld,
} from '../systems/worldTransition';
import { powerController } from '../systems/powerController';
import { useAudioStore } from '../stores/audioStore';
import { useLocaleStore } from '../stores/localeStore';
import { getActiveLocaleId } from '../utils/localeHelpers';
import { readSongPin, setSongPin } from '../utils/debugParams';
import { isDockMuted, isRobotSounding } from '../utils/robotAudibility';
import { BEATS_PER_MEASURE, DEV_TUNING } from '../constants';
import { DockingState } from '../types/Robot';
import type { LaidSection, SectionType, Song, SongPin } from '../types/song';

// ========================================
// STATE
// ========================================

/** Whether buildBoardWorld has run this page load. */
let built = false;

/** The last playAt's build, settled either way, while it or one before it is still under way; null when none is. */
let building: Promise<void> | null = null;

/** The running listen's watch on the measure, and its pending pause once the section is over; null between listens. */
let listen: { unsubscribe: () => void; pause: ReturnType<typeof setTimeout> | null } | null = null;

// ========================================
// EXPORTS
// ========================================

/** The wait from a listen's last bar line to the pause (spec §1.6, ruling 7; a first cut). The robots sent home are
 *  silent on that line (fadeHome); the wait is for the rooms (reverb, delay), which each robot's sends feed after its
 *  bus, so they ring on past the fade. Under GAP_SECONDS, so the context is paused inside the break before any next
 *  section could start. */
export const BOARD_TAIL_SECONDS = 4;

/** The board's band cut (spec §7.1, ruling 12; Crawford, 2026-12-23: "one of the backing companies is really piercing",
 *  the band 15% quieter, to the ear, on the board only): about −2.34 dB, loudness doubling every 10 dB. Every robot the
 *  singer's room dips sits this much further down while the tune sounds; the app's room is unchanged. */
export const BOARD_BAND_CUT_DB = 10 * Math.log2(0.85);

/**
 * The board's world (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2): the address's, built once a page load. The
 * Audio Load Budget starts first, as src/main.tsx starts it before the first power-on, so a listen plays under the
 * app's caps (Crawford's ruling, 2026-12-21). It is started here and not in src/board/main.tsx because its module
 * imports the stores, which must not load before the address is written; this runs after, from Board's dynamic
 * import. A second call (StrictMode's double mount) does nothing.
 */
export function buildBoardWorld(): void {
  if (built) return;
  built = true;
  deepenSingerRoom(BOARD_BAND_CUT_DB);
  // Singer B lifted as singer A is (spec §7.1, ruling 13): both singers heard over the band.
  liftAddedAsSinger(true);
  startAudioBudget();
  bootWorld(getActiveLocaleId());
}

/** The number, counted from 1 as `?debug` counts sections, of song `song`'s first section of `type` in the world's
 *  song under the installed theme's bands; undefined when the song plays none (spec §1.2; plan Task 7d). Unpinned: a
 *  pin's `once` and candidate change no section's place. */
export function firstSectionOf(song: number, type: SectionType): number | undefined {
  const sections = songOf(
    melodyWorldKey(getActiveLocaleId()),
    song,
    null,
    currentSongBands()
  ).sections;
  const index = sections.findIndex((section) => section.type === type);
  return index < 0 ? undefined : index + 1;
}

/**
 * A listen's start (spec §1.6, steps 1 to 4): the running listen torn down (its four systems stopped, the transport
 * rewound by `killAll`); the pin set; the active locale's robots and companies removed and built again under the pin
 * by initializeLocale, so the pinned section opens on the locale's first measure with its band already out, as a
 * pinned world opens; then the audio and the locale's systems, powerController.coldStart's two halves without the off
 * screen's fade, the power flag or the heard-a-world flag. The robots go before the build: their ids are a function
 * of the plot, so the new roster reuses them, and a removal after would release the new robots' voices
 * (worldTransition's retransmitCoordsOnly). Returns the section laid, so a caller knows its bars.
 *
 * The listen ends on its own (spec §1.6, ruling 7): on the first measure at or past the section's end (`start + bars`,
 * the break's first bar), one pause is arranged BOARD_TAIL_SECONDS on, and `onEnd` runs with it. The pause is the
 * app's power as a pause, powerController.pause() (plan Task 7c): the work loop's clock, the world's timelines and the
 * context freeze together and the world reads `paused`, so the next listen's teardown replaces a paused world, the
 * case tearDownPausedWorld is for (the power flag it clears is already off on the board). The wait is a plain
 * timeout: AudioEngine exposes no transport scheduleOnce, and the music has ended, so this is not musical timing
 * (spec §3). The board schedules no note: past a listen's start and teardown, its calls into the audio are the pause
 * and the fade home (fadeHome), which its own '16n' tick writes, started with the watch and cancelled with it.
 *
 * One listen is built at a time (plan Task 7b): a call made while another is still building waits for it to settle,
 * then runs, so no teardown lands inside another's AudioEngine.start() (whose `initialized` a killAll would clear, and
 * both would start in full). A build that rejects rejects its own caller and leaves the next free. With none under
 * way the build starts at once, inside the press that asked for it, where the first one wakes the audio context.
 *
 * `report`, when given, is handed one line a measure of the listen (reportLine), from the measure the section opens on
 * to the pause; rulings 6 and 8 are answered from it (spec §5.2; plan Task 7d). It is told each measure after that
 * measure's lifecycle step, and its subscription goes with the watch's.
 */
export function playAt(
  pin: SongPin,
  onEnd?: () => void,
  report?: (line: string) => void
): Promise<LaidSection | undefined> {
  const before = building;
  const run = before
    ? before.then(() => buildListen(pin, onEnd, report))
    : buildListen(pin, onEnd, report);
  // Cleared as the build settles, inside the same reaction, so a caller resuming from this build's promise already
  // reads no build under way (stopListen then stops at once).
  const clear = () => {
    if (building === settled) building = null;
  };
  const settled: Promise<void> = run.then(clear, clear);
  building = settled;
  return run;
}

/** One listen's build, steps 1 to 4 of spec §1.6 (playAt). */
async function buildListen(
  pin: SongPin,
  onEnd: (() => void) | undefined,
  report: ((line: string) => void) | undefined
): Promise<LaidSection | undefined> {
  stopNow();
  setSongPin(pin);
  const localeId = getActiveLocaleId();
  const store = useLocaleStore.getState();
  const locale = store.getLocaleById(localeId);
  for (const robot of locale?.robots ?? []) store.removeRobot(localeId, robot.id);
  for (const company of locale?.companies ?? []) store.removeCompany(localeId, company.id);
  initializeLocale(localeId, { startSystems: false });
  await powerController.start();
  startLocaleSystems(localeId);
  const section = useLocaleStore.getState().getLocaleById(localeId)?.song?.section;
  if (section) watchForEnd(section.start + section.bars, onEnd, report);
  return section;
}

/** The running listen stopped: its pending pause cancelled, its watch on the measure dropped, and the world torn down
 *  (the four systems stopped, `killAll`). Made while builds are queued, it waits for the last of them to settle, so no
 *  teardown lands inside an AudioEngine.start() (plan Task 7g, as playAt's queue, Task 7b); with none under way it
 *  stops before it returns. Resolves once stopped. Safe with no listen running. */
export function stopListen(): Promise<void> {
  if (building) return building.then(stopNow);
  stopNow();
  return Promise.resolve();
}

/** stopListen's body, at once: a build's own first step (buildListen), which the queue already orders. */
function stopNow(): void {
  dropWatch();
  tearDownPausedWorld();
}

/**
 * One line of the listen's report for `measure` (spec §5.2, ruling 6; plan Task 7d): each robot of the active locale by
 * its number in the roster, 1 the first, with its `docking/activity`, then `muted` where the dock's silence holds for it
 * (isDockMuted), or else `faded` where a station fade is recorded for it (fadeHome's, or the app's system's), or else
 * `standing by` where the Audio Load Budget leaves it out of its sounding set (isRobotSounding: an empty set leaves
 * nobody out). Each is a robot the listener does not hear, and the line names the first that holds. The budget never
 * counts a robot the dock silences, so `standing by` names only one the dock lets through, and a docked robot does not
 * read as the budget's (the review of plan Task 7d); a faded robot reads as the fade's, the silence the board wrote
 * (plan Task 7e). The board sets no audioMode, so mute and solo are not read.
 */
function reportLine(measure: number): string {
  const robots = useLocaleStore.getState().getLocaleById(getActiveLocaleId())?.robots ?? [];
  const sounding = useAudioStore.getState().soundingRobotIds;
  const parts = robots.map((robot, i) => {
    const mark = isDockMuted(robot.docking, robot.activity)
      ? ' muted'
      : AudioEngine.hasStationFade(robot.id)
        ? ' faded'
        : isRobotSounding(sounding, robot.id)
          ? ''
          : ' standing by';
    return `${i + 1} ${robot.docking}/${robot.activity ?? '-'}${mark}`;
  });
  return [`measure ${measure}`, ...parts].join(' · ');
}

/** The sixteenths in a bar: the last is the one the fade home runs over. */
const STEPS_PER_BAR = BEATS_PER_MEASURE * 4;

/**
 * The fade home (spec §1.6, §7.1 Q6; plan Tasks 7e and 7f), the listen's '16n' tick: each robot of the active locale
 * sent home (`Recalled`, with a hold), with no station fade recorded, is faded over one tick on its hold's last
 * sixteenth, to the bar line after its exit, which the song form sets. The bar plays at full volume, as the app plays
 * it; only what would ring past the line is cut (Crawford's ruling, 2026-12-22: "short, at the bar line"). A robot
 * first seen past that sixteenth, still Recalled on its hold's measure or later, is faded at once over one tick: a
 * guard, since a recall lands on a measure tick a bar before its hold at the least, so this tick sees the last
 * sixteenth first. With no scene nobody reaches 'entering', so the station fade system, which waits for it, fades
 * nobody here, and the body's trip plays no part.
 * The fade stays until the robot's next `Active` landing cancels it, as in the app. The station fade system runs beside
 * this tick, and the recorded-fade guard means a robot that does reach 'entering' is faded once; faded here first, it is
 * skipped by that system, whose entry arc then never runs, which would leave a scene's robot at its port (silent) but
 * touches nothing here, as the board mounts no scene (the review of plan Task 7e). A transport callback,
 * so it may call the engine (Strict Separation); no solo is read, as the board sets no audioMode.
 */
function fadeHome(time: number): void {
  const at = positionAt(time);
  const tick = getTickSeconds(time);
  if (!at || tick === undefined) return;
  const robots = useLocaleStore.getState().getLocaleById(getActiveLocaleId())?.robots ?? [];
  for (const robot of robots) {
    const hold = robot.dockingHoldUntilMeasure;
    if (robot.docking !== DockingState.Recalled || hold === undefined) continue;
    const due = at.measure >= hold || (at.measure === hold - 1 && at.step === STEPS_PER_BAR);
    if (!due || AudioEngine.hasStationFade(robot.id)) continue;
    AudioEngine.scheduleStationFade(robot.id, time, tick);
  }
}

/** The running listen's watch dropped: its measure subscriptions, its fade tick and any pending pause. */
function dropWatch(): void {
  if (!listen) return;
  listen.unsubscribe();
  if (listen.pause !== null) clearTimeout(listen.pause);
  listen = null;
}

/** Watches the measure for the first one at or past `end`, and there arranges the listen's one pause. No watch stands
 *  here: builds run one at a time (playAt's queue), each opening with its stop. The BeatClock tells its listeners of
 *  a measure when the transport schedules that bar, a lookahead before it is heard, so the pause lands that lead (about 0.1 s, more under `?latency=`) short of BOARD_TAIL_SECONDS after the heard bar line:
 *  still inside the break. Once the pause is arranged the watch ignores the measures after, and stays subscribed until
 *  the pause runs (outside the BeatClock's dispatch) or dropWatch: the BeatClock tells its listeners by a forEach over
 *  the live list, so an unsubscribe inside it would skip the listener after this one (Task 7's report missed the
 *  break's first measure that way). The report, when given, is subscribed after the watch and goes with it, and so does
 *  the fade tick (fadeHome), asked for here, after startLocaleSystems, and cancelled by the same unsubscribe. */
function watchForEnd(
  end: number,
  onEnd: (() => void) | undefined,
  report: ((line: string) => void) | undefined
): void {
  const current = {
    unsubscribe: () => {},
    pause: null as ReturnType<typeof setTimeout> | null,
    ended: false,
  };
  const subscriptions = [
    subscribeToMeasure((measure) => {
      if (current.ended || measure < end) return;
      current.ended = true;
      current.pause = setTimeout(() => {
        current.unsubscribe();
        if (listen === current) listen = null;
        powerController.pause();
        onEnd?.();
      }, BOARD_TAIL_SECONDS * 1000);
    }),
  ];
  if (report) subscriptions.push(subscribeToMeasure((measure) => report(reportLine(measure))));
  const fadeTick = scheduleRepeat('16n', fadeHome);
  current.unsubscribe = () => {
    for (const unsubscribe of subscriptions) unsubscribe();
    cancelSchedule(fadeTick);
  };
  listen = current;
}

// ========================================
// THE BOARD'S WORLD, AS THE PAGE READS IT (spec §1.7, §4; plan Task 20)
// ========================================

/** The world a listen is heard in (§1.7): its seed (the Attenuation Style's name), its coordinates, its theme, and its
 *  key, the one its songs are drawn on (melodyWorldKey of the active locale, `x:y`). */
export interface BoardIdentity {
  readonly seed: string;
  readonly x: number;
  readonly y: number;
  readonly theme: ThemeId;
  readonly worldKey: string;
}

/** Everything the board's page asks of its world (spec §4): only this module reads the stores, the engine and the
 *  song, so Board takes one of these, BOARD_WORLD by default and a fake in a test. */
export interface BoardWorld {
  /** buildBoardWorld. */
  readonly build: () => void;
  /** The address's world (BoardIdentity). */
  readonly identity: () => BoardIdentity;
  /** The address pin's `cast` and `join`, as typed, carried on every pin the board plays (spec §7.1, ruling 14). */
  readonly castJoin: () => Pick<SongPin, 'cast' | 'join'>;
  /** Bars a chord holds at the world's tempo, as a section is laid (songForm's holdFor). */
  readonly hold: () => 1 | 2 | 4;
  /** Song `song`'s place in the world's setlist (songPlace). */
  readonly songPlace: (song: number) => number;
  /** Song `song` under `pin`, in the installed theme's song bands (songOf). */
  readonly songOf: (song: number, pin: SongPin) => Song;
  /** What section `index` (from 0) of `sung`, song `song` of the world, sings (sectionTune at the song's place). */
  readonly sectionTune: (song: number, sung: Song, index: number) => SectionTune | undefined;
  /** firstSectionOf. */
  readonly firstSectionOf: typeof firstSectionOf;
  /** playAt. */
  readonly playAt: typeof playAt;
  /** stopListen: called by Board when a pick changes under a listen (plan Task 21b). */
  readonly stopListen: typeof stopListen;
}

/** The address's world: the loaded identity (worldIdentity's), its key the one the board's songs are read on
 *  (melodyWorldKey of the active locale, as BOARD_WORLD's songOf reads it), so a candidate's stream and the song's
 *  can never part (plan Task 21d). A board always has a world: the stores roll one at module load, and the address
 *  names it. */
function identity(): BoardIdentity {
  const loaded = currentWorldIdentity();
  if (!loaded) throw new Error('the board has no world loaded');
  const { x, y } = loaded.coordinates;
  return {
    seed: loaded.attenuationStyleName,
    x,
    y,
    theme: loaded.theme,
    worldKey: melodyWorldKey(getActiveLocaleId()),
  };
}

/** A pin's `cast` and `join` as typed, each only where the pin has it, and nothing else of it; none for no pin (spec
 *  §7.1, ruling 14; plan Task 21j). */
export function castJoinOf(pin: SongPin | null): Pick<SongPin, 'cast' | 'join'> {
  return {
    ...(pin?.cast !== undefined && { cast: pin.cast }),
    ...(pin?.join !== undefined && { join: pin.join }),
  };
}

/** The board's world (BoardWorld): this module's functions, the song read at the address's key in the installed
 *  theme's bands. */
export const BOARD_WORLD: BoardWorld = {
  build: buildBoardWorld,
  identity,
  castJoin: () => castJoinOf(readSongPin(window.location.search, DEV_TUNING)),
  hold: () => holdFor(useAudioStore.getState().bpm),
  songPlace: (song) => songPlace(melodyWorldKey(getActiveLocaleId()), song),
  songOf: (song, pin) => songOf(melodyWorldKey(getActiveLocaleId()), song, pin, currentSongBands()),
  sectionTune: (song, sung, index) => {
    const worldKey = melodyWorldKey(getActiveLocaleId());
    return sectionTune(worldKey, songPlace(worldKey, song), sung, index);
  },
  firstSectionOf,
  playAt,
  stopListen,
};

/** Test seam: back to a page load that has built nothing, queued no build, cut no band and lifted no singer B, so a
 *  test that fails with a start held leaves no queue for the next to wait on. Never called by the app. */
export function __resetBoardWorldForTest(): void {
  built = false;
  building = null;
  deepenSingerRoom(0, true);
  liftAddedAsSinger(false, true);
}
