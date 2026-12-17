# Phase Spec: The Song's Singers — up to three freelancers sing tunes written to a song's chords

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/data/tuneTables.test.ts src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/engine/songForm.test.ts src/engine/sectionGroups.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/audioEngine/busLifts.test.ts src/engine/AudioEngine.test.ts src/data/bands/singer.test.ts src/systems/spawnSystem.test.ts src/systems/aspectDeal.test.ts src/utils/sessionDiff.test.ts src/systems/robotSystems.test.ts src/systems/lifecycleSim.test.ts src/systems/audioBudgetSystem.test.ts src/systems/tuneSweep.test.ts src/utils/debugParams.test.ts src/components/debug/hudLines.test.ts src/engine/loudnessFloor.test.ts src/systems/busyRun.test.ts src/systems/spawnSystem.songStart.test.ts src/hooks/useIsSinging.test.ts src/components/panels/screen/screens/RobotScreen.test.tsx`
> - The tune sweep (§1.14, §5.3): `npm run sketch:tunes` (new), which writes `scripts/sketch/out/tune-sweep.md`
> - The busy run and the song run, for what moves: `npm run sketch:busy`, `npm run sketch:songs`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`. The switch (§1.13) is read on the dev server only, for example
>   `http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=section:2,sing:4` (the opener from its
>   second section, its first chorus where no connector comes before it, robot 4 singing; the plan names the
>   section and the robot for each preset world)

**Status: shipped and archived, 2026-12-17.** All five slices are merged (PRs #694 and #695, #696, #699, #700 and #701),
with the band's dip by the band out after them (#703); Gates T, S and L passed; roadmap 103 is archived (the plan's
Task 72). What was left as it is stands on roadmap 103's stub. The history follows.

**Status, as it went:** spec written 2026-12-11 from the confirmed intent [docs/intent/the-singer.md](../intent/the-singer.md)
(`interview-me`, 2026-12-11: nine questions and the restate), after [the idea](../ideas/the-singer.md)
(`idea-refine`, 2026-12-10). Roadmap
[103](../todo/roadmap.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords), Stage 6
of [plan.md](../todo/plan.md). **Not yet approved.** The plan, [docs/tasks/THE_SINGER.md](../tasks/THE_SINGER.md),
was written on this spec's defaults (2026-12-11). The first slice, `tune`, was built on `feature/singer-tune`
(2026-12-12, the plan's Tasks 1 to 26) and closed at Gate T (2026-12-13); the second, `cast`, was built on
`feature/singer-cast` (2026-12-14 to 2026-12-15, Tasks 28 to 48) and merged (PR #696); the third, `room`, was built on
`feature/singer-room` (2026-12-15, Tasks 49 to 59), passed Gate S, room, and merged (PR #699); the fourth, `harmony`, was
built on `feature/singer-harmony` (2026-12-16, Tasks 60 to 65), passed Gate S, harmony, and merged (PR #700); the fifth
and last, `counter`, is built on `feature/singer-counter` (2026-12-17, Tasks 66 to 70), and **Gate S, counter, is
next**, then Gate L, the twenty-minute listen with all five on `main`. All five slices are built. Where the build moved
from this spec is in §8, "As built".

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-11 on `docs/singer-intent` (eb52aa84,
on `main` at 4525e011 with roadmap 102 merged and archived). Everything marked **(docs)** is a number the system docs
or the idea already hold. **No number new to this spec is measured:** every rule in §1.3 to §1.19 is a first cut, each
Claude's, and the sweep (§1.14) reads the tunes on paper before anything is heard.

**Three things found while writing it, each of which moves a lean of the intent.**

1. **The range needs a smaller rule than the intent's** (§1.9, Q6). Every seeded octave range is already three
   octaves wide **(code:** `OCTAVE_REGISTERS`**)** and a tune spans an octave and a fifth at most, so every seeded
   robot can hold a tune. What a range decides is where the tune sits: about its middle octave. A bass robot would
   sing its tune around octave 2, which is a bass line and is not heard on a phone. So the rule written here is one
   thing: **a singer never draws the bass register.** Nothing else of the range moves.
2. **A tune cannot be written straight into slot numbers** (§1.4, §1.6). A chord's slot order is drawn, and two
   sections of one type can be voiced with other colours and other back slots **(docs:**
   [HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md)**)**. A tune written as "slot 3, slot 1" would be a different tune in
   the second chorus. So a tune is written on the four tones every voicing of a chord holds, and turned into slot
   numbers against each section's own chords when it is read. What plays is still a slot number of the chord of its
   measure: Melody Logic holds as written.
3. **The band's room is counted in whole bars** (§1.15). A robot's part is worked out once a measure **(code:**
   `partsAt`, `readOn`**)**, so the band cannot be held down for half a bar. The tune is therefore written to leave
   the band whole bars: every idea ends on a held note and then half a chord of rest.

**The words.** The song form's, How busy's and the chord grammar's stand (a section, a pass, the hold, the rating,
fullness, the group in front, a chord tone, a passing tone, the pin, the break, an ending). The company melody's
stand too (a lead, a chair, a rung of a chord's ladder). This spec adds these, each plain:

- **A singer** is a freelancer (a robot in no company) cast to sing a song's tunes. "Solo" is Monitor Mode's
  control, so the code and the docs say singer.
- **A tune** is what a section type sings in a song: one or two ideas, in an order.
- **An idea** is one line as long as one pass of the section's chords. A tune has an idea **A** and an idea **B**.
- **A form** is the order a section sings its ideas in, a letter a pass. A small letter (`a`) is the idea ending **in
  the air** (on a note that wants to move on); a capital (`A`) is the same idea **coming home** (on a note at rest).
- **A slot** is a sixteenth of a chord. A chord is sixteen slots at every tempo (§1.3).
- **A cell** is a short written rhythm, one chord long, that an idea repeats.
- **A core tone** is one of the four tones every voicing of a chord holds: its root, its fifth, its third (or
  fourth) and its first colour. **A between note** is a note on the way from one core tone to the next.
- **The landing** is an idea's last note. **The breath** is the rest after it.
- **The casting** is which singer sings which section type in a song: one voice, two, or three.
- **The guardrail** is the loading rule that makes the first three freelancers able to sing.
- **A harmony** is the tune's own rhythm a few chord tones away. **A counter-melody** is a second line that moves
  where the tune holds and holds where it moves.
- **A sung bar** is a bar the tune is still sounding in the second half of. A bar the tune has left by its middle is
  the band's.

---

## 0. Scope check

The intent is one roadmap item built in five slices, "a listen at each", with a stop point after the first. The
pieces are testable apart and build one way, so they are mapped, and the map and the order are the first thing to
review.

| Module id | What it is | Depends on |
|---|---|---|
| `tune` | The tune maker, pure: the cells, the forms, an idea written to a progression, read on a section's chords and cut into bars, developed. Which tune every section of a song sings. The tune sweep. The dev switch that hands one robot the tunes | — |
| `singers` | The guardrail in the derive path. The casting per song. The cast dealt without the singers. The singers' spells in a laid section, and the docking that follows them. What a singer plays on a bar. The dimmed controls. The fallback with no freelancer | `tune` |
| `room` | The group in front held to "as written" on a sung bar. The singer's lift over the loudest robot out. The phone's admission order. The `?debug` line | `singers` |
| `harmony` | A fuller pass. The main singer on a harmony of the chorus's tune | `singers`, `room` |
| `counter` | The counter-melody, written from the tune, in the harmony's place | `harmony` |

Build order: `tune` → `singers` → `room` → `harmony` → `counter`. **Five slices, one branch and one PR each** (§6).
**The stop point is Gate T, after `tune`** (§5.4): if the three preset worlds' chorus tunes are not tunes to
Crawford, nothing after it is built. One spec, because every slice is judged by the one sweep and the one listen. Q1
asks whether the order and the switch stand.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **Every part is one bar long.** A `MelodyEvent` has a `startStep` of 1 to 16 and a `noteIndex` of 0 to 7. A robot
  plays its home melody every bar, developed by its group's fullness (`developMelody`, `positionAtFullness`); a
  company's chairs follow their lead along the chord's ladder (`chairEvents`).
- **One place decides a robot's bar.** `entriesForStep` (`melodyRegistry.ts`) takes, for each registered robot,
  `seatedBar(...) ?? barOnMeasure(...)`. It reads the step alone; the measure's facts come in on the measure's read
  (`readOn` in `AudioEngine.ts`: the seats, each robot's part, the song's place, the song's share), worked out once
  a measure and kept for two.
- **A note takes its letter from the chord of its measure.** `stepNotes` reads `chordAt(...).notes[noteIndex]`.
- **Who is out is the laid section's groups.** `layOut` lays a section once, on its first bar: its groups with their
  spells (`LaidGroup`). A robot is in one group; `spellOf` finds it; `stepSongLifecycle` writes each robot's two
  moves from it. `Locale.song` is live state and is never saved, linked or shown.
- **The cast puts freelancers at the edges.** `castGroups`: with three companies or more the freelancers are the
  `elsewhere` group (the intro's own); with two they are the `bridge` and the `elsewhere` group. A group with nobody
  takes the verse group's robots.
- **Every seeded world has two freelancers or more** (`FREELANCERS_MIN`). In the 121 sim worlds: two in 41, three in
  5, four in 30, five in 30, six in 15 **(docs:** the idea**)**. The worlds of two or three freelancers are the
  three-company worlds; the rest have two companies.
- **A robot's sound is one derivation, shared three ways.** Spawn (`spawnRobot`), the session baseline
  (`generateRobotAudioBaseline`) and the deal (`dealtFields`, for `applyDealToBaselines`, `applyAspectDeal` and
  `rederiveLoading`) call the same derive functions, so an untouched world saves as `robotOverrides: {}`. A founder's
  Melody bands are narrowed in all three by `founderBands`, by one reading of who a founder is (`founderIndices`).
  A freelancer keeps the theme's bands whole.
- **The attack is drawn by `deriveEnvelopeFields`** from `robot.attack`, or from `robot.shapedAttack` when its curve
  is shaped. Classic's band is the slider's whole range. The Envelope picks Swelling and Bowed draw 0.3 to 1.2 s and
  0.4 to 1.2 s. **The register is drawn in `generateAudioAttributes`** by `deriveOctaveRange` from the theme's
  `robot.octaveRegister` pick: bass 1 to 3, low 2 to 4, mid 3 to 5, high 4 to 6, treble 5 to 7.
- **A lead sits over its chairs** by `leadLiftDb`: `SEAT_LEAD_MARGIN_DB` (3 dB) over the loudest chair, never over
  `LOUDNESS_LIFT_MAX_DB` (12 dB), Volume not read. A group behind is read at `BEHIND_VOLUME` (0.75) of its Volume.
- **The phone's budget** admits Solo, then Highlight, then the group in front, then the rest (`reconcileSounding`;
  `activeFrontIds` is `frontIds(song.section)`).
- **A chair's composition controls dim with a note** while it follows its lead (`useIsChair`, `RobotScreen.tsx`).

### 1.2 The shape of it

```text
 the world's key + the song's place + the section type + its written progression
        │
        ▼
   writeTune ── a family, two cells, idea A and idea B on paper          (worked out, never stored)
        │        (core tones and between notes, in slots)
        ▼
   which tune a section sings ── its form for its passes; the edges      (worked out, never stored)
        │
        │         the roster when a section is laid
        │                  │
        │                  ▼
        │         the casting ── one voice, two, three; the added part   (worked out, never stored)
        │                  │
        │                  ▼
        │         the laid section: its groups (the cast without the     (laid once on its first bar
        │         singers) and its singers, each with a spell             and kept, as today)
        │                  │
        ▼                  ▼
   the measure's read: each singer's bar (the tune read on this section's chords, in the singer's octave,
   developed), each other robot's part (the group in front held on a sung bar), the lifts
        │
        ▼
   entriesForStep: a singer's bar, else its seat's, else its own  →  stepNotes  →  the same notes path as today
```

Two kinds of fact, as in the song form. **Worked out and never stored:** every tune, every form, every casting.
**Laid once and kept:** who is out in the section playing, the singers among them. Nothing is saved, linked or
shown.

### 1.3 The grid: a chord is sixteen slots

- **A tune is written chord by chord, sixteen slots a chord.** A slot is `hold` sixteenths: one under 80 BPM, two
  from 80, four from 160 **(code:** `holdFor`**)**. A chord lasts 3 to 6 seconds from 40 BPM up, so a slot lasts 0.19
  to 0.375 s at any tempo.
- **Why slots and not sixteenths.** A section takes its hold from the tempo on its first bar. A chorus laid at 79
  BPM and the same chorus laid at 80 have the same chords twice as many bars long. On slots they have the same tune
  too, at the same speed in seconds.
- **A written note** starts on an even slot and is 2, 4, 6 or 8 slots long. So the shortest written note is an
  eighth of a chord: 0.375 s at the least. **No written note crosses the chord's middle** (slot 8). At a hold of 1
  or 2 that keeps every note inside its bar.
- **At a hold of 4** (160 BPM and over, reached by a tempo drag) a bar is four slots, so a note of 6 or 8 slots
  would cross a bar line. It is cut at the bar line and struck again on the next bar's first step: two notes,
  nothing held over.

### 1.4 An idea: a cell, two phrases, a climb and a landing

An idea is written from **the section type's written progression** (its key and roles) and its own stream. It
never reads a section's built chords, so every section of the type gets the same idea.

**The core tones.** Each chord's root, fifth, third (or fourth) and first colour: the first four tones of its
recipe **(code:** `chordTones`**)**. Laid octave on octave by pitch they are the idea's **rungs**. One rung is a
step of one to five semitones; on a major chord the four are do, re, mi and so.

**The cell.** Ten written rows, each sixteen slots (§4 lists them; §7.3 is the table to strike). Each has one to
three note lengths. Idea A draws one; idea B draws another. A song's verse, chorus and bridge each take a different
cell for A.

| Cell | Lengths in slots | At a hold of 1 it reads |
|---|---|---|
| `walk` | 4 4 4 4 | four quarters |
| `long-short-short` | 8 4 4 | a half, two quarters |
| `short-short-long` | 4 4 8 | two quarters, a half |
| `dotted` | 6 2 4 4 | a dotted quarter, an eighth, two quarters |
| `dotted-long` | 6 2 8 | a dotted quarter, an eighth, a half |
| `run-up` | 2 2 4 8 | two eighths, a quarter, a half |
| `turn` | 4 2 2 8 | a quarter, two eighths, a half |
| `skip` | 2 2 4 2 2 4 | two eighths and a quarter, twice |
| `push` | 4 2 2 4 4 | a quarter, two eighths, two quarters |
| `lilt` | 6 2 6 2 | a dotted quarter and an eighth, twice |

**The phrases.** The idea's last chord is the landing. The chords before it are the body, in two phrases: the
first half of the body (rounded up), then the rest. On four chords that is two chords, then one and the landing; on
five, two and two; on six, three and two.

**The rules, in the order an idea is written:**

1. **The first note** is the first chord's third (or fourth), fifth or root, on `TUNE_START_ODDS` (0.5, 0.35, 0.15).
2. **The figure.** The first chord plays the cell. Each note after the first is a move from the note before, drawn
   on `TUNE_MOVE_ODDS.figure`: one rung down 0.3, the same rung 0.2, one up 0.3, two down 0.1, two up 0.1. After a
   move of two rungs the next move is one rung back. The same rung never sounds three times running.
3. **The figure again.** Every other chord of the first phrase plays the same moves, started from the core tone of
   its own chord nearest the figure's first note (a tie goes to the lower). This is what makes an idea
   recognisable: one small shape heard twice or three times over changing chords.
4. **The half close.** The first phrase's last chord goes quiet for its last four slots: a note that would start
   there is dropped, and one that would run into them is cut short. A short breath.
5. **The climb.** The second phrase's body chords play the cell with moves drawn on `TUNE_MOVE_ODDS.climb`, which
   lean up: one down 0.15, the same 0.15, one up 0.5, two down 0.05, two up 0.15. The idea's highest note is its
   **peak**.
6. **The window.** No note is more than 7 semitones under the idea's first note or 12 over it (`TUNE_WINDOW`). A
   move that would leave the window goes the other way. **The tune's window** (his, at Gate T, 2026-12-13): no note of
   either idea, landings included, sits more than 7 semitones under A's first note, nor more than two octaves over
   that (`TUNE_SPAN_MAX`, 24), so a tune spans two octaves at most. B's window is cut to it.
7. **The between notes.** Where two notes next to each other in a chord are a third or more apart (3 semitones) and
   the first is 4 slots or longer, a draw under `TUNE_BETWEEN_ODDS` (0.6) marks a between note on the first note's
   last two slots. On paper it has no tone: it is found when the tune is read on a section's chords (§1.6).
8. **The landing.** One note on the last chord's first slot, 8 slots long (`TUNE_LANDING_SLOTS`), then 8 slots of
   rest: the breath. Every idea has two landings, and its form says which is sung:
   - **Home** (`A`): of the last chord's root, third and fifth, the one most at rest in the section's key: the key's
     tonic, else its third, else its fifth; where the chord's triad holds none of them, the chord's root. Between
     two that are equal, the one nearest the note before, at or under it first.
   - **In the air** (`a`): the chord's first colour (its ninth or its seventh) or its fifth, whichever is nearer the
     note before; never the note the home landing takes.
9. **A flat idea is drawn again.** An idea whose notes span under 5 semitones (`TUNE_SPAN_MIN`) is redrawn, up to
   20 times (`TUNE_REDRAWS_MAX`), then kept and marked in the sweep.

**How B differs from A.** B is a second idea over the same chords. It takes another cell. Its first note is two
rungs over A's (`TUNE_B_LIFT_RUNGS`). Every chord of its body after the figure climbs. **B holds the tune's high
point:** where B's peak is not over A's, B's highest note moves up to the first rung over A's peak. A tune whose
form has no B takes A's peak as its high point.

### 1.5 The forms: a family a tune, a letter a pass

The passes come first (the intent, Q3): a section keeps the passes the song form gives it, and its tune's form is
the one with that many letters. So a form is drawn as a **family**, which has a form for two, three and four passes.
Two verses of a song that differ by a pass then sing the same tune.

| Family | Two passes | Three | Four | What it is |
|---|---|---|---|---|
| `sentence` | `a B` | `a a B` | `a a b B` | the idea, the idea again, then the climb to the high point and the landing |
| `answer` | `a A` | `a a A` | `a A a A` | question and answer: the first ends in the air, the next comes home |
| `middle` | `a A` | `a b A` | `a A b A` | AABA: the tune, a middle that lifts, the tune again |
| `halves` | `a B` | `a A B` | `a A b B` | AABB: the tune asked and answered, then the second idea the same way |

- **Drawn** once a section type a song, even over the four families, on the tune's stream (§4).
- **The last letter always comes home.**
- **A doubled chorus** (twice its passes: 4, 6 or 8) sings its form twice.
- **The ending chorus** (2 to 4 passes **(code:** `endingPasses`**)**) sings the chorus's tune in the family's form
  for its own count.
- **One pass** sings the form's last letter. **Five or more** (only a pinned progression makes one) sing the form
  for four and start it again.

### 1.6 Reading a tune on a section's chords, in bars, in a singer's octave

**On a section's chords.** A tune is read against the built chords of the section that sings it:

- **A core note** becomes the first slot of the chord that holds its note. Every voicing holds all four, so the
  bones of a tune are the same notes in every section of its type.
- **A between note** becomes a slot of the chord whose note lies strictly between the notes either side of it: the
  second colour, or a passing tone, where the chord has one there (the nearest the middle; a tie to the one nearer
  the note after). Where the chord has none, the between note is not sung and the note before it sounds on.
- So a richer chord gives the tune more passing notes, and a plain one (an intro at one colour) gives it fewer.
  About two chords in three hold a passing tone **(docs)**.

**In bars.** Slot `s` of a chord falls in the chord's bar `floor(s × hold ÷ 16)`, on step `(s × hold) mod 16 + 1`,
and a note of `n` slots is `n × hold` sixteenths long. Each bar is a list of `MelodyEvent`s: a `startStep` of 1 to
16, a `noteIndex` of 0 to 7, an `octave` and its length in `sixteenths`. **A tune longer than a bar is a list of
bars**, which is what the engine already plays.

**In a singer's octave.** A tune is written relative to its first note's octave. **A singer sings it in octaves 3 to
6** (`TUNE_OCTAVES`; his, at Gate T, 2026-12-13), whatever its own Octave Min and Max, in the octave that puts the
whole window inside them with the first note as near octave 4 as they allow. A tune spans two octaves at most (§1.4),
so it always fits: its first note sounds in octave 4 and no note folds. (Before his ruling a singer sang in its own
range, "every seeded range holds it" was found false, and two singers could sing one tune an octave apart: §8.)

### 1.7 The same tune, developed

A tune comes back as itself, calmer or busier with the song (his, 2026-12-10). It follows **the fullness of the
group in front on the bar**, read before the room rule (§1.15) holds that group down. `positionAtFullness` turns
it into a position, as for a home melody: as written at 25 (`FULLNESS_AS_WRITTEN`), every calm change at 0, every
busy change at 100.

- **Calmer.** Each calm change ties one note into the note before it, which sounds on through it. In order: the
  between notes; then the notes that start off a quarter of their chord; then the notes on a chord's second and
  fourth quarters; the last note first in each. **The floor** is the notes on each chord's first slot and its
  middle.
- **Busier.** Each busy change adds one note. First a between note wherever the idea left one unmarked (rule 7's
  places), the first first. Then each note of 4 slots or more, the longest first, is struck again halfway on the
  same note.
- **Nothing moves a written note's start or its pitch, fills a rest or jumps an octave.** A tune's busy side is
  short on purpose: it has to stay the tune.
- **The singer's floor.** A busy change that would make a note shorter than the singer's attack can climb is
  skipped (`developmentFloor`, as a home melody's changes are held). A written note is never dropped or merged for a
  slow singer (the intent: no merging).
- A tune's notes carry no rest and no accent mark, and are played at the level of "as written" on both sides: the
  singer's Rests and Accents shape its own melody only.

### 1.8 The edges: which tune a section sings

Pure, from the song alone:

| The section | What it sings |
|---|---|
| A verse, a chorus, a bridge | Its type's tune, in the family's form for its passes |
| A doubled chorus | Its form twice |
| The ending chorus | The chorus's tune, in the family's form for the ending's passes |
| An intro that plays the chorus's chords (three in four) | The chorus's idea A twice, `a A`: the tune is heard once before the chorus, and its high point is kept for it |
| An outro that plays the chords of the section before (three in four) | The last letter of that section's form, once. Its landing is worked out again on the outro's own last chord, so a swapped last role still lands home |
| An intro or an outro on a walk of its own (one in four each) | Nothing. A singer out plays its own melody |
| A connector | Nothing: the connectors rest |
| The break | Nobody is out |

"Calm" in the intro needs no rule of its own: an intro is rated low, so the group in front is thin there and the
tune follows it (§1.7). The opener has singers like any song.

### 1.9 The guardrail: the first three freelancers made able to sing

- **Who.** The first three robots of the seeded roster that are in no seeded company, by roster index
  (`singerIndices`, beside `founderIndices`): one reading of "a singer", shared by spawn, the baseline and the deal.
  Two in a world of two freelancers.
- **The attack.** A singer's attack is no longer than the tune's shortest note, two slots, at the fastest tempo its
  theme seeds, so the note reaches its peak. A slot is shortest at the top of the theme's `bpm` band, or just under
  80 or 160 BPM where the band crosses one (0.1875 s). Under Classic (40 to 100 BPM) the cap is **0.375 s**.
- **How it is applied.** As a ceiling on the band the attack is drawn from (`robot.attack`, and `robot.shapedAttack`
  for a shaped curve), so the same draw lands inside the narrower band and singers do not pile up on the cap. A band
  whose bottom is over the cap collapses onto it: **the singer wins**, the reverse of the founder rule, on this one
  field, by his word (the intent, Q8). A Swelling singer draws 0.3 to 0.375 s; a Bowed singer 0.375 s, with the
  pick's own sustain and release.
- **The register.** A singer never draws the bass register: its pick is the theme's `robot.octaveRegister` with the
  bass weight at 0 (a theme that weighs bass alone gives its singers low). The same draw lands on another register.
  The Volume bias and the low-pass seed rule follow the register it lands on, as they follow any robot's
  (`masterVolumeFrom`, `deriveVoiceFields`).
- **Where.** `spawnRobot` (an option, its alea fallback too), `generateRobotAudioBaseline` (a flag) and
  `dealtFields` (a flag), each handed `singerIndices`' answer as each is handed `founderIndices`' today. Envelope is
  derived before Melody, so a singer's density is drawn against its quicker attack, as any robot's is.
- **No other band is narrowed.** A singer's other fields are drawn from the theme's bands as any robot's are. What
  is drawn against the attack or the register (its density's reach, its Volume bias, its low-pass seed) follows the
  ones it lands on. No other robot moves: the fourth freelancer on keep the theme's bands, slow pads included.
- **A user can break it, and that is fine** (the intent, Q4). Nothing re-applies it after a hand edit, a company
  edit or a tempo drag. Who sings is read from the roster as it stands (§1.10); who was made able to is the seeded
  first three.

### 1.10 The casting, and the cast without the singers

- **The singers** are the first three robots of the roster with no company, in roster order, as the roster stands
  when a section is laid: **the main singer, the chorus singer, the bridge singer.** The same three in every song.
- **Each song draws its casting** on its own stream (§4), two draws: who sings (`one`, `two` or `three`, on
  `SINGER_CASTING_ODDS`: 0.25, 0.4, 0.35) and the part added on its fuller choruses (`none`, `harmony` or `counter`,
  on `SINGER_JOIN_ODDS`: 0.35, 0.4, 0.25; §1.17). A song keeps its casting each time it comes round.

| Casting | The verse's tune | The chorus's | The bridge's |
|---|---|---|---|
| `one` | the main singer | the main singer | the main singer |
| `two` | the main singer | the chorus singer | the main singer |
| `three` | the main singer | the chorus singer | the bridge singer |

- **In a world of two freelancers** `three` is `two` (the bridge stays with the main singer); of one, every casting
  is `one`; of none, §1.19.
- **An intro's tune** is sung by the main singer, who is out already. **An outro's** is sung by whoever sang the
  section before it, who stays out as that section's players do.
- **A song's singers are not in its cast.** The four groups are dealt by today's rule (`castGroups`) from the roster
  without the singers the song casts. A group left with nobody takes the verse group's robots, as today. A
  freelancer the casting does not use stays in the cast.
  - *Three companies and two freelancers* (41 of the 121 sim worlds): under `two` the freelancers' group empties, so
    the verse company plays the intro under the main singer. Under `one` the second freelancer is that group.
  - *Two companies and four to six freelancers* (75 worlds): the freelancers left, one to five, are the bridge and
    intro group as today.
- **Why not leave them in their group:** a robot has one spell in a laid section **(code:** `spellOf`,
  `partsAt`**)**, and the main singer is out for all of every section while its group is not.

### 1.11 Where the singers are

A laid section gains its **singers**, each with a spell, beside its groups (`LaidSection.singers`, §4). They are
laid with the section, once, from the roster then, and kept, as its groups are.

- **The main singer** has a spell for the whole of every section of the song.
- **The chorus singer** (castings `two` and `three`) has one for every chorus, the ending chorus, and each section
  that borrows a chorus's players: a connector before or after it, an outro after it.
- **The bridge singer** (casting `three`) has one for the bridge and the sections that borrow it.
- **Nobody** has one in the break. Everyone goes home.
- **The docking machine reads a singer's spell as it reads a group's** (`spellOf`, `runEnd`, `entranceOf`): out on
  the bar line, undocking the bar before, recalled the lead before its exit. So a second voice arriving is seen.
  The main singer's run is the whole song. A world opens with its main singer out (`generateSongStart`).
- **Under a thinning fade** the tune's singer stays to the end with the group in front. A singer out and not
  singing the tune leaves with the first group to go, or halfway through where the group in front is out alone.
- **Under a master fade** the singers fade with every bus (`songShareOn`) and are called home with the fleet.

### 1.12 What a singer plays on a bar

Worked out once a measure, with the measure's read:

| The singer, on this bar | It plays |
|---|---|
| Is cast for this section's tune, and the section sings one | **The tune's bar** (§1.6, §1.7). On a bar the tune rests on, nothing |
| Is the main singer on a fuller pass of a chorus another singer sings, in a song that drew a part | **The harmony's bar** (§1.17) or **the counter-melody's** (§1.18) |
| Any other bar it is out | **Its own melody**, as a robot of a group behind on its own melody: at the fullness of the group in front, read at `BEHIND_VOLUME` |

- **The measure's read** (`MeasureRead`) gains the sung bars, by robot. A singer on its own melody gets a part in
  the read's parts, so the path a group behind takes today plays it with no new code.
- **`entriesForStep`** takes a robot's sung bar first, then its seat's, then its own:
  `sungBar ?? seatedBar ?? barOnMeasure`.
- **Everything after that is today's.** The note's letter is the measure's chord at its index, Humanize and glide
  apply, the note cloud draws it from the engine's note event. No new voice, no new clock.
- **The dimmed controls.** While a singer sings a tune its own composition controls do nothing, so they dim with a
  note, as a chair's do (his rule: a control that does nothing is dimmed, its value kept). The note's words live in
  `src/content/`.

### 1.13 The switch: `pin=sing:<n>`

A part of the developer's `?pin=`, so it is read on the dev server only, rides `SongEnv.pin` and is never stored,
saved, linked or shown **(code:** `readSongPin`**)**. `<n>` is a robot's number in the roster, 1 the first.

- **In the `tune` slice:** robot `n` sings the tune of every section that sings one, as written, on every bar it is
  out by today's cast. Nothing else changes: no casting, no guardrail, no room, no lift. A lead that is handed the
  tunes is followed by its chairs, as any lead's bar is.
- **From the `singers` slice:** robot `n` is the song's one voice, out for the whole song. A pin never changes a
  robot's sound, so the guardrail is not applied to it.
- **Two more parts, for the gates:** `cast:one|two|three` (from `singers`) and `join:none|harmony|counter` (from
  `harmony`) play every song at that casting and that added part.
- `pinFaults` names a part it cannot read, as it does today.

### 1.14 The tune sweep

`npm run sketch:tunes`, built as the chord sweep is (a harness over a pure module, its report written to the
ignored `scripts/sketch/out/`): the three preset worlds and the first hundred of the 121-world grid, under Classic's
bands, each its opener and one whole setlist.

**For each song, each of its verse, chorus and bridge:**

- its written progression; the tune's family and its three forms; A's cell and B's;
- each idea chord by chord: the chord's name, then its eight positions (two slots each) as note names with their
  octave, a between note in brackets, a held position as `–`, a rest as `.`;
- a contour drawing of each idea: one line of text a pitch, highest first, a mark where a note sounds;
- each idea's lowest and highest note, its peak, and both landings with the tone each takes.

**For each section of the song:** what it sings, a letter a pass; and from the `singers` slice who sings it, the
song's casting and its added part.

**The checks,** each failure listed with its world, song and place:

| Check | It fails when |
|---|---|
| `slot` | a note read on a section's chords is not a slot 0 to 7 of its chord, or is not the note it was written as |
| `core` | a written note that is not a between note is not one of its chord's four core tones |
| `grid` | a note starts on an odd slot, is not 2, 4, 6 or 8 slots, or crosses its chord's middle |
| `bars` | at a hold of 1, 2 or 4 an event sounds past its bar's last step |
| `window` | a note is outside the idea's window |
| `step` | a move is over two rungs, or a move of two is not followed by one back |
| `peak` | a tune with a B has its high point in A |
| `landing` | a form's last letter does not land home, or an idea's two landings take one note |
| `breath` | an idea's last chord sounds past its middle, or a half close sounds in its last four slots |
| `alike` | two of a song's tunes share A's cell |
| `between` | a between note read on a chord does not lie between its neighbours |

**The tallies:** the families; the forms by pass count; the cells; the ideas' spans in semitones; notes a chord;
between notes marked, and filled by section; flat ideas kept; from `singers`, the castings and the added parts; from
`harmony`, the choruses with a fuller pass.

### 1.15 Room: the band holds back on a sung bar

- **A sung bar** is a bar in which the section's tune, as written, is still sounding at or after its ninth
  sixteenth. A landing ends at its chord's middle, so the breath's bars are the band's: under 80 BPM (a bar a
  chord) the landing's own bar, its note sounding on over the first half; from 80 BPM the bar or two after it.
- **On a sung bar the robots of the group in front play at a fullness of 25 at the most** (`FULLNESS_AS_WRITTEN`:
  no busier than written). On any other bar they play at their own. The groups behind are not held.
- **No gain is written for it.** Room is made with notes, never volume (his: "no pumping").
- It is applied where the parts are read (`partsAt`), so the engine, the `?debug` busy line and the busy run read
  one rule. The busy line marks a held group: `Solar Seeker 25 room`.
- The rule reads the song, not the singer's sound: a muted singer's band still makes room.

### 1.16 Level, the phone and the `?debug` line

- **The tune's singer is lifted over the loudest robot out,** once a measure, as a lead is over its chairs:
  `SINGER_MARGIN_DB` (3 dB, the lead's) over the loudest other robot out on the bar, each read by voice with the
  lift it has; from the singer's own voice level; never under its floor lift, never over `LOUDNESS_LIFT_MAX_DB`
  (12 dB). Volume is not read: it stays the user's, on top. A singer on its own melody keeps its floor lift alone. **A
  singer on a harmony or a counter-melody gets half the tune's singer's lift, in dB** (his, 2026-12-17, "half that
  boost"; the added part was close but not loud enough): never under its own floor lift, never closer to the tune's
  singer than half the margin (carried), so the tune stays on top. `?floor=off` drops the lift with the others.
- **On a phone** (four robots sound) the budget's front rank is the tune's singer, then the other singers out, then
  the group in front (`activeFrontIds`).
- **The `?debug` line,** after the seats line: `sings Tidal Wisp chorus b 3/4 · Iron Rover harmony`. The tune's
  singer by name, the section type, the letter and the pass; then each other singer out with `harmony`, `counter`
  or `own`. `sings rest · Iron Rover own` where the section has no tune; a dash with no singer.

### 1.17 The harmony

- **A fuller pass** is a pass of a chorus rated 67 or over on its first bar (`FULLER_FROM_RATING`: the bracket in
  which a fourth group may be out; `ratingAt`). So a harmony can come in on a chorus's later passes as it fills,
  and drop away as an ending thins.
- **Who:** the main singer, in a song cast `two` or `three` that drew `harmony`. It is out already (§1.12). A song
  cast `one` has no other singer on its chorus and adds nothing.
- **What:** the tune's bar as a company's second chair sings its lead's **(code:** `chairEvents`, role `second`**)**:
  each note two rungs, one, or none from the tune's, up or down by the singer's own seeded direction
  (`seatChair`), along the chord's chord tones only. Nothing new is written.
- **A song that drew `counter`** sings §1.18's line in the harmony's place (§8, "The `counter` slice"); the harmony
  is built too (§8, "The `harmony` slice").

### 1.18 The counter-melody

In a song that drew `counter`, the main singer sings it on the chorus's fuller passes, in the harmony's place. It is
worked out from the tune, half a chord at a time, with no draw of its own:

1. **It moves where the tune holds.** In a half chord where the tune starts one note or none (a long note, the
   landing, the breath), it plays two notes of 4 slots.
2. **It holds where the tune moves.** In a half chord where the tune starts two notes or more, it plays one note of
   8 slots.
3. **Its notes** are core tones of the chord, under the tune: the nearest one a third or more under the lowest note the
   tune sounds while it plays (the note sounding as it starts, under the tune's last note in a rest, and every note the
   tune starts before it ends). It never crosses over the tune. It stays out of the bass: a note that would sit under
   the singer's floor (octave 3) jumps up an octave, the same core tone, where it still sits a third under the tune, and
   is left out, a rest, where it cannot.
4. **It moves against the tune:** a rung down where the tune went up since its last note, a rung up where the tune
   went down, the same rung where the tune stayed.
5. **In the breath** its two notes walk down a rung at a time, so the answer is heard under the band.

It is read on a section's chords, cut into bars and placed in the singer's octave as the tune is (§1.6). It is not
developed.

### 1.19 With one freelancer, and with none

Both are a user's worlds: a seeded world has two or more.

- **One:** it sings every section, and there is no added part.
- **None:** the first lead of the group in front **(code:** `seatsAt`**)** takes the tune's bar as its own, and its
  chairs follow it as they follow any lead's bar, so they harmonise the tune. Its lift is the lead's. No casting,
  no singer's spell, no added part.

### 1.20 What does not change, and the user's hands

**Does not change:** a section's passes and its length (a song with singers is as long as one without); the walks,
the keys and the chords; the song map and the ratings; how the groups out share a rating (the room rule only holds
the group in front down on a sung bar); the endings and the break; a company's seats; every robot's sound but the
first three freelancers' attack and register, and what is drawn against those two (§1.9); what is saved and what a
link carries; the audio graph (no new voice, synth, effect or LFO); the animation (no new timeline: the note cloud
draws a tune's notes as it draws any).

| The user | What happens |
|---|---|
| Edits a singer's attack, or drags the tempo up | Nothing re-applies the guardrail. A short note may be swallowed |
| Edits a singer's composition controls | Its own melody changes; the tune does not. The controls are dimmed while it sings |
| Narrows a singer's octave range | The tune is sung in the nearest octave, a note outside it an octave in |
| Moves a freelancer into a company, or a member out | The next section laid reads the roster then: the first three freelancers then are the singers. The guardrail is not applied again |
| Mutes, Solos or Highlights a singer | As for any robot. The band still makes room |
| Turns on a singer's Click Track | It plays the click, not the tune, as today |
| Changes the theme or an aspect on the off screen | The deal re-derives the roster, the guardrail with it |
| Saves, loads or shares | Nothing new is saved. A loaded world plays the same tunes from its opener |

---

## 2. Target File Structure

Names are provisional; the plan pins them.

```text
# Slice 1: tune
src/data/tuneTables.ts                         # NEW: the cells and the forms, written rows
src/data/tuneTables.test.ts                    # NEW
src/engine/tuneMaker.ts                        # NEW: writeTune, formFor, tuneBar (read on chords, bars, octave, developed)
src/engine/tuneMaker.test.ts                   # NEW
src/engine/songSingers.ts                      # NEW: which tune a section sings; a robot's sung bar on a measure
src/engine/songSingers.test.ts                 # NEW
src/systems/tuneSweep.ts                       # NEW: the sweep's rows, checks, tallies and report
src/systems/tuneSweep.test.ts                  # NEW
scripts/sketch/tunes.harness.ts                # NEW: writes scripts/sketch/out/tune-sweep.md
package.json                                   # "sketch:tunes"
src/constants/index.ts                         # the TUNE_* first cuts (§7.3)
src/types/song.ts                              # SongPin.sing
src/utils/debugParams.ts                       # the pin's sing part
src/engine/songForm.ts                         # pinFaults names a bad sing part
src/engine/audioEngine/melodyRegistry.ts       # entriesForStep: a sung bar first
src/engine/AudioEngine.ts                      # MeasureRead.sung, worked out in readOn

# Slice 2: singers
src/data/bands/singer.ts                       # NEW: singerAttackCap, singerBands, beside founder.ts
src/data/bands/singer.test.ts                  # NEW
src/systems/spawnSystem.ts                     # singerIndices; spawnRobot, generateAudioAttributes and the baseline take a
                                               #   singer; the song start opens with the main singer out
src/systems/aspectDeal.ts                      # dealtFields takes a singer, in all three callers
src/engine/songSingers.ts                      # castingOf, laySingers, a singer's part on a bar
src/types/song.ts                              # LaidSinger, LaidSection.singers; SongPin.cast
src/engine/songForm.ts                         # layOut: the cast without the singers, the singers laid; spellOf reads them
src/engine/sectionGroups.ts                    # outOn counts the singers out
src/systems/robotSystems.ts                    # nothing new to write if spellOf answers; its tests prove the moves
src/systems/lifecycleSim.ts, busyRun.ts        # the runs read singers as the engine does
src/hooks/useIsSinging.ts                      # NEW: one boolean from the store, as useIsChair
src/components/panels/screen/screens/RobotScreen.tsx   # the dim, beside the chair's
src/content/                                   # the dim's note

# Slice 3: room
src/engine/sectionGroups.ts                    # partsAt holds the group in front on a sung bar
src/engine/loudnessFloor.ts                    # the singer's lift, leadLiftDb's shape
src/engine/audioEngine/headroom.ts             # SINGER_MARGIN_DB
src/engine/audioEngine/busLifts.ts             # takeSingerLifts, once a measure; liftOf reads it first
src/systems/audioBudgetSystem.ts               # activeFrontIds: the singers before the group in front
src/components/debug/hudLines.ts               # the sings line; the busy line's room mark

# Slice 4: harmony            # Slice 5: counter
src/engine/songSingers.ts                      # a fuller pass; the harmony's bar through chairEvents; SongPin.join
src/engine/tuneMaker.ts                        # the counter-melody, worked out from the tune

# Docs (each slice updates what it changed; all by the last)
docs/MELODY_SYSTEM.md                          # the singers, the tune, its development; "Who sings"
docs/SONG_SYSTEM.md                            # the casting, the singers' spells, the pin's parts, the sings line, the sweep
docs/COMPANIES.md                              # the guardrail beside the founder band; which freelancers keep the theme's bands
docs/ROBOT_LIFECYCLE.md                        # a singer's entrance and exit; the main singer's run
docs/AUDIO_SYSTEM.md                           # the singer's lift; the budget's front rank
docs/HARMONY_SYSTEM.md                         # how a tune's note finds its slot
docs/reference/TUNE_SHEET.md                   # NEW: the cells and the forms, how to read the sweep and strike a row
docs/todo/roadmap.md, docs/todo/plan.md        # 103's status, Stage 6's line
CLAUDE.md                                      # the MELODY_SYSTEM.md reference line, on Crawford's word only (Q13)
```

Not touched: `harmonySystem.ts`, `songWalks.ts`, `songMap.ts`, `companySeats.ts` (read, not changed),
`melodyDevelopment.ts`, `robotFieldDerivation.ts` (the guardrail narrows the bands it is handed, as the founder
band does), `sessionDiff.ts` (its test gains worlds), every store, every GSAP module.

---

## 3. Implementation Boundaries & Constraints

**Always**

- Keep the tune maker, the casting and what a singer plays **pure**: no store, no clock, no Tone, no GSAP, as
  `songForm.ts`, `sectionGroups.ts` and `companySeats.ts` are.
- A tune's note is a slot number (0 to 7) of the chord of the measure it sounds in, and it ends inside its bar.
  Tested at a hold of 1, 2 and 4.
- Notes go out through `entriesForStep`, `stepNotes` and `AudioEngine.scheduleNote` on the transport's tick, with
  `MIN_LEAD`, as every note does.
- **One derivation for the guardrail:** spawn, the baseline and the deal read the same `singerIndices` and the same
  `singerBands`. An untouched world under every theme and every aspect pick saves as `robotOverrides: {}`.
- A stream for each fact, named as §4's table, with a fixed number of draws or a stream of its own, so a redraw of
  one thing never moves another.
- Every number is a named constant in `src/constants/index.ts` or a written row in `src/data/`, and is in §7.3.
- User-facing text (the dim's note) lives in `src/content/`.
- RED first, one commit a task. A task with no behaviour (docs, copy) has a **Proof** line and no test.
- Check every doc claim against the code before writing it.

**Ask first**

- Any change to CLAUDE.md (Q13).
- A new dependency.
- Moving a number that is Crawford's or another gate's: `RATING_BRACKETS`, `FULLNESS_AS_WRITTEN`, `BEHIND_VOLUME`,
  `LOUDNESS_LIFT_MAX_DB`, the chairs' odds.
- A new section type, cast row or shape; anything that changes a section's passes or length.
- A guardrail on any field but the attack and the bass register, or on any robot but the first three freelancers.
- Anything shown to the user beyond the dimmed controls and their note.
- Anything added to what is saved or linked.
- A tune rule that needs a note the chord's eight slots do not hold.

**Never**

- A tune note stored or passed as a pitch string. A chord's notes written by hand.
- A note held over a bar line.
- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for musical timing; a Tone synth outside
  AudioEngine; an audio call from a GSAP callback.
- Room made by a gain write.
- A control, a picker or a mute for the singers.
- The guardrail applied again after a hand edit, a company edit or a tempo drag.
- A test that reads a file's text.
- A "keep the existing sound" clause, or a path that plays a world as it sounded before.
- Anything in state that is not plain JSON: `LaidSection.singers` is ids and measures.

---

## 4. Code Style & Architecture Conventions

Names are provisional; the plan pins them. (As built for the `tune` slice, the names and `tuneBar`'s arguments are
in §8; the code blocks below are the draft.) The written rows first, as `chordRoles.ts` and `songTables.ts` hold
theirs:

```ts
// src/data/tuneTables.ts
/** A rhythm cell (spec §1.4): one chord's note lengths in slots, in order. They add up to sixteen. */
export type TuneCell = readonly number[];

export const TUNE_CELLS = {
  walk: [4, 4, 4, 4],
  'long-short-short': [8, 4, 4],
  'short-short-long': [4, 4, 8],
  dotted: [6, 2, 4, 4],
  'dotted-long': [6, 2, 8],
  'run-up': [2, 2, 4, 8],
  turn: [4, 2, 2, 8],
  skip: [2, 2, 4, 2, 2, 4],
  push: [4, 2, 2, 4, 4],
  lilt: [6, 2, 6, 2],
} as const satisfies Record<string, TuneCell>;

/** A family's forms by pass count (spec §1.5): a letter a pass; a small letter ends in the air, a capital home. */
export const TUNE_FORMS = {
  sentence: { 2: 'aB', 3: 'aaB', 4: 'aabB' },
  answer: { 2: 'aA', 3: 'aaA', 4: 'aAaA' },
  middle: { 2: 'aA', 3: 'abA', 4: 'aAbA' },
  halves: { 2: 'aB', 3: 'aAB', 4: 'aAbB' },
} as const;
```

The tune on paper, and a bar of it as the engine plays it:

```ts
// src/engine/tuneMaker.ts — pure: no store, no clock, no Tone
/** One note of an idea on paper (spec §1.4). */
export interface TuneNote {
  /** Its chord's place in the progression, 0 the first. */
  chord: number;
  /** Its first slot, 0 to 14, even; and its length, 2, 4, 6 or 8 slots. */
  slot: number;
  slots: number;
  /** A core tone: its place in the chord's recipe (0 root, 1 fifth, 2 third or fourth, 3 first colour) and its
   *  octave, counted from the tune's first note's. Absent on a between note. */
  tone?: { place: 0 | 1 | 2 | 3; octave: number };
  between?: true;
}

/** An idea (spec §1.4): its cell, its notes before the landing, and its two landings. */
export interface Idea {
  cell: keyof typeof TUNE_CELLS;
  notes: readonly TuneNote[];
  landing: { home: TuneNote; air: TuneNote };
  /** Kept after TUNE_REDRAWS_MAX flat draws: the sweep marks it. */
  flat?: true;
}

/** A section type's tune in a song (spec §1.4, §1.5). */
export interface Tune {
  family: keyof typeof TUNE_FORMS;
  A: Idea;
  B: Idea;
}

/** The tune of a written progression on `stream` (spec §1.4). A's cell is none of `taken`. */
export function writeTune(written: Written, stream: string, taken?: readonly string[]): Tune;

/** The letters a section of `passes` passes sings (spec §1.5). */
export function formFor(family: Tune['family'], passes: number): string;

/**
 * One bar of an idea as the engine plays it (spec §1.6, §1.7): read on `chords`, the built chords of the section
 * that sings it; cut at `hold`; placed in the singer's `range`; changed `position` times, calmer under 0 and busier
 * over it, no change making a note shorter than `floor` sixteenths. Every event's noteIndex is a slot of the bar's
 * chord, and every event ends inside the bar.
 */
export function tuneBar(
  idea: Idea,
  landing: 'home' | 'air',
  chords: readonly BuiltChord[],
  at: { chord: number; bar: number; hold: 1 | 2 | 4 },
  singer: { range: readonly [number, number]; position: number; floor: number },
): MelodyEvent[];
```

The casting and a singer's spell:

```ts
// src/types/song.ts
export type SingerCast = 'main' | 'chorus' | 'bridge';

/** A singer's spell in a laid section (spec §1.11): plain JSON, laid once and kept with the section. */
export interface LaidSinger {
  id: string;
  cast: SingerCast;
  /** The measures of the first and last bar of its spell, as a group's. */
  from: number;
  to: number;
}

export interface LaidSection {
  // ...as today, and:
  /** The singers it has out (spec §1.11), the main singer first. Empty in a gap and where no robot is cast. */
  singers: LaidSinger[];
}

export interface SongPin {
  // ...as today, and, each as written (spec §1.13):
  /** The robot handed the tunes: a whole number from 1, its place in the roster. */
  sing?: string;
  /** The casting every song plays at: `one`, `two` or `three`. */
  cast?: string;
  /** The part every song adds on its fuller choruses: `none`, `harmony` or `counter`. */
  join?: string;
}

// src/engine/songSingers.ts — pure
/** A song's casting (spec §1.10): who is cast, and the part its fuller choruses add. */
export interface Casting {
  kind: 'one' | 'two' | 'three';
  join: 'none' | 'harmony' | 'counter';
  singers: Partial<Record<SingerCast, string>>;
}

export function castingOf(worldKey: string, place: number, roster: readonly CastRobot[], pin?: SongPin | null): Casting;

/** What a singer plays on a bar (spec §1.12). */
export type SingerPart = 'tune' | 'harmony' | 'counter' | 'own';
```

The guardrail, in the founder band's shape:

```ts
// src/data/bands/singer.ts — beside founder.ts
/** The longest attack a singer may draw under `bpm` (spec §1.9): the tune's shortest note at the theme's fastest. */
export function singerAttackCap(bpm: RangeBand): number;

/**
 * `bands` with the attack bands held under the cap and the bass register never picked (spec §1.9). A band whose
 * bottom is over the cap collapses onto it: the singer wins. Every other key passes through as the same object.
 */
export function singerBands<T extends SingerDrawBands>(bands: T): T;
```

**The streams** (alea, as the song form's):

| Stream | What it draws |
|---|---|
| `<world>:song:<place>:tune:<type>` | A tune's family, A's cell, B's cell: three draws, taken whatever is used |
| `<world>:song:<place>:tune:<type>:A`, `…:B` | An idea: its first note, its moves, its between notes. A redraw goes on down the same stream |
| `<world>:song:<place>:singers` | The casting, then the added part: two draws |
| `<world>:seat:<robotId>` (as today) | A harmony's direction and rolls: the chair's own |

`<place>` is `opener` or `slot:<i>` (`placeName`), so a song keeps its tunes and its casting each time it comes
round. The counter-melody takes no draw.

**Conventions.** File headers and section banners as the neighbours'. Doc comments name the spec section. A
function that reads a table takes the row, not the table. `noteIndex` is always a number 0 to 7. Tests sit beside
their source. No default export.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

By slice. A task with no behaviour (the docs, the note's copy) has a **Proof** line and no test.

**Slice 1, `tune`**

**`tuneTables.test.ts`** (new) — ten cells, each name its own; every cell's lengths are 2, 4, 6 or 8, add up to
sixteen, hold one to three different lengths and start a note on slot 8 (none crosses the chord's middle); every
family has a form for two, three and four passes with that many letters, of `a`, `A`, `b` and `B` only, the last a
capital.

**`tuneMaker.test.ts`** (new)

- `writeTune`: the same written progression and stream give the same tune, another stream another; A's cell is none
  of `taken` and B's is not A's. Every note starts on an even slot, is 2, 4, 6 or 8 slots and stays its side of its
  chord's middle; every note that is not a between note names a core place. No note leaves the window; no move is
  over two rungs, a move of two is followed by one back, no rung sounds three times running. The first phrase's
  later chords play the figure's moves from their own start; its last chord is empty over its last four slots. The
  last chord holds one note of 8 slots on its first slot and nothing after.
- The landings, in C: home on `… I` is C, on `… IV` C, on `… V` G, on `… ii7` D (its triad holds none of C, E and
  G); the landing in the air is never the home's note.
- B's first note is two rungs over A's and B's peak is over A's. On a fixture run of draws a span under five
  semitones is drawn again, on down the same stream; after twenty it is kept and marked flat.
- `formFor`: the table's forms for two, three and four passes; one pass is the last letter; five is the form for
  four and its first letter again.
- `tuneBar`: at a hold of 1, 2 and 4 every event has a `startStep` of 1 to 16 and a `noteIndex` of 0 to 7 and ends
  by its bar's last step; at a hold of 4 a note of 8 slots is two events, one a bar, each on step 1. A core note's
  index is the first slot of the bar's chord that holds its note. The same idea read on a one-colour and a
  two-colour voicing of one progression gives the same core notes by letter. A between note takes a slot whose note
  lies strictly between its neighbours; with none, the note before sounds on through it. The octave: the first note
  as near octave 4 as each seeded range allows with the whole window inside; a one-octave range folds a note in.
- Developed: a position of 0 is the tune as written; each calm step ties one more note, in §1.7's order, down to
  the floor; each busy step adds one more; a busy change under the singer's floor is skipped; no position moves a
  written note's start or pitch, or sounds in a rest.
- Mutants: the home landing's order read fifth first; a between note taken from outside its neighbours; a note left
  across a bar line at a hold of 4; a calm change that drops a note of the floor; B's lift given to A.

**`songSingers.test.ts`** (new) — what a section sings, as §1.8's table: a verse of three passes its family's three
letters; a doubled chorus (`doubled`) its form twice; the ending chorus the chorus's tune in the form for its own
passes; an intro that plays the chorus's chords `a A` of the chorus's idea A; an outro that plays the section
before's that section's last letter, its home landing worked out on the outro's own last chord; an own-walk intro
or outro, a connector and the break nothing. A song's verse, chorus and bridge take three different cells for A.
Two choruses of a song voiced with other colours sing the same core notes by letter. The same song gives the same
tunes each time it comes round and whichever song is asked first. The switch: with `sing:4` the fourth robot has
the tune's bar on a bar it is out and an empty bar where the tune rests; a robot not out has none; with no pin
nobody has. Mutants: the tune written from a section's built chords; the doubled chorus read as one long form; the
outro keeping the borrowed landing; the tune's draws taken from the walk's stream (a redraw of the tune then moves
the chords).

**`melodyRegistry.test.ts`** — a robot with a sung bar plays it and neither its seat's nor its own; an empty sung
bar plays nothing (mutant: falling through to its own melody on a rest); a robot with none plays as today; a chair
whose lead has a sung bar follows that bar along the ladder (mutant: the chair following the lead's home melody).

**`AudioEngine.test.ts`** — the measure's read carries the sung bars; `stepNotes` pitches a sung note from
`chordAt(...).notes` at its index for its own measure, so a tune's bar on a section's second chord takes that
chord's letter.

**`debugParams.test.ts`** — a part `sing:4` is kept as written and does not open the world on a section (it sits
with `band`, `song` and `section`); `cast:two` and `join:counter` the same, from their slices; off the dev server
nothing is read. **`songForm.test.ts`** — `pinFaults` names a `sing` that is not a whole number from 1, and a
`cast` or a `join` the form does not know.

**`tuneSweep.test.ts`** (new) — each of §1.14's eleven checks passes on a fixture tune and fails on its broken
twin; the tallies count a fixture world's families, cells and between notes; the report prints an idea in §1.14's
shape.

**Slice 2, `singers`**

**`singer.test.ts`** (`src/data/bands/`, new) — `singerAttackCap`: 0.375 s for a band of 40 to 100 BPM (it crosses
80); two slots at the band's top where it crosses neither edge (25 to 45 BPM: 0.667 s; 110 to 140: 0.429 s).
`singerBands`: an attack band under the cap is the same object; one across it keeps its bottom and takes the cap as
its top; one over it collapses onto the cap; `robot.shapedAttack` the same; the register pick's bass weight is 0
and the others are as they were; a pick that weighs bass alone gives low; every other key is the same object.
Mutants: the cap as a floor; the collapse onto the band's own bottom (the founder rule's direction); the bass
weight left.

**`spawnSystem.test.ts`** — `singerIndices`: the first three roster indices in no seeded company, in order; two in
a world of two freelancers; never a company's member. Over the 121 sim worlds under Classic every singer's attack
is at or under 0.375 s and its range is not bass, and the fourth freelancer on and every company member have the
fields they are spawned with today. `spawnRobot`'s alea fallback takes the same cap.
**`spawnSystem.songStart.test.ts`** — a world opens with its main singer out.

**`aspectDeal.test.ts`** — a singer dealt Swelling draws an attack of 0.3 to 0.375 s and keeps Swelling's sustain
and release; dealt Bowed, 0.375 s; the fourth freelancer dealt Bowed keeps 0.4 to 1.2 s; a re-deal in place and a
theme change give a singer the fields a fresh spawn under the same picks has. **`sessionDiff.test.ts`** — an
untouched world under every theme and under each Envelope pick saves as `robotOverrides: {}`. Mutants: the flag
dropped from any one of the three callers; the cap worked out from Classic's tempo band under another theme.

**`songSingers.test.ts`** — `castingOf`: the same world and place give the same casting; over the grid's songs the
shares sit within five points of `SINGER_CASTING_ODDS` and `SINGER_JOIN_ODDS`; the singers are the first three
robots with no company in the roster handed in, so a freelancer moved into a company hands its place to the next;
with two freelancers `three` reads as `two`, with one every casting is `one`, with none there are no singers; the
pin's `cast` and `join` parts replace the draws. `laySingers`: the main singer's spell is the whole of every
section; the chorus singer's is each chorus, the ending chorus and every section that borrows the chorus's players;
the bridge singer's the bridge and its borrowers; nobody has one in the break; under a thinning fade the tune's
singer stays to the last bar and any other singer leaves with the first group to go. A singer's part on a bar, as
§1.12's table. The fallbacks: one freelancer sings every section; with none, the group in front's first lead has
the tune's bar and no singer is laid.

**`songForm.test.ts`** — a laid section's groups hold none of its song's singers; no group of any section is empty
in the 121 worlds under any casting; `spellOf` answers a singer's spell; a copy of a laid section copies its
singers; a section laid after a roster change has the new singers; the forecast and the live read agree on a
singer's spell past the section playing. Mutants: the singers left in their group (a robot with two spells);
`spellOf` reading the groups alone; the casting drawn from the slot's stream (a redraw then moves the song's
passes).

**`sectionGroups.test.ts`** — `outOn` counts the singers out on a bar; `frontIds` is still the group in front's
robots; a singer on its own melody has a part: the group in front's fullness, behind, its own melody.

**`robotSystems.test.ts`, `lifecycleSim.test.ts`** — the main singer undocks the bar before its song's first bar
and is recalled the lead before the song's last; a chorus singer comes out on its chorus's bar line and goes home
after it, or after the section that borrows it; nobody is out in the break; the always-on rows (every bar of a
section has somebody out, nobody in the break) hold with the singers in at 60 and 120 BPM.

**`useIsSinging.test.ts`** (new), **`RobotScreen.test.tsx`** — the hook is true for a robot cast for the tune of
the section playing, false for any other and in a section with no tune; the composition controls dim with the note
while it is true, and keep their values.

**Slice 3, `room`**

**`songSingers.test.ts`** — a sung bar: at a hold of 1 a bar with a note sounding on its ninth sixteenth or later
is one and the landing's bar is not; at a hold of 2 the landing's bar is one and the breath's is not; a section
with no tune has none. **`sectionGroups.test.ts`** — on a sung bar every robot of the group in front has a fullness
of 25 or under and every robot of a group behind has its own; on any other bar everyone has its own; a fullness
already under 25 is not raised. Mutants: every group held; the breath's bar held; a fullness under 25 lifted to it.
**`busyRun.test.ts`** — the run's fullness on a sung bar is the engine's.

**`loudnessFloor.test.ts`, `busLifts.test.ts`** — the singer's lift is 3 dB over the loudest other robot out, each
read with the lift it has; never under the singer's floor lift, never over 12 dB; Volume moves nothing; a singer
on its own melody has its floor lift alone, one on a harmony or a counter-melody half the singer's lift in dB, held
under the singer by half the margin; `liftOf` answers the singer's lift
first; `?floor=off` drops it; it is taken once a measure. Mutants: the margin over the quietest; the singer counted
among the others; the cap dropped.

**`audioBudgetSystem.test.ts`** — with four robots allowed the tune's singer is admitted first, then the other
singers out, then the group in front; Solo and Highlight still come before all three; with no singer the front
rank is the group in front, as today. Mutant: the singers placed after the group in front.

**`hudLines.test.ts`** — the sings line in §1.16's three shapes; the busy line's `room` mark on a held group and
none on the breath.

**Slices 4 and 5, `harmony` and `counter`**

**`songSingers.test.ts`** — a fuller pass is one whose first bar rates 67 or over; in a song cast `two` that drew
`harmony` the main singer's bar on a fuller pass of the chorus is `chairEvents` of the tune's bar at the role
`second` with its own `seatChair`, and on any other pass its own melody; every harmony note starts and ends with
the tune's and is a chord tone of its bar's chord, never a passing tone; a song cast `one` adds nothing; `join` on
the pin forces the part. Mutants: the rating read on the pass's last bar; the harmony left on under 67.

**`tuneMaker.test.ts`** — the counter-melody of a fixture idea: two notes of 4 slots in a half chord where the tune
starts one note or none, one of 8 where it starts two or more; every note a core tone of its chord, a third or more
under the tune's sounding note and never over it; a rung down where the tune went up and up where it went down; a
walk down in the breath; the same counter-melody whatever the stream (it takes no draw); every event inside its bar
at a hold of 1, 2 and 4. Mutants: moving with the tune; crossing over it; moving where the tune moves.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

**The sweep,** `npm run sketch:tunes` (§1.14), after each slice: the file for his read, the tallies in the plan's
Results. **The song run,** `npm run sketch:songs`, after the `singers` slice: the always-on rows with the singers
in, and song lengths the same as today's. **The busy run,** `npm run sketch:busy`, after the `room` slice: the
group in front's fullness on sung bars and on the band's, and its row for the last chorus being fuller than the
first, each beside today's.

**Cost.** A song's tunes are worked out once and remembered beside the song, as `songOf` remembers it (a memo,
never state). Reported, in µs: `writeTune` for a song's three tunes; the measure's read with the sung bars; the
step with a sung bar. Beside today's: `songOf` about 2.1 ms a world, `entriesForStep` about 19 µs a step **(docs:**
[SONG_SYSTEM.md](../SONG_SYSTEM.md)**)**. No bar is set: it is reported. Nothing new runs per step beyond a map
read.

**In the browser,** on the dev server with `?debug`, on Kryndara (12, 68):

- after `tune`: the chorus's tune on the switch, read against the sweep's page for that world; a tempo drag across
  a hold edge (79 → 80 BPM), the next section laid singing the same tune at the same speed over twice the bars;
- after `singers`: a song through its casting, a second voice seen to arrive and to go home; the dimmed controls
  and their note; a theme change on the off screen (the singers re-derived inside the cap), then a save and a load
  with the same sounds;
- after `room`: the sings line and the busy line's room mark read against the sweep; a phone's budget of four (the
  plan names how it is forced), the tune's singer never dropped;
- after `harmony` and `counter`: `pin=join:harmony` and `pin=join:counter` on a chorus that reaches 67.

### 5.4 Gates (stop)

- **On paper.** Crawford answers §7.4 and keeps or strikes §7.1's and §7.3's. His answers are written into this
  spec before the plan.
- **Gate T, after the `tune` slice: the stop point.** Two halves, on the slice's branch before its PR.
  **The read:** the sweep's pages for the three preset worlds, and as many of the hundred as he likes. He strikes
  cells, forms and rules; the strikes are made on the branch and the sweep rerun until it reads clean to him.
  **The hearing:** each preset world's chorus tune on the switch, at the URLs the plan names. **It passes if he
  says they are tunes:** he can hum a chorus's tune back once it has come round twice, and it goes somewhere (a
  high point, then a landing). **If they are not tunes after the strikes, the stage stops here:** nothing after it
  is built, and what was learned goes on roadmap 103.
- **Gate S, after each of `singers`, `room`, `harmony` and `counter`.** A short listen on the slice's branch before
  its PR, on Kryndara and one other preset, with the sweep rerun. What each judges:
  - `singers`: a second voice arriving reads as an event; no note of a tune is swallowed on an untouched world; a
    song's band does not read thin without its singers;
  - `room`: one voice on top; the band makes room and nothing pumps; the margin and the cap by ear;
  - `harmony`: the added voice reads as with the tune, not against its chord;
  - `counter`: it answers the tune and does not fight it.
- **Gate L, the listen.** With all five slices on `main`: the three preset worlds (Kryndara 12, 68; Vessport Null
  −84, 131; Halcyon Drift 143, −57) pass the twenty-minute listen with whatever they draw, on one phone too. **It
  passes on the four tests of 2026-12-10: a tune he can hum, a tune that goes somewhere, one voice on top, the band
  makes room.** With them: a section's tune is heard to return as itself; the last chorus is still the fullest;
  nothing is swallowed. By ear with it: the casting's shares, the added part's, the fuller line (67), the margin.

### 5.5 Success criteria

First cuts; the gates may move any of them.

- The same world plays the same tunes in the same forms with the same casting, whichever song is asked first and
  each time a song comes round (tests).
- Every note of every tune of the opener and one setlist of the 121 worlds, read on every section that sings it at
  a hold of 1, 2 and 4, is a slot 0 to 7 of its measure's chord and ends inside its bar; every written note that is
  not a between note is a core tone of its chord (tests, the sweep).
- Every section of a type sings the same core notes by letter, however its chords are voiced (tests).
- Every tune with a B has its high point in B; every form ends home; every idea ends on its landing and its breath;
  a song's verse, chorus and bridge take different cells; no flat idea is kept in the 121 worlds, or each is listed
  (the sweep).
- An untouched world under every theme and every Envelope pick saves as `robotOverrides: {}`; every seeded singer's
  attack is at or under its theme's cap and its range is not bass; the fourth freelancer on and every company
  member are spawned as today (tests).
- With the singers in, every bar of every section has somebody out, nobody is out in the break, no group is empty
  under any casting, and a song is as long as it is today (tests, the song run).
- On a sung bar the group in front plays at 25 or under, and no gain is written for it (tests).
- On a phone the tune's singer is admitted first; it sits 3 dB over the loudest other robot out, inside the cap
  (tests).
- The busy run's share of songs whose last chorus is fuller than the first is printed beside today's; a fall is put
  to him at the `room` slice's Gate S (the run).
- Off the dev server `?pin=` changes nothing; nothing new is saved or linked (tests).
- Gate T passed; Gate S passed four times, the strikes in the plan's Results; Gate L passed; §2's docs updated;
  CLAUDE.md's reference line on his word; roadmap 103 archived.

---

## 6. Git & Workflow Context

- The intent is on `docs/singer-intent` (eb52aa84), his PR. This spec joins it, uncommitted until Crawford says; he
  opens and merges the PR.
- **Five build branches,** one a slice, each from `main` once the one before is on it: `feature/singer-tune`,
  `feature/singer-cast`, `feature/singer-room`, `feature/singer-harmony`, `feature/singer-counter`. Gate T on the
  first before its PR; Gate S on each of the others; Gate L after the fifth merges.
- The plan is written after the "On paper" gate, at `docs/tasks/THE_SINGER.md` from `docs/tasks/TASK_TEMPLATE.md`.
  It pins the names and the order. Its order, roughly: the tables; an idea on paper; the two landings; B; the
  forms; a tune read on chords, in bars, in an octave; developed; which tune a section sings; the sweep's rows,
  checks and report, and the harness; the pin's `sing` part, the sung bar in the measure's read and the registry;
  the browser run, the docs, **Gate T**; the guardrail's bands, `singerIndices`, the three callers; the casting;
  the cast without the singers; the singers laid, with their spells; the docking and the song start; a singer's
  part on a bar; the dimmed controls; the fallbacks; the sweep's casting columns; the runs, the docs, **Gate S**;
  the sung bar and the room rule; the lift; the budget's rank; the sings line; the busy run, the docs, **Gate S**;
  the fuller pass and the harmony, the docs, **Gate S**; the counter-melody, the docs, CLAUDE.md, **Gate S**;
  **Gate L**; the archive.
- One commit per task, in the repo's voice, ending with the session's attribution line.
- Roadmap 103 is archived after Gate L.

---

## 7. Assumptions and Open Questions

### 7.1 The intent's own, put to him again

The restate carried nine of Claude's leans and his "yes" struck none. Each is built on below, and one has moved
(2). Strike any.

| # | The assumption | Where this spec builds on it |
|---|---|---|
| 1 | The edges of a song: the intro sings the chorus's tune, calm, where it plays the chorus's chords; the outro the tune of the section before; the connectors rest; the opener has singers like any song | §1.8, and who sings them in §1.10; Q14 |
| 2 | The range: the guardrail gives a singer a range that holds its tunes, the singer winning over a pick | **Moved.** Every seeded range already holds a tune, so §1.9's rule is "never the bass register" and nothing else; Q6 |
| 3 | Coming back developed: a tune returns busier or calmer with how full the song is | §1.7: the fullness of the group in front on the bar, by changes of the tune's own; Q11 |
| 4 | The fuller choruses: "fuller" is a chorus the song map rates high | §1.17: a pass rated 67 or over, the main singer joining; Q9, Q10 |
| 5 | Room and level: the group in front no busier than written while a phrase sounds; the singer over the loudest robot out, as a lead over its chairs | §1.15, §1.16; Q12 |
| 6 | The phone: the singers admitted with the group in front; a `?debug` line names them | §1.16: the tune's singer first, then the other singers out, then the group in front |
| 7 | The fallback: one freelancer sings every section; with none, the lead of the group in front sings and its chairs harmonise | §1.19; Q16 |
| 8 | CLAUDE.md: Melody Logic holds as written; MELODY_SYSTEM.md's reference line takes the singers | §1.6, §3; Q13 |
| 9 | The build order: the tune, the singers, room and level, the harmony, the counter-melody; the stop point after the first | §0, §5.4, §6; Q1 |

### 7.2 What this spec filled in (each is Claude's, not Crawford's)

The sweep is where a strike is made; Gate T reads A2 to A12, the Gate S listens the rest.

- **A1. Five slices in the intent's order, a branch each;** the switch's first form sings by today's cast (§0,
  §1.13).
- **A2. A chord is sixteen slots at every tempo;** a written note is 2, 4, 6 or 8 slots on an even slot, none
  across the chord's middle; at a hold of 4 a long note is cut at the bar line and struck again (§1.3).
- **A3. A tune is written on four core tones a chord** and turned into slot numbers on each section's own chords
  (§1.4, §1.6).
- **A4. Ten cells** (§1.4).
- **A5. An idea's shape:** two phrases, a figure repeated, a half close, a climb, a landing and a breath; the
  window; a flat idea drawn again (§1.4).
- **A6. The two landings:** home on the note most at rest in the key, in the air on the first colour or the fifth
  (§1.4).
- **A7. B:** another cell, two rungs up, climbing throughout, holding the tune's high point (§1.4).
- **A8. Between notes:** marked on paper, found on a section's chords, not sung where the chord has none (§1.4,
  §1.6).
- **A9. Four families, drawn even;** a doubled chorus sings its form twice; the ending chorus the form for its own
  passes; one pass the last letter (§1.5).
- **A10. The singer's octave:** the window inside its range, the first note as near octave 4 as it allows (§1.6).
- **A11. A tune's own development:** ties on the calm side, between notes and long notes struck again on the busy
  side; no rest or accent marks; the level of "as written" (§1.7).
- **A12. The edges' details:** the intro sings `a A`; the outro the last letter with its landing worked out again;
  an intro or outro on a walk of its own sings nothing (§1.8).
- **A13. The attack cap:** the tune's shortest note at the theme's fastest tempo, the whole peak inside it; a
  ceiling on the band; a band over it collapses onto it (§1.9).
- **A14. No bass register for a singer,** and nothing else of the range (§1.9).
- **A15. `singerIndices`:** the seeded first three, read by spawn, the baseline and the deal (§1.9).
- **A16. The casting's odds and the added part's,** one draw of each a song (§1.10).
- **A17. A song's singers are out of its cast;** a group left with nobody takes the verse group's (§1.10).
- **A18. The singers are laid beside the groups,** each with a spell; the chorus and bridge singers ride the
  sections that borrow their section's players (§1.11).
- **A19. Under a thinning fade the tune's singer stays;** any other leaves with the first group to go (§1.11).
- **A20. A singer not singing plays its own melody** as a robot of a group behind (§1.12).
- **A21. A singer's composition controls dim with a note** while it sings (§1.12).
- **A22. The switch is three parts of `?pin=`:** `sing`, `cast` and `join` (§1.13).
- **A23. The sweep's worlds, columns, checks and tallies** (§1.14).
- **A24. A sung bar,** and the group in front alone held on one, where the parts are read (§1.15).
- **A25. The lift's shape and numbers; the phone's order; the sings line** (§1.16).
- **A26. A fuller pass is rated 67 or over on its first bar; the main singer alone joins;** the harmony is the
  second chair's rule on the singer's own seeded chair (§1.17).
- **A27. The counter-melody's five rules,** with no draw and no development (§1.18).
- **A28. The fallbacks' shape** (§1.19).
- **A29. A tune sheet** under `docs/reference/` (§2).
- **A30. No perf gate;** the cost is reported (§5.3).

### 7.3 The first cuts, in one table

Every number below is Claude's. Strike or change any on paper; Gate T reads the tune's, and the listens move the
rest by ear.

| What | First cut | Constant |
|---|---|---|
| Slots a chord | 16 | `TUNE_SLOTS_PER_CHORD` |
| A written note | 2, 4, 6 or 8 slots, on an even slot, none across slot 8 | the rows of `TUNE_CELLS` |
| The cells | ten (§1.4) | `TUNE_CELLS` |
| The families | four, drawn even (§1.5) | `TUNE_FORMS` |
| The first note | the third 0.5, the fifth 0.35, the root 0.15 | `TUNE_START_ODDS` |
| A move in the figure | one rung down 0.3, the same 0.2, one up 0.3, two down 0.1, two up 0.1 | `TUNE_MOVE_ODDS.figure` |
| A move in the climb | 0.15, 0.15, 0.5, 0.05, 0.15 | `TUNE_MOVE_ODDS.climb` |
| The window | 7 semitones under the first note, 12 over | `TUNE_WINDOW` |
| The tune's window (his) | from 7 under A's first note, 24 semitones wide | `TUNE_SPAN_MAX` |
| A singer's octaves (his) | 3 to 6, whatever its own range | `TUNE_OCTAVES` |
| The half close | the last 4 slots of the first phrase's last chord | `TUNE_HALF_CLOSE_SLOTS` |
| The landing, then the breath | 8 slots, 8 slots | `TUNE_LANDING_SLOTS` |
| A between note | 0.6, where the neighbours are 3 semitones or more apart and the first is 4 slots or longer | `TUNE_BETWEEN_ODDS` |
| B's lift | 2 rungs | `TUNE_B_LIFT_RUNGS` |
| A flat idea | under 5 semitones; 20 redraws | `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX` |
| Singers a world | 3 | `SINGERS_MAX` |
| The attack cap | the tune's shortest note at the theme's fastest tempo: 0.375 s under Classic | worked out (`singerAttackCap`) |
| The register | never bass | in `singerBands` |
| The casting | one voice 0.25, two 0.4, three 0.35 | `SINGER_CASTING_ODDS` |
| The added part | none 0.35, a harmony 0.4, a counter-melody 0.25 | `SINGER_JOIN_ODDS` |
| A fuller pass | rated 67 or over on its first bar | `FULLER_FROM_RATING` |
| The group in front on a sung bar | 25 or under | `FULLNESS_AS_WRITTEN` (as is) |
| A sung bar | the tune sounding at or after the bar's ninth sixteenth | — |
| The singer's margin; its cap | 3 dB; 12 dB | `SINGER_MARGIN_DB`; `LOUDNESS_LIFT_MAX_DB` (as is) |
| A singer on its own melody | read at 0.75 of its Volume | `BEHIND_VOLUME` (as is) |
| The sweep's worlds | the 3 presets + the grid's first 100, under Classic's bands | — |

### 7.4 Questions for Crawford

Each has a default, which is what the spec above is written on. Plain words: "a slot" is a sixteenth of a chord,
whatever the tempo; "a cell" is a rhythm one chord long; "an idea" is one line a pass long; "the group in front" is
the group a section has out for all of it; "the cast" is which group plays which section type; "a sung bar" is a
bar the tune is still sounding in the second half of.

- **Q1. The slice order, and the switch in the first slice.** The intent's order stands (the tune, the singers,
  room and level, the harmony, the counter-melody). What the switch does before the stop point is the choice:
  - *It sings by today's cast (default):* the robot you name sings the tune on every bar today's cast has it out.
    You name one that is out in the chorus. Nothing but the tune maker, the sweep and the switch is built before
    Gate T.
  - *It brings its robot out for the whole song:* you hear every section's tune on one voice, but a singer's spell
    and the docking for it are built before you have said the tunes are tunes.
  - **Default: the intent's order; the switch sings by today's cast.**
- **Q2. The tune's pace, and the cells** (§1.3, §1.4). A chord is sixteen slots at every tempo and the shortest
  written note is two slots: 0.375 to 0.75 s, an eighth note under 80 BPM and a quarter from 80. Ten cells. Strike,
  add or change any cell. The other pace lets a cell hold one-slot notes (0.19 to 0.375 s): quicker tunes, and the
  attack cap halves with it. **Default: as drafted.**
- **Q3. The forms** (§1.5): the four families and their forms for two, three and four passes; drawn even; a doubled
  chorus sings its form twice; the ending chorus the form for its own passes. Strike, add or change any.
  **Default: as drafted.**
- **Q4. How an idea is written** (§1.4's nine rules): a small figure heard two or three times over the changing
  chords, a short breath, a climb to a peak, a held landing and a rest; B two rungs higher, holding the tune's high
  point; "home" the note most at rest in the key. The odds are in §7.3. **Default: as drafted;** the sweep is where
  you strike.
- **Q5. How quick a singer's attack must be** (§1.9).
  - *The whole peak inside the tune's shortest note (default):* at most 0.375 s under Classic. A Bowed singer (0.4
    to 1.2 s today) lands on 0.375 s.
  - *Half the peak, which is what the attack rail counts as heard:* at most 0.75 s under Classic. Slower singers
    are let through, and a short note reaches half its level.
  - **Default: the whole peak.**
- **Q6. The register** (§1.9). Every seeded range is three octaves and holds any tune, so the only question is how
  low a tune may sit.
  - *Never bass (default):* a singer draws low, mid, high or treble by the theme's weights; its tune sits around
    octave 3 at the lowest.
  - *Low, mid or high only:* no treble singer either (a tune around octave 6).
  - *No rule:* the intent's "a range that holds its tunes" is met by every robot; a bass singer's tune sits around
    octave 2.
  - **Default: never bass.**
- **Q7. The cast without the singers** (§1.10).
  - *A song's singers leave its cast (default):* the four groups are dealt from the robots left. In a three-company
    world with two freelancers, a song with two voices has no freelancer left for the intro, so the verse company
    plays it under the main singer.
  - *The singers stay in their group:* who plays what does not move, but the main singer is out when its group is
    not, so one robot needs two spells in a section. Today's code holds one, and a singer's bar could then be its
    group's and the tune's at once.
  - **Default: out of the cast.**
- **Q8. The casting's shares** (§1.10): one voice in 25 % of songs, a chorus singer in 40 %, all three in 35 %; the
  part added on fuller choruses: none 35 %, a harmony 40 %, a counter-melody 25 %. **Default: as drafted;** Gate L
  moves them by ear.
- **Q9. Who joins on a fuller chorus** (§1.17).
  - *The main singer alone (default):* it is out already. A song with one voice adds nothing.
  - *The bridge singer too, in a song with three voices, from its bridge on:* three voices on the last choruses;
    the bridge singer stays out after its bridge.
  - **Default: the main singer alone.**
- **Q10. What "fuller" is** (§1.17).
  - *A pass rated 67 or over on its first bar (default):* a harmony can come in on a chorus's later passes as it
    fills, and drop away as an ending thins.
  - *A whole chorus whose highest rating is 67 or over:* the added part is in from the chorus's first bar.
  - *Another number.*
  - **Default: by the pass, at 67.**
- **Q11. What a tune's development follows** (§1.7).
  - *The fullness of the group in front on the bar (default):* the tune thins and fills with the band under it.
  - *The section's rating:* the song map alone, the same in every world.
  - *Nothing:* the tune is always as written, and only the band changes.
  - **Default: the group in front's.**
- **Q12. Room and level** (§1.15, §1.16).
  - *On a sung bar the group in front alone is held to "as written" (default);* the groups behind play on.
  - *Every group out is held.*
  - The lift is the lead's: 3 dB over the loudest other robot out, 12 dB at the most.
  - **Default: the group in front alone; 3 dB and 12 dB,** both set by ear at the `room` slice's listen.
- **Q13. CLAUDE.md.** Melody Logic stands as written, with no new sentence. The `docs/MELODY_SYSTEM.md` reference
  line gains the singers, worded at the docs task. **Default: as drafted,** committed only on your word.
- **Q14. The edges** (§1.8, §1.10, §1.11): an intro or an outro on a walk of its own sings nothing; the intro's
  tune is the main singer's; the outro's goes to whoever sang the section before; under a thinning fade the tune's
  singer stays to the end and any other singer leaves with the first group to go. **Default: as drafted.**
- **Q15. A singer's own controls** (§1.12). While it sings a tune its composition controls do nothing.
  - *Dimmed, with a note (default),* as a chair's are.
  - *Left live:* an edit is heard the next time the singer plays its own melody.
  - **Default: dimmed.**
- **Q16. A world with no freelancer** (§1.19). Only a user's world: every seeded one has two.
  - *Build it (default):* the lead of the group in front sings the tune and its chairs harmonise it.
  - *Leave it:* such a world has no tune.
  - **Default: build it, in the `singers` slice.**
- **Q17. The sweep and the sheet** (§1.14, §2): the three presets and the grid's first hundred under Classic, one
  markdown file in the ignored folder, note names over chords with a contour drawing; a new
  `docs/reference/TUNE_SHEET.md` for the cells, the forms and how to strike. Say if you want every theme, the whole
  grid or other columns. **Default: as drafted.**
- **Q18. The name.** "Singer" in the code and the docs; "solo" stays Monitor Mode's. **Default: singer.**

---

## 8. As built

Where the build moved from this spec, slice by slice. Each departure is Claude's, each is in its task's commit and
doc comment, and the detail is in [the plan's Results](../tasks/THE_SINGER.md#results) ("Phase 1, as built" to
"Phase 4, as built"). The system docs describe the code as built: [MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-tune-roadmap-103),
[HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#a-tunes-note-and-its-slot), [SONG_SYSTEM.md](../SONG_SYSTEM.md#the-pin) and
[the tune sheet](../reference/TUNE_SHEET.md).

### The `tune` slice (2026-12-12, on `feature/singer-tune`, the plan's Tasks 1 to 26)

**Found: "every seeded range holds it" (§1.6) is false.** The window of A and B together spans four octave numbers in
359 of 2,000 tunes (18 %), past a seeded range's three; the notes themselves in 57 (2.9 %). The window rule stands
wherever a shift holds it; where none does, "the nearest octave" is the shift that leaves the fewest of the tune's
notes outside the range, then A's first note nearest octave 4, so the tune moves as one and a note folds an octave
in only where it cannot fit.

**Found: "B holds the high point" (§1.4) fails the sweep's own checks.** Over the sweep's 103 worlds, 152 checks fail,
all in B (`window` 79, `step` 73): the note moved up can leap past two rungs, and where it is B's first it carries
B's window with it. The generator is left as built for Gate T to rule.

**Found: two of Gate T's three picks are slow voices.** Each preset's chorus group in front is one company whose
members share their founder's attack, so Kryndara's pick (1.151 s) and Halcyon Drift's (0.490 s) are over 0.375 s
with nothing faster in the list. Put to Gate T.

**Gate T's rulings (his, 2026-12-13).**

- **The octave window: a tune spans two octaves, sung in octaves 3 to 6** (b10a99a6, bb1f9285). B's window is cut to
  the tune's (§1.4, `TUNE_SPAN_MAX`); `sungBarsOn` sings in `TUNE_OCTAVES` (§1.6), and `SungRobot` has no range. So
  the first finding above no longer touches a singer. Over the sweep's 103 worlds 155 checks fail (`window` 79,
  `step` 76): with B cut down, B is drawn under A and has its high note moved in a few more tunes.
- **The slow picks: left to the guardrail** (§1.9), built when the plan has it (slice 2, Phase 5), not before.
- **What the octave ruling leaves for later slices, his to rule there:** §1.9's register rule ("never bass") was there
  so a singer's range held its tune, and no longer does anything for the tune; §1.6's "two singers may sing one tune
  an octave apart" is gone, so the `harmony` slice's duet reads both singers in the same octaves.

**The names, as the plan pinned them** (§2, §4 drafted them):

| Spec (draft) | As built |
|---|---|
| `writeTune(written, stream, taken?)` | As drafted; `taken` defaults to none. `tuneCells(stream, taken)` draws the family and both cells (`{ family, A, B }`) |
| `Idea.cell`, `Tune.family` | Typed `TuneCellName`, `TuneFamily` (`tuneTables.ts`) |
| `tuneBar(idea, landing, chords, at, singer)` | `tuneBar(tune, letter, section, at, singer?)`: the tune and a form's letter (the letter names the idea and its landing); `section` a `TuneSection`, the written progression and the built chords (a core tone needs its chord's role and key to become a pitch class); `at` a `TuneAt`; `singer` an optional `TuneSinger`, its `position` (0) and `floor` (1) optional too. With no singer the tune keeps its own octaves |
| Reading a tune on chords, inside `tuneBar` | Also `ideaOnChords(tune, letter, section)`, giving `ReadNote`s, which the sweep reads |
| Developed, inside `tuneBar` | Also `tuneChanges(tune, letter, written)`, the calm and busy counts for `positionAtFullness`: a third argument, since a busy place is a leap and a `Tune` does not carry its chords |
| Which tune a section sings | `songTunes(worldKey, place, song)`, `sectionTune(worldKey, place, song, index)` (`SectionTune`: `{ type, tune, form }`), `relanded(tune, written)` for the outro, and `tuneBarOn(sung, section, laid, measure, singer?)` for a measure |
| "A robot's sung bar on a measure" | `sungBarsOn(world, laid, measure, roster, pin)` (`SungWorld`, `SungRobot`), a `Map` by robot id; in the engine a private `sungOnMeasure` builds `MeasureRead.sung` and `sungBarOf(robotId, events, key)` (`melodyRegistry.ts`) each `SungBar`, known by its events; `entriesForStep` takes `sung` last |
| The pin's `sing` part, read in `debugParams.ts` and faulted in `songForm.ts` | And read by `pinnedSinger(pin)` in `songPin.ts` (a file §2 does not list), beside `pinnedSong` and `pinnedSection`; `''` is a fault too |
| `src/systems/tuneSweep.ts`: rows, checks, tallies and report | The rows and checks in `tuneSweep.ts`; the tallies and report in `tuneSweepReport.ts` (new) |

**The rules, as built** (§1.4, §1.5):

- **Rule 2.** After a move of two rungs the next is one back with no draw, in a repeated figure too; a move that would
  sound a rung a third time running goes one rung up. A move of none from outside the window walks back in.
- **Rule 4.** The half close takes its dropped notes' draws all the same.
- **Rule 8.** `landingsOf(written, before, first)` takes the idea's first note too, so both landings keep inside the
  window (where the nearest octave is outside it, the next nearest). The air's tie goes to the lower.
- **Rule 9 and B.** An idea's peak counts its landings; the note B moves up is its highest body note, the first on a
  tie. With no body (a progression of one chord, only a pin makes one) `writeIdea` draws the first note itself and the
  idea is its landings.
- **Five passes or more** sing the form for four started again, its last letter made a capital.
- **The edges (§1.8).** An intro that plays the chorus's chords sings the chorus's A in the `answer` family's form for
  its passes (`aA` at two). An intro or outro variant whose chords are not as many as its tune's sings nothing (only a
  pin makes one).

**The switch (§1.13).** As drafted: a lead handed the tunes is followed by its chairs; a Click Track robot plays the
click. The tune is sung at position 0: a singer's position from the song is the `singers` slice's. The Execution
Commands' example link above is the draft's; the plan's three links, checked in the browser, are on
[the tune sheet](../reference/TUNE_SHEET.md#the-switch-pinsingn).

**The sweep (§1.14).** As drafted, plus: the page opens with Gate T's links; the harness times the cost after the
sweep. A between note carries the note the type's first section fills it with.

### The `cast` slice (2026-12-14 to 2026-12-15, on `feature/singer-cast`, the plan's Tasks 28 to 47)

The system docs describe the code as built ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#who-sings-the-tune),
[SONG_SYSTEM.md](../SONG_SYSTEM.md#the-singers-roadmap-103), [COMPANIES.md](../COMPANIES.md#the-singer-guardrail-roadmap-103),
[ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#a-singers-spell-roadmap-103)); the detail and the runs are in
[the plan's Results](../tasks/THE_SINGER.md#gate-s-singers).

**Gate T's rulings carried over.** The tune is sung in `TUNE_OCTAVES` whatever a robot's range, so the lead that sings
with no freelancer (§1.19) sings in them too, not "in its own range". **A singer never draws the bass register: ruled
2026-12-14** (his words under Open Question 6: the bass gets lost on bad speakers and he cannot tell when), so §1.9's
register rule is built as written even though the tune no longer needs it.

**The names, as built** (§2 and §4 drafted them):

| Spec (draft) | As built |
|---|---|
| `Casting { kind, join, singers }` | Also `drawn`, the first draw as drawn, whatever the roster allows (`kind` is what it allows) |
| `LaidSinger { id, cast, from, to }` | Also `sings?: true` on the one cast for the section's tune, where the section sings one; `SingerCast` and `LaidSinger` in `types/song.ts`, `LaidSection.singers` required |
| `singerBands<T>(bands)` | `singerBands(bands, bpm)`: the cap is the theme's tempo band's, handed in (an Envelope table holds none); `T extends Partial<SingerDrawBands>`, so a table of any of the three keys narrows |
| `singerAttackCap(bpm)` | As drafted; read from `HOLD_SLOW_BELOW_BPM`, `HOLD_FAST_FROM_BPM` and the tune's shortest note off `TUNE_CELLS`, not written as 2 |
| A seeded singer | `singerIndices(membership, rosterSize)` in `spawnSystem.ts`; `generateAudioAttributes`, `spawnRobot`, `generateRobotAudioBaseline` and `dealtFields` take a `singer` flag; the five call sites are `spawnInitialRoster`, `generateRobotRosterBaseline`, `applyDealToBaselines`, `applyAspectDeal` and `rederiveLoading` |
| The groups dealt without the singers | `dealtRoster(roster, casting)`; the tune's cast `tuneSingerOf(casting, song, index)`; `tuneTypeOf`, private, mirrors `sectionTune`'s conditions from the song alone (`laySingers` has no world) |
| `spellOf`, `outOn` read the singers | Both take `{ groups, singers? }`, so a fixture of groups alone reads; `partsAt` gives a singer out on the bar a part (`singerPartsOn`) |
| A singer's part on a bar | `singerPartOn(world, laid, measure, singer)`, `tune` where it `sings` and `own` else; `harmony` and `counter` are in the type and were never returned at this slice (the harmony is, since Task 62: see "The `harmony` slice"; the counter-melody, since Task 68: see "The `counter` slice") |
| `sungBarsOn(world, laid, measure, roster, pin)` | `sungBarsOn(world, laid, measure, parts, roster, seats?)`: no pin (the laid section's singers decide, and the pin only decides who they are and the part they add, in `castingOf` and `laySingers`: `LaidSinger.adds`); `parts` the measure's, `seats` the fallback's |
| The pin's `cast` part | `pinnedCast` in `songPin.ts` beside `pinnedSinger`; `cast` is read, never a part the world opens on; `join` is the `harmony` slice's |
| The song start carries the singers | `StartSinger` (a laid singer with its robot as a roster index), `generateSongStart`, `songStartState` |
| `useIsSinging(robotId)` | As drafted; a robot that is both a chair and a singer shows the singer's note alone |

**The rules, as built.**

- **Halfway** (§1.11, a singer that does not sing leaves "halfway through where the group in front is out alone"):
  `round(chords ÷ 2)` chords, at least one, as `endingGroups` rounds; "the first group to go" is the earliest `to` among
  the laid groups.
- **A tune follows the group in front** (§1.12): `positionAtFullness` on the group in front's fullness and the pass's
  `tuneChanges`, never the singer's Max Intensity. A singer on its own melody has the group in front's fullness too,
  read at `BEHIND_VOLUME`.
- **The pin's one voice** (§1.13): `sing:<n>` casts `one` with robot `n` as the main singer, a company's member too; a
  `cast` beside it is ignored and named by `pinFaults`; a `sing` that names no robot of the roster is read as no pin.
- **A deal narrows a singer as spawn does** (§1.9): at a singer's deal index the resolved bands go through
  `singerBands(resolved, resolved.bpm)`, so the cap is the loaded theme's. The five call sites were handed the answer in
  one commit; an untouched world saves `robotOverrides: {}` under every theme and each Envelope pick.
- **Pins that moved** with the guardrail: `spawnSystem.test.ts`'s "Classic parity" roster baseline (a roster of three is
  all singers) now reads the unflagged draw, so it stays the bands' parity pin, and the deal pass's robot 9 (a singer in
  that world) reads a draw made with the flag.

**Found at Gate S's runs and looks (2026-12-15).**

- **Three singers never sing at once.** 111 songs are cast three, yet no bar has three singers out: the chorus and the
  bridge singer's spells do not overlap (§1.11), so a song with a bridge lays all three and never has more than two out
  at once. By design (§1.11), seen in the browser on Kryndara's song 2.
- **"As sung" is the draw capped by the roster.** The sweep sings `two` 212 times against 162 drawn because a drawn
  `three` is sung as `two` with two freelancers (50 of the 161 drawn); nothing is lost.
- **The song run's report counts a singer as "never cast"** (`tallySongRun` reads the groups' ids only): a counting
  artefact of the report, 162 robots in the 121 worlds, not a missed cast. Song lengths, the break and the always-on
  lines are `main`'s to the character.
- **The busy run counts the singers** (corrected in the review of Tasks 44 to 48): its first run counted the groups'
  robots only, and showed the busiest bars with fewer notes (106 to 93 at 100 BPM), which was the singers missing from
  the count. Counting each singer out as a robot and for its notes, the brackets at 100 BPM are 22, 44, 70, 93, 103
  against `main`'s 24, 44, 67, 92, 106. Nothing about the notes is put to him at the listen.
- **The cost:** the measure's read with the singers laid is 26 µs against 3 µs on `main`, once a measure (0.002 % of
  one); the step is unchanged.
- **Left for later:** the tune's singer waits on 75 to 77 % of bars at the phone's cap of 4 and 31 to 33 % at 8 (the
  room slice's number); a paused world's theme click warns "AudioContext suspended" more often than on `main` (11 of 14
  against 7 of 14), not looked into.

### The `room` slice (2026-12-15, on `feature/singer-room`, the plan's Tasks 49 to 59)

The system docs describe the code as built ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#room-on-a-sung-bar),
[AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#note-resolution-pipeline), [SONG_SYSTEM.md](../SONG_SYSTEM.md#seeing-it-the-debug-line),
[the tune sheet](../reference/TUNE_SHEET.md#reading-the-sings-and-busy-lines)); the detail and the runs are in
[the plan's Results](../tasks/THE_SINGER.md#gate-s-room).

**The names, as built** (§1.15, §1.16 and §2 drafted them):

| What | As built |
|---|---|
| A sung bar | `isSungBar(world, laid, measure)` in `songSingers.ts`, reading the tune at position 0 in its own octaves (`SUNG_FROM_STEP`, 9); its `laid` is a `Pick` of `index`, `start` and `hold`, so it cannot read the groups, the fullness or the singers |
| The hold | `partsAt(section, measure, sung = false)`: the group in front at the smaller of its fullness and `FULLNESS_AS_WRITTEN`, taken after the fade; no gain written |
| The one reader (Open Question 21) | `partsOn(world, laid, measure)`, which the engine's `readOn`, the `?debug` busy line and the busy run's `groupFullnessOn` and `totalFullnessOn` all call |
| The singer's lift | `singerLiftDb(singerLevel, otherLevels, floorLift)` (`loudnessFloor.ts`), `SINGER_MARGIN_DB` (`headroom.ts`), `takeSingerLifts` and `dropSingerLifts` in `busLifts.ts`, `liftOf` answering the singer's lift first |
| The band's dip | `singerRoomOf`, `takeSingerRoom(singerId, robotIds, added, out)` in `busLifts.ts` on `singerRoomDipDb(bandOut)` (`SINGER_ROOM_DIP_DB` for one robot out, `SINGER_ROOM_DIP_STEP_DB` more for each further), read from `MeasureRead.tune`, never the pin |
| The phone's ranks (Open Question 22) | `AdmissionRanks.tuneIds` and `singerIds`, handed by `activeSingerRanks` in `audioBudgetSystem.ts` |
| The sings line | `singsLine` in `hudLines.ts`; `passIndexOn` split out of `passLetterOn` in `songSingers.ts` and both exported |

**The rules, as built.**

- **The lift is worked out against the others before their dip** (his, 2026-12-15, "before the dip is fine"): the
  singer sits 3 dB over the others as they are and the dip then takes them 3 dB further down. The others are read at
  their lead's or floor lift, never at a singer's, or a new singer would sit 3 dB too loud (the review of Task 53 found
  it).
- **The dip deepens with the band out** (his, 2026-12-17, "very piercing and busy bands will overshadow the lead"; his
  example, an interval of 1 dB): 3 dB with one robot of the band out, 4 with two, 5 with three, every robot of the band
  alike. The band is the robots out on the bar but for the singer and the added part, each counted once
  (`tune.out`); a robot at home is dipped with the band all the same. The lift does not read the dip, so the singer sits
  3 dB over the loudest other, as they are, and the dip then takes them down by the count. Unmeasured: the busy run's and
  the phone's pairs and his listen are the proof (Gate L). No cap yet: eleven robots out is 13 dB.
- **The dip is kept** (his, 2026-12-13, "keep the dip") and is read from the laid section's singer: on the bars its
  singer sings the tune, with the pin or without. It stays under `?floor=off`, which takes the lifts only. **The added
  part is let off it** (his, 2026-12-17, "let's try 1": the harmonizing robot was a little quiet): a laid singer on a
  harmony or a counter-melody, with a bar of its own on the measure, is not dipped, `MeasureRead.tune.added`. **It
  is also read as in front** on the bars it plays that part (his, 2026-12-17, "yes"): `partsOn` sets `behind` false for a
  laid singer whose `singerPartOn` is `harmony` or `counter`, so its Volume is not read at 0.75 (6.5 to 10 dB down). On
  its own melody it is behind, as A20 has it.
- **A tune is read before the hold** (§1.7, Open Question 26): a singer's part keeps the group in front's fullness from
  before the hold, so a singer on its own melody is not held either; the lead that sings with no freelancer reads
  `partsAt` unheld.
- **The budget ranks every singer the section lays**, not only those out on the bar (the store's section carries no
  bar): one that is not out is not eligible and the budget ignores it.
- **`songTunes` writes no tune for a type whose written progression has no roles** (a hand-laid song's), a guard the
  busy run needed now that it reads tunes; real songs never have one.
- **`sings rest`** is said for a pass past the form too (an outro's later passes), where the spec says nothing.

**Found at Gate S's runs and looks (2026-12-15).**

- **The group in front plays at 24.0 on a sung bar and 38 on the band's** (the busy run, Classic, 25 to 160 BPM). The
  last chorus is fuller than the first in 82.5 to 82.7 % of songs with the rule, level with slice 2; against the share
  without the rule one song of 399 is lost at 25 and 60 BPM and one gained at 160. The run tallies songs and does not
  name them, so none is listed.
- **A price on the phone, for him by name.** The tune's singer is never out of the sound at a cap of 4 or 8 (it waited
  on 74.8 to 77.0 % and 30.8 to 32.5 % of bars on slice 2), but a robot of the group in front now waits on 64.1 % of
  bars at a cap of 4 (0.3 % on slice 2; 0.0 % at 8): the singers, up to two out, are admitted first. Seen in the
  browser: two of a chorus's four front robots sound under `?load=light`.
- **The lift:** 1.25 to 1.77 over a chorus and 3.98 (12 dB, the cap) in the verse on Kryndara with the floor on; 1.0 on
  every sample with `?floor=off`, the dip (0.708 on the others) staying.
- **The cost:** the measure's read 25.0 µs against slice 2's 26.4, the step 12.5 µs with the sung bars; `takeSingerLifts`
  77 µs with four robots out to about 220 µs with twelve, once a measure.
- **One Tone warning** at a section change ("Events scheduled inside of scheduled callbacks...", from the budget's
  `reconcile` through `standingBy`'s `admit` and `rebuildVoice` to `rampOrSet`), on a Full run too; whether it predates
  the slice is not known (not run on `main`).
- **Left open:** a tempo change across a hold edge under the room. (`howBusy.harness.ts`'s `TABLES` now names all twelve
  tables, 0a9c934c; the listen was done at Checkpoint I, on Kryndara, a second preset and a phone: good, nothing moved.)

### The `harmony` slice (2026-12-16, on `feature/singer-harmony`, the plan's Tasks 60 to 65)

The system docs describe the code as built ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#a-fuller-pass-and-the-harmony),
[SONG_SYSTEM.md](../SONG_SYSTEM.md#the-pin), [the tune sheet](../reference/TUNE_SHEET.md#reading-the-sweep)); the detail
and the runs are in [the plan's Results](../tasks/THE_SINGER.md#gate-s-harmony).

**The names, as built** (§1.13, §1.17 and §2 drafted them):

| What | As built |
|---|---|
| The pin's `join` part | `SongPin.join`, `PLACE_PARTS` gains `join` (read, never a part the world opens on); `pinnedJoin` in `songPin.ts` beside `pinnedCast`, read by `pinFaults` and `castingOf` alike |
| A fuller pass | `isFullerPass(song, laid, measure)` in `songSingers.ts`, `FULLER_FROM_RATING = 67` in `constants/index.ts`; counted as `tuneBarOn` counts a pass (`passIndexOn`), read on the pass's first bar (`ratingAt`) |
| The harmony's part | `singerPartOn` returns `harmony` for a singer laid with `adds: 'harmony'` (`LaidSinger.adds`, laid by `laySingers` on the main singer of a song cast two or three from the casting's `join`, so the pin's `join` reaches it through `castingOf` and no reader draws it again) |
| The harmony's bar | In `sungBarsOn`: `chairEvents(chord.notes, the tune singer's bar, 'second', seatChair(worldKey, mainId), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones)`; no function of its own |
| The sweep's tally | `TuneSweepFuller { of, passes, part }` on a chorus's line of a sweep handed a roster; `laidSongs` lays each world on its roster at `SWEEP_BPM`; `TuneTallies.fuller` (with `withHarmony` and `harmony`: the choruses and fuller passes that carry a harmony) |
| The chord of a measure, counted once | `chordPlaceIn` in `tuneBars.ts` (it was `songForm.ts`'s): `chordInSection`, the HUD, `tuneBarOn` and the harmony's bar all read it |

**The rules, as built.**

- **`join:` stands in for the second draw** (§1.13): `castingOf` still takes both draws, so no other song's draw moves;
  under `sing:<n>` the join stays as drawn (one voice adds nothing), and `pinFaults` names a good `join` beside a good
  `sing`. The harmony's part is read from `castingOf(worldKey, place, [], pin)` with no roster: the second draw does not
  depend on it. A song cast `one` adds nothing because no other singer sings its chorus, so `join:harmony` alone
  changes nothing there; the gates pin `cast:two,join:harmony`.
- **A harmony is a part of the main singer on a bar where another singer sings the tune** (§1.17), not a part of the
  casting: `singerPartOn` needs the chorus singer out on the bar. The chorus singer's spell and the fuller pass are
  both read, so the part comes in on the pass's first bar and goes on its last, on bar lines.
- **The lift and the dip are the singer that sings the tune's** (§1.16): the engine's `tune.singer` is the laid singer
  with `sings` and a bar. Without that filter the main singer, laid first and now with a bar of its own, was taken for
  the tune's singer and lifted over the band (found in the build, Task 62).
- **`busyRun.ts` reads the drawn part only:** it holds no pin (Task 62).
- **The counter-melody was not sung at this slice:** a song that drew `counter` added nothing, and `join:counter` forced
  nothing, until the `counter` slice below.

**Found at Gate S's run and look (2026-12-16).**

- **573 of 901 choruses (63.6 %) have a fuller pass**, 1,443 of 2,665 chorus passes, laid at 100 BPM on the sweep's
  roster: well over one in ten, so nothing is put to him on rarity. The tally counts every chorus, including those of
  songs cast one or that drew `none` or `counter`; the share that is fuller and carries a harmony is smaller and is read
  off the chorus lines. The sweep's other figures are the same to the digit as Checkpoint I's (155 checks failed).
- **The cost:** about 26 µs a measure a harmony is sung on, 6 to 7 µs over every measure of Kryndara's opener, once a
  measure; the machine ran about twice as slow as at Gate S, room, so the pairs are within one run.
- **The look,** Kryndara under `pin=section:3,cast:two,join:harmony`: the main singer reads `own` on the chorus's first
  pass (its first bar rates 66) and `harmony` on the second and third (67), on bar lines; `join:none` never reads
  `harmony`; no console error.
- **Left for the listen:** whether the added voice reads as with the tune and not against its chord (§5.4), by ear;
  the fuller line (67) by ear; a second preset.

### The `counter` slice (2026-12-17, on `feature/singer-counter`, the plan's Tasks 66 to 70)

The system docs describe the code as built ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-counter-melody),
[HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#a-tunes-note-and-its-slot), [SONG_SYSTEM.md](../SONG_SYSTEM.md#the-pin),
[the tune sheet](../reference/TUNE_SHEET.md#the-counter-melody)); the detail and the runs are in
[the plan's Results](../tasks/THE_SINGER.md#gate-s-counter).

**The names, as built** (§1.18 and §2 drafted them):

| What | As built |
|---|---|
| The counter-melody's rules | `counterOf(idea, landing, written)` in `tuneMaker.ts`: the paper line of one pass, `TuneNote`s with a tone each; `landing` is `'home'` or `'air'`; no stream. `TUNE_COUNTER_UNDER_MIN` (3) in `constants/index.ts` beside the other `TUNE_*` numbers |
| It in bars | `counterBar(tune, letter, section, at, tuneRange, ceiling)` in `tuneBars.ts` (§2 listed `tuneMaker.ts`, which cannot import the reader without a cycle); `counterBarOn(sung, section, laid, measure, tuneRange, ceiling)` in `songSingers.ts`, counted as `tuneBarOn` counts a bar; each event's id is `counter:<letter>:<chord>:<bar>:<k>` |
| The part | `singerPartOn` returns the singer's `adds`, so `counter` is answered as `harmony` is; `sungBarsOn` gives the main singer `counterBarOn(sung, section, laid, measure, TUNE_OCTAVES, TUNE_OCTAVES[1])` in the harmony's place; the sings line needed no change |

**The rules, as built** (§1.18; each of Claude's readings, which the spec does not state):

- **A between note is a note the tune starts** (rules 1 and 2): a half chord holding a 6-slot note and its between note
  plays one note of 8.
- **The move first, the bound second** (rule 4; the plan's Open Question 31): a note is moved a rung against the tune
  and only then brought a third or more under it, so a move that would close on the tune or go over it takes the
  nearest core tone that far under instead.
- **The move is taken from the note before's nearest core tone on the new chord's ladder**, so a chord change is never
  read as a move.
- **The tune's sounding note skips a between note** (it has no tone): the last toned note is read, and in a rest or
  before the tune's first start, its first toned note.
- **The breath is the counter-melody's notes from the landing's last slot on** (rule 5): a rung down, twice, whatever
  the tune does.
- **Its octave is the tune's as its singer sings it, and only the ceiling folds it** (the plan's Open Question 28):
  the whole pass sits the fewest octaves under the singer's top that bring it in. The pass is not folded up into a
  range's floor, since that put a note level with or over the tune; a note under the floor jumps up an octave on its
  own, where it still sits a third under the tune (**Review of Tasks 66 to 71, 2026-12-17**, Crawford's ruling "stay
  out of the bass here", then "let's try it" for the jump: 0.4 % of 51,778 notes over 3,600 probed passes are left
  out, where a rest for every note under the floor left out 7.3 %). Every singer sings octaves 3 to 6 (Gate T), so the ceiling's fold is pinned through
  `counterBar` and not reachable in the app.
- **A note is bounded by the lowest note the tune sounds in its span** (**Review of Tasks 66 to 71**, his ruling "bound
  each counter note against the lowest tune note in its span"): the note sounding as it starts, every note the tune
  starts before it ends, and a between note sounding in the span, taken as a semitone over the lower of its neighbours.
  As first built the bound read only the note sounding as it starts, and 29 % of 3,600 probed passes (2.6 % of the
  notes) sounded level with or over the tune for part of a held note. Now none does, as written or calmer; a busy
  development (+2) still adds 16 level sixteenths in 8 of 3,600 passes, on notes the counter-melody was not written
  against.
- **It is written from the tune as written**, not from the tune singer's bar: the group in front's fullness does not
  develop it. The tune's singer's bar is only checked to be there.

**Found at Gate S's run and look (2026-12-17).**

- **250 of the 1,443 fuller passes carry a counter-melody, in 102 of 901 choruses (11.3 %)**, over a throwaway count
  (the sweep prints the harmony's, not the counter's): just over one in ten, so nothing is put to him on rarity. It is
  the rarer part because a song draws it 0.25 of the time against the harmony's 0.4. The sweep's other figures are the
  same to the digit as Checkpoint J's (155 checks failed).
- **The cost:** about 48 µs a measure a counter-melody is sung on, 8 to 9 µs over every measure of Kryndara's opener,
  once a measure. The harmony's 26 µs was on a machine about twice as slow, so the two are not compared across runs.
- **The look,** Kryndara under `pin=section:3,cast:two,join:counter`: the main singer reads `own` on the chorus's first
  pass, `counter` on the second and third and `own` in the outro, on bar lines; `join:none` never reads `counter`; no
  console error.
- **Left for the listen:** whether the counter-melody moves where the tune holds and answers it without fighting it
  (§5.4), by ear; a second preset.
