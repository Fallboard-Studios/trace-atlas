// ========================================
// IMPORTS
// ========================================
import { useEffect, useRef, useState } from 'react';
import { currentSongBands } from '../data/bands/loadingContext';
import { subscribeToMeasure } from '../engine/beatClock';
import { melodyWorldKey } from '../engine/regenerateMelody';
import { songOf } from '../engine/songForm';
import { useLocaleStore } from '../stores/localeStore';
import { getActiveLocaleId } from '../utils/localeHelpers';
import { isDockMuted } from '../utils/robotAudibility';
import { buildBoardWorld, playAt } from './boardWorld';

// ========================================
// HELPERS
// ========================================

/** Song `n`'s first chorus, counted from 1 as `?debug` counts its sections; 1 when the song plays none. */
function firstChorusOf(n: number): number {
  const index = songOf(
    melodyWorldKey(getActiveLocaleId()),
    n,
    null,
    currentSongBands()
  ).sections.findIndex((s) => s.type === 'chorus');
  return index < 0 ? 1 : index + 1;
}

/** One console line for `measure` (spec §7.1, rulings 6): each robot by its number in the roster, 1 the first, with
 *  its docking, its activity, and `muted` where the dock's silence holds for it (isDockMuted). */
function logMeasure(measure: number): void {
  const robots = useLocaleStore.getState().getLocaleById(getActiveLocaleId())?.robots ?? [];
  const parts = robots.map(
    (robot, i) =>
      `${i + 1} ${robot.docking}/${robot.activity ?? '-'}${isDockMuted(robot.docking, robot.activity) ? ' muted' : ''}`
  );
  console.log(`[board] measure ${measure} · ${parts.join(' · ')}`);
}

// ========================================
// COMPONENT
// ========================================

/**
 * The listening board's probe (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2, §1.6; plan Task 7): builds the
 * world once, and plays one section of a song once from its top under the pin's `once`, with no candidate. The song is
 * 1 by default (the first after the opener) and the section the song's first chorus. A press while a listen is still
 * being built does nothing (the button is disabled), so two teardowns and builds never overlap.
 *
 * The report rulings 6 and 8 are answered from (spec §7.1): a console line a measure of the listen (who is out, who
 * the dock silences), and at its end the seconds from the press to playAt's return. The measure is watched only after
 * playAt returns: its teardown's `killAll` clears the BeatClock's listeners, and the lifecycle's own subscription is
 * made inside it, so each line reads the robots after that measure's step. Task 20 replaces the boxes and the button
 * and keeps the report behind `?debug`.
 */
export function Board() {
  const [song, setSong] = useState(1);
  const [section, setSection] = useState(() => firstChorusOf(1));
  const [building, setBuilding] = useState(false);
  const stopReport = useRef<(() => void) | null>(null);

  useEffect(() => {
    buildBoardWorld();
    return () => {
      stopReport.current?.();
      stopReport.current = null;
    };
  }, []);

  const pickSong = (n: number) => {
    setSong(n);
    setSection(firstChorusOf(n));
  };

  const play = async () => {
    stopReport.current?.();
    stopReport.current = null;
    setBuilding(true);
    const pressed = performance.now();
    let wait = 0;
    let laid;
    try {
      laid = await playAt(
        { progressions: {}, song: String(song), section: String(section), once: true },
        () => {
          stopReport.current?.();
          stopReport.current = null;
          console.log(`[board] listen over · the wait from press to sound ${wait.toFixed(2)} s`);
        }
      );
    } finally {
      // A start that rejects (its error reaches the console) leaves Play pressable, not stuck disabled.
      setBuilding(false);
    }
    wait = (performance.now() - pressed) / 1000;
    if (!laid) {
      console.log(`[board] no section laid · the wait from press to sound ${wait.toFixed(2)} s`);
      return;
    }
    console.log(
      `[board] playing song ${song}, section ${section}: measures ${laid.start} to ${laid.start + laid.bars - 1}`
    );
    stopReport.current = subscribeToMeasure(logMeasure);
  };

  return (
    <main>
      <h1>Listening board</h1>
      <label>
        Song{' '}
        <input
          type="number"
          min={0}
          value={song}
          onChange={(e) => pickSong(Math.max(0, Math.floor(Number(e.target.value))))}
        />
      </label>
      <label>
        Section{' '}
        <input
          type="number"
          min={1}
          value={section}
          onChange={(e) => setSection(Math.max(1, Math.floor(Number(e.target.value))))}
        />
      </label>
      <button type="button" disabled={building} onClick={() => void play()}>
        Play
      </button>
    </main>
  );
}
