# Intent: Audio overhaul phase 2 — the listening board (roadmap 106)

**Shipped 2026-12-24 as roadmap
[106](../todo/archive/roadmap-archive.md#106-the-listening-board-one-section-played-eight-ways-marked-keep-bin-or-love-and-exported),
now archived (PRs #715 and #716); the spec and the plan's Gate 2 and Checkpoint B are where the build moved from this
file. Of the three success points, the first was heard at Gate 2; the second (a reload) and the third (a round from an
export) were not shown before the merge.**

Confirmed via `interview-me` on 2026-12-21 (six questions, then the restate: "yes, write the intent file"), ahead of a
`spec-driven-development` pass. This is phase 2 of [the audio overhaul](audio-overhaul.md), from
[the idea file](../ideas/audio-overhaul/02-listening-board.md); the umbrella intent holds the frame, the order and the
rules every phase keeps, and this file does not repeat them. It is [plan.md](../todo/plan.md) Stage 9 and takes roadmap
number 106 (the umbrella's ruling: a phase takes its number when its interview opens; 105 is the last in
`roadmap.md`).

Where a line is Claude's and not something Crawford ruled on, it says so. Claims about today's behaviour were read
against `main` at PR #713 (the groundwork's last slice merged) on 2026-12-21.

## Outcome

A dev-only listening board on its own plain page. Crawford hears eight candidate tunes for one section of one song of
a world, each played through the real engine with the song's band and singers, marks each Keep, Bin or Love with an
optional note, and exports the marks as a JSON file. An agent reads the export and proposes the next round's numbers
as an edit to a round file in the repo. The board is proved on Hymn (`TUNE_STYLES.hymn` in `src/data/tuneStyles.ts`),
and Hymn's shipped numbers do not change.

## Why now

It must exist before phase 3, so Hook, Groove and Drift are tuned by Crawford's ear from their first numbers
(his decision of 2026-12-20: the board before the styles).

## What the code says today (checked 2026-12-21)

**The style and its numbers**

- `TuneStyle` (`src/data/tuneStyles.ts`) holds a style's cells, its form families and thirteen numbers or sets of
  odds: `startOdds`, `moveOdds`, `kindOdds`, `leapSteps`, `leapOdds`, `againSameOdds`, `varyOdds`, `halfCloseSlots`,
  `spanMin`, `window`, `aHeadroom`, `landingSlots`, `bSwapOdds`. `TUNE_STYLES` holds one record, `hymn`; `styleOf`
  reads it by `SongCharacter`.
- Four numbers are every style's and stay in `src/constants/index.ts`: `TUNE_SLOTS_PER_CHORD` (16), `TUNE_OCTAVES`,
  `TUNE_COUNTER_UNDER_MIN` (3), `TUNE_REDRAWS_MAX` (20).
- `writeTune(written, style, stream, taken)` (`src/engine/tuneMaker.ts`) takes the style as an argument and is pure.
  An idea whose span is under the style's `spanMin` is drawn again up to `TUNE_REDRAWS_MAX` times, then kept and
  marked `flat`.

**How a tune reaches a song**

- `songFrom` (`src/engine/songForm.ts`) writes a song's tunes **before** its sections: `tunesOf(where, tuneWritten,
  songStyles(...))`, then `sectionNeeds` gives each section the notes its tune needs, and `sectionOf` builds the
  chords with those notes reserved. So a different tune can change which notes a section's chords hold in their back
  slots, and with them the notes the band may play. **The idea file's "only the tune differs" is not quite true as
  the code stands** (see the open questions).
- Every song's character is the literal `'hymn'` in `songFrom`. Nothing draws one.
- The engine reads a section's tune through `sectionTune(worldKey, place, song, index)` (`src/engine/songSingers.ts`),
  which calls `songTunes` and so `tunesOf`. There is no argument through which a caller hands in a tune or a style of
  its own.
- `tunesOf` memoises on the world, the place, and each type's written progression with its style's **id**. Two
  records with the id `hymn` and different numbers would share one memo entry.
- A tune's stream is `<world>:song:<place>:tune:<type>`. The three types are written in order (verse, chorus,
  bridge), and each later tune avoids the busy cell the earlier ones took (`taken` in `tunesFor`).

**Starting a section**

- `laySongAt(place, start, env, roster)` (`songForm.ts`) lays any section of any song on a start measure.
  `generateSongStartAt(noiseMap, env, place)` (`src/systems/spawnSystem.ts`) gives each robot's start for that place:
  who is out, who is docked, entrances and exits. Both are pure and take a pin in the env.
- Nothing moves a running world to another place. `spawnInitialRoster` opens a world through `generateSongStart`,
  which reads the place from the pin (`openingPlace`). `stepSong` carries a world on into the next section when a
  section's bars run out; nothing stops a world at a section's end.

**The room**

- The room's numbers are module constants: `FULLNESS_AS_WRITTEN` (25, `src/constants/index.ts`), `SUNG_FROM_STEP`
  (9, private to `songSingers.ts`), and `SINGER_MARGIN_DB` (3), `SINGER_ROOM_DIP_DB` (−3), `SINGER_ROOM_DIP_STEP_DB`
  (1) and `LOUDNESS_LIFT_MAX_DB` (12) in `src/engine/audioEngine/headroom.ts`. None takes an override.

**Dev-only code and the page**

- `DEV_TUNING` is `import.meta.env.DEV` (`src/constants/index.ts`). `?pin=` and `?floor=` are read only under it
  (`src/utils/debugParams.ts`).
- The app is one page: one `index.html`, one entry (`src/main.tsx` rendering `App`), no router. `vite.config.ts` has
  no second input. A world is named on the address by `seed`, `x` and `y`, with `theme` and the aspect picks beside
  them (`WORLD_LINK_PARAMS` in `src/utils/worldLink.ts`).
- The pin already forces a singer (`sing`), a casting (`cast`), an added part (`join`), a song (`song`) and a section
  (`section`) (`src/engine/songPin.ts`).

**What is measured about a tune**

- `src/systems/tuneSweep.ts` already reads a tune into rows (`tuneRow`, `readIdea`, `sectionRead`): its notes, its
  landings and their tones, its variation kind, its cells and family, and the sweep's checks (`tuneChecks`).
  `npm run sketch:tunes` runs it under Vitest, not in the browser.

## Behavior

**1. The page (Q6)**

- The board is its own plain page at a dev-only address. No ocean, no console, no robots drawn.
- The world comes from the same link parts the app reads (`seed`, `x`, `y`, and the theme and aspect picks);
  Kryndara (`?seed=kr1nd4ra&x=12&y=68`) when none is given.
- The world's twelve robots are built and registered with the audio engine for the sound only. The world's own song
  never plays; only what Crawford presses plays.
- Crawford picks a song and a section type, the chorus by default. The style is Hymn until phase 3 adds others.

**2. A round is a committed file (Q5)**

- A round file in the repo names the style, the round number, and each dial's centre and range. The board reads it
  and has no controls for dial values.
- The agent's proposal for the next round is an edit to that file. Crawford rules by accepting the edit.
- A round is eight candidates (Claude's lean, confirmed in the restate). One is the centre, unnudged, as the
  yardstick. The others have their dials nudged at random inside the ranges.
- Each candidate is seeded from the world, the style, the round and its number on the board, so it replays exactly
  after a reload.

**3. A candidate is one tune (Q2)**

- A verdict is on the tune heard, not on the settings that made it.
- Between the eight, the singer's tune is what is drawn differently. The song, its chords' walk, its band, its own
  casting (one, two or three singing, as that song drew it) and the room as shipped are the same.
- Each candidate shows its dial values in plain words and a strip of each chord's rhythm.

**4. Play (Q4)**

- Play starts the chosen section at its first bar with its band already out, plays it through all its passes, and
  stops in silence.
- Replay starts it again from the top. Previous and Next stop the current candidate and start the neighbour from the
  top.
- The section is the first of the chosen type in the song (Claude's guess in Q4, not contested).

**5. Marks and the export (Q2)**

- Each candidate takes one of Keep, Bin or Love, and an optional note.
- Marks and notes live in the browser (local storage) until exported.
- Export downloads a JSON file (Claude's lean, confirmed in the restate). Per candidate it holds: the world, the
  song, the section, the style, the round, the seed, every dial value, **what the tune actually did**, the verdict
  and the note.
- "What the tune did" is the tune as measured, so an agent compares what the kept tunes did against what the binned
  ones did, not only the odds that rolled them: its steps, skips and repeats, how wide it ranged, the cells and the
  form it drew, where its high point fell.

**6. The room is not on this board (Q3)**

- The board plays the room exactly as shipped. Its numbers become dials in phase 4, when the room is retuned and
  its rules may change.
- This phase leaves the board able to take them: a round file's dials are not limited to a tune style's fields by
  the board's design.

**What does not move**

- Hymn's numbers in `TUNE_STYLES`. A round's nudged values live in the round file and the candidate, never in the
  style record (Q1).
- Every world's music, saves and links. Nothing the board does is written to a world, a save or a link.
- A production build has no board: no page, no round file read, no override path that runs.

## How it is proved (Crawford's success line, from the restate)

Crawford runs a round or two on Hymn and finds that:

1. the eight differ audibly;
2. a reload replays each candidate identically;
3. an agent can read the export and write a sensible next round file from it.

## Style / constraint

- The umbrella's rules stand: Melody Logic, seeded and deterministic, parts stay separable.
- **It plays through the real engine, singer and room,** so what is judged is what a world would play. Scheduling goes
  through AudioEngine and the BeatClock; no synth is made in a component; no timer keeps musical time.
- **Dev-only, end to end:** behind `DEV_TUNING`, as `?pin=` is.
- The board's strings are a developer's tool, not the listener's. Whether they go through `src/content/` is an open
  question below; ESLint enforces the rule on components today.
- No dead fields (Crawford's standing rule): the board ships what Hymn's rounds use, and phase 3 and phase 4 add
  their dials with their first readers.
- A task with no behaviour (a round file's values, a doc) gets no test.

## Out of scope

- The room's numbers as dials: phase 4.
- Retuning Hymn for keeps. Whether Hymn is ever retuned stays the umbrella's open question 12, decided from what is
  heard.
- A panel over the running app; the ocean and the robots drawn; taking over and handing back a live world.
- Looping a section, and playing on into the rest of the song.
- Dial controls on the board, and importing a round from a file.
- Writing the export into the repo from the dev server.
- Phone use: the board is desk-only (Claude's lean, confirmed in the restate).
- The character mode (eight songs drawn from one theme, to judge a theme's character weights): later, with the
  characters.
- Any user-facing control, and automatic tuning from verdicts: an agent proposes, Crawford rules.
- Candidates for a verse or a bridge heard in the same listen as the chorus: one section a listen.

## Open questions (Crawford's; not guessed)

1. **The band's notes under a candidate.** A song's chords reserve the notes its tune needs (`sectionNeeds`), so a
   candidate's tune can change the notes the band plays under it. Either the song is rebuilt for each candidate (the
   honest picture of what a world would play, but the band differs a little between the eight), or the band is held
   to the centre candidate's chords (the eight differ in the tune alone, but a candidate may sing a note its chord
   does not hold, which Melody Logic forbids). Not asked in the interview.
2. **Which dials a round nudges.** The idea file names Hymn's move odds, kind odds, window, start odds, and cell and
   family choice. The record also holds `leapOdds`, `againSameOdds`, `varyOdds`, `bSwapOdds`, `spanMin`, `aHeadroom`,
   `halfCloseSlots` and `landingSlots`. All of them, or the idea file's five? And how the cells and families are
   "nudged": a subset drawn per candidate, or fixed by the round file.
3. **The verse and the bridge of a chorus round.** A song's three tunes are written in order and each avoids the
   cells the earlier ones took. When the chorus is the candidate, are the verse and the bridge written in the centre
   style, or in the candidate's?
4. **The board's own strings.** Through `src/content/` like every other string, or exempt as a dev tool (an
   ESLint exception named in `eslint.config.js`)?
5. **Where round files and exports live in the repo.** The idea file floats `docs/reference/tune-board/` for
   exports. A round file is read by the page, so it sits under `src/` or is imported from elsewhere.
6. **A later, fuller pass.** Play uses the first section of the chosen type. A chorus's later pass, where a harmony
   or a counter-melody joins, is not heard on the board unless the section is picked by its number. Wanted?
7. **Where the gates sit, and one PR or several.** Not asked.
8. **The roadmap entry.** plan.md's Stage 9 line still says "No number yet" and `roadmap.md` has no 106. Not written
   by this interview.

## Known implementation note (not yet spec'd)

All of these are for the spec; the leans are Claude's.

- **A seam for a candidate's style.** `songFrom` fixes the character, `sectionTune` takes no tune, and the tunes memo
  keys on the style's id. The board needs one way to say "this song's chorus is written in this record" that reaches
  `songFrom`, `sectionTune`, `isSungBar` and the singers alike. Lean: it rides the env beside the pin (dev-only, read
  as the pin is), and the memo key takes the candidate's seed or a hash of its numbers. The spec picks; it must not
  leave a path a production build runs.
- **A candidate's seed against the tune's stream.** Today a tune's stream is fixed by world, place and type. A
  candidate needs its own stream (so two candidates with equal dials still differ) without moving any existing
  stream.
- **Nudged odds must stay valid.** `startOdds`, `moveOdds` and `kindOdds` are draws laid end to end and add to 1;
  a nudge renormalises or the round file gives ranges that cannot break it. `window`, `aHeadroom`, `leapSteps` and
  `spanMin` interact (a moved figure keeps the fifth's room from the window's end): the idea file's first assumption
  to validate. The board should show when a candidate was kept `flat` or `low` after `TUNE_REDRAWS_MAX` redraws.
- **Stopping at a section's end.** `stepSong` runs on into the next section. The board needs the section to end in
  silence: the transport stopped on the bar after its last, with releases left to ring or cut. The spec says which.
- **Building a world with no scene.** `spawnInitialRoster` and `initializeLocale` (`worldTransition.ts`) build a
  world for the app's page, with jobs, stations and the lifecycle tick. The spec says how much of that the board
  runs, and that the lifecycle's docking must not send a robot home mid-listen.
- **The second page.** A second Vite input, or a branch in `main.tsx` on a query part under `DEV_TUNING`. The first
  keeps the board's code out of the app's bundle by construction; either must leave a production build without it.
  `audioContextSetup` must still be the first import.
- **Measuring a tune in the browser.** `tuneSweep.ts`'s readers are plain functions under `src/systems/`, so the
  board can import them; the spec lists which readings go in the export and checks none pulls in a harness-only
  import.
- **Audio starts on a gesture.** The first Play is the user gesture that starts the audio context; the board needs no
  power button of its own.
- **Local storage keys** for marks are the board's own and are not the session store's.
- **The export's shape** is read by an agent, so the spec fixes its field names and gives one worked example; a
  version field lets a later phase add dials (the room's, a character's) without breaking old exports.
