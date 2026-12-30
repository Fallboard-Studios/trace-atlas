# The listening board

A developer's page for hearing tune styles side by side and saying which are good, so the next round of numbers is
written from what was heard, not guessed. Roadmap 106 (audio overhaul phase 2). Spec:
[AUDIO_OVERHAUL_LISTENING_BOARD.md](specs/AUDIO_OVERHAUL_LISTENING_BOARD.md); plan:
[tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md](tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md).

A **round** is a file of tune-style numbers, each with a centre and a range. The board plays eight **candidates**
drawn from it, each the same section of the same song with a different singer's tune. You mark each one (Keep, Bin or
Love), add a note, and export the lot as JSON. An agent reads the export and writes the next round file.

## Opening it

- Run `npm run dev` and open `/trace-atlas/board.html` on the dev server (for example
  `http://localhost:5173/trace-atlas/board.html`). The page is [board.html](../board.html), whose entry is
  [src/board/main.tsx](../src/board/main.tsx).
- **Dev server only.** The build's input is `index.html` alone, so a production build holds no board file and no
  chunk from `src/board/`. Nothing outside `src/board/` imports it.
- **The world is the address's.** The usual link parts (`?seed=…&x=…&y=…`, a theme) pick it, read by the app's own
  stores. With no `seed`, [boardAddress.ts](../src/board/boardAddress.ts)'s `boardSearch` writes Kryndara's parts
  (`seed=kr1nd4ra&x=12&y=68`) onto the address before the stores load, and drops a stray `x` or `y`.
- **A link's `s=` is always dropped**: its tweaks' global half (tempo, pedals) would outlive a listen's rebuilt
  roster, so the board plays the untweaked world.
- **`?pin=` on the address:** only its `cast` and `join` are used (who sings and whether an added part joins;
  [SONG_SYSTEM.md](SONG_SYSTEM.md) has the grammar). They ride on every listen and every reading. The board sets every
  other part of the pin itself. The whole address pin still reaches the cold boot world, which only logs its
  `pinFaults` and is never heard.
- **`?debug`** logs one line a measure of each listen to the console (`[board] measure N · 1 active/working · …`):
  each robot's docking and activity, then `muted` (the dock's silence), `faded` (an exit fade) or `standing by`
  (left out by the Audio Load Budget).
- Desktop only. Phones were never a target.

## The page

- **Picks:** a **song** (its number in the setlist, 1 by default, the first song after the opener) and a **section
  type** (chorus by default, or verse, or bridge). The board plays the song's **first** section of that type. A song
  with none says `Song N plays no <type>.`
- **The round** shown is the newest round of Hymn (`newestRound('hymn')` in
  [rounds/index.ts](../src/board/rounds/index.ts)), named beside the picks as `hymn round N`. Hymn is the only style
  in this phase.
- **Eight rows**, one a candidate ([CandidateRow.tsx](../src/board/CandidateRow.tsx)). Each shows:
  - its number, with `(the centre)` on candidate 1;
  - **Play**, **Undeveloped** and **Developed** (all disabled on a faulty candidate), and `playing` while its listen
    runs;
  - each dial the round moves, with this candidate's value in words and the centre's beside it;
  - the **reading**: the family, and for A and B the two cells drawn (`busy / plain`), `swap`, `flat`, `low` and
    `redrawn N×` where they apply, and the rhythm strip (a start `●`, a held position `━`, a rest `·`);
  - its faults, if any;
  - the three marks and a note box.
- **Replay** plays the row last played again; **Previous** and **Next** play the nearest row with no fault in that
  direction, never wrapping. All three keep the way it was played (Play, Undeveloped or Developed).
- **Export** downloads the JSON file (below).

## The words

- **Round:** a typed file under [src/board/rounds/](../src/board/rounds/) (`hymn-01.ts`, `hymn-02.ts`, …), shaped
  `BoardRound` ([boardRound.ts](../src/board/boardRound.ts)): `style`, `round`, `dials`, and optionally `cells` and
  `families`. Each round is kept when the next is written; an export names the round its marks were made on.
- **Dial:** a numeric field of `TuneStyle` ([src/data/tuneStyles.ts](../src/data/tuneStyles.ts)). A round names
  each dial it moves with a `centre` and a `range`. A dial it does not name keeps the style's value. The range's shape
  follows the dial's (`RangeOf`):
  - a single number (`aHeadroom`, `spanMin`, `againSameOdds`, `bSwapOdds`) takes `{ min, max }`;
  - a set of odds (`startOdds`, `moveOdds`, `kindOdds`) takes `{ spread }`, how far each weight may move either way;
  - a record (`window`, `leapOdds`, `varyOdds`) takes `{ min, max }` for each of its fields.
- **Cells and families** are lists. A round may give a whole list in place of the style's; they are never drawn per
  candidate. Rounds 1 and 2 give none. Round 1 does not move `leapSteps`, `halfCloseSlots` or `landingSlots`, which
  other code reads as structure (spec §7.1, Q2).
- **Candidate:** one of a round's eight (`candidatesOf(round, where)`, pure). Each holds its `number`, `centre`, its
  moved `dials`, the whole `style` it writes from, its `stream`, a `key` (a short hash of its style and stream) and
  its `faults`.
  - **The centre** is candidate 1: every named dial at its centre, on the world's own stream for that type
    (`<world>:song:<place>:tune:<type>`). When a round's centres are the shipped style's (round 1), candidate 1 is
    the tune the world plays today.
  - **Candidates 2 to 8** draw each named dial inside its range on `alea('board:<world>:<style>:<round>:<n>')`:
    a set of odds weight by weight, then scaled to add to 1; a number evenly, as a whole number for `window`,
    `aHeadroom` and `spanMin`. Their tunes are written on the type's stream with `:board:<style>:<round>:<n>` added.
    So the eight differ by their numbers **and** by their draws of cells and family.
- **Fault:** what `candidateFaults(style)` finds a record the maker would not write well from: a set of odds that
  does not add to 1 or holds a weight under 0; a single odds outside 0 to 1; a window with too little room
  (`window.ahead - aHeadroom` under `2 × (leapSteps.fifth + 1)`, 10 for Hymn); a window whose `behind` is under
  `aHeadroom`; a cells list with fewer than two note counts; no families. A faulty candidate is shown, never played,
  and its tune is never written.
- **Mark:** `keep`, `bin` or `love`, one a row; pressing the same mark again clears it. A **note** is free text.
  Both are kept in local storage under `trace-atlas.tune-board.v1` (`BOARD_MARKS_KEY`,
  [boardMarks.ts](../src/board/boardMarks.ts)) by `markKey`: the world's seed, x, y and theme, the song, the type,
  the style, the round and the candidate's number. A reload shows them. A write changes only its own entry, so two
  board tabs keep each other's marks. Factory Reset in the app clears them with the rest of local storage.
- **Reading:** what a candidate's tune did, as plain data (`tuneReading(type, tune, section)` in
  [tuneReading.ts](../src/board/tuneReading.ts)), read by the tune sweep's own readers `tuneRow` and `readIdea`. It
  is the tune as written: Undeveloped and Developed do not change it.

## A listen

A press of Play ([boardWorld.ts](../src/board/boardWorld.ts)'s `playAt`) runs four steps:

1. The listen playing, if any, is stopped (the four systems, `AudioEngine.killAll()`).
2. The pin is set with `setSongPin`: the song, the section (the first of the type), `once`, the address's `cast` and
   `join`, the candidate, and for Undeveloped or Developed `develop: 'plain'` or `develop: 'busiest'`.
3. The locale's robots and companies are removed and `initializeLocale` builds them again under the pin, so the
   section opens on the locale's first measure with its band already out, as a pinned world opens.
4. The audio and the locale's systems start (`powerController.start()`, `startLocaleSystems`), without the off
   screen's fade, the power flag or the heard-a-world flag.

The rebuild takes about 0.35 s (Gate 1). One build runs at a time; a press during one waits for it. The first press
is the gesture that wakes the audio context.

- **Play** plays the tune as the song develops it. **Undeveloped** plays it as written on every bar (position 0: no
  calm tie, no busy strike). **Developed** plays it at the pass's whole busy count on every bar. Nothing else
  changes; a harmony follows the tune singer's bar, and a counter-melody stays as written.
- The section plays all its passes. `once` makes the song's break follow it, whichever section it is, so nobody is
  out after its last bar line. `BOARD_TAIL_SECONDS` (4) after that line the context is paused with
  `powerController.pause()`: the world reads `paused`, and the next Play replaces a paused world.
- A change of song or type while a listen plays stops it first.
- A listen is the same every time for its notes: the same pin, the same world, the same first measure.
- **The board's mix is not quite the app's**, on Crawford's rulings (spec §7.1):
  - the band sits a further `BOARD_BAND_CUT_DB` (about −2.34 dB, "15% quieter") down while the tune sounds (ruling
    12, `deepenSingerRoom`);
  - singer B, on an added part, takes singer A's full raise, not the app's half (ruling 13, `liftAddedAsSinger`).
  Both are set once a page load in `buildBoardWorld`. Gate 1 heard the board and the app as "largely the same, mix a
  little different, melody the same".

### What Gate 1 taught about the dock's silence

Before roadmap 107 the app kept a robot sent home sounding until its body reached home. The board mounts no scene, so
no body ever arrived: Task 7's report showed the eleven sent home reach `docked` and play on into the break.
Crawford's ruling (Q6): going home "shouldn't influence music at all". So the board fades each robot sent home itself
(`fadeHome`, a `'16n'` transport tick), on its hold's last sixteenth, silent on the bar line after its exit ("short,
at the bar line"). Gate 1 heard a clean stop, only the rooms (reverb, delay) ringing on, which is what the tail before
the pause is for.

Since roadmap 107 the app does not wait for the body either: `isDockMuted` reads the docking alone, so a robot is
silent from the bar line it docks on. `fadeHome` still cuts what would ring past that line. The app's stage cues run in
a listen too, and roll each exit on its last bar ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget), "The exit
fade"): about half the exits fade over that bar, and `fadeHome` leaves those alone; the rest play it at full volume to
its last sixteenth.

## The export

**Export** downloads one file for the picked world, song, type and round (`boardExport` and `exportFileName` in
[boardExport.ts](../src/board/boardExport.ts)):

`tune-board-<style>-<round>-<seed>-<x>-<y>-<theme>-song<n>-<type>.json`

| Field | What it holds |
|---|---|
| `version` | `1` |
| `exportedAt` | ISO time of the export |
| `world` | `seed`, `x`, `y`, `theme`, and `worldKey` (`x:y`, the key the world's songs are drawn on) |
| `song` | the song's number |
| `section` | `index` (counted from 1, as `?debug` counts), `type`, `written` (the progression in pin form, `key:role-role-…`), `passes`, `hold` (bars a chord holds) |
| `style`, `round` | the round the candidates came from |
| `candidates` | all eight in order, marked or not |

Each candidate holds `number`; `centre: true` on candidate 1 alone; `stream`; `dials` (only what the round moves,
with this candidate's values); `style` (the whole record its tune was written from); `reading` (absent if no tune was
written); `faults`; and `verdict` (its mark) and `note` only where it has them. The address's `cast` and `join` are
not recorded: they change who sings, not the tune.

A reading holds `family`, and for each of `A` and `B`: `cells` (`busy`, `plain`), `kind` (`up`, `down`, `again`,
`inverted`), `moves` (counts of `step`, `repeat`, `skip`, `wider`), and where they apply `heardLeap`, `shift`,
`againStart` and `variation`; then `span` (semitones), `lowest`, `highest`, `peak` (the chord and slot of the highest
note), `landings` (`home`, `air` tones), `flat`, `low`, `redraws`, `swap`, and `chords` (each chord's name and eight
positions, a `note` with its name, `held` or `rest`).

An example, made by the board's own functions for Kryndara's song 1 verse on round 1 (Classic), with candidate 2
marked by hand to stand for Crawford's Gate 2 words; trimmed to two candidates, the odds rounded, and the `style`
records and `chords` cut:

```json
{
  "version": 1,
  "exportedAt": "2026-12-23T12:00:00.000Z",
  "world": { "seed": "kr1nd4ra", "x": 12, "y": 68, "theme": "classic", "worldKey": "12:68" },
  "song": 1,
  "section": { "index": 3, "type": "verse", "written": "G:ii7-IV-Isus-ii7-IV-Isus", "passes": 3, "hold": 4 },
  "style": "hymn",
  "round": 1,
  "candidates": [
    {
      "number": 1,
      "centre": true,
      "stream": "12:68:song:slot:0:tune:verse",
      "dials": { "moveOdds": [0.35, 0.1, 0.35, 0.1, 0.1], "window": { "behind": 4, "ahead": 15 }, "…": "…" },
      "style": { "id": "hymn", "…": "…" },
      "reading": {
        "family": "answer",
        "A": {
          "cells": { "busy": "skip", "plain": "run-up" },
          "kind": "inverted",
          "moves": { "step": 14, "repeat": 1, "skip": 5, "wider": 0 },
          "variation": "last",
          "heardLeap": { "steps": 1, "semitones": 2 },
          "span": 6,
          "lowest": "F#4",
          "highest": "C5",
          "peak": { "chord": 2, "slot": 4 },
          "landings": { "home": "tonic", "air": "colour" },
          "chords": ["…"]
        },
        "B": { "…": "…" }
      },
      "faults": []
    },
    {
      "number": 2,
      "stream": "12:68:song:slot:0:tune:verse:board:hymn:1:2",
      "dials": {
        "moveOdds": [0.34, 0.03, 0.39, 0.14, 0.1],
        "kindOdds": [0.56, 0.15, 0.15, 0.14],
        "window": { "behind": 5, "ahead": 14 },
        "aHeadroom": 1,
        "spanMin": 6,
        "…": "…"
      },
      "style": { "id": "hymn", "…": "…" },
      "reading": {
        "family": "halves",
        "A": {
          "cells": { "busy": "walk", "plain": "short-short-long" },
          "kind": "up",
          "moves": { "step": 8, "repeat": 0, "skip": 4, "wider": 0 },
          "variation": "last",
          "heardLeap": { "steps": 2, "semitones": 4 },
          "shift": 3,
          "span": 12,
          "lowest": "G3",
          "highest": "G4",
          "peak": { "chord": 4, "slot": 0 },
          "landings": { "home": "tonic", "air": "fifth" },
          "chords": [
            {
              "name": "Am7",
              "positions": [
                { "kind": "note", "note": "C4" }, { "kind": "held" },
                { "kind": "note", "note": "B3" }, { "kind": "held" },
                "…"
              ]
            },
            "…"
          ]
        },
        "B": { "cells": { "busy": "walk", "plain": "short-short-long" }, "kind": "up", "swap": true, "…": "…" }
      },
      "faults": [],
      "verdict": "bin",
      "note": "almost only walks on down beats"
    }
  ]
}
```

## Writing the next round

An agent with an export (or, failing one, Crawford's words about a listen) writes the next round:

1. **Read the verdicts against the readings and the dials.** Line up what the loved and kept candidates did against
   the binned ones: their cells and kinds, their moves, their span and peak, their landings, and the dial values that
   gave them. A dial worth moving is one whose values split the marks.
2. **Mind what a round cannot do.** A round moves numbers and may replace the cells or families list whole; it
   cannot add a rule. A complaint about how cells pair, or anything else the tune maker decides, is code: write it in
   the phase's idea file for its interview, not in a round. (Round 1's one binned tune was such a case:
   [03-tune-styles.md](ideas/audio-overhaul/03-tune-styles.md).)
3. **Write `src/board/rounds/<style>-<NN>.ts`** beside the last, exporting a constant (`HYMN_02`) shaped
   `{ style, round, dials } as const satisfies BoardRound`. Copy each dial the last round moved. For each dial you
   change, move its centre towards what was liked and narrow its range; put a one-line comment over every dial saying
   what in the export (or his words) it rests on, or that nothing does. Keep each record's fields and each set's
   length as the style holds them.
4. **Add it to `ROUNDS`** in [rounds/index.ts](../src/board/rounds/index.ts), after the last. The board shows the
   style's highest-numbered round; the older files stay.
5. **Run `npx vitest run src/board/rounds/rounds.test.ts`.** It checks every round in `ROUNDS`: the centre has no
   fault, and no mix of its ranges' ends has one. A failure names the dial; the usual one is the window (keep
   `window.ahead`'s low minus `aHeadroom`'s high at 10 or more for Hymn, and `window.behind`'s low at or over
   `aHeadroom`'s high).
6. **Never touch `TUNE_STYLES`.** The board tries numbers; the shipped style changes only in a later phase, on
   Crawford's word.

Moving a centre off the shipped style means candidate 1 is no longer the tune worlds play today, and the board shows
only the newest round, so today's tune is no longer on the board as a yardstick. Say so when you propose it.

## What the board leaves alone

- Its words live in [src/board/boardWords.ts](../src/board/boardWords.ts), **outside the content layer** (ruling 4):
  the board is a developer's page, so its strings never ship in the app's bundle.
- It writes no save, no link and no heard-a-world flag. Its one storage key of its own is the marks'.
- `?pin=`'s grammar is unchanged; `candidate`, `once` and `develop` are set by the board and never read from the
  address.
- `TUNE_STYLES` and every stream a world without a candidate plays.
- Where a kept export goes: [reference/tune-board/](reference/tune-board/README.md).
