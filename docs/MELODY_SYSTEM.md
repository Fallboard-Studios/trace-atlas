# Melody Generation Specification

Source of truth: [`src/engine/melodyGenerator.ts`](../src/engine/melodyGenerator.ts).

Melody generation creates procedurally generated musical patterns for each robot at spawn time, producing immutable `MelodyEvent[]` values whose note choices are index-based and later resolved by the harmony palette at playback time.

That melody is the robot's **home melody**, the melody as written. What the robot plays in a given measure is the home
melody at its group's fullness in the section playing, busier or calmer, worked out when the note plays and never stored
([Fullness](#fullness-roadmap-100)).

## Core Principles

1. **Generated at spawn, developed per measure**: the home melody is generated once per robot (again on a composition edit, below) and registered with AudioEngine; the engine develops it for each measure from its group's fullness on that bar and writes nothing back.
2. **Index-based**: each event stores a `noteIndex` (0–7), not a literal pitch string.
3. **16-subdivision grid**: onset positions are chosen across a one-measure grid of 16 subdivisions.
4. **Motif-based density**: rhythmic structure comes from a motif repetition algorithm rather than a simple random step picker.
5. **Optional variance**: the generator can bias note choices in a controlled way via the Note Variance toggle.

## Data Structure

```typescript
// Declared once, in types/Robot.ts — this is also the type of Robot.melody.
interface MelodyEvent {
  id: string;
  startStep: number; // 1..16 (1-indexed slot in the 16-step grid)
  length: NoteDuration; // full union is '32n'|'16n'|'8n'|'4n'|'2n'|'1n'|'2m'|'4m' (types/Robot.ts); generation only ever produces '16n'|'8n'|'4n'|'2n'
  noteIndex: number; // 0..7, mapped into the active harmony palette
  octave: number; // concrete octave assigned at generation time
  pitchLocked?: boolean; // Pitch Repeat only — see below. undefined everywhere else, including the base cell.
  rest?: number; // Robot Performance — the fraction of this event's length that falls silent (0.25..0.75), stamped by the post-pass; absent = sounds its full length
  mark?: ArticulationMark; // Robot Performance — 'accent' | 'marcato' | 'staccato' | 'staccatissimo' | 'tenuto', stamped by the post-pass; absent = unmarked
  sixteenths?: number; // developMelody's changes — a length in sixteenths (1..16), for a length with no note name; developed events only
  pitchStep?: number; // developMelody's changes — signed steps through the measure's palette from this event's own note; developed events only
}
```

`sixteenths` and `pitchStep` are written only by `developMelody`'s changes (roadmap 92), on the events of a developed
melody, never on a home event (`Robot.melody`); see [Fullness](#fullness-roadmap-100).

`rest` and `mark` are **performance stamps**, not note data: they never move an event, and the trigger path turns them into a
sounding length and a velocity multiplier (`resolveArticulation`, see [Performance Marks](#performance-marks-rests-and-accents) and
[AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)).

`noteIndex` is resolved later by the harmony system and playback layer. `octave` stays fixed once the melody is generated.

## Current Generation API

The current generator entry point is:

```typescript
export function generateMelodyForRobot(opts: GenerateMelodyForRobotOptions): MelodyEvent[]
```

Supported options:

```typescript
interface ToggleValue {
  active: boolean;
  value: number;
}

interface GenerateMelodyForRobotOptions {
  octaveMin: number;
  octaveMax: number;
  rhythmicDensity?: number;        // 0-100 fill-rate percentage (was a 4-12 onset count)
  rhythmicMotifLength?: ToggleValue; // value: 0-8 (was a plain 1-16 number); active derives from value > 0
  seed?: number;
  rand?: () => number;
  rhythmRand?: () => number;        // the rhythm stream: onsets and durations (Company Families); defaults to rand
  noteVariance?: ToggleValue;       // value: 0-8 (was a plain 0-8 number, 0 meaning "off"); active derives from value > 0
  pitchRepeat?: number;             // 0-100, only meaningful when rhythmicMotifLength.active is true
}
```

`onsetCount` no longer exists on this interface — it was a pre-percentage legacy fallback (`rhythmicDensity ?? onsetCount`) removed once every call site moved to the percentage model.

## Generation Algorithm

The implementation uses a motif-repetition algorithm rather than the older step-selection approach.

1. `rhythmicDensity` (a 0–100% fill rate) is converted to a concrete onset count as a pre-step, before `buildMotifOnsets()` is ever called — `buildMotifOnsets()` itself still only understands a plain onset count, exactly as before this conversion existed.
2. `buildMotifOnsets()` builds a sorted list of onset positions for one measure from that onset count.
3. Each event gets:
   - a `startStep` derived from the onset grid
   - a duration chosen via `pickDurationForGap()` — not necessarily filling the whole gap to the next onset; the remainder becomes a rest
   - a `noteIndex` chosen per the Note Variance toggle (see below)
   - an `octave` selected within the provided range

### Rhythm model

Density is a percentage of either the full measure or one motif cell, gated by the Motif Length toggle:

- **Motif Length inactive** (`rhythmicMotifLength.active === false`): `rhythmicDensity`% of the full 16-step measure is filled, with onsets scattered freely (no repeating structure). Onset count = `round(density/100 * subdivisions)`, floored to a minimum of 1.
- **Motif Length active**: `rhythmicDensity`% of a `rhythmicMotifLength.value`-step cell (1–8 steps) is filled, and that identically-filled cell tiles across the measure, truncating at measure end. Per-cell onset count = `round(density/100 * value)`, floored to a minimum of 1; the total onset count passed to `buildMotifOnsets()` is `perCell * repeats` (`repeats = floor(subdivisions / value)`) so every repeat gets exactly the same fill — no remainder distributed unevenly across copies, unlike the pre-percentage model.

Both counts come from one function, `rhythmShape(rhythmicDensity, rhythmicMotifLength, subdivisions = 16)`
(`melodyGenerator.ts`), which returns `{ cellLength, onsets }`: the cell length and the onsets per cell with tiling on,
`cellLength: null` and the onsets in the measure with it off (density clamped to 0–100 first). The rhythm stream's key
is built from the same function, so the two cannot disagree (see [The rhythm stream](#the-rhythm-stream-company-families)).

`buildMotifOnsets()`'s own contract is unchanged: it still takes a plain total onset count, a motif length, and `subdivisions`, and still falls back to picking unique positions directly (ignoring the motif length as a tiling boundary) if the motif length is too short relative to `subdivisions` to support repetition.

**Tail-cell fill (untruncating):** when `rhythmicMotifLength.value` (`M`) doesn't evenly divide `subdivisions` — `3`, `5`, `6`, `7` against the default 16 — the tiling loop above only ever runs `repeats = floor(subdivisions / M)` times, leaving `tailLength = subdivisions - repeats * M` steps past the last full repeat with no onset at all. `buildMotifOnsets()` appends one final partial-cell pass after its existing trim branch (both otherwise untouched): whichever base-motif positions are `< tailLength` are copied into a partial cell at offset `repeats * M`. This is a deterministic subset of the same base motif, not a fresh random draw, and is deliberately **not** counted against the requested `rhythmicDensity` — it's bonus fill from previously-dead grid space, so it can push the final onset count above what was asked for. `M` values that evenly divide `subdivisions` (`1`, `2`, `4`, `8`) have `tailLength = 0` and are unaffected.

**Playback accent:** when Motif Length is active, `AudioEngine` applies a velocity accent to the earliest event in each repeat window (the tiled cell's "downbeat") — this is a playback-layer behavior, not something `melodyGenerator.ts` produces or stores on the event. See [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)'s Note Resolution Pipeline.

## Duration Selection

Each event's duration is chosen by `pickDurationForGap(availableUnits, rand)`, not by deterministically filling the gap to the next onset:

```typescript
export function pickDurationForGap(availableUnits: number, rand?: () => number): NoteDuration
```

Candidates are every representable duration whose grid-unit length (`16n`=1, `8n`=2, `4n`=4, `2n`=8) is `<= availableUnits`, chosen with probability weighted by that unit length — so `16n` is deliberately the least likely candidate whenever a longer option is available, while remaining possible (a gap of exactly 1 unit has no other choice). When the chosen duration is shorter than the available gap, the remainder is silence — this is intentional: it creates space between notes instead of every onset's note always ringing until the instant the next one starts.

## Note Selection

The weighted note selection is still the core melodic bias:

```typescript
const NOTE_INDEX_WEIGHTS = [0.35, 0.2, 0.15, 0.1, 0.07, 0.06, 0.04, 0.03];
```

This makes lower indices more common than higher ones.

An index names a slot of the chord the note sounds in, not a degree ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md)). Since
roadmap 102's dial slice, **index 0 is the root most of the time, not always**: a chord's front slots are laid in an
order drawn on its song's stream ([the slot order](HARMONY_SYSTEM.md#the-slot-order)), its root and fifth swapped
about one chord in seven (`SLOT_ORDER_ODDS.rootFifth`, 0.15), so index 0 then plays the fifth; indices 2 to 4 (the
third and the colours) are reordered more often (`SLOT_ORDER_ODDS.upper`, 0.4). Indices 5 to 7, the back slots, hold
a note kept from the chord before, a colour, or a passing tone off the chord ([the back
slots](HARMONY_SYSTEM.md#the-back-slots)). So the 13 % of notes drawn on indices 5 to 7 are where a melody passes off
the chord; a pitch step never lands on a passing tone (`stepInPalette` reads the chord-tone mask,
[Fullness](#fullness-roadmap-100)).

### Note variance controls

The `noteVariance` option is a `{ active, value }` toggle. `generateMelodyForRobot` still
branches on `.active` exactly as described below — that logic is
unchanged by docs/specs/STEPPER_TO_SLIDER.md. What changed is `active`'s derivation: it's no
longer an independently-set field. Every write site (the UI slider, spawn-time seeding, the
store's `updateRobot` clamp, manual-edit actions, company broadcast) derives it from `value > 0`
instead — `value === 0` is now the sole off state (see Constants of Interest below for the
corresponding `NOTE_VARIANCE_MIN`/`DEFAULT_NOTE_VARIANCE` changes).

- `active: false` → **unweighted**, unconstrained random pick from all 8 indices (`Math.floor(rand() * 8)`). This is a deliberate behavior change from the pre-refactor `noteVariance === 0` default, which was still weighted — "off" now genuinely means no weighting at all, not just no uniqueness constraint.
- `active: true, value: 1..7` → prefer a limited set of `value` unique notes, weighted among the established set once it fills
- `active: true, value: 8` → use all eight note indices without replacement

Motif Length's own `{ active, value }` toggle follows the identical derivation rule — `active` is
`value > 0`, never independently set — even though its `active: false` branch (whole-measure onset
generation instead of tiled-motif) lives in the Rhythm Model section above, not here.

## Pitch Repeat

`Robot.pitchRepeat` (`0-100`, lore label "Ping Repetition Allowance" in the UI) increasingly locks
a tiled motif's repeated cells to the same pitches as the base cell (repeat 0), not just the same
rhythm — closing the "half-repeats" gap Motif Length tiling leaves on its own. See
[docs/specs/PITCH_REPEAT.md](specs/PITCH_REPEAT.md) for the full spec.

**Gating:** inert whenever `rhythmicMotifLength.active === false` — no cell concept exists to lock
pitches within when tiling is off. `generateMelodyForRobot` never even calls
`computePitchLockPlan` in that case.

**Algorithm (`computePitchLockPlan`, `melodyGenerator.ts`):**
- The base cell has `K` onset positions (however many onsets actually land in `[0, motifLength)` —
  including any `R`-extra onset from the rhythm model above, if one landed in repeat 0). A seeded
  permutation of those `K` positions is drawn once — the order they lock in, not always
  position-0-first.
- `pitchRepeatPct`'s `0-100` range is divided into `K` equal-width stages, one per position in that
  order. Within a position's stage, the *count* of non-base repeats locked for that position ramps
  from `0` (stage start) to "every applicable repeat" (stage end); once a stage completes, later
  stages never unlock it — locking is monotonic as the slider rises. `pitchRepeatPct >= 100`
  short-circuits every stage's fraction to exactly `1` up front, avoiding `100/K` float-boundary
  edge cases (e.g. `K=3` repeats `33.3̄`).
- *Which* repeats lock first within a stage comes from a second seeded permutation — of non-base
  repeat indices — **shared across every position** (drawn once, not re-rolled per position). A
  position's applicable repeats exclude the tail repeat (see above) when that position falls at or
  past `tailLength` — the tail cell has no onset there to lock.
- Both permutations are drawn from the seeded `rand` stream (the composition stream) that
  `generateMelodyForRobot` threads through pitch generation — no new `Math.random`, no new seeding
  utility. The onsets they lock draw from the rhythm stream (`rhythmRand`, below), so robots that
  share a rhythm still lock in their own orders.
- A locked `(position, repeat)` onset copies the base cell's already-chosen `noteIndex` **verbatim**
  — via a `basePositionNoteIndex` map populated as repeat-0 events are pushed — bypassing Note
  Variance entirely for that onset, and without mutating Note Variance's own `uniqueSet`/
  `withoutReplacementPool` state. Unlocked onsets, including every base-cell onset, run through
  Note Variance exactly as before, in the same iteration order — `pitchRepeat: 0` (or omitted,
  `DEFAULT_PITCH_REPEAT`) is statistically indistinguishable from generation with no Pitch Repeat
  at all.
- Locked events are stamped `pitchLocked: true`. Base-cell events and unlocked events leave the
  field `undefined` (never `false`).

**`pitchLocked` has no reader.** Its one reader was the docking re-roll, which kept off locked
events; the re-roll went with docking pitch drift in roadmap 92 (the melody journey). The stamp is
still written, and left in place on Crawford's word: it is the hook if a later piece wants the
changes (`developMelody`) to keep locked copies in step with their base note
([docs/specs/MELODY_JOURNEY.md](specs/MELODY_JOURNEY.md) §7.2). For now the changes treat a locked
copy like any other note. Pitch Repeat itself is untouched.

**Seeding & lifecycle:** rolled per-robot at spawn (`robotFieldDerivation.ts`'s `deriveMelodyFields`, `getSeededVal(noiseMap,
'robot.pitchRepeat', spawnIndex, band.min, band.max)` with the band from `getBand('robot.pitchRepeat')` — Classic's is
0–100; a Melody aspect moves it, see "Integration at Spawn" below), same convention as Density/Motif Length/Note Variance;
inherited verbatim from the founder by a company member ([COMPANIES.md](COMPANIES.md), "A seeded company is a family"); rerolls with the rest of the melody on a coordinate
change (nothing about Pitch Repeat is preserved across one, same as Density); manually edited via
`applyPitchRepeat` (`robotOptionsActions.ts`), which mirrors `applyDensity` exactly — and, as of
Roadmap Phase 31 (Deterministic Robot Melody Generation), takes the same fully-seeded path every
other manual edit does now too. See "Deterministic Generation (Phase 31)" below.

## Deterministic Generation (Phase 31)

Every robot carries a `compositionSeed: number` (`Robot.ts`), drawn once at spawn from the noise
map (`spawnSystem.ts`'s `generateCompositionSeed`, own dataId `'robot.compositionSeed'`) — always
fresh, never inherited, a company member's included, the same treatment as `id`/`name`/`melody` itself.
`melodyGenerator.ts`'s `buildSeededComposition(compositionSeed, attrs)` combines it with a robot's
current `rhythmicDensity`/`rhythmicMotifLength`/`noteVariance`/`pitchRepeat`/`octaveRange` into a
single `() => number`, passed as `generateMelodyForRobot`'s existing `opts.rand`. Both call sites
build the melody through one recipe, `composeRobotMelody(robot, worldKey)` (`regenerateMelody.ts`,
since Company Families; it adds the rhythm and performance streams, below), with the same inputs:

- **Spawn** (`spawnSystem.ts`) — the robot's *initial* attribute values.
- **Every edit** (`regenerateMelody.ts`, fired by `applyDensity`/`applyMotifLength`/
  `applyNoteVariance`/`applyPitchRepeat`/`applyOctaveMin`/`applyOctaveMax`) — the robot's *current*
  attribute values, post-edit.

Because both call sites share one formula, a robot's melody is a pure function of `compositionSeed`
plus those five fields, its `rests` and `accents`, and its world: the same values always produce the same melody, whether that's the moment
of spawn or the hundredth edit. Nudging a slider to a new value and back reproduces the exact
melody the robot had before — there is no one-time "first edit" shift into a different melody
space. This retired the previous mechanism entirely: spawn-time generation no longer draws from
`getSeededVal(noiseMap, 'melody.rand', ...)` per note, and edit-time generation no longer falls back
to unseeded `Math.random()`. `generateMelodyForRobot`'s own signature and internals were unchanged by
Phase 31 — only what its two callers pass as `rand` changed (Company Families later added `rhythmRand`).

**The played melody is determined too.** What a robot plays in a measure is its home melody
at its group's fullness ([Fullness](#fullness-roadmap-100)), a pure function of the home melody,
the robot's Max Intensity, seed, attack and octave range, its company, the world, and the section
laid there and the measure (the song form's, itself worked out from the world, the tempo and the
companies: [SONG_SYSTEM.md](SONG_SYSTEM.md#how-busy-roadmap-100)), so a reload, a link or a power
cycle plays the same notes. (Until roadmap 92 the docking pitch
drift re-rolled a quarter of a robot's notes at every Docked landing and was outside this
determinism; it is gone.) Session Storage's
`RobotAudioOverrideDiff`/`SessionPayload` (`docs/specs/SESSION_STORAGE.md`) needed no new field for
`compositionSeed` — like `id`, it's never diffed, since it always re-derives identically from the
seed on every roster regeneration. `applySessionPayload` (`sessionDiff.ts`) does call
`regenerateMelody` after applying a robot's override diff, so a restored robot's melody matches its
overridden attributes, not the fresh seed-baseline ones `retransmitWorld` spawned it with a moment
earlier.

**Accepted consequence:** retiring `'melody.rand'` means a previously-familiar locale seed's robots
generate different initial melodies than they did before Phase 31 — every other seeded attribute
(id, name, audio attributes, rhythmic fields) stays byte-identical for a given seed, but the melody
itself changed along with the generation mechanism. Confirmed acceptable during this phase's
`interview-me` pass, not a regression.

The standalone Reset Melody control (`RESET_MELODY_SCHEMA`, `robotOptionsConfig.ts`; wired through
`RobotScreen.tsx`/`PingControlsDrawer.tsx`) was removed entirely as part of this phase — under
full determinism there's nothing left for a manual reroll to do that changing an attribute doesn't
already do.

## The rhythm stream (Company Families)

Company Families (backlog 73, [docs/specs/NO_SILENCE_AND_COMPANY_FAMILIES.md](specs/NO_SILENCE_AND_COMPANY_FAMILIES.md)
§1.11, B16–B19) split the rhythm off the composition stream, so that robots can share a rhythm and keep their own
notes. **A rhythm belongs to the world and the rhythm shape, not to the robot.**

- **The shape** is `rhythmShape`'s `{ cellLength, onsets }` (Rhythm model, above): with tiling on, the motif length and
  the onsets per cell; with it off, the onsets in the measure. Two densities that round to the same count are one
  shape, and a motif length while tiling is off is not part of it.
- **The stream.** `buildSeededRhythm(worldKey, { rhythmicDensity, rhythmicMotifLength })` (`melodyGenerator.ts`) is an
  `alea` over `` `${worldKey}:${cell<n> | free}:${onsets}:rhythm` ``: the world and the shape, nothing of the robot's
  own. The world key is the locale's coordinates, `` `${x}:${y}` ``, the input its noise map hashes, from
  `melodyWorldKey(localeId)` (`regenerateMelody.ts`; the locale id stands in when the store has no such locale, which
  only a unit test with a mocked store gives: `addRobot` drops a robot spawned into a missing locale, so no stored robot
  is ever keyed on the fallback), so a world reloaded from a save or a link plays the rhythms it had.
- **What draws from it.** `generateMelodyForRobot`'s `rhythmRand` takes the onsets (`buildMotifOnsets`) and every
  event's duration (`pickDurationForGap`), in the positions they drew from `rand` before. The pitch-lock plan, the
  octaves and the notes stay on `rand`, the composition stream on the robot's own `compositionSeed`. With no
  `rhythmRand` the option defaults to `rand`, so a one-stream caller gets exactly the melody it got before the option
  existed.
- **The one recipe.** `composeRobotMelody(robot, worldKey)` (`regenerateMelody.ts`) builds a melody from a robot's
  stored fields: the composition stream, the rhythm stream and the performance stream (next section).
  `regenerateMelody` and `spawnRobot` (`spawnSystem.ts`, which imports it) both call it with `melodyWorldKey`, so spawn
  and every later edit agree by construction. It lives in `regenerateMelody.ts` rather than beside the generator so its
  call to `generateMelodyForRobot` crosses a module, where test spies on that export still see it.

What follows from it:

- **In one world, one shape is one rhythm, whoever plays it.** A company member inherits its founder's Density and
  Motif Length, so it plays the founder's onsets and note lengths exactly, with its own notes
  ([COMPANIES.md](COMPANIES.md), "A seeded company is a family"). Two robots that draw the same shape play together
  too: before families, 66 % of robots shared a rhythm with another, in all 121 grid worlds, because most rhythms are
  thin (median density 17 %, 63 % of robots one onset per cell; [docs/tasks/COMPANY_FAMILIES.md](tasks/COMPANY_FAMILIES.md),
  Results). Crawford accepted it. Setting a robot's Density and Motif Length to make another's shape makes it join
  that rhythm; another world plays a different rhythm for the same shape.
- **Only a rhythm setting moves the rhythm** (B7). A Note Variance, Pitch Repeat or Octave Range edit leaves the onsets
  and lengths where they were and re-rolls the notes. A Density edit inside one shape keeps the rhythm too, though
  the notes re-roll, since the composition stream is keyed on the raw density.
- **No onset is moved per robot.** A first build moved one or two onsets for a quarter of members (`moveOnsets`); it
  was cut (B18) before it reached `main`.

Every world's melodies changed when the rhythm moved to its own stream, and again when it moved onto the world key;
pre-v1, by design.

## Performance Marks: Rests and Accents

Robot Performance (roadmap 50.5, [docs/specs/ROBOT_PERFORMANCE.md](specs/ROBOT_PERFORMANCE.md) §1.2) adds a **post-pass** over
the finished melody: `applyPerformanceMarks(melody, { rests, accents }, rand)` (`melodyGenerator.ts`) stamps each event with an
optional `rest` and an optional `mark`, and nothing else. The notes, their steps and their lengths are exactly what
`generateMelodyForRobot` produced, so moving the Rests or Accents slider never changes *which* notes play or *when* — only how
long they sound and how hard they are struck.

**Its own stream.** The notes come from the composition stream and the onsets from the rhythm stream; the stamps come from
their own, `buildSeededPerformance(worldKey, { rhythmicDensity, rhythmicMotifLength })` — an `alea` over the rhythm stream's key
with `:performance` in place of `:rhythm`, so keyed on the world and the rhythm shape (Company Families B19; it was keyed on
`compositionSeed` before). Because the key carries neither slider value, dragging either slider re-stamps the same melody from the
same stream. Robots that share a rhythm and the same Rests and Accents values rest and accent together (a company's members,
which inherit both); with different values, the lighter setting rests or marks a subset of the events the heavier one does. A rhythm edit
reshuffles the stamps along with the onsets.

**Four draws per event, always.** For every event the post-pass draws `restRoll`, `restDepthRoll`, `markRoll` and `markPickRoll`
in that order, whether or not it uses them. That is what keeps the two concerns apart: raising Rests changes which events are rested
without re-rolling anyone's mark, and raising Accents only *adds* stamps — an event marked at 30 is still marked, with the same kind,
at 60.

- **Rest.** With `restChance = rests / PERFORMANCE_MAX` and `restDepth = REST_MIN_FRACTION + REST_SPAN · restChance`, an event
  whose `restRoll` is under `restChance` gets `rest = REST_MIN_FRACTION + restDepthRoll · (restDepth − REST_MIN_FRACTION)`: at a
  low setting a rested note loses about a quarter of its length; at 100 it may lose up to three quarters. A rest is a shortened
  note, never a skipped one (skipping would be anti-Density), and since roadmap 58's R2b it releases short too
  (`CUT_RELEASE_SECONDS`, 0.03 s), so the gap is heard rather than covered by the robot's release tail.
- **Mark.** `unlockedMarks(accents)` (`src/engine/articulation.ts`) opens the five classical marks in tiers — below `ACCENT_TIER_2`
  (34) `accent` and `tenuto`; below `ACCENT_TIER_3` (67) also `staccato` and `marcato`; from 67 `staccatissimo` too — and an event
  whose `markRoll` is under `accents / PERFORMANCE_MAX` takes `kinds[floor(markPickRoll · kinds.length)]`. `ARTICULATION_MARKS`
  holds each mark's velocity and length factors (accent 1.5 × 1, marcato 1.65 × 0.75, staccato 1 × 0.5, staccatissimo 1 × 0.25,
  tenuto 1.2 × 1; the velocities raised from 1.25, 1.4 and 1.1 at roadmap 58's R2a).
- **Both on one event.** `resolveArticulation(event)` lets the shorter of the rest remainder and the mark's length win, and a
  `tenuto` cancels the rest.

`regenerateMelody` applies the post-pass after every generation, and spawn applies it to the initial melody, so the stored
`Robot.melody` always carries the stamps the robot's own `rests` / `accents` (0–100, `DEFAULT_RESTS` / `DEFAULT_ACCENTS` = 0)
imply. A restored session regenerates and therefore re-stamps (SESSION_STORAGE.md).

## Fullness (roadmap 100)

Spec [docs/specs/HOW_BUSY.md](specs/HOW_BUSY.md) §1.7, §1.8 and §1.13; plan [docs/tasks/HOW_BUSY.md](tasks/HOW_BUSY.md).
`Robot.melody` is the **home melody**, the melody as written, and only that. In each measure a robot plays it at a
**position**: a number of changes from as written, positive busier, negative calmer, 0 as written. The position comes
from its group's **fullness** on the bar, a number from 0 to 100 that the song form gives each group a section has out
([SONG_SYSTEM.md](SONG_SYSTEM.md#how-busy-roadmap-100)), and `developMelody` gives the melody at that position
(`melodyDevelopment.ts`). Both are pure. Nothing is written to the store as the music moves, and nothing new is saved.
No melody changes at a docking.

### A robot's part

- **The part.** `partsAt(section, measure)` (`src/engine/sectionGroups.ts`) gives every robot the section has a spell
  for its `Part` on the bar: its group's `fullness`, whether the group is `behind`, whether it plays its members' `own`
  melodies, and the fade's two shares (the bus side: [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)). A
  group's robots share one part.
- **Read once a measure.** The engine works the parts out with the seats and the song's place on the measure's first
  read (`readOn`, a `MeasureRead`) and hands them to `entriesForStep(robotOf, worldKey, bpmTop, at, palette, seats,
  parts, place)`. The registry reads no store and no clock: the parts carry the measure.
- **No part, as written** (spec A14). A robot the section has no spell for (a late member from the section before, a
  robot soloed in its station, anyone in a gap) plays its home melody at level 0, as every robot does with no song
  laid. A robot outside its own spell, not yet out or on its way home after it, reads its group's fullness on the
  nearer end of the spell.

### Fullness to a position

`positionAtFullness(fullness, maxIntensity, calmLimit)`, around `FULLNESS_AS_WRITTEN` (25, Crawford's answer to the
spec's Q7):

| Fullness | Position |
|---|---|
| 25 | 0: the melody as written |
| under 25 | −round((25 − fullness) ÷ 25 × the calm limit): at 0, the bar's first note alone |
| over 25 | round((fullness − 25) ÷ 75 × Max Intensity): at 100, its Max Intensity |

Rounded half away from as written on both sides, a whole number, never −0.

- **The calm side is the song's.** Max Intensity does not cap it, so a robot at Max Intensity 0 thins with its group
  under 25 and plays as written from 25 up. `calmLimit(home)` is the home melody's note count less one.
- **A group's robots share its fullness,** each scaled by its own Max Intensity and its own melody's calm limit. A
  seeded company's members take both from their founder (its Max Intensity and its rhythm), so they move together.
- **The level.** `levelAtFullness(fullness)`: −1 at 0, 0 at 25 and 1 at 100, a straight line on each side, unrounded.
  It is the group's, whatever a robot's Max Intensity (spec A13): a robot at 0 plays no busier than written at 100,
  but its notes shorten and its accents deepen with its group's. It is what the performance follows
  ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)).
- **What else the changes read.** `developmentOptionsOf(robot, bpmTop)`: the floor from the robot's attack at the top
  of the theme's bpm band, its composition seed, its octave range (absent when it has none) and its Max Intensity
  (absent reads as `DEFAULT_JOURNEY_MAX_INTENSITY`, 0). It is what is left of roadmap 92's `robotJourney`.
- **No history.** An edit to Max Intensity is heard on the robot's next bar, as if it had always held.

### A group's path in a song

`groupPath(worldKey, companyId, place)` gives the `variation` `developMelody` reads:
`` { key: `${worldKey}:${companyId ?? 'fleet'}`, trip: place } ``. The key is the robot's company in this world, or
the fleet's for a freelancer; the trip is the song's place in the setlist (`songPlace`: 0 for the opener, 1 + the
slot after it). So a company's members, on one rhythm, make the same changes in the same order each time a section of
that song comes round, and another order in the next song, and the freelancers share one path. The company is read
from the store, so a robot moved into another company takes that company's path on its next bar.

### The changes (`src/engine/melodyDevelopment.ts`)

`developMelody(home, position, options)` applies that many busy changes above 0 and calm changes below it; at 0 it
returns the home melody itself. Change k+1 is always one change on top of change k, on one path. `options` is a
`DevelopmentOptions`: the robot's floor, its composition seed, its octave range (no range, no octave jumps) and the
`variation`, `{ key, trip }`, the group's path in the song (`groupPath`, above; the registry always hands one in; with
none, every order is as written and the directions come from the seed alone). The changes are roadmap 92's, with
roadmap 93's octave jumps, held shifts and a path per trip; roadmap 100 changed only where the position and the path
come from.

- **A different path each song.** A path's **order draws**, from `` alea(`${key}:${trip}:order`) ``, set where each
  visiting order starts on that path: four draws, always taken in this order, for the first pass, the two thresholds,
  the octave jumps and the shifts; the calm ties start at the stream's first draw. A visiting order is turned, not
  reshuffled: the same round, started on another note. They come from the path's key and the song's place and from
  nothing of the robot's, so a company's members, on one rhythm, make the same rhythm changes on the same measures
  (Crawford's condition, 2026-11-18).

- **Lengths.** `eventSixteenths(event)` is an event's `sixteenths` when present, else its note name's (`16n` 1, `8n` 2,
  `4n` 4, `2n` 8).
- **The floor.** `developmentFloor(attackSeconds, bpmTop)`: `ceil(ATTACK_REACH_SHARE × attack ÷ one sixteenth at
  bpmTop)`, never below 1, where `bpmTop` is the top of the theme's `bpm` band. The attack rail's arithmetic
  ([Integration at Spawn](#integration-at-spawn)): no change makes a note too short for the robot's attack to climb.
  Under Classic, attacks up to 0.3 s give a floor of 1.
- **Directions.** One draw per change from `` alea(`${compositionSeed}:development:${trip}`) `` (with no variation,
  `` `${compositionSeed}:development` ``), up when under 0.5: the robot's own, drawn afresh each song. Keyed on the
  seed and the song's place, so a composition edit changes the home melody and not the directions.
- **Busier**, in five phases, each running until it has nothing left. `T` is the shortest home note in sixteenths
  (never under the floor), and the subdivision is the larger of the floor and `floor(T / 2)`. A **split** at `t`
  takes a note at least `2t` long: it keeps `L − t`, and a new `t`-long note starts where it now ends, one palette step
  from it, with the id `` `${id}:d${k}` ``.
  1. **First pass:** the home notes that can split at `T`, sorted by length then start and visited from alternating
     ends (shortest, longest, second shortest...), the round started where the path's draw puts it, until half of
     them (rounded up) are split.
  2. **Two thresholds:** changes alternate between the subdivision and `T` over every note now in the bar, and the
     pick alternates between the shortest and the longest candidate. As written the subdivision and the shortest go
     first; a path's draw of 0.5 or more starts on `T` and the longest. A threshold with no candidate hands its turn
     to the other. With no subdivision under `T` there is one threshold.
  3. **Fills:** while a gap of silence in the bar (before the first note, between two, after the last) is at least
     the subdivision long, a subdivision-long note goes at the end of the longest gap (the earliest on a tie), one
     palette step from the note it leads into. The gap after the last note leads into the bar's first.
  4. **Octave jumps** (Crawford, 2026-11-18): a change moves one note an octave, **up from octave 1, 4 or 5 and down
     from any other** (`OCTAVES_THAT_JUMP_UP`). The candidates are the notes whose jump lands inside the robot's octave
     range, a note with no octave read as `DEFAULT_NOTE_OCTAVE` (4); by length then start, from alternating ends, the
     round started by the path's draw, until half of them (rounded up) have jumped. A note jumps once, a note a change
     added included, and carries the octave it landed in. No octave range, no jumps.
  5. **Shifts:** one note moves one palette step, the notes in start order, round and round, starting where the
     path's draw puts it. **A note keeps the way it first went:** a note a split or a fill added carries on the way
     that change sent it, and any other takes its first shift's direction and holds it, so the shifts add up to a line
     and none undoes another. It never runs out, so Max Intensity is what bounds the busy side; a robot at a fullness
     of 100 plays pitch movement on a full rhythm. The engine turns a shift back at the octave range, so a jumped note
     that shifts stays inside it.
- **Calmer.** A **tie** removes a note, and the note before it sounds on to the removed note's end. The candidates
  are every home note but the bar's first, by length then start, from alternating ends, the round started by the
  path's draw. The floor is the bar's first note alone, whatever the order, so `calmLimit(home)` is the note count
  less one, and a fullness of 0 asks for no more.
- **What a change never does:** move a home note's start, make two notes overlap, or put a note outside the bar. A
  home note no change touched is the same object; a changed one is a new object keeping its id, slot, octave, rest and
  mark; a note a change adds carries its source's slot and octave, and no rest, mark, motif accent or pitch lock.
- **So a family develops as a section.** Members share their founder's rhythm and Max Intensity, and which note a
  change picks depends only on lengths, starts, the path's key and the song's place, so members of one company at one
  fullness split, tie and fill the same notes on the same measures, each with its own neighbour notes and octaves.

The engine resolves the event fields when the note plays: `pitchStep` through `stepInPalette` in the measure's
palette over its chord tones alone (the chord's `tones` mask, roadmap 102: a step never lands on a passing tone, and
one from a note on such a tone moves to the chord tone beside it), `sixteenths` as seconds at the live tempo, `octave`
as written
([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)). It also plays each note to its group's level: up to
`JOURNEY_BUSY_LENGTH_CUT` (0.4) shorter and with accents up to `JOURNEY_BUSY_ACCENT_GAIN` (0.5) deeper on the busy
side, up to `JOURNEY_CALM_VELOCITY_CUT` (0.4) quieter on the calm side (same section). The three keep roadmap 93's
names.

### Max Intensity

| Field | Values | At spawn | A company member |
|---|---|---|---|
| `Robot.journeyMaxIntensity?: number` | whole changes over as written at a fullness of 100, 0 to `JOURNEY_INTENSITY_MAX` (16); absent reads as 0, never busier than written | 0 for the share the band's `lit` leaves out, else an even whole number in the band; a founder never 0 ([The founder band](#the-founder-band)) | its founder's |

- **Seeded** in `deriveMelodyFields` (below) with two draws of its own, a lit roll at `'robot.journeyMaxIntensity.lit'`
  and the number at `'robot.journeyMaxIntensity'`, through `seedJourneyMaxIntensity(litRoll, t, band)`: a lit robot is
  never 0. Classic's band is `'robot.journeyMaxIntensity': { min: 1, max: 16, lit: 0.7 }`, so three freelancers in
  ten play no busier than written; it is one of the Melody family's keys, and no theme or aspect column names it yet.
  The roster baseline a save is diffed against draws it alike (`generateRobotRosterBaseline`).
- **Normalised by the store.** `localeStore.updateRobot` rounds it to a whole number from 0 to 16 and drops a `NaN`.
- **Edited by hand** through `applyJourneyMaxIntensity` (`robotOptionsActions.ts`), which writes the field and nothing
  else: no regeneration and no engine call, since the engine reads the stored robot on the robot's next bar
  ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)). A move between companies and an Attack edit need none
  either.
- **The control.** Composition > Rhythm & Melody, row 3: Max Intensity alone (`JOURNEY_MAX_INTENSITY_SCHEMA`, a slider
  0 to 16 by 1), dimmed with the row's other melody controls while the robot sits a chair. The copy is stand-in
  (`probe.composition.journeyMaxIntensity`: how busy the probe's melody gets when the song is at its fullest), marked
  for backlog 62's content pass.
- **Broadcast and saved.** The company and All Probes screens set it for every member
  ([COMPANIES.md](COMPANIES.md#editing-semantics-broadcast-not-link)); a save and a world link carry it as an override,
  `ji` on the link ([SESSION_STORAGE.md](SESSION_STORAGE.md)). The home melody is still not saved.
- **The journey's names stay** on the field (`journeyMaxIntensity`), its band key, `JOURNEY_INTENSITY_MAX` and
  `DEFAULT_JOURNEY_MAX_INTENSITY`, so saves and links load (spec §1.13).

### Who sings

- **The group in front sings by seat** when it is a company ([The company melody](#the-company-melody-roadmap-99)).
- **A company behind sings by seat or plays its members' own melodies, by a roll** taken once for its spell (the
  laid group's `own`; [SONG_SYSTEM.md](SONG_SYSTEM.md#how-busy-roadmap-100)). The higher the rating within its bracket
  on the spell's first bar, the likelier its own melodies: `OWN_ODDS_MIN` (0.1) at the bracket's floor to
  `OWN_ODDS_MAX` (0.9) at its top.
- **Freelancers play their own melodies,** in front or behind, except a song's singers: the one cast for a section's
  tune sings that tune, and the others it casts play their own melodies as a group behind does
  ([Who sings the tune](#who-sings-the-tune), roadmap 103).
- **How.** `ownIds(section)` lists the robots on their own melodies, and `seatsAt(roster, onOwn)` gives none of them a
  seat: each plays its own bar at its group's fullness, its company's lead is not lifted, and its composition controls
  are live (`useIsChair` reads the same function with the same set).

## The melody journey (roadmap 92)

Retired by roadmap 100: a robot's position comes from its group's fullness now ([Fullness](#fullness-roadmap-100)).
Spec [docs/specs/MELODY_JOURNEY.md](specs/MELODY_JOURNEY.md) (its §1.3 and §1.5 have worked examples); plan
[docs/tasks/MELODY_JOURNEY.md](tasks/MELODY_JOURNEY.md); roadmap 93, journey dynamics, changed it after it was built
([the spec's §10](specs/MELODY_JOURNEY.md#10-journey-dynamics-roadmap-93)). From roadmap 92 to 100 each robot walked a
seeded journey, its own, its company's or the fleet's by its Journey setting: a list of pairs, each a position to head
for and the measures it took to get there, so a melody rose and fell on a clock of its own, apart from the song.
`melodyJourney.ts`, the Journey setting and the walk's six constants went with roadmap 100. The changes
(`developMelody`, [above](#the-changes-srcenginemelodydevelopmentts)), Max Intensity, the floor and the performance's
three constants stayed. An old save or link that carries a Journey setting still loads, the setting ignored
([SESSION_STORAGE.md](SESSION_STORAGE.md)).

## The company melody (roadmap 99)

Spec [docs/specs/COMPANY_MELODY.md](specs/COMPANY_MELODY.md); plan
[docs/tasks/COMPANY_MELODY.md](tasks/COMPANY_MELODY.md). A company out sings its lead's melody by seat: the lead plays
its own developed melody, and its chairs harmonise it, note for note, on the chord of the measure. Since roadmap 100
that is every company in front and a company behind whose roll did not put it on its own melodies
([Who sings](#who-sings)). Freelancers play their own melodies. Nothing is stored: the seats, a chair's part and the lead's lift are each read live from the
roster, the voices and the chord. Every member of a seeded company is a founder's family
([COMPANIES.md](COMPANIES.md#what-a-company-is-to-the-song-roadmap-97)), and the founder draws from a band that keeps the tune
full (the founder band, below).

### The seats (`src/engine/companySeats.ts`)

- **Who is out.** A member is out when the sound would hear it: not `isDockMuted(docking, activity)`
  (`src/utils/robotAudibility.ts`). A recalled member swimming home still sings its seat, and one landed Docked but
  still `'returning'` sings until it is in its station; an Undocking member is not yet out.
- **`seatsAt(roster, onOwn?)`** walks the roster in the store's `locale.robots` order (the order the roster board
  draws) and deals each company's members out `lead`, `second`, `third` round robin. A robot with no `companyId` has
  no seat, nor has a robot in `onOwn`, the playing section's robots on their own melodies (`ownIds`, roadmap 100); a
  company not in it is seated among its own members as before, and with no set, or an empty one, the seats are as
  before exactly. It hands back a `Seat` (`role`, `leadId`) per seated robot. Every seat names the company's **first** lead: the first
  lead names itself, and a later lead (the fourth out, the seventh) names the first and sings the first lead's melody
  (Crawford at Gate A, 2026-12-03: "a fourth member should play the first lead's melody").
- **A company of one out** has a lead and no chair: it plays its own melody, unlifted, its controls live.
- **At a handover** each company out has its own seats and its own lead.
- **Mute, Solo and the Audio Load budget are not read.** A muted lead still leads, and its chairs harmonise a tune
  nobody hears.
- **Read once a measure.** `stepNotes` reads the seats for `at.measure` through `readOn` (`AudioEngine.ts`), with
  the measure's parts and the song's place (a `MeasureRead`), from the step's one store read, and keeps the two
  measures read most recently (`readsForMeasure`), as the trigger and the note cloud's early announcement read either
  side of a bar line. So a company edit, or a member docking or
  landing mid-measure, is heard on the next bar line (Crawford: "i'm happy with it taking over at the next available
  down beat"). `killAll()` clears them.

### A chair's part

- **The lead's bar.** A chair is moved from its first lead's whole bar for the measure, exactly as the lead plays it:
  its home melody, or its developed melody at the lead's part, its group's fullness, on the lead's path (`barOnMeasure`
  in `src/engine/audioEngine/melodyRegistry.ts`; [Fullness](#fullness-roadmap-100)). A chair's own part is not read
  for its notes.
- **The ladder, from chord tones.** `chordLadder(palette, tones)` (`harmonySystem.ts`) gives the slots of the chord's
  distinct pitch classes, lowest to highest from C, each the first slot that holds it: four rungs at one colour, five
  at two, on every chord the recipe builds ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#the-ladder)). It is built from the
  chord's tones only (roadmap 102, the chord grammar spec's §1.9): a slot the chord marks false (`BuiltChord.tones`),
  a passing tone in its back slots, is never a rung, so no chair lands on one. Two chords in three play a passing
  tone, so the mask bites on most bars.
- **Where the lead sounds.** `leadSounding(palette, event, octaveRange, tones)` reads the slot and octave the lead's
  event sounds on: its `noteIndex` at its octave, moved by its `pitchStep` as `stepInPalette` moves it over the chord
  tones inside the lead's own octave range. So a chair follows the lead as it is heard, not as it was drawn.
- **The chair's seeded version.** `seatChair(worldKey, robotId)` draws from
  `` alea(`${worldKey}:seat:${robotId}`) ``: the direction first (up under `SEAT_CHAIR_UP_ODDS`, 0.5), then
  `DEFAULT_SUBDIVISIONS` (16) rolls, one per sixteenth, taken whether a lead note starts there or not. A note's roll is
  the roll of the sixteenth it starts on (`rolls[startStep - 1]`), not its place in the bar, so a note keeps its
  harmony as the lead develops around it. It is the robot's own, the same in either chair role. The registry keeps it
  on the chair's registration with the world it was drawn in (`keptChair`, roadmap 99 Task 21), so a chair draws it
  once a world rather than every step.
- **The interval.** `chairInterval(role, roll)` reads the roll against the role's table, in rungs of the ladder
  (Crawford's tables, kept at both gates):

  | Role | Interval (rungs away) | Odds (`src/constants/index.ts`) |
  |---|---|---|
  | `second` | 2, 1, or 0 (the lead's own note) | `SEAT_SECOND_CHAIR_ODDS` `[0.9, 0.07, 0.03]` |
  | `third` | 3, 4 or 5 | `SEAT_THIRD_CHAIR_ODDS` `[0.35, 0.25, 0.4]` |

- **The move.** `chairSlot(palette, lead, interval, up, range, tones?)`: from the rung of the lead's pitch class, in the lead's
  octave when that is inside the chair's octave range, else the range's middle octave, `interval` rungs in the chair's
  direction. Past the ladder's ends it walks on into the next octave, rung for rung, as far as the chair's range
  reaches; where there is no room the interval falls by one in the same direction until it fits, down to the lead's
  own rung, so a note with no room at all doubles the lead in the chair's register. The result is a slot (the first
  that holds its note) and an octave inside the chair's range. A slot is index data: no letter is stored. With
  `tones` the ladder is the chord tones' alone. A lead on a passing tone (its class off the ladder) counts from the
  chord tone next to it in the chair's direction, so an interval of 0 is that chord tone; where that tone is past the
  chair's range, the move falls back to the chord tone the other side (the plan's fill-in at Task 27, for Gate R3).
- **A chair's bar.** `chairEvents(palette, leadEvents, role, chair, leadRange, chairRange, tones?)` moves each lead
  event and keeps its `id`, `startStep`, `length`, `sixteenths`, `rest` and `mark`; the moved event carries no
  `pitchStep` (its slot is already moved) and no `pitchLocked`. `tones` is handed to `chairSlot`. A `lead` role hands
  the events back as given.
- **In the registry.** `entriesForStep(robotOf, worldKey, bpmTop, at, palette, seats, parts, place, tones?)` takes the
  measure's chord and its chord-tone marks (`stepNotes` reads both from `chordAt`), its seats and parts and the song's
  place, so the registry still reads no store. For each registered robot `seatedBar` decides which bar it plays: a
  robot with no seat, the first lead itself, a Click Track robot, a robot the store does not hold, and a robot whose
  lead has nothing registered or is not in the store play their own (`barOnMeasure`, as before). A later lead sings the
  first lead's bar as it is. A chair sings the lead's bar moved by `chairEvents`. Either way the bar is the lead's
  entries named the robot's, kept in its own `developed` map (`keptByStep`, `DEVELOPED_KEPT`): a later lead's under the
  lead's registration and bar key, a chair's under those and its role, its direction, the world, its octave range,
  the chord and its chord-tone marks, so a bar is built once and read as a map while nothing changes. The entries keep the lead's motif accent,
  rests and marks; the bar carries the lead's level and the robot's own floor. One read (`entriesOn`) hands
  back a step's entries from whichever bar it is. A Click Track lead is followed as registered.

### The lead's lift

The first lead of a company with a chair out sits `SEAT_LEAD_MARGIN_DB` (3 dB, `audioEngine/headroom.ts`) over its
loudest chair by voice: `leadLiftDb` in `loudnessFloor.ts`, worked out once a measure (`takeSeatLifts`,
`audioEngine/busLifts.ts`) from the lead's voice level and each chair's voice level and floor lift. Volume is not
read: it acts on top, so a lead or chair turned up or down, by hand or by a swell, is heard so across bar lines. A
seeded member takes its founder's Volume ([COMPANIES.md](COMPANIES.md)), so out of the box the lead comes out about
3 dB over its chairs. A later lead is neither one of its chairs nor lifted. The lift is a fact about one company, so
a company behind that sings by seat keeps it, at its level behind; a company on its own melodies has no lead to lift.
The bus side is in [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline).

### What a user's edit does

| The user | The next bar line | The next section |
|---|---|---|
| Moves a robot out of a singing company | It plays its own melody; the company's seats close up down the roster | Who is out is re-cast |
| Moves a robot into a singing company while that company is out | It takes its seat from the next bar: the lead's, if it is earlier in the roster than every other member out | — |
| Moves a robot into a singing company while it is docked | Nothing is heard | It waits to be cast |
| Moves a robot into a company out on its own melodies (roadmap 100) | It is not in the laid group, so it is seated alone and plays its own melody, at the fullness and level of the group it was laid in, to the section's end | — |
| Makes or deletes a company | A deleted company's members are freelancers and play their own melodies from the next bar | Re-cast |
| Edits a lead's composition controls | The lead's melody regenerates at once; its chairs follow the new notes from the next read (a new registration is a new kept bar) | — |
| Edits a chair's composition controls | It cannot: the controls are dimmed while it sits a chair ([UI_SHELL.md](UI_SHELL.md)) | — |
| Drags the tempo, Mute, Solo, Highlight, a sound setting | As before, at once | — |

Nothing is written to a robot or a company.

### Seeing it: the `?debug` seats line

The dev overlay prints one line after the song line, from the same `seatsAt` read of the locale's robots and the
playing section's `ownIds` (roadmap 100):
`seats <lead> L · <name> 2 · <name> 3 | <lead> L · <name> 2`, each company by its first lead in roster order, a later
lead marked `L` in its place, whole names; `seats -` with nobody seated (`seatsLine` in
`src/components/debug/hudLines.ts`). The overlay reads it when React renders, so on a section's arrival bar it can
show the old seats for that bar while the engine already sings the new ones.

### The founder band

A founder (`founderIndices` in `src/systems/spawnSystem.ts`) draws its Melody fields from `FOUNDER_BANDS`
(`src/data/bands/founder.ts`) nested inside the theme's or aspect's bands by `founderBands`: Density at least 40, Note
Variance at least 3 when it is on, Pitch Repeat at most 40, and a Max Intensity that is never 0 (`lit` 1). A tighter
theme or aspect band stands, and the attack rail still caps Density after the narrowing. Spawn, the roster baseline and
the deal narrow alike; [COMPANIES.md](COMPANIES.md#the-founder-band-roadmap-99) has the callers. With the band, none of the 288
seeded company leads of the 121 sim worlds is one pitch repeated (19.4 % were before), and 86.1 % play four notes or
more on three pitches or more (51.4 % before; `npm run sketch:leads`).

## The world tune (roadmap 95)

Removed. Roadmap 95 gave each world a seeded two-bar tune that robots sang in place of their own melody, under a
Melody dial in Fleet Params. Roadmap 97's Part 1 took it out of the app: every robot played its own melody again, as
the sections above describe, until roadmap 99's company melody (above) gave a company out its lead's. Its record is spec [docs/specs/WORLD_MELODY.md](specs/WORLD_MELODY.md), spec
[docs/specs/WORLD_MELODY_B.md](specs/WORLD_MELODY_B.md) and their plans; an old save or link that carries the dial
still loads ([SESSION_STORAGE.md](SESSION_STORAGE.md#the-world-tunes-dial-and-the-journey-setting-retired-roadmaps-97-and-100)).

## The tune (roadmap 103)

Roadmap 103, the song's singers: spec [docs/specs/THE_SINGER.md](specs/THE_SINGER.md), plan
[docs/tasks/THE_SINGER.md](tasks/THE_SINGER.md). Its first slice, `tune`, writes a tune for every verse, chorus and
bridge of a song, and reads it in bars the engine can play. Its second, `cast`, says who sings it: the world's first
three freelancers are made able to, each song draws a casting, and the singers are laid beside the groups with spells of
their own ([Who sings the tune](#who-sings-the-tune)). Its third, `room`, makes room for the voice on top: the group in
front is held back on the bars the tune sounds in, the tune's singer is lifted over the band, and a phone's few places
go to the singers first ([Room on a sung bar](#room-on-a-sung-bar)). Its fourth, `harmony`, adds a part on the fuller
choruses: where a song drew a harmony, the main singer sings the tune a few chord tones away on a chorus pass that has
filled ([A fuller pass and the harmony](#a-fuller-pass-and-the-harmony)). Its fifth, `counter`, is the other added part:
where a song drew a counter-melody, the main singer sings a line worked out from the tune, under it and moving
against it, on the same passes ([The counter-melody](#the-counter-melody)). The words, the cells, the forms, the numbers
and how to read and strike the sweep are on [the tune sheet](reference/TUNE_SHEET.md); this part says how the pieces fit.

Every robot that is no singer plays as the sections above describe, but for the room the group in front gives a sung
bar.

### The grid

A tune is written chord by chord, **sixteen slots a chord** (`TUNE_SLOTS_PER_CHORD`), whatever the tempo. A slot is
`hold` sixteenths ([SONG_SYSTEM.md](SONG_SYSTEM.md#a-sections-length-the-hold-and-the-passes)): one under 80 BPM, two
from 80, four from 160. So the same chorus laid at 79 BPM and at 80 sings the same notes at the same speed in seconds,
over twice the bars. A written note starts on an even slot and is 2, 4, 6 or 8 slots long.

A cell (`TUNE_CELLS`, below) is written as **groups** of whole beats, four slots a beat (`TUNE_SLOTS_PER_BEAT`, the
chord's slots shared over `BEATS_PER_MEASURE`), and its groups are the measure's: `meterGroups(4)` is two groups of two
beats. A note may run across a beat inside its group, never out of it, so a note starts on each **strong beat**, the
first beat of a group (`strongBeats(4)` is `[0, 2]`: slots 0 and 8), and none crosses one. Every reader of a cell's
notes reads them through `cellNotes(name)`, each note's first slot and length, so the groups' shape is known only in
`src/data/tuneCells.ts` (the three helpers, pure), `src/data/tuneTables.ts` and its test (roadmap 105,
[the groundwork spec](specs/AUDIO_OVERHAUL_GROUNDWORK.md) §1.4). `meterGroups` answers four beats only: any other count
throws, for the meter work to decide.

### The style and the character

The numbers a tune is written by, and the cells and families it may draw, are a **style** (`TuneStyle` in
[`src/data/tuneStyles.ts`](../src/data/tuneStyles.ts)), not constants (roadmap 105, the groundwork spec's §1.2, §1.3).
There is one, **Hymn** (`TUNE_STYLES.hymn`), holding the numbers the tune was written by before, unchanged; the sheet
lists its fields ([the numbers](reference/TUNE_SHEET.md#the-numbers)). Its `cells` and `families` are lists of names,
and `tuneCells` picks by place in them, so their order is part of the record: Hymn's are every row of `TUNE_CELLS` and
`TUNE_FORMS` in their key order. The tune maker's functions that read a number (`tuneCells`, `writeBody`, `ideaBody`,
`landingsOf`, `writeIdea`, `writeTune`, `tuneWindow`) take the style as an argument, with no default. A tune names the
style that wrote it (`Tune.style`, the style's id), so a reader of a written tune (`tuneWindowOf`, `relanded`, the tune
sweep's checks and report) finds it with `styleOf` and needs none handed in. `counterOf` reads none.

A song's **character** picks the style (`SongCharacter`, `'hymn'` only, and `styleOf(character)`). A `Song` has one,
set to `'hymn'` by `songFrom`; a `SongSection` may have its own, and absent it is the song's (`sectionCharacter`).
`songStyles(song)` gives each tune type its style: the character of the type's first section that is no connector (as
its tune is written from that section), else the song's. `songFrom` hands its sections' plans to it before it writes
the tunes, and `songTunes` hands the finished song, so both key the tunes memo alike: `tunesOf` keys it on each type's
written progression and its style's id. Nothing draws a character yet, and nothing sets a section's: no theme key, no
stream, no pin part, no `?debug` line. A song is live state, not in a save or a link, so neither carries one.

### An idea

`src/engine/tuneMaker.ts`, pure: no store, no clock, no Tone, no GSAP. An **idea** (`Idea`) is one line over a
section type's written progression, a chord at a time, in two **cells**, a chord's rhythm in slots, two groups of two
beats (`TUNE_CELLS` in [`src/data/tuneTables.ts`](../src/data/tuneTables.ts), ten rows): the one with more notes is
its **busy cell** and plays the first phrase, the other its **plain cell** and plays the second. It walks on each
chord's **step scale** (`stepScale(role, key)`: the chord's passing scale less the notes its quality takes out, seven
notes on every chord but a sus, six on a sus; on a chord the key owns it is the key's major scale, on a borrowed chord
the chord's own), never on slot numbers: a chord's slot order is drawn per voicing, so slots would make a different
tune in each section. A note on paper (`TuneNote`) is a chord, a slot, a length and a **degree** of its chord's step
scale (0 the root, up to 6)
with an octave, the note name's own, C to B (`heightOf` gives its pitch, `toneAt` the degree of a height). A move is
counted in **steps**, along the step scale laid octave on octave by pitch (`stepDegrees`, `nearestStep`,
`stepsBetween`). The chord's four **core tones** (`coreTones`: the first four of `chordTones`, its root, fifth, third
or fourth, and first colour) are in every step scale, and a first note, an `again` start and a landing are drawn from
them.

`writeBody`, `landingsOf` and `writeIdea` write it by ten rules, in order (the sheet lists them), each number the
style's: the two cells; the first note; the **kind**, one draw (moved up, moved down, again or inverted: `kindOdds`),
which says which way the idea goes; the one **window** of nineteen semitones (`window`) the whole tune keeps inside; the
**figure** on the first chord, in the busy cell, a step or two at a time with a skip always paid back by a step the
other way (`moveOdds`) and drawn inside the window less the room the kind's second half needs; the figure again on the
first phrase's other chords, the same steps from the nearest note of each chord's own scale, then the half close; the
**second half by its kind** in the plain cell (moved by a shift of three steps or four, `leapSteps`; again from
the same or a nearby note; or inverted); the **variation**, one note of the last statement moved one step; two
landings, **home** and **in the air**, each half a chord with half a chord of rest after it (the breath); and a flat
idea drawn again, up to `TUNE_REDRAWS_MAX` times, then kept and marked `flat`. No statement makes a leap: the one the
ear hears is the shift into the second half. `writeTune(written, style, stream, taken)` gives a `Tune`: the style's
id, its family and two ideas, **A** and **B**. B is drawn on one draw of its own, `bSwapOdds` (0.4): under it B is
**the swap**, A with its cells traded (A's figure played in A's plain cell first, then in A's busy cell, its own
variation); over it B is **its own figure**, a second idea by the same rules on B's own stream with cells of its own,
starting a step over A's first note (where A falls, over the low end A came down to), and it **holds the tune's high
point by redraw**: where its peak is not over A's, B is drawn again, up to `TUNE_REDRAWS_MAX` times, the last kept and
marked `low`. A keeps the style's `aHeadroom` (2) semitones under the window's top where B is its own figure. The tune
spans nineteen semitones at most, so it always fits `TUNE_OCTAVES`. `tuneCells` draws the family, A's two cells and
B's two cells first, from the style's lists, five draws on the tune's stream whatever is used.
`tuneNeeds(tune, written, colours, letters)` says what each chord of a progression must play of the tune, which
[a chord's reserve](HARMONY_SYSTEM.md#the-back-slots) lays in its back slots before the chords are voiced. Roadmap 104
(the pitch walk, [spec](specs/THE_PITCH_WALK.md)) wrote this part of the tune maker; the cells, the forms, the
landings, the half close and the breath are roadmap 103's and did not move.

### The forms

A **family** (`TUNE_FORMS`: `sentence`, `answer`, `middle`, `halves`) has a form for two, three and four passes, a
letter a pass: `a` or `A` sings idea A, `b` or `B` idea B; a capital lands home, a small letter in the air, and the
last letter always comes home. The section keeps the passes the song form gives it, and `formFor(family, passes)`
gives the letters: one pass sings the last letter, five or more the form for four started again, its last letter a
capital.

### Which tune a section sings

`src/engine/songSingers.ts`, pure. `songTunes(worldKey, place, song)` writes the song's verse, chorus and bridge tunes,
each from its type's first section that is no connector, in the style that section's character picks (`songStyles`),
on the stream `<world>:song:<placeName(place)>:tune:<type>`, each A cell different from the others'. So a song sings
the same tunes each time it comes round, every section of a type sings its type's tune, and a tune is written from
the written progression (its key and roles), never a section's built chords. `sectionTune(worldKey, place, song,
index)` says what section `index` sings (`SectionTune`: the type, the tune and its form): its own type's tune; a
doubled chorus the form for half its passes, twice; an intro that plays the chorus's chords the chorus's A in the
`answer` family's form; an outro that plays the section before the last letter of that section's form, once, its
landings worked out again on the outro's own last chord (`relanded`); nothing for an intro or outro on a walk of its
own or a connector. The sheet tables each case.

### Read on a section's chords, in bars, in an octave

`src/engine/tuneBars.ts`, pure like the tune maker it reads.

- **On the chords.** `ideaOnChords(tune, letter, section)` reads a pass on the section's written progression and
  built chords (`TuneSection`): a note, a degree of its chord's step scale, becomes the first slot of its chord that
  holds its pitch class. With the reserve every note has one: the chord's back slots were laid with the notes its
  tune needs of it, so the tune plays whole in every section of its type. A note with none is left unsung and the note
  before does not lengthen to cover it, a guard and not a rule; the tune sweep's `slot` check lists one, and finds none.
  It gives `ReadNote`s: a slot 0 to 7 of the chord, an octave. How a slot is found is in
  [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#a-tunes-note-and-its-slot).
- **In bars.** `tuneBar(tune, style, letter, section, at, singer?)` gives the `MelodyEvent`s of one bar (`TuneAt`: the
  chord, the bar inside it and the hold; `style` the one the tune was written in, `SectionTune.style`, never looked up
  by the tune's id, since a listening board candidate's tune still says `hymn`: roadmap 106): slot `s` falls in bar `floor(s × hold ÷ 16)` on step `(s × hold) mod 16 + 1`,
  and a note of `n` slots is `n × hold` sixteenths. At a hold of 4 a note that would cross a bar line is cut there and
  struck again on the next bar's first step. Each event carries its `noteIndex`, `octave` and `sixteenths`, no rest and
  no mark; its id is `tune:<letter>:<chord>:<bar>:<k>`. A tune's note is a slot of the chord of the measure it sounds
  in, like every melody's: Melody Logic holds.
- **In an octave.** With a `singer` (`TuneSinger`: the octaves it sings in), the whole tune moves by one octave shift:
  the shift that puts the tune's one window inside the range with A's first note nearest octave 4; where none does,
  the shift that leaves the fewest notes outside, and a note still outside sounds an octave in. A singer sings in
  `TUNE_OCTAVES` (3 to 6, his at Gate T), whatever its own Octave Min and Max; a tune spans nineteen semitones at most,
  three octave numbers, so there it always fits and nothing folds (a rising idea's first note sounds in octave 4; a
  falling idea's window reaches 15 semitones under it and can set it an octave higher). With no singer the tune keeps its own octaves (the
  sweep reads it so).
- **On a measure.** `tuneBarOn(sung, section, laid, measure, singer?)` finds the pass, its letter, the chord and the bar
  inside it from the laid section's first bar and hold, as `placeIn` counts them, and calls `tuneBar`. It is
  empty before the section and past its form, and where the tune rests.

### Developed

A tune comes back as itself, calmer or busier (spec §1.7), through `tuneBar`'s `singer.position` (0 as written, under
0 calmer, over 0 busier) and `singer.floor` (the shortest note a busy change may leave, in sixteenths, as
`developmentFloor`'s). A calm change ties a note into the one before (the notes off a quarter first, then the second
and fourth quarters, the last first in each; a chord's first slot and its middle never). A busy change strikes a note
of a quarter or longer again halfway, the longest first (the strikes alone); one that would leave a note under the
floor is skipped. A pass's busy positions are those strikes alone, so a full group in front makes the tune only a
little busier; `tuneChanges` counts what there is. Nothing moves a written note's
start or pitch, or fills a rest. `tuneChanges(tune, letter, written)` counts a pass's calm and busy changes, for
`positionAtFullness`. A song sings its tune at the position **the group in front's fullness** gives it, as a group's
melody does ([Fullness to a position](#fullness-to-a-position)): as written at `FULLNESS_AS_WRITTEN` (25), calmer under
it, busier over it, on the pass's own counts from `tuneChanges`, never the singer's Max Intensity
([Who sings the tune](#who-sings-the-tune)). The sweep reads a tune as written.

### Who sings the tune

`src/engine/songSingers.ts`, pure like the rest of the file: every reader hands the song in.

- **The singers.** Three robots, the first three of the roster that are in no company, in roster order: the **main
  singer**, the **chorus singer** and the **bridge singer** (`SINGERS_MAX`, 3). The same three sing every song. A world
  seeds them able to: their Envelope and register are drawn under the guardrail (`singerBands`, `singerIndices`;
  [COMPANIES.md](COMPANIES.md#the-singer-guardrail-roadmap-103)). Who sings is read from the roster as it stands when a
  section is laid, so a freelancer moved into a company hands its place to the next; nothing re-applies the guardrail.
- **The casting.** `castingOf(worldKey, place, roster, pin?)` gives a song's `Casting`: `{ drawn, kind, join,
  singers }`. Two draws on the stream `<world>:song:<placeName(place)>:singers`, taken whatever the roster holds, so a
  song keeps its casting each time it comes round: who sings (`one`, `two` or `three` on `SINGER_CASTING_ODDS`: 0.25,
  0.4, 0.35) and the part a fuller chorus adds (`none`, `harmony` or `counter` on `SINGER_JOIN_ODDS`: 0.35, 0.4,
  0.25; kept as `join`; `harmony` and `counter` are read, by `singerPartOn`). `drawn` is the first draw; `kind` is what the freelancers allow of it
  (`three` reads as `two` with two of them, every casting as `one` with one); `singers` names the robots by cast.

  | Casting | The verse's tune | The chorus's | The bridge's |
  |---|---|---|---|
  | `one` | main | main | main |
  | `two` | main | chorus singer | main |
  | `three` | main | chorus singer | bridge singer |

  `tuneSingerOf(casting, song, index)` reads the table: an intro's tune is the main singer's, an outro's is whoever sang
  the section before it, the other types have none.
- **Laid beside the groups.** `laySingers` gives each section its `singers` (`LaidSection.singers`, a `LaidSinger`: `id`,
  `cast`, `from`, `to`, `sings` on the one cast for the section's tune and, on the main singer of a song cast two or
  three, `adds`: the part its song adds on its fuller passes, `harmony` or `counter`, laid from the casting so no reader
  draws it again). The main singer has a spell for the whole of
  every section of the song. The chorus singer has one for each section whose players are the chorus's (each chorus,
  the ending chorus, a connector or outro that borrows them: `CAST_ROWS` resolves a borrower as `castOf` does), the
  bridge singer for the bridge and what borrows its players. Nobody has one in the break. Under a thinning fade the
  tune's singer stays to the last bar and any other leaves with the first group to go, or halfway through where the
  group in front is out alone (`leaveBy`); under a master fade every spell is whole. `sings` is set where the section
  sings a tune (`tuneTypeOf`, which mirrors `sectionTune`'s conditions). A casting's singers are **not in its groups**:
  the groups are dealt from the roster without them (`dealtRoster`), since a robot has one spell in a laid section. A
  freelancer the casting does not use stays in the roster. The docking machine reads a singer's spell as a group's
  ([ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md#a-singers-spell-roadmap-103)).
- **What a singer plays on a bar** (`singerPartOn`), worked out once a measure with the measure's read:

  | The singer, on this bar | It plays |
  |---|---|
  | Cast for the section's tune (`sings`), the section sings one | **The tune's bar**: in `TUNE_OCTAVES` at its own floor, developed by the group in front's fullness; nothing where the tune rests |
  | The main singer, on a fuller pass of a chorus another singer sings, in a song whose added part is a harmony | **The harmony's bar** ([below](#a-fuller-pass-and-the-harmony)): the tune's bar moved along the chord's chord tones, note for note |
  | The same, in a song whose added part is a counter-melody | **The counter-melody's bar** ([below](#the-counter-melody)): a line worked out from the tune, under it, as written |
  | Out and not the tune's singer, on any other bar | **Its own melody**, as a robot of a group behind on its own melody: at the group in front's fullness, read at `BEHIND_VOLUME` (`singerPartsOn` in `sectionGroups.ts` gives it a part beside the groups' robots, so the path a group behind takes plays it) |

  The tune's singer is read at full level, not behind; so is a singer on a harmony or a counter-melody, on the bars it
  plays it (`partsOn`: in front, its fullness and fade as `partsAt` has them; Crawford, 2026-12-17, the harmonizing
  robot was too quiet). On its own melody it is behind. `SingerPart` is `tune`, `harmony`, `counter` or `own`. A sung bar comes first in `entriesForStep`, before a seat's and the robot's own
  (`sungBar ?? seatedBar ?? barOnMeasure`), so while a singer sings the tune its own melody does not sound; the
  note's letter is the measure's chord at its index, as for every melody.
- **The tune follows the group in front.** `sungBarsOn` develops the bar by `positionAtFullness(part.fullness,
  changes.busy, changes.calm)`, `part.fullness` the group in front's on the bar and `changes` the pass's
  (`tuneChanges`). A thin intro sings a calm tune and a full chorus a busy one, with no setting of the singer's own: its
  Max Intensity and its composition controls do not move the tune.
- **With one freelancer, and with none** (a user's worlds; a seeded world has two or more). One: the casting is `one`
  whatever was drawn, so it sings every section that sings, and nothing is added. None: no singer is laid, and in a
  section that sings, the first robot of the group in front out on the bar whose seat is a lead naming itself takes the
  tune's bar (the same `TUNE_OCTAVES`, floor and development), so its chairs follow it through the registry and
  harmonise the tune ([The company melody](#the-company-melody-roadmap-99)). Nothing is laid for it and its controls are
  not dimmed. The fallback is never read where a singer is laid.
- **The dimmed controls.** `useIsSinging(robotId)` (`src/hooks/useIsSinging.ts`) is true while the section playing has
  the robot as a singer that `sings`; it reads the laid section alone, so a singer on its own melody and the lead of
  the fallback are not counted. While it is true the seven controls a chair's dim (Density, Phrase Length, Pitch
  Repeat, Note Variance, Max Intensity, Rests and Accents) do nothing and are dimmed with their values kept (Octave
  Min and Max stay live: they set the range of its own melody, and the tune is sung in `TUNE_OCTAVES` whatever they
  say), with one
  note above them (`probe.composition.singing`, a stand-in line; [UI_SHELL.md](UI_SHELL.md)).

### Room on a sung bar

The band makes room with notes, not volume (spec §1.15; roadmap 103's `room` slice). A song with a voice on top has a
group in front playing at the fullness the song gave it, and a busy group in front over a tune buries the tune, so on
the bars the tune sounds in the group in front plays no fuller than it would as written.

- **A sung bar** (`isSungBar(world, laid, measure)`, `songSingers.ts`): a bar in which the section's tune, as written,
  is still sounding at or after the bar's ninth sixteenth (`SUNG_FROM_STEP`, 9: an event's last sounding sixteenth,
  `startStep + sixteenths − 1`, is the ninth or later). The tune is read at position 0, in its own octaves and through
  `tuneBarOn`, so the answer is the song's: the same whoever sings, however they are developed, muted or not, and
  whatever the group in front's fullness. A landing ends at its chord's middle, so the **breath's bars are the band's**:
  at a hold of 1 the landing's own bar is not sung (its note ends on the eighth), at a hold of 2 the landing's bar is
  and the breath's is not, at a hold of 4 the landing's two bars are and the breath's two are not. A section that sings
  nothing, a gap and a measure outside the section's form have none. Its `laid` is a `Pick` of `index`, `start` and
  `hold`, so it cannot read the groups, the fullness or the singers.
- **The hold** (`partsAt(section, measure, sung = false)`, `sectionGroups.ts`): on a sung bar every robot of the group
  in front (`section.groups[0]`) plays at `FULLNESS_AS_WRITTEN` (25) at the most, the smaller of its own fullness and
  25, taken after the fade has thinned it and never raised. The groups behind are not held, and `behind`, `own` and
  `fade` do not move with `sung`: **no gain is written**, so the room is in the notes and the bus levels
  `takeGroupLevels` writes are the same on both bars. A group on its own melodies in front is held the same way.
- **One reader** (`partsOn(world, laid, measure)`, `songSingers.ts`): `partsAt(laid, measure, sung)` called with
  `sung` set to `isSungBar`'s answer on every bar, so a sung bar is held and any other is as it is. The engine's measure read (`readOn`), the `?debug` busy line ([SONG_SYSTEM.md](SONG_SYSTEM.md#seeing-it-the-debug-line))
  and the busy run's fullness (`groupFullnessOn`, `totalFullnessOn`, `busyRun.ts`) all take their parts from it, so the
  three cannot read two rules.
- **The tune is read before the hold.** A singer's part (`singerPartsOn`) keeps the group in front's fullness from
  before the hold, so the tune follows the group in front as it was, not as held (spec §1.7), and a singer on its own
  melody is not held either. In a world with no freelancer the lead that sings the tune is read from `partsAt` unheld
  (`tuneParts` in `AudioEngine.ts`), its chairs following its bar as ever.
- **The level and the phone** are not here: the tune's singer's lift over the loudest other robot out, the band's dip (3 dB, a dB more for each further robot out, `singerRoomDipDb`)
  and `?floor=off` are in [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline), and the ranks that put the
  singers before the group in front on a phone's four are in
  [the budget's paragraph](AUDIO_SYSTEM.md#audio-load-budget).
- **What it costs the form.** Under Classic the busy run (`npm run sketch:busy`) reads the group in front at about 24 on
  a sung bar against 38 on the band's, and the last chorus fuller than the first in 82.5 to 82.7 % of songs with the
  rule and with or without it to within a song of 399, level with the share before the slice. Its report prints
  both ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-runs-and-the-gates)).

### A fuller pass and the harmony

Roadmap 103's `harmony` slice (spec §1.17): on a chorus that has filled, the main singer, who is out for the whole song,
sings the chorus singer's tune alongside it. Nothing new is written: it is the second chair's rule from
[A chair's part](#a-chairs-part), read on the tune's own bar.

- **A fuller pass** (`isFullerPass(song, laid, measure)`, `songSingers.ts`): a pass of a chorus (the ending chorus too)
  whose **first bar rates `FULLER_FROM_RATING` (67) or over** (`ratingAt`; 67 is the bracket in which a fourth group
  may be out). The pass is counted as `tuneBarOn` counts it (`passIndexOn`: the holds in a pass × the hold bars,
  `holdsIn`), and it is fuller on every one of its bars or on none, whatever its later bars rate, so a part added to it
  comes in on a bar line and goes on the next one. A chorus that fills as it goes has its later passes fuller; an
  ending that thins loses them. False in any section that is no chorus (a verse, a bridge, an intro, an outro, a
  connector), in the gap and outside the section's bars.
- **Who, and when.** `singerPartOn` answers `harmony` for the **main singer** on a bar where another singer sings the
  tune, the bar is in a fuller pass and the song's added part is a harmony: the singer's `adds`, which `laySingers` lays
  from the casting, what it drew (`join`) or what the pin forces ([`join:`](#under-the-switch)). A song cast `one` has
  no other singer on its chorus and lays no `adds`; a song that drew `none` lays none; one that drew `counter` lays it
  and the main singer answers `counter` in the harmony's place ([The counter-melody](#the-counter-melody)); and on any
  other pass of the chorus the main singer plays its own melody as before.
- **What it plays.** `sungBarsOn` gives the main singer `chairEvents(chord.notes, tuneBar, 'second',
  seatChair(worldKey, mainId), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones)`: the bar the tune's singer sings on the
  measure (developed by the group in front's fullness, at that singer's floor), each note moved two rungs from the
  tune's nine times in ten, one or none otherwise (`SEAT_SECOND_CHAIR_ODDS`), up or down by the main singer's own
  seeded direction, along the chord's chord tones only. So every harmony note starts and ends with the tune's note, is a
  chord tone of its bar's chord (never a passing tone), and rests where the tune rests; it is a slot and an octave like
  every note, and its letter is the measure's chord at that slot. The chair is the robot's own, the one `seatChair`
  draws on `${worldKey}:seat:${robotId}` for every robot whatever its company, so a song harmonises the same way each
  time it comes round. The harmony has no draw of its own.
- **Level.** The main singer on a harmony is read in front on the bars it plays it (at its own Volume, not
  `BEHIND_VOLUME`: `partsOn`), and is let off the band's dip; it gets half the tune's singer's lift in dB, over its own floor lift and held half the
  margin under the singer (`takeSingerLifts`): the engine's lift and the band's dip are the laid singer that **sings** the tune's, not whichever singer
  has a bar ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)). Its bar is a sung bar's entry like the
  tune's, so its own melody does not sound while it harmonises.
- **Seeing it.** The `?debug` sings line reads `harmony` after the main singer's name on a fuller pass
  ([SONG_SYSTEM.md](SONG_SYSTEM.md#seeing-it-the-debug-line)); the tune sweep names each chorus's fuller passes and
  tallies the choruses that have one ([the tune sheet](reference/TUNE_SHEET.md#reading-the-sweep)). Under Classic's 103
  worlds 573 of 901 choruses have a fuller pass (63.6 %), and 1,443 of 2,665 chorus passes are fuller; the share of
  choruses that are fuller and carry a harmony is smaller, since only a song cast two or three that drew `harmony` adds
  one (Results, "Gate S, harmony").
- **What it costs.** About 26 µs on a measure a harmony is sung on, 6 to 7 µs over every measure of Kryndara's opener,
  once a measure; the step is a map read as before.

### The counter-melody

Roadmap 103's `counter` slice (spec §1.18): in a song that drew `counter`, the main singer sings a second line on the
chorus's fuller passes, in the harmony's place. A harmony is the tune moved along the chord; a counter-melody is a
line of its own, **worked out from the tune** a half chord at a time, with no draw and no development. Who sings it,
and when, is the harmony's rule exactly: `singerPartOn` answers `counter` for the main singer (`LaidSinger.adds`) on a
bar where another singer sings the tune and the bar is in a fuller pass ([above](#a-fuller-pass-and-the-harmony)); the
pin's `join:counter` forces it ([Under the switch](#under-the-switch)).

- **The paper line** (`counterOf(idea, landing, written)`, `tuneMaker.ts`, pure and taking no stream). The tune is the
  idea's notes and the landing the pass ends on (`home` for a capital letter, `air` for a small one); the result is
  `TuneNote`s, a chord, a slot, a length and a degree of the chord's step scale (always a core tone) each, in the tune's
  own octaves, in order. Five rules:
  1. **It moves where the tune holds.** In a half chord (eight slots) where the tune starts one note or none (a long
     note, the landing, the breath) it plays two notes of 4 slots.
  2. **It holds where the tune moves.** In a half chord where the tune starts two notes or more it plays one note of 8
     slots. Every half of every chord is filled, the landing's and the breath's too.
  3. **Its notes are core tones of the chord, under the tune.** The first is the nearest core tone
     `TUNE_COUNTER_UNDER_MIN` (3, a third) semitones or more under the **lowest** note the tune sounds while it plays:
     the note sounding as it starts and every note the tune starts before it ends. In a rest the tune's last note is
     read.
  4. **It moves against the tune.** Each later note is taken from the one before, as its nearest core tone on its own
     chord's four core tones (so a chord change is never read as a move), and goes to the next core tone down where
     the tune went up since that note, the next up where it went down, the same one where it stayed. Then the bound: where that would be
     within a third of the lowest note the tune sounds while it plays, or over it, the note is the nearest core tone a
     third or more under instead. The move comes first and the bound second, so it never crosses over the tune: not
     at its start and not while it holds (Crawford's ruling at the review of Tasks 66 to 71; as first built it was
     bounded by the note sounding as it starts, and over 3,600 probed passes 29 % sounded level with or over the tune
     for part of a held note).
  5. **In the breath** (after the landing's last slot) the move is the next core tone down, every note, whatever the tune does: the
     two notes walk down, so the answer is heard under the band.
- **In bars** (`counterBar(tune, style, letter, section, at, tuneRange, ceiling)`, `tuneBars.ts`, the style as
  `tuneBar` takes it; `counterBarOn` in
  `songSingers.ts` finds the pass, the chord and the bar as `tuneBarOn` does). `counterOf` is read on the section's
  chords by the tune's own reader and cut into bars by the tune's own cutter, so a note across a bar line at a hold of
  4 is cut and struck again, and every event has a `noteIndex` of 0 to 7 inside its bar; its id is
  `counter:<letter>:<chord>:<bar>:<k>`. It is not developed, so the group in front's fullness does not move it.
- **Its octave** is the tune's as its singer sings it: the shift the tune takes in `tuneRange` (`TUNE_OCTAVES`, 3 to
  6), so "under the tune" is true in sound. Only the top folds it: where that would put a note over `ceiling` (the
  highest octave its singer sings; `sungBarsOn` hands octave 6) the whole pass sits the fewest octaves under that bring
  it in. The pass is never folded up into a range's floor, which would sound level with or over the tune. **Out of the
  bass** (Crawford's ruling at the same review): a note that would sit under the range's floor (octave 3) jumps up an
  octave, or the octaves that reach the floor, the same core tone (`counterOf`'s `floor`, which `counterBar` works
  out from the range and the tune's shift), where it still sits a third under the lowest note the tune sounds in its
  span; where it cannot it is left out, a rest. The line is the one the rules write, so a note that jumps does not move
  the notes after it, and the breath's walk down jumps up where it reaches the floor and goes on down. Over 3,600
  probed passes that leaves out 0.4 % of the notes (the first build, a rest for every note under the floor, left out
  7.3 %), 150 of 36,000 half chords silent (it was 5.4 %), and 5 passes without the breath's notes (it was 700). With
  every singer in octaves 3 to 6 the ceiling never bites in the app today.
- **What the main singer plays.** `sungBarsOn` gives it `counterBarOn(...)` in the harmony's place, under the
  harmony's conditions: it needs the tune's singer to have a bar, but the counter-melody is written from the tune as
  written, not from that bar, so it is the same whatever the group in front's fullness. A harmony and a counter-melody
  are never sung together: a song draws one added part.
- **Level and room.** As the harmony's: the main singer is read in front on the bars it plays it, is let off the dip,
  and gets half the singer's lift (as the harmony's); the lift and the band's dip are the singer that sings the tune's
  ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)). The room rule reads the tune, never the counter-melody.
- **Seeing it.** The `?debug` sings line reads `counter` after the main singer's name on a fuller pass
  ([SONG_SYSTEM.md](SONG_SYSTEM.md#seeing-it-the-debug-line)), with no change to the line.
- **What it costs.** About 48 µs on a measure a counter-melody is sung on, 8 to 9 µs over every measure of Kryndara's
  opener, once a measure; the harmony's was about 26 µs on a machine about twice as slow, so the pairs are not
  compared across runs (Results, "Gate S, counter").
- **How often it is heard.** Under Classic's 103 worlds 250 of the 1,443 fuller passes carry a counter-melody, in 102
  of 901 choruses (11.3 %): the rarer part, since a song draws it 0.25 of the time against the harmony's 0.4.

### Under the switch

`pin=sing:<n>` makes robot `n` of the roster (in order, 1 the first) the song's one voice: the casting is `one` and its
main singer is that robot, a company's member too, out for the whole of every section of every song, so it sings by the
path above ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)). A pin never changes a robot's sound, so the guardrail is not
applied to it. `cast:one|two|three` stands in for the first draw of every song (`kind` is still what the freelancers
allow of it). `join:none|harmony|counter` stands in for the second draw of every song, the part its fuller choruses add
(`pin=cast:two,join:harmony` plays a harmony on every fuller pass of a chorus a second singer sings); beside a `sing`
it is ignored, a song of one voice adding nothing. With no pin the world's own casting stands. The engine works the sung bars out once a measure, on the
measure's read (`MeasureRead.sung`, by robot id, each bar built by `sungBarOf` and known by its events), and
`entriesForStep` plays a robot's **sung bar first** (`melodyRegistry.ts`). So a lead handed the tunes is followed by its
chairs, as any lead's bar is; a Click Track robot plays the click. A sung entry is at level 0 and unaccented.

## Constants of Interest

- `PERFORMANCE_MIN = 0`, `PERFORMANCE_MAX = 100` (`src/constants/index.ts`) — the shared range of Dynamics, Rests and Accents.
- `DEFAULT_DYNAMICS = 50`, `DEFAULT_RESTS = 0`, `DEFAULT_ACCENTS = 0` (`melodyGenerator.ts`) — what a robot with the field absent plays (since roadmap 58 R2a, 50 no longer reproduces the pre-50.5 velocity spread: half the notes move by up to ±0.15 around 0.6).
- `REST_MIN_FRACTION = 0.25`, `REST_SPAN = 0.5` — a rest removes between a quarter and three quarters of the note.
- `ACCENT_TIER_2 = 34`, `ACCENT_TIER_3 = 67` (`src/engine/articulation.ts`) — where the third and fifth marks unlock.

- `RHYTHMIC_DENSITY_MIN = 0`, `RHYTHMIC_DENSITY_MAX = 100` (`src/constants/index.ts`) — the shared 0-100% fill-rate range. Was `4`/`12` (an onset count) before this phase.
- `RHYTHMIC_MOTIF_LENGTH_MIN = 0`, `RHYTHMIC_MOTIF_LENGTH_MAX = 8` (`src/constants/index.ts`) — the shared `ToggleValue.value` range for Motif Length. `RHYTHMIC_MOTIF_LENGTH_MAX` was `16` before the Pitch Repeat phase; `RHYTHMIC_MOTIF_LENGTH_MIN` was `1` before docs/specs/STEPPER_TO_SLIDER.md, which extended it down to `0` — `value === 0` is now the off state (`active` derives from `value > 0`), reversing an earlier `0`→`1` migration (see the `NOTE_VARIANCE_MIN` line below, which made the same reverse move).
- `NOTE_VARIANCE_MIN = 0`, `NOTE_VARIANCE_MAX = 8` (`src/constants/index.ts`) — the shared `ToggleValue.value` range for Note Variance. `NOTE_VARIANCE_MIN` was `0` before the Pitch Repeat phase (`0` meant "off" directly), then `1` once that phase moved "off" onto `active: false` alone (`value` itself never needed to reach `0`), then back to `0` under docs/specs/STEPPER_TO_SLIDER.md — `value === 0` is once again the off state, but this time `active` is a *derived, enforced* consequence of `value > 0` rather than an independently-settable flag with its own now-reachable-again `value: 0` floor.
- `DEFAULT_RHYTHMIC_DENSITY = 50` — a clean round mid-point of the new percentage range (was `8`, out of the old `4-12` range).
- `DEFAULT_RHYTHMIC_MOTIF_LENGTH = { active: true, value: 8 }` — behavior-preserving with the pre-refactor always-tiling-at-8 default (motif tiling had no off switch before the Pitch Repeat phase). Already satisfies `value > 0 ⟺ active`, unchanged by docs/specs/STEPPER_TO_SLIDER.md.
- `DEFAULT_NOTE_VARIANCE = { active: false, value: 0 }` — was `{ active: false, value: 1 }`, which violated the `value > 0 ⟺ active` invariant docs/specs/STEPPER_TO_SLIDER.md introduces; `value: 0` is both invariant-correct and still behavior-preserving with the pre-Pitch-Repeat `noteVariance === 0` default.
- `PITCH_REPEAT_MIN = 0`, `PITCH_REPEAT_MAX = 100` (`src/constants/index.ts`) — the shared 0-100% lock-strength range.
- `DEFAULT_PITCH_REPEAT = 0` — the neutral/off state (unlike the other three defaults, `0` isn't a mid-range compromise; it's what makes generation at the default statistically indistinguishable from having no Pitch Repeat).
- `DEFAULT_SUBDIVISIONS = 16`
- Fullness (`src/constants/index.ts`; roadmap 100): `FULLNESS_AS_WRITTEN = 25` (Crawford's, the spec's Q7), the
  fullness that plays a melody as written; `JOURNEY_INTENSITY_MAX = 16`, the sixteen notes a measure can hold, Max
  Intensity's top; `DEFAULT_JOURNEY_MAX_INTENSITY = 0`; the performance's `JOURNEY_CALM_VELOCITY_CUT = 0.4`,
  `JOURNEY_BUSY_LENGTH_CUT = 0.4` and `JOURNEY_BUSY_ACCENT_GAIN = 0.5` (first cuts kept on Crawford's listen,
  2026-11-19); `OWN_ODDS_MIN = 0.1` and `OWN_ODDS_MAX = 0.9`, a company behind's odds of its own melodies. The walk's
  six constants (`JOURNEY_HOME_ODDS`, `JOURNEY_MIN_MOVE`, `JOURNEY_TIME_LEAN`, `JOURNEY_DROP_ODDS`,
  `JOURNEY_DROP_MIN_MOVE`, `JOURNEY_TIME_MAX`), `DEFAULT_JOURNEY` and `JOURNEY_SETTINGS` went with it.
- `OCTAVE_JUMP_CHANCE = 0.15` — before each note after the first, the chance the melody jumps to another octave: any octave
  inside Octave Min–Max other than the one it is in, near or far, picked evenly. Until 2026-11-13 a jump went only to an octave
  more than one away: in the three-octave registers a melody that started at an edge leapt straight to the other edge and never
  played the middle (a hollow note cloud), one that started in the middle never jumped, and a two-octave range never jumped.
- The tune (`src/constants/index.ts`; roadmap 103, first cuts for Gate T): `TUNE_SLOTS_PER_CHORD = 16`,
  `TUNE_OCTAVES = [3, 6]` (his) and `TUNE_REDRAWS_MAX = 20`; `TUNE_SLOTS_PER_BEAT = 4` is worked out from the first in
  `src/data/tuneCells.ts`. The numbers a tune is written by are its style's, Hymn's record `TUNE_STYLES.hymn` in
  `src/data/tuneStyles.ts` (roadmap 105 moved them there as they stood): from roadmap 103, `startOdds`, `moveOdds`,
  `window = { behind: 4, ahead: 15 }` (his), `halfCloseSlots = 4`, `landingSlots = 8` and `spanMin = 5`; and, from
  roadmap 104 (the pitch walk), `kindOdds` (0.35, 0.15, 0.25, 0.25; his), `leapSteps = { fourth: 3, fifth: 4 }`,
  `leapOdds.fourth = 0.8`, `againSameOdds = 0.5`, `varyOdds.last = 0.5`, `aHeadroom = 2` and `bSwapOdds = 0.4` (his;
  the rest first cuts); each, with the cells and forms, on [the tune sheet](reference/TUNE_SHEET.md#the-numbers).
- The singers (`src/constants/index.ts`; roadmap 103, first cuts for Gate S): `SINGERS_MAX = 3`, the singers a song
  casts and the freelancers made able to sing; `SINGER_CASTING_ODDS = [0.25, 0.4, 0.35]`, a song's draw of one, two or
  three voices; `SINGER_JOIN_ODDS = [0.35, 0.4, 0.25]`, its draw of the added part (none, harmony, counter);
  `FULLER_FROM_RATING = 67`, the rating a chorus pass's first bar must reach to be fuller (first cut for Gate S,
  harmony); `TUNE_COUNTER_UNDER_MIN = 3`, the semitones (a third) a counter-melody's note stays under the tune's
  sounding note (first cut for Gate S, counter).
- `DURATION_UNIT_VALUES`: `[[1,'16n'], [2,'8n'], [4,'4n'], [8,'2n']]` — grid-unit lengths used to weight `pickDurationForGap()`'s choice (weight = unit value, so `2n` is ~8x more likely than `16n` whenever both fit)

## Integration at Spawn

```typescript
import { composeRobotMelody, melodyWorldKey } from '../engine/regenerateMelody';

// What spawnRobot does (and regenerateMelody after every edit): the composition stream on the robot's
// own seed, the rhythm and performance streams on the world and the rhythm shape, stamps applied.
const melody = composeRobotMelody(
  {
    compositionSeed,
    octaveRange: [2, 5],
    rhythmicDensity: 60,                              // 60% fill rate
    rhythmicMotifLength: { active: true, value: 8 },  // tile an 8-step cell across the measure
    noteVariance: { active: true, value: 2 },         // weighted slice of 2 notes
    pitchRepeat: 0,
    rests: 20,
    accents: 40,
  },
  melodyWorldKey(localeId),                           // `${x}:${y}`
);
```

`spawnRobot` stores the melody on the robot and registers it with AudioEngine (`registerRobotMelody`), which consumes it
via a step registry keyed by `startStep`.

**Where the five Melody fields come from (roadmap 57, the band table; `docs/specs/OFF_SCREEN.md` assumptions 15, 21, 22).** `robotFieldDerivation.ts`'s `deriveMelodyFields(noiseMap, spawnIndex, bands, attackSeconds)` is the one derivation of `rhythmicDensity`, `rhythmicMotifLength`, `noteVariance` and `pitchRepeat`, and since roadmap 92 Max Intensity, `journeyMaxIntensity` (its own two draws, [Max Intensity](#max-intensity); what follows here is the other four) — at spawn, in the regenerated baseline a save is diffed against, and in the aspect deal. Each is an even draw (`getUniformSeededVal`) from the robot's own spawn index at its dataId (`robot.rhythmicDensity`, `robot.rhythmicMotifLength.active`, `robot.noteVariance.active`, `robot.pitchRepeat`), into a **band** read at the point of the draw: Density and Pitch Repeat from a range band, the two toggle fields through `seedToggleValue(raw, band)` from a `ToggleBand` (`{ offShare, min, max }`: a draw under `offShare` lands the field off, 0; the rest maps uniformly onto the whole numbers `min..max`). The bands are the world's theme's — `getBand(key)` from `src/data/bands/loadingContext.ts`, Classic's `{ 0–100 }`, `{ 0.15, 1–8 }`, `{ 0.15, 1–8 }` and `{ 0–100 }` (`classic.ts`) unless the theme's column moves Density — or, for a robot the deal gave a **Melody aspect** (Hypnotic, Mechanical, Wandering; `src/data/bands/aspects.ts`), that aspect's column over `resolveBands(theme, { melody: aspect })`: the same draws re-derived into the aspect's four bands, so a dealt robot is exactly what it would have been had it spawned under the aspect, and `Robot.loadedUnder.melody` records which. The deal itself — which robots, by company — is in [COMPANIES.md](COMPANIES.md)'s "The deal"; the bands per theme and aspect are tabled in [reference/ROBOT_DATA_GRID.md](reference/ROBOT_DATA_GRID.md). `applyAspectDeal` regenerates each dealt robot's melody from its new fields (`regenerateMelody`, re-registered with the engine) in `initializeLocale`, right after `spawnInitialCompanies`. A hand edit still goes through `applyDensity` and its siblings and is saved as an override, exactly as before; the aspect only moves where a fresh robot starts. A company member draws none of the five: it inherits its founder's at spawn, and the deal derives them at its founder's index ([COMPANIES.md](COMPANIES.md), "A seeded company is a family").

**The attack rail (2026-11-05).** A slow attack on dense notes never climbs: Tone restarts each note's attack from the envelope's current level, so a 1.14 s attack on back-to-back sixteenths reaches about a tenth of its peak per note and plays as a quiet, dull click (Solar Nomad, `?seed=bbng7yv2&x=21&y=-188`, density 88). So the density draw reads the robot's attack: `deriveMelodyFields(noiseMap, spawnIndex, bands, attackSeconds)` draws Density over `audibleDensityBand(band, attack, bpm)`, which caps the band where the mean gap between notes (100 ÷ density sixteenths, density being a fill rate) carries a linear attack to `ATTACK_REACH_SHARE` (0.5, `src/constants/index.ts`) of its peak. The gap is measured at the top of the theme's `bpm` band, the fastest tempo the world can seed, so the rule holds at any seeded tempo without tying a robot to the Attenuation Style that seeds the tempo (robots seed from coordinates alone). Under Classic's 40–100 BPM the cap is 30 ÷ attack: attacks to 0.3 s leave 0–100 whole, Solar Nomad's 1.14 s seeds 0–26. A cap under the band's bottom collapses the band onto the cap, so the rail wins over a dense theme or aspect. The draw stays even inside the narrowed band, at the same dataId. Envelope is drawn first at spawn, so nothing moves in the draw order; the deal derives Envelope before Melody for the same reason, and a robot dealt an Envelope option without a Melody one re-draws its density alone (`deriveRhythmicDensity`) under the theme's band against the dealt attack, its other Melody fields standing; `applyAspectDeal` regenerates its melody only when that moves the density. A company member takes its founder's attack and density together. It is a loading rule only: a hand edit of Density or Attack goes anywhere, and a tempo edit re-checks nothing. Measured over 12,000 Classic robots, it moves the share at density 25 or under from 26 % to 66 % and at 75 or over from 25 % to 7 % (Crawford: "it sounds fine now").

## Playback Integration

The playback layer plays each measure's melody: the registered home melody, developed for that measure at its group's fullness ([Fullness](#fullness-roadmap-100); the engine's read is in [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline)), or, for a robot seated under a company's first lead, that lead's bar, moved for a chair ([The company melody](#the-company-melody-roadmap-99)). It uses the melody events as index-based cues and applies the chord of the note's own measure (`chordAt(song, measure, env).notes`: the chord the section that measure falls in plays, [SONG_SYSTEM.md](SONG_SYSTEM.md#the-chord), [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md)) at scheduling time. The generator itself only produces the event structure; the actual pitch is resolved by the engine when the note is scheduled. An event's `rest` and `mark` are resolved there too (`resolveArticulation` in `stepNotes`, which `processMelodyStep` calls): a shortened note is scheduled as seconds at the live tempo, floored at `MIN_SOUNDING_SECONDS`, and a mark's velocity factor rides the `accentMultiplier` beside the motif-group accent — see [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#note-resolution-pipeline).

`AudioEngine`'s playback scheduler ticks on `'16n'` — 16 ticks per measure — so the 16 `startStep` slots this generator produces map 1:1 onto a single measure, exactly matching the "one measure, 16 subdivisions" model above. (This alignment was previously broken — the scheduler ticked on `'8n'`, stretching every melody's loop to 2 measures at half the tuned density — and was fixed to match this generator's model rather than the other way around.)

**Step 1 is the measure's first sixteenth, read from the clock** ([specs/ONE_MUSIC_CLOCK.md](specs/ONE_MUSIC_CLOCK.md) §4.4). The tick starts on the sixteenth grid and each firing reads its step from the transport's tick count at its own time (`positionAt(time).step`, [BEAT_CLOCK.md](BEAT_CLOCK.md#the-music-position)), not from a count of firings. So step 1 always lands on the bar, the palette changes with it, and a lost or late firing cannot shift the steps after it. Registered before the transport starts, the tick's first firing is measure 0, step 1, and no step of the first measure is lost. (Until that change a step counter ran from wherever the transport was when the tick registered, so step 1 sat 0.87 to 1.87 sixteenths after the bar; backlog 83.)

### Click Track (testing aid)

`AudioEngine.registerRobotMelody(robotId, melody)` — the one funnel every melody-registration call site shares (spawn, a Density/Motif Length/Note Variance/Pitch Repeat/Octave Range edit, the deal and a restored session) — ignores its `melody` argument entirely and substitutes a fixed pattern (`src/engine/clickTrack.ts`'s `buildClickTrackMelody`) whenever the robot's own `clickTrackActive` flag (`Robot.ts`) is true: a straight sixteenth on every step, `startStep` 1 to 16, each beat's four on its own noteIndex (`0000 1111 2222 3333` into the measure's palette), all at the robot's lowest octave except step 1, an octave up. So the step, the beat (a change of note) and the downbeat (the high note, where the palette changes every second measure) can each be heard. The override is enforced at that single funnel rather than at each call site, so nothing — including melody changes a user never directly triggered, like the deal's regeneration — can silently fall back to the real melody while the toggle still reads as on. Fullness does not develop a Click Track robot: the engine plays the registered click pattern at every measure, at level 0. Toggled from the last row of Composition > Rhythm & Melody, per robot on the robot screen and broadcast to every member on the company and All Probes screens (`useCompanyOptions`); purely a timing-by-ear testing aid, not part of a robot's generated melody. The toggle itself only renders behind `DEV_TUNING` (`CompositionSections.tsx`'s `CompositionRhythmMelodySection`), so it's unreachable in a production build.

## Testing Notes

The current tests cover:
- deterministic generation with `seed` or `rand`
- duration selection through `pickDurationForGap()` (never exceeds the available gap, weighted toward longer durations)
- onset construction through `buildMotifOnsets()`
- the density→onset-count floor of 1 (a `rhythmicDensity` roll of `0` never produces a silent melody), in both the scatter and tiled branches
- exact rounded onset counts at representative density percentages (100/50/25%) against the full measure
- identical per-window onset counts when Motif Length tiling is active (no remainder skew across repeat copies)
- Note Variance's `active: false` branch producing genuinely unweighted selection, distinct from the old always-weighted default
- `onsetCount` being rejected at compile time (`@ts-expect-error`)
- `buildMotifOnsets()`'s tail-cell pass: `M` values `1/2/4/8` unaffected (regression guard), `M` values `3/5/6/7` gain tail onsets that are a subset of the base motif's own positions and survive the overshoot-trim branch
- `computePitchLockPlan()`: `pct: 0` → all false, `pct: 100` → full lock (float-safety guard), monotonicity across a `0-100` sweep, determinism, seed-dependent (not always position-0-first) lock order, and tail-repeat exclusion for positions `>= tailLength`
- `generateMelodyForRobot`'s Pitch Repeat wiring: gating when Motif Length is off, no `pitchLocked` events at `pitchRepeat: 0`, full-lock verbatim repetition at `pitchRepeat: 100`, and Note Variance's uniqueness cap staying unaffected by locked copies
- `buildSeededComposition`: determinism (same `compositionSeed` + attrs → identical sequence), independent sensitivity to each of its six inputs, drop-in validity as `generateMelodyForRobot`'s `opts.rand`, and a `Math.random` spy confirming zero incidental randomness (`melodyGenerator.test.ts`)
- `rhythmShape`: densities that round to one count are one shape, an inert motif length is not part of it, and it is the count the generator plays; `buildSeededRhythm` / `buildSeededPerformance`: the same world and shape give the same stream (another density of the same shape included), a world or shape change a different one, and note variance, pitch repeat and octave never enter it; `rhythmRand`: one rhythm stream with two composition streams gives the same onsets and lengths and different notes, and two literal parity pins hold the one-stream melody (`melodyGenerator.test.ts`)
- `regenerateMelody.test.ts`, "the rhythm stream": only a rhythm setting moves the rhythm (B7), and in one world one shape is one rhythm (robots with different seeds play the same onsets, lengths and stamps, with their own notes)
- Spawn-time/edit-time unification: `spawnSystem.test.ts` proves a spawned melody exactly matches a rebuild from its stored fields (`buildSeededComposition` on its seed, `buildSeededRhythm` and `buildSeededPerformance` on its world's coordinates) and that a same-coordinates replay reproduces it; a capstone test there also proves `regenerateMelody`, called on a freshly spawned robot with zero attribute changes, reproduces the exact spawn melody (no first-edit ratchet) — the core acceptance criterion for Phase 31
- `regenerateMelody.test.ts`: determinism across repeated calls, the "edit then revert" case, and two robots with identical attributes but different `compositionSeed` producing different melodies
- `spawnSystem.families.test.ts`: over the 121 grid worlds, every company member plays its founder's onsets, lengths and stamps exactly, and most members' notes differ from their founder's
- `sessionDiff.test.ts`: a save → edit → wipe → load round trip reproduces a robot's exact melody, not just its attribute values
- Fullness (roadmap 100; each new rule mutation-checked, the runs in [docs/tasks/HOW_BUSY.md](tasks/HOW_BUSY.md)'s tasks and Results). The walk's tests (`melodyJourney.test.ts`) went with it.
  - `melodyDevelopment.test.ts`: the floor, each busy phase and the calm ties, the roadmap 92 spec's worked example, `calmLimit`, `eventSixteenths`; the octave jumps (up from 1, 4 and 5, down otherwise, inside the range, half the candidates, none with no range); the shifts holding their directions; a different path each trip (one path per key and trip, the order from the key and the trip and never the seed, so two seeds play one rhythm; the two thresholds starting either way; the same calm floor whatever the order); `positionAtFullness` (as written at 25, the two sides scaled and rounded half away from it, Max Intensity 0 thinning under 25 and as written from it, a one-note melody, the calm side not capped); `levelAtFullness` (−1, 0 and 1, a straight line each side, never turning back); `developmentOptionsOf` (the floor at the bpm top, the seed, the range, Max Intensity and their defaults, no variation); `groupPath` (keyed on the world and the company, the place as its trip, the fleet's for a freelancer, one company's members making one set of changes, another place, company or world another order); `melodyDevelopment.worlds.test.ts` sweeps the 121 sim worlds' home melodies from the calm floor to past the last fill (no overlap, nothing outside the bar or under the floor, one change per position, every home note on its slot until the shifts, the same events and ids for the same inputs, the calm floor below it)
  - `melodyRegistry.test.ts`, "a robot plays its part": as written at 25, the oracle bar at every fullness, Max Intensity 0, two members of a seeded company making the same rhythm changes, the level and the floor on the entries (A13), no part as written at level 0 (A14), the path from the company and the place, a bar built once while its position holds and the positions kept, and a store edit (Max Intensity, the company, the attack, the octave range) heard on the next read; a chair following its lead's bar at the lead's part (A19)
  - `harmonySystem.test.ts`: `stepInPalette` (the next pitch class, the octave across B to C, the turn back at the octave range)
  - `AudioEngine.test.ts`: with no song every robot plays as written whatever its Max Intensity; a Click Track robot never developed; a step plays each robot at its group's fullness on the song's path, one in no group as written; one bar ahead of the tick the engine lays the next section itself, at its own tempo and in the installed theme's map; the bar being played keeps its parts; `killAll` forgets the reads; the performance following the group's level (a sparse group quieter at its written length, a busy group shorter at Max Intensity 0 too, never under the floor, accents deeper, every bar of a ramp moving where the melody waits); a home note keeping its accent, rest and mark and an added note none; a company on its own melodies has no seats
  - `companySeats.test.ts`: `seatsAt` with `onOwn` (no seat for a robot in it, the rest of its company seated among themselves, no set or an empty one as before)
  - Max Intensity's seeding (`robotFieldDerivation.test.ts`, `spawnSystem.test.ts`, `aspectDeal.widened.test.ts`), the store's normalisation (`localeStore.test.ts`), the control and the broadcast (`CompositionSections.test.tsx`, `RobotScreen.test.tsx`, `useCompanyOptions.test.ts`) and the save and the link, with Journey's `journey` and `jy` ignored (`sessionDiff.test.ts`, `worldDiffCodec.test.ts`)
- The tune (roadmap 103, the `tune` slice; each rule mutation-checked, the runs in [docs/tasks/THE_SINGER.md](tasks/THE_SINGER.md)'s Results)
  - `tuneTables.test.ts`: the tables' own rules (ten cells of 2, 4, 6 or 8 slots, each cell's groups in beats the measure's, two of two, so it fills sixteen and a note starts on each strong beat; four families, each a form for two, three and four passes ending on one capital)
  - `tuneStyles.test.ts` (roadmap 105): every style names only real cells and families, its cells of two note counts or more, its odds adding up to 1, filed under its own id and read-only; `styleOf`; Hymn's lists the whole of the tables in their key order, Hymn's numbers pinned; `tuneCells.test.ts`: `cellNotes` for each cell (its starts and lengths written out by hand), `meterGroups` and `strongBeats` at four beats, `meterGroups` throwing at three, five and six
  - `tuneMaker.test.ts`: the core tones, the step scale and the steps on it, the five draws, each of the ten rules (the kinds, the window, the figure and the figure again, the variation), B (its own figure and its high point by redraw, the swap), `tuneNeeds`, `relanded`, `formFor`; an idea read on chords, `tuneBar` at a hold of 1, 2 and 4 (every note a slot 0 to 7 inside its bar), the octave shift, the calm and busy changes and the floor; sweeps over hundreds of seeds (`relanded`'s cases are here too)
  - `songSingers.test.ts`: `songTunes` (the streams, the cells chained), `sectionTune` for every case on the sheet, `tuneBarOn`, `sungBarsOn` under the pin and with none; the 121-world grid read at each hold
  - `melodyRegistry.test.ts`, the sung bar: played first, a chair following it, a Click Track robot playing the click, an empty bar playing nothing; `AudioEngine.test.ts`, "a sung bar under the pin": the measure's read carries it and a sung note is pitched on its own measure's chord
- Room (roadmap 103, the `room` slice)
  - `songSingers.test.ts`: `isSungBar` at a hold of 1, 2 and 4 (the landing's bar, the breath's), a section that sings nothing and the gap, and an answer that does not move with who is cast; `partsOn` on a sung bar and on the breath's
  - `sectionGroups.test.ts`, "partsAt on a sung bar": the group in front at 25 or under, a group behind with its own, a fullness under 25 not raised, `behind`, `own` and `fade` unchanged, a singer's part from before the hold
  - `AudioEngine.test.ts`, "the group in front makes room on a sung bar": the measure's read holds the group in front on a sung bar and not on the breath's, writes no bus gain for it, and the tune keeps the fullness from before the hold; `hudLines.test.ts` the busy line's `room` mark and the sings line; `busyRun.test.ts` the sung rows and the last chorus with and without the rule
- The harmony and the counter-melody (roadmap 103, the `harmony` and `counter` slices; each rule mutation-checked)
  - `songSingers.test.ts`: "Task 61: isFullerPass" (a chorus pass whose first bar rates 67 or over, the pass counted as `tuneBarOn` counts it, any other section and the gap false); "Task 62: the harmony" (the main singer's bar as `chairEvents` of the tune's bar at the role `second` with its own `seatChair`, on from the pass 67 opens on and off when it opens on 66, every note starting and ending with the tune's and a chord tone, octaves 3 to 6, nothing added in a song cast `one` or that drew `none`, the part laid and never drawn again, inside the main singer's spell); "Task 68: the counter-melody" (the main singer's bar on a fuller pass of a song that drew `counter` is `counterBarOn`'s, its own melody on any other pass, each pass's own letter, the same bar at any fullness, `join:counter` forcing it, a song that drew `harmony` still on the harmony)
  - `tuneMaker.test.ts`, "Task 66" to "Task 68": `counterOf`'s rhythm (two notes of 4 where the tune starts one or none, one of 8 where it starts two or more, every half filled, no stream), its tones (a core tone a third or more under the tune and never over it, the next core tone down where the tune goes up, the bound after the move, the breath walking down) and `counterBar` (inside its bar at a hold of 1, 2 and 4, cut and struck again at 4, the tune's octave and the ceiling); 200-seed sweeps over three progressions, both ideas and both landings
  - `tuneSweep.test.ts`, "Task 63: the fuller passes": a chorus line's fuller passes, counted from 0 as the rating of each pass's first bar says, and the part its song adds, and the tallies and report of them; `hudLines.test.ts` the sings line naming the main singer's `harmony` and `counter` on a fuller pass and `own` under 67
