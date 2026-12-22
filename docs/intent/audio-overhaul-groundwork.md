# Intent: Audio overhaul phase 1 — groundwork (roadmap 105)

**Shipped 2026-12-21 as roadmap
[105](../todo/archive/roadmap-archive.md#105-groundwork-a-style-record-cells-in-beats-a-song-started-at-any-place-and-a-length-on-every-chord),
now archived (PRs #711, #712 and #713); the spec and the plan's Checkpoint C are where the build moved from this
file.**

Confirmed via `interview-me` on 2026-12-20 (three questions, then the restate: "yes, write the intent file"), ahead of
a `spec-driven-development` pass. This is phase 1 of [the audio overhaul](audio-overhaul.md), from
[the idea file](../ideas/audio-overhaul/01-groundwork.md); the umbrella intent holds the frame, the order and the rules
every phase keeps, and this file does not repeat them. It is [plan.md](../todo/plan.md) Stage 8 and takes roadmap
number 105 (the umbrella's ruling: a phase takes its number when its interview opens).

Where a line is Claude's and not something Crawford ruled on, it says so. Claims about today's behaviour were read
against the code on `docs/audio-overhaul-intent` (`main` at PR #708 plus docs commits) on 2026-12-20.

## Outcome

The tune maker (`src/engine/tuneMaker.ts`), the rhythm cells (`src/data/tuneTables.ts`), the song start
(`openSong` in `src/engine/songForm.ts`, `generateSongStart` in `src/systems/spawnSystem.ts`) and the chord arithmetic
(`sectionBars`, `chordPlaceIn`, `chordAt`) are reshaped so the listening board, the styles, the song character and
chords of different lengths plug in later without rewriting them. Every world plays exactly the notes it plays today.

## What the code says today (checked 2026-12-20)

**The tune's numbers**

- The tune block of `src/constants/index.ts` is seventeen constants: `TUNE_SLOTS_PER_CHORD` (16), `TUNE_START_ODDS`,
  `TUNE_MOVE_ODDS`, `TUNE_KIND_ODDS`, `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`, `TUNE_VARY_ODDS`,
  `TUNE_WINDOW`, `TUNE_A_HEADROOM`, `TUNE_B_SWAP_ODDS`, `TUNE_OCTAVES`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS`,
  `TUNE_COUNTER_UNDER_MIN`, `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX`.
- `tuneMaker.ts` imports sixteen of them (all but `TUNE_OCTAVES`) as module constants; `writeBody`, `writeIdea`,
  `writeTune`, `tuneCells`, `landingsOf`, `relanded` and `counterOf` take no style argument.
- They are also read outside the maker: `tuneBars.ts` (`TUNE_SLOTS_PER_CHORD`), `songSingers.ts` (`TUNE_OCTAVES`),
  `src/data/bands/singer.ts` (`TUNE_SLOTS_PER_CHORD`, and `TUNE_CELLS` for the shortest note), `tuneSweep.ts`
  (`TUNE_A_HEADROOM`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LEAP_STEPS`, `TUNE_SLOTS_PER_CHORD`) and `tuneSweepReport.ts`
  (the odds it prints the drawn shares against).
- `tuneCells` draws a tune's family evenly over the four families of `TUNE_FORMS` and its cells evenly over the ten of
  `TUNE_CELLS` (less the cells a song's earlier tunes took). Which cells and families may be drawn is not a setting.
- `tunesFor` (`songSingers.ts`) writes a song's verse, chorus and bridge tunes on the stream
  `<world>:song:<place>:tune:<type>`; `tunesOf` remembers them by world, place and each type's written progression.

**The cells**

- A cell is a flat row of note lengths in slots (`TuneCell = readonly number[]`). All ten add to 16, every length is
  2, 4, 6 or 8, every note starts on an even slot, the first on slot 0, and each cell has a note starting on slot 8.
- Three cells (`dotted`, `dotted-long`, `lilt`) hold a 6-slot note that starts on a beat and runs across the next
  beat's start (slot 4 or 12). So a cell written as beats of four slots must allow a note to cross a beat line inside
  its group; only the chord's middle (slot 8) is never crossed.
- Other code assumes the 16 and its halves: the half close is the last `TUNE_HALF_CLOSE_SLOTS` of 16, the landing is
  8 slots, `counterOf` works a half chord at a time (`TUNE_SLOTS_PER_CHORD / 2`), `tuneBars.ts` has
  `QUARTER = TUNE_SLOTS_PER_CHORD / 4` and its own `BAR_STEPS = 16`.

**The song and its character**

- A `Song` (`src/types/song.ts`) is `shapeId`, `sections` and `ending`. Neither it nor `SongSection` carries a
  character or a style.

**Starting a song**

- `openSong(start, env, roster)` lays the section `openingPlace(env)` names: song 0's first section, or under the
  developer's `?pin=` the song its `song:` part names and the section its `section:` part names. So a world can
  already open on any song and section, but only through the pin. `layOut`, which lays any section of any song, is
  private to `songForm.ts`.
- `generateSongStart` (`spawnSystem.ts`) calls `openSong` and works out each robot's start (out or docked, battery,
  its entrance and exit) from the laid section and the forecast. It takes the pin, not a place.
- `openSong` is called from `spawnSystem.ts`, from `tickRobotLifecycle` (`robotSystems.ts`, for a locale with no
  song), from `tuneSweep.ts` and from the tunes harness.

**A chord's length**

- Every chord of a section lasts the section's hold: `holdFor(bpm)` is 1, 2 or 4 bars.
  `sectionBars(chordCount, hold, passes)` is their product; `chordPlaceIn` is
  `floor((measure − start) ÷ hold) mod chords.length`; `chordInSection` and `chordAt` read it.
- `Written` is a key and roles, nothing else. Code counts chords by `chords.length` or `roles.length` in 57 places
  across 12 source files, among them the section maps (`chords.length × passes`), `endingPasses` and the pass choices.
- The tune reads a chord as 16 slots and cuts bars by `slot × hold` against `BAR_STEPS` (`cutInBars`).

**4/4**

- `BEATS_PER_MEASURE = 4` (`src/constants/index.ts`) has 30 mentions across 13 source files. `beatClock.ts` works a
  measure as `BEATS_PER_MEASURE × 4` sixteenths and a step as 1 to 16. `clickTrack.ts` declares its own
  `BEATS_PER_MEASURE = 4` and `SIXTEENTHS_PER_BEAT = 4`.
- **The idea file is wrong on one point:** `generateMelodyForRobot` takes no `subdivisions` argument. It reads the
  constant `DEFAULT_SUBDIVISIONS` (16, `melodyGenerator.ts`); only its inner helpers take one.

**The sweeps and the sheets**

- `npm run sketch:tunes` sweeps 103 worlds (the three presets and the first hundred of the grid), each its opener and
  one setlist, under Classic's bands only, and writes `scripts/sketch/out/tune-sweep.md`. `tuneSweepWorlds` takes the
  bands as an argument. `npm run sketch:chords` writes `chord-sweep.md` under Classic's bands at 100 BPM.
  `npm run sketch:songs` and `sketch:busy` print to the console; the busy run also covers the thirteen other themes.
- `docs/reference/THEME_AND_ASPECT_SHEETS.md` has one table that is a row a theme, "The song bands (roadmap 100)",
  fourteen rows. No sheet or table has a column for a character, a bass rule, a mood or a swell.

## Behavior

**1. A style record (Q1: A)**

- One record type holds the tune's numbers, and one record, Hymn, holds today's values unchanged. It also holds the
  cells and the form families the style may draw: all ten and all four for Hymn.
- The tune maker's functions take a style. Every tune written today is written in Hymn.
- The record holds only what is live. **Not in it:** note palette, shape, repeat literalness, or any other field Hymn
  does not use. Phase 3 adds those when it designs what they mean (Crawford, Q1: "a").

**2. The song's character picks the style (Q1: A)**

- A song carries a character, `hymn` for every song. The character is what picks the style a song's tunes are
  written in, so it is a working wire, not a field waiting for a reader.
- A section may carry a character of its own; absent, it is the song's. This is for the umbrella's ruling that
  "sometimes the bridge pulls a different character". Nothing sets one in this phase.
- Nothing draws a character. No theme key, no stream, no pin.

**3. Cells as beats**

- A cell is written as beats of four slots with a grouping, not a flat row that must add to 16. Today's ten cells
  convert exactly: every note starts on the slot it starts on today and lasts as long.
- A helper gives a meter's strong beats (beats 1 and 3 of four today). "One note starts on slot 8" becomes "a note
  starts on each strong beat".
- **Not in it:** `rest` or `anticipates` flags on a note. No cell sets them; phase 3 adds them with the cells that do.

**4. Start a song at a place**

- A pure function takes the world, a song number and a section, and gives the laid section and each robot's start
  (who is out, who is docked, their entrances and exits). It covers any section of a song, not only its first bar:
  the board opens on a chorus (confirmed in the restate).
- Today's world opening, pinned or not, runs through it and opens exactly where it does today.
- It only works things out. Nothing in this phase moves a running world to another song.

**5. A length on every chord (Q2: A)**

- Every chord of a written progression has a length in holds. Every length is 1.
- The bar arithmetic reads it: a section's bars, and the chord a measure plays (`sectionBars`, `chordPlaceIn`,
  `chordInSection`, `chordAt` and what calls them). It is tested with made-up lengths of 2 and 4.
- The tune does not read it. A chord is still 16 slots to the singer, and a length other than 1 is not sung yet. The
  spec says so plainly. How a long chord is sung (two cells, or one at half speed) is phase 5's, decided by ear on
  the board (Crawford, Q2: "a").

**6. No new 4s and 16s**

- Code written in this phase reads `BEATS_PER_MEASURE` and a steps-per-measure worked out from it.
- The spec lists the existing literal 4s and 16s, file by file, as the map for the meter work. None is changed.

**7. Theme sheet columns**

- `THEME_AND_ASPECT_SHEETS.md` gains one table, a row a theme, with empty columns for character weights, the bass
  rule, the mood and the swell bands, so phases 3 to 6 write their values in the sheet first. One table, as the song
  bands table is, not a new line on each of the fourteen sheets (confirmed in the restate).

**What does not move**

- No draw is added, removed or reordered on any stream.
- A save and a world link hold what they hold today.
- The `?pin=` forms, the `?debug` lines and both sweeps' reports read as they do today.

## How it is proved (Claude's call; Crawford, Q3: "i kind of don't really care that much")

- The four sweeps (`sketch:tunes`, `sketch:chords`, `sketch:songs`, `sketch:busy`) are run on `main` before the first
  task and their output kept. They are run again at the end of each slice. Any difference in what they report about
  the music is a fault, fixed before the work goes on.
- The tune sweep is also run under two or three other themes' bands, since it covers Classic's only. Claude's pick:
  Trench and Polar Low, the slowest and the fastest.
- The existing tune, song form and singer tests pass with their expectations untouched. Only an import may change
  where a constant moved.
- No permanent test pins Hymn's notes. It would be rewritten each time Hymn is tuned on the board.
- Tasks that add behaviour (a style argument, a place argument, lengths of 2 and 4 in the bar arithmetic, the cell
  conversion) get their own tests in the usual way.

## Style / constraint

- The umbrella's rules stand: Melody Logic, seeded and deterministic, a song depends only on the world and its song
  number, parts stay separable, themes only shape generation.
- No dead fields: a field, a flag or a type lands with its first reader (Crawford's standing rule on unused code,
  applied in Q1).
- The tune maker stays pure: no song, no robot, no store, no clock.
- Docs-only items (the sheet table, the spec's list of 4s and 16s) get no test; their proof is a read.

## Out of scope

- Any new style, cell, move, form or character draw: phase 3.
- Palette, shape and repeat-literalness fields; rest and anticipation flags: phase 3.
- A chord length other than 1 being played, and how the tune sings a long chord: phase 5.
- Changing any existing 4 or 16, and any other time signature: the meter work, later.
- The listening board: phase 2.
- Moving a running world to another song or section: the board and, later, the transport.
- Retuning any of Hymn's numbers (the umbrella's open question 12).
- A new theme key, band key or pin part.
- A permanent test that pins Hymn's tunes.

## Open questions (Crawford's; not guessed)

1. **Where the gates sit.** His other phases stop at a listen. This one has nothing to hear. Does he want a
   checkpoint between slices (a sweep result to look at), or one review at the PR?
2. **One PR or several.** Seven items, three of them (the style record, the cells, the chord length) touching the
   same files. Not asked.
3. **The roadmap entry.** plan.md's Stage 8 line still says "No number yet" and roadmap.md has no 105. Not written by
   this interview.

## Known implementation note (not yet spec'd)

All of these are for the spec; the leans are Claude's.

- **Where the style record lives.** The idea file's lean is `src/data/tuneStyles.ts` beside `tuneTables.ts`. The
  seventeen constants then leave `src/constants/index.ts` or stay as the record's source; the spec picks one home,
  not two.
- **Which numbers are a style's and which are every style's.** `TUNE_SLOTS_PER_CHORD`, `TUNE_OCTAVES`,
  `TUNE_COUNTER_UNDER_MIN` and `TUNE_REDRAWS_MAX` look shared (the octaves are the singer's, the counter-melody's
  rule is not the tune's). Lean: they stay out of the record. `TUNE_OCTAVES` touches the umbrella's open question 5
  (does the singer's sound change with the character).
- **Every reader of a tune constant moves with it:** `tuneBars.ts`, `singer.ts`, `tuneSweep.ts` and
  `tuneSweepReport.ts` as well as the maker. The sweep's checks and the report's expected shares must read the style
  the tune was written in.
- **The tunes memo** (`tunesOf`) is keyed on world, place and written progressions. With one style it needs no new
  key; the spec says whether the key takes the character now or in phase 3.
- **Where a section's character sits:** on `SongSection`, or by section type on the song. `tunesFor` writes one tune a
  type from the type's first section, so a bridge's own character has to reach that call.
- **The cell's shape.** It must hold a note that crosses a beat inside a group (the three dotted cells), and the
  spec should try it on paper against a cell phase 3 wants (a rest, an anticipation, a sixteenth run) and a 3-beat
  cell, without shipping either. A cell's beat is a quarter of a chord, not of a bar: at a hold of 2 it is a half
  note.
- **Where a chord's length sits:** on `Written`, which is also a memo key (`keyOf` in `songSingers.ts`), a pin form
  (`verse:A:I-ii7-V-I`) and a printed label. With every length 1 none of those should change; the spec says how an
  absent length reads.
- **The 57 chord counts.** Each `chords.length` or `roles.length` is either a count of chords (unchanged) or a
  stand-in for a section's length in holds (must read the lengths). The spec sorts them. The section maps count
  chords, and phase 5's file says a long chord still counts once there.
- **The start function's seam.** `generateSongStart` runs before the robots exist and names them by roster index;
  `openSong` takes ids. The spec says which of the two the shared function is, and whether `layOut` is exported or
  wrapped.
- **The sweeps' noise.** The harnesses print run times and cost tables that differ run to run; the comparison reads
  the written files and the tallies, not those lines. `sketch:songs` and `sketch:busy` write no file today.
- **`busLifts.ts` and `melodyDevelopment.ts`** were counted for literal 4s and 16s (7 and 12 lines) but not read line
  by line; the spec's list does that.
