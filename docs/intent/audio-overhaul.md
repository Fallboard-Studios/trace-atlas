# Intent: The audio overhaul — song characters, a bass seat, a band that answers, and songs that never repeat

Confirmed via `interview-me` on 2026-12-20 (four questions, then the restate: "yes, write the intent file"). This is
the **umbrella** intent for [the overview](../ideas/audio-overhaul/00-overview.md) only. It fixes the decisions, the
scope, the order, the shared rules and the closing listen. Nothing is specced or built from this file: each phase file
(`01-…` to `07-…` in [docs/ideas/audio-overhaul/](../ideas/audio-overhaul/)) gets its own `interview-me`, its own
intent file, a spec and a task plan, and points back here for the frame.

Where a line is Claude's and not something Crawford ruled on, it says so. Claims about today's behaviour were read
against `main` at PR #708 on 2026-12-20; the last section says which of the phase files' claims were not checked here.

## Outcome

A world's songs sound like they have character. Each song draws one **song character** (one of eight tune styles,
today's tune kept as the style Hymn) that leans its tune, its chords, its band's development and its swells, weighted
by the world's theme. Every song has a bass that is reliably there, a band that sometimes quotes the tune and answers
the singer, minor-centred songs and chords of different lengths; a world plays songs that never repeat, with the
world's theme (the opener's figure) returning in other songs. Crawford tunes the numbers by ear on a dev-only listening
board, and the listener steers characters through an aspect on Connect.

## Why now

- The pitch walk (roadmap 104) merged on 2026-12-20, and the singer's tune "is a little boring" (Crawford): the pitch
  walk polished the one style the tune maker knows.
- Bass is "often missing completely" (Crawford).
- The band's development "is barely noticeable" (Crawford).
- Themes set sound, tempo and intensity but no musical character.
- Phases 3 to 7 change what a seed plays, so they land before the three preset links.

## What the code says today (checked 2026-12-20)

- **One kind of rhythm.** `TUNE_CELLS` (`src/data/tuneTables.ts`) is ten cells, each a row of lengths of 2, 4, 6 or 8
  slots adding to `TUNE_SLOTS_PER_CHORD` (16), three to six notes a chord, the first on slot 0, one note starting on
  slot 8 so none crosses the chord's middle. No cell holds a rest. **The overview's "never syncopates" is a little too
  strong:** `dotted`, `dotted-long` and `lilt` start a note on slot 6, an off-beat eighth. What is true is that no note
  starts on an odd slot (a sixteenth off-beat) and none anticipates a chord change.
- **Four form families.** `TUNE_FORMS`: sentence, answer, middle, halves.
- **One window.** `TUNE_WINDOW` is `{ behind: 4, ahead: 15 }`, nineteen semitones.
- **The tune's numbers** are the tune block of `src/constants/index.ts` (`TUNE_START_ODDS`, `TUNE_MOVE_ODDS`,
  `TUNE_KIND_ODDS`, `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`, `TUNE_VARY_ODDS`, `TUNE_A_HEADROOM`,
  `TUNE_B_SWAP_ODDS`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS`, `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX`), read by
  `writeBody`, `writeIdea` and `writeTune` in `src/engine/tuneMaker.ts`.
- **The setlist repeats.** `setlistOf` (`src/engine/songForm.ts`) draws 3 or 4 slots (`SETLIST_MIN`, `SETLIST_MAX`);
  `songOf` plays song 0, the opener, once and then the slots round and round (`(songIndex − 1) % slots`). `songPlace`
  gives a song the same place each time it comes round, and the map, the type rolls, the casting and the groups' paths
  are keyed on that place.
- **The room caps the group in front.** On a sung bar `partsAt` (`src/engine/sectionGroups.ts`) gives every robot of
  the group in front the smaller of its own fullness and `FULLNESS_AS_WRITTEN` (25). A bar is sung when the tune is
  still sounding at or after its ninth sixteenth (`SUNG_FROM_STEP`, `isSungBar` in `src/engine/songSingers.ts`). The
  room's levels are `SINGER_MARGIN_DB` (3), `SINGER_ROOM_DIP_DB` (−3), `SINGER_ROOM_DIP_STEP_DB` (1) and
  `LOUDNESS_LIFT_MAX_DB` (12) in `src/engine/audioEngine/headroom.ts`.
- **Themes reach a song through three keys only:** `song.direction` (`SONG_PICK_KEYS`), `song.low` and `song.high`
  (`SONG_RANGE_KEYS`) in `src/data/bands/bandKeys.ts`. No band key names a swell setting.
- **Fourteen themes** (`THEME_IDS` in `src/data/bands/themes.ts`): classic, float, anchor, shatter, undertow, trench,
  tidepool, floe, thicket, wreck, openWater, ventField, beacon, polarLow.
- **Bass by weight, not by rule.** Classic weighs the five octave registers evenly (`robot.octaveRegister` in
  `classic.ts`); one theme weighs bass and low 0 and one weighs only bass and low (`themes.ts`).
- **Three freelancers in ten never get busier under Classic:** `robot.journeyMaxIntensity` is
  `{ min: 1, max: 16, lit: 0.7 }`.
- **Six aspect families, all robot-side** (`ASPECT_FAMILY_IDS` in `src/data/bands/aspects.ts`): melody, envelope,
  distance, voice, motion, performance. The Melody family already has `hypnotic` and `chanting`.
- **4/4 is a constant read widely:** `BEATS_PER_MEASURE = 4`, about 30 mentions across 13 source files.
- **The break** is `GAP_SECONDS` (5), `GAP_BARS_MIN` (2).
- **[plan.md](../todo/plan.md)** carries the overhaul as Stages 8 to 15, ahead of the line on the Deck (now Stage 16),
  put in on 2026-12-20 after this interview. The plan's rule that no number is opened for a new idea until launch was
  struck by Crawford the same day ("it wasn't realistic").

## Behavior

### Scope and order (Crawford, in the interview)

- **All seven phases are built before launch, one at a time** (Q1: "We're going to tackle this whole thing now (piece
  by piece)"). Each phase has its own interview, intent, spec and plan.
- **All eight styles are in, in two rounds** (Q2: "A, all eight in two rounds"). Hook, Groove and Drift come first, in
  phase 3, to prove the dials on the board. Fanfare, Chant, Cascade and Folk lilt follow as a phase of their own,
  before phase 5's theme leans are settled. That second round has no idea file yet.
- **Everything in the phase 6 file is in** (Q3: "B"), split into several specs: the endless setlist and the world's
  theme; tempo per song and the settings by character and theme; expression; swells. That includes the items that were
  Claude's ideas in the file (tempo nudged per song, delay time and Humanize by character, song length and key
  relations between songs, LFOs locked to phrases, width and pedals by section, the light pump for Hook, dynamics, a
  groove per character, articulation).
- **The audio overhaul goes before the UI overhaul,** except UI Phase A (structure and the Advanced switch), which can
  run alongside and must be in before phase 7.

### The phases

| # | Idea file | What it delivers | Changes the sound? |
|---|---|---|---|
| 1 | `01-groundwork.md` | A `TuneStyle` record holding Hymn's numbers unchanged, meter-ready cells, a shared "start a song" function, a length on every chord, theme-sheet columns | No |
| 2 | `02-listening-board.md` | The dev-only board: candidates, Keep / Bin / Love, an export; dials for Hymn and the room | No (dev only) |
| 3 | `03-tune-styles.md` | New cells and moves; Hook, Groove, Drift; the song character draw by theme; the pin | Yes |
| 3b | (no file yet) | Fanfare, Chant, Cascade, Folk lilt | Yes |
| 4 | `04-band.md` | The bass seat and the voice budget; the band quoting the tune; development that is heard; the room retuned last | Yes |
| 5 | `05-harmony-and-mood.md` | Chord leans per character; chords of different lengths; minor-centred songs | Yes |
| 6 | `06-song-level.md` | The endless setlist; the world's theme in other songs; tempo per song; settings, expression and swells by character and theme | Yes |
| 7 | `07-song-aspect.md` | The Song aspect on Connect's Fine-tune | Yes (the listener's choice) |

Where 3b sits against phase 4 is not ruled (see the open questions); it is before phase 5's leans are settled.

### Crawford's decisions carried from the overview (2026-12-20)

- Styles are built from shared dials; today's tune is kept as one style, Hymn.
- The listening board is built before the styles, so his ear tunes the numbers.
- One song character per song leans the tune, the chords, the band's development and the swells. **Sometimes the
  bridge pulls a different character** (Crawford, 2026-12-20, after the interview: "per song, and sometimes the bridge
  pulls a different character"). Not per world, and not per section as a rule: the bridge is the one exception.
- The listener chooses characters through an aspect on Connect, not an in-world control.
- Bass must be represented reliably.
- The band sometimes quotes the tune, or parts of it.
- The band may share the singer's octave: no register rule.
- No limit on how many songs a world plays: no repeating setlist.
- The world's theme (the opener's figure) finds its way into other songs now and then.
- Minor chords and minor-centred songs are welcome.
- All fourteen themes are kept; the new attributes should pull the overlapping ones apart.
- The singer's ducking and cap are retuned after the rest.
- Swells (FX Rate, Length, Depth) are part of this, and themes shape them.
- Chords of different lengths are welcome (phase 5, groundwork in phase 1).

### How it closes (Q4: "a")

- **Each phase that changes the sound ends at Crawford's listen on the board.**
- **The overhaul closes on his listen in real worlds, off the board:** the three presets (Kryndara 12, 68; Vessport
  Null −84, 131; Halcyon Drift 143, −57) and a handful of themes. He checks that:
  1. the tunes are no longer "a little boring", and he can tell the characters apart without being told which plays;
  2. a bass is heard in every section that has anyone out, including on a phone;
  3. he can hear the band develop and answer the singer;
  4. two slow themes (Float and Trench, say) differ in music, not only in timbre;
  5. a world left running does not bring a song round again.
- The measurements (changes per section, bass presence, per-style sweep checks) stay with the phases that name them;
  they are not the closing bar.

## Style / constraint

Every phase keeps these (the overview's "Rules every phase keeps"):

- **Melody Logic holds:** a note is a slot of its chord, never a pitch string; letters are worked out, never stored.
- **Seeded and deterministic:** the same world and song number play the same thing. Nothing keeps a running count. A
  new draw goes on its own stream, so it shifts no existing draw unless the spec says so.
- **A song depends only on the world and its song number** (and the loading identity), never on what played before, so
  a transport can jump to any song and an export renders the same song.
- **Parts stay separable:** the singer, the bass seat and any quote each stay one robot's notes.
- **No new code that assumes four beats or sixteen steps:** read `BEATS_PER_MEASURE`, and write new rhythm as beat
  groups.
- **Themes only shape generation:** new theme keys set loading bands; no slider range or edit is clamped.
- **Phase 1 changes nothing a listener hears.** From phase 3 on every seed's music may change (pre-v1: no "keep the
  existing sound" clause).
- **An untouched world** still saves and links as it does today, apart from what a phase deliberately changes.
- **The architecture rules in CLAUDE.md stand:** scheduling through AudioEngine and the BeatClock, no synths in
  components, serialisable state. The bass seat is a robot holding a seat, not a new voice.

## Out of scope

- **Other time signatures (X/4, X from 3 to 16) and slowdowns at endings:** one clock item of their own, later. Wanted,
  not built here; the overhaul only avoids adding to the 4/4 assumption.
- **Transport (play, pause, previous, next) and export:** later. Room is left for them; neither is built.
- **Free rubato.**
- **Altered chords:** the chord grammar's rule stands.
- **A register rule keeping the band out of the singer's octave.**
- **A new voice for the bass.**
- **An in-world control for characters,** and any user-facing form of the board.
- **Automatic tuning from the board's verdicts:** an agent proposes, Crawford rules.
- **Cutting any of the fourteen themes.**
- **The UI overhaul's Phases B to E.**

## Open questions (Crawford's; not guessed)

1. **plan.md and the numbers. Answered 2026-12-20:** next, ahead of the Deck line, one roadmap number a phase. The
   eight phases are plan.md Stages 8 to 15; each takes its number when its interview opens, the groundwork first
   (the next free number is 105).
2. **Where 3b sits:** straight after phase 3, or after phase 4's band work.
3. **Are the eight the right eight?** Which are missing, which cut (the overview's question 1). Q2 settled that eight
   are built, not that these are the eight.
4. **Names.** "Chant" clashes with the Melody aspect's `chanting`; the character names, and the aspect family's name,
   need a pass.
5. **Does the singer's sound change with the character** (a shorter envelope for Hook, more glide for Drift)? Claude's
   lean: not in the first round.
6. **Reference tunes:** two or three each per style, his to name. Traits are measured, never notes copied.
7. **Is a character drawn per song? Answered 2026-12-20:** per song, and sometimes the bridge pulls a different one.
   Still open, for phase 3's interview: how often the bridge does, which characters it may pull (any, or one that
   contrasts with the song's), whether the bridge's chords, band and swells follow its character or only its tune,
   and how it sits with a bridge that sings the world's theme (phase 6).
8. **"Never depends on what played before" against the neighbour rules.** Phase 6 says a song may not repeat the
   character, key or shape of the two before it, and a cameo never falls on two songs in a row. Both look back. Either
   the look-back is worked out from song numbers alone, or one of the two rules gives; phase 6's interview.
9. **Relative-minor centring or true minor keys** (phase 5).
10. **How often the opener returns:** every fifth song, less often, or never, with cameos only (phase 6).
11. **Shatter's bass:** does "every world has a low robot" override its weights (phase 4)?
12. **Hymn's numbers.** Phase 1 moves them unchanged; the board's first dials are Hymn's. Whether Hymn may then be
    retuned, or stays as the pitch walk left it, is not ruled.

## Known implementation note (not yet spec'd)

- **Claims in the phase files not checked for this file.** They are for each phase's own interview to check: the
  phone's four robots and the order singers are admitted in (phase 4); the order of the development recipe's phases
  beyond the splits, fills and octave jumps seen in `src/engine/melodyDevelopment.ts` (phase 4); the swell system's
  targets and its 979 lines (phase 6; only "no band key names a swell setting" was checked); the chord grammar's role
  count and walk rules (phase 5); the pins in `songPin.ts` beyond `pinnedSinger`, `pinnedCast` and `pinnedJoin`
  (phase 2).
- **The endless setlist touches everything keyed on a song's place.** Today a song keeps its place when it comes round,
  and its map, type rolls, casting and group paths are keyed on that place (`songPlace`). With no round, place and song
  number become one thing; phase 6's spec says what each of those streams keys on.
- **The song memo** (`songMemo`, emptied at 256 entries) and the per-key setlist memo assume a short setlist; phase 6
  sizes them.
- **The Song aspect is the first world-side aspect family.** `aspects.ts` says a family's keys are robot bands or
  sends, never `bpm` or a global row, and no family owns a song key; phase 7 changes that rule on purpose.
- **The character needs a place on a section as well as on a song.** Phase 1's idea file has `songOf` carry
  `character: 'hymn'`; with the bridge's exception a section must be able to carry its own, absent meaning the song's.
  Phase 1's spec settles the shape; nothing draws it until phase 3. The overview and `03-tune-styles.md` do not yet
  say this.
- **A second-round idea file** (`03b-…`) is not written.
