# Phase Spec: Audio overhaul phase 3 — tune styles, the first round (roadmap 109)

> **Execution Commands**
>
> - Type check: `npm run build:types`
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/data src/engine/tuneMaker.test.ts src/engine/tuneBars.test.ts src/engine/songSingers.test.ts src/engine/songForm.test.ts src/systems/tuneSweep.test.ts src/board`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Tune sweep: `npm run sketch:tunes`
> - Dev server: `npm run dev`; the board at `http://localhost:5173/trace-atlas/board.html`

**Status: written 2026-12-29 from the confirmed intent
[docs/intent/audio-overhaul-tune-styles.md](../intent/audio-overhaul-tune-styles.md). Approved by Crawford on
2026-12-30, its six questions ruled each as recommended (§7.1). Nothing is planned, nothing is built.** Phase 3 of
[the audio overhaul](../intent/audio-overhaul.md), Stage 10 of [plan.md](../todo/plan.md).

**Where the facts come from.** Claims marked **(code)** were read on 2026-12-29 on `docs/tune-styles-intent` (`main` at
26474f12 plus the intent). Claims marked **(measured)** come from a throwaway script over 400 made-up world keys under
Classic's bands (4,065 tunes); the script is not kept.

**No guardrail is relaxed.** Melody Logic is the close one: "a note takes its letter from the chord of the measure it
sounds in". A note that rings across a chord change is allowed only where both chords hold it (§1.5), so its letter is
right in both measures.

**The words.** A slot, a cell, an idea, a figure, a statement, a phrase, a landing, a pass, a family, a hold and the
reserve are the singer's and the groundwork's. This spec adds:

- **On the beat / off the beat:** a note is on the beat when its first slot is a multiple of `TUNE_SLOTS_PER_BEAT` (4).
- **An on-beat cell:** a cell with no note off the beat. Hymn has three: `walk`, `long-short-short`, `short-short-long`.
- **A carry:** a note that starts in one chord and rings into the next.

---

## 0. Scope check

One roadmap number, seven modules. The styles are heard on the board before any world plays them.

| Module id | What it is | Depends on |
|---|---|---|
| `rhythm` | Cells that can hold a rest, a held note and a carry; the new cells; the `refrain` form family | — |
| `maker` | The style record's new fields, the off-beat rule, and the tune maker reading both | `rhythm` |
| `carry` | A note over a bar line or a chord change, from paper to the engine | `rhythm` |
| `sweep` | The tune sweep at one slot a position, with checks per style | `maker`, `carry` |
| `attack` | The `song.character` weights, and the singer's attack cap read from them | `rhythm` |
| `board` | A style pick, a first round for each new style, and the blind listen | `maker`, `carry`, `sweep`, `attack` |
| `draw` | Each song's character, the bridge's, the pin and the `?debug` line | `maker`, `attack` |

Build order as listed, in two slices: **A**, `rhythm` to `board`, closes on Gate 1; **B**, `draw`, closes on Gate 2.
Each slice updates the docs it makes stale (§2). In slice A the one change a world hears is Hymn's off-beat rule, the
sharper singer attack, and held notes at 160 BPM and over (§1.5).

---

## 1. Overview & Claude Explanation

Each song draws a character, and the character picks the style its tunes are written in. Today there is one style,
Hymn. This phase adds Hook, Groove and Drift as records beside it in `TUNE_STYLES`, written by the same tune maker. The
maker learns what the three need: rests, notes that ring across a chord change, repeated notes, one rhythm throughout,
a figure two chords long, and a rule that every idea has something off the beat. A theme weights the draw, and about
one bridge in three takes another character.

### 1.1 Today (code)

**One style, and where it is chosen**

- `SongCharacter` is `'hymn'` (`src/types/song.ts`). `songFrom` (`src/engine/songForm.ts`) sets
  `const character: SongCharacter = 'hymn'` on every song.
- `songStyles` (`src/engine/songSingers.ts`) gives each tune type the style of its first section that is no connector,
  through `sectionCharacter` (the section's own, else the song's). `songFrom` calls it on its section plans;
  `songTunes` calls it on the finished song. `SectionPlan` has no `character`.
- `songMemo` keys a song on `bandsKeyOf(bands)`, which lists the direction, low and high bands by hand. `songAt` hands
  back the setlist's own song when that key is Classic's and no pin is laid over it.

**What a cell can say**

- A `TuneCell` (`src/data/tuneTables.ts`) is groups of note lengths. Each group adds up to one of the measure's groups
  (`meterGroups`, `src/data/tuneCells.ts`): eight slots. There is no rest and no tie. `cellNotes` reads it.
- Seven of Hymn's ten cells have a note off the beat.
- `tuneCells` (`src/engine/tuneMaker.ts`) draws an idea's two cells with different note counts (`ofAnotherCount`).
  **(measured)** 7.9% of ideas pair two on-beat cells, and 12.7% of tunes hold such an idea.

**What the maker does to every tune**

- `writeBody` never sounds a note three times running (`thrice`, `started`, rule 8's `running`); always starts the
  figure with a step against the idea's direction; plays the busy cell in the first phrase and the plain cell in the
  second; restarts the figure on each chord; and always changes one note of the last statement.
- `figureWindow` keeps `leapSteps.fifth + 1` steps of room for a moved idea and one step each side for an `again` one.
- `octaveNear` falls back to the octave nearest the note before when no octave is inside the window, so a window under
  twelve semitones does not break it. A landing may then sit outside the window.
- `writeTune` draws B again until its peak is over A's (`writeIdea`'s `over`), up to `TUNE_REDRAWS_MAX` times.
- Progressions with a tune are 4 to 6 chords **(measured)**, so a body is 3 to 5 chords and the last is the landing's.

**From paper to sound**

- `cutInBars` (`src/engine/tuneBars.ts`) keeps the notes whose `chord` is the bar's, cuts each at the bar line, and
  strikes it again on the next bar. In Hymn this happens only at a hold of 4: a note never crosses a chord's middle.
- `stepNotes` (`src/engine/AudioEngine.ts`) reads a note's letter once, on the step it starts, from that measure's
  chord. It turns `sixteenths` into seconds with no limit at the bar line. A longer `sixteenths` therefore rings on.
- `chairEvents` (`src/engine/companySeats.ts`) copies the lead's `sixteenths` to the moved note. The harmony
  (`sungBarsOn`) and, in a world with no freelancer, the lead's chairs (`melodyRegistry.ts`) both go through it.
- `counterOf` (`tuneMaker.ts`) reads the tune by "the last note started", so it already hears a carry correctly.
- `isSungBar` (`songSingers.ts`) asks whether an event of the bar still sounds at its ninth sixteenth. It would not see
  a note that started in the bar before.
- `calmChanges` (`tuneBars.ts`) ties a note into the one before it in its chord. With a rest between the two, it would
  fill the rest.
- `voiceChord` (`src/engine/harmonySystem.ts`) can reserve three back slots. A step scale has seven notes and a chord's
  front holds four of them or more, so any set of step-scale notes fits, a carry's included.

**The attack cap**

- `singerAttackCap(bpm)` (`src/data/bands/singer.ts`) is the shortest note in all of `TUNE_CELLS`, two slots, at the
  tempo band's shortest slot. `singerBands` applies it; `spawnSystem.ts` (three places) and `aspectDeal.ts` call it.

**The sweep and the board**

- `tuneSweep.ts` prints eight positions a chord, two slots each. Its `grid` check allows even slots and lengths of 2,
  4, 6 and 8; `breath` reads the chord's middle; `peak` asks that an idea's highest note sound in one statement.
- `Board.tsx` plays `newestRound('hymn')`. Each row shows its dials, its cells and its rhythm. `BoardRound.style` and
  the marks' key already hold a style.
- `DialName` (`boardRound.ts`) is every `TuneStyle` field but `id`, `cells` and `families`, so a new field becomes a
  dial unless it is left out by name.

**Where this adds to the intent**

1. **The off-beat rule is weaker from 80 BPM up.** From 80 BPM a chord lasts two bars, so slot 2 of a chord is a whole
   quarter note in: on the clock's beat. Only an odd slot is off the clock's beat there. §1.3 gives Groove odd starts
   for this reason. The rule counts the chord's beat all the same (§7.1, ruling 1).
2. **Undertow's singers would all get one attack** if it could draw a Hook. Its attack band is 0.2 to 0.6 s. With
   one-slot notes the cap falls from 0.375 s to 0.1875 s, under the band's bottom, and `cappedAt` then gives every
   singer exactly 0.1875 s. So Undertow's Hook weight is 0 (§7.1, ruling 2).
3. **The harmony and the chairs need a rule for a carry.** Their moved note may not be in the next chord (§1.5).
4. **Calm development would fill Groove's rests** (§1.5).

### 1.2 Cells and forms (`rhythm`)

A cell stays a list of beat groups. An entry of a group is now one of:

- a number: a note of that many slots, as today;
- `{ rest: n }`: silence;
- `{ held: n }`: the note before goes on for `n` slots. Only a group's first entry, so a long note can cross the
  middle;
- `{ over: n }`: the cell's last note may ring `n` slots into the next chord. Only the cell's last entry; it adds
  nothing to its group.

Notes, rests and held slots add up to the group. `cellNotes` returns each sounding note's `slot`, `slots` (inside the
chord) and, where written, `over`. Nothing outside `tuneTables.ts` and `tuneCells.ts` reads the entries.

The new cells (first cuts, Claude's; Gate 1 strikes or adds rows). `r` is a rest, `h` held, `→` over:

| Style | Cell | Groups | Starts on slots |
|---|---|---|---|
| Hook | `patter` | 2 2 2 2 · 2 1 1 4 | 0 2 4 6 8 10 11 12 |
| Hook | `skitter` | 2 1 1 2 2 · 2 2 r4 | 0 2 3 4 6 8 10 |
| Hook | `bounce` | 3 3 2 · 3 3 2 | 0 3 6 8 11 14 |
| Hook | `stutter` | 1 1 2 4 · 1 1 2 4 | 0 1 2 4 8 9 10 12 |
| Hook | `chatter` | 2 2 1 1 2 · 4 4 | 0 2 4 5 6 8 12 |
| Groove | `off-push` | r2 2 r2 2 · r2 2 2 2 →2 | 2 6 10 12 14 |
| Groove | `early` | 2 r1 3 r2 · r2 2 r2 2 →2 | 0 3 10 14 |
| Groove | `answer-back` | r3 3 2 · 2 r6 | 3 6 8 |
| Groove | `clipped` | r1 2 r1 2 2 · r8 | 1 4 6 |
| Groove | `lean` | 3 3 2 · r4 2 2 | 0 3 6 12 14 |
| Drift | `late-long` | r4 4 · h8 | 4 |
| Drift | `late-pair` | r4 4 · 8 | 4 8 |
| Drift | `late-three` | r4 4 · 4 4 →4 | 4 8 12 |
| Drift | `late-over` | r4 4 · h4 4 →4 | 4 12 |
| Drift | `half-late` | r8 · 4 4 →4 | 8 12 |
| Drift | `late-lone` | r8 · 8 →4 | 8 |

- Only Hook's cells hold a note under two slots. This is what lets Trench, Floe, Float and Undertow keep
  their attack cap.
- Hymn's list stays its ten cells and four families, now a part of the tables and not the whole of them.
- A new family, `refrain`: `aB` for two passes, `aaB` for three, `aaaB` for four. A verse or chorus of four chords
  draws three or four passes, a longer one two or three, a bridge plays two (`passChoices`, `songWalks.ts`), so `aaaB`
  is heard only on four-chord progressions.

### 1.3 The style record (`maker`)

`TuneStyle` gains seven fields. Hymn's values describe what the maker does today, the off-beat rule aside.

| Field | What it sets | Hymn | Hook | Groove | Drift |
|---|---|---|---|---|---|
| `offBeatCells` | How many of an idea's two cells must have a note off the beat | 1 | 1 | 2 | 0 |
| `cellsAnIdea` | 2: a busy and a plain cell. 1: one cell on every chord | 2 | 1 | 2 | 2 |
| `statementChords` | Chords the figure runs across before it starts again | 1 | 1 | 1 | 2 |
| `openingAgainst` | The figure's first move is a step against the direction; if not, it is drawn like the rest | yes | no | no | yes |
| `repeatsMax` | The most times running a note may sound | 2 | 4 | 3 | 2 |
| `variedOdds` | How often the last statement has a note changed | 1 | 0.25 | 0.6 | 1 |
| `bOver` | B is drawn again until its peak is over A's | yes | no | no | yes |

The existing fields for the new styles (first cuts, Claude's, from the idea file's table):

| Field | Hook | Groove | Drift |
|---|---|---|---|
| `families` | refrain | answer, middle | answer, sentence |
| `startOdds` (third, fifth, root) | 0.3, 0.2, 0.5 | 0.3, 0.4, 0.3 | 0.4, 0.5, 0.1 |
| `moveOdds` (step down, same, step up, skip down, skip up) | 0.25, 0.45, 0.25, 0.025, 0.025 | 0.3, 0.3, 0.25, 0.1, 0.05 | 0.25, 0.05, 0.2, 0.3, 0.2 |
| `kindOdds` (up, down, again, inverted) | 0, 0, 1, 0 | 0, 0, 0.7, 0.3 | 0.1, 0.4, 0.2, 0.3 |
| `leapSteps`, `leapOdds` | as Hymn's (never read) | as Hymn's (never read) | as Hymn's |
| `againSameOdds` | 1 | 0.8 | 0.5 |
| `varyOdds.last` | 0.5 | 0.5 | 0.5 |
| `halfCloseSlots` | 0 | 0 | 0 |
| `spanMin` | 2 | 4 | 7 |
| `window` behind, ahead | 3, 4 | 5, 7 | 9, 12 |
| `aHeadroom` | 0 | 0 | 2 |
| `landingSlots` | 4 | 4 | 12 |
| `bSwapOdds` | 0 | 0.3 | 0.2 |

Limits every record keeps, held by a test over `TUNE_STYLES`:

- A window spans 24 semitones at most, which is what `octaveShift` can count on (three octave numbers).
- `window.behind` is `aHeadroom` or more. A style that can draw a moved kind has
  `ahead − aHeadroom ≥ 2 × (leapSteps.fifth + 1)`.
- With `cellsAnIdea` 2, its cells hold two note counts or more, and enough off-beat cells for `offBeatCells`.
- No cell outside Hook's list holds a note under two slots.

### 1.4 The tune maker (`maker`)

- **The off-beat rule** is in `tuneCells`. With `offBeatCells` 1, when the first cell drawn is an on-beat cell, the
  second is drawn only from cells with a note off the beat. With 2, both are drawn only from those. With 0 nothing is
  asked. It holds for A and for B, and B the swap has A's cells. It goes on top of "another note count" and "none of
  `taken`"; where a pool runs empty, `taken` gives way first.
- More of Hymn's tunes move than the 12.7% that break the rule: a smaller pool also changes which cell a draw lands on
  when the first cell is on-beat. This is meant.
- **One cell an idea:** the plain cell is the busy cell. The second draw is still taken, so a tune always takes five.
- **A figure over two chords:** in a phrase, the figure runs on across up to `statementChords` chords, the phrase's cell
  played once on each. A move into the second chord is counted from that chord's scale note nearest the note before, as
  a move across a chord is counted today. A phrase of one chord, or the odd chord of three, plays the figure's first
  moves.
- **Repeats:** `thrice` and its two companions read `repeatsMax`.
- **The variation** is skipped when a draw is over `variedOdds`. At 0 or 1 no draw is taken.
- **The window's room** is kept only for what the style can draw.
- **Landings** stay one note on the last chord's first slot. In a narrow window a landing may sit outside it, in the
  octave nearest the note before. The sweep allows this for a window under twelve semitones and for no other.
- After a skip the next move is still a step back, in every style.

### 1.5 Notes that ring (`carry`)

**On paper**

- `TuneNote` gains `over?: number`, the slots it rings into the next chord. `slot` and `slots` stay inside its chord.
- A carry must be on **both chords' step scales**, the same pitch in both. If the written note is not, the maker tries
  the note a step either side that is on both, nearest first, the lower on a tie, inside the window. **(measured)** On
  average 94% of a chord's step scale is also on the next chord's, never fewer than three notes.
- **If none fits:** a note with four slots or fewer before the change is not struck early. It is struck on the change,
  on the next chord's nearest scale note, for its `over` slots. A longer note ends at the change.
- A note of the next chord that would start while a carry rings is not struck; the figure's later moves are made all
  the same.
- **Nothing rings into the last chord of a progression.** Its landing has two forms (home and in the air), and an outro
  that borrows the tune swaps its last role, so no one note would be right for all. A carry there ends at the change.
  So nothing rings out of a pass or a section either.

**In bars**

- A sung note is one event, on the bar it starts in, with its whole length in `sixteenths`, past the bar line where it
  is that long. `cutInBars` no longer cuts and strikes again. This also changes Hymn at a hold of 4 (160 BPM and over).
- `MelodyEvent` gains `over?: number`: how many of its `sixteenths` fall in the next chord. The tune's bar alone writes
  it. The bar is worked out each measure and never saved.
- `chairEvents` takes `over` off the moved note's length and drops the field, so a harmony or a chair always stops at
  the change. It may ring over a bar line inside a chord.
- `tuneNeeds` counts a carry on both chords, so both reserve it.
- `isSungBar` reads the notes on paper, so a bar with a note ringing in from the bar before counts as sung.

**Developed**

- A calm change ties a note into the one before only where the two touch. No rest is ever filled.
- A busy change skips a note that carries. A held note inside its chord may be struck again, as today.

**The band under the silences.** `isSungBar`'s rule stays: a bar the tune leaves empty from its middle gives the band
its room back. The band answering in the gaps is what the room rule is for. In the first-cut cells such bars come only
from a landing's breath, from Groove's `clipped` at a hold of 1, and from the first or second bar of a chord at a hold
of 2. Retuning the room is phase 4's.

### 1.6 The weights and the attack cap (`attack`)

- `'song.character'` joins `SONG_PICK_KEYS` (`src/data/bands/bandKeys.ts`), a `PickBand<SongCharacter>`; `SongBands`
  gains `character`. Classic's weights are 1 each. The other thirteen themes carry the intent's table, with one
  change: Undertow is Hymn 1, Hook 0, Groove 3, Drift 6 (§7.1, ruling 2). Each has its line in
  [THEME_AND_ASPECT_SHEETS.md](../reference/THEME_AND_ASPECT_SHEETS.md)'s "Keys owned".
- No aspect may own the key, as with the other song keys.
- `singerAttackCap(bpm, weights)` reads the cells of the styles whose weight is over 0. `singerBands` takes the weights
  too, and its callers hand in the table they already read the tempo from.

| Theme | Cap now | Cap after | Heard? |
|---|---|---|---|
| Trench, Floe, Float, Undertow | 0.667, 0.545, 0.5, 0.375 s | the same | — |
| Classic, Thicket, Beacon | 0.375 s | 0.1875 s | yes |
| Wreck, Open Water | 0.462, 0.4 s | 0.231, 0.2 s | yes |
| Anchor, Shatter, Tidepool, Vent Field, Polar Low | 0.375 to 0.5 s | half | no: their bands top out at 0.03 s |

### 1.7 The draw (`draw`)

- Each song takes three draws, always all three, on its own stream `<world>:song:<placeName(place)>:character`:
  1. the song's character, on the theme's weights;
  2. whether its bridge differs: under `BRIDGE_CHARACTER_ODDS` (1/3);
  3. the bridge's character, on the theme's weights with the song's own set to 0. If nothing is left, the song's own.
- It reads the world's key, the song's place and the weights. It never reads the tempo or an earlier song, so an endless
  setlist can use it as it is. A new theme on a running world redraws, since its song bands change.
- `songFrom` puts the bridge's character on the bridge's **section plan** and on the section built from it, before
  `songStyles` reads either. `songFrom` and `songTunes` then agree by construction. A connector never carries one.
- `bandsKeyOf` includes the weights, or a song could be handed back in another theme's characters.
- `sameSong` does not read the character. It compares songs under Classic's bands, and the theme's weights may give
  others.
- **The pin:** `?pin=tune:hook` plays every tune of every song in that style, bridges too, whatever the theme's
  weights. It joins `PLACE_PARTS` (`src/utils/debugParams.ts`), so the world never opens on it; `pinFaults` names a
  value that is no character. The board's candidate still wins for its own type. The pin does not move the attack cap,
  so a pinned Hook in Trench sounds soft.
- **`?debug`:** the song line gains the character of the section playing, as ` · hook`, or ` · drift (song: hymn)` on a
  bridge of another. Developer text, not content.

### 1.8 The sweep (`sweep`)

- Sixteen positions a chord, one a slot. `RhythmStrip` draws whatever count it is given.
- Each tune is checked against its own style's record. Changed or new:

| Check | Hymn | Hook | Groove | Drift |
|---|---|---|---|---|
| `offbeat` (new): an idea's cells meet `offBeatCells` | yes | yes | yes | — |
| `carry` (new): a carry is on both step scales, is in both chords as read, and never enters the last chord | yes | yes | yes | yes |
| `space` (new): the tune's first note comes after its chord's downbeat | — | — | — | yes |
| `literal` (new): every statement but a varied last has one rhythm and one set of moves | — | yes | — | — |
| `grid`: a note is where its cell writes it | yes | yes | yes | yes |
| `breath`: silence after `landingSlots`, not the middle | yes | yes | yes | yes |
| `peak`: B over A, and an idea's top note in one statement | yes | — | — | yes |
| `step`, `shape`: read `openingAgainst`, `repeatsMax` and `statementChords` | yes | yes | yes | yes |
| `bars`: an event starts inside its bar; it may end past it | yes | yes | yes | yes |

- The report counts tunes by style, and lists faults by style.
- A maker's fallback (a kept flat idea, a figure turned at a narrow window) may fail `literal`, `step` or `peak`. The
  report gives a share for each; see §5.2 for what is acceptable.

### 1.9 The board (`board`)

- **A style pick** beside the song and type picks. The board plays that style's newest round. Marks and exports already
  carry the style.
- **Round 1 for each new style:** the centre is the shipped record; the ranges move `startOdds`, `moveOdds`,
  `variedOdds`, `window` and `spanMin`, plus `kindOdds` for Groove and Drift. `variedOdds` becomes a dial. The other six
  new fields are what a style is, not dials, and `DialName` leaves them out.
- `candidateFaults` follows §1.3's limits: the room check applies only to a style that can draw a moved kind, and the
  two-counts check only with two cells an idea.
- **The blind listen**, a second mode of the page:
  - Eight numbered rows for the picked song and type: candidates 1 and 2 of each style's newest round, in an order
    shuffled by a seed. "New set" takes the next seed. A faulty candidate gives way to the style's next one.
  - A row shows Play and four guess buttons. No style, dial, cell, family, rhythm or fault is on the page or in an
    element's label.
  - **Reveal** is enabled once all eight have a guess. It shows each row's style and the score.
  - Nothing is stored or exported. Leaving the mode clears it.
- The board's words stay in `src/board/boardWords.ts`.

---

## 2. Target File Structure

```text
src/
├── constants/index.ts               BRIDGE_CHARACTER_ODDS
├── types/song.ts                    SongCharacter; SongPin.tune
├── types/Robot.ts                   MelodyEvent.over
├── data/
│   ├── tuneTables.ts                cell entries, the new cells, `refrain`
│   ├── tuneCells.ts                 cellNotes; whether a cell has a note off the beat
│   ├── tuneStyles.ts                the seven fields; hook, groove, drift
│   └── bands/
│       ├── bandKeys.ts, resolveBands.ts, classic.ts, themes.ts    song.character
│       └── singer.ts                the cap by weights
├── engine/
│   ├── tuneMaker.ts                 §1.4; carries on paper; tuneNeeds
│   ├── tuneBars.ts                  §1.5; the calm and busy changes
│   ├── companySeats.ts              chairEvents and `over`
│   ├── songCharacter.ts             NEW: the three draws, pure
│   ├── songForm.ts                  songFrom, bandsKeyOf, songAt, pinFaults
│   ├── songPin.ts                   the pin's tune
│   └── songSingers.ts               isSungBar
├── systems/
│   ├── spawnSystem.ts, aspectDeal.ts    hand singerBands the weights
│   └── tuneSweep.ts, tuneSweepReport.ts
├── utils/debugParams.ts             `tune` in PLACE_PARTS
├── components/debug/hudLines.ts     the song line
└── board/
    ├── Board.tsx, boardRound.ts, boardWords.ts, RhythmStrip.tsx
    ├── blindSet.ts, BlindListen.tsx, BlindListen.css    NEW
    └── rounds/hook-01.ts, groove-01.ts, drift-01.ts, index.ts
docs/
├── MELODY_SYSTEM.md, SONG_SYSTEM.md, HARMONY_SYSTEM.md, LISTENING_BOARD.md
├── reference/TUNE_SHEET.md, reference/THEME_AND_ASPECT_SHEETS.md
└── todo/roadmap.md, todo/plan.md
```

Tests sit beside each file. `CLAUDE.md`'s reference lines change only if Crawford wants the characters named there.

---

## 3. Implementation Boundaries & Constraints

- **Always**
  - New draws on streams of their own; every tune the same for the same world, place, weights and pin.
  - Every sung note a slot of its chord, never a pitch string.
  - Style numbers in the record and the weights in the themes; neither in the maker.
  - New rhythm written as beat groups, with beats read from `TUNE_SLOTS_PER_BEAT`.
- **Ask first**
  - Changing a weight (§1.6), or a Hymn number.
  - Letting a carry reach the last chord, or letting one belong to the coming chord alone. The second is a Melody Logic
    change and Crawford's to make.
  - A note under two slots in any style but Hook.
- **Never**
  - A synth, a timer or an audio call outside `AudioEngine`. This phase schedules nothing new: a held note is a longer
    `sixteenths` on the path that exists.
  - A character saved, put in a link or shown to a listener.
  - A note from a reference tune. The three give traits only.
  - `src/board/` imported from the app.

---

## 4. Code Style & Architecture Conventions

```typescript
/** The characters of song `place` in the world `worldKey` (spec §1.7): three draws on the song's own stream, taken
 *  whatever is used, so a change of weights moves no other draw. Pure. */
export function songCharacters(
  worldKey: string,
  place: number,
  { weights }: PickBand<SongCharacter>
): { song: SongCharacter; bridge: SongCharacter } {
  const rand = alea(`${worldKey}:song:${placeName(place)}:character`);
  const [songDraw, differs, bridgeDraw] = [rand(), rand(), rand()];
  const song = characterOn(songDraw, weights) ?? 'hymn';
  if (differs >= BRIDGE_CHARACTER_ODDS) return { song, bridge: song };
  return { song, bridge: characterOn(bridgeDraw, { ...weights, [song]: 0 }) ?? song };
}
```

- Tables hold written rows only; functions that read them live beside them or in the engine. Pure modules read no store,
  clock or loading context: the weights are handed in.
- A style is handed to its readers, never looked up by a tune's id, except in the sweep (the board spec's §1.3).
- Comments name the spec section they carry out, as the files around them do.

---

## 5. Testing & Verification Requirements

### 5.1 Tests (Vitest, beside the file)

Tests import and call what they check. The round files' values, the board's words and the docs have no behaviour: each
gets a **Proof** line naming the read or the look.

| Behaviour | Test |
|---|---|
| A cell's entries | `cellNotes` on a rest, a held note and an over; every cell's groups fill the measure's; only Hook's cells hold a note under two slots |
| Every record is drawable | §1.3's limits over `TUNE_STYLES` |
| The off-beat rule | `tuneCells` over many streams, for each style: both ideas meet `offBeatCells`, with and without `taken`; Hymn still draws each on-beat cell |
| One cell, one rhythm | Hook's statements before the last share one rhythm and, away from a window's edge, one set of moves |
| Repeats | No note sounds more than `repeatsMax` times running, for each style; Hook reaches three over many streams |
| A figure over two chords | A Drift phrase of two chords is one figure, not the first chord's moves again |
| A carry | On both step scales; moved a step where the written note is not; on a made-up pair with nothing in common, an early note starts on the change and a long one ends there; none enters the last chord |
| A note under a carry is not struck | A next chord that starts on slot 0 after `off-push` |
| The reserve | `tuneNeeds` names a carry's note on both chords; over many worlds in every style each sung note is a slot of its chord, a carry of both |
| Held in bars | `tuneBar` at holds of 1, 2 and 4: one event, its full length, its `over`; nothing on the next bar for it |
| Chairs and the harmony stop at the change | `chairEvents` on an event with `over` |
| Rests survive development | At every calm position, nothing sounds where the paper rests; no busy change splits a carry |
| A bar rung into is sung | `isSungBar` on a bar whose only sound started in the bar before |
| The cap | `singerAttackCap` with and without Hook's weight; Trench, Floe, Float and Undertow as today; `spawnRobot` and the deal hand in the theme's weights |
| The draw | `songCharacters`: the same for the same key; a weight of 0 never drawn, bridge included; over many places each share near its weight and about a third of bridges other |
| A song and its singers agree | "songTunes after songOf writes nothing new", over worlds whose bridge differs; every other section has the song's character |
| Memo by weights | `songOf` in two themes that differ only in the weights gives two answers |
| The pin | `parsePinParam` and `songOf` under `tune:hook`; `pinFaults` on `tune:polka`; a candidate still wins its type |
| The sweep's checks | Each new check on a tune broken by hand, and on a sound one |
| The style pick | `Board` with a fake world plays the picked style's newest round |
| The blind listen | `blindSet` gives two of each style, the same for the same seed; no style name in the page before Reveal; Reveal waits for eight guesses; the score |

Tests that pin what this phase changes on purpose get new expectations, named in the commit: Hymn's cells and families
as the whole of the tables, lengths of 2 to 8 and even slots for every cell, eight positions, the cut at a bar line,
the halved caps.

### 5.2 The sweep (a read, not a test)

`npm run sketch:tunes` under Classic, Trench and Polar Low, before each gate. No fault in `slot`, `scale`, `grid`,
`bars`, `offbeat`, `carry`, `breath`, `landing` or `space`. For `step`, `shape`, `literal`, `peak` and `flat`, Claude
reports each style's share beside Hymn's today. A new style over 5% in any of them is a finding to show, not to pass.

### 5.3 The gates (by ear; Crawford's)

1. **Gate 1, on the board, after slice A.** In Kryndara:
   - he would keep at least one candidate of each new style;
   - he tells the four apart in the blind listen: six of eight right, each style named right at least once.

   If a new style fails, its marks and notes write its round 2, and the winning numbers go into `TUNE_STYLES`.
2. **Gate 2, in worlds, after slice B.** Kryndara, then Shatter, Trench, Thicket and Open Water, which between them lean
   on all four styles. He hears what kind of song each is, a bridge that changes (Claude finds him one), and nothing in
   the singer's attack or the band's level that bothers him.

Beside Gate 2, Claude reads the `?debug` underrun line and the voice count on a Hook chorus with a long release: eight
notes a chord on a two-second release is the most one singer has been asked to sound.

### 5.4 Success criteria

- Each song's character comes from its theme's weights, and no theme plays a style it weights at 0.
- Every idea in Hymn, Hook and Groove has a note off the beat.
- No note sounds in a measure whose chord does not hold it.
- Both gates pass, and `npm run build:types`, `npm run lint`, `npm test` and `npm run build` are clean.

---

## 6. Git & Workflow Context

- Crawford handles branches, pushes and PRs. Claude commits a task at a time on the branch he names.
- Two PRs, one a slice: `feature/tune-styles-board`, `feature/tune-styles-draw` (names his to change).
- Commit pattern: `feat(109): …`, `docs(109): …`, each naming its proof.
- This spec rides `docs/tune-styles-intent`, with the intent.

---

## 7. Rulings, Assumptions and What Is Deferred

### 7.1 The six questions, ruled

Crawford, 2026-12-30: "approved with all six recommendations". §1 to §5 are written to these rulings.

**Ruling 1. Does "off the beat" count the chord's beat or the clock's?** Below 80 BPM they are the same. From 80 up, a chord
lasts two bars, and most of Hymn's "off-beat" notes land on the clock's quarter notes.

- *The chord's beat:* one rule for every tempo. A tune is written without knowing the tempo, and moving the Tempo slider
  never rewrites it.
- *The clock's beat:* truer to the ear in fast themes, but tunes would depend on tempo, and Hymn has no cell that could
  pass from 80 BPM up.
- **Ruled: the chord's beat.** Groove and Hook have odd starts, so they stay off the clock's beat at 80 to 160.

**Ruling 2. Undertow and Hook.** The intent's table gives Hook 1 in 10, but allowing it at all would give every Undertow
singer the same 0.1875 s attack, where today they range from 0.2 to 0.375 s.

- **Ruled: Undertow's Hook is 0**, and the 1 goes to Drift: Hymn 1, Hook 0, Groove 3, Drift 6. Its slow swell is the
  theme. This replaces Undertow's row in the intent's table.

**Ruling 3. What passes the blind listen?** Eight tunes, two of each style; guessing gets two right.

- **Ruled: six of eight, with each style named right at least once.**

**Ruling 4. When does a note "belong to both chords"?**

- *Any note both chords can play* (their step scales): on average 94% of notes qualify, so nearly every carry works.
- *Only a main note (root, third, fifth, first colour) of the chord it rings into:* about 55% qualify. It sits better on
  the change, but more notes get moved or lose their push.
- **Ruled: any note both can play.** If a carry sounds sour on the board, tighten it then.

**Ruling 5. Drift's "two chords an idea".** An idea here already covers the whole progression. **Ruled: it means one
figure stretched over two chords.**

**Ruling 6. Hymn at 160 BPM and over.** A note that crosses a bar line is struck twice today. Seeded worlds reach this
only at the very top of Polar Low. **Ruled: it is held**, one rule for every style.

### 7.2 What Claude assumed

- The cells, the new styles' numbers and the new fields' values are first cuts, for Gate 1 to move.
- The intent's "nearly the same on every chord" means one rhythm and one set of moves, on each chord's own notes.
- An intro that plays the chorus, and an outro that plays the section before, follow that type's character.
- The blind listen uses the board's own rounds, so a style's round 2 changes what it plays.
- In slice A the weights exist before anything draws from them, so the board hears Hook with the attack it will have.

### 7.3 Out of scope (deferred)

- From the intent: Pulse and Crawford's list (a stage of its own); Fanfare, Chant, Cascade and Folk lilt (Stage 11);
  songs that never repeat; chords, development and swells by character; a chorus unlike its verse; a singer's sound by
  character; any listener control; the singer's room.
- An early landing: a carry into the last chord. It needs one note right for both landings and for a borrowing outro.
- A pentatonic or blue-note palette for Drift and Groove. The idea file names them; the intent does not ask for them.
- A theme or character pick for the blind listen, and any record of its results.
- Beat groups for a meter other than four: `meterGroups` still throws.
