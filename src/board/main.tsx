// MUST stay the first import, as in src/main.tsx: it installs the Tone context for `?latency=` before any module
// constructs a Tone node (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2).
import '../engine/audioContextSetup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { boardSearch } from './boardAddress';

// The world is the address's (spec §1.2): with no `seed` the address is given Kryndara's parts here, before the board
// and the stores it imports load and read it. Nothing above reads the world parts.
const search = boardSearch(window.location.search);
if (search !== window.location.search) {
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${search}${window.location.hash}`
  );
}

void import('./Board').then(({ Board }) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Board />
    </StrictMode>
  );
});
