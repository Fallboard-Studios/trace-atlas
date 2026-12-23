// ========================================
// IMPORTS
// ========================================
import { useEffect, useState } from 'react';
import { buildBoardWorld, firstSectionOf, playAt } from './boardWorld';
import { BOARD_WORDS } from './boardWords';

// ========================================
// HELPERS
// ========================================

/** Song `n`'s first chorus, counted from 1 as `?debug` counts its sections; 1 when the song plays none. */
function firstChorusOf(n: number): number {
  return firstSectionOf(n, 'chorus') ?? 1;
}

/** One console line of the listen's report (spec §7.1, rulings 6 and 8). */
function log(line: string): void {
  console.log(`[board] ${line}`);
}

// ========================================
// COMPONENT
// ========================================

/**
 * The listening board's probe (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2, §1.6; plan Tasks 7 and 7d): builds
 * the world once, and plays one section of a song once from its top under the pin's `once`, with no candidate. The
 * song is 1 by default (the first after the opener) and the section the song's first chorus. The button is disabled
 * while a listen is built, as feedback; playAt itself runs one build at a time (plan Task 7b).
 *
 * The report rulings 6 and 8 are answered from (spec §7.1): playAt's line a measure of the listen (who is out, who the
 * dock and who the Audio Load Budget silences), logged here, and at its end the seconds from the press to the listen's
 * start (playAt's return; its first note sounds a lookahead later). Only boardWorld.ts reads the stores, the engine and
 * the song (spec §4). Task 20 replaces the boxes and the button and keeps the report behind `?debug`.
 */
export function Board() {
  const [song, setSong] = useState(1);
  const [section, setSection] = useState(() => firstChorusOf(1));
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    buildBoardWorld();
  }, []);

  const pickSong = (n: number) => {
    setSong(n);
    setSection(firstChorusOf(n));
  };

  const play = async () => {
    setBuilding(true);
    const pressed = performance.now();
    let wait = 0;
    let laid;
    try {
      laid = await playAt(
        { progressions: {}, song: String(song), section: String(section), once: true },
        () => log(`listen over · the wait from press to the listen's start ${wait.toFixed(2)} s`),
        log
      );
    } finally {
      // A start that rejects (its error reaches the console) leaves Play pressable, not stuck disabled.
      setBuilding(false);
    }
    wait = (performance.now() - pressed) / 1000;
    if (!laid) {
      log(`no section laid · the wait from press to the listen's start ${wait.toFixed(2)} s`);
      return;
    }
    log(
      `playing song ${song}, section ${section}: measures ${laid.start} to ${laid.start + laid.bars - 1}`
    );
  };

  return (
    <main>
      <h1>{BOARD_WORDS.title}</h1>
      <label>
        {BOARD_WORDS.picks.song}{' '}
        <input
          type="number"
          min={0}
          value={song}
          onChange={(e) => pickSong(Math.max(0, Math.floor(Number(e.target.value))))}
        />
      </label>
      <label>
        {BOARD_WORDS.picks.section}{' '}
        <input
          type="number"
          min={1}
          value={section}
          onChange={(e) => setSection(Math.max(1, Math.floor(Number(e.target.value))))}
        />
      </label>
      <button type="button" disabled={building} onClick={() => void play()}>
        {BOARD_WORDS.buttons.play}
      </button>
    </main>
  );
}
