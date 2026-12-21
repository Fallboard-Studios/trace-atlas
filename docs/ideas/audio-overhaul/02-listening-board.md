# Idea: Audio overhaul phase 2 — the listening board

**Status: idea, 2026-12-20 ([the overview](00-overview.md)). Next: `interview-me`, spec, tasks.** Dev-only.

## Problem statement

How might Crawford tune melody styles, characters and the room by ear, with each verdict saved as data an agent can
read, instead of describing melodies in words?

## Crawford's decisions (2026-12-20)

- Build the board **before** the styles ("yes and yes").
- The singer's room (cap, lift, dips) gets **retuned after** the overhaul; its numbers go on the board as dials.

## What the code says (verified 2026-12-20)

- `DEV_TUNING` and the pins in `src/engine/songPin.ts` (`pinnedSinger`, `pinnedCast`, `pinnedJoin`) already force a
  singer or casting for a listen. `?pin=` forces progressions.
- The room's numbers: `FULLNESS_AS_WRITTEN` (25, constants), `SUNG_FROM_STEP` (9, `songSingers.ts`),
  `SINGER_MARGIN_DB` (3), `SINGER_ROOM_DIP_DB` (−3), `SINGER_ROOM_DIP_STEP_DB` (1), `LOUDNESS_LIFT_MAX_DB` (12) in
  `src/engine/audioEngine/headroom.ts`.
- Tunes are written per song from the type's first section's written progression (`songTunes`, `sectionTune`).

## Recommended direction

**What Crawford does on it**

1. Pick a world (the current one by default), a section type (the chorus by default) and a style (Hymn until phase 3).
2. The board writes **eight candidates**: the same style with its dials nudged inside ranges, so the eight differ in a
   known way. Each candidate is seeded from the world, the style and its number on the board, so it replays exactly.
3. Play a candidate over the song's chords, with the band and the room working as in a real song (using phase 1's
   "start a song" function to begin at the section). Replay, next, previous.
4. Mark **Keep, Bin or Love**, with an optional note.
5. **Export** downloads a JSON file: per candidate the world, song, section, style, seed, every dial value, the
   verdict and the note. Crawford drops it in the project files or the repo for an agent to read.

**What each candidate shows:** its dial values in plain words, and a strip of each chord's rhythm.

**What an agent does with an export:** compares the dial values kept with those binned, proposes new numbers and ranges,
and the next round of eight centres on them. Two or three rounds per style should settle it.

**How it is built**

- Behind `DEV_TUNING` on its own URL, inside the app, so it uses the real engine, singer and room rules.
- Nothing it does is saved to a world or a link. Picks live in the browser (local storage) until exported.
- **Dials in the first build:** Hymn's own numbers (move odds, kind odds, window, start odds, cell and family choice)
  and the room's numbers. Later phases add their dials (new cells, the bass seat, quotes, development recipe, swells).
- A **character mode** later: play eight songs drawn from one theme, to judge a theme's character weights.

## Key assumptions to validate

- Nudged dials stay inside what the tune maker accepts (the window, the redraw budget).
- A candidate replays identically after a reload.

## Not doing (and why)

- Any user-facing control: the board is dev-only.
- Automatic tuning from verdicts: an agent proposes, Crawford rules.

## Open questions

1. Eight candidates per round, or a different count?
2. Should the export also go straight into the repo (a dev-server endpoint writing `docs/reference/tune-board/`), or
   is a download enough? Claude's lean: a download.
3. Phone use: is the board desk-only? Claude's lean: desk-only, but the room is also checked once on a phone.
