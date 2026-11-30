# Phase Spec: The World Melody, feature B (first slice) — four presentations, and slow robots kept off the first hearing

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/worldTune.test.ts src/engine/tunePresentation.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts src/utils/debugParams.test.ts`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev` (for a phone: `npx vite --host`)

**Status:** spec written 2026-11-29 from the confirmed intent
[docs/intent/world-melody-b.md](../intent/world-melody-b.md) (`interview-me`, 2026-11-29: ten questions, the restate,
"correct, write the intent file"). Roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots), the first slice of its
second feature. **Approved by Crawford, 2026-11-29, with every default of §7.2's seven questions** ("this all sounds
fine"). The plan is [docs/tasks/WORLD_MELODY_B.md](../tasks/WORLD_MELODY_B.md).

**Where the facts come from.** Everything marked **(code)** was read on 2026-11-29 on `docs/world-melody-next`
(f7da1a4f), which sits on `main` at aa2ed4b6 with feature A merged (PR #662). Feature A's spec,
[WORLD_MELODY.md](WORLD_MELODY.md), is the record of what this stands on, its §1.18 and §8 above all. No number in
this spec is measured yet: §5.3 lists the runs, and Gate A reads them.

**Whose is what.** The intent is Crawford's. Where this spec fills a gap, the line carries an assumption number
(**B1** to **B16**, §7.1, and B17, his own at Gate B), each Claude's until he rules on it. §7.2's questions are his to answer before the plan.

---

## 0. Scope check

One capability: a carrying span presents the tune in one of four ways, and the casting keeps slow robots off a
span's first hearing. The four presentations share one draw, one cast and one dip, and the slow rule only means
something inside a cast, so they are not split. No capability map. The build is staged and gated (§5.4): the pure
presentation reads and their numbers first, then the engine and the ear.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **The tune is two bars.** `worldTune(worldKey)` (`src/engine/worldTune.ts`) is a seeded two-bar line of places in
  `commonNotes()`. `singersTune(tune, palette, singer)` gives it as one list of `MelodyEvent`s a bar, `[bar 0, bar 1]`.
  A note sits in the bar it starts in and keeps its whole length, so a note of bar 0 can sound on into bar 1's time.
  A slow singer's tied note sounds to the end of the last note tied into it (`sungNotes`), never past the end of bar
  1 (feature A's A3).
- **Spans, carrying, the order.** `tuneSpanAt` cuts the fleet's journey into spans; `tunePlaceAt` says whether a
  measure's span carries the tune (span 0 whenever the dial is above 0; a later span on its roll under the dial),
  counts the carrying spans before it (`carried`), and gives the cycle: four bars from the span's start, `bar` 0 and
  1 then two nulls, with no statement started that would not finish inside the span. `clear` is true on the tune
  bars of a carrying span's first cycle when the span before did not carry. `tuneOrder` lists the robots, freelancers
  first, each list turned by `carried` (`src/engine/tunePresentation.ts`).
- **One lead.** `leadIn` / `tuneLeadAt` (`src/engine/AudioEngine.ts`) chooses the first robot of `tuneOrder` that
  `canSing` (off the Click Track, no station fade, not leaving on one of the statement's two measures,
  `mayRobotTrigger`), at a cycle's first measure, and keeps it for the cycle while `stillLeads`. Answers are kept
  eight measures deep and leads three cycles deep, for one world key at one dial value. The result is a `TuneLead
  { robotId, bar, clear }` (`src/engine/audioEngine/melodyRegistry.ts`).
- **The registry's switch.** `entriesForStep` is handed `MeasureTune { lead, palette }`. For the lead on a tune bar
  `entriesOnStep` gives `tuneOnStep`'s entries (that bar of `singersTune`, at the lead's own floor from
  `robotJourney`), kept per bar, chord, octave range, floor and world key. Everyone else, and the lead on its own
  bars, gets what it gets with the dial at 0.
- **One robot exempt from the dip.** `tuneDip { measure, leadId, gain }` is taken once a measure by `takeTuneDip`, on
  the first step of the measure that fires; `busGainTarget` multiplies every robot but `leadId` by the deeper of the
  Highlight dip and `gain` (`TUNE_DIP_GAIN`, −4 dB, or `TUNE_CLEAR_GAIN`, −12 dB). A voice whose target moves ramps
  over `TUNE_DIP_RAMP_SECONDS` (0.5) from the tick's time; one whose target has not moved gets no write.
- **The listening switch.** `readTuneSwitch(search, dev)` (`src/utils/debugParams.ts`) reads `?tune=always` and
  `?lead=<n>` on the dev server only; `isTuneAlways()` and `getLeadOverride()` hand them to the engine.
- **The Light tier.** The sounding set is `reconcileSounding(previous, eligible, ranks, max)`
  (`src/utils/audioBudget.ts`), a pure function: first come, first served by arrival order, Solo and Highlight
  ranked first (`src/systems/audioBudgetSystem.ts`). Four robots at Light.
- **A robot's floor** is `robotJourney(robot, worldKey, bpmTop).floor`: `developmentFloor` of its stored attack at
  the top of the bpm band (`src/engine/melodyJourney.ts`).

### 1.2 The shape of it

1. **The tune is two one-bar melodies:** the **primary** (bar 0 of `singersTune`) and the **secondary** (bar 1)
   (**B1**). Nothing about the tune changes.
2. **A carrying span draws a presentation** from a front-weighted list of four (§1.3). Span 0 is always alternating.
3. **Each presentation says, bar by bar, what its parts sing** (§1.4): a pure read of the world key, the span and the
   measure.
4. **The engine casts robots to the parts** (§1.5): quick robots first for a span's first hearing, and alternating
   when the drawn presentation cannot be cast at the span's start.
5. **The registry plays each robot's part** (§1.6), and **the dip exempts every robot with a part** (§1.7).

Steps 2 and 3 are pure. Step 4 reads who can sing now, as A's lead does, and keeps memos of its reads, never a
running count.

### 1.3 How a span picks one

- **The list, front-weighted** (his draft's "front-weighted seeded list"): alternating, duet, wandering, sparse, in
  that order, at weights `TUNE_PRESENTATION_WEIGHTS` = 4, 3, 2, 1 (**B3**). So about 40 %, 30 %, 20 % and 10 % of
  later carrying spans.
- **The draw.** The first draw of `` alea(`${worldKey}:tune:presentation:${index}`) ``, for span `index`, against the
  weights' running sums. A span's draw does not depend on the dial or on whether the span carries.
- **Span 0 is alternating,** whatever its draw, so a world opens on its plainest statement.
- **The trip's side, depth and length do not weight it.**
- **Which spans carry the tune is as today** (feature A §1.10, §1.18).

### 1.4 The four presentations, bar by bar

Every presentation is counted in bars from the span's first measure (`barOfSpan` = measure − span start), never in
chords. A presentation has one or two **parts**. On a bar, a part sings the primary (0), the secondary (1), its own
melody (`own`), nothing (`rest`), or has no part at all (no singer on that bar). Each presentation also has a
**cycle**: the bars a cast holds for (§1.5).

| Presentation | Cycle | The first part | The second part |
|---|---|---|---|
| **Alternating** | 4 bars (today's) | bar 0 of the cycle: 0; bar 1: 1; bars 2 and 3: `own`. A statement that would not finish inside the span is not started: those bars are `own`. | none |
| **Duet** | 2 bars | 0 on every bar | `rest` on a cycle's first bar, 1 on its second. A cycle cut short by the span's end has its first bar only. |
| **Wandering** | 1 bar | bar 0 of the span: 0. Every later bar: 0 on a roll under `TUNE_WANDER_PRIMARY_ODDS` (2/3), else 1. | none |
| **Sparse** | 1 bar | the span's first bar: 0; its last bar: 1; every bar between: no part. A span of one bar: 0 only. | none |

- **Wandering's roll** is the first draw of `` alea(`${worldKey}:tune:wander:${index}:${barOfSpan}`) ``, for bars 1
  on. Its 33 % harmony is feature C's.
- **Duet's overlap** (Crawford: "overlapping"): on a cycle's second bar the secondary sounds over the primary. The two
  bars were drawn as one line and may clash on some chords; §5.3 counts how often, and Gate B hears it.
- **Neither of duet's robots plays its own melody in the span.** The second part rests on the bars it does not sing.
- **Sparse's middle bars have no part,** so no dip (§1.7): everyone plays their own melody at their own level.

### 1.5 The cast

**Quick and slow** (per world, Crawford). A robot is **slow** in a world when its floor is longer than the tune's
shortest note: `floor > min(note.sixteenths)` over both bars, which is exactly when `sungNotes` ties a note away
(**B5**). A new pure read, `tiesAway(tune, floor)`, in `worldTune.ts`. A world whose tune has no sixteenths lets a
floor-2 robot be quick.

**Two rankings** (**B6**), both from `tuneOrder` (freelancers first, turned by `carried`, as today):

- **The quick-first order:** the order split three ways, each keeping its place among its own: quick robots, then
  slow robots within the cut, then robots **too slow to open a span**, whose floor ties away more than
  `TUNE_OPENER_TIED_AWAY_MAX` (half) of the tune's notes (`tiedAwayShare`). It casts every **first hearing**:
  alternating's lead, duet's first part, wandering's bar 0, and both of sparse's edges. So a slow robot gives a first
  hearing only when no quick robot can sing (the intent's rule), the least smeared first.
- **A span only too-slow robots can open carries no tune** (**B17**, Gate B, 2026-11-30): when every robot that can
  sing the span's opening part at its first measure is too slow to open it, the span is decided as no tune, kept for
  the whole span: no part, no dip. The listening switch's `?lead=` robot opens it however slow. With nobody able at
  all, nothing is decided and the next measure asks again, as feature A does. This turns back Gate A's "Let slow
  robots lead too" for the slowest robots only: Crawford heard a slow first hearing as "too smeared", and picked the
  cut from the census in the plan's Results (about 8 % of spans silenced with every robot out, 15 % at Light).
- **The order as it is:** duet's second part and wandering's bars after the first. A slow robot may take these,
  since the primary has been heard whole before them.

**Who can sing a part** is `canSing` as today, with the part's length in place of the statement's two measures
(**B13**): alternating's statement is 2 bars, duet's cycle 2, wandering's and sparse's bar 1. The exit test reads
those bars.

**Per presentation:**

- **Alternating:** the lead is the first of the quick-first order that can sing, chosen at a cycle's first measure
  and kept for it while it `stillLeads`, as today (A19). With every robot quick, that is today's lead.
- **Duet:** at each cycle's first measure, the first part is the first of the quick-first order that can sing; the
  second part is the first of the order that can sing and is of **another group** (**B7**): a different `companyId`,
  a freelancer being a group of its own. Each is kept for the cycle while it `stillLeads`; one that cannot is
  replaced from that measure by the same rule (**B8**). With no second part, the first part sings alone.
- **Wandering:** a **rotation** (**B9**). On a bar, the robots that can sing, in the order, with bar 0's singer (the
  first of the quick-first order that can sing) moved to the front, make the bar's list; bar *k* is sung by the list's
  robot `k mod length`. So with the same robots out every robot sings once before any sings twice, and the read is
  pure: the same world with the same robots out gives the same singer at the same bar. Two bars in a row by one robot
  only when who can sing changes between them.
- **Sparse:** the first bar's singer is the first of the quick-first order that can sing. The last bar's is the first
  of the quick-first order that can sing and is not the first bar's singer as the engine kept it; with nobody else,
  the first bar's singer again (**B10**).

**The fallback** (the intent). When a span is first read, the engine checks whether the drawn presentation can be
cast at that measure: duet needs both parts; wandering needs two robots that can sing; alternating and sparse need
one. If not, the span is alternating. The answer is kept for the span, so a robot leaving later does not change the
presentation mid-span (**B4**). With nobody able to sing at all there is no singer, as today, and the next measure
asks again.

**The memo.** The span's presentation after the fallback, and each part's robot per cycle, are kept as A's leads
are: for one world key at one dial value, a few spans and cycles deep, rebuilt from the measure when not kept.
`killAll` drops them. A jump into the middle of a span decides the fallback at the first measure read.

### 1.6 The registry plays the parts

`TuneLead` gives way to a measure's **cast**: the robots with a part on this measure and what each sings (§4).
`entriesForStep` is handed `{ parts, palette }`:

- a robot singing 0 or 1 gets `tuneOnStep`'s entries for that bar of the tune, on this chord, at its own floor and
  register, as A's lead does;
- a robot on `rest` gets nothing on the step;
- a robot on `own`, and every robot without a part, gets what it gets today.

Two robots can sing at once (duet's second bars), each its own version: its own register and its own floor.

**A note that crosses its bar rings** (**B2**), as Crawford ruled for A ("let the hanging note ring"): it sounds to
its written end unless the singer's next note takes the voice. So nothing in `singersTune` changes. What follows:

- **Duet's second bars play the tune as written across two voices:** the first part's primary note that crosses the
  bar line rings into the bar on which the second part sings the secondary, which is how the two bars were drawn.
  On a duet's first bars, a primary note crossing the bar line is cut by the primary's own next note, or rings on
  through a rest at the primary's start.
- **A secondary sung alone** (wandering, sparse's last bar) opens on silence where bar 0's crossing note would have
  sounded. In wandering after a primary, the previous singer's note is still ringing there, under the dip.

### 1.7 The dip, and the statement in the clear

- **The dip exempts every robot with a part on the measure** (`own` and `rest` included), so `tuneDip.leadId`
  becomes a set (**B12**). Alternating's lead is exempt on its own bars, as today; duet's two robots for the whole
  span; wandering's one robot a bar; sparse's one robot on its two bars.
- **No part, no dip:** sparse's middle bars sit at everyone's own level, so a sparse span dips on its first bar, comes
  up for the bars between and dips again for its last.
- **The ramps are today's:** half a second from the bar line, written only where a target moves. In wandering each
  bar's change ramps two voices: the new singer comes up and the last one goes down, so the new singer's first note
  starts under its ramp (**B12**, for Gate B's ear).
- **In the clear** (Claude's guess in the restate, confirmed with it; **B11**): in a carrying span that follows a span
  without the tune, the others sit at the clear level on the span's first `TUNE_BARS` bars on which a robot sings 0
  or 1, whichever the presentation. So alternating's first statement, duet's first two bars, wandering's first two
  bars, and sparse's first bar (both bars for a sparse span two bars long). Under `?tune=always`, nothing is in the
  clear, as today.
- **With a Highlight on,** the deeper of the two dips, as today.

### 1.8 The listening switch

`?tune=` takes a presentation's name as well as `always` (**B14**): `?tune=duet`, `?tune=wandering`, `?tune=sparse`,
`?tune=alternating`. A named presentation is `always` with every span, span 0 included, drawing that presentation;
the cast and its fallback are as §1.5. `?lead=<n>` puts the roster's *n*-th robot first in both rankings. Read on the
dev server only, as today. Nothing stored, saved or linked; no control, no content string.

### 1.9 What does not change

The tune and `singersTune`; the spans, which spans carry, `carried` and the order's draw; the dial, its band, seed,
copy, save and link; the dip's depths and its ramp; the chord table; the journey, the lifecycle and the shift plan;
the note cloud, which draws what a robot plays; Solo, Mute, Highlight and the Audio Load budget. No audio node is
added, no field on a robot, nothing saved or linked.

---

## 2. Target File Structure

```text
src/engine/
├── worldTune.ts                    # + tiesAway(tune, floor) (§1.5)
├── worldTune.test.ts
├── tunePresentation.ts             # + the presentation draw (§1.3), barOfSpan and afterSilence on TunePlace,
│                                   #   tunePartsAt: what each part sings on a measure under a presentation (§1.4)
├── tunePresentation.test.ts
├── audioEngine/melodyRegistry.ts   # TuneLead -> the cast's parts; 0 / 1 / own / rest (§1.6)
├── audioEngine/melodyRegistry.test.ts
├── AudioEngine.ts                  # the cast: rankings, fallback, per-presentation casting, the memo (§1.5);
│                                   #   tuneDip's exempt set (§1.7); killAll
└── AudioEngine.test.ts             # (or a new AudioEngine.tune.test.ts: see §7.2 Q7)
src/constants/index.ts              # TUNE_PRESENTATION_WEIGHTS, TUNE_WANDER_PRIMARY_ODDS
src/utils/debugParams.ts            # ?tune=<presentation> (§1.8)
src/utils/debugParams.test.ts

docs/MELODY_SYSTEM.md               # the world tune section: the presentations, the cast, slow robots
docs/AUDIO_SYSTEM.md                # busGainTarget's tune factor: an exempt set
docs/PROCEDURAL_GENERATION.md       # the ':tune:presentation:' and ':tune:wander:' streams
docs/todo/roadmap.md                # entry 95
docs/ideas/world-melody.md          # feature B's status
docs/specs/WORLD_MELODY_B.md        # an "As built" section
docs/tasks/WORLD_MELODY_B.md        # the plan, from TASK_TEMPLATE.md, once this is approved
CLAUDE.md                           # MELODY_SYSTEM.md's reference line names the presentations (ask first, Q6)
```

`harmonySystem.ts`, `melodyJourney.ts`, `melodyDevelopment.ts`, the dial's files, `shiftPlan.ts`,
`audioBudgetSystem.ts` and the note cloud are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (docs, a
  comment) gets no test and names its proof.
- `tunePresentation.ts` and `worldTune.ts` stay pure: no store, no clock, no Tone.
- Every draw is seeded from the world's key through `alea`, one stream per decision, one draw per read.
- Everything counted in bars from the span's start on the one music clock; the tune's notes go through `stepNotes`
  and `scheduleNote` with `MIN_LEAD`.
- With the dial at 0 the engine's notes and bus targets are today's, step for step.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any change to the tune, `singersTune`, the dial or the spans.
- A fifth presentation, a harmony, or anything of feature C.
- A control, readout or content string; a field on a robot; anything saved or linked.
- The wording of CLAUDE.md's lines.
- Any change to the robot lifecycle (open later, his word, not this slice).

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this.
- A Tone node, a synth or a timeline for the tune.
- A running count of who has sung, or state a jump to a measure could not rebuild (wandering is a rotation for this
  reason, B9).
- An assumption that a chord holds two bars.
- A write to a robot's settings or the lifecycle from the cast.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```typescript
// src/engine/tunePresentation.ts

/** The four ways a carrying span presents the tune, in the draw's front-weighted order (spec B §1.3). */
export type TunePresentation = 'alternating' | 'duet' | 'wandering' | 'sparse';
export const TUNE_PRESENTATIONS: readonly TunePresentation[] = ['alternating', 'duet', 'wandering', 'sparse'];

/** What a part sings on a bar (spec B §1.4): the primary (bar 0 of the tune), the secondary (bar 1), its own melody,
 *  or nothing. */
export type TuneSings = 0 | 1 | 'own' | 'rest';

export interface TunePlace {
  span: TuneSpan;
  carried: number;
  cycleStart: number;     // alternating's, as today
  bar: number | null;     // alternating's, as today
  clear: boolean;         // alternating's, as today
  /** The span's drawn presentation, before the engine's fallback: alternating for span 0 (spec B §1.3). */
  presentation: TunePresentation;
  /** The measure's bar counted from the span's first. */
  barOfSpan: number;
  /** The span follows one without the tune (and the listening switch is off): what puts its first bars in the clear. */
  afterSilence: boolean;
}

/** On `place`'s measure under `presentation`: what each part sings (null = no part on this bar), and the first
 *  measure of the part's cycle, where a cast is chosen (spec B §1.4). Pure. */
export interface TuneParts {
  first: { sings: TuneSings; cycleStart: number } | null;
  second: { sings: TuneSings; cycleStart: number } | null;
}
export function tunePartsAt(worldKey: string, place: TunePlace, presentation: TunePresentation): TuneParts;

// src/engine/worldTune.ts
/** Does a singer of `floor` tie a note of `tune` away? (spec B §1.5): floor > the tune's shortest note. Pure. */
export function tiesAway(tune: WorldTune, floor: number): boolean;

// src/engine/audioEngine/melodyRegistry.ts
/** One robot's part in a measure (spec B §1.6). */
export interface TunePart {
  robotId: string;
  sings: TuneSings;
}
/** A measure's cast: who has a part and whether the others sit at the clear level (spec B §1.5, §1.7). Replaces
 *  TuneLead. */
export interface MeasureCast {
  presentation: TunePresentation;
  parts: readonly TunePart[];
  clear: boolean;
}
/** What entriesForStep is handed for a measure with a cast. */
export interface MeasureTune {
  parts: readonly TunePart[];
  palette: readonly string[];
}
```

```typescript
// src/constants/index.ts, beside the TUNE_* constants
export const TUNE_PRESENTATION_WEIGHTS = [4, 3, 2, 1] as const; // alternating, duet, wandering, sparse (B3)
export const TUNE_WANDER_PRIMARY_ODDS = 2 / 3;                  // Crawford's draft: 33 % secondary
```

| Stream | Draws |
|---|---|
| `` `${worldKey}:tune:presentation:${index}` `` | span `index`'s presentation |
| `` `${worldKey}:tune:wander:${index}:${barOfSpan}` `` | whether a wandering bar after the first sings the primary |

- `tuneLeadAt(measure)` becomes `tuneCastAt(measure): MeasureCast | null` beside it; the engine's memos follow A's
  (`keepNewest`, one world key at one dial value).
- `busGainTarget`'s tune factor reads `tuneDip.exempt` (a `ReadonlySet<string>`) in place of `leadId`.
- "Primary" and "secondary" in docs and comments; 0 and 1 in data, as bar indices of the tune.
- Each new function's doc comment names this spec's section.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`worldTune.test.ts`** — `tiesAway`: false at floor 1; false at a floor equal to the shortest note; true one past
it; agrees with `singersTune` dropping a note, over the 121 sim worlds' tunes and floors 1 to 7 (in
`worldTune.worlds.test.ts`). Mutant: `>=` for `>`.

**`tunePresentation.test.ts`** — the draw: span 0 alternating at every key; the same span the same presentation
whichever measure is asked first; each presentation's share over many keys near 4:3:2:1; a span's draw the same at
every dial. `barOfSpan` and `afterSilence` on span 0, on a carrying span after one that did not carry, and under
`always`. `tunePartsAt`, one table a presentation: alternating as today's `bar`; duet 0 every bar and `rest`/1 by
cycle, a span of odd length ending on 0 alone; wandering 0 on bar 0, the roll's share near 2/3 over many keys, the
same bar the same melody; sparse 0 first, 1 last, null between, a one-bar span 0 only. Mutants: the weights' sums off
by one; duet's `rest` and 1 swapped; sparse's last bar read as `end`.

**`audioEngine/melodyRegistry.test.ts`** — a part on 0 and a part on 1 each get that bar's tune entries at their own
floor and register, on the same step; a part on `rest` gets nothing; a part on `own`, and a robot without one, gets
today's entries; no cast, every robot today's. Mutant: `rest` read as `own`.

**`AudioEngine.test.ts`** (or its own file, Q7) — the rankings: a quick robot later in the order leads alternating
over a slow one earlier; with no quick robot the first slow one within the cut leads, ahead of too-slow robots earlier
in the order; a span only too-slow robots can open has no cast on any measure, unless `?lead=` names one, and is not
reopened by a quick robot that comes out mid-span (B17); duet's second part may be slow and is never of
the first part's group, a freelancer counting as its own; wandering's bar 0 quick, later bars rotating so every robot
sings once before any twice, the same singers on a second read of the same bars; sparse's two edges different quick
robots, the same one when it is the only robot. The fallback: duet with one group out, and wandering with one robot
out, are alternating for the whole span, even when a second robot comes out mid-span; decided at the first measure
read. A duet part that cannot trigger replaced from that measure; the first part singing alone with no second. The
dip: every robot with a part exempt (duet's resting second part included); sparse's middle bars at full level; the
clear level on the span's first two tune bars after a silent span, sparse's first bar only; one ramp a change; nothing
after `killAll`. With the dial at 0, notes and targets today's. Mutants: the quick-first order not applied; the
fallback re-read each measure; the exempt set holding one robot; clear on every presentation's whole first cycle.

**`src/utils/debugParams.test.ts`** — `?tune=duet` and the other three names read as always-with-that-presentation;
`?tune=always` as today; an unknown name as off; nothing outside dev.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

Over the 121 sim worlds, into the plan's Results, throwaway scripts as feature A's were:

- **Slow robots.** For each world, how many of its twelve robots are slow by §1.5's test; across the worlds, the
  share, beside A's floor counts.
- **Casting at a span's start,** from the shift sim at 60 BPM, at the Full tier (docking only) and at Light (the
  shift sim's robots out put through `reconcileSounding` in arrival order, four places; **B15**): for each later
  carrying span, which presentation was drawn, whether it could be cast, and what it fell back to; the mix of
  presentations heard; how often no quick robot is out at a first hearing.
- **Duet's clash.** For each world, on each of the twelve chords, the share of the secondary's sounding sixteenths on
  which the primary sounds a pitch class one or two semitones away (quick singers, floor 1).
- **The secondary alone.** How many worlds' secondaries open on silence because bar 0's note crosses the bar line,
  and for how many sixteenths.
- **Cost.** `entriesForStep`'s time a step with twelve robots on a duet's second bar, beside A's 0.61 µs.

### 5.4 Gates (stop)

- **Gate A, the numbers.** After the pure reads (§1.3, §1.4, `tiesAway`) and §5.3's runs, before the engine casts
  anything. Crawford reads the tables and keeps or moves the weights, the wandering odds and §7.1's rules. Nothing is
  heard yet.
- **Gate B, his ear.** On the wired build, with `?tune=<presentation>`, on desktop and on a phone, in at least the
  three feature-A listening worlds (`?seed=Kryndara&x=0&y=-40`, `?seed=Pelagos&x=0&y=80`,
  `?seed=Halcyon+Drift&x=0&y=0`), each presentation in each. He judges: is the tune still one he would know again in
  each; duet's overlap and its clashes; wandering's hand-offs and the ramp on each new singer; sparse's edges; whether
  a slow robot is heard giving a first hearing; the mix of presentations without the switch. What he moves is
  recorded in "As built".

### 5.5 Success criteria

First cuts; Gate A may move any of them.

- The same world at the same measure with the same robots out gives the same presentation, parts and singers (tests).
- Span 0 is alternating; a later span's presentation is its draw unless it could not be cast at its first read, and
  then alternating for the whole span (tests).
- A slow robot gives a span's first hearing only when no quick robot can sing, and never one too slow to open it: a
  span only such robots can open carries no tune (B17; tests).
- Duet's two robots are of different groups, and neither plays its own melody in the span (tests).
- Wandering: no robot sings twice before every robot that can sing has sung once, with the same robots out (a test).
- Every robot with a part is exempt from the dip; sparse dips on its two bars only (tests).
- With the dial at 0 the engine's notes and bus targets are today's (a test).
- `entriesForStep` costs no more than 2 µs a step over A's at a dial of 100.
- Gate A's tables in the plan's Results; Gate B passed with his answers recorded; §2's docs updated.

---

## 6. Git & Workflow Context

- The intent and this spec are on `docs/world-melody-next`, from `main` (aa2ed4b6). Unpushed; Crawford opens and
  merges the PR.
- The build branch is `feature/world-melody-b`, from `main` once these docs are on it.
- The plan is `docs/tasks/WORLD_MELODY_B.md`, written from `docs/tasks/TASK_TEMPLATE.md` on his approval, roughly:
  `tiesAway`; the draw and `TunePlace`'s new fields; `tunePartsAt`; §5.3's runs and Gate A; the registry's parts;
  the engine's cast, presentation by presentation, then the fallback; the dip's set; the switch and Gate B; the docs.
- One commit per task, message in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (what this spec filled in; each is Claude's, not Crawford's)

- **B1. The primary is bar 0 of the tune and the secondary bar 1,** played as `singersTune` gives them. The tune
  stays one two-bar line; "two one-bar melodies" is how presentations call on it.
- **B2. A note that crosses its bar rings,** carrying his ruling for A to every presentation. The other reading cuts
  a note at its bar's end whenever a melody is sung by itself; Q5.
- **B3. Weights 4, 3, 2, 1** in his draft's order. "Front-weighted" with no numbers; Q1.
- **B4. The fallback is decided at the first measure of the span the engine reads,** normally its first, and kept
  for the span. Alternating and sparse need one robot that can sing, duet both its parts, wandering two robots.
- **B5. Slow is `floor > the tune's shortest note`, over both bars,** the floor being the journey's
  (`robotJourney`), so a robot that ties away only a note of the secondary is slow too.
- **B6. Quick first is a reordering of `tuneOrder`:** quick robots in their order, then slow ones in theirs. It
  casts every first hearing, and alternating's lead on every cycle, so one voice keeps a span as today. Duet's second
  part and wandering's later bars use the order as it is, slow robots in their places; Q4.
- **B7. Another group is a different `companyId`; each freelancer is a group of its own,** so two freelancers may
  duet; Q3.
- **B8. Duet casts per two-bar cycle,** both parts at a cycle's first bar and kept for it, as A's lead is per
  four-bar cycle (A19); a part that cannot trigger is replaced from that measure, and a duet whose second part cannot
  be replaced goes on with its first part alone.
- **B9. Wandering is a rotation, not a tally.** The intent's "the robot that has sung least so far in this span" needs
  to know who sang each earlier bar, which depends on who was out then, so it is a running count; feature A's
  boundaries forbid one. A rotation over the robots that can sing gives the same singers while the same robots are
  out, and is rebuilt from the measure. Q2.
- **B10. Sparse's last bar goes to the same robot as its first** when no other can sing, so a span with one robot out
  still has its two edges.
- **B11. In the clear** covers the span's first two bars on which a robot sings the tune, whatever the presentation.
- **B12. The dip exempts every robot with a part,** including duet's second part on its rests and alternating's lead
  on its own bars (no ramp up and down within a span); wandering's per-bar hand-off ramps two voices at the bar line
  with today's half second, and the new singer's first note starts under it.
- **B13. `canSing` takes the part's length:** the exit test covers 2 bars for alternating and duet, 1 for wandering
  and sparse.
- **B14. The listening switch extends `?tune=`** with the four names, span 0 included. Q6.
- **B15. Light is approximated** by the shift sim's robots put through `reconcileSounding` in arrival order. Feature A
  ran no Light sim (its A25); this stands in until Gate B's phone listen.
- **B16. The order still turns by carrying spans,** so a different robot leads each carrying span as in feature A.
- **B17. A span only too-slow robots can open carries no tune** (Gate B, Crawford, 2026-11-30; §1.5). His, not
  Claude's: he heard a slow first hearing as "too smeared" and picked the cut, half the tune's notes tied away, from
  the census (0 % silenced 39.3 % of spans with every robot out; 25 %, 24.8 %; 50 %, 7.9 %; 75 %, 2.3 %).

### 7.2 Open questions (answered by Crawford, 2026-11-29: "this all sounds fine", so every default stands)

- **Q1. The weights.** 4:3:2:1 gives alternating about 40 % of later carrying spans and sparse 10 %, before the
  fallback moves some to alternating. Default: as written; Gate A's mix is where he moves them.
- **Q2. Wandering's "least sung".** As a rotation (B9) it is pure, and every robot sings once before any twice while
  the same robots are out. A robot that comes out mid-span takes its place in the rotation, not the front of it. The
  literal reading (a tally from the span's start) is a running count. Default: the rotation.
- **Q3. May two freelancers duet?** Default: yes, each freelancer is its own group (B7). No: duet needs a company robot
  and a freelancer, or robots of two companies, and falls back more often.
- **Q4. Do duet's second part and wandering's later bars prefer quick robots too?** Default: no, the order as it is
  (B6), as the intent allows a slow robot there. Yes: slow robots sing them only when no quick robot can.
- **Q5. A note crossing its bar.** Default: it rings (B2), so duet's second bars play the tune as it was drawn and a
  secondary sung alone may open on silence (§5.3 counts how often). The other reading cuts every note at its bar's
  end when a melody is sung alone, which changes `singersTune`'s output for those parts.
- **Q6. The listening switch, and CLAUDE.md.** `?tune=<presentation>` on the dev server (B14), and MELODY_SYSTEM.md's
  reference line in CLAUDE.md naming the four presentations, wording shown before the commit. Default: both.
- **Q7. Where the engine's new tests go.** `AudioEngine.test.ts` is past 500 kB and he plans a re-org ("Leave it").
  Default: a new `src/engine/AudioEngine.tune.test.ts` for this slice's cast and dip tests, leaving A's where they
  are. The other: add to the big file as A did.

---

## 8. As built (2026-11-30)

Built on `feature/world-melody-b`, one commit a task, Tasks 1 to 22. The plan's Results hold every run, every mutant
and every check; this section is the summary. The docs describe the presentations and the cast as they are now:
[MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-cast-tunecastatmeasure-in-audioenginets),
[AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#note-resolution-pipeline) and
[PROCEDURAL_GENERATION.md](../PROCEDURAL_GENERATION.md).

### 8.1 The constants as shipped

In `src/constants/index.ts`: `TUNE_PRESENTATION_WEIGHTS = [4, 3, 2, 1]`, `TUNE_WANDER_PRIMARY_ODDS = 2 / 3`, and,
from Gate B, `TUNE_OPENER_TIED_AWAY_MAX = 0.5`. In `src/engine/audioEngine/headroom.ts`, outside the plan (§8.4):
`TUNE_LIFT_REFERENCE = 1.8`, `TUNE_LIFT_MAX_DB = 12` and its gain. In `AudioEngine.ts`: `TUNE_SPANS_KEPT = 3`
beside feature A's `TUNE_MEASURES_KEPT` (8) and `TUNE_CYCLES_KEPT` (3). The dip's levels are feature A's, unmoved.

### 8.2 What each gate moved

- **Gate A** (2026-11-29): built past on his "don't wait for me for checkpoints or gates", then read: "i looked
  through stuff, so far we're good to go i think". Nothing moved; the weights, the wander odds and B1–B16 stand.
- **His first listen** (2026-11-30, not a gate): "its still very hard to tell what the melody is, even on wandering."
  It led to the singer lift and the red ring (§8.4), and backlog 96.
- **Gate B** (2026-11-30, desktop): the tune is one he would know again in all four presentations; duet ("good as
  is", the clash included), wandering ("smooth, no dip heard") and sparse ("works well") stand. A slow robot's first
  hearing is "too smeared": **B17**, a span only robots too slow to open it can sing carries no tune, the cut his pick
  from a census (Task 19). The mix of the four without the switch is not yet judged ("not listened long enough"), so
  the weights stand and the question stays open. The phone listen is deferred on his word.

### 8.3 §5.5, criterion by criterion

- [x] **The same world at the same measure with the same robots out gives the same presentation, parts and singers.**
  `tunePresentation.test.ts` (the draw, the parts), `AudioEngine.tune.test.ts` (each presentation's describe;
  wandering's rotation the same whichever bar is read first).
- [x] **Span 0 is alternating; a later span is its draw, or alternating for the whole span when it could not be cast
  at its first read.** `tunePresentation.test.ts`; `AudioEngine.tune.test.ts`, Tasks 10, 12–14 (the fallback kept
  though a robot comes out mid-span).
- [x] **A slow robot gives a span's first hearing only when no quick robot can sing, and never one too slow to open
  it.** `AudioEngine.tune.test.ts`, Task 11 and Task 19's describes (with `worldTune.test.ts`'s `tiedAwayShare`).
- [x] **Duet's two robots are of different groups, and neither plays its own melody in the span.**
  `AudioEngine.tune.test.ts`, Task 12.
- [x] **Wandering: no robot sings twice before every robot that can sing has sung once.** `AudioEngine.tune.test.ts`,
  Task 13.
- [x] **Every robot with a part is exempt from the dip; sparse dips on its two bars only.** `tuneDipOf`'s cases and
  Task 14's sparse dip case.
- [x] **With the dial at 0 the engine's notes and bus targets are today's.** `AudioEngine.tune.test.ts` ("with the
  dial at 0 has no cast and no dip") and feature A's dial-0 cases in `AudioEngine.test.ts`.
- [ ] **`entriesForStep` costs no more than 2 µs a step over A's at a dial of 100.** Wandering 1.28 µs over, met.
  **Duet's second bar 2.50 µs over, a flagged miss** (Task 15): it asks `tuneOnStep` for two robots. Left to Crawford
  (plan, Open Question 4).
- [x] **Gate A's tables in the plan's Results; Gate B passed with his answers recorded; §2's docs updated.** Tasks 7,
  18 and 19's Results; MELODY_SYSTEM.md, AUDIO_SYSTEM.md, PROCEDURAL_GENERATION.md (Tasks 20, 21); CLAUDE.md's line
  at his word (Task 22).

### 8.4 Where the build left the spec

- **B17** (§1.5, §7.1) is Gate B's rule, not in the spec as approved. Its first cut (any tied-away note) was
  measured to silence 39.3 % of spans and not committed; the shipped cut is half the tune's notes. With nobody able
  to open a span at all, nothing is decided and the next measure asks again, as feature A did.
- **The quick-first order splits three ways** (quick, slow within the cut, too slow), not B6's two.
- **The singer lift** (outside the plan, Crawford's ask after his first listen). A singing robot's bus is raised by
  `tuneLift`: `TUNE_LIFT_REFERENCE` over its layer-gain sum times its attack's reach on its sung notes, capped at
  +12 dB, lost under a Highlight dip. It is `busGainTarget`'s fifth factor, beside the dip §1.7 describes. A flat
  ×1.4 velocity lift came first and was reverted (velocity is clamped at 1). Register, waveform and filter are not
  counted: backlog 96.
- **The red ring on the singer** (outside the plan, Crawford's listening aid). It is `tuneSingerEvents` (fed by
  `takeTuneDip`, audio to visual only) and `useTuneSingerRing` on a world-only `.gem__tune-ring`, faded on a
  `'world'` timeline. It is not one of the Visual Mapping guardrail's three overlays, so at his word ("Dev-server
  only", 2026-11-30) it draws on the dev server alone (`isTuneRingEnabled`, `DEV_TUNING`): a built app shows none and
  the guardrail stands as written.
- **Small ones, recorded at Checkpoint A:** `tiesAway` is false for a tune of one note or none; the draw is two
  exports (`presentationOfDraw`, `spanPresentation`); duet's "cycle cut short" never fires under today's two-measure
  chords; wandering's roll builds an `alea` each read.
- **Not done:** the phone listen (deferred by him), the mix question (Q6 at Gate B), and duet's step cost (above).
