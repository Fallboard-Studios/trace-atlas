// ========================================
// IMPORTS
// ========================================
import { useEffect, useSyncExternalStore } from 'react';

import {
  getDiagnosticsSnapshot,
  startAudioDiagnostics,
  subscribeDiagnostics,
} from '../../engine/audioDiagnostics';
import { getCurrentMeasure, subscribeToMeasure } from '../../engine/beatClock';
import { useAttenuationStyleStore, selectCurrentAttenuationStyle } from '../../stores/attenuationStyleStore';
import { useLocaleStore } from '../../stores/localeStore';
import { getSongPin } from '../../utils/debugParams';
import { currentSongBands } from '../../data/bands/loadingContext';

import { buildHudLines, hudStatus } from './hudLines';
import './AudioDebugHud.css';

// ========================================
// COMPONENT
// ========================================

/**
 * Passive, read-only audio diagnostics overlay for `?debug` (docs/PERFORMANCE.md). It is not
 * interactive — no controls, not focusable, hidden from assistive tech — so it sits outside the
 * Sleeve & Glass shell rather than breaking the "interactive UI lives in ScreenViewport only" rule.
 * Built to diagnose the phone-only scratchy/cutting-out audio (docs/todo/scratchy-audio-phones.md):
 * it shows which failure signature is live — context state, audio-clock rate, UI frames, main-thread
 * lag — and logs when each begins and ends.
 */
export function AudioDebugHud() {
  useEffect(() => startAudioDiagnostics(), []);

  const snapshot = useSyncExternalStore(subscribeDiagnostics, getDiagnosticsSnapshot, getDiagnosticsSnapshot);

  // .coordinates specifically (not the whole locale) — same narrow selection Header.tsx uses, so this
  // doesn't re-render on every unrelated robot write.
  const currentLocaleId = useAttenuationStyleStore((s) => selectCurrentAttenuationStyle(s)?.currentLocaleId);
  const coordinates = useLocaleStore((s) => (currentLocaleId ? s.locales[currentLocaleId]?.coordinates : undefined));
  // The live style's name, and only the name (as narrow as the two above). null, printed "random", only when
  // there is no current style at all (docs/specs/SHORT_WORLD_LINK.md Task 10).
  const styleName = useAttenuationStyleStore((s) => selectCurrentAttenuationStyle(s)?.name ?? null);
  // Where the world is in its setlist (docs/specs/SONG_FORM.md §7.1 A17): the locale's song, which the lifecycle tick
  // writes only when a section begins, and the measure, read from the BeatClock as an external store.
  const song = useLocaleStore((s) => (currentLocaleId ? s.locales[currentLocaleId]?.song : undefined));
  const measure = useSyncExternalStore(subscribeToMeasure, getCurrentMeasure, getCurrentMeasure);
  // Who sits where (docs/specs/COMPANY_MELODY.md A21): the roster the engine's seats read. The whole array, so a robot
  // write re-renders the overlay: a dev overlay, which the diagnostics sampler re-renders every 500 ms anyway.
  const robots = useLocaleStore((s) => (currentLocaleId ? s.locales[currentLocaleId]?.robots : undefined));

  // Derived from the last sample (not performance.now() during render, which would be impure).
  const uptimeMs = Math.max(0, (snapshot.timing.last?.wallMs ?? snapshot.timing.startWallMs) - snapshot.timing.startWallMs);
  // The dev server's `?pin=` (docs/specs/THE_CATALOGUE.md §1.6), read at boot: the song and chord lines read the pinned song.
  const pin = getSongPin();
  // The installed theme's song bands (docs/specs/CHORD_GRAMMAR.md §1.6): the song's dials are read in them, as the
  // engine reads its chords. Read each render; a theme is installed before its world renders.
  const bands = currentSongBands();
  const lines = buildHudLines(snapshot, { seed: styleName, x: coordinates?.x, y: coordinates?.y, song, measure, robots, pin, bands }, uptimeMs);
  const bad = hudStatus(snapshot) === 'bad';

  return (
    <div className={`audio-debug-hud${bad ? ' audio-debug-hud--bad' : ''}`} aria-hidden="true">
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

export default AudioDebugHud;
