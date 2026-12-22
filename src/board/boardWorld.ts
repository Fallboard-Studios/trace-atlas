// ========================================
// IMPORTS
// ========================================
import { subscribeToMeasure } from '../engine/beatClock';
import { startAudioBudget } from '../systems/audioBudgetSystem';
import { bootWorld } from '../systems/worldBoot';
import {
  initializeLocale,
  startLocaleSystems,
  tearDownPausedWorld,
} from '../systems/worldTransition';
import { powerController } from '../systems/powerController';
import { useLocaleStore } from '../stores/localeStore';
import { getActiveLocaleId } from '../utils/localeHelpers';
import { setSongPin } from '../utils/debugParams';
import type { LaidSection, SongPin } from '../types/song';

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

/** The wait from a listen's last bar line to the pause (spec §1.6, ruling 7; a first cut): long enough for the last
 *  releases, and under GAP_SECONDS, so the context is paused inside the break before any next section could start. */
export const BOARD_TAIL_SECONDS = 4;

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
  startAudioBudget();
  bootWorld(getActiveLocaleId());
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
 * (spec §3). The board schedules no note; the pause is its only call into the audio.
 *
 * One listen is built at a time (plan Task 7b): a call made while another is still building waits for it to settle,
 * then runs, so no teardown lands inside another's AudioEngine.start() (whose `initialized` a killAll would clear, and
 * both would start in full). A build that rejects rejects its own caller and leaves the next free. With none under
 * way the build starts at once, inside the press that asked for it, where the first one wakes the audio context.
 */
export function playAt(pin: SongPin, onEnd?: () => void): Promise<LaidSection | undefined> {
  const before = building;
  const run = before ? before.then(() => buildListen(pin, onEnd)) : buildListen(pin, onEnd);
  const settled = run.then(
    () => {},
    () => {}
  );
  building = settled;
  void settled.then(() => {
    if (building === settled) building = null;
  });
  return run;
}

/** One listen's build, steps 1 to 4 of spec §1.6 (playAt). */
async function buildListen(
  pin: SongPin,
  onEnd: (() => void) | undefined
): Promise<LaidSection | undefined> {
  stopListen();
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
  if (section) watchForEnd(section.start + section.bars, onEnd);
  return section;
}

/** The running listen stopped: its pending pause cancelled, its watch on the measure dropped, and the world torn down
 *  (the four systems stopped, `killAll`). playAt calls it first; safe with no listen running. */
export function stopListen(): void {
  dropWatch();
  tearDownPausedWorld();
}

/** The running listen's watch dropped: its measure subscription and any pending pause. */
function dropWatch(): void {
  if (!listen) return;
  listen.unsubscribe();
  if (listen.pause !== null) clearTimeout(listen.pause);
  listen = null;
}

/** Watches the measure for the first one at or past `end`, and there arranges the listen's one pause. A watch already
 *  standing is dropped first: two playAt calls that overlap in powerController.start() both reach here, the second's
 *  stopListen having run while the first had no watch yet, and only the last listen may pause or end. The BeatClock
 *  tells its listeners of a measure when the transport schedules that bar, a lookahead before it is heard, so the
 *  pause lands that lead (about 0.1 s, more under `?latency=`) short of BOARD_TAIL_SECONDS after the heard bar line:
 *  still inside the break. Once the pause is arranged the watch ignores the measures after, and stays subscribed until
 *  the pause runs (outside the BeatClock's dispatch) or dropWatch: the BeatClock tells its listeners by a forEach over
 *  the live list, so an unsubscribe inside it would skip the listener after this one (Task 7's report missed the
 *  break's first measure that way). */
function watchForEnd(end: number, onEnd: (() => void) | undefined): void {
  dropWatch();
  const current = {
    unsubscribe: () => {},
    pause: null as ReturnType<typeof setTimeout> | null,
    ended: false,
  };
  current.unsubscribe = subscribeToMeasure((measure) => {
    if (current.ended || measure < end) return;
    current.ended = true;
    current.pause = setTimeout(() => {
      current.unsubscribe();
      if (listen === current) listen = null;
      powerController.pause();
      onEnd?.();
    }, BOARD_TAIL_SECONDS * 1000);
  });
  listen = current;
}

/** Test seam: back to a page load that has built nothing. Never called by the app. */
export function __resetBoardWorldForTest(): void {
  built = false;
}
