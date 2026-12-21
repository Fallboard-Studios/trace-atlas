# Idea: Audio overhaul phase 1 — groundwork (no change in sound)

**Status: idea, 2026-12-20, from the audio overhaul thread ([the overview](00-overview.md)). Next: `interview-me`,
then a spec and a task plan.** Every seed must sound exactly as it does today when this phase merges.

## Problem statement

How might we reshape the tune maker, the rhythm cells, song start-up and the theme sheets so that styles, characters,
meters, a transport and an export can be added later without rewriting them, while changing nothing a listener hears?

## Crawford's decisions (2026-12-20)

- Styles are built from dials; today's tune is kept as the style **Hymn** (overview).
- Time signatures X/4 (X from 3 to 16) come later; the styles should be written so they don't add to the 4/4
  assumption.
- Transport and export come later; the design must leave room for them.

## What the code says (verified 2026-12-20, `main` at #707)

- The tune's numbers are the tune block of `src/constants/index.ts` (`TUNE_START_ODDS`, `TUNE_KIND_ODDS`,
  `TUNE_MOVE_ODDS`, `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`, `TUNE_VARY_ODDS`, `TUNE_WINDOW`,
  `TUNE_A_HEADROOM`, `TUNE_B_SWAP_ODDS`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS`, `TUNE_SPAN_MIN`, …), read by
  `writeBody`, `writeIdea`, `writeTune` in `src/engine/tuneMaker.ts`. The sheet is `docs/reference/TUNE_SHEET.md`.
- `TUNE_CELLS` and `TUNE_FORMS` live in `src/data/tuneTables.ts`. Every cell is a row of lengths (2, 4, 6, 8 slots)
  adding up to `TUNE_SLOTS_PER_CHORD` (16), starting on slot 0, with one note starting on slot 8.
- 4/4 is wired in widely: `BEATS_PER_MEASURE = 4` (`src/constants/index.ts`) is read in about 30 places; the step tick
  counts 1 to 16; `clickTrack.ts` and `busLifts.ts` keep their own 4s and 16s; `tuneBars.ts` and
  `melodyDevelopment.ts` cut at 16 sixteenths. `generateMelodyForRobot` already takes a `subdivisions` argument.
- A song is drawn at its setlist place (`songOf`, `songPlace`); development paths key on it (`groupPath`).
- The theme sheets are `docs/reference/THEME_AND_ASPECT_SHEETS.md`; themes are `src/data/bands/themes.ts`, song keys
  `SONG_PICK_KEYS` / `SONG_RANGE_KEYS` in `src/data/bands/bandKeys.ts`.

## Recommended direction

1. **A `TuneStyle` record.** Move the tune block's numbers into one record type; `TUNE_STYLES.hymn` holds today's values
   byte for byte. `writeBody` / `writeIdea` / `writeTune` take a style (Hymn by default). Leave fields for what later
   styles need and Hymn doesn't use: note palette (`'step' | 'pentatonic' | 'chordTones' | 'blue'`), shape, repeat
   literalness, allowed cells and allowed families. The sweep proves no tune moved.
2. **Meter-ready cells.** Represent a cell as beats of four slots with a grouping, plus per-note flags (`rest`,
   `anticipates`), instead of a flat row that must add to 16. A helper gives a meter's strong beats (4/4 = beats 1 and
   3 today; the "one note starts on slot 8" rule becomes "a note starts on each strong beat"). Today's ten cells
   convert exactly.
3. **No new 4s and 16s.** New code reads `BEATS_PER_MEASURE` and a steps-per-measure derived from it. Existing literal
   4s and 16s are listed (not changed) in the spec, as the map for the meter work later.
4. **"Start a song from its first bar"** as a pure, shared function (world, song number → laid first section and the
   state the engine needs), used first by the board (phase 2) and later by the transport.
5. **A song character slot.** A `SongCharacter` type with only `hymn`, drawn nowhere yet; `songOf` carries
   `character: 'hymn'` so later phases add a draw, not a new field.
6. **A length on every chord.** Today every chord of a section shares the section's hold (`holdFor(bpm)`), and
   `sectionBars` is chords × hold × passes; the tune reads a chord as 16 slots (`TUNE_SLOTS_PER_CHORD`), cut into bars
   by `floor(s × hold ÷ 16)` (`tuneBars.ts`). Give each chord in a written progression a length (1 for every chord
   today, in units of the hold) and make `sectionBars`, `chordInSection` / `chordPlaceIn` / `chordAt`, the tune's slot
   count and its bar cutter read it. With every length 1 nothing moves; phase 5 draws other lengths.
7. **Theme sheet columns.** Add empty columns to the theme sheets for character weights, bass rule, mood and swell
   bands, so phases 3 to 6 fill them in the sheet first.

## Key assumptions to validate

- The tune sweep (`npm run sketch:tunes`) and the chord sweep print byte-identical output before and after.
- Converting the cells does not change any slot a note starts on.

## Not doing (and why)

- Any new style, cell or move: phase 3.
- Changing a 4 or 16 that exists: the meter work, later, as its own clock item.
- The board UI: phase 2.

## Open questions

1. Where the style record lives: `src/data/tuneStyles.ts` beside `tuneTables.ts` (Claude's lean) or in constants.
2. Should the character type and the `songOf` field land here, or with the first draw in phase 3? Claude's lean: here,
   so phase 3 changes one place.
