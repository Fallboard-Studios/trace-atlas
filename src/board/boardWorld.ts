// ========================================
// IMPORTS
// ========================================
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

// ========================================
// EXPORTS
// ========================================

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
 */
export async function playAt(pin: SongPin): Promise<LaidSection | undefined> {
  tearDownPausedWorld();
  setSongPin(pin);
  const localeId = getActiveLocaleId();
  const store = useLocaleStore.getState();
  const locale = store.getLocaleById(localeId);
  for (const robot of locale?.robots ?? []) store.removeRobot(localeId, robot.id);
  for (const company of locale?.companies ?? []) store.removeCompany(localeId, company.id);
  initializeLocale(localeId, { startSystems: false });
  await powerController.start();
  startLocaleSystems(localeId);
  return useLocaleStore.getState().getLocaleById(localeId)?.song?.section;
}

/** Test seam: back to a page load that has built nothing. Never called by the app. */
export function __resetBoardWorldForTest(): void {
  built = false;
}
