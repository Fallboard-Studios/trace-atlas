# Phase Spec: The Chord Grammar — a world's chords built from rules, in keys of their own

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/data/chordRoles.test.ts src/engine/harmonySystem.test.ts src/engine/chordWalk.test.ts src/engine/songForm.test.ts src/data/songTables.test.ts src/engine/companySeats.test.ts src/engine/AudioEngine.test.ts src/systems/chordSweep.test.ts src/utils/debugParams.test.ts src/components/debug/hudLines.test.ts src/systems/catalogueRun.test.ts src/systems/lifecycleSim.test.ts`
> - The sweep (§1.15, §5.3): `npm run sketch:chords` (new), which writes `scripts/sketch/out/chord-sweep.md`
> - The song run, for the lengths that move: `npm run sketch:songs`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`. The pin (§1.13) is read on the dev server only, for example
>   `http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=verse:A:I-ii7-V-I`

**Status:** spec written 2026-12-07 from the confirmed intent
[docs/intent/chord-grammar.md](../intent/chord-grammar.md) (`interview-me`, 2026-12-07: nine questions and the
restate), after [the idea](../ideas/chord-grammar.md) (`idea-refine`, the same day). Roadmap
[102](../todo/roadmap.md#102-the-chord-grammar-a-worlds-chords-built-from-rules-in-keys-of-their-own), Stage 5 of
[plan.md](../todo/plan.md). **Approved on paper 2026-12-07. Slice 1, the sweep, is built on `feature/chord-sweep`
(the plan's Tasks 1 to 4, the same day), for Gate R1; slice 2, the walk, on `feature/chord-walk`, stacked on it
(Tasks 5 to 22, the same day), for Gate R2: the roles table, the keyed walks, the joins and their connectors, the
shapes without their small sections, the pin's `<type>:<key>:<roles>` and the `?debug` lines, every chord on the
stepping stone (§0) and every section at the high band (`BAND_UNTIL_DIAL`). Both are merged (PRs #687 and #688,
2026-12-08), with Crawford's Gate R2 strikes (the plan's Task 23). Slice 3, the recipe, is built on
`feature/chord-recipe` (the plan's Tasks 24 to 30, 2026-12-08), for Gate R3: every chord voiced by `voiceChord`
from its role, key and colours (§1.9), spelt by §1.10, the stone and the twelve rows gone from the code; the ladder
from chord tones; the sweep's slot reasons and its `scale`, `tone` and `name` checks; the system docs and the sheet
on the recipe. Until the dial every chord takes two colours (an intro that plays the chorus one), the back slots are
plain root, third, fifth (led from the chord before at Task 34) and every slot is a chord tone (the bridge tones at
Task 35, gone from the slots at Task 38d). Gate R3 read by Crawford (2026-12-08) and his one strike built (the plan's Task 31): `III7` a dominant 7
flat 9, its flat nine back (§1.9); the major recipe's 6/9, the spellings and the ladder kept. Not merged. Slice 4,
the dial, is built on `feature/chord-dial`, stacked on it (the plan's Tasks 32 to 39, 2026-12-09), for Gate R4:
each section's dial and band read off the song map in the theme's bands (§1.6), the walks, colours, key moves and
breaths in them; the slot order drawn (§1.16); the back slots kept and picked, with passing tones in the key for a
diatonic chord (§1.9); the bridge column on a chord's last bar, since Task 38d a raise of the plain note on its last
two beats, not a row (§1.11); the sweep's dial
columns and checks; the docs. Not merged. Where the build moved from this spec is in §8, "As built".** The plan
([docs/tasks/CHORD_GRAMMAR.md](../tasks/CHORD_GRAMMAR.md), 41 tasks in four slices) was written the same day on this
spec's defaults, and Crawford then answered §7.4's fifteen questions in an interview over it: **every default kept**
(minor keys were raised under Q5 and withdrawn: "no minor key for now at least"); §7.1's three assumptions kept;
§7.2's A1 to A25 and §7.3's numbers left as drafted for Gates R2 to R4 to strike; the plan's own fill-ins (its Open
Questions 16 to 27, among them one fixed band, `high`, for the walk and recipe slices) accepted. The build starts at
the plan's Task 1 on `feature/chord-sweep`, branched from `main` once this branch is merged.

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-07 on `docs/chord-grammar-intent`
(b1eb3e07, on `main` at c1eefe8e with roadmap 101 merged and archived). No number new to this spec is measured: every
rule in §1.3 to §1.12 is a first cut, and the sweep (§1.15) reads them on paper before anything is heard.

**One thing found while writing it, which moves the intent's lean on the slice order** (§0, Q1). The intent leans to
"the keyed walk and the connectors" before "the voicing recipe". A walk in A needs a Bm7, and today's table has no
chord in A. So the walk's slice plays today's twelve rows read as roles in C and **transposed** to the section's key, a
stepping stone of one small function that the recipe's slice replaces. The order is kept; the stone is named.

**The words.** The song form's, How busy's and the catalogue's stand (a section, a shape, the setlist, the hold, a
pass, the rating, fullness, the group in front, the pin, the break, an ending, the ending chorus, the doubled
chorus). This spec adds these, each plain:

- **A key** is a major key named by its tonic: one of twelve. **Not** the world's key: in the code and the docs
  "the world's key" (`worldKey`, `x:y`) is the coordinate string the setlist is drawn from. Here "a key" is musical
  and "the world's key" is always written in full.
- **A role** is a chord named relative to a key in roman numerals (`I`, `ii7`, `V7`, `bVII`, `Isus`): the same role
  is a different chord in every key.
- **The roles table** (the moves table) is the written list of roles, each with its quality, its distance from home,
  the section types it may appear in and the roles that **can come next**. **A move** is one role followed by another
  the table allows.
- **A walk** is a seed stepping through the table from a chord to the next, one move a chord, for a section's chord
  count. **A written progression** is a key and a roles string, `A · I ii7 V I`, which is what a walk produces and
  what the pin takes.
- **A chord** is a role in a key: a name (`Bm7`) and eight notes built by **the recipe** for its quality. **The
  skeleton** is slots 0 to 2 (the bass, the fifth, the third or fourth); **the colours** are slots 3 and 4; **the back
  slots** are 5 to 7, colour and passing tones, each keeping the chord before's note on a draw (§1.9, Tasks 38a and
  38b).
- **A chord tone** is a note of the chord's own name; **a bridge note** is a written note, off key allowed, that on the
  last two beats of a chord's last bar raises the plain note it sharpens wherever it sounds, to lead into the next
  chord (§1.11; drafted as a bridge tone in the back slots, moved at Task 38d). **The ladder** is a chord's distinct
  chord tones in rising order, which the chairs and the pitch step walk.
- **The dial** is one rating a section, read off the song map, that sets how far from home its walk may go, how many
  colours its chords take, and how far its key may move from the section before. **A band** is the dial's range: low
  (0 to 33), mid (34 to 66), high (67 to 100).
- **A connector** is a short section of two to four chords written between two sections only where their join needs
  one, or now and then for breath. The four small section types survive as a connector's name.
- **The sweep** is the harness that prints a hundred worlds' songs as written progressions, chord names and eight
  notes with the reason on every slot, for Crawford to read before any listen.

---

## 0. Scope check

The intent is one roadmap item in slices, "the sweep rerun on each, the listen at the end" (his: "one item in
slices"). Its pieces are testable apart and build on one another in one direction, so they are mapped, and the map
and the order are the first thing to review.

| Module id | What it is | Depends on |
|---|---|---|
| `sweep` | The harness that prints a world's setlist by section as written progressions and chord names, every chord's eight notes with the reason on each slot, every connector marked, with the checks and the tallies; written first on today's twelve rows and twelve progressions | — |
| `walk` | The roles table, the keys, the walk, the written progression, the connectors and the reshaped song form: verse first, then chorus, the small sections as connectors, the intro and outro as variants; the deal, the alike rules, the pin and the `?debug` lines on written progressions | `sweep` (to be read) |
| `recipe` | The voicing recipe per quality (role + key → eight notes), the spelling, the chord-tone mark on each slot, the ladder from chord tones only; replaces the twelve rows and the walk's transposition | `walk` |
| `dial` | The rating as the dial: the bands for distance from home, colours and key moves; the slot order drawn; the back slots kept and picked, with their passing tones (voice-led as drafted; §8); the bridge column read on a chord's last bar | `walk`, `recipe` |

Build order: `sweep` → `walk` → `recipe` → `dial`. **Four slices, one branch and one PR each** (§6), the sweep rerun
and read by him at the end of each (Gate R), and the listen (Gate L, 101's done line) after the fourth. One spec,
because every slice is judged by the one sweep and the one listen. Q1 asks whether the order stands.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **A chord is a row of eight note names.** `HARMONY_PALETTES` ([harmonySystem.ts](../../src/engine/harmonySystem.ts))
  holds twelve rows, read by number through `chordRow(row)`; `CHORD_ROW_COUNT` is its length. The rows are hand
  voiced, most on C (C maj9, C sus, Dm7, G7/F, G add 9, Am11), the rest away (B♭ 6/9, B♭ sus, A♭ maj7 ♯11, D♭ maj7,
  B9, E7 altered). Slots 3 and 4 hold the colours; slots 5 to 7 repeat the triad.
- **A progression is row numbers.** `PROGRESSIONS` ([songTables.ts](../../src/data/songTables.ts)) holds twelve
  `{ id, chords, sections }`: rows in playing order and the section types each is tagged for. `SongSection` carries a
  `progressionId`; `rowsOf(id)` in `songForm.ts` looks the rows up; `chordRowAt(song, measure, env)` gives the row a
  measure plays (chord `floor((measure − start) ÷ hold)`, round the progression), and `stepNotes` in `AudioEngine.ts`
  reads `chordRow` of it. The `?debug` chord line and `stepNotes` are `chordRow`'s only live callers.
- **The deal** (`dealOf`, `dealtFor`) shuffles each type's tagged progressions on the setlist's stream and hands the
  opener and the slots their turn; verse, chorus and bridge step on past one the song already has. `sameSong`
  compares shape, ending, each section's `progressionId` and passes; a slot alike to an earlier one redraws, up to
  `SLOT_REDRAWS_MAX` (100).
- **Four shapes, nine section types.** `OPENER` is intro · chorus · verse · chorus · outro; `SHAPES` are `two-verses`
  (intro · verse · verseOutro · chorus · verse · verseOutro · chorus · outro), `bridge` (intro · verse · chorusIntro ·
  chorus · bridge · chorusIntro · chorus · outro) and `back-to-verse` (verseIntro · verse · chorus · chorusOutro ·
  verseIntro · verse · outro). The four small sections are fixed parts of a shape, each with one progression of two
  chords tagged for it, one pass, a cast row that borrows (`CAST_ROWS`) and no row in `MAP_ROWS` (their map is a
  line between the drawn sections either side, `sectionMapsOf`).
- **The pin** (`parsePinParam`, [debugParams.ts](../../src/utils/debugParams.ts)) reads `<type>:<id>`, `end:<kind>`
  and `double`, splitting a part at its first colon; `pinnedProgressions` in `songForm.ts` matches the id against
  `PROGRESSIONS`; `firstShapeFor` picks song 0's shape as the first that holds every pinned type; `pinFaults` names
  what is ignored.
- **The `?debug` lines** ([hudLines.ts](../../src/components/debug/hudLines.ts)): the song line ends
  ` · pin <type>:<id>`; the chord line is `chord 2/4 · lift · row 4 · G D B A B D A G`, and in the break
  `chord held · close · row 0 · C G E D B C E G`.
- **The ladder and the step read a row's distinct pitch classes,** every slot alike: `chordLadder(palette)` is the
  slots of the row's distinct classes in rising order (four to six rungs today), which `chairSlot`
  ([companySeats.ts](../../src/engine/companySeats.ts)) walks for a chair, and `stepInPalette` walks for a pitch
  step. A note in slot 7 is a rung every second chair can land on.
- **The melody weights** (`NOTE_INDEX_WEIGHTS`, 0.35, 0.2, 0.15, 0.1, 0.07, 0.06, 0.04, 0.03) put 70 % of a weighted
  pick on slots 0 to 2, 17 % on 3 and 4, 13 % on 5 to 7.
- **The song map and the rating.** `songMapOf(worldKey, place, bands)` is two to four points along a song, spaced in
  chords; `sectionMapsOf` gives each section its map from the song's plus its type's lean and tilt (`MAP_ROWS`);
  `ratingAt(section, measure)` is the rating on a bar. The bands are the theme's; `songOf` itself reads no bands.
- **The tests that hold the tables** (`harmonySystem.test.ts`, `songTables.test.ts`): every row eight names, each a
  letter with only sharps or only flats after it; four to six distinct notes; no two rows alike; the twelve rows
  pinned as rows 0 to 11; every progression's rows real; a progression for every type a shape plays; all nine types
  used between the shapes.
- **The runs.** `catalogueRun.ts` tallies the deal, the roll, the lengths, the endings and the break over the song
  sim's worlds; `npm run sketch:songs` prints it. The 121-world grid and the three preset worlds (Kryndara 12, 68;
  Vessport Null −84, 131; Halcyon Drift 143, −57) are the harnesses' worlds.
- **The three streams** `${worldKey}:song:setlist`, `:song:slot:${i}`, `:song:opener`, and How busy's three keyed on
  the song's place ([PROCEDURAL_GENERATION.md](../PROCEDURAL_GENERATION.md)).

### 1.2 The shape of it

```
the roles table (roles · quality · distance · sections · can come next · ends · bridge notes), written once
        │
the world's key + the theme's bands ──▶ the setlist (size, the shapes' order), as today
        └─ a song, at its place: the verse's key (even, of twelve), then its walk; the chorus's key from the
           verse's by the chorus's dial, then its walk; the bridge's likewise; the intro and the outro as variants
           (or their own walk, 1 in 4); then the joins in song order: direct, or A CONNECTOR of 2 to 4 chords
                └─ every chord of every section built by THE RECIPE: role + key + the chord before + its
                   song's draws → a name and eight notes (skeleton and colours by the dial, in a drawn order ·
                   back slots kept and picked: colours, passing tones), each slot marked chord tone or not
                   (a passing tone); the written progression `verse in A · I ii7 V I` is the label
                        └─ laid on the measure tick, as today: bars = chords × hold × passes; connectors borrow
                           and draw no map, as the small sections do
                                 │
                 ┌───────────────┼──────────────────────────────────┐
          stepNotes reads    the chairs walk the         the ?debug chord line and the sweep
          chordAt(...).notes ladder of chord tones       print the written progression, the
          (a last bar's last  only                       role, the name, the notes and the
          two beats raised)                              reason on every slot
```

Two kinds of fact, as today:

- **Worked out from the world's key and the theme, never stored:** every song's keys, walks, connectors and chords.
  A song keeps them each time it comes round, because they are part of the song (drawn at its place).
- **Laid once and kept** on `Locale.song`: nothing new. A connector is laid as a small section is.

Nothing is saved, linked or shown to a user. **Melody Logic holds, reshaped:** a melody stores slots 0 to 7; a
written progression stores a key and roles; a chord's letters are worked out from them and never written by hand,
saved or linked (§1.16, Q13).

### 1.3 Keys, and the written progression

- **Twelve keys, major, named by tonic:** `C Db D Eb E F Gb G Ab A Bb B` (black keys as flats, so a key's name
  never holds `#`, which ends a URL; Q6). No minor keys at launch: a section that wants to sit dark starts on `vi7`
  and stays near it.
- **Roman numerals are relative to each section's key.** `I ii7 V` in A is A, Bm7, E; in D it is D, Em7, A. The
  roles table is written once (§1.4); the key on the section turns a role into a chord.
- **C is nobody's home.** A section's first chord, a connector's path and a song's last chord are the table's and the
  seed's. The verse's key is an even draw of the twelve; the chorus's and the bridge's are drawn from the section
  before them (§1.6). No chord is required anywhere.
- **A written progression** is `{ key, roles }`: a key name and a list of role names in playing order. Its label is
  `<type> in <key> · <roles>`, `verse in A · I ii7 V I`. The label is what the alike rules compare, the sweep prints
  and the `?debug` song line shows; its pin form is `verse:A:I-ii7-V-I` (§1.13). The seed that drew it exists
  underneath and nothing reads it.

### 1.4 The roles table (first cut, Claude's; Q3)

One row a role. A move is allowed where the next role is on the row's "can come next" list and both roles are
within the dial's distance band (§1.6). Even odds among the roles allowed. Fifteen roles, three to ten targets
each. The chord column is the role in C, for reading only.

| Role | In C | Recipe | Distance | Sections | Can come next | Ends |
|---|---|---|---|---|---|---|
| `I` | C | major | 0 | all | `ii7` `iii7` `IV` `V` `V7` `bV7` `vi7` `bVII` `Isus` `VI` | yes |
| `Isus` | C sus (F over C) | sus | 0 | all | `I` `IV` `V` `ii7` `bVII` | yes |
| `ii7` | Dm7 | minor 7 | 1 | all | `V` `V7` `bV7` `IV` `I` `iii7` `bVII` | no |
| `iii7` | Em7 | minor 7 | 2 | verse, bridge | `vi7` `IV` `ii7` | no |
| `IV` | F | major | 1 | all | `I` `V` `V7` `bV7` `ii7` `vi7` `bVII` `Isus` | yes |
| `V` | G | major | 1 | all | `I` `vi7` `IV` `Isus` `bVI` | no |
| `V7` | G7 | dominant 7 | 1 | all | `I` `vi7` `bVI` | no |
| `bV7` | G♭7, the tritone substitution for G7 | dominant 7 | 1 | all | `I` `vi7` `bVI` | no |
| `vi7` | Am7 | minor 7 | 1 | all | `IV` `ii7` `V` `bVII` `iii7` `I` `II7` `III7` | yes |
| `bVII` | B♭ | major | 2 | chorus, bridge, intro | `IV` `I` `bVI` `bIII` `V` | no |
| `bVI` | A♭ | major 7 | 3 | chorus, bridge | `bVII` `V` `bIII` `IV` | no |
| `bIII` | E♭ | major | 3 | bridge, verse | `bVII` `bVI` `IV` `I` | no |
| `VI` | A | major | 3 | verse, bridge | `ii7` `IV` `bVII` `II7` `III7` | no |
| `II7` | D7 | dominant 7 | 2 | bridge, chorus | `V` `V7` `bV7` `IV` | no |
| `III7` | E7, the secondary dominant of vi7 | dominant 7 | 3 | verse, chorus, bridge | `IV` `ii7` `bVII` `vi7` | yes |

- **Two moves added at Task 5 (2026-12-07):** `I → VI` and `vi7 → II7`. As first drafted no role listed `VI` or
  `II7` as a next, so neither could ever be reached, and §5.1's "every role reachable from every other within three
  moves" failed on the table's first run. `I → VI` is the I–VI–ii–V turn; `vi7 → II7` is Am7 to D7 on the way to G.
  Both are Claude's, for Gate R2 to strike.
- **Two roles added at Gate R2 (Crawford, 2026-12-08):** `bV7` (G♭7 in C, the tritone substitution for `V7`, reached
  from `I`, `ii7`, `IV` and `II7`) and `III7` (E7 in C, the secondary dominant of `vi7`, reached from `vi7` and `VI`,
  which also gained `II7`; `Isus` gained `bVII`). On the stepping stone `bV7` is row 4's II7 shape moved to its root
  and `III7` is written by hand with a flat nine last, for now ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md)).
- **Distance from home** is in four steps: 0 home, 1 the key's own chords, 2 the edge (the chords a key borrows
  most), 3 away. The dial's band caps it (§1.6).
- **Sections** says where a role may be the walk's pick. A connector may use any role (its job is to get somewhere).
  "all" is intro, verse, chorus, bridge and outro.
- **Ends** marks the roles a song may end on (§1.8's outro swap). Any role may start a section ("Anything may start
  on away from home. A verse can start on a VI major chord if it needs to").
- **The bridge column** (§1.11) sits on a move, not a role: `IV → V: #4`, `V → vi7: #5`, `I → ii7: #1` are the three
  first cuts (written as degrees of the key).
- A move written as where it lands (`I → bIII`), never as a distance, so a walk can never arrive off the sheet.
- **Today's twelve rows** survive as the recipes' worked examples in the docs (`C maj9` is `I` in C at two colours,
  `Am11` is `vi7` at two) and as the walk slice's stepping stone (§0); the table itself goes with the recipe slice.
  Row 3 (G7 over F), row 8's ♯11 and row 11 (E7 altered) have no role and go (the intent: no altered chords, every
  note from the chord's own scale).

### 1.5 The walk

Per section type, once a song (his "correct": a chorus returns as itself).

1. **The chord count** is an even draw: verse and chorus 4 to 6 (4 to 8 until Gate R2); bridge 4; a connector 2 to 4 (§1.7); an own-walk
   intro 3 or 4; an own-walk outro 4. (The passes rule is unchanged: `passChoices` reads the count.)
2. **The first chord** is an even pick among the roles tagged for the type within the band. Any role; home is not
   favoured.
3. **Each next chord** is an even pick among the roles on the previous role's list that are tagged for the type and
   within the band. A chord may not repeat its predecessor (no `I I`); a role may recur later in the walk.
4. **A section's walk is a cycle:** a pass restarts it, so its last chord must have its first on its list. The last
   chord is picked among the roles that follow the one before it *and* lead to the first; if that set is empty the
   walk is drawn again from its stream, up to `WALK_REDRAWS_MAX` (20), then falls back to `I IV V I` in the key and
   the sweep marks it. A section of one pass (an outro, a connector) needs no cycle.
5. **Verse, chorus and bridge differ:** a chorus or bridge whose roles string equals an earlier one of the three in
   the same song is drawn again (the same bound). Key is ignored in the comparison (the same roles in another key
   is the same tune transposed; Q9).
6. **Its stream** is `${worldKey}:song:${placeName}:walk:${type}`, one a section type a song, so the slot's own
   stream keeps its fixed draws (passes, ending, doubled) and a redraw of the walk moves nothing else.

### 1.6 The dial

The rating is the dial, loosely (the idea session, confirmed). One reading a section, so the character moves by
section and a chord's eight notes hold for the section (Q2 has the per-bar alternative).

- **A section's dial** is the song map (`songMapOf(worldKey, place, bands)`, the theme's bands) read at the
  section's centre, the sections spaced evenly along the song by count (not chords: the walk has not happened yet),
  plus its type's lean from `MAP_ROWS` (intro −10, verse −5, chorus +10, bridge −5, outro −10), kept inside 0 to
  100 and rounded. A connector reads the dial of the section it leads into. How busy keeps reading the same song map
  by chords, bar by bar, for fullness: two readings of one map, one coarse, one fine.
- **So the chords follow the theme's bands,** as the maps do: a `fall` theme opens rich and plains out. `songOf`
  gains `bands` (Classic's when absent, as `SongEnv` does), and the built songs (walks, keys, joins and chords) are memoised on the
  world's key and the bands; the setlist's own draws (its size, the shapes' order, each slot's passes, ending and
  doubling) read no bands and stay memoised on the key alone (the plan's OQ19). A theme changed on a live world reaches the chords from the next section laid, as it reaches the maps. (As built it reaches the playing section's chords at once, and where the new bands lay other connectors the section's place in the song slips: §8.)

| Band | Dial | Distance allowed | Colours | Key move at a join (§1.7) | Breath connector odds |
|---|---|---|---|---|---|
| low | 0 to 33 | 0 and 1 (the key's own) | 1 | kept | 0.4 |
| mid | 34 to 66 | up to 2 | 1 or 2 (a draw) | kept 2 in 3, else one step round the circle of fifths | 0.25 |
| high | 67 to 100 | up to 3 | 2 | kept 2 in 3, else up to three steps | 0.1 |

All first cuts (§7.3, Q4). Busy and rich become one dial: a full chorus is a coloured one; a thin intro bridges less.

### 1.7 The form: verse, then chorus, then the joins

His words (2026-12-07): "we should write the verse, then the chorus, then we add verse intro/outros and chorus
intro/outros as needed … intros and outros are not required. songs also have intros and outros."

**The order of the walk,** whatever the shape's order: the verse's key (even, of twelve) and walk; the chorus's key
from the verse's and its walk; the bridge's key from the chorus's and its walk; the intro and the outro (§1.8); then
the joins in song order.

**A key move** happens only between the verse and the chorus, and between the chorus and the bridge, by the dial of
the arriving section's type (§1.6's table): kept, or drawn evenly among the keys within the band's steps round the
circle of fifths **that share a chord with the key before** (a chord of one key, by its roles, with the same root and
third as a chord of the other). The same key is kept more often than not (his "correct"), so a key change is an event
in a song. Drawing from any of the twelve was laid out and not taken.

**The shapes** keep their verses, choruses, bridge and song intro and outro, and lose the four small sections:

| Shape | Was | Now |
|---|---|---|
| `opener` (song 0) | intro · chorus · verse · chorus · outro | the same |
| `two-verses` | intro · verse · verseOutro · chorus · verse · verseOutro · chorus · outro | intro · verse · chorus · verse · chorus · outro |
| `bridge` | intro · verse · chorusIntro · chorus · bridge · chorusIntro · chorus · outro | intro · verse · chorus · bridge · chorus · outro |
| `back-to-verse` | verseIntro · verse · chorus · chorusOutro · verseIntro · verse · outro | verse · chorus · verse · outro |

The roll (ending, doubled chorus), the ending chorus in the outro's place, the doubled chorus and the break are
untouched (§1.17). `back-to-verse` opens cold on its verse (Q8).

**A join is direct or connected.** For each pair of sections in song order, with L the leaving section's last chord
and F the arriving section's first (both concrete chords: a root and a quality):

1. **Direct** when the table, read in the arriving key (L named as a role of that key where it is one) or in the
   leaving key (F named as a role of it where it is one), has a move L → F. Nothing is written. Two choruses in a
   row (a doubled or ending chorus after a chorus) are one section's loop and always direct.
2. **Needed** otherwise: a connector of 2 to 4 chords is searched breadth first over the table: from L in the leaving
   key; a chord that is a role in both keys may switch the reading to the arriving key; the path ends on a chord with
   a direct move to F in the arriving key. Among the shortest paths the seed picks evenly
   (`${worldKey}:song:${placeName}:join:${fromType}-${toType}`, so a join that recurs in a song gets the same
   connector). The distance band is the arriving section's; if no path is found inside it the band is lifted to 3 and
   the sweep marks the connector `lifted`; if none at 4 chords, the connector is `V7 → F`'s key's V7 in the arriving
   key when F is its I, else the arriving section's last two chords (which lead to F by its cycle) and the sweep
   marks it `borrowed`.
3. **Breath:** at a direct join the seed may still write a two-chord connector, by the arriving section's band
   (§1.6's odds), walked in the arriving key to a chord that leads to F. So songs do not all compress to
   verse-chorus-verse-chorus (Claude's addition, confirmed with the rule).

**A connector's name and players.** After a verse it is a `verseOutro`, after a chorus a `chorusOutro` (both borrow
the section before, so its players play on through the join, as today); after an intro or a bridge it is the
arriving section's intro, `verseIntro` or `chorusIntro` (borrowing next, so the arriving players come out early, as
today's `bridge` shape has it). The cast rows and `MAP_ROWS` are unchanged: a connector borrows, lays no groups of its
own, draws no map and is a line between its neighbours; its chords count in the song's chords for the song map's
spacing. Nobody comes out for a connector. Its passes are 1. So every one of the nine section types is still heard
somewhere, but none of the four is in a shape (the table test that held that moves: §5.1).

**A connector does not go through C or any required chord.** It joins on a chord both keys own, or borrows from the
arriving section, as above. **The exit column** of the idea doc (a per-type rule for what a section's last chord
wants) is replaced by this: the join is read from the two sections' actual chords and keys.

### 1.8 A song's intro and outro

- **The intro** is the chorus's written progression (its key and roles) 3 times in 4, voiced at the low band's
  colours whatever the dial says (plainer: the listener hears the chorus coming); 1 in 4 its own walk of 3 or 4
  chords in the key of the section after it. `PASSES_INTRO` (2) stands. An intro borrowed from the chorus is in the
  chorus's key and needs no key move; it still takes a join to the verse by §1.7.
- **The outro** is the written progression of the section before it (a chorus in three shapes, a verse in
  `back-to-verse`) 3 times in 4, its last role swapped for one marked **ends** that the role before can move to, in
  the order `I`, `vi7`, `IV`, `Isus`; if the last already ends it is kept; if none is legal it is left and the sweep
  marks it. 1 in 4 its own walk of 4 chords in the key before it, ending on an ends role. One pass. Not pinned to any
  key or chord.
- The two draws (variant or own) come from `${worldKey}:song:${placeName}:walk:intro` and `:walk:outro`.
- A slice (the first two or three chords held, the last two to land) was laid out and not taken; it stays the fix
  for an outro that sounds like a fifth chorus, if the listen finds one.

### 1.9 The voicing recipe and the ladder

A role and a key name a chord; the recipe for its quality turns it into eight notes. Six recipes (the five
drafted, and `III7`'s dominant 7 flat 9 added at Gate R3); "add 9" and "6/9" are the major recipe at one and two
colours.

| Quality | Skeleton 0 · 1 · 2 | First colour | Second colour | Scale (the wrong-note guard) |
|---|---|---|---|---|
| major (`I`, `IV`, `V`, `bVII`, `bIII`, `VI`) | root · fifth · third | the ninth | the sixth | the major scale on the root |
| major 7 (`bVI`) | root · fifth · third | the major seventh | the ninth | the major scale on the root |
| minor 7 (`ii7`, `iii7`, `vi7`) | root · fifth · minor third | the seventh | the eleventh | dorian on the root |
| dominant 7 (`V7`, `bV7`, `II7`) | root · fifth · third | the seventh | the ninth | mixolydian on the root |
| dominant 7 flat 9 (`III7`, Gate R3) | root · fifth · third | the seventh | the flat ninth | phrygian dominant on the root |
| sus (`Isus`) | root · fifth · fourth | the ninth | the sixth | the major scale on the root |

- **Slots 0 to 2 are the skeleton:** a tune leans on them (70 % of a weighted pick). Fixed as drafted; as built
  (§1.16, the plan's Task 36a) a chord's root and fifth swap on a draw under `SLOT_ORDER_ODDS.rootFifth` (0.15), and
  slots 2 to 4 take another order under `SLOT_ORDER_ODDS.upper` (0.4), the one that keeps the most of the chord
  before's notes in place.
- **Slots 3 and 4 are the colours the dial admits** (§1.6): one colour fills slot 3 and slot 4 repeats the third
  (or fourth); two colours fill both. So every chord has four or five distinct notes; the table test's four to six
  holds.
- **Slots 5 to 7 are for colour and passing tones** (Crawford 2026-12-09, plan Tasks 38a and 38b; they were voice-led
  to the nearest chord tone until then, and gathered onto one note). Each back slot, on a draw of its own under
  `BACK_KEPT_ODDS` (one half), keeps the note it held in the chord before where the new chord has that note among its
  own; the slots that do not are picked in turn from what is left, no note twice in slots 5 to 7: the chord's colours
  first (only its own: a chord at one colour never takes the second), then its passing tones, then its root, third
  (or fourth) and fifth, each group in an order its song draws. A kept note is spelt as the new chord spells it. A
  section's first chord keeps from its last (the cycle), so passes flow; a connector's first chord from the chord it
  leaves; a chord with no predecessor (a pinned progression read alone, a test fixture) keeps nothing. The draws, a
  keep and a pick a back slot, are on the song's own stream `<world>:song:<place>:back:<source>`, its source as the
  slot order's (§1.16). No back slot holds a bridge note (§1.11, Task 38d).
- **A passing tone** (Task 38b) is a note of the scale its chord passes on that is none of its recipe's tones, and
  not one its recipe takes out (the third of a sus chord, `TAKEN_OUT`). That scale is the key's major scale where the
  chord is diatonic to its key (`I`, `Isus`, `ii7`, `iii7`, `IV`, `V`, `V7`, `vi7`; Task 38c, Crawford 2026-12-09:
  "keep passing tones in the key for diatonic chords"), else the chord's own (`passingScale`). At most one of a chord's passing tones sits a half step from another of
  its notes (a rub); a note off the scale (E♭ over C major) is never one. Marked off the chord (`tones` false), so
  the ladder and the pitch step skip it; a melody's index 5 to 7 plays it.
- **Every slot is marked** chord tone or not (`tones: boolean[8]`): a passing tone is not. **The
  ladder is built from chord tones only:** `chordLadder(notes, tones)` skips the rest, so the chairs and the pitch
  step never land on one.
- **Every other note is from its chord's own scale,** by the table above: the sweep's check and a table test. No
  altered chords at launch but `III7`'s flat nine (Gate R3, Crawford 2026-12-08, plan Task 31), which the walk hears as
  the dominant 7 it is built on (`heardAs`, `chordWalk.ts`), so `III7` of one key is `II7` or `V7` of another.
- **The walk slice's stepping stone** (§0): until the recipe lands, a role in C is one of today's rows (`I` row 0,
  `Isus` row 1, `ii7` row 2, `V` row 4, `vi7` row 5, `bVII` row 6, `bVI` row 8, `bIII` row 9 moved, `V7` row 3's G7
  without the F, `iii7`, `VI`, `II7` voiced by the catalogue's rule) transposed to the section's key by
  `transposeRow(row, semitones)` with the spelling rule below. Replaced whole by the recipe; nothing of it is kept.

### 1.10 Spelling (Q6)

A chord's notes are spelt from its root: the root's letter, then each chord tone by its letter step from the root,
the accidental following (a third above B is D♯; a third above B♭ is D). A black-key root is tried flat first
(`Db Eb Gb Ab Bb`), then sharp (`C# D# F# G# A#`); the spelling with no double accidental and none of `Cb Fb E# B#`
wins; when both qualify, the key's side decides (the sharp keys G, D, A, E, B spell sharps; the flat keys F, B♭,
E♭, A♭, D♭, G♭ and C spell flats). So G♭ major is `Gb Bb Db`, F♯ minor 7 is `F# A C# E`, E major is `E G# B`. One
kind of accidental a row, but a flat ninth keeps its flat over a sharp third (`III7` in F is `A E C# G Bb`; Gate R3),
as the table test holds. The `?debug` line and the sweep print names as spelt; `pitchClass`
reads either.

### 1.11 The bridge column and the last bar

- **Written only, never invented.** A move's bridge notes are degrees of the key (`#4`), one to three a move, on a
  handful of moves. The three first cuts are in §1.4. (A passing tone, §1.9, is drawn, not written: it is the
  chord's own, on any bar; a bridge note is the move's, on its last.)
- **Where they sound** (Crawford 2026-12-10, plan Task 38d: "Instead of having the raised note as an option to play
  regularly, it should instead alter any occurrence of the unraised note during the last two beats of the last
  measure of the first chord"): on the last two beats of the last bar of the leaving chord's hold (`BRIDGE_BEATS`,
  2: steps 9 to 16), every note that would sound the bridge note's **plain note** (the degree without its sign, `#4`
  in C: F) sounds the bridge note (F♯), whoever plays it: its own melody, a group's part, a chair. No slot holds a
  bridge note; the chord's notes and marks stay its own on every bar. `chordAt` returns the chord's raises
  (`leaving`, each `{ plain, bridge }`) on its last bar, and `stepNotes` raises a note struck on beats 3 and 4 after
  its pitch step (`raisedNote`, the octave carried where a raise crosses C). With the first cut each bridge note
  raises the root of the chord being left, so the raise always has a note to act on.
- **His three readings, taken with his "Yes" (2026-12-10):** only a note that **starts** on those two beats is
  raised, and one struck before them that still rings keeps its pitch; **a hold of 1 raises too** (the reason the
  column skipped it, the whole bar the row, is gone); and Melody Logic's clause (§1.16).
- **Gated by the band, not by section type** (Q10): no bridge notes at low; at mid and high as written, at every hold.
- (Drafted, then built at Task 35 and replaced at Task 38d: the bridge notes in slots 5 to 7 for the whole last bar,
  marked off the chord, and none under a hold of one bar; a note stored in slot 5 to 7 played the bridge note at the
  tune's own sixteenth. §8.3.)

### 1.12 The alike rules

- **No two songs of a setlist alike** stands, on written progressions: two songs are alike when their shape, ending,
  every section's label and passes match. A slot alike to an earlier one redraws its own stream as today
  (`SLOT_REDRAWS_MAX` stands); with keyed walks it will almost never fire, and the test that held it keeps holding.
- **Verse, chorus and bridge differ** by roles string, key ignored (§1.5, Q9). The intro and outro variants are
  exempt: they are meant to match.
- **The deal goes.** There is nothing to deal: `dealOf`, `dealtFor`, the per-type shuffles on the setlist's stream
  and `catalogueRun`'s deal rows are removed; the sweep's tallies (§1.15) take their place.

### 1.13 The pin

The developer's switch stays developer-only (dev server, `DEV_TUNING`), read once at boot, handed in on `SongEnv`,
never stored, saved, linked or shown.

| Part | What it does | Example |
|---|---|---|
| `<type>:<key>:<roles>` | Every section of that type plays the written progression: the key's name, a colon, roles joined with `-` | `verse:A:I-ii7-V-I`, `chorus:Eb:vi7-IV-I-V` |
| `<connector type>:<key>:<roles>` | A connector of that name is forced at every join of its kind and plays the typed chords (read in the typed key) | `verseOutro:A:ii7-V7` |
| `end:<kind>`, `double` | As today | `end:fade` |

- **A typed progression is voiced by the recipe at the section's own dial,** so he hears the roles and key he typed
  with the colours the world would give them. A typed move the table does not allow is **played**, with a `devWarn`
  naming it: that is how a move is heard before it is written into the table. A typed role or key the table does
  not know is ignored, with a warning (`pinFaults`), as an unknown id is today.
- **Connectors are still written round a pinned section** by §1.7's rule, so the join is heard as the world would
  make it.
- **The world opens on the first part pinned,** `firstShapeFor` and `openingParts` as today; a pinned connector type
  opens on its first forced connector.
- **The `?debug` song line** ends ` · pin verse:A:I-ii7-V-I` on a pinned section.

### 1.14 Seeing it: the `?debug` lines

The chord line names the chord playing as the section's written progression reads it, so a correction by ear can be
matched to what is on screen:

```
chord 2/4 · verse in A · ii7 Bm7 · B F# A D E A E B             place, the label, the role, the name, the notes
chord 1/4 · verse in A · I A · A E C# B F# F# E B · leaving A→A#    the chord's last bar: A sounds A# on beats 3, 4
chord 1/2 · verseOutro A→D · bVII G · D G A B E A E B           a connector, its two keys
chord held · outro in D · vi7 Bm7 · B F# D A D F# A C#          in the break: the song's last chord, its plain row
chord -                                                         no song
```

As built (the plan's Tasks 35, 36 and 38d): the leaving bar shows the chord's own notes and ends ` · leaving` with
each raise, `plain→bridge` (Task 36 showed Task 35's row, the bridge note in slot 5). The lines are Kryndara's
(`12:68`) pinned `verse:A:I-ii7-V-I`, from the shipped code at Task 38d: `I → ii7` takes `#1`, A raised to A#.

The song line is as today, its pin tail in the new form. The busy line and the seats line are untouched. A tailed
line wraps past the overlay's 52 columns, as today.

### 1.15 The sweep, then the listen

**Read first, then ear.** `npm run sketch:chords` runs `scripts/sketch/chordGrammar.harness.ts`, a harness and not a
test (it asserts nothing; `npm test` never runs it), over the three preset worlds and the first hundred worlds of the
121-world grid, under Classic's bands, at one tempo (100 BPM: a hold of 2). It is far too
long for a terminal, so it writes `scripts/sketch/out/chord-sweep.md` (the folder ignored by git) and prints the
tallies. Per world, per song (the opener and one setlist), per section:

```
song 0 · opener · ending outro
  intro in D · bVII V IV I · 2 passes · dial 52 mid
    0  bVII   C        C G E E D D E B          bass · fifth · third · third · ninth · ninth · third · passing tone  I → bVII  1 colour (admits 1 or 2) · distance 2 (admits up to 2)
    1  V      A        A E B C# C# G E B        bass · fifth · ninth · third · third · passing tone · fifth · ninth  bVII → V  1 colour (admits 1 or 2) · distance 1 (admits up to 2)
    …
  ↳ chorusIntro in D · V vi7 · needed (no move D → F#7b9)
    0  V      A        A E F# B C# A E F#       bass · fifth · sixth · ninth · third · root · fifth · sixth  I → V  2 colours (admits 2) · distance 1 (admits up to 3)
      leaving: A → A# on beats 3 and 4: A# E F# B C# A# E F# (bridge #5 from V → vi7)
    1  vi7    Bm7      F# B D A E A E F#        fifth · root · third · seventh · eleventh · seventh · eleventh · fifth  V → vi7  2 colours (admits 2) · distance 1 (admits up to 3)
  chorus in D · III7 IV bV7 vi7 · 3 passes · dial 72 high · key kept
    …
  ↳ chorusOutro in D · vi7 ii7 · breath (Bm7 → F#m7 is direct)
```

As built: Kryndara's (`12:68`) opener from the shipped sweep at Task 38d, in place of the draft's sketch. The
section line carries its dial and band, the chord line its colours and distance beside what its section admits
(Task 37), a leaving bar prints on a line of its own under its chord: its raise, the beats it sounds on and the
chord as they sound it (`A → A#`, `#5` of D, from `V → vi7`: slots 0 and 5 raised; Task 38d, where Task 37 printed
the row), and a slot's reason names what it plays: a recipe tone, `bass`, `third again`, `passing tone`, `bridge
tone` (a marked slot that is no passing tone: none since Task 38d) or `off the chord`. `vi7`'s `fifth · root` is its
root and fifth swapped by the slot order (§1.16).

Every row's eight notes with the reason on each slot, every chord with the move it came from, every connector marked
and its reason (`needed`, `breath`, `lifted`, `borrowed`), every fallback marked. Then the checks, counted and listed
by world when they fail:

- every chord-tone slot is in its chord's scale and is one of its chord tones; every raise is a bridge note written
  in the table for that move (since Task 38d);
- every move of every walk is in the table; every section of more than one pass cycles; every join is direct or
  connected;
- every key move is within its band and shares a chord; four to five distinct notes a row; no `X X`.

And the tallies: distinct written progressions over the hundred worlds by type; roles used, as a histogram, by type;
connectors a song (needed, breath), key changes a song, fallbacks; worlds with no key change; song lengths beside
`npm run sketch:songs`'s.

**What each slice's sweep shows** (the intent's last item): the sweep slice prints today's songs by progression id
with each row's eight notes labelled skeleton · colours · back ("as written") and the checks that already hold; the
walk slice adds the labels, the moves, the connectors, the keys and the tallies, the rows marked `row 4 transposed
+9`; the recipe slice adds the reason on every slot and the scale check; the dial slice adds each section's dial and
band, the colours and distance admitted, and the bridge notes (since Task 38d the raises).

**Crawford reads hundreds of worlds on paper and strikes a reason, not a note:** a move off a role's list, a role's
tag, a recipe line, a band's edge. Each strike is a change to the table or a constant, on the slice's branch, and
the sweep is rerun.

**Done when** the sweep reads clean to him after the fourth slice and then the three preset worlds pass the
twenty-minute listen with whatever they draw (Gate L; 101's done line).

### 1.16 Melody Logic, reworded (Q13)

CLAUDE.md's guardrail today: "Melodies must store note indices (0..7), never literal pitch strings. A progression
stores rows of the chord table and a section its progression, never a letter; a note takes its letter from the chord
of the measure it sounds in." Proposed:

> Melodies must store note indices (0..7), never literal pitch strings. A progression is a key and roles (roman
> numerals relative to that key) and a section stores its progression, never a letter; a chord's eight notes are
> worked out from its role, its key, the chord before it and the draws its song makes for its slots by the voicing
> recipe when the song is, never written by hand, saved or linked; a note takes its letter from the chord of the
> measure it sounds in.

The day sentence that follows is untouched. A documented change to the guardrail, not a relaxing of it: the thing a
progression may store moves from a row number to a key and a role; a letter is still never stored. The slot order
(Crawford 2026-12-09, Task 36a) joined the inputs on his word: a chord's five front tones are laid in an order its
song draws on its own streams, so a melody's index 0 is the root most of the time, not always; the order is worked
out when the song is, never saved or linked. The back slots' draws (Crawford 2026-12-09, Tasks 38a and 38b) widened
"the order its song draws for its slots" to "the draws its song makes for its slots", on his word: each of slots 5 to
7 keeps the note it held in the chord before on a draw, and the rest are drawn from the chord's colours, passing
tones and root, third and fifth (§1.9). The bridge note's raise (Crawford 2026-12-10, plan Task 38d) added the last
clause on his word: a bridge note no longer takes a back slot for its chord's last bar; on that bar's last two beats,
every note that would sound as the note the bridge note raises (`#4`'s plain fourth) sounds raised instead, so a
note's letter reads the beat as well as the measure (§1.11). At Gate R4 (Crawford 2026-12-10, plan Task 38e) he
struck the bridge notes ("i don't like the current idea of bridge notes ... and want them removed"), and the clause
went with them, on his word: a note's letter reads the measure alone again.

### 1.17 What does not change

The setlist's size and the shapes' order on `${worldKey}:song:setlist` (the deal's shuffles go). The roll: the
ending odds, the ending chorus in the outro's place and its passes, the doubled chorus, the break. The hold, the
passes by chord count, `sectionBars`. The cast, its four groups and its turning; the cast rows; a borrower's
groups. The song map, the section maps (connectors as small sections) and the rating for fullness. The docking
machine, the recall lead and the station fade. The Audio Load budget. The theme's bands and keys. What is saved and
what a link holds. The pin's `end:` and `double`. 101's Gate B leftovers (a thinning fade's last group heard after a
drag; fewer notes after a drag to 160 BPM; songs over 7 minutes) and backlog
[98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars) stay where they are (§7.1).

**The user's hands:** nothing new. A tempo drag keeps the section playing as laid and lays the next at the tempo
then (a connector's bars at the hold then). A theme change reaches the chords of the next section laid (§1.6). A
company edit, Mute, Solo, Highlight and Volume are as today. Power is a pause.

---

## 2. Target File Structure

```text
# Slice 1: sweep
src/systems/chordSweep.ts                # NEW: the sweep's rows and report from songOf and the chords (§1.15); pure
scripts/sketch/chordGrammar.harness.ts   # NEW: npm run sketch:chords; writes scripts/sketch/out/chord-sweep.md
scripts/sketch/out/.gitignore            # NEW: the folder ignored
package.json                             # + "sketch:chords"

# Slice 2: walk
src/data/chordRoles.ts                   # NEW: ROLES (the table, §1.4), KEYS (§1.3), the bridge column (§1.11)
src/engine/chordWalk.ts                  # NEW, pure: keys (sharesChord, keyMove), walkOf, connectorOf, the written
                                         #   form (parseWritten, labelOf), transposeRow (the stepping stone)
src/types/song.ts                        # Progression → Written { key, roles }; SongSection gains written, chords,
                                         #   connector?; SongPin values in the new form
src/data/songTables.ts                   # PROGRESSIONS go; SHAPES reshaped (§1.7); CAST_ROWS, MAP_ROWS stand
src/engine/songForm.ts                   # the walks and joins replace the deal; songOf(worldKey, i, pin?, bands?);
                                         #   chordAt in place of chordRowAt; the pin's new parts; sameSong on labels
src/engine/harmonySystem.ts              # HARMONY_PALETTES, chordRow, CHORD_ROW_COUNT go; chordLadder(notes, tones)
src/engine/AudioEngine.ts                # stepNotes reads chordAt(...).notes (a last bar's last two beats raised,
                                         #   slice 4, Task 38d)
src/utils/debugParams.ts                 # parsePinParam keeps type:rest; the form parses the rest (§1.13)
src/components/debug/hudLines.ts         # the chord line (§1.14); the song line's pin tail
src/systems/catalogueRun.ts              # the deal rows go; lengths, roll, endings, break stay
src/systems/lifecycleSim.test.ts         # the always-on rows on the new shapes and connectors (neither sim reads
                                         #   PROGRESSIONS today: the plan's finding, 2026-12-07)
src/constants/index.ts                   # §7.3's constants

# Slice 3: recipe
src/engine/harmonySystem.ts              # + voiceChord(role, key, before, colours) and the five recipes (§1.9),
                                         #   spell (§1.10), chordScale; transposeRow and the twelve rows removed
src/engine/chordWalk.ts                  # builds chords through voiceChord
src/engine/companySeats.ts, audioEngine/melodyRegistry.ts, AudioEngine.ts
                                         # the ladder from chord tones: the tones mask handed through (the mark
                                         #   exists only once the recipe does, so here and not in the walk slice)

# Slice 4: dial
src/engine/songForm.ts, chordWalk.ts     # dialOf (§1.6); the bands on distance, colours, key moves and breath;
                                         #   the leaving bar's raises (§1.11; Task 38d's raise in stepNotes)
src/data/chordRoles.ts                   # the bridge column read
src/engine/AudioEngine.ts, components/debug/hudLines.ts, AudioDebugHud.tsx, systems/lifecycleSim.ts
                                         # every chord read hands the theme's bands in (stepNotes' chord env has
                                         #   none today, line ~1060, though its seats' env at ~991 does: the plan's
                                         #   finding; without it a theme's sections would play Classic's chords)

# Docs (each slice updates what it changed)
docs/HARMONY_SYSTEM.md                   # the recipe, the ladder, spelling, the bridge column; the table goes
docs/SONG_SYSTEM.md                      # keys, the walk, the dial, the joins, the shapes, the pin, the lines, the sweep
docs/MELODY_SYSTEM.md                    # the ladder from chord tones
docs/ROBOT_LIFECYCLE.md                  # the shapes without small sections; connectors as borrowers
docs/PROCEDURAL_GENERATION.md            # the walk and join streams
docs/reference/CHORD_GRAMMAR_SHEET.md    # NEW: the roles table, the recipes, how to read the sweep, how to pin
docs/reference/CATALOGUE_SHEET.md        # removed (Q14)
CLAUDE.md                                # the guardrail sentence (§1.16) and the reference lines (ask first, Q13)
docs/todo/roadmap.md, plan.md, backlog.md   # entry 102; backlog 7 archived with it after Gate L
docs/specs/CHORD_GRAMMAR.md              # an "As built" section after the gates
docs/tasks/CHORD_GRAMMAR.md              # the plan, from TASK_TEMPLATE.md, once this is approved
```

Tests sit beside each file (§5.1). `melodyGenerator.ts`, `melodyDevelopment.ts`, `sectionGroups.ts`, `songMap.ts`,
`robotSystems.ts`, `spawnSystem.ts` (beyond the pin it already hands in), every store and every component but the dev
overlay are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (a doc, the
  sheet, a table's first cut) gets no test and names its proof (CLAUDE.md). The sweep is a harness, not a test.
- `chordWalk.ts`, `songForm.ts`, `songMap.ts`, `sectionGroups.ts` and the recipe stay pure: no store, no clock, no
  Tone, no GSAP; the bands and the pin are handed in on `SongEnv`.
- Every draw is seeded from the world's key through `alea`, even, on a stream named in §4; the theme's bands are
  read on the draws, not in them.
- A progression stores a key and roles, never a letter (§1.16). A chord's letters are worked out in `songOf` and
  memoised, never saved, linked or hand-written. Nothing of the music is stored on the locale beyond today's laid
  section.
- Every non-bridge note is a chord tone of its chord's name, in its chord's scale; a bridge note comes only from the
  written column.
- Chords change on bar lines by the hold; a connector is counted in measures like any section; nothing musical is
  timed off the transport.
- Every user-facing string in `src/content/`. (This phase adds none: the overlay and the sweep are dev text.)
- A pinned sim row or a pinned fixture row that moves is re-pinned in the commit that moves it, and the commit says
  so.

**Ask first**

- Adding, striking or retagging a role, a move or a bridge note after Gate R has read it: the table is his to
  strike, Claude's to draft.
- A new quality or recipe; minor keys; a sixth scale.
- A fourth key move in a song, a connector longer than 4 chords, a fifth shape, a tenth section type.
- Reading the dial per bar (Q2's alternative), or any other change that makes a chord's eight notes move inside a
  section.
- Any change to the melody generator's onsets, the chairs' intervals or the pitch step beyond the ladder's
  chord-tone mask.
- The wording of CLAUDE.md (Q13). Deleting the catalogue's writing sheet (Q14).
- Anything saved or linked; a control or readout of the song (the `?debug` lines are the one exception).
- A new dependency.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this timing.
- A Tone synth, a timeline or a running count for any of it, or any state a jump to a measure could not rebuild.
- Generated chromatic approach tones, altered chords, or a note outside the chord's scale that is not a written
  bridge note.
- A required chord anywhere: no rule that a section starts on `I`, that a song ends in C or that a connector passes
  through any named chord.
- A hand-written progression as row numbers, a mood tag, a tag filter.
- The pin read in a production build, shown on screen, saved or linked.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc. What every seed plays changes; the twelve rows and twelve
  progressions are not protected.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```typescript
// src/data/chordRoles.ts

/** The twelve keys, major, by tonic (spec §1.3): black keys as flats, so a name never holds `#`. */
export type KeyName = 'C' | 'Db' | 'D' | 'Eb' | 'E' | 'F' | 'Gb' | 'G' | 'Ab' | 'A' | 'Bb' | 'B';

export type Quality = 'major' | 'major7' | 'minor7' | 'dominant7' | 'sus';

/** The dial's three bands (spec §1.6). Not `Band`: a theme's ranges (`getBand`, `SongBands`) already own that word. */
export type DialBand = 'low' | 'mid' | 'high';

/** One row of the roles table (spec §1.4). `degree` is semitones above the key's tonic. */
export interface Role {
  name: string;            // 'I', 'ii7', 'bVII' … as written in the sheet
  degree: number;          // 0..11
  quality: Quality;
  distance: 0 | 1 | 2 | 3;
  sections: readonly ('intro' | 'verse' | 'chorus' | 'bridge' | 'outro')[];
  next: readonly string[]; // roles that can come next
  ends: boolean;
}

/** A move's written bridge notes (spec §1.11): degrees of the key, as written (`#4`), one to three. */
export const BRIDGE_NOTES: Readonly<Record<`${string}>${string}`, readonly string[]>>;

// src/types/song.ts

/** A written progression (spec §1.3): a key and roles, never a letter. */
export interface Written {
  key: KeyName;
  roles: readonly string[];
}

/** One chord of a section, worked out from its role, its key and the chord before (spec §1.9). Plain JSON; never
 *  stored, saved or linked. */
export interface BuiltChord {
  role: string;
  name: string;                 // 'Bm7'
  notes: EighthNotes;           // as spelt (§1.10)
  tones: readonly boolean[];    // slot is a chord tone (true) or a passing tone (false)
  /** The raises of the chord's last bar, where the move out has bridge notes, at every hold (§1.11; Task 38d, which
   *  replaced Task 35's row): each bridge note and the plain note it raises on the bar's last two beats. */
  leaving?: readonly BridgeRaise[];   // BridgeRaise = { plain: string; bridge: string }, 'F' to 'F#'
  /** The move it came from, for the sweep and the line: 'first pick' or 'vi7 → IV'. */
  from: string;
}

export interface SongSection {
  type: SectionType;
  written: Written;
  chords: readonly BuiltChord[];
  passes: number;
  /** A connector (§1.7): why it was written. Absent on a drawn section. */
  connector?: 'needed' | 'breath' | 'lifted' | 'borrowed';
  ending?: 'thin' | 'fade';
  doubled?: true;
}

// src/engine/chordWalk.ts (pure)

/** The chords of `key` by its roles; whether two keys share one (same root and third) (spec §1.7). */
export function sharesChord(a: KeyName, b: KeyName): boolean;
/** The key a section takes from `before` by `band` on `rand` (spec §1.6's table). */
export function keyMove(before: KeyName, band: DialBand, rand: () => number): KeyName;
/** A section's walk (spec §1.5): its roles on `rand`, within `band`, tagged for `type`, a cycle when `passes > 1`. */
export function walkOf(type: SectionType, key: KeyName, band: DialBand, count: number, cycle: boolean, rand: () => number): Written;
/** The join between two sections (spec §1.7): nothing when direct, else a connector's written progression and why. */
export function connectorOf(leaving: BuiltChord, from: KeyName, arriving: BuiltChord, to: KeyName, band: DialBand, rand: () => number): { written: Written; why: 'needed' | 'lifted' | 'borrowed' } | undefined;
export function parseWritten(text: string): Written | undefined;   // 'A:I-ii7-V-I'
export function labelOf(type: SectionType, written: Written): string; // 'verse in A · I ii7 V I'

// src/engine/harmonySystem.ts

/** Eight notes for `role` in `key` at `colours` (1 or 2), the front in `order`, the back slots kept from `before`
 *  and picked on `back` (spec §1.9, §1.16). Pure. As built (§8): a role's name, not a Role; `order` and `back` added;
 *  no `from` (the walk names the move). */
export function voiceChord(role: string, key: KeyName, colours: 1 | 2, before?: Pick<BuiltChord, 'notes'>, order?: readonly number[], back?: BackDraws): Omit<BuiltChord, 'from'>;
export function chordLadder(notes: readonly string[], tones?: readonly boolean[]): number[];
/** A chord's raises moving to `next` in `key` at `band` (spec §1.11, Task 38d), those whose plain note it plays. */
export function leavingOf(chord: Pick<BuiltChord, 'role' | 'notes'>, key: KeyName, next: string, band: DialBand, bridges?: Readonly<Record<string, readonly string[]>>): BuiltChord['leaving'];
/** `note` as a leaving bar's last two beats sound it: raised where its pitch class is a raise's plain note. */
export function raisedNote(note: string, octave: number, raises: readonly BridgeRaise[]): SteppedNote;

// src/engine/songForm.ts

export function songOf(worldKey: string, songIndex: number, pin?: SongPin | null, bands?: SongBands): Song;
/** The chord `measure` plays (spec §1.9, §1.11): the section's chord by the hold, its own notes on every bar, and on
 *  its hold's last bar its raises (as built: `PlayedChord`, `leaving` the raises there, absent elsewhere). */
export function chordAt(song: SongState | undefined, measure: number, env: SongEnv): PlayedChord;
```

| Stream | Draws |
|---|---|
| `` `${worldKey}:song:setlist` `` | The setlist's size; the shapes' order. (The deal's shuffles go.) |
| `` `${worldKey}:song:slot:${i}` ``, `` `:song:opener` `` | As today: the chorus's passes, one a section for its passes, the ending, the doubled chorus. A fixed count for a shape |
| `` `${worldKey}:song:${placeName}:walk:${type}` `` | New: the section type's key move (chorus, bridge) or key (verse: one even draw of twelve), its chord count, its walk, and its redraws; for `intro` and `outro`, the variant-or-own draw then the walk. Open-ended: a redraw reads on |
| `` `${worldKey}:song:${placeName}:join:${from}-${to}` `` | New: a join's breath draw and its connector's path pick |

How busy's three kinds of stream are untouched. `placeName` is `songMap.ts`'s (`opener`, `slot:0` …), so a song
keeps its chords when it comes round.

- A built chord's letters live in `songOf`'s memo (keyed on the world's key and the bands) and nowhere else.
- "Connector" in docs and comments; the four section type names stay in code.
- Each new function's doc comment names the spec section it implements.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`chordRoles.test.ts`** (new) — every role's name is its own; every `next` names a role; every role is reachable from
every other within three moves in one key (the connector search can always finish); at least one role tagged for
each of intro, verse, chorus, bridge and outro at distance 0 or 1 (a low-band walk can always start); every bridge
column key names a move the table allows; the four ends roles exist.

**`harmonySystem.test.ts`** — the twelve-row pins go with the table. The recipe: for every role in every key at one
and two colours, eight names, one kind of accidental, four or five distinct notes, every chord-tone slot in the
chord's scale and one of its tones, slots 0 to 2 the root, fifth and third (fourth for sus); `I` in C at two colours
is `C G E D A …` with the back slots root, third, fifth when led from nothing; voice-led back slots: from C major to
G major slot 5 (C) goes to B, not G (the nearest tone, ties downward). (As built, §8: the voice-led back slots went
at Task 38a; the tests hold the back slots kept and picked, the passing tones and the slot order, and `I` in C with
nothing before is `C G E D A D A F`.) A chord's raises: `leavingOf` gives each of its move's bridge notes with the
plain note it raises, and `raisedNote` sounds a note of that plain pitch class as the bridge note, the octave carried
across C (Task 38d; drafted, and built at Task 35, as a bridge tone in a leaving row); `chordLadder` skips a slot
marked off the chord. Spelling: `Gb` major is `Gb Bb Db`, `F#m7` is `F# A C# E`, `B` is `B D# F#`, `Ab7` flats
throughout. Mutants: ties upward; a marked slot on the ladder; the colour slot reading the wrong degree.

**`chordWalk.test.ts`** (new) — `walkOf`: every move in the table; no immediate repeat; roles tagged for the type
within the band only; a cycle when asked; the fallback after `WALK_REDRAWS_MAX` on a fixture table with no cycle;
the same seed gives the same walk. `keyMove`: the low band keeps; mid moves at most one step and shares a chord;
high at most three; over a thousand draws the key is kept about 2 in 3. `connectorOf`: undefined on a direct join
(read in either key); a needed connector of 2 to 4 chords ending on a chord that leads to the arriving first; the
reading switch on a shared chord; `lifted` and `borrowed` on fixtures that need them; the same seed gives the same
path. `parseWritten` and `labelOf` round-trip; an unknown key or role is undefined. Mutants: a path that does not end
on a predecessor of F; the band ignored; the switch allowed on a chord only one key owns.

**`songTables.test.ts`** — the `PROGRESSIONS` cases go; the shapes hold no small section type; the four shapes keep
their ids; every drawn type has a cast row and a map row; the small types keep their borrowing cast rows.

**`songForm.test.ts`**

- A song's sections carry a written progression and built chords; the chorus's label is the same in every chorus of
  a song and each time the song comes round; verse, chorus and bridge differ by roles string; the verse's key over
  the 121 worlds is spread over the twelve (no key over a quarter); the chorus's key is the verse's or shares a
  chord with it; a song with `two-verses` has no key move but verse↔chorus.
- The intro is the chorus's written progression 3 times in 4 over the grid (±10 points) at one colour; the outro's
  last chord ends; an own-walk intro is in the next section's key.
- Joins: every adjacent pair in every song of the grid is direct or has a connector of 2 to 4 chords whose last
  chord leads to the arriving first; a connector's type follows §1.7's naming; two choruses in a row have none; a
  connector borrows and lays no groups (laid, it has its neighbour's groups).
- `songOf` with other bands gives other chords on the same draws; Classic's with none. `chordAt`: round the
  section's chords by the hold; the raises on a chord's last bar at a hold of 1, 2 and 4, its notes its own (Task
  38d; Task 35's leaving row at 2 and 4 alone); the held
  chord in the break; a connector's chords in their bars; the forecast and the live read agree on a bar past the
  section.
- The pin: a typed progression plays in every section of its type, voiced at the section's dial; a typed illegal
  move plays and is named by `pinFaults`; a typed connector is forced at its joins; an unknown key or role is
  ignored and named; an env with no pin is the world's own. Mutants: the memo keyed on the world alone (bands
  ignored); the raises on every bar; the connector's chords counted twice in the map's spacing.
- Streams: a redraw of the chorus's walk leaves the slot's passes, ending and doubling unchanged (mutant: the walk
  drawn from the slot's stream).

**`companySeats.test.ts`** — a chair never lands on a slot marked off the chord: with a mask whose slot 7 is marked
the ladder has one rung fewer, and `chairSlot` steps over it. (Since Task 38d no slot holds a bridge note; a chair
landing on the plain note is raised in the step, below.)

**`AudioEngine.test.ts`** — `stepNotes` pitches a note from `chordAt(...).notes` for its measure, and the first chord
of a new section on its first bar; on a leaving bar's last two beats a written note, a stepped one and a chair's on
the plain note sound the bridge note, and on its first two beats they do not (Task 38d, where Task 35 read the
leaving row); `chordRow` is not imported.

**`chordSweep.test.ts`** (new) — the sweep's checks on a fixture song pass and fail where they should (a note off the
scale, a move off the table, a join neither direct nor connected); the tallies count a fixture world's connectors,
key changes and fallbacks; the report prints a section as §1.15's shape.

**`catalogueRun.test.ts`, `lifecycleSim.test.ts`** — the deal rows are gone and the rest of the report stands; the
always-on rows (every bar of a section has somebody out, nobody in a gap) hold on the new shapes and connectors at
60 and 120 BPM.

**`debugParams.test.ts`** — a part `verse:A:I-ii7-V-I` keeps `verse` and `A:I-ii7-V-I`; a connector type part; the
old `type:id` form is just a value the form will not know.

**`hudLines.test.ts`** — the chord line on a drawn section, a leaving bar, a connector and the break, as §1.14; the
song line's pin tail in the new form.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

**The sweep,** `npm run sketch:chords` (§1.15), after each slice: the file for his read, the tallies in the plan's
Results. **The song run,** `npm run sketch:songs`, after the walk slice, for song lengths with connectors and 4-to-8
chord sections beside today's, and the always-on criteria; its deal rows are gone.

**Cost.** `songOf`'s time for a world's opener and setlist with chords built, in µs, beside today's; and the step's
time with `chordAt` beside `chordRowAt`'s. No bar is set: it is reported. Nothing of this runs per step beyond an
array read.

**In the browser,** on the dev server with `?debug`, on Kryndara (12, 68) after the dial slice: a world's own songs
through a key change and a connector, the chord line read against the sweep's page for that world; `?pin=` with a
typed verse and a typed connector; a tempo drag across a hold edge (79 → 80 BPM) to hear the leaving row arrive; a
theme change. (Since Task 38d a hold of 1 raises too, so the edge no longer decides whether a chord leaves.)

### 5.4 Gates (stop)

- **On paper.** Crawford answers §7.4, keeps or strikes §7.1's and §7.3's. His answers are written into this spec
  before the plan. **Passed 2026-12-07:** every default kept, §7.1's three kept, §7.3's numbers left for Gate R4;
  the plan was written first and the questions asked over it (see Status).
- **Gate R, after each slice (the read).** The sweep rerun on the slice's branch; he reads the three preset worlds
  and as many of the hundred as he likes and strikes reasons. The strikes are made on the branch and the sweep rerun
  until it reads clean to him; then the PR. Four reads. The walk slice's read is the one that judges the table and
  the joins; the recipe slice's the voicings; the dial slice's the bands and the bridge notes.
- **Gate L, the listen (101's done line, carried over).** With all four slices on `main`: the three preset worlds
  (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57) pass the twenty-minute listen with whatever they
  draw, on one phone too. **It passes if no note clashes with its chord, no chord makes no sense after the one
  before, a chorus is heard to return as itself, a key change reads as an event and not a lurch, a connector reads
  as a join and not a stall, and a bridge note at 80 and at 160 BPM reads as a lead-in.** With it, by ear: the
  bands, the kept-key odds, the breath odds, the intro and outro odds.

### 5.5 Success criteria

First cuts; the gates may move any of them.

- The same world plays the same songs with the same keys, roles and chords, whichever song is asked first and each
  time a song comes round (tests).
- Every chord of every section of the opener and one setlist of the 121 worlds, under Classic and under each of
  the thirteen themes, has every chord-tone slot in its chord's scale and among its chord tones, four or five
  distinct notes, one kind of accidental; every raise is a bridge note written in the table (tests, the sweep).
- Every move of every walk is in the table; every section of more than one pass cycles; every join is direct or has
  a connector of 2 to 4 chords; no fallback in the 121 worlds under Classic, or each is listed (the sweep).
- The verse's key is spread over the twelve; the same key is kept at more than half of the joins that could move it;
  every key move shares a chord (tests, the sweep).
- Over the hundred worlds no written progression recurs in more than 5 % of the songs of its type, and no role is
  more than 40 % of the picks of its type (the sweep, Gate R: the "every verse walks I IV V" assumption).
- A chorus's label is the same on every return; verse, chorus and bridge differ by roles (tests).
- A typed progression plays where it is pinned, voiced by the recipe; off the dev server the query changes nothing
  (tests).
- The chairs and the pitch step never land on a passing tone; a bridge note sounds only on a leaving bar's last two
  beats, raising its plain note whoever plays it (tests).
- Song lengths with connectors are printed beside today's, and anything new over 7 minutes is put to him at the walk
  slice's Gate R (the run).
- Gate R passed four times with the strikes recorded in the plan's Results; Gate L passed; §2's docs updated;
  CLAUDE.md's guardrail reworded on his word; the sheet rewritten; roadmap 102 and backlog 7 archived; roadmap 101's
  Open list closed (the batches, the 28 aim, Task 34, Q3 and Q4 moot).

---

## 6. Git & Workflow Context

- The intent is on `docs/chord-grammar-intent` (b1eb3e07), his PR. This spec joins it, uncommitted until Crawford
  says; he opens and merges the PR.
- **Four build branches,** one a slice, each from `main` once the one before is on it: `feature/chord-sweep`,
  `feature/chord-walk`, `feature/chord-recipe`, `feature/chord-dial`. Gate R on each before its PR; Gate L after the
  fourth merges.
- The plan is [docs/tasks/CHORD_GRAMMAR.md](../tasks/CHORD_GRAMMAR.md), from `docs/tasks/TASK_TEMPLATE.md`,
  written 2026-12-07 (41 tasks; it pins the names and the order). Its order, roughly:
  the sweep's rows and report on today's tables, the harness and the ignored folder, **Gate R1**; the roles table
  and the keys; the walk; the key move and the sharing rule; the joins and the connectors; the shapes; the written
  type, `songOf` on walks, `chordAt`, the transposition stone; the intro and outro variants; the pin's new form; the
  chord line; the sweep's new columns; the song run's rows; the docs, **Gate R2**; the recipe and spelling; the
  chord-tone mark and the ladder; the stone removed and the table with it; the docs, **Gate R3**; the dial and the
  bands; the voice-led back slots (as built, the slot order and the back slots kept and picked with their passing
  tones: §8); the bridge column and the leaving row (as built, a raise on its last two beats: §8); the browser
  runs; the docs, CLAUDE.md,
  **Gate R4**; **Gate L**; the archive.
- One commit per task, in the repo's voice, ending with the session's attribution line.
- Roadmap 102 is archived after Gate L, and backlog 7 with it.

---

## 7. Assumptions and Open Questions

### 7.1 The intent's own, put to him again

The restate carried three predictions as Claude's and his "yes" struck none. Each is built on below; strike any.
**Put to him again 2026-12-07, over the plan: all three kept.**

| # | The assumption | Where this spec builds on it |
|---|---|---|
| 1 | The twelve rows and twelve progressions go, surviving as the recipes' worked examples | §1.4, §1.9: the rows are the walk slice's stepping stone, then docs only |
| 2 | 101's Gate B leftovers and backlog 98 stay where they are unless the form change moves one for free | §1.17; nothing here moves them |
| 3 | Claude writes the first cut of the roles table, the moves, the recipes and the bands; he strikes on the sweep | §1.4, §1.6, §1.9, §1.11; Gate R |

### 7.2 What this spec filled in (each is Claude's, not Crawford's)

**Accepted as drafted 2026-12-07,** with the plan's own fill-ins (its Open Questions 16 to 27). Gates R2 to R4 read
them; the sweep is where a strike is made.

- **A1. Four slices in the intent's order,** with a transposition stepping stone in the walk slice (§0).
- **A2. Twelve major keys, named with flats for the black keys;** no minor keys (§1.3).
- **A3. The roles table's thirteen roles,** their lists, tags, distances and ends (§1.4).
- **A4. Distance from home in four steps;** the bands cap it at 1, 2, 3 (§1.6).
- **A5. The dial is one reading a section,** off the song map by section count plus the type's lean; chords follow
  the theme's bands; `songOf` gains bands (§1.6).
- **A6. A walk is a cycle** when its section has more than one pass; redraws then `I IV V I` (§1.5).
- **A7. Chord counts:** verse and chorus 4 to 6 (4 to 8 until Gate R2), bridge 4, connector 2 to 4, own intro 3 or 4, own outro 4 (§1.5).
- **A8. The verse's key is even of twelve; the chorus moves from the verse, the bridge from the chorus;** a key
  move only there; kept 2 in 3 at mid and high (§1.7).
- **A9. "Sharing a chord" is same root and third** among the two keys' roles (§1.7).
- **A10. The join rule's search and its two fallbacks,** `lifted` and `borrowed` (§1.7).
- **A11. Connectors take the four small types' names** by what they leave or lead into, and keep their cast and
  map rows (§1.7).
- **A12. The breath connector** is two chords at a direct join, by the arriving band's odds (§1.7).
- **A13. `back-to-verse` opens cold on its verse** (§1.7).
- **A14. The intro and outro variants' odds (3 in 4), the outro's source (the section before) and the ends swap
  order** `I`, `vi7`, `IV`, `Isus` (§1.8).
- **A15. Five recipes;** add 9 and 6/9 are the major recipe at one and two colours; the scales (§1.9).
- **A16. Voice leading ties downward; a section's first chord leads from its last** (§1.9).
- **A17. The spelling rule** (§1.10).
- **A18. The bridge column is gated by the band and not under a hold of 1;** three first-cut notes (§1.11). (As
  built, Task 38d on Crawford's word, 2026-12-10: a hold of 1 raises too, the reason gone with the row.)
- **A19. Verse, chorus and bridge differ by roles string, key ignored; the variants exempt** (§1.12).
- **A20. The pin's form** `type:key:roles`, roles joined with `-`; a typed illegal move plays with a warning; a typed
  connector is forced (§1.13).
- **A21. The chord line's shape** (§1.14).
- **A22. The sweep writes a file** in an ignored folder, at 100 BPM under Classic, the presets plus the grid's first
  hundred (§1.15).
- **A23. The deal goes whole,** with `catalogueRun`'s deal rows (§1.12).
- **A24. The writing sheet is replaced** by `CHORD_GRAMMAR_SHEET.md` (§2).
- **A25. No perf gate;** `songOf`'s cost is reported (§5.3).

### 7.3 The first cuts, in one table

Every number below is Claude's. Strike or change any on paper; Gate R reads them and Gate L moves them by ear.

| What | First cut | Constant |
|---|---|---|
| The bands | low 0 to 33, mid 34 to 66, high 67 to 100 | `DIAL_BANDS` |
| Distance allowed by band | 1, 2, 3 | `DISTANCE_BY_BAND` |
| Colours by band | 1; 1 or 2; 2 | `COLOURS_BY_BAND` |
| Key steps allowed by band (circle of fifths) | 0, 1, 3 | `KEY_STEPS_BY_BAND` |
| The key kept at a join that may move | 2 in 3 | `KEY_KEPT_ODDS` |
| Breath connector odds by band | 0.4, 0.25, 0.1 | `BREATH_ODDS_BY_BAND` |
| Chord counts | verse, chorus 4 to 6 (Gate R2); bridge 4; connector 2 to 4; own intro 3 or 4; own outro 4 | `WALK_CHORDS`; the connector's in `connectorOf`'s search |
| Walk redraws before the fallback | 20 | `WALK_REDRAWS_MAX` |
| Intro as the chorus, plainer | 3 in 4 | `INTRO_VARIANT_ODDS` |
| Outro as the section before, ended | 3 in 4 | `OUTRO_VARIANT_ODDS` |
| Roles | 15 (§1.4; 13 until Gate R2) | `ROLES` |
| Bridge notes | 3 moves (§1.4) | `BRIDGE_NOTES` |
| Root and fifth swapped; slots 2 to 4 reordered (§1.16, Task 36a) | 0.15; 0.4 | `SLOT_ORDER_ODDS` |
| A back slot keeps the chord before's note (§1.9, Task 38a) | 1 in 2 | `BACK_KEPT_ODDS` |
| The sweep's worlds and tempo | the 3 presets + the grid's first 100, at 100 BPM, Classic | — |

### 7.4 Questions for Crawford

**Answered 2026-12-07, in an interview over the plan: every default kept.** The questions stand below as asked, each
default being the decision. Under Q5 he first picked minor keys; asked how a minor key's table, mode and odds should
work, he withdrew it ("no minor key for now at least"), so Q5 stands as drafted and minor keys stay "ask first" (§3).
Also decided there, from the plan: one fixed band, `high`, for the walk and recipe slices until the dial (plan OQ16);
Gate R1 kept as a baseline read (plan OQ25); the plan's other fill-ins accepted.

Each has a default, which is what the spec above is written on. Plain words: "the dial" is the one busy-rating a
section the chords read; "a band" is low, mid or high on it; "a connector" is the short join between two sections.

- **Q1. The slice order.** The intent's lean (sweep, walk, recipe, dial) needs a stepping stone: the walk slice
  plays today's twelve rows transposed to each section's key until the recipe lands.
  - *Keep the order, with the stone:* you read the walk and the joins first, on voicings you know; the recipe's read
    then judges voicings alone.
  - *Recipe before the walk:* no stone, but the first thing you read is new voicings of today's progressions in C.
  - **Default: the intent's order, with the stone.**
- **Q2. Where the chords read the dial.** The character moves by section (your words), so the spec reads the song
  map once a section.
  - *Once a section, in the theme's bands (default):* a chord's eight notes hold for the section; a theme shapes the
    chords as it shapes the maps; a theme change on a live world reaches the next section's chords.
  - *Once a section, theme-free (Classic's bands):* the chords never follow the theme; a theme changes busyness only.
  - *Per bar:* colours fill in as a section's rating climbs, so a chorus's later passes are richer than its first;
    the eight notes move inside a section and the debug line changes under one chord.
  - **Default: once a section, in the theme's bands.**
- **Q3. The roles table** (§1.4): the thirteen roles, their lists, tags, distances and ends marks. Strike, add or
  move any row or entry; say if `VI` should be a dominant 7 and whether `II7` and `bIII` stay. **Default: as
  drafted.**
- **Q4. The bands** (§1.6's table and §7.3): the band edges, the distance and colours each admits, the key steps,
  the kept-key odds and the breath odds. **Default: as drafted.**
- **Q5. Keys.** Twelve major keys; the verse's key an even draw of the twelve; the chorus's from the verse's and the
  bridge's from the chorus's; no other key move in a song; minor keys not at launch (a dark section starts on
  `vi7`). **Default: as drafted.**
- **Q6. Spelling and the key names.** Black keys named flat (`Gb`, not `F#`) in the pin, the line and the sweep;
  each chord spelt from its root with no double accidental, the key's side deciding ties. **Default: as drafted.**
- **Q7. Connectors.** 2 to 4 chords; named `verseOutro` or `chorusOutro` after a verse or chorus (its players play
  on) and `verseIntro` or `chorusIntro` after an intro or bridge (the arriving players come early); a breath
  connector of two chords at some direct joins.
  - *As drafted.*
  - *One connector name and one cast rule* (always the leaving players, or always the arriving): simpler, but the
    small-section names and cast rows you have heard go.
  - **Default: as drafted.**
- **Q8. The shapes.** `two-verses`, `bridge` and the opener as §1.7's table; `back-to-verse` opens cold on its verse
  (it opened on a verse intro). The other answer gives it a song intro, so every shape opens on one. **Default: as
  drafted.**
- **Q9. The alike rules.** Verse, chorus and bridge differ by roles string with the key ignored (`I IV V I` in A and
  in D are alike); the intro and outro variants are meant to match and are exempt. **Default: as drafted.**
- **Q10. The bridge column.** Gated by the band (none at low) and not by section type; not played under a hold of
  one bar (under 80 BPM); three first-cut notes. The other answers: by type too (a verse never bridges), or at every
  hold. **Default: as drafted.** (Kept 2026-12-07; then at every hold, on his "Yes" of 2026-12-10, when the bridge
  note became a raise on the last two beats: §1.11, Task 38d.)
- **Q11. The intro and the outro.** 3 in 4 a plainer copy of the chorus (the intro) or of the section before (the
  outro, its last chord swapped to end); 1 in 4 its own walk. **Default: as drafted.**
- **Q12. The pin's form.** `pin=verse:A:I-ii7-V-I`; a typed move the table does not allow is played with a warning
  in the console, so you can hear a move before it is written in. The other answer refuses it. **Default: played.**
- **Q13. CLAUDE.md.** §1.16's reworded guardrail sentence, and the reference lines for the new docs. **Default: as
  drafted**, committed only on your word.
- **Q14. The writing sheet.** `CATALOGUE_SHEET.md` is replaced by `CHORD_GRAMMAR_SHEET.md` (the roles table, the
  recipes, how to read the sweep and strike, how to pin) and deleted. The other answer keeps it as history.
  **Default: replaced and deleted.**
- **Q15. The sweep's worlds.** The three presets and the grid's first hundred, at 100 BPM under Classic, as one
  markdown file in an ignored folder; the tallies printed. Say if you want another tempo, every theme, or the whole
  grid. **Default: as drafted.**

---

## 8. As built

Where the build moved from §§0 to 7, written at the plan's Task 39 (2026-12-09) with slices 1 and 2 merged (PRs #687
and #688), slice 3 on `feature/chord-recipe` and slice 4 on `feature/chord-dial`, stacked on it. Each item names the
plan's task, whose own "As built" holds the detail. Gate R4 is not yet read: its strikes come in at the plan's Task 40,
and Gate L's after the listen. Task 38d (2026-12-10, before his Gate R4 read) moved the bridge note from a slot to a
raise; the items below say so where it moved them.

### 8.1 The plan's fill-ins (its Open Questions 16 to 27)

Accepted 2026-12-07 with the plan; as built:

- **16. One fixed band, `high`, on slices 2 and 3** (`BAND_UNTIL_DIAL`): as planned, and removed with
  `COLOURS_UNTIL_DIAL` at Task 33.
- **17. The bands reach every chord read:** `stepNotes`' env, `HudWorld.bands` (handed in by `AudioDebugHud`) and the
  song sim (`lifecycleSim.ts`), Task 32.
- **18. `DialBand`** names the three bands.
- **19. The memos:** the setlist's draws on the world's key alone; a built song on the key, its slot, the bands' seven
  values and the pin's JSON, in one memo of at most 256 songs, emptied when full (`songMemo`, Task 32, in place of
  the pinned songs' own memo). A slot's look-alike check builds its songs under Classic's bands.
- **20. The stone spelt by the key's side alone:** as planned, and gone with the stone (Task 26).
- **21. A connector is a `SongSection` with `connector` set,** and one field past §4: `switched: { from, at }` on a
  connector searched between two keys, its first `at` roles read in the leaving key (Task 14).
- **22. `chordAt` with no song** plays `I` in C: the stone's, then the recipe's at two colours (`NO_SONG_COLOURS`).
- **23. The ladder's mask** landed in the recipe slice (Task 27); the pitch step's at Task 35.
- **24. `lifecycleSim.ts` and `busyRun.ts`** were not changed in the walk slice; `lifecycleSim.ts` gained the bands
  at Task 32 (item 17).
- **25. Gate R1 a baseline read** with no strikes: so read (Results, "Gate R1").
- **26. Pinned worlds moved** at Tasks 13, 26 and 33, each named in its task, and again at Tasks 34 to 38c where a
  chord's notes moved.
- **27. Settled the other way** (Task 28): the sweep reads each slot's reason off the note it plays against the
  recipe's named tones (`chordTones`), not from a return of `voiceChord`'s.

### 8.2 What the gates struck

- **Gate R1** (2026-12-07): a baseline, nothing struck.
- **Gate R2** (Crawford, 2026-12-08; the plan's Task 23): two roles added, `bV7` and `III7`, with the moves into them
  and `VI → II7` and `Isus → bVII` (fifteen roles; §1.4 updated); `WALK_CHORDS`' verse and chorus from 4 to 8 to 4 to
  6; the song run's `WORKED_CHORDS` removed; `pinFaults` names a pinned part that comes round on a move the table
  lacks, still played. Q13 given (CLAUDE.md's Melody Logic, §1.16) and Q14 (the writing sheet deleted).
- **Gate R3** (Crawford, 2026-12-08; Task 31): `III7` a dominant 7 flat 9, a sixth quality (`dominant7b9`, phrygian
  dominant, named `7b9`). Kept: the major recipe's 6/9, the spellings, the chairs' rule. With it, Claude's two: the
  walk hears `dominant7b9` as `dominant7` (`heardAs`), so no walk moved; a flat ninth keeps its flat over a sharp
  third.
- **Gate R4:** to be read (the plan's Checkpoint F).

### 8.3 Where the build moved, by section

- **§0, the stepping stone** (Task 11): built with three corrections to its row map (`bIII` row 9 moved to its root
  first, `V7` keeping its seventh, `IV` on row 4 moved down) and gone whole with the recipe slice (Task 26). §2's
  `songForm.ts` work was split at Task 23's review: the walks, the joins and the chords are in `songWalks.ts`.
- **§1.4, the roles table** (Task 5): `I → VI` and `vi7 → II7` added so `VI` and `II7` can be reached at all. **§1.7,
  sharing a chord** (Task 6): on this table every pair of the twelve keys shares one (the borrowed roles tie far keys
  together), so the filter excludes nothing and the band's steps alone decide a key move.
- **§1.5, the walk** (Task 7): a try is drawn again on any chord with nowhere to go, not only the cycle's last.
- **§1.6, the dial** (Tasks 32, 33): the ending chorus reads the outro's place and lean (it winds the song down); a
  type's walk and key move read **the lowest band among the shape's sections of that type** (`walkBand`), since a type
  is walked once a song; a type the shape lacks reads `high`; a section's colours are its own band's, the mid band's one
  or two drawn once a type a song on its walk stream (`colourDraw`); a copy (an intro playing the chorus's, an outro
  playing the section before's, the ending chorus) keeps its source's roles past its own band; a connector stands at
  the dial, band and colours of the section it leads into. **A theme changed during a pause reaches the playing
  section's chords at once,** not from the next section laid as §1.6 and §1.17 say: `chordAt` reads the song in the
  env's bands on every bar and a laid section keeps only its place, so where the new bands lay other connectors that
  place names another section (seen at Task 38: Classic's connector's bars played as Float's last chorus). Making it
  as written needs a laid section to remember its bands, a field on the saved `SongState`: not made, his call.
- **§1.7, the joins** (Tasks 9, 10, 14): the search goes by length, two chords, then three, then four; a one-chord path
  is never written; `connectorTypeOf` names none after an outro or a connector. At the low band nothing leads to
  `bIII`, so a pinned join into one never breathes there.
- **§1.9, the recipe** (Tasks 24, 25): `voiceChord` returns `Omit<BuiltChord, 'from'>` (the walk names the move) and a
  name has no space (`Abmaj7`). A dominant 7 on D♭ or C♯ has no clean spelling by §1.10: the key's side is taken and
  the awkward note named plainly (kept at Gate R3).
- **§1.9 and §1.16, the slot order** (Task 36a; Crawford 2026-12-09): not in the draft. A chord's root and fifth swap
  on a draw under `SLOT_ORDER_ODDS.rootFifth` (0.15) and its slots 2 to 4 take another order under `.upper` (0.4), the
  one that keeps the most of the chord before's notes in place ("pick the switch", his second note). The draws are on
  `<world>:song:<place>:order:<source>`; a copy draws on its source's. §1.16's guardrail sentence was widened on his
  word, and a chord's name reads its root off its role, not slot 0.
- **§1.9, the back slots** (Tasks 34, 38a, 38b, 38c): built voice-led as drafted (Task 34: each to the tone nearest
  the note the slot held, ties down), they gathered onto one note (Task 38's sweep: 505 chords, 117 sections with
  every chord so). Crawford replaced them: **kept and picked** (Task 38a: a slot keeps the note before under
  `BACK_KEPT_ODDS`, 0.5, where the new chord has it; the rest picked, the colours first, then root, fifth and third; no
  note twice; draws on `<world>:song:<place>:back:<source>`), then **passing tones** between the colours and the triad
  (Task 38b: a scale note off the recipe, not the quality's taken-out note, `TAKEN_OUT`; at most one rub; marked
  `false`), drawn **in the key for a diatonic chord** (Task 38c, `passingScale`). So `V` at one colour plays two
  passing tones, and `III7`'s flat thirteenth keeps its flat beside sharps.
- **§1.9, the cycle** (Tasks 34, 38a): a section's chords are gone round until its first chord comes back as it went
  in, front and back; the settled first is the one led from the last. A cycle that never settles plays its first
  chord with nothing kept (23 of the grid's 2,110 drawn sections). **Not built:** the description's "a section's first
  chord after a connector led from the connector's last"; a section has one first chord for all its passes, led from
  its own last. His call.
- **§1.11, the bridge column** (Tasks 35, 36, 38d): a section's last chord has two sets of raises, round its cycle
  (`leaving`, where another pass follows) and out on its last pass (`SongSection.leavingOut`, none before the break);
  with the first-cut column each role starts one move, so a chord with both has the same raise twice. `chordAt` reads
  the laid section's hold. The column is keyed on roles as written (`IV>V7` has no bridge note). The raises are laid on
  a built song only, not on the setlist's look-alike draws. Built at Task 35 as drafted, a row with the bridge note
  in slot 5 (Crawford 2026-12-09) for the whole last bar and none at a hold of 1; **replaced at Task 38d** (Crawford
  2026-12-10) by the raise §1.11 now lays out: no slot holds a bridge note, and on the last two beats of the last bar,
  at every hold, every note of the plain note's pitch class sounds the bridge note, written, stepped or a chair's,
  after the pitch step. Past the description: a raise whose plain note the chord does not play is dropped; one that
  crosses C carries its octave and is not turned back at the robot's octave range (only `#1` in B can, B at the top
  of a range sounding the C above it); a measure before a section's first bar carries no raise.
- **§1.13, the pin:** a pinned section plays at its own band's colours and leaves where its moves have bridge notes;
  the band's distance does not bind it.
- **§1.14, the chord line** (Tasks 17, 36): the section's type and key, not its whole label; a connector in one key
  reads as a drawn section (`chorusIntro in D`); on a leaving bar the row and ` · leaving` (Task 36), since Task 38d
  the chord's own notes and ` · leaving F→F#`, each raise. The line and `chordAt` read one rule, `chordInSection`.
- **§1.15, the sweep** (Tasks 1 to 3, 19, 28, 37, 38a, 38b): the spelling check reads each name, then the recipe's
  row-wide rule; a fallback walk is carried on the song so the sweep can mark it (`SongSection.fallback`, Task 19);
  sixteen checks, the draft's and `distance`, `colours`, `bridge` (Task 37), `back` (Task 38a) and `passing` (Task
  38b); Task 37's `ladder` (a leaving row's ladder the plain row's) went with the row at Task 38d, and `bridge` checks
  the raises. A drawn section's roles are checked against its walk's band. **Not built:** a check that a move the
  column holds has its raise (the tallies count the leaving bars by move). The tallies gained sections by band,
  leaving bars by move, chords by slot order, back slots kept and passing tones by quality.
- **§5.3, the cost** (A25, no bar): `songOf` for a world's opener and setlist about 2.1 ms (2.6 times the recipe
  slice's), the chord a step reads about 1.5 µs a world at a time; the back slots add about 15 % on a world's songs.
  `songForm.test.ts`'s 3,000-key sweeps take a 30 s timeout (Task 38a); `companySeats.worlds.test.ts`'s ladder sweep
  runs at the 5 s default's edge in a full run (Task 38b), not changed.
