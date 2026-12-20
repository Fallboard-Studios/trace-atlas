# Phase Spec: The Pitch Walk — the singer's tune moves by step, in a shape, and comes home

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/tuneMaker.test.ts src/engine/harmonySystem.test.ts src/engine/songForm.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts src/data/tuneTables.test.ts`
> - The tune sweep (§1.9, §5.2): `npm run sketch:tunes`, which writes `scripts/sketch/out/tune-sweep.md`
> - The chord sweep, for what the reserved slots move in the band's chords: `npm run sketch:chords`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`. The listen (§5.3) uses the switch of roadmap 103, dev server only, for example
>   `http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:1`

**Status: shipped and archived, 2026-12-20.** Both slices are merged (PRs #706 and #707); Gate W passed at his listen
and his rulings of 2026-12-20, nothing struck; roadmap 104 is archived. What was left as it is stands on roadmap 104's
stub and in [the plan's Results](../tasks/THE_PITCH_WALK.md#results). The history follows.

**Status, as it went: written 2026-12-17 from the confirmed intent
[docs/intent/the-pitch-walk.md](../intent/the-pitch-walk.md) (`interview-me`, 2026-12-17); its ten open questions
put to Crawford the same day and ruled (§7.2); rewritten to the rulings. Not yet approved as a whole; no plan and no
task written from it.** Roadmap
[104](../todo/archive/roadmap-archive.md#104-the-pitch-walk-the-singers-tune-moves-by-step-in-a-shape-and-comes-home), Stage 7 of
[plan.md](../todo/plan.md) by his ruling of 2026-12-17 (Q10: before launch, next after this spec; it changes what a
seed plays, so it lands before the three preset links).

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-17 on `docs/pitch-walk-intent`
(770e6278, on `main` at aa6ffc7c with roadmap 103 merged and archived), with the file and function named. Everything
marked **(sweep)** is a number from the tune sweep's run of 2026-12-17 (`scripts/sketch/out/tune-sweep.md`, written by
`npm run sketch:tunes` on that code). **No number new to this spec is measured:** the shares in §1.4 and §1.5 are
Crawford's (Q6c, Q9), the window is his (Q8), and every other number is a first cut, Claude's; the sweep (§1.9) reads
the tunes on paper before anything is heard.

**One guardrail sentence is his to extend before the first slice merges.** By Q1 the tune has a say in a chord's back
slots (§1.6): a chord's back slots play the notes its song's tune needs of it before they are kept or picked. That adds
an input to the Melody Logic guardrail's sentence on how a chord's eight notes are worked out ("from its role, its
key, the chord before it and the draws its song makes for its slots by the voicing recipe when the song is"): the tune,
itself worked out from the same role and key on the song's own stream, becomes a fifth input. The sentence's point
holds (a chord is still worked out when the song is, never written by hand, saved or linked); its list of inputs
changes, in CLAUDE.md only, in his words (§3, §6).

**The words.** The song form's, the chord grammar's and the singer's stand (a section, a pass, the hold, a chord tone,
a passing tone, the back slots, a colour, a slot, a cell, an idea, a form, a family, a landing, the breath, the half
close, a singer, the casting, the room). This spec adds these, each plain:

- **The step scale** is the seven notes a chord's line may move on: the chord's passing scale (the key's major scale
  on a chord the key owns, the chord's own scale on a borrowed one) less any note its quality takes out (the third over
  a sus). It always holds the chord's four core tones and its colours.
- **A step** is a move to the next note of the step scale, up or down. **A skip** is a move of two (a third).
  **A leap** is a move of three or more (a fourth or more).
- **A statement** is one chord's playing of the figure: a cell's notes on one chord.
- **The figure** is the first statement's shape: its moves, counted in steps.
- **The busy cell and the plain cell** are an idea's two rhythms: the one with more notes plays its first half, the
  other its second half.
- **The kind** is how an idea's second half relates to its first: **moved** up or down (the figure shifted by a
  leap), **again** (the figure from the same or a nearby note), or **inverted** (the figure mirrored).
- **The swap** is a B that is A with its halves' rhythms traded: the plain cell first, the busy cell second.
- **The variation** is one note of the last statement changed.
- **A reserved slot** is a back slot of a chord given to a note its song's tune needs.
- **The tune's window** is the span of heights both ideas keep inside.

A **rung** (a step along the four core tones) goes with this spec: the word, the constants that count in it and the
sweep's check that counts in it.

---

## 0. Scope check

The intent is one roadmap item, but it bundles two capabilities that are testable apart and build one way: a change
to how a chord's back slots are laid (so the tune's notes are always there to sing), and the rewrite of the tune maker
(so the line walks). The first is a slice of its own: with today's tune maker still in place it already makes every
between note fill, which the sweep counts. Two slices, two PRs (Q2).

| Module id | What it is | Depends on |
|---|---|---|
| `reserve` | The tune's say in a back slot: `voiceChord` lays the notes a chord's tune needs before it keeps or picks; `songOf` writes a song's tunes before it builds its chords and hands each section's chords their needs; the chord sweep's back-slot checks learn the reserved slot; the tune sweep counts them and proves nothing is unsung | — |
| `walk` | The tune maker rewritten on the step scale: two cells an idea, the figure by step with a skip paid back, the figure again, the second half by its kind (moved up or down, again, inverted) with one tiny variation, the window of nineteen semitones, one high point, B its own figure or the swap; the between notes struck; the reader on degrees; the sweep's checks and tallies rewritten; the sheet | `reserve` |

Build order: `reserve` → `walk`. **One branch and one PR each** (§6). The stop point is the listen after `walk`
(§5.3, Gate W). One spec, because both are judged by the one sweep and the one listen.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **A tune is written on a ladder of four core tones.** `coreTones(role, key)` in `src/engine/tuneMaker.ts` is the
  first four of `chordTones` (`src/engine/harmonySystem.ts`): the root, the fifth, the third or fourth, the first
  colour. `stepRungs`, `nearestCore` and `rungsBetween` count moves along them laid octave on octave. A paper note
  (`TuneNote`) carries `tone: { place: 0 | 1 | 2 | 3, octave }`, a place in those four. So a move of one rung is a
  second, a third or a fourth, and a line of them is an arpeggio however well shaped.
- **An idea is written by nine rules** (`ideaBody`, `landingsOf`, `markBetween`, `writeIdea` in `tuneMaker.ts`; the
  sheet, [How an idea is written](../reference/TUNE_SHEET.md#how-an-idea-is-written)): the first note on
  `TUNE_START_ODDS`; the figure on the first chord, each move a draw on `TUNE_MOVE_ODDS.figure` in rungs; the figure
  again on the other first-phrase chords, each started on its own chord's core tone nearest the first note; the half
  close; the climb, every note of the second phrase a fresh draw on `TUNE_MOVE_ODDS.climb`, which leans up; the window
  (`TUNE_WINDOW`, 7 under the first note and 12 over: 19 semitones); the between notes (`TUNE_BETWEEN_ODDS` 0.6 where
  two neighbours are 3 semitones or more apart and the first is 4 slots or longer); two landings; a flat idea drawn
  again (`TUNE_SPAN_MIN` 5, `TUNE_REDRAWS_MAX` 20). One cell for the whole idea (`tuneCells`: the family, A's cell,
  B's cell, three draws).
- **B is A's second idea, lifted and climbing.** `writeTune` starts B `TUNE_B_LIFT_RUNGS` (2) over A's first note,
  climbs every chord after the figure (`climbs`), cuts its window to the tune's (`tuneWindow`: from 7 under A's first
  note, `TUNE_SPAN_MAX` 24 wide) and, where B's peak is not over A's, moves B's highest body note up to the first rung
  over A's peak. That last move is what fails the sweep today: **155 checks, all in B (window 79, step 76)**
  **(sweep)**.
- **A tune's notes are read on each section's built chords.** `readOn` in `src/engine/tuneBars.ts`: a core note
  becomes the first slot of its chord holding its pitch class ("a core tone no slot holds is not sung": every voicing
  holds all four, so none is); a between note becomes a slot whose note lies strictly between its neighbours, else it
  is not sung and the note before sounds on. Over the sweep's worlds **7,330 of 11,703 between notes marked are filled
  (62.6 %)** **(sweep)**: the rest are dropped, and which are dropped differs by section, because each section's chords
  hold other back slots.
- **Which notes a chord holds.** `voiceChord(role, key, colours, before?, order?, back?)` in `harmonySystem.ts`
  ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#the-back-slots)): the front, slots 0 to 4, is the recipe's five tones (four
  distinct at one colour: slot 4 repeats the third); slots 5 to 7 are laid by `backSlots`: each **kept** from the chord
  before under `BACK_KEPT_ODDS` (0.5) where the new chord has that note among its front tones, else **picked** from the
  first group with a note left: the colours it plays, then its passing tones (`passingOf`: the notes of
  `passingScale(quality, root, key)` that are none of the recipe's five and none in `TAKEN_OUT`, at most one that rubs
  a half step from a chord note), then its root, fifth and third. So on `I` in C the passing tones F and B both rub,
  one slot plays one of them, and the other is never held; the second colour is never held at one colour; a kept note
  displaces a pick. **Passing tones sit in 8,577 of 13,459 chords (63.7 %)** ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#passing-tones),
  Task 40's count). A chord's held notes are therefore its four or five front tones always and one or two of its three
  other scale notes some of the time.
- **When chords and tunes are built.** `songOf` in `src/engine/songForm.ts` walks every section type first
  (`walksFor`, line 227: each type's written progression, a key and roles) and then builds each section
  (`sectionOf` in `src/engine/songWalks.ts`, called at `songForm.ts` line 244), whose chords come from
  `chordsOf(written, colours, draws, backs)` (`songWalks.ts`), each chord `chordOf(...)` → `voiceChord(...)`, led round
  the cycle until the first chord settles. The tunes are written later and apart: `songTunes(worldKey, place, song)`
  in `src/engine/songSingers.ts` calls `writeTune(written, stream, taken)` for the verse, chorus and bridge on
  `<world>:song:<placeName(place)>:tune:<type>`, from the type's first non-connector section's written progression,
  never from its chords. `songForm.ts` imports `songSingers.ts`; `songSingers.ts` imports `songForm.ts` as a type
  only; `tuneMaker.ts` imports `chordWalk.ts` and `harmonySystem.ts` only, so `songWalks.ts` or `songForm.ts` may
  import it with no cycle.
- **The sweep** (`src/systems/tuneSweep.ts`, `tuneSweepReport.ts`, `scripts/sketch/tunes.harness.ts`): 103 worlds,
  458 songs, 1,035 tunes, 2,070 ideas; eleven checks (`slot`, `core`, `grid`, `bars`, `window`, `step`, `peak`,
  `landing`, `breath`, `alike`, `between`), `step` counting rungs (`rungsBetween`); the ideas' spans in semitones
  peak at 12 (531 ideas) and 14 (308), with 203 at 17 and 32 at 19; no flat idea kept **(sweep)**.
- **The chord sweep's back-slot checks** (`src/systems/chordSweepChecks.ts`, `backFault`): `back` fails a picked slot
  that plays anything but a colour while a colour of the chord is left out of the back slots; `passing` checks each
  slot marked false against the passing scale and `TAKEN_OUT`, none of the recipe's tones, at most one rubbing;
  `colours` counts a chord's chord tones against its colours.
- **What else reads the tune's constants.** `octaveShift` in `tuneBars.ts` reads `TUNE_WINDOW` to place a tune in a
  singer's octaves; the sweep's `window` check reads it; `src/data/bands/singer.ts` reads `TUNE_CELLS` and
  `TUNE_SLOTS_PER_CHORD` for the attack cap, and nothing of the rules.
- **The cells, the forms and the landings** (`TUNE_CELLS`, `TUNE_FORMS` in `src/data/tuneTables.ts`; `formFor`,
  `landingsOf`, `relanded`; `sectionTune`) are as the sheet tables them. This spec does not move the cells' rows, the
  forms or the landings; it changes how many cells an idea draws.

### 1.2 The shape of it

One pass of the tune is a line you could hum back:

- **It walks.** Each note of a statement is a step on the chord's step scale, now and then a skip paid back by a step
  the other way, never a leap inside a statement.
- **It states a figure in a busy rhythm and says it again.** The first phrase's chords each play the figure in the
  busy cell, the same steps from the same note (on a borrowed chord, the same steps from the nearest note of that
  chord's scale), then the half close.
- **It answers in a plainer rhythm, by its kind.** The second phrase plays the figure's shape in the plain cell: moved
  up a fourth (sometimes a fifth, sometimes down), or again from the same or a nearby note, or inverted. The last
  statement differs in one note. Then the landing, home or in the air as the form says, and the breath.
- **B is a second figure or the swap.** Three tunes in five, B is its own figure built the same way, a step over A,
  holding the tune's high point; two in five, B is A with its rhythms traded, the plain cell first and the busy cell
  second.
- **It stays inside nineteen semitones,** both ideas together, and each idea's high point sounds in one statement.

What the user hears: the same singers, the same room, the same casting and added parts, the same forms; the tune under
them is a walked line instead of a shaped arpeggio, and it is the same line, note for note, in every section of its
type, because every chord it is sung on holds every note it needs.

### 1.3 The step scale

**`stepScale(role, key)`** (new, `tuneMaker.ts`) is the chord's `passingScale(quality, rootPc, key)` less
`TAKEN_OUT[quality]` **(code:** both in `harmonySystem.ts`**)**, as pitch classes in order up from the root: seven notes
on every chord but a sus, six on a sus (no major third over `Isus`). It holds the chord's five recipe tones (every tone
of every recipe is in its quality's scale, and a diatonic chord's five are all in the key) and so the four core tones.
On every chord the key owns (`I`, `Isus`, `ii7`, `iii7`, `IV`, `V`, `V7`, `vi7`) it is the key's major scale, so a
figure moved from one such chord to another keeps its notes exactly; on a borrowed chord (`bVII`, `bVI`, `bIII`, `VI`,
`II7`, `III7`) it is the chord's own scale and a figure keeps its shape in steps with a semitone or two moved.

**A paper note** (`TuneNote.tone`) becomes `{ degree: number, octave: number }`: a place in its chord's step scale (0
the root, up to 6) and an octave, the note name's own (C to B), so `heightOf(note, scale)` is `scale[degree] + 12 ×
octave` as today's is `core[place] + 12 × octave`. Not a pitch string; a place in the chord of its measure (Melody
Logic). `stepDegrees(scale, height, n)`, `nearestStep(scale, height)` and `stepsBetween(scale, from, to)` replace
`stepRungs`, `nearestCore` and `rungsBetween`, counting on the step scale laid octave on octave; `coreTones` stays, for
the first note, the `again` kind's nearby start and the landings, which are chord tones.

**A step onto a note the chord's quality takes out** is not skipped; it is not there to step onto, because the step
scale does not hold it. Over `Isus` in C the line goes D F G, a step of three semitones.

### 1.4 An idea: two cells, a figure, the figure again, the second half by its kind

Written from the section type's written progression and its own stream, as today; never from a section's chords. The
phrases are today's (`ideaBody`: the last chord the landing's, the body before it, the first half rounded up the first
phrase): on four chords two and one, on five two and two, on six three and two. Every sung progression is 4 to 6 chords
(`WALK_CHORDS`: verse and chorus 4 to 6, bridge 4, the intro that plays the chorus the chorus's; a pin may lay
another count, and the rules below hold for any body of one chord or more).

The rules, in the order an idea is written, each draw on the idea's own stream:

1. **The cells** (Q6d). An idea draws two different cells; the one with more notes is its **busy cell** and plays its
   first phrase, the other its **plain cell** and plays its second phrase. Two of the same count: the second is drawn
   again, even over the cells of another count. (The cells' rows and `TUNE_CELLS` do not change; `walk`, `dotted`,
   `run-up`, `turn` and `lilt` have four notes, `long-short-short`, `short-short-long` and `dotted-long` three, `push`
   five, `skip` six.)
2. **The first note** is the first chord's third (or fourth), fifth or root on `TUNE_START_ODDS` (0.5, 0.35, 0.15): a
   core tone, as today.
3. **The kind** (Q6, Q6c, Q7), one draw on `TUNE_KIND_ODDS`, in order: **moved up** 0.35, **moved down** 0.15, **again**
   0.25, **inverted** 0.25. Crawford's shares. The kind decides the idea's **direction** for the window and the chain:
   down for moved down, up otherwise.
4. **The window** (Q8). Both ideas keep inside **the tune's window**: nineteen semitones, `TUNE_WINDOW.behind` (4)
   from A's first note against A's direction and `TUNE_WINDOW.ahead` (15) its way (A rising: 4 under its first note to
   15 over; A falling: 4 over to 15 under). An own-figure A keeps `TUNE_A_HEADROOM` (2) under the window's top, so B has
   room to be the high point. A move that would leave the window goes the other way, as today's rule 6.
5. **The figure.** The first chord plays the busy cell. Its first move is a step against the direction (down for a
   rising idea), with no draw: it pays back the leap where the kind is moved, and starts a rising idea with a dip.
   Each move after is drawn on `TUNE_MOVE_ODDS` over, in order, one step down 0.35, the same note 0.1, one step up
   0.35, a skip down 0.1, a skip up 0.1. After a skip the next move is a step back, with no draw (today's one back
   after two). The same note never sounds three times running: the move becomes a step the direction's way (today's
   rule). **The figure is drawn inside the window less the chain's reach:** the room the kind needs (rule 7: the shift
   and a step for moved, a step for again, nothing for inverted, whose mirror image stays within `behind` of the first
   note), measured on the first chord's step scale, so that every statement sits inside the window with no turn.
6. **The figure again.** Every other chord of the first phrase plays the busy cell with the figure's moves, with no
   draw, from the note of its own step scale nearest the figure's first note (a tie to the lower): on a chord the key
   owns the same notes, on a borrowed one the same steps. **In a falling idea** (moved down) each such chord starts a
   step lower than the chord before: the chain falls through the first phrase, so the high point is the first
   statement's and sounds once. **The half close** stays as it is: the first phrase's last chord is quiet for its last
   `TUNE_HALF_CLOSE_SLOTS` (4) slots, a note that would start there dropped, one that would run into them cut short.
7. **The second half, by its kind.** Each chord of the second phrase plays the plain cell with the figure's moves, as
   many as the plain cell has notes less one, from a start the kind gives:
   - **Moved up or down:** the first note moved by **the shift**, `TUNE_LEAP_STEPS` steps on the chord's step scale,
     three (a fourth) under `TUNE_LEAP_ODDS.fourth` (0.8), else four (a fifth); one draw. This is the idea's leap: from
     the last note sounded before the half close to the moved statement's first note, paid back by that statement's
     first move, a step the other way (rule 5). Where the second phrase has a second chord it starts a step further
     the direction's way (a rising chain or a falling one), so the high point of a rising idea is the last statement's
     and a falling idea's the first's, each once. (The shift is measured from the figure's first note, Q6: "either";
     so the window is kept with no turn, and the heard leap is the shift less the figure's own rise, which the sweep
     tallies.)
   - **Again:** from the same note (under `TUNE_AGAIN_SAME_ODDS`, 0.5; on a borrowed chord its nearest scale note),
     else from the chord's core tone nearest the figure's first note (a tie to the lower; today's rule 3), "a close and
     appropriate starting note" (Crawford, Q6). A second chord repeats it. Its last statement's variation (rule 8)
     lifts the statement's highest note a step, so the idea's high point is reached once.
   - **Inverted:** from the figure's first note, every move the other way: a step down a step up, a skip up a skip
     down, a repeat a repeat ("about the same interval when possible", Crawford, Q6: the same count of steps; the
     semitones as the step scale gives). A second chord repeats it.
8. **The variation.** The body's last statement has one note changed. Under `again`, its highest note moves a step up
   (the first of them where two tie), no draw. Under every other kind, two draws: under `TUNE_VARY_ODDS.last` (0.5) its
   last note moves one step the way the figure's own last move went (the direction's way where that move was none);
   else one note between its first and its last, picked evenly, moves one step the direction's way. A changed note that
   would leave the window goes the other way. Never a new shape: one note of one statement.
9. **The landings** are today's (`landingsOf`): home and in the air, each `TUNE_LANDING_SLOTS` (8) on the last chord's
   first slot, in the octave nearest the note before inside the window, then the breath. The form says which is sung.
   A falling idea rises home.
10. **A flat idea is drawn again,** as today (`TUNE_SPAN_MIN` 5 semitones over its body and home landing,
    `TUNE_REDRAWS_MAX` 20, then kept and marked `flat`).

**Today's rule 7, the between notes, is struck** (Q5): no between mark on paper, no `TUNE_BETWEEN_*`, no `between`
branch in the reader, no between change on the busy side of development (§1.7), no between clause in the
counter-melody's rules 2 and 3 (`counterOf`), no `between` check or tally in the sweep. The list of what goes is §1.8.

**A statement in a cell of n notes plays the figure's first n − 1 moves.** The figure is written in the busy cell, so
it has at least as many moves as any statement needs; the swap (§1.5) plays the figure's full moves in the busy cell
where A played them cut, and A's moves cut where A played them whole.

### 1.5 B: its own figure, or the swap

B is drawn on one draw of its own stream, `TUNE_B_SWAP_ODDS` (0.4; Crawford's, Q9):

- **Its own figure** (0.6): a second idea over the same chords, written by §1.4 on B's stream with its own two cells
  (different from each other; B's busy cell differs from A's, as today's B cell differs from A's), its own kind and
  variation. **Its first note** is a step over A's first note on the first chord's step scale where A rises, and a step
  over the first note of A's last first-phrase statement where A falls (the low end A came down to); so B climbs from
  where A sits low. **B holds the tune's high point by redraw, not by a moved note:** where B's peak (its highest note,
  landings counted) is not over A's, B is drawn again on down its own stream, as a flat idea is, up to
  `TUNE_REDRAWS_MAX` times; the last is then kept and marked `low`, and the sweep's `peak` check lists it. Today's
  fix-up in `writeTune` (B's highest body note moved to the first rung over A's peak, the cause of all 155 failures)
  goes. B keeps inside the tune's window with no headroom: it may use the top.
- **The swap** (0.4; Crawford, Q6a: "between the two ideas"): B is A with its halves' rhythms traded. B's first phrase
  plays A's figure's moves in A's **plain** cell (cut to its notes) from A's first note, the figure again on the other
  first-phrase chords as A's rule 6 did, the half close kept; B's second phrase plays A's figure's **full** moves in
  A's **busy** cell, under A's kind from A's start (A's shift, A's again start, A's inversion), the chain as A's, and
  its own variation drawn on B's stream (rule 8). No lift, no high-point rule: a swapped B is A heard the other way
  round, and the sweep's `peak` check reads only an idea's own high point for it. Its landings are its own
  (`landingsOf` from its own last note).
- **The tune's window is one window** (rule 4), set from A's first note and direction, for A, B and both landings, so
  the whole tune spans nineteen semitones at most. `TUNE_SPAN_MAX` goes with the two windows it joined; `octaveShift`
  in `tuneBars.ts` reads the one window (the shift that puts it inside the singer's octaves with A's first note nearest
  octave 4, unchanged in its rule), and a tune of nineteen semitones always fits octaves 3 to 6.
- **A tune whose forms sing no B** (`answer`) still draws B, whatever is used, as today.
- **`tuneCells`** draws the family, A's two cells and B's two cells on the tune's stream, five draws whatever is used
  (today three); the `taken` chain across a song's verse, chorus and bridge is A's busy cell, so the sweep's `alike`
  check reads that.

`relanded` (the outro that plays the section before) is unchanged: each idea's landings worked out again on the outro's
last chord from its own last note, inside the tune's window. Its landing rule is unchanged; what the degrees add is that
a body note is read on its chord's step scale, so where the outro swaps its last role for an ending chord whose step
scale is not the written one's (a sus has six notes, the others seven) `relanded` is given the progression the tune
was written on and re-seats each note on a swapped chord: its height where the new scale holds it, else the nearest
note of it, a tie to the lower. Notes on chords that did not change are untouched.

### 1.6 The tune's say in a back slot (`reserve`)

The rule in one line (Q1, his): **a chord's back slots play the notes its song's tune needs of it, then are kept and
picked as today.**

- **What a chord needs.** `tuneNeeds(tune, written, colours, letters)` (new, `tuneMaker.ts`): for each chord of
  `written`, the pitch classes the ideas named by `letters` sound on it (their core notes, and each between note's
  step-scale note) that are not among the chord's front tones at `colours` (the recipe's five at two, four at one), in
  order up from the root. The landings are core tones, always front, so they never add a need. Every
  one is a note of the chord's step scale (§1.3), and there are at most three: a step scale has seven notes, the front
  holds four of them at the least, and a sus's six less four is two. So the three back slots always hold them.
- **`voiceChord(role, key, colours, before?, order?, back?, reserve?)`:** `reserve` is the chord's needs. `backSlots`
  lays them first, slots 5, 6, 7 in order; then each slot left is kept or picked exactly as today, a reserved note
  counted as held (no note twice) and a reserved note that rubs counted as the chord's one rub, so no pick after it
  rubs. **Two reserved notes may both rub** (Q3, his: the tune wins over "up to one half step rub"). A reserved note is
  spelt as a passing tone is (`passingOf`'s spelling: by its degree in the key on a chord the key owns, by its interval
  on a borrowed one, the plain name where that is not clean) and marked `false` in `tones`, as a passing tone is, so
  the chairs' ladder and the pitch step pass it by; **the second colour on a chord at one colour**, a recipe tone the
  front leaves out, keeps the recipe's spelling and is marked `false` too (Q4, his), so a chord at one colour still has
  four chord tones. No order moves a reserved slot; `reserve` empty or absent is today's chord exactly. **The chord
  names its reserved slots:** `BuiltChord.reserved?: readonly number[]` (`src/types/song.ts`), the back slots (5 to 7)
  laid from `reserve`, present only when one was; plain JSON, never stored. The chord sweep's rows, its `back` and
  `passing` checks and its tally, the tune sweep's `reserved` tally and the grid tests that re-voice a chord read it
  instead of writing the tunes again.
- **Through the builders.** `chordOf(role, key, colours, before?, draws?, back?, reserve?)` and
  `chordsOf(written, colours, draws?, backs?, reserves?)` in `songWalks.ts` hand each chord its needs by its place in
  the progression; the cycle (`chordsOf`: led from the last, round until the first settles) is unchanged, the reserved
  slots fixed in every round. `sectionOf(type, walked, passes, at, reserves?)` takes them.
- **Where the needs come from.** `songOf` (`songForm.ts`) writes the song's tunes between `walksFor` and the sections:
  `writeTune` for the verse, the chorus and the bridge in `TUNE_TYPES`' order on the stream `songTunes` uses today,
  from each type's walked written progression, the A busy cells chained as `songTunes` chains them, so the tunes are
  the same tunes (the writer moves to one place, `tunesFor(where, writtenByType)` in `tuneMaker.ts` or
  `songSingers.ts`, that `songOf` and `songTunes` both call; `songTunes` keeps its memo and its signature). Each
  section is then handed the needs of what it will sing, the one count `sectionTune` makes: a verse, a chorus, a bridge
  (the ending and the doubled chorus among them) its own type's tune, both ideas; an intro that plays the chorus's
  chords the chorus's idea A at the intro's own colours; an outro that plays the section before that tune's two ideas
  on its chords but the last, whose landing is a core tone; a connector, an intro or an outro on a walk of its own, and
  a section whose chords are not as many as its tune's, nothing. A pinned section's tune is written from the pinned
  progression, as `songTunes` writes it today, so its chords are reserved the same.
- **What it changes beside the tune.** On every sung section of every song some back slots that today keep a note or
  pick a colour play the tune's note instead, so a robot's melody on index 5, 6 or 7 plays it, and the keep's "same
  robot plays the same note twice" (Crawford, 2026-12-09) holds less often there. The notes are the chord's own scale
  notes, which the back slots were already for ("for colour and passing tones"), and a tune needs about one to three
  of a chord's slots; the chord sweep's tallies say how many after the slice (§5.2). Two of the chord sweep's checks
  (`chordSweepChecks.ts`) must learn the reserved slot: `back` (`backFault`: a picked slot playing a non-colour while a
  colour is left out) and `passing` (a slot marked false is none of the recipe's tones and at most one rubs: a reserved
  second colour is a recipe tone, and two reserved notes may rub). Its `colours` check (a chord's chord tones as many
  as its colours) is untouched, since every reserved slot is marked false. The rows gain a `reserved` reason.
- **What it proves.** With the `reserve` slice alone, today's tune maker still in place, every between note is filled
  (its slot is reserved) and the sweep's between tally reads 100 %; after `walk`, the sweep's `slot` check (a written
  note its chord does not hold, left unsung) reads none over every world, which is the proof that every step is
  singable, and the `reserved` tally says what it cost.

- **A place with fewer step notes (ruled 2026-12-18).** Where a between place's two notes have no step-scale note strictly
  between them, the between note is not marked: the note before keeps its full length and is held through the place, so
  the tune's rhythm holds and the place is syncopated, the held note sounding where the missing note would have. No
  between note is then left without a pitch to sing, so the reserve has nothing to fill there. The rhythm's draw is
  taken at every place, as before. This moves the tunes at those places only, and the sweep's between tally reads
  every marked between note filled.
- **A pick does not rub a reserve (ruled 2026-12-18).** A passing tone picked into a back slot that is a half step from a
  reserved note is not picked: the reserve's note is read against the picks as well as the front, so two reserved notes
  may still rub each other (Q3) but a pick never rubs a reserve. A chord with no reserve is as before.
- **An intro on a walk that is not the tune's (ruled 2026-12-18).** An intro that plays its song's chorus takes the
  chorus's tune's needs only where its written key and roles are the tune's; a pin that rewrites the chorus's tune
  leaves the intro's walk as it was, and the intro takes no reserve (`sectionNeeds` returns nothing). The count rule
  (§1.6's "a section whose chords are not as many as its tune's") is the floor of that rule, not the whole of it.

### 1.7 Reading the tune, in bars, developed

- **`readOn` in `tuneBars.ts`** reads a degree note as it reads a core note today: the first slot of the section's
  chord that holds its pitch class, in its octave. With the reserve, every note has a slot; a note with none is still
  left unsung and listed by the sweep, a guard, not a rule. The between branch goes with the between notes.
- **In bars and in a singer's octave:** unchanged (`cutInBars`, `tuneBar`, `octaveShift` on the one window,
  `TUNE_OCTAVES`).
- **Developed:** the calm changes keep their ties (the notes off a quarter, then the second and fourth quarters; the
  between tier goes); the busy changes are the strikes alone (a note of a quarter or longer struck again halfway, the
  longest first). A pass has fewer busy positions than today, so a full group in front makes the tune a little less
  busy than it does now; `tuneChanges` counts what there is. Nothing else of §1.7 of the singer's spec moves.
- **The harmony** (the second chair's rule on the chord tones) and **the counter-melody** (core tones under the tune,
  `counterOf`) are unchanged in rule; a tune note on a reserved slot marked `false` is read by the chairs as a lead on a
  passing tone is today (from the chord tone next to it), and `counterOf`'s between clauses go with the between notes.

### 1.8 What does not move, and what goes

**Does not move:** the rows of `TUNE_CELLS`, `TUNE_FORMS` and `formFor`; `landingsOf` and `relanded`'s landing rule (§1.5
gives it the written progression, to re-seat a note on a swapped chord); the half close and the breath; `TUNE_SLOTS_PER_CHORD`, `TUNE_START_ODDS`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS`,
`TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX`, `TUNE_OCTAVES`, `TUNE_COUNTER_UNDER_MIN`; `sectionTune`, `tuneBarOn`, the casting,
`laySingers`, the room, the lift, the dip, the harmony, the counter-melody's rules, the `?debug` lines, the switch
(`pin=sing`, `cast`, `join`); the robots' own melodies (`generateMelodyForRobot`, Note Variance, Pitch Repeat), the
company melody and its chairs; the forms' letters and what each section sings. Nothing is saved: an untouched world
still saves and shares as `robotOverrides: {}`.

**Goes (Q5, his):** the rung (`stepRungs`, `nearestCore`, `rungsBetween` replaced by their step-scale forms);
`TUNE_MOVE_ODDS.climb` and the climb; `TUNE_SPAN_MAX` and the second window; `TUNE_B_LIFT_RUNGS`; the B fix-up in
`writeTune`; `TUNE_BETWEEN_ODDS`, `TUNE_BETWEEN_GAP_MIN`, `TUNE_BETWEEN_FROM_SLOTS`, `markBetween`, `TuneNote.between`,
`readOn`'s between branch, the between tier of `calmChanges`, the `between` kind of `busyChanges`, `counterOf`'s
between clauses, the sweep's `between` check, its `heard` positions and its between tallies, and the sheet's between
words.

### 1.9 The sweep

`npm run sketch:tunes` keeps its worlds (the three presets and the grid's first hundred, under Classic's bands, each on
its roster), its page, its contours, its casting and fuller-pass columns and Gate T's links. What changes:

- **The words:** a move in steps on the chord's step scale; an idea's heading names its two cells, its kind and, for
  B, `own` or `swap` (`A · skip / walk · moved up +3`, `B · swap`).
- **The checks:** `core` becomes `scale` (a written note none of its chord's step scale, or a first note or landing
  none of its core tones); `step` counts in steps: inside a statement a move is a step, or a skip followed by a step
  back, and the first move of every statement is a step against the idea's direction; between the first phrase's
  statements the start is the nearest note of the chord's scale to the figure's first (a step lower each chord in a
  falling idea); into the second phrase the start is what the kind gives (the figure's first note moved
  `TUNE_LEAP_STEPS`, or the same note or the nearest core tone, or the first note itself), its second chord a step
  further for moved; **`shape`** (new): every statement's moves in steps are the figure's cut to its cell, inverted
  under that kind, the last statement allowed one note off; a swapped B's halves are A's with the cells traded;
  `window` reads the one window from A's first note and direction (an own-figure A's top less the headroom); `peak`
  lists a tune whose forms sing B with an own-figure B's peak not over A's, and an idea whose highest note sounds in
  more than one statement; `slot`, `grid`, `bars`, `landing`, `breath` and `alike` (on A's busy cell) stay; `between`
  goes.
- **The tallies:** the kinds drawn beside `TUNE_KIND_ODDS`, and B's own and swap beside `TUNE_B_SWAP_ODDS`; moves by
  kind (steps, repeats, skips, and the heard leap into the second phrase by its size in steps and in semitones); the
  shifts drawn beside `TUNE_LEAP_ODDS`; the again starts beside `TUNE_AGAIN_SAME_ODDS`; the variations by kind beside
  `TUNE_VARY_ODDS`; the busy and plain cells drawn; the ideas by span and the tunes' spans; B's redraws for the high
  point and the `low` ideas kept beside the `flat`; **reserved** (new, from the sections' chords): back slots reserved
  a chord (0, 1, 2 or 3), their share of all back slots in sung sections, chords with two reserved rubs, and how many
  reserved notes are the second colour at one colour; `unsung` written notes (expected none).
- **The sheet** ([TUNE_SHEET.md](../reference/TUNE_SHEET.md)) is rewritten to the new words, rules, numbers and
  strikes, its "Today's run fails 155 checks" paragraph replaced by the new run's line.

### 1.10 The listen and the gate

**Gate W** (the walk), after the `walk` slice: Crawford's listen on the three presets, each under `pin=sing:<n>` on
Gate T's links (Kryndara `section:3,sing:1`; Vessport Null `section:2,sing:2`; Halcyon Drift `section:3,sing:3`, the
sheet's table) and without a pin, on a chorus and a verse each. What to hear: a line that goes somewhere and comes
back, the same each time its section comes round, the figure heard again, moved or mirrored, before the landing. Pass
is his word; a strike is a row of the sheet's table (a number, a cell, a rule with its test RED first). No perf bar:
the harness reports a song's tunes written cold beside `songOf` cold, as it does today (the singer's spec, A30), and
`songOf` now carries the writing.

---

## 2. Target File Structure

```text
src/
├── constants/index.ts                 the tune block: TUNE_MOVE_ODDS one row in steps; TUNE_WINDOW { behind, ahead };
│                                      TUNE_A_HEADROOM, TUNE_KIND_ODDS, TUNE_LEAP_STEPS, TUNE_LEAP_ODDS,
│                                      TUNE_AGAIN_SAME_ODDS, TUNE_VARY_ODDS, TUNE_B_SWAP_ODDS new; TUNE_MOVE_ODDS.climb,
│                                      TUNE_SPAN_MAX, TUNE_B_LIFT_RUNGS, TUNE_BETWEEN_* struck
├── engine/
│   ├── harmonySystem.ts               voiceChord's `reserve`; backSlots lays reserved notes first        (reserve)
│   ├── harmonySystem.test.ts          its tests                                                          (reserve)
│   ├── songWalks.ts                   chordOf, chordsOf, sectionOf take the needs                        (reserve)
│   ├── songForm.ts                    songOf writes the tunes first and hands each section its needs     (reserve)
│   ├── songForm.test.ts               every sung section's chords hold every tune note; songOf's tunes
│   │                                  are songTunes's                                                   (reserve)
│   ├── songSingers.ts                 songTunes shares the writer (tunesFor)                             (reserve)
│   ├── songSingers.test.ts            unchanged behaviour, fixtures moved to degrees                     (walk)
│   ├── tuneMaker.ts                   stepScale, stepDegrees, nearestStep, stepsBetween, tuneNeeds (reserve);
│   │                                  TuneNote.tone as a degree; Idea with two cells and a kind; ideaBody,
│   │                                  writeIdea, writeTune (own B or the swap) rewritten; markBetween struck;
│   │                                  counterOf's between clauses struck                                 (walk)
│   ├── tuneMaker.test.ts              RED first for each rule                                            (both)
│   └── tuneBars.ts                    readOn on degrees, the between branch struck; development without
│                                      the between change; octaveShift on the one window                  (walk)
├── types/song.ts                      BuiltChord.reserved?: the back slots laid from the reserve         (reserve)
├── systems/
│   ├── chordSweepChecks.ts            `back` and `passing` learn the reserved slot                        (reserve)
│   ├── chordSweep*.ts                 a `reserved` reason and tally on the back slots                    (reserve)
│   ├── tuneSweep.ts                   checks: scale, step in steps, shape, window, peak; between struck;
│   │                                  the kinds, swap, reserved and unsung tallies                       (both)
│   ├── tuneSweepReport.ts             the new lines                                                      (both)
│   └── tuneSweep.test.ts              the checks on fixtures                                             (both)
scripts/sketch/tunes.harness.ts        prints the new tallies; the cost's tune rows time tunesFor cold    (both)
docs/
├── reference/TUNE_SHEET.md            rewritten: words, rules, numbers, strikes, reading the sweep         (walk)
├── MELODY_SYSTEM.md                   "The tune": an idea, B, read on a section's chords                  (walk)
├── HARMONY_SYSTEM.md                  "The back slots" (the reserved slot first), "A tune's note and its slot"
│                                      (degrees, no between note)                                        (both)
├── reference/CHORD_GRAMMAR_SHEET.md   the back slots' order and strikes                                   (reserve)
├── todo/roadmap.md, todo/plan.md      roadmap 104's status; Stage 7                                       (both)
└── CLAUDE.md                          Melody Logic's sentence on a chord's inputs: his, before `reserve` merges
```

Nothing new under `src/components/`, `src/stores/` or `src/content/`: no control, no copy, no state.

---

## 3. Implementation Boundaries & Constraints

- **Strict scope:** the files above. Nothing in `generateMelodyForRobot`, `melodyDevelopment.ts`, `companySeats.ts`,
  the casting, the room, the lift, `AudioEngine.ts`, `melodyRegistry.ts`, `headroom.ts` or any store.
- **Melody Logic holds as written, with one sentence his to extend.** A tune on paper is a place in its chord's step
  scale and an octave; what plays is a slot, 0 to 7, of the chord of its measure, its letter read from that chord;
  the chords are worked out when the song is and never written by hand, saved or linked. The guardrail's sentence
  gains the tune as an input, in his words, in CLAUDE.md only (the Copilot file is a pointer), before `reserve`
  merges.
- **Pure and seeded.** `tuneMaker.ts`, `tuneBars.ts`, `harmonySystem.ts`, `songWalks.ts` and `songForm.ts` stay pure:
  no store, no clock, no Tone, no GSAP. Every draw is on the tune's own streams (`<world>:song:<place>:tune:<type>`,
  `:A`, `:B`) and the chord streams (`:order:`, `:back:`) are not moved: a reserved slot ignores its keep and pick
  pair, so the pairs after it fall where they fall today. Even draws where a pick is seeded (`pick`).
- **No "keep the existing sound" clause.** Every seed's tunes change, and every sung section's chords change in the
  back slots.
- **No control, nothing saved.** No new `?pin=` part, no field on `Locale`, `Robot` or a save; `robotOverrides: {}`
  on an untouched world.
- **No new dependency.**
- **Tests exercise code, never text** (CLAUDE.md): a test imports `tuneMaker.ts`, `harmonySystem.ts`, `songForm.ts`
  or the sweep and checks what it gives. No docs guard, no source scan. A docs-only task has a Read, not a test.
- **Ask first:** any change to the chord grammar's keep or pick order beyond the reserved slot, or to the forms or the
  cells' rows.

---

## 4. Code Style & Architecture Conventions

As `tuneMaker.ts` is written today: one named export a rule where a rule is a unit, a doc comment that names the spec
section and the rule, constants from `../constants`, a height in semitones over C of the tune's octave 0, a draw taken
from a `rand` handed in.

```typescript
// The step scale (docs/specs/THE_PITCH_WALK.md §1.3): the notes a chord's line moves on, in order up from the root.
export function stepScale(role: string, key: KeyName): number[] {
  const r = roleOf(role);
  if (!r) throw new Error(`stepScale: no role ${role}`);
  const root = concrete(role, key).root;
  const out = (TAKEN_OUT[r.quality] ?? []).map((step) => (root + step) % 12);
  return passingScale(r.quality, root, key).filter((pc) => !out.includes(pc));
}

/** The note `n` steps up (negative, down) from `height` on `scale` laid octave on octave (§1.3). At 0, `height`. */
export function stepDegrees(scale: readonly number[], height: number, n: number): number { /* as stepRungs */ }
```

- **Names:** `stepScale`, `stepDegrees`, `nearestStep`, `stepsBetween`, `tuneNeeds`, `tunesFor`; constants
  `TUNE_*` in the tune block of `src/constants/index.ts`, each with a comment naming its rule.
- **Types:** `TuneNote.tone` is `{ degree: number; octave: number }`; `Idea` carries `cells: { busy, plain }`, `kind`
  (`'up' | 'down' | 'again' | 'inverted'`), `swap?: true` on B, `low?: true` beside `flat?: true`, `redraws?: number` (the tries a flat or high-point redraw took, absent where none
  was taken); `voiceChord`'s
  `reserve` is `readonly number[]` (pitch classes); `chordsOf`'s `reserves` is `readonly (readonly number[])[]`, one
  a chord.
- **Formatting:** Prettier's; no inline magic numbers (each a named constant); comments say what, in the repo's plain
  voice.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

Each is a behaviour a test can fail on before the change; the plan names one a task. Fixtures carry a
distinguishing value where parity could pass by coincidence.

**`reserve` (`harmonySystem.test.ts`, `songForm.test.ts`, `tuneMaker.test.ts`):**

- `voiceChord('I', 'C', 2, undefined, undefined, undefined, [11])` plays B in slot 5, marked `false`, spelt `B`; its
  slots 6 and 7 are today's picks less the note held (D, A at two colours); no note twice.
- A reserve of three fills all three slots in order up from the root, nothing kept or picked; a reserve of a front
  tone is ignored; a reserve on a chord with `before` keeps nothing into a reserved slot and keeps as today into the
  others, on the same pairs (the pairs do not shift).
- A reserved note that rubs blocks a rubbing pick after it; two reserved notes that both rub are both laid.
- The second colour at one colour, reserved, is laid, marked `false`, spelt as the recipe spells it.
- `tuneNeeds`: on a tune fixture over `I IV V I` in C, each chord's needs are its sounded non-front pitch classes, in
  order up from the root, at most three, each in the chord's step scale; the intro's at one colour includes the
  second colour where the tune sounds it.
- `songOf` over the sim's worlds and the three presets (the `*.worlds.test.ts` shape): for every section
  `sectionTune` says sings, `ideaOnChords` reads every paper note of every letter of its form (none unsung); a
  connector's and an own-walk intro's chords carry no reserved slot; `songOf`'s tunes equal `songTunes`'s for the
  same world and place.
- `chordsOf` with reserves settles its cycle as before on a fixture that settles, and falls back as before on one
  that never does.

**`walk` (`tuneMaker.test.ts`, `songSingers.test.ts`, `tuneSweep.test.ts`):**

- `stepScale('I', 'C')` is C D E F G A B; `stepScale('Isus', 'C')` has no E; `stepScale('bVII', 'C')` is B♭ major's;
  every role in every key: six or seven classes, each the chord's core tones among them.
- `stepDegrees`, `nearestStep`, `stepsBetween`: a step up from E on I in C is F, down is D; from B up is C an octave
  higher; a note off a borrowed chord's scale counts from its nearest.
- The cells: two different cells an idea, the one with more notes first; two of one count redraw the second; B's own
  busy cell differs from A's; the `taken` chain reads A's busy cell.
- The kind: drawn on `TUNE_KIND_ODDS` in its order; the direction down for moved down only.
- The figure: its first move is a step against the direction; every move is a step, a repeat, or a skip followed by a
  step back; no note three times running; every note inside the window less the chain's reach for its kind.
- The figure again: on `I IV` in C the second statement's notes are the first's moved to IV's nearest start with the
  same steps (the same notes where the scale is shared); on `I bVII` the same steps on B♭'s scale; in a falling idea
  each first-phrase chord starts a step lower.
- The half close trims the first phrase's last statement as today (the existing test, kept).
- Moved: the second phrase's first statement starts `TUNE_LEAP_STEPS` over (or under) the figure's first note on its
  chord's scale, three under a draw below `TUNE_LEAP_ODDS.fourth` and four over it, with the figure's steps cut to the
  plain cell; its second chord, where there is one, a step further.
- Again: the start is the same note under the draw, else the chord's nearest core tone; the last statement's highest
  note is a step up.
- Inverted: each move the figure's reversed, from the figure's first note.
- The variation: exactly one note of the last statement differs from the kind's statement, by one step; under the
  `last` draw it is the last note, the way the figure's last move went; else an inner one, the direction's way.
- The window: no note of A, B or any landing outside nineteen semitones round A's first note the way its direction
  gives; no note of an own-figure A above the top less `TUNE_A_HEADROOM`; every statement inside with no turn (a
  fixture whose figure would otherwise reach the top).
- B, own: drawn under `TUNE_B_SWAP_ODDS`' complement; its first note a step over A's first (A rising) or over A's last
  first-phrase start (A falling); its peak over A's on a fixture, or drawn again and marked `low` after
  `TUNE_REDRAWS_MAX` on a fixture that pins B under A.
- B, swap: its first phrase is A's figure's moves cut to A's plain cell from A's first note; its second phrase A's
  figure's full moves in A's busy cell under A's kind; its variation its own; no lift; no `low` mark.
- No between note on paper; `readOn` reads a degree note to the first slot holding it; `calmChanges` and
  `busyChanges` with no between tier or kind (`tuneChanges` counts fall accordingly); `counterOf` on a tune with no
  between notes gives the same line as before on a fixture with none (the existing tests, their fixtures moved to
  degrees).
- The sweep's checks on fixtures: `scale`, `step` (a skip not paid back; a leap inside a statement; a statement's
  first move the direction's way), `shape` (a statement whose steps are not the figure's; an inverted statement not
  mirrored; a swapped B whose halves are not A's traded; a last statement two notes off), `window` (a note over A's
  headroom), `peak` (an own B not over A; a high point in two statements); `between` gone; the kinds, swap, `reserved`
  and `unsung` tallies on a fixture song.
- `tuneTables.test.ts`: the cells' and forms' tests are unchanged and still pass; its rows that read `TUNE_MOVE_ODDS`
  (the climb struck) and `TUNE_WINDOW` (`behind` and `ahead` for `under` and `over`) move with the constants at Tasks
  20 and 23.

### 5.2 Runs (the proof; not tests)

- **`npm run sketch:tunes` after `reserve`:** the between tally reads every marked between note filled; the `slot`
  check lists nothing; the new `reserved` tally gives back slots reserved a chord and their share.
- **`npm run sketch:chords` after `reserve`:** the `back` and `passing` checks pass with the reserved reason; the
  tallies say how many back slots moved.
- **`npm run sketch:tunes` after `walk`:** `## Checks` reads `None.` (or each failure is read and struck or ruled);
  the kinds' and B's shares sit beside their odds; the spans tally peaks under twelve for an idea and at or under
  nineteen for a tune; the moves tally shows steps the large majority; the heard leaps tally and the shifts beside
  their odds; `unsung` none; `low` and `flat` counted.
- **The harness's cost lines:** a song's tunes written cold beside `songOf` cold, as today; reported, no bar.
- **The docs:** each a Read against the shipped code.

### 5.3 Gate (stop)

**Gate W, after `walk`:** Crawford's listen (§1.10). Nothing after it is planned: a strike goes back through the
sheet's table and the sweep, then the listen again.

### 5.4 Success criteria

- [ ] Every note of every tune is a place in its chord's step scale on paper, and a slot of the chord of its measure
      when it plays: the sweep's `slot` check lists none unsung over every swept world.
- [ ] Inside a statement every move is a step, or a skip paid back by a step: `step` lists none.
- [ ] Every statement of an idea is the figure, cut to its cell, moved, again or inverted by the idea's kind, the last
      one note off at most; a swapped B is A with its cells traded: `shape` lists none.
- [ ] The kinds' and B's shares over the sweep sit beside `TUNE_KIND_ODDS` and `TUNE_B_SWAP_ODDS`.
- [ ] No note of a tune is outside nineteen semitones from four against A's direction from its first note; an
      own-figure A keeps its headroom; `window` lists none; the spans tally shows an idea about an octave or less.
- [ ] An own-figure B's peak is over A's in every tune whose forms sing B, or the idea is marked `low` and counted; an
      idea's highest note sounds in one statement only, or `peak` lists it.
- [ ] No between note anywhere: on paper, in the reader, in development, in the counter-melody, in the sweep.
- [ ] The same tune, note for note, in every section of its type: `ideaOnChords` reads the same slots' pitch classes
      in each (the worlds test).
- [ ] The cells' rows, the forms, the landings, the casting, the room, the lift, the added parts, the robots' melodies
      and the chairs are unchanged in rule and in test.
- [ ] Deterministic: the same world and song write the same tunes and chords; the chord streams' pairs do not shift.
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [ ] Gate W passed on Crawford's word.

---

## 6. Git & Workflow Context

- **Branches:** `feature/pitch-walk-reserve`, then `feature/pitch-walk` from `main` once the first is merged. Crawford
  handles branches, staging, commits and merges; one PR a slice, each reviewed by the review skill before it opens.
- **Commits:** one a task, imperative, naming the rule or the check (`Lay the tune's needs in a chord's back slots
  before the keeps`), the task's Proof stated (RED test, Look or Read).
- **Docs on the slice that makes them:** the sheet and the system docs change on `walk`; HARMONY_SYSTEM.md's back
  slots and the chord grammar sheet on `reserve`; roadmap 104's status at each merge; CLAUDE.md's sentence by him
  before `reserve` merges.
- **Nothing archived here:** roadmap 104 goes to the archive on Gate W, by the conventions.

---

## 7. Assumptions and Open Questions

### 7.1 The numbers, in one table

The shares marked **his** are Crawford's rulings of 2026-12-17; the rest are Claude's first cuts. The sweep is where
each is read; the sheet's table is where it is struck.

| What | Value | Constant |
|---|---|---|
| The first note | the third 0.5, the fifth 0.35, the root 0.15 (as is) | `TUNE_START_ODDS` |
| Cells an idea | two, different; the one with more notes first | rule 1 (`tuneCells`) |
| The kind (**his**) | moved up 0.35, moved down 0.15, again 0.25, inverted 0.25 | `TUNE_KIND_ODDS` |
| A move in the figure, in steps | one down 0.35, the same 0.1, one up 0.35, a skip down 0.1, a skip up 0.1 | `TUNE_MOVE_ODDS` (one row) |
| The figure's first move | a step against the direction, no draw | rule 5 |
| The tune's window (**his**, 19) | 4 semitones against A's direction from its first note, 15 its way | `TUNE_WINDOW` `{ behind, ahead }` |
| A's headroom under the top (own-figure A) | 2 semitones | `TUNE_A_HEADROOM` |
| The shift (moved) | 3 steps (a fourth) 0.8, 4 (a fifth) 0.2 | `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS` |
| The again start | the same note 0.5, else the nearest core tone | `TUNE_AGAIN_SAME_ODDS` |
| The chain's step on a second chord (moved) | 1 step, no draw | rule 7 |
| The variation | the last note 0.5, else an inner note; one step; under again the top note up | `TUNE_VARY_ODDS` |
| B (**his**) | its own figure 0.6, the swap 0.4 | `TUNE_B_SWAP_ODDS` |
| An own B's first note | a step over A's first (A rising) or over A's last first-phrase start (A falling) | rule in §1.5 |
| B's redraw for the high point | up to 20, then kept and marked `low` | `TUNE_REDRAWS_MAX` (as is) |
| A flat idea | under 5 semitones; 20 redraws (as is) | `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX` |
| The half close, the landing, the breath | 4 slots; 8 and 8 (as is) | `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS` |
| Reserved slots a chord | up to three, the back slots in order | the recipe's arithmetic, no constant |
| The sweep's worlds | the 3 presets + the grid's first 100, under Classic (as is) | — |

### 7.2 The questions, as ruled (2026-12-17)

Put to Crawford in this session, one dialog at a time, with a recommendation each; his answers in his words where he
gave them.

| # | The question | Ruled |
|---|---|---|
| Q1 | How a step is always singable | **The tune's say in a back slot** (§1.6). The fall-back to a chord tone was laid out with its cost (about one note in six bends or drops, Claude's estimate from the 62.6 % between-note fill) and not taken. The guardrail's sentence is his to extend. |
| Q2 | Slices | **Two slices, two PRs** (§0). |
| Q3 | The rub rule against the tune | **The tune wins:** two reserved notes may both rub. |
| Q4 | The second colour at one colour | **Reserved, marked a passing tone.** |
| Q5 | The between note | **Dropped,** with the rung, the climb, the second window and the B fix-up. |
| Q6 | The leap, and the second half | "Either" on where the leap is measured from (the spec keeps the figure's first note). And the second half is not one rule: "sometimes no jump, sometimes we take the shape of the melody and apply it again with the new chord tones from the same (or a close and appropriate) starting note. sometimes we do those but invert the melody - go up when we would have gone down, about the same interval when possible. sometimes the phrase gets swapped - if the first half has a busy line and the second half does not, on the repeat the second half gets the busy line applied (with the correct chord tones etc of course)." → the kinds of §1.4 rule 7 and the swap of §1.5. |
| Q6a | What "swapped" means | **Between the two ideas, A and B:** B is A with the busy and plain halves swapped (§1.5). |
| Q6b | How the kind is chosen | **Weighted from the start,** then: |
| Q6c | The shares | **Moved 50 (up 35, down 15), again 25, inverted 25** (`TUNE_KIND_ODDS`). |
| Q6d | Two rhythms an idea | **Two cells an idea, the busier in the first half** (rule 1). |
| Q7 | Direction | **Up or down on a draw:** moved down is a kind; a falling idea chains down through both halves and rises home (rules 6, 7, 9). |
| Q8 | The window | **Looser: 19 semitones for the tune** (`TUNE_WINDOW` 4 and 15). |
| Q9 | B | **Drawn an idea: own figure 60, swap 40;** the high-point rule applies to an own-figure B only. |
| Q10 | Where it sits in plan.md | **Before launch, next after this spec:** Stage 7, ahead of the preset links. |

### 7.3 What this spec filled in beside the rulings (each Claude's)

- The step scale is the passing scale less the taken-out notes (§1.3), so a sus has no third to step onto.
- A statement in a cell of n notes plays the figure's first n − 1 moves; the figure is written in the busy cell so it
  is never short (§1.4).
- The figure's first move is a step against the direction; a skip is paid back; the same note never three times
  (rule 5).
- The figure is drawn inside the window less its kind's reach, so no statement turns (rule 5).
- A falling idea chains down a step a chord through both halves, and rises home (rules 6, 7).
- The `again` kind's start: the same note or the nearest core tone, 0.5; its variation lifts the top note so the high
  point is reached once (rules 7, 8).
- The inverted kind mirrors moves in steps, from the figure's first note (rule 7).
- An own B's first note: a step over A's first or, for a falling A, over A's low end (§1.5); B's high point by redraw,
  marked `low` when it cannot (§1.5).
- A swapped B's second phrase plays A's figure's full moves in A's busy cell under A's kind; its variation is its own;
  no lift, no high-point rule (§1.5).
- `tuneNeeds` counts needs against the section's own colours; the intro reserves the chorus's A, the outro the
  borrowed tune's two ideas on its chords but the last (§1.6).
- A reserved slot ignores its keep and pick pair so the chord streams do not shift (§3).
- The sweep's words, checks and tallies (§1.9); Gate W's shape (§1.10); the slice names and branches (§6).

---

## Out of scope (deferred)

- **The robots' own melodies and `generateMelodyForRobot`:** the roadmap entry's first reading, struck in the
  interview's Q1.
- **The company melody and the chairs.**
- **The cells' rows, the forms, the casting, the room, the lift, the harmony and the counter-melody's rules.**
- **Recognisability across passes:** development at the group's fullness beyond what §1.7 keeps, and how many tunes a
  song and a setlist carry (the interview's Q2 placed the randomness inside one pass).
- **A new tune each time a section comes round.**
- **Any control over the tune.**
- **A tune aware of its section's colours** (Q4's third way): the tune maker reads a written progression, not a
  section.
- **The chord grammar's keep and pick order beyond the reserved slot:** the back slots stay "for colour and passing
  tones" as ruled 2026-12-09.
- **A B that swaps halves pass to pass** (Q6a's first reading): a tune is the same every pass.
