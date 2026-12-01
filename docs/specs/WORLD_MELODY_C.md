# Phase Spec: The World Melody, feature C — the chorus presentations and harmony parts

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/harmonySystem.test.ts src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts src/engine/tunePresentation.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts src/utils/debugParams.test.ts`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev` (for a phone: `npx vite --host`)

**Status:** spec written 2026-12-01 from the confirmed intent
[docs/intent/world-melody-c.md](../intent/world-melody-c.md) (`interview-me`, 2026-12-01: nine questions, the restate,
"correct, write the intent file"). Roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots): what is left of its second
feature (the three chorus types) and its third (harmony parts), as one piece of work. **Approved by Crawford,
2026-12-01, with every default of §7.2's ten questions** ("this is all fine"). The plan is
[docs/tasks/WORLD_MELODY_C.md](../tasks/WORLD_MELODY_C.md), written 2026-12-01 (26 tasks in six phases; Gate A after
Task 12, Gate B at Task 22; the live world's draws change at Task 6, the first chorus is heard at Task 16). The build
is next, on `feature/world-melody-c`.

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-01 on `docs/world-melody-c`, which
sits on `main` at fbde2f66 with features A and B and the loudness floor merged (PRs #662, #664, #667). Feature A's spec,
[WORLD_MELODY.md](WORLD_MELODY.md), feature B's, [WORLD_MELODY_B.md](WORLD_MELODY_B.md), and the loudness floor's,
[ROBOT_LOUDNESS_FLOOR.md](ROBOT_LOUDNESS_FLOOR.md), are the record of what this stands on, their §8 sections above
all. Numbers marked **(measured)** are from the plans' Results or the idea doc; no number new to this spec is measured
yet. §5.3 lists the runs, and Gate A reads them.

**Whose is what.** The intent is Crawford's. Where this spec fills a gap, the line carries an assumption number
(**C1** to **C20**, §7.1), each Claude's until he rules on it. §7.2's questions are his to answer before the plan.

---

## 0. Scope check

One capability: a company out together sings the tune as one body, in roles. The harmony part (a chair's version of
the tune), the three chorus presentations that cast those parts, and wandering's lone part are faces of that one
change: a part is heard only inside a chorus or as wandering's roll, and a chorus is nothing without parts. So no
capability map. The build is staged and gated (§5.4): the pure reads (the part, the roles, the chorus's bars) and
their numbers first, then the engine and his ear.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **The tune is two one-bar melodies.** `worldTune(worldKey)` (`src/engine/worldTune.ts`) is a seeded two-bar line of
  places in `commonNotes()`, 0 to 7. `singersTune(tune, palette, singer)` gives it as one list of `MelodyEvent`s a
  bar, `[primary, secondary]`: each note the singer's floor keeps (`sungNotes`) is an event whose `noteIndex` is the
  chord's slot for it (`tuneOnChord`, through `noteOnChord`: the first slot that holds the note, or the closest chord
  note with an octave shift across C or B) and whose `octave` is the middle of the singer's range, moved by the
  bend's shift where that stays inside it.
- **A chord is eight slots, not in pitch order, with repeats.** `HARMONY_PALETTES` (`src/engine/harmonySystem.ts`)
  holds twelve entries of eight note names; each has four to six distinct pitch classes. `stepInPalette` already walks
  a chord's **distinct pitch classes in rising order**, C up to B, carrying the octave across the ends; it is the
  melody journey's neighbour read, and its octave carry is what this spec does *not* want (§1.3).
- **A measure's cast is up to two parts.** `tuneCastAt(measure)` (`src/engine/AudioEngine.ts`) gives
  `MeasureCast { presentation, parts, clear }`, a `TunePart` being `{ robotId, sings }` with `sings` one of `0`
  (the primary), `1` (the secondary), `'own'` or `'rest'` (`src/engine/audioEngine/melodyRegistry.ts`). The pure
  `tunePartsAt(worldKey, place, presentation)` (`src/engine/tunePresentation.ts`) gives `TuneParts { first, second }`
  for the four presentations; the engine casts robots to them (`castSingle`, `castDuet`, `castWandering`,
  `castSparse`), decides the span's presentation once after the fallback (`presentationFor`, `spanOpener`, B17) and
  keeps parts per cycle (`partRobot`, keyed `` `${part}@${cycleStart}` ``, capped at `TUNE_CYCLES_KEPT × TUNE_PARTS_MAX`,
  2). `tuneLeadAt` reads the cast's first part as feature A's lead.
- **The registry swaps a bar in.** `entriesOnStep` hands a part on 0 or 1 `tuneOnStep`'s entries: that bar of
  `singersTune` at the robot's own floor and register, kept per bar, chord, octave range, floor and world key. `'rest'`
  gets nothing; `'own'` and no part get today's entries.
- **Quick, slow and too slow.** `quickFirstOrder` is `tuneOrder` (freelancers first, each list turned by `carried`)
  split three ways: robots not slow (`tiesAway`), slow within the cut, and too slow to open a span (`tiedAwayShare >
  TUNE_OPENER_TIED_AWAY_MAX`, 0.5). It casts every first hearing. A span only too-slow robots can open carries no tune
  (B17). `groupOf(robot)` is its `companyId`, or an id of its own for a freelancer.
- **The dip, the lift and the ring.** `tuneDipOf(cast)` exempts every robot with a part. `singingIdsOf(cast)` is
  every part singing 0 or 1; `singerLifts` lifts each of those over the loudest robot **not singing** by
  `TUNE_SINGER_MARGIN_DB` (3), never over `LOUDNESS_LIFT_MAX_DB` (12), the rest read at their own level, floor lift,
  Volume taper and the measure's dip where not exempt (`src/engine/loudnessFloor.ts`, `singerLiftDb`). `emitTuneSingers`
  hands the same set to the dev server's red ring. `busGainTarget` is `robotBusGain × min(highlight, tune dip) × lift ×
  station fade`.
- **Wandering's roll.** `` alea(`${worldKey}:tune:wander:${index}:${barOfSpan}`) ``'s first draw says primary or
  secondary for a bar after the span's first (`TUNE_WANDER_PRIMARY_ODDS`, 2/3). Its 33 % harmony was left for this
  feature.
- **The draw.** `TUNE_PRESENTATION_WEIGHTS = [4, 3, 2, 1]` over `TUNE_PRESENTATIONS` (alternating, duet, wandering,
  sparse); span 0 is alternating. `?tune=<name>` on the dev server draws that presentation for every span.
- **Companies are small.** 4 to 7 of a world's twelve robots are company members, mean 5.84 (**measured**,
  COMPANIES.md), so a company is mostly two or three robots. A company comes and goes together, recalled on one bar
  line (roadmap 94). Feature B's census (**measured**, plan B Task 7, every robot out): 13.1 % of duet draws could not
  be cast at Full, 42.1 % at Light; 3.3 % of span starts at Light had nobody able to sing.
- **Cost.** `entriesForStep` reads 0.6 µs a step over the no-cast arm for one singing robot (feature A, Task 24) and
  2.50 µs for duet's two (feature B, Task 15, a flagged miss of the 2 µs bar, open).

### 1.2 The shape of it

1. **A harmony part** is a chair's version of the tune (§1.3): the lead's melody moved along the chord's notes, note
   by note, by a seeded direction and a seeded roll a note that are the robot's own and kept. Pure, in `worldTune.ts`.
2. **Three roles** (§1.4): the lead sings the tune as written; the second chair sings two chord notes away (mostly);
   the third chair three to five. More members fill the roles round robin. Pure, in `tunePresentation.ts`.
3. **Three chorus presentations join the draw** (§1.5): static, growing and mixed, each on alternating's four-bar
   cycle, bar by bar a pure read of the world key, the span and the measure (§1.6).
4. **Wandering rolls to a lone part** (§1.7): one bar in three after the first is sung as the singer's second-chair
   part, with no lead.
5. **The engine casts a company to the roles** (§1.8), quick members first, decided once a span after the fallback,
   dealt again at each cycle from who can sing.
6. **The registry plays each part** (§1.9), and **the mix has three tiers** (§1.10): the lead lifted, the chairs at
   their own level and exempt from the dip, the fleet dipped.

Steps 1 to 4 are pure. Step 5 reads who can sing now, as B's casts do, and keeps memos of its reads, never a running
count. Nothing about the tune itself, the dial or the spans changes.

### 1.3 A harmony part

A part is worked out from the lead's notes **on the chord**, so it is a function of the tune, the chord and the chair
alone, and the Melody Logic guardrail holds: a part is a move along the chord's slots, never a letter.

- **The chord's ladder** (**C1**). A chord's distinct pitch classes, lowest to highest from C, each as the first slot
  of the palette that holds it: four to six rungs on today's table. A new pure read, `chordLadder(palette)`, in
  `harmonySystem.ts` beside `stepInPalette`, which walks the same rungs. The ladder does **not** wrap and carries no
  octave: a rung past either end does not exist (Crawford's draft, "indices at the bounds of the array don't wrap";
  the intent, "the chord table's eight notes do not wrap: a note with no room in one direction has none"). So a
  five-rung move fits only on a six-note chord from its bottom rung, which is why "five steps away is far less likely
  to be available".
- **The lead's rung** is the rung of the slot `tuneOnChord` gives the note (its bend included), so a part follows the
  tune as it is sung on this chord, not as it was drawn.
- **The chair's direction, up or down, is one seeded draw per robot** (the intent, Claude's reading confirmed in the
  restate): the first draw of `` alea(`${worldKey}:tune:chair:${robotId}`) ``, up under `TUNE_CHAIR_UP_ODDS` (1/2).
- **Each note's interval is one seeded roll per robot per tune note,** the next draws of the same stream, one for each
  note of the tune in start order, so a robot's version of a part is the same every time it sings it, in either role.
  The roll is read against the role's table (§1.4). `tuneChair(worldKey, robotId, noteCount)` makes the stream and
  takes `1 + noteCount` draws, used or not (**C2**).
- **The move.** From the lead's rung, `interval` rungs in the chair's direction. **Where there is no room,** the
  interval falls by one, in the same direction, until it fits: the third chair's five, four, three (Crawford), and on
  down, so a note that cannot move at all is the lead's own (**C3**, Q2). The slot sung is the rung's slot, an
  ordinary note index 0 to 7.
- **The octave** is the chair's own middle octave (`floor((min + max) / 2)`), moved by the lead note's bend shift
  where that stays inside the chair's range, as `singersTune` does for a lead (A12). A move along the ladder never
  changes the octave (**C4**).
- **The rhythm is the tune's at the chair's own floor:** `sungNotes(tune, floor)` as today, so a slow chair ties away
  the notes its attack cannot reach, and sings its rolls for the notes it keeps. A tied note keeps the pitch it was
  struck on.
- **A part follows its lead bar for bar:** on the primary a chair sings bar 0 of its part, on the secondary bar 1.

`singersTune(tune, palette, singer, part?)` gains an optional fourth argument, `{ role, chair }`; without it, a lead's
version as today, event for event.

### 1.4 The roles

| Role | Sings | Interval table (chord notes away) |
|---|---|---|
| **Lead** | the tune as written, its bar of `singersTune` | none |
| **Second chair** | the lead's melody moved | 2 on a roll under 0.90; 1 under 0.97; the lead's own note otherwise (3 %) |
| **Third chair** | the lead's melody moved | 3 under 0.35; 4 under 0.60; 5 otherwise (40 %) |

The tables are Crawford's (`TUNE_SECOND_CHAIR_ODDS`, `TUNE_THIRD_CHAIR_ODDS`, §4). A roll is read against the table
of the role the robot has **this cycle**; the roll itself is the robot's, so one robot's second-chair part and its
third-chair part are each the same every time.

- **More members fill the roles round robin** (Crawford): lead, second, third, lead, second, third, over the members
  in the order they are dealt (§1.8). A second robot on the lead's role doubles the melody as written. A second robot
  on a chair role has its own rolls, so two second chairs can differ and thicken the chord.
- **The arrangement** of a cycle is the list of its members and their roles, lead first, then second, then third, in
  dealing order, which is the order `MeasureCast.parts` lists them, so `tuneLeadAt` still reads a lead (**C5**).
- **A roll that says "the lead's own note" and a move with no room both double the lead on that note**, in the
  chair's register: the chord is thinner there, not wrong.

### 1.5 How a span picks one

- **Seven presentations, in his draft's order, folded:** alternating, duet, growing, static, mixed, wandering, sparse.
  `TUNE_PRESENTATIONS` grows to seven in that order and `TUNE_PRESENTATION_WEIGHTS` to **4, 3, 3, 2, 2, 2, 1**
  (**C6**, Q1): about 23.5 %, 17.6 %, 17.6 %, 11.8 %, 11.8 %, 11.8 % and 5.9 % of later carrying spans before the
  fallback. The draw and its stream are as B §1.3; span 0 is still alternating. Every world's later spans draw again
  under the new list (pre-v1: no clause keeps the old draws).
- **The three chorus types fold his draft's six** (the intent): the primary and secondary choruses are one, since every
  chorus sings both bars; growing and static are the two ways a company arrives at its arrangement; mixed is two
  companies trading bars.

### 1.6 The three chorus presentations, bar by bar

Every chorus sings on **alternating's cycle**: four bars from the span's first measure, the primary, the secondary,
then two bars of everyone's own melody, and a statement that would not finish inside the span is not started
(`TunePlace.bar` and `cycleStart`, as today). A chorus has one or two **companies**, and on a bar each company sings
the primary (0), the secondary (1) or its own melodies (`own`). A new pure read, `tuneChorusAt(place, presentation)`,
gives the cycle's index in the span and what each company sings (§4).

| Presentation | Companies | Bar 0 of the cycle | Bar 1 | Bars 2 and 3 |
|---|---|---|---|---|
| **Static** | one | 0, in its full arrangement | 1, in its full arrangement | `own` |
| **Growing** | one | 0, in the cycle's arrangement (below) | 1, the same | `own` |
| **Mixed** | two | company A: 0, full arrangement; company B: `own` | company B: 1, full arrangement; company A: `own` | both `own` |

**The growing chorus** (Crawford: "Everyone opens on the melody as written, for the first cycle or two. Then members
peel off to their roles one at a time, third chairs last, until the company sits in its full arrangement for the rest
of the span. The number of steps comes from the span's length").

- **The span's statements,** `C`: how many statements fit in the span, `floor((length + CYCLE − TUNE_BARS) / CYCLE)`
  with `CYCLE` 4 bars, so a span of 2 or 3 bars has one, 6 bars two, 14 bars four (**C7**).
- **The chairs,** `K`: the members dealt a chair role in the span's first arrangement, `M − ceil(M / 3)` for `M`
  members: 1 for two members, 2 for three or four, 3 for five, 4 for six. Fixed at the span's first read and kept
  with the span's presentation (**C8**).
- **A span too short to grow is a static chorus:** `C < K + 2` (one opening statement, one per peel, one in full)
  decides the span as static (`growingFits(C, K)`), kept for the span.
- **The peels** are spread evenly over the statements: chair `j` (1 to `K`) peels at statement `round(j × C / (K + 1))`
  (`chairsPeeled(cycleIndex, C, K)` gives how many have peeled by a cycle). With `C ≥ K + 2` the peels fall on distinct
  statements, the first no earlier than statement 1, and the last no later than statement `C − 1`, so the opening and
  the full arrangement are each heard for a statement at least (**C9**, Q4). Two members in a span of three statements:
  melody only for two, the second chair peels on the third. Three members in four: the second chair peels on the
  second statement, the third chair on the fourth.
- **The peel order** is the arrangement's chairs in dealing order, seconds first, thirds last (Crawford). A chair not
  yet peeled sings the melody as written, as a lead does, and is not lifted (§1.10, **C10**). Once the last peel has
  passed, every chair sings its role, whoever the cycle's deal gives it to.

**The mixed chorus** is Crawford's change in the interview: a call and an answer, never the two bars at once. On the
bars a company does not sing, its members play their own melodies and stay exempt from the dip, as duet's robots do
for a whole span (B12: no ramp up and down within a span; **C11**).

### 1.7 Wandering's lone part

- **The roll.** For a bar after the span's first, the **second** draw of
  `` alea(`${worldKey}:tune:wander:${index}:${barOfSpan}`) `` is under `TUNE_WANDER_PART_ODDS` (1/3): the bar's
  singer sings its **second-chair part** of the bar the first draw chose (primary or secondary), in place of the tune.
  The first draw and its meaning are B's, so which bar a wandering bar sings does not change (**C12**).
- **Never on the span's first bar**, which is the first hearing.
- **The singer is still wandering's rotation's** (B9); only what it sings changes. For that bar the tune is heard
  through one robot's harmony of it.
- **Alternating, duet and sparse stay as they are.**

### 1.8 The cast

Everything B §1.5 says stands: `canSing` with the part's length (a chorus's parts are statements, `TUNE_BARS`),
`quickFirstOrder`, `spanOpener` and B17, `presentationFor`'s one decision a span, `partRobot`'s keep-while-it-still-leads,
`castSingle`, `castDuet`, `castWandering`, `castSparse`, the fallback to alternating. This feature adds:

**A company's able members** at a measure, for a length: the roster's robots with that `companyId` that `canSing`
there. Freelancers are never in a chorus (a chorus is a company, the intent).

**The chorus's companies, chosen once at the span's first read** (**C13**, Q8): the companies in the order of their
first member in the quick-first order, taking the first that has **two or more** members able to sing a statement at
the span's start **and at least one of them not too slow to open the span** (or the `?lead=` robot). Static and growing
take the first such company; mixed takes the first two. The company ids are kept with the span's presentation in the
span memo. "Two members out is a chorus" (Crawford); the third chair arrives whenever a third member is out.

**The slow test and B17.** Slow within the cut never bars a company: a company of slow members sings its chorus with a
slow lead, as a slow robot leads today when no quick one can (the intent). Too slow to open (B17's cut, Crawford's
later ruling) bars a company from **opening** a chorus, since a chorus's first hearing is its lead's: a company whose
every able member is too slow is passed over for one that is not, and a span with no other castable company falls back
as below (**C14**). `spanOpener` itself is unchanged and runs first over every robot, so a span only too-slow robots can
open still carries no tune.

**The fallback.** Static or growing with no castable company, and mixed with fewer than two, are **alternating for the
whole span**, decided at the span's first read as B4, and alternating's own cast then runs as today (its lead may be a
freelancer). Mixed never falls to static (**C15**, Q9): the draw asked for two companies, and one company's static
chorus is the static draw's.

**The deal, once a cycle.** At a cycle's first measure the kept company's members able to sing the statement from
`cycleStart` are listed in the quick-first order and dealt round robin: lead, second, third, lead, … (`dealRoles`,
pure). Each role slot's robot is kept for the cycle while it still leads (`partRobot`, keyed
`` `${company}:${slot}@${cycleStart}` ``); a robot that can no longer trigger is replaced from that measure by dealing
again over the members able then, as duet's second part is (B8; **C16**, Q5). So a member that comes out mid-span joins
at the next cycle's deal, in its place in the order, and the lead is quick whenever the company has a quick member out.
With one able member it sings as lead alone for the cycle; with none the company has no part that measure, and the
engine asks again at the next (as A does with nobody able).

**Mixed,** company by company: each is dealt as above at the cycle's first measure. On its own bar its members sing
their roles; on every other bar of the cycle they sing `own`. A company with no able member leaves its bar unsung; the
other still sings its own bar in turn (**C17**, Q5). With neither able, no cast that measure.

**Growing:** the cycle's deal gives the roles; `chairsPeeled` says how many chairs of the arrangement sing them
(§1.6); the rest of the chairs sing the melody as written.

**The memo.** `bySpan` keeps `{ presentation, companies, chairs }` (or null) per span; `byCycle`'s cap becomes
`TUNE_CYCLES_KEPT × MAX_ROBOTS` (a chorus may hold every company robot). `killAll` drops them, as today.

### 1.9 The registry plays the parts

`TunePart` gains a `role` (`'lead'` when absent). `entriesOnStep`:

- a part on 0 or 1 with role lead gets `tuneOnStep`'s entries as today;
- a part on 0 or 1 with a chair role gets that bar of `singersTune(tune, palette, singer, { role, chair })`, the chair
  being `tuneChair(worldKey, robotId, notes)`, kept per bar, chord, octave range, floor, world key **and role**, so a
  robot that is second chair in one span and third in another keeps both versions (**C18**);
- `'rest'`, `'own'` and no part are as today.

A chorus of six parts asks `tuneOnStep` six times on a tune bar: a kept-map read each, once built. A note that crosses
its bar rings (B2), for every part alike.

### 1.10 How it is heard: three tiers

- **The lead alone is lifted** (Crawford): `singerLifts` is handed the **lifted set**, `liftedIdsOf(cast)`: the parts
  singing 0 or 1 whose role is lead, and, when no lead sings on the bar, every part singing the tune (wandering's lone
  part, **C19**, Q6). Each is put `TUNE_SINGER_MARGIN_DB` over the loudest robot **not in the lifted set**, as each
  sounds: so the chairs, undipped and at their own level, are in the rest, and the lead sits 3 dB over the loudest of
  them, up to the cap. "The tune as written stays on top of its own harmony."
- **The chairs are exempt from the dip and not lifted:** every robot with a part is exempt (`tuneDipOf`, B12) and only
  the lifted set is lifted. A growing chorus's unpeeled chairs, singing the melody as written, are not lifted either
  (C10): "the tune first, then the thickening" is heard as one lifted lead over a doubled melody, then over harmony.
- **Everyone not in the chorus dips,** at `TUNE_DIP_GAIN`, or `TUNE_CLEAR_GAIN` on a statement in the clear, as today.
  **The statement in the clear stays as B left it** (B11): the span's first `TUNE_BARS` bars on which a part sings the
  tune, after a span without it, whichever presentation. For mixed that is company A's bar and company B's.
- **The red ring** (dev server) keeps `singingIdsOf`: every robot singing a bar of the tune, chairs included, so a
  listener can see the whole chorus.
- **No new audio node;** the lift and the dip ride the existing bus gains, ramped over `TUNE_DIP_RAMP_SECONDS` from the
  bar line, written only where a target moves. A doubled lead (four members or more) lifts each lead against the same
  rest, as duet's two singers are (F9).

### 1.11 The listening switch

`?tune=` takes the three new names (`?tune=static`, `?tune=growing`, `?tune=mixed`), as B14 added the four: every
span, span 0 included, draws that presentation, and the cast and its fallback run as §1.8 (so `?tune=mixed` in a world
with one company out is heard as alternating, and `?tune=growing` on a short span as static). `?lead=<n>` is as today
and opens a span however slow. Dev server only; nothing stored, saved or linked; no control, no content string.

### 1.12 What does not change

The tune and the lead's `singersTune` (event for event); the spans, which spans carry, `carried` and the order's draw;
the dial, its band, seed, copy, save and link; the dip's depths, its ramp, the margin and the cap; the chord table; the
journey, the lifecycle and the shift plan; alternating, duet and sparse, bar for bar and cast for cast; which bar a
wandering bar sings; the note cloud, which draws what a robot plays; Solo, Mute, Highlight and the Audio Load budget.
No audio node is added, no field on a robot, nothing saved or linked, nothing on screen.

---

## 2. Target File Structure

```text
src/engine/
├── harmonySystem.ts                # + chordLadder(palette) (§1.3)
├── harmonySystem.test.ts
├── worldTune.ts                    # + TuneRole, TuneChair, tuneChair, chairInterval, chairSlot (§1.3, §1.4);
│                                   #   singersTune takes an optional part
├── worldTune.test.ts
├── worldTune.worlds.test.ts        # the 121 sim worlds' parts held to §5.1's invariants
├── tunePresentation.ts             # TUNE_PRESENTATIONS to seven (§1.5); TuneParts a list with roles;
│                                   #   tuneChorusAt, growingFits, chairsPeeled, dealRoles (§1.6, §1.8);
│                                   #   wandering's second draw (§1.7)
├── tunePresentation.test.ts
├── audioEngine/melodyRegistry.ts   # TunePart.role; tuneOnStep with a chair's part, kept by role (§1.9)
├── audioEngine/melodyRegistry.test.ts
├── AudioEngine.ts                  # the chorus's companies, the deal, castChorus, the span memo's shape, the
│                                   #   byCycle cap; liftedIdsOf and singerLifts' rest (§1.8, §1.10)
├── AudioEngine.tune.test.ts        # this feature's cast, deal and tier cases (as B's and the floor's)
└── AudioEngine.test.ts             # feature A's lead cases still pass unchanged (the parity proof)
src/constants/index.ts              # TUNE_PRESENTATION_WEIGHTS (seven), TUNE_CHAIR_UP_ODDS, TUNE_SECOND_CHAIR_ODDS,
                                    #   TUNE_THIRD_CHAIR_ODDS, TUNE_WANDER_PART_ODDS
src/utils/debugParams.ts            # ?tune=static|growing|mixed (§1.11): follows TUNE_PRESENTATIONS, may need no edit
src/utils/debugParams.test.ts

docs/MELODY_SYSTEM.md               # the world tune section: a part, the roles, the three choruses, the lone part
docs/AUDIO_SYSTEM.md                # busGainTarget's lift: the lifted set, the chairs in the rest
docs/HARMONY_SYSTEM.md              # chordLadder in the API section
docs/PROCEDURAL_GENERATION.md       # the ':tune:chair:' stream; the ':tune:wander:' stream's second draw
docs/todo/roadmap.md                # entry 95
docs/ideas/world-melody.md          # feature C's status
docs/specs/WORLD_MELODY_C.md        # an "As built" section
docs/tasks/WORLD_MELODY_C.md        # the plan, from TASK_TEMPLATE.md, once this is approved
CLAUDE.md                           # MELODY_SYSTEM.md's reference line names the seven presentations and the parts
                                    #   (ask first, Q7)
```

`melodyJourney.ts`, `melodyDevelopment.ts`, `loudnessFloor.ts`, `voiceLevel.ts`, `headroom.ts`, the dial's files,
`shiftPlan.ts`, `audioBudgetSystem.ts`, `tuneSingerEvents.ts`, `useTuneSingerRing` and the note cloud are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (docs, a
  comment) gets no test and names its proof.
- `worldTune.ts`, `tunePresentation.ts` and `harmonySystem.ts` stay pure: no store, no clock, no Tone.
- A part is index data from end to end: a rung is a slot of the chord, a sung note a slot index 0 to 7. No note name
  is stored on a part, an event, a robot or a save.
- Every draw is seeded from the world's key through `alea`, one stream per decision, a fixed number of draws per read,
  taken whether used or not.
- Everything counted in bars and cycles from the span's start on the one music clock; the parts' notes go through
  `stepNotes` and `scheduleNote` with `MIN_LEAD`.
- With the dial at 0 the engine's notes and bus targets are today's, step for step. On an alternating, duet or sparse
  span, and on a wandering bar whose lone-part roll is not under its odds, the cast, the notes and the targets are
  feature B's, step for step.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any change to the tune, the lead's `singersTune`, the dial, the spans, or the four presentations B built.
- Any change to the dip's depths, the margin, the cap or the ramp.
- A control, readout or content string; a field on a robot; anything saved or linked; anything on screen.
- The wording of CLAUDE.md's lines.
- Any change to the robot lifecycle (Crawford's separate revamp, later).
- A cheaper `tuneOnStep` or any change to the registry's keep for the cost bar (§5.5): the duet miss is his open
  question from B.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this.
- A Tone node, a synth or a timeline for a part.
- A running count of who has sung or which cycle has passed, or state a jump to a measure could not rebuild: the
  growing chorus's peels are a function of the cycle's index in the span, never of what was heard.
- An assumption that a chord holds two bars, or that a chord has a given number of notes.
- A write to a robot's settings or the lifecycle from the cast.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```typescript
// src/engine/harmonySystem.ts

/** A chord's ladder (spec C §1.3, C1): the slots of its distinct pitch classes, lowest to highest from C, each the
 *  first slot that holds it. Four to six rungs on today's table. No wrap, no octave: a rung past an end does not exist.
 *  Pure. */
export function chordLadder(palette: readonly string[]): number[];

// src/engine/worldTune.ts

/** The three roles of a chorus (spec C §1.4). */
export type TuneRole = 'lead' | 'second' | 'third';

/** A chair's seeded version (spec C §1.3): its direction and one roll a tune note, in start order. The robot's own,
 *  the same in either chair role. */
export interface TuneChair {
  up: boolean;
  rolls: readonly number[];
}
/** `${worldKey}:tune:chair:${robotId}`: the direction, then one roll a note. 1 + noteCount draws, used or not. Pure. */
export function tuneChair(worldKey: string, robotId: string, noteCount: number): TuneChair;

/** The interval a roll gives a chair role (spec C §1.4; Crawford's tables), in chord notes: second 2 / 1 / 0, third
 *  3 / 4 / 5. Pure. */
export function chairInterval(role: 'second' | 'third', roll: number): number;

/** The slot a chair sings for the lead's `slot` on `palette` (spec C §1.3, C3): `interval` rungs of chordLadder in the
 *  chair's direction, the interval falling by one in the same direction while there is no room, down to the lead's own
 *  slot. The octave shift is the lead's. Pure. */
export function chairSlot(palette: readonly string[], lead: ChordSlot, interval: number, up: boolean): ChordSlot;

/** A chair's part of the tune as `singer` plays it on `palette` (spec C §1.3): singersTune's events with each kept
 *  note's slot moved by chairSlot under chairInterval(role, chair.rolls[note]). Without `part`, the lead's version,
 *  event for event as today. Pure. */
export function singersTune(
  tune: WorldTune,
  palette: readonly string[],
  singer: TuneSinger,
  part?: { role: 'second' | 'third'; chair: TuneChair },
): MelodyEvent[][];

// src/engine/tunePresentation.ts

/** The seven ways a carrying span presents the tune, in the draw's front-weighted order (spec C §1.5). */
export type TunePresentation = 'alternating' | 'duet' | 'growing' | 'static' | 'mixed' | 'wandering' | 'sparse';
export type TuneChorus = 'growing' | 'static' | 'mixed';

/** One part on a measure (spec B §1.4; spec C §1.7): what it sings, its cycle's first measure, and its role. */
export interface TunePartOn {
  sings: TuneSings;
  cycleStart: number;
  role: TuneRole;
}
/** The four presentations' parts on a measure, in casting order (alternating one, duet two, wandering one, sparse
 *  none or one). Replaces { first, second }. */
export type TuneParts = readonly TunePartOn[];
export function tunePartsAt(worldKey: string, place: TunePlace, presentation: Exclude<TunePresentation, TuneChorus>): TuneParts;

/** A chorus's bar (spec C §1.6): the cycle's first measure, its index in the span from 0, and what each of its
 *  companies sings (one for static and growing, two for mixed: A then B). Pure. */
export interface TuneChorusOn {
  cycleStart: number;
  cycleIndex: number;
  companies: readonly (0 | 1 | 'own')[];
}
export function tuneChorusAt(place: TunePlace, presentation: TuneChorus): TuneChorusOn;

/** How many statements a span of `length` bars fits (spec C §1.6, C7). Pure. */
export function spanStatements(length: number): number;
/** Whether a growing chorus of `chairs` fits in `statements` (C ≥ K + 2). Pure. */
export function growingFits(statements: number, chairs: number): boolean;
/** How many chairs have peeled by `cycleIndex` (spec C §1.6, C9): those whose peel, round(j × C / (K + 1)), is at or
 *  before it. Pure. */
export function chairsPeeled(cycleIndex: number, statements: number, chairs: number): number;

/** The roles dealt round robin over `members` in order (spec C §1.4, §1.8): lead, second, third, lead, … Pure. */
export function dealRoles(members: readonly string[]): { robotId: string; role: TuneRole }[];

// src/engine/audioEngine/melodyRegistry.ts

/** One robot's part in a measure (spec B §1.6; spec C §1.9): the role is the lead's when absent. */
export interface TunePart {
  robotId: string;
  sings: TuneSings;
  role?: TuneRole;
}
```

```typescript
// src/constants/index.ts, beside the TUNE_* constants
export const TUNE_PRESENTATION_WEIGHTS = [4, 3, 3, 2, 2, 2, 1] as const; // alternating, duet, growing, static, mixed, wandering, sparse (C6)
export const TUNE_CHAIR_UP_ODDS = 0.5;                                   // a chair's direction (C2)
export const TUNE_SECOND_CHAIR_ODDS = [0.9, 0.07, 0.03] as const;        // Crawford: 2, 1, 0 chord notes away
export const TUNE_THIRD_CHAIR_ODDS = [0.35, 0.25, 0.4] as const;         // Crawford: 3, 4, 5 chord notes away
export const TUNE_WANDER_PART_ODDS = 1 / 3;                              // Crawford's draft: 33 % harmony
```

| Stream | Draws |
|---|---|
| `` `${worldKey}:tune:chair:${robotId}` `` | the chair's direction, then one interval roll a tune note (new) |
| `` `${worldKey}:tune:wander:${index}:${barOfSpan}` `` | B's: the bar's melody; **then** whether it is sung as the lone second-chair part (new second draw) |
| `` `${worldKey}:tune:presentation:${index}` `` | as B's, read against seven weights |

- The engine's span memo keeps `{ presentation, companies: readonly string[], chairs: number } | null`; `byCycle`
  keys are `` `${company}:${slot}@${cycleStart}` `` for a chorus and B's for the rest; the cap is
  `TUNE_CYCLES_KEPT × MAX_ROBOTS`.
- `liftedIdsOf(cast)` beside `singingIdsOf(cast)`; `singerLifts` takes the lifted set and reads its rest as everyone
  not in it.
- "Primary" and "secondary" in docs and comments; 0 and 1 in data. "Chair" and "role" in code; never "harmony" as a
  type name (a part is a role's version).
- Each new function's doc comment names this spec's section.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`harmonySystem.test.ts`** — `chordLadder`: today's twelve chords give four to six rungs, each a slot whose note is
distinct, in rising pitch class, each the first slot holding its class (a chord written for the test with a repeat
later in the palette); a chord of one class gives one rung. Mutant: the last slot kept for a repeat.

**`worldTune.test.ts`** — `tuneChair`: `1 + noteCount` draws; the same robot the same chair; two robots differ; the
direction's share near 1/2 over many ids. `chairInterval`: the two tables at their boundaries (0.9 and 0.97 for the
second; 0.35 and 0.6 for the third), the shares over many rolls near 90/7/3 and 35/25/40. `chairSlot`: two rungs up
from the bottom of a five-rung chord; a move past the top falls to the largest that fits; a move from the top rung in
its direction gives the lead's slot; the octave shift kept; a chord written for the test with repeats moves by classes,
not slots. `singersTune` with a part: the same starts and lengths as the lead's at the same floor; every note's slot is
`chairSlot`'s for its roll; a slow chair's kept notes use the kept notes' rolls; the chair's own middle octave with the
lead's bend shift inside its range; without a part, today's events. Mutants: the fall in the other direction; the
interval read against the wrong table; the roll indexed by kept note instead of tune note.

**`worldTune.worlds.test.ts`** — the 121 sim worlds' tunes, both chair roles, both directions, on each of the twelve
chords: every event's slot is 0 to 7 and is a slot of the chord; a chair's events have the lead's starts and lengths
at floors 1 to 7; the chord's pitch class of a chair's note is never the lead's unless the interval was 0 or there
was no room.

**`tunePresentation.test.ts`** — the draw over seven: span 0 alternating; shares near 4:3:3:2:2:2:1 over many keys;
the same span the same presentation at every dial. `tunePartsAt` as a list: alternating's one part, duet's two, in
B's order and B's `sings`, each with role lead; wandering's bar 0 always lead; a later bar's role second on the second
draw under 1/3, lead otherwise, its `sings` the first draw's as B's; the share near 1/3 over many keys. `tuneChorusAt`:
static and growing on alternating's cycle (0, 1, own, own), one company; mixed's two companies trading (A 0 / B own,
A own / B 1, both own); a statement that does not fit is own; `cycleIndex` from 0. `spanStatements`: 2 and 3 bars give
1, 4 and 5 give 1, 6 gives 2, 14 gives 4. `growingFits`: false at `C = K + 1`, true at `K + 2`. `chairsPeeled`: the
examples of §1.6; the peels distinct; none at cycle 0; all by `C − 1`. `dealRoles`: two members lead and second; three
lead, second, third; four lead, second, third, lead; six two of each. Mutants: the second draw read first; the mixed
companies swapped; `round` for `floor` in the peels; the deal starting on second.

**`audioEngine/melodyRegistry.test.ts`** — a part with role second on 0 gets the chair's bar 0 entries, moved slots and
the lead's rhythm, at its own floor and register; the same robot with role third gets a different bar; a part with no
role gets today's entries; a lead and two chairs on one step each get their own; the kept entries are rebuilt when the
role changes and reused when it does not. Mutant: the role left out of the kept key.

**`AudioEngine.tune.test.ts`** — the cast: a static draw with a company of three out is cast as static with lead,
second and third in quick-first order; with two out, lead and second; with one out, or none, alternating for the span;
a company whose every member is too slow passed over for one that is not, and a span with only such a company falling
back to alternating; mixed with two companies of two out, A on bar 0 and B on bar 1, each in full arrangement, both
exempt all cycle; mixed with one company falls back to alternating, not static; the companies kept when a third company
comes out mid-span. The deal: a member coming out mid-span joins at the next cycle; a quick member coming out takes the
lead at the next cycle, not mid-cycle; a lead that can no longer trigger is replaced from that measure; one member
left sings as lead alone; four members give two leads. Growing: everyone lead for the opening statements; the second
chair peels at its statement, the third last; a span of `K + 1` statements is static; `MeasureCast.presentation` reads
static then. Wandering: bar 0 never a lone part; a later bar's role second when the roll says so, the same robot the
rotation gives; its `sings` as B's. The tiers: the lead lifted over the loudest chair (a chair louder than any other
robot sets the mark); the chairs exempt and unlifted; the fleet dipped; a growing chorus's unpeeled chair unlifted; a
wandering lone part lifted; two leads each lifted. `tuneLeadAt` reads the lead on a chorus. With the dial at 0, notes
and targets today's; on an alternating, duet or sparse span, B's cast measure for measure (the parity case over the
eight test worlds, `30_000` timeout as B's). Mutants: the quick-first order not applied to the deal; the fallback
re-read each measure; chairs in the lifted set; the lead in the rest; the peel order thirds first; mixed's companies
dipping each other's bars.

**`src/utils/debugParams.test.ts`** — `?tune=static`, `growing` and `mixed` read as always-with-that-presentation;
the four names and `always` as today; an unknown name as off; nothing outside dev.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

Over the 121 sim worlds, into the plan's Results, throwaway `vite-node` scripts as A's and B's were:

- **The parts' intervals.** For each world's tune, each chair role, both directions, on each of the twelve chords:
  the share of chair notes a third, fourth or fifth from the lead's, a second or tritone, the same note; beside the
  idea doc's 90.2 % for `stepInPalette` ±2. Per role.
- **No room.** Per chord and per role, the share of chair notes whose rolled interval had no room in the chair's
  direction, and what it fell to (the next interval, or the lead's own note). Per direction.
- **Casting at a span's start,** from the shift sim at 60 BPM, Full and Light (B15's approximation): for each later
  carrying span, how many companies have two or more members able to sing a statement, and how many of those have a
  member not too slow to open; so how often static or growing can be cast, how often mixed can, and the mix of the
  seven heard after the fallback beside the draw. The intent asks for both tiers.
- **Growing's room.** The distribution of statements a carrying span fits (`spanStatements`), the median, and the
  share of spans in which a growing chorus of one, two, three and four chairs fits.
- **The lone part.** The share of wandering bars sung as a lone part, and how often it lands on a bar whose previous
  singer's note is still ringing (B's "secondary alone" count, for the part).
- **Cost.** `entriesForStep`'s time a step with twelve robots on a chorus bar of three parts and of six, beside A's
  0.61 µs and B's 2.50 µs for duet's second bar.

### 5.4 Gates (stop)

- **Gate A, the numbers.** After the pure reads (§1.3, §1.4, §1.6, §1.7) and §5.3's runs, before the engine casts
  anything. Crawford reads the tables and keeps or moves the weights, the chair tables, the no-room rule, the growing
  schedule and §7.1's rules. Nothing is heard yet.
- **Gate B, his ear.** On the wired build, with `?tune=static`, `?tune=growing` and `?tune=mixed`, on desktop, in at
  least the three feature-A listening worlds (`?seed=Kryndara&x=0&y=-40`, `?seed=Pelagos&x=0&y=80`,
  `?seed=Halcyon+Drift&x=0&y=0`), each chorus in each where a company is out, and wandering's lone part. He judges, as
  the intent names: the tune stays recognisable under its own harmony; a growing chorus is heard to thicken, the
  melody-only opening and the arrival both heard; the mixed chorus is heard as a call and an answer between two
  companies; the lone part is heard as the tune through one robot's harmony; the lead on top of its chairs; the mix of
  the seven without the switch. A phone listen as B deferred it (his word), with Light's casting measured in §5.3. What
  he moves is recorded in "As built".

### 5.5 Success criteria

First cuts; Gate A may move any of them.

- The same world at the same bar with the same robots out gives the same presentation, companies, roles and intervals
  (tests): pure functions of the key, the dial, the measure and who is out.
- Every chair note is a slot of its measure's chord, 0 to 7, on every chord, for every world's tune, both roles, both
  directions (a test).
- A chair's rhythm is the lead's at the same floor; a slow chair ties away as a slow lead does (tests).
- The second chair's intervals land 90 / 7 / 3 and the third's 35 / 25 / 40 before the no-room fall, over many rolls
  (tests); the sounded intervals are a third, fourth or fifth for most chair notes (a run, Gate A).
- Static, growing and mixed are cast only from companies with two or more members out, quick members first, the lead
  quick whenever one is out; a span that cannot be cast is alternating for the whole span; mixed needs two companies
  (tests).
- A growing chorus opens with everyone on the melody for a statement at least, peels one chair a statement, seconds
  first, and sits in its full arrangement for a statement at least; a span too short is static (tests).
- Wandering's lone part never falls on the span's first bar, and lands on about a third of the others (tests).
- The lead is lifted over the loudest chair; the chairs are exempt and unlifted; the rest dips; the clear statement is
  B's (tests).
- Alternating, duet and sparse, and a wandering bar without the roll, are B's step for step; with the dial at 0 the
  engine's notes and bus targets are today's (tests).
- `entriesForStep` costs no more than 1.5 µs a step per singing part over the no-cast arm, on a chorus bar of three and
  of six (a run). B's duet miss (1.25 µs a part) is the reference; a miss is flagged, not fixed, as B's was.
- Gate A's tables in the plan's Results; Gate B passed with his answers recorded; §2's docs updated.

---

## 6. Git & Workflow Context

- The intent and this spec are on `docs/world-melody-c`, from `main` (fbde2f66). Uncommitted until Crawford says; he
  opens and merges the PR.
- The build branch is `feature/world-melody-c`, from `main` once these docs are on it.
- The plan is `docs/tasks/WORLD_MELODY_C.md`, written from `docs/tasks/TASK_TEMPLATE.md` on his approval, roughly:
  `chordLadder`; the chair (`tuneChair`, `chairInterval`, `chairSlot`); `singersTune`'s part; the seven draws, the
  list of parts, wandering's second draw; `tuneChorusAt`, `spanStatements`, `growingFits`, `chairsPeeled`, `dealRoles`;
  §5.3's runs and Gate A; the registry's roles; the engine's companies and deal, static first, then growing, then
  mixed, then the lone part; the lifted set; the switch's names and Gate B; the docs.
- One commit per task, message in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (what this spec filled in; each is Claude's, not Crawford's)

- **C1. The chord's ladder is its distinct pitch classes in rising order, within one octave, no wrap.** "Chord notes"
  in his rulings, and "positions in the measure's palette" in the intent, read as the notes a chord has, not its eight
  slots: the slots repeat and are not in pitch order, and the idea doc measured a slot-index nudge at 25.6 % seconds
  and tritones against 9.9 % for a move by chord notes. The no-wrap clause is his draft's and the intent's. Q3.
- **C2. One stream per chair robot, `1 + noteCount` draws:** the direction first, then a roll a tune note, so the
  tune's note count fixes the draw count and a rule change elsewhere never reshuffles a chair.
- **C3. No room falls toward the lead in the chair's own direction,** his five, four, three carried on: four, three,
  two, one, the lead's own. A chair stays on its side of the lead, so its line keeps its shape against the melody across
  chords. Q2.
- **C4. A move along the ladder never changes the octave.** The chair's octave is its own middle one with the lead's
  bend shift, as A12 gives a lead. The other reading carries the octave across C and B as `stepInPalette` does, which
  would wrap.
- **C5. Parts are listed lead first,** then seconds, then thirds, in dealing order, so `tuneLeadAt` reads a lead and
  feature A's cases stand.
- **C6. The weights are 4, 3, 3, 2, 2, 2, 1** in his draft's order, folded. His "front-weighted seeded list" with no
  numbers; Gate A's mix moves them. Q1.
- **C7. A span's statements are the statements that fit,** counted as alternating already counts them: a last partial
  cycle whose statement fits counts.
- **C8. The chairs `K` are fixed at the span's first read** from the members able then, so the schedule is a function of
  the span and does not move when a member comes or goes.
- **C9. The peels are spread evenly over the span's statements,** `round(j × C / (K + 1))`. A long span grows slowly
  (his words); the opening lengthens with the span. The other reading caps the opening at two statements and spreads
  the peels over the rest. Q4.
- **C10. An unpeeled chair singing the melody as written is not lifted.** Only the lead role is; a doubled melody is
  heard as one lifted voice with doublings under it, so the arrival of harmony is a change of texture, not of level.
- **C11. In the mixed chorus both companies are exempt from the dip for the whole span,** `own` bars included, as
  duet's robots are (B12) and as A's "no pumping" asks.
- **C12. The lone part is wandering's second draw,** so B's first draw and what each bar sings are untouched.
- **C13. The chorus's company is the first castable one by the quick-first order,** the order of its first member, so
  companies take turns across spans as the order turns, and a company with a quick member out comes first. The other
  reading picks the company with the most members out. Q8.
- **C14. Too slow to open bars a company from opening a chorus; slow within the cut does not.** The intent's "the slow
  test never bars a company" was spoken of slow; B17 is his later ruling against a smeared first hearing, and a
  chorus's first hearing is its lead's.
- **C15. Mixed falls back to alternating, never to static.** The static draw already has its share; a one-company
  mixed draw singing a static chorus would double it. Q9.
- **C16. The deal is per cycle, and a role whose robot can no longer trigger is dealt again from that measure** (B8's
  rule for duet). The other reading leaves the role empty until the next cycle. Q5.
- **C17. A mixed company with no able member leaves its bar unsung** for the cycle; the other company sings its own
  bar in turn. The other reading recasts the role from another company. Q5.
- **C18. The registry keeps a chair's bar by role too,** so a robot that changes chair between spans rebuilds once and
  keeps both.
- **C19. Wandering's lone part is lifted,** as the bar's singer, since no lead sings on that bar and the tune is heard
  through it. The other reading leaves it at its natural level, as a chair. Q6.
- **C20. Light is approximated as B15 did:** the shift sim's robots through `reconcileSounding` in arrival order, four
  places; the phone listen stays deferred.

### 7.2 Open questions (answered by Crawford, 2026-12-01: "this is all fine", so every default stands)

- **Q1. The weights.** 4:3:3:2:2:2:1 puts alternating at about 24 % of later carrying spans before the fallback and
  the three choruses together at 41 %, much of which falls back to alternating when no company is out. Default: as
  written; Gate A's "heard" table is where he moves them.
- **Q2. No room.** Default: the interval falls toward the lead in the chair's own direction (C3), so a chair at the
  ladder's end doubles the lead. The other: it tries the other direction first, which gives a harmony more often but
  crosses the lead between chords.
- **Q3. The ladder.** Default: the chord's distinct notes in pitch order, within one octave (C1). The other: his
  draft's eight slots as written, not in pitch order, which his own measurement showed to be a second or a tritone a
  quarter of the time.
- **Q4. The growing schedule.** Default: peels spread evenly over the span's statements (C9), so a ten-statement span
  opens on the melody for three. The other: the opening capped at two statements, the peels spread over the rest.
- **Q5. Members leaving.** Default: a role dealt again from that measure (C16), and a mixed company gone leaves its
  bar unsung (C17). The others: the role empty until the next cycle; the bar recast from another company.
- **Q6. Wandering's lone part.** Default: lifted as the bar's singer (C19). The other: at its natural level, under
  nobody.
- **Q7. CLAUDE.md.** MELODY_SYSTEM.md's reference line to name the seven presentations and the harmony parts, wording
  shown before the commit. Default: yes.
- **Q8. Which company.** Default: the first castable by the quick-first order (C13). The other: the company with the
  most members out, which hears the fullest chorus and the same company more often.
- **Q9. Mixed's fallback.** Default: alternating (C15). The other: static with the one company out.
- **Q10. The cost bar.** 1.5 µs a step per singing part over the no-cast arm. B's duet already reads 1.25 µs a part
  and its miss of B's own bar is open ("a cheaper `tuneOnStep`", his call). Is a flagged miss acceptable again, or
  does the cheaper read come first?
