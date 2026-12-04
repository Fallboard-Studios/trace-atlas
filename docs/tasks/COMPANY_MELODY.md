# Implementation Plan: The Company Melody — a company sings its lead's melody by seat

Source spec: [docs/specs/COMPANY_MELODY.md](../specs/COMPANY_MELODY.md) (approved by Crawford 2026-12-03, its five
questions answered on their defaults: "defaults are fine for all five"). Source intent:
[docs/intent/company-melody.md](../intent/company-melody.md). Roadmap
[99](../todo/roadmap.md#99-the-company-melody-a-company-sings-its-leads-melody-by-seat); Stage 2 of
[plan.md](../todo/plan.md); step 2 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order).

**Status:** plan written 2026-12-03 from the spec as it stands, and approved the same day with the spec: Crawford
took the five defaults (Q1 one branch, Q2 dim Rests and Accents, Q3 the first-cut floors for Gate A, Q4 the one
CLAUDE.md line, Q5 the lift over the lead's own chairs), "defaults are fine for all five". No question is open. Every
code claim below was read on `docs/company-melody-intent` (on `main` at d0691445) the same day; the chair rule's
source was read on `feature/world-melody-c` (62e50256), the parts bin. Built on `feature/company-melody`: Phase 1
(Tasks 1 to 3) and Phase 2 (Tasks 4 to 9), stopped at Gate A (Checkpoint B) on 2026-12-03. Gate A answered the same
day (Results, "Gate A decisions"): floors and tables kept, a Pitch Repeat ceiling of 40, a later lead sings the first
lead's melody. Task 10 built the first two the same day (the chord-pulse count now 0). Phase 3 (Tasks 11 to 16) built
the same day, stopped at Checkpoint C for Crawford's review. Phase 4 (Tasks 17 to 20) built the same day, stopped
at Gate B (Checkpoint D): the cost bar missed (Results, "Task 20"), the browser runs seen, not heard. Gate B passed
the same day, nothing moved; on the cost he chose a memo of a chair's `seatChair` (Results, "Gate B"), built as Task
21 (about 6.5 µs a chair off; the bar still missed). The docs, Tasks 22 to 24, written the same day, and
Checkpoint Complete run. A five-axis review of the branch the same day found one required change (the lead's lift
undid the lead's Volume); Crawford took option A with the review's Consider items and nits, built 2026-12-04
(Results, "After the five-axis review"; spec §8.6), Checkpoint Complete run again. The review's two open items closed
2026-12-04 (Results, "The test and the bar"): a test pins `SEATS_KEPT`, and the cost bar is closed at the measured
cost. `feature/company-melody` merged as PR #676 (2026-12-04), and Task 25 archived roadmap 99 the same day.

## Overview

One branch, `feature/company-melody`, from `main` once the intent, the spec and this plan are on it (Q1). Twenty-five
tasks in five phases, two of which end in a stop for Crawford:

1. **The founder band** (Tasks 1 to 3): `founder.ts` and its narrowing in the three places a founder's Melody fields
   are drawn: spawn, the roster baseline and the deal. What seeded worlds play changes from Task 2; nothing is heard
   differently yet beyond fuller leads.
2. **The seats, pure** (Tasks 4 to 9): `chordLadder`, then `companySeats.ts` (the seats, the chair's stream and tables,
   the lead's sounding slot, the move, a chair's bar), the worlds sweep, and the leads run. Nothing calls them. Then
   **Gate A: the numbers** (stop), and Task 10 pins his picks.
3. **The registry and the engine** (Tasks 11 to 16): the registry builds a chair's entries from its lead's; `stepNotes`
   reads the seats once a measure; the lead's lift beside the floor lift. The live world sings by seat from Task 13.
4. **The screen, the overlay and the runs** (Tasks 17 to 20): the chair's dim and note, the `?debug` seats line, the
   cost run and the browser runs. Then **Gate B: the stop point** (Crawford's ear), and Task 21 pins what he moved.
5. **The docs** (Tasks 22 to 25): the nine docs, CLAUDE.md's line, the spec's "As built", and the archive after the
   merge.

Three places stop for Crawford: **Gate A** after Task 9, **Gate B** after Task 20, and the merge (his PR).

## Architecture Decisions

- **One branch, the band first on it (Q1, default).** The band is heard only through the seats and Gate B judges the
  two together (spec §0), so neither merges alone. The band goes first because its number is Gate A's.
- **"A founder" is one helper, read four ways.** Spec §1.7 says spawn, the baseline and the deal each test "an index
  that is a founder's" on the same membership but names no function. The plan adds `founderIndices(noiseMap, count):
  ReadonlySet<number>` to `spawnSystem.ts` beside `companyFounders`: the set of `companyFounders(
  generateCompanyMembership(noiseMap, count)).values()`. `spawnInitialRoster` reads it once and hands `spawnRobot` a
  `founder: true` option (so `spawnRobot` itself stays ignorant of membership, as it is today for members, which get
  `founderIndex`); `generateRobotRosterBaseline` reads it and hands `generateRobotAudioBaseline` a `founder` flag;
  `applyDealToBaselines` reads it over `robotIds.length` and `applyAspectDeal` over `locale.robots.length`, and each
  hands `dealtFields` a `founder` flag for a deal index in the set (a member deals at its founder's index, so the
  member narrows with its founder, as spec §1.7 wants). A hand-added robot (a lone `spawnRobot` with no options) is an
  original and never a founder.
- **The narrowing is the caller's, not `deriveMelodyFields`'s** (spec §2): each caller passes `founderBands(bands)` in
  place of `bands` when its flag is set. `audibleDensityBand` runs inside `deriveMelodyFields` as today, after the
  narrowing, so the attack rail still wins (A18). The alea no-noise-map fallback in `spawnRobot` reads the same
  narrowed bands.
- **The chair rule is carried over, not re-derived.** `chordLadder` is the parts bin's function verbatim, into
  `harmonySystem.ts` beside `stepInPalette`, whose `pitchClass` it shares. `chairInterval` and its two tables are the
  parts bin's. `chairSlot` keeps its arithmetic (rung, room, `min(interval, room)`, the octave crossed) and changes
  its shape: it takes a `SoundingSlot` (`noteIndex`, `octave`) and the chair's `range`, and the room is counted into
  the octaves of the range, not an `octaves` count (spec §4). `seatChair` is `tuneChair` with sixteen rolls keyed on
  the sixteenth instead of one per note (A7). `leadLiftDb` is `singerLiftDb`'s shape with the new margin.
- **A chair's bar is one pure function, `chairEvents`.** Spec §1.5 puts the part-building in the registry (A11); the
  worlds sweep (§5.1) checks a chair's events against its lead's, which needs the move over a whole bar to be callable
  without the registry. So `companySeats.ts` exports `chairEvents(palette, leadEvents, role, chair, leadRange,
  chairRange): MelodyEvent[]` (each lead event moved: `leadSounding` then `chairSlot`, `pitchStep` dropped, the id,
  start, length, sixteenths, rest and mark kept), and the registry's chair entries call it. The registry adds the
  robot id, the lead's accent flag, the lead's level and the chair's own floor (A9, A10).
- **The lead's bar for a measure becomes reachable in the registry.** Today `entriesOnStep` hands back one step's
  entries. A chair's kept bar is built from the lead's whole developed bar, so Task 11 factors `entriesOnStep` into
  `barOnMeasure(robotId, registered, robot, worldKey, bpmTop, measure)` (the lead's `EntriesByStep`, its level, its
  floor and its kept key) and `entriesOnStep` reads the step from it. A pure refactor, parity proven by the existing
  `AudioEngine.test.ts` cases.
- **The kept key of a chair's bar** is `seat:${role}:${up ? 'u' : 'd'}:${chairRange}:${palette.join(',')}:${leadKey}`
  where `leadKey` is the lead's developed key (position, floor, seed, range, trip, journey key) or `home` at position 0.
  Kept in the chair's own `developed` map under `DEVELOPED_KEPT`, as a developed position is, so a bar is moved once and
  read as a map while nothing changes.
- **`entriesForStep` takes the chord's notes and the seats** (spec §4), so the registry still reads no store. Task 12
  changes the signature and `stepNotes` passes the measure's notes and an empty map; Task 13 passes the real seats.
  The suite is green at each and the live world does not change until Task 13.
- **The seats are memoised on the measure in `AudioEngine.ts`,** not in the registry: a module-level map of the last
  two measures read (`seatsForMeasure`), as the trigger and the early announcement read measures either side of a bar
  line. A roster edit mid-measure is seen on the next measure's first read (A5). Cleared with `killAll`.
- **The lift's mechanism (spec §1.6 left it to the plan): a `seatLifts` map beside `floorLifts`, which replaces the
  floor lift while a robot leads.** `takeSeatLifts(world, at)` runs on the first step of a measure (and on a measure
  whose seats were not yet read), from the step's own store read: for each lead with at least one chair, `leadLiftDb(
  leadLevel, chairLevels, floorLift)` where a level is `ownVoiceLevel(storedVoiceOf(robot))` plus `20 · log10(
  robotBusGain(masterVolume))` (the Volume taper), a chair's plus its floor lift in dB. The result is kept as a gain
  by robot id; a robot no longer leading with a chair is deleted. `busGainTarget` reads `seatLifts.get(id)?.gain ??
  floorLifts.get(id)?.gain ?? 1`: the lead lift already includes the floor lift (never under it), so it stands in for
  it. Moved entries are written by `writeFloorLifts` (renamed `writeBusLifts`, one write a bus a step) with
  `VOLUME_RAMP_SECONDS`. `isFloorOff()` makes `takeSeatLifts` take nothing and clear the map (A15). No new node.
- **The screen reads the same `seatsAt`.** `useIsChair(robotId)` in `src/hooks/useIsChair.ts` (beside
  `useShareStatus.ts`) selects a boolean from `useLocaleStore`: whether `seatsAt(locale.robots)` gives the robot a
  `second` or `third` role. The selector runs a roster pass per store write and re-renders only on a flip (A20).
- **The dim is a `chair` prop on the two Composition sections,** not `disabled`: `disabled` dims everything (the
  company screen passes it for a company with no members, octaves included), while a chair keeps Octave Min and Max
  and the Click Track toggle live (spec §1.9). `chair` dims Density, Motif Length, Pitch Repeat, Note Variance, Max
  Intensity, Journey, Rests and Accents (Q2, default) and renders the note line above the section's box from
  `CONTENT['probe.composition.syncing'].human`. The robot screen passes `chair={useIsChair(robot.id)}`; the company and
  All Probes screens pass nothing (A23).
- **The `?debug` seats line reads the roster through `HudWorld`.** `HudWorld` gains `robots?: readonly HudRobot[]`
  (`Pick<Robot, 'id' | 'name' | 'companyId' | 'docking' | 'activity'>`), `AudioDebugHud` passes the locale's robots, and
  `seatsLine` groups `seatsAt(robots)` by lead in roster order as `seats <name> L · <name> 2 · <name> 3 | …`, `seats -`
  with nobody seated. The name is the robot's whole name (a dev overlay; the spec's `Ab` is illustrative).
- **The leads run is a harness, not a test** (`scripts/sketch/companyLeads.harness.ts`, `npm run sketch:leads`), as
  `sketch:songs` is: a plain command with no environment prefix, never run by `npm test`. It prints the lead probe's
  rows with and without the band, the chord-pulse count, the founders held by the rail, the chair-interval tables and
  the no-room share, under Classic and each Melody aspect. The cost timing (spec §5.3) is a second `it` in the same
  file, run after the registry is wired (Task 20), since there is no chair entry to time before Task 12.
- **Gate A is after the pure work and before any wiring** (spec §5.4): Tasks 1 to 9. He keeps or moves the two floors
  and the chair tables; Task 10 pins them in the constants and this plan's Results.
- **A pin moves in the commit that moves it.** The band changes what founders draw, so `spawnSystem.families.test.ts`'s
  lit-share case (the share of non-members lit) moves to freelancers only, and any `even*` or `sessionDiff` row that
  pins a founder's Melody value is re-pinned in Task 2's commit, named old to new.
- **A task's named tests are not its blast radius.** Tasks 12, 13 and 15 change `melodyRegistry.ts` and
  `AudioEngine.ts`, which other tests mock with a fixed method list; Task 17 changes `CompositionSections`, which
  `RobotScreen.test.tsx` mocks. Each runs every test file that mocks the module before it commits.
- **Names, pinned** (spec §4 left them provisional): `SeatRole`, `SeatRobot`, `Seat`, `seatsAt`, `SeatChair`,
  `seatChair`, `chairInterval`, `SoundingSlot`, `leadSounding`, `chairSlot`, `chairEvents` in `companySeats.ts`;
  `chordLadder` in `harmonySystem.ts`; `leadLiftDb` in `loudnessFloor.ts`; `FOUNDER_BANDS`, `founderBands` in
  `founder.ts`; `founderIndices` in `spawnSystem.ts`; `SEAT_CHAIR_UP_ODDS`, `SEAT_SECOND_CHAIR_ODDS`,
  `SEAT_THIRD_CHAIR_ODDS` in `constants/index.ts`; `SEAT_LEAD_MARGIN_DB` in `headroom.ts`; `useIsChair` in
  `hooks/useIsChair.ts`; `seatsForMeasure`, `seatLifts`, `takeSeatLifts`, `writeBusLifts` in `AudioEngine.ts`.

## Dependency Graph

```
PHASE 1  the founder band
Task 1 (founder.ts: FOUNDER_BANDS, founderBands)
        │
Task 2 (founderIndices; spawn + baseline narrow; pins moved)
        │
Task 3 (the deal narrows, live and baseline)
        │
  Checkpoint A

PHASE 2  the seats, pure
Task 4 (chordLadder)      Task 5 (seatsAt)      Task 6 (seatChair, chairInterval, constants)
        └──────────────────────┬────────────────────────┘
              Task 7 (leadSounding, chairSlot — needs 4 + 6)
                               │
              Task 8 (chairEvents — needs 7)
                               │
              Task 9 (worlds sweep + the leads harness — needs 2, 5, 8)
                               │
  Checkpoint B = Gate A (stop) ── Task 10 (his picks, pinned)

PHASE 3  the registry and the engine
Task 11 (registry: barOnMeasure, a refactor)
        │
Task 12 (entriesForStep takes notes + seats; a chair's entries built and kept — needs 8, 11)
        │
Task 13 (stepNotes reads the seats once a measure — needs 5, 12)      Task 14 (leadLiftDb)
        └──────────────────────┬────────────────────────────────────────────┘
              Task 15 (seatLifts in the engine — needs 13 + 14)
                               │
              Task 16 (integration: one bar line, a handover)
                               │
  Checkpoint C

PHASE 4  the screen, the overlay and the runs
Task 17 (CompositionSections: the chair prop + the note + the content entry)
        │
Task 18 (useIsChair; the robot screen — needs 5, 17)      Task 19 (?debug seats line — needs 5)
        └──────────────────────┬────────────────────────────┘
              Task 20 (the cost run, the browser runs)
                               │
  Checkpoint D = Gate B (stop) ── Task 21 (what he moved, pinned)

PHASE 5  the docs
Task 22 (MELODY_SYSTEM, HARMONY_SYSTEM, AUDIO_SYSTEM)   Task 23 (COMPANIES, SONG_SYSTEM, PROCEDURAL_GENERATION,
                                                                 ROBOT_LIFECYCLE, UI_SHELL)
        └──────────────────────┬────────────────────────────┘
              Task 24 (CLAUDE.md's line, the spec's As built, roadmap and plan.md)
                               │
  Checkpoint: Complete ── his PR ── Task 25 (archive, after the merge)
```

Independent of each other: Tasks 4, 5 and 6; Tasks 13 and 14; Tasks 18 and 19; Tasks 22 and 23.

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails
first), **Look** for something seen in the browser, **Read** for docs, **Run** for a measurement, **Ear** for
Crawford's gate. Only a RED-test task lists a `*.test.ts` it adds to. No file-text tests (CLAUDE.md). Where the spec
names a mutant (§5.1), its task runs it by hand and names it in the commit. One commit per task, in the repo's voice,
ending with the session's attribution line.

## Phase 1: The founder band

- [x] **Task 1: `src/data/bands/founder.ts` — `FOUNDER_BANDS` and `founderBands(bands)`**

  **Description:** A new partial band table, three keys (`robot.rhythmicDensity` `{ min: 40 }`, `robot.noteVariance`
  `{ min: 3 }`, `robot.journeyMaxIntensity` `{ lit: 1 }`, spec §1.7's first cuts), and `founderBands(bands:
  MelodyDrawBands): MelodyDrawBands`, which narrows field by field as A17 says: a range's intersection, the theme's
  band standing when the intersection is empty; a toggle's `offShare` the theme's and `min`/`max` the intersection,
  standing when empty; a lit band's `lit` the larger, its range the theme's. The other bands (`rhythmicMotifLength`,
  `pitchRepeat`, `bpm`) pass through untouched. Pure. No caller yet.

  **Proof:** RED test — `src/data/bands/founder.test.ts`: Classic's three bands narrowed as §1.7 says (density 40 to
  100; noteVariance offShare 0.15, 3 to 8; maxIntensity lit 1, 1 to 16); Sparse's Density (5 to 20) stands; Hypnotic's
  Note Variance (1 to 2) stands; a theme's `offShare` stands; the three other keys are the same objects in.
  `src/systems/robotFieldDerivation.test.ts`: `deriveMelodyFields` under `founderBands(classic)` over the sim worlds'
  indices never gives a density under 40 unless the rail's cap is under it (then the cap), never a Note Variance on and
  under 3, never a max intensity of 0; its `rhythmicMotifLength` and `pitchRepeat` equal the unnarrowed draw's.

  **Acceptance criteria:**
  - [x] `founderBands` narrows a range to `[max(min), min(max)]` and leaves it when that is empty.
  - [x] `founderBands` leaves a toggle's `offShare`, narrows its `min`/`max`, leaves both when empty.
  - [x] `founderBands` sets `lit` to `max(theme, founder)` and leaves the lit range.
  - [x] `deriveMelodyFields` with the narrowed bands draws the same dataIds and offsets as today (the even-draw cases in
        `robotFieldDerivation.test.ts` pass unmodified).

  **Verification:**
  - [x] `npx vitest run src/data/bands/founder.test.ts src/systems/robotFieldDerivation.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** the spec's "Sparse's Density (5 to 20)" names no band in the code; the Telegraph aspect's Density is the
  5 to 20 band, so the test uses Telegraph. Mutants run by hand: an empty intersection taken instead of the band
  standing (2 cases fail); the lit share left the theme's (4 fail).

  **Dependencies:** None.

  **Files:** `src/data/bands/founder.ts`, `src/data/bands/founder.test.ts`, `src/systems/robotFieldDerivation.test.ts`

  **Estimated scope:** S (one new module, two test files)

- [x] **Task 2: `spawnSystem.ts` — `founderIndices`; spawn and the roster baseline narrow a founder's Melody draw**

  **Description:** `founderIndices(noiseMap, count)` beside `companyFounders`. `spawnRobot` gains a `founder?: boolean`
  option; its original branch draws its Melody fields from `founderBands(currentMelodyBands())` when set, in the noise
  map path and the alea fallback alike. `spawnInitialRoster` passes `founder: founderSet.has(i)` from one read.
  `generateRobotAudioBaseline` gains a `founder` flag (fourth parameter) and narrows the same way;
  `generateRobotRosterBaseline` passes it from the same set. Members inherit as today, so the whole company carries the
  band. The pins that move: `spawnSystem.families.test.ts`'s lit-share case becomes freelancers only (founders are now
  always lit); any `even*` or `sessionDiff.test.ts` row that pins a founder's density, Note Variance or max intensity is
  re-pinned, old to new, in this commit, and the commit names each.

  **Proof:** RED test — `src/systems/spawnSystem.families.test.ts`: over the sim worlds every seeded founder's density
  is at or over 40 (or on the rail's cap), its Note Variance off or at least 3, its max intensity over 0; its members
  carry the same three; a freelancer's three are drawn from the theme's bands (some under the floors, over the grid);
  `generateRobotRosterBaseline` mirrors `spawnInitialRoster` field for field (the existing "a spawned roster equals its
  baseline" case re-run); a lone `spawnRobot` with no options is not narrowed.

  **Acceptance criteria:**
  - [x] Every seeded founder and member is in the founder band or on the rail's cap; every freelancer draws the theme's.
  - [x] An untouched world still saves as `robotOverrides: {}` (`sessionDiff.test.ts`'s case passes).
  - [x] No dataId or offset moves: every field of every robot outside the three is as before (the `even*` files pass,
        their pinned rows re-pinned only where a founder's three moved).
  - [x] The lit-share case reads freelancers only and passes within its five points.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.families.test.ts src/systems/spawnSystem.evenDraws.test.ts
        src/systems/spawnSystem.evenWorld.test.ts src/systems/spawnSystem.evenCopies.test.ts
        src/systems/spawnSystem.evenLinks.test.ts src/utils/sessionDiff.test.ts src/engine/melodyDevelopment.worlds.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** no `even*` or `sessionDiff.test.ts` pin moved. Two pins in `spawnSystem.families.test.ts` moved: the
  lit-share case reads freelancers only; the 100-measure run's precondition of over 10 companies at home became at least
  1 (2 over the grid: no seeded company has a max intensity of 0 now). The full suite at this commit has one failure,
  `spawnSystem.test.ts`'s "applyDealToBaselines: … nothing else moves": the deal still re-derives a dealt founder's Max
  Intensity under the theme's band, so it moves outside the four fields the case strips. That is Task 3's gap, and the
  case is Task 3's RED. The alea fallback narrows too, but no test reaches it: with no locale the store drops the robot.

  **Dependencies:** Task 1.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.families.test.ts`, and whichever of the `even*` /
  `sessionDiff.test.ts` files hold a moved pin

  **Estimated scope:** M (one source file, two to four test files; the pins)

- [x] **Task 3: `aspectDeal.ts` — the deal narrows at a founder's deal index, live and in the baseline**

  **Description:** `dealtFields` gains a `founder: boolean` parameter; its `melody` case (and the `envelope` case's
  density re-draw) passes `founderBands(bands)` when set. `applyDealToBaselines` reads `founderIndices(noiseMap,
  robotIds.length)` and `applyAspectDeal` `founderIndices(noiseMap, locale.robots.length)`, each setting the flag for a
  deal index in the set (a member's `at` is its founder's, so it narrows too). A dealt founder is what it would have
  been had it spawned under the aspect.

  **Proof:** RED test — `src/systems/aspectDeal.test.ts`: a Melody aspect dealt to a company narrows at the founder's
  index, live (`applyAspectDeal` on a store world) and in the baseline (`applyDealToBaselines`) alike, field for field;
  a founder dealt Sparse takes Sparse's Density (5 to 20, the floor standing aside) and a Note Variance of at least 3 if
  Sparse's band allows it (1 to 2 stands, so Sparse's own); a dealt freelancer is not narrowed; an Envelope deal's
  density re-draw on a founder reads the narrowed band.

  **Acceptance criteria:**
  - [x] Live deal and baseline deal agree field for field on every dealt robot of a sim world under each Melody aspect.
  - [x] The theme's or aspect's band stands where the founder's would empty it.
  - [x] A dealt freelancer draws the aspect's bands unnarrowed.

  **Verification:**
  - [x] `npx vitest run src/systems/aspectDeal.test.ts src/data/bands/dealAspects.test.ts src/utils/sessionDiff.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** a third caller the plan did not name: `rederiveLoading` (a theme or aspect change in place) deals
  through `dealtFields` too, so it narrows at a founder's deal index from the same `founderIndices`, or a re-dealt
  founder would differ from a fresh build under the new loading. `dealtFields` narrows the resolved bands for every
  family it derives; only Melody's draw and Envelope's density re-draw read the three keys. Pins moved: three cases
  computed their expected value under the theme's band at what is a founder's index and now narrow there:
  `spawnSystem.test.ts`'s "applyDealToBaselines: … nothing else moves" (Task 2's red case) and "a robot dealt Plucked
  …", and `aspectDeal.test.ts`'s B15 case. Mutants run by hand: the baseline deal not narrowing (10 fail), the live
  re-derive not narrowing (3 fail; the new re-derive case first survived on Hypnotic, which the band does not move,
  and was turned to Wandering), the Envelope path not narrowing (2 fail). Spec §5.1's "a founder under Sparse": Sparse
  names no band; the case uses Telegraph (Density 5 to 20, Note Variance 1 to 2, both standing).

  **Dependencies:** Task 2.

  **Files:** `src/systems/aspectDeal.ts`, `src/systems/aspectDeal.test.ts`

  **Estimated scope:** S (one source file, one test file)

### Checkpoint A: the founder band
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; any pre-existing unrelated failure named).
      Run 2026-12-03 at Task 3: 372 files, 15,107 pass, 0 fail, 1 skipped; types clean; lint 0 errors (the 4 old
      `gemShape.tsx` warnings).
- [x] Spawn, the baseline and the deal narrow alike: an untouched world diffs to `{}`, a dealt one to its aspect.
      (`sessionDiff.test.ts`'s untouched and dealt cases; Task 3's live-against-baseline cases under each Melody aspect.)
- [x] Reviewed with Crawford before Phase 2 (a read, not a listen: nothing new is heard yet).
      Passed (Crawford, 2026-12-03, after Gate B: "ok, then i'm calling those checkpoints passed").

---

## Phase 2: The seats, pure

- [x] **Task 4: `harmonySystem.ts` — `chordLadder(palette)`**

  **Description:** The parts bin's function, verbatim, beside `stepInPalette`: the slots of a chord's distinct pitch
  classes, lowest to highest from C, each the first slot that holds its class. Four to six rungs on today's twelve
  rows, one octave, no wrap of its own. Pure. No caller yet.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: each of the twelve `chordRow`s gives four to six rungs,
  each a slot whose class is distinct, in rising pitch class, each the first slot holding its class; a row written for
  the test with a repeat later keeps the first slot. Mutant: the last slot kept for a repeat.

  **Acceptance criteria:**
  - [x] `chordLadder(chordRow(r))` for r in 0 to 11 is sorted by pitch class with no class twice.
  - [x] A class the row holds in two slots maps to the lower slot.

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** verbatim from the parts bin. Two more cases than the plan names: two spellings of one class (Eb, D#)
  are one rung, and a one-class row is one rung. Mutants run by hand: the last slot kept for a repeat (16 fail); the
  rungs in slot order, not pitch order (14 fail).

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** XS (one function, one test file)

- [x] **Task 5: `src/engine/companySeats.ts` — `seatsAt(roster)`**

  **Description:** The new pure module's first half (spec §1.4, §4): `SeatRole`, `SeatRobot` (`Pick<Robot, 'id' |
  'companyId' | 'docking' | 'activity'>`), `Seat { role, leadId }` and `seatsAt(roster): ReadonlyMap<string, Seat>`.
  The roster in order, grouped by `companyId`; each company's members that are out (not `isDockMuted(docking,
  activity)`, A1) dealt `lead`, `second`, `third` round robin in roster order; a lead's entry names itself. A
  freelancer, a docked member and a company with nobody out have no entry. Reads nothing but its argument.

  **Proof:** RED test — `src/engine/companySeats.test.ts`: three out give lead, second, third; four give lead, second,
  third, lead; two give lead and second; one a lead alone; none out no seats. The first member docked and `'charging'`
  is skipped and the second leads; a member Docked but `'returning'` is out; an Undocking member is not. Freelancers
  have no seat. Two companies out at once each have their own lead. A roster in one order with `Company.robotIds` in
  another seats by the roster (the function takes no company). Mute and Solo fields change nothing. Mutants: the lead
  read from the lowest id; a recalled (Active, `'returning'`) member skipped; the deal starting on second.

  **Acceptance criteria:**
  - [x] The seat map matches §1.3's rules for every case above.
  - [x] The same roster gives the same map (a pure function; the test calls it twice).

  **Verification:**
  - [x] `npx vitest run src/engine/companySeats.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** a chair names its company's FIRST lead; a lead names itself, the fourth member (dealt `lead` again)
  included, as the spec's "a lead's entry names itself" reads. So a second lead has no chairs and, once Task 12 reads
  the seats, plays its own melody: flagged to Crawford at Gate A, since for a seeded family that is a different tune
  from the first lead's. Cases beyond the plan's: six out (two rounds, the second round's chairs following the first
  lead), a docked member mid-company, a Docked member `'entering'`, a robot with no activity yet. Mutants run by hand:
  the lead read from the lowest id (5 fail); a recalled `'returning'` member skipped (2); the deal starting on second
  (14); out read as Active only (3); a chair naming the latest lead (1); freelancers seated as one company (1).

  **Dependencies:** None.

  **Files:** `src/engine/companySeats.ts`, `src/engine/companySeats.test.ts`

  **Estimated scope:** S (one new module, one test file)

- [x] **Task 6: `companySeats.ts`, `constants/index.ts` — `seatChair`, `chairInterval` and the three constants**

  **Description:** `SEAT_CHAIR_UP_ODDS` 0.5, `SEAT_SECOND_CHAIR_ODDS` `[0.9, 0.07, 0.03]`, `SEAT_THIRD_CHAIR_ODDS`
  `[0.35, 0.25, 0.4]` in the constants (the parts bin's `TUNE_*` values under the seat names, with a comment naming
  Crawford's tables of 2026-12-01). `seatChair(worldKey, robotId): SeatChair { up, rolls }` draws `` alea(`${worldKey}:
  seat:${robotId}`) `` once for the direction then `DEFAULT_SUBDIVISIONS` (16) rolls, one per sixteenth, taken whether
  used or not (A7). `chairInterval(role, roll)` is the parts bin's: second 2 / 1 / 0, third 3 / 4 / 5, each share's
  stretch laid end to end, a boundary going to the later interval.

  **Proof:** RED test — `src/engine/companySeats.test.ts`: `seatChair` gives 16 rolls; the same robot the same chair
  twice; two robots differ; over 2,000 ids the up share is 0.5 within 0.03. `chairInterval` at the boundaries (0.9 and
  0.97 give 1 and 0; 0.35 and 0.6 give 4 and 5; 0 gives 2 and 3) and the shares over 10,000 even rolls near 90/7/3 and
  35/25/40 within two points. Mutant: the interval read against the wrong table.

  **Acceptance criteria:**
  - [x] A chair's stream is `1 + DEFAULT_SUBDIVISIONS` draws, seeded on the world key and robot id alone.
  - [x] The two tables read as Crawford wrote them, boundaries included.

  **Verification:**
  - [x] `npx vitest run src/engine/companySeats.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** the parts bin's `chairInterval` and its tests carried over; `seatChair` is `tuneChair` with a fixed 16
  rolls, and its stream case holds it to an `alea` oracle drawn in the test. Mutants run by hand: the interval read
  against the wrong table (3 fail); a boundary going to the earlier interval (2); the stream keyed on the robot alone
  (2); the direction drawn after the rolls (1); fifteen rolls (2).

  **Dependencies:** None.

  **Files:** `src/engine/companySeats.ts`, `src/constants/index.ts`, `src/engine/companySeats.test.ts`

  **Estimated scope:** S (two source files, one test file)

- [x] **Task 7: `companySeats.ts` — `leadSounding` and `chairSlot`**

  **Description:** `SoundingSlot { noteIndex, octave }`. `leadSounding(palette, event, octaveRange)` resolves the
  lead's `noteIndex` and `octave` (4 if none) by `pitchStep` exactly as `stepInPalette` does (it calls `stepInPalette`
  and maps the note name back to its first slot), so a chair follows the lead as heard (A6). `chairSlot(palette, lead,
  interval, up, range)` is the parts bin's arithmetic reshaped (spec §4): the lead's rung on `chordLadder(palette)`; the
  start octave the lead's when inside `range`, else `floor((min + max) / 2)` (A8); the room counted along the ladder
  into the octaves of `range` in the chair's direction; `min(interval, room)` rungs moved, the octave crossed carried;
  the result's slot the rung's, its octave inside `range`.

  **Proof:** RED test — `src/engine/companySeats.test.ts`: `leadSounding` of a home event is its own slot and octave;
  of a stepped event where `stepInPalette` lands it, octave carried and turned back inside the range. `chairSlot`: two
  rungs up from the bottom of a five-rung chord; with a one-octave range a move past the top falls to the largest that
  fits, and a move from the top rung upward gives the lead's own slot; with two octaves of range it walks into the
  next octave and falls only past the range's end; a chord written with a repeated class moves by classes, not slots;
  the start is the lead's octave when inside the range, else the middle. Mutants: the fall in the other direction; the
  room counted without the range.

  **Acceptance criteria:**
  - [x] Every result's `noteIndex` is a slot of `chordLadder(palette)` and its `octave` is inside `range`.
  - [x] A move with no room at all returns the lead's slot in the chair's start octave.

  **As built:** `harmonySystem.ts`'s `pitchClass` is now exported (the lead's rung is found by class). A home event
  is not turned back inside the range, since the engine sounds it where it is written; an event with no octave sounds
  in `DEFAULT_NOTE_OCTAVE`, as the engine reads it. "The lead's slot" with no room is its class's rung slot (the same
  note; a lead on a repeated slot moves to the first). Two sweeps: `leadSounding` against `stepInPalette` over every
  row, slot and step from -4 to 4; `chairSlot` over every row, slot, three ranges, four lead octaves, intervals 0 to 5
  and both directions against an independent reading of the start, the room and `min(interval, room)`. Mutants run by
  hand: the fall in the other direction (6 fail); the room counted without the range (3); the start always the lead's
  octave (2); the start always the middle (4); the rung read by slot, not class (2); `pitchStep` ignored (4); the range
  ignored (1); a default octave of 3 (1).

  **Verification:**
  - [x] `npx vitest run src/engine/companySeats.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 4, 6.

  **Files:** `src/engine/companySeats.ts`, `src/engine/companySeats.test.ts`

  **Estimated scope:** S (two functions, one test file)

- [x] **Task 8: `companySeats.ts` — `chairEvents`, a chair's bar from its lead's**

  **Description:** `chairEvents(palette, leadEvents, role, chair, leadRange, chairRange): MelodyEvent[]`: each lead
  event moved by `leadSounding` then `chairSlot(…, chairInterval(role, chair.rolls[startStep - 1]), chair.up,
  chairRange)`, carrying the lead event's `id`, `startStep`, `length`, `sixteenths`, `rest` and `mark`, with the moved
  `noteIndex` and `octave` and no `pitchStep` (spec §1.5, A10). A `lead` role returns the events as given (the registry
  never calls it for a lead, but the function is total). Pure.

  **Proof:** RED test — `src/engine/companySeats.test.ts`: a second chair's bar has the lead's starts, lengths,
  sixteenths, rests and marks and ids, slots moved by the roll of each note's sixteenth; a third chair's slots differ
  from the second's on the same bar; a developed lead (a `pitchStep` on one event) is followed as heard; a lead whose
  note is added later in start order leaves the earlier notes' harmony unchanged (the roll keyed on the sixteenth, not
  the order). Mutant: the roll keyed on the note's order.

  **Acceptance criteria:**
  - [x] The chair's bar is the lead's rhythm note for note with moved slots and no `pitchStep`.
  - [x] A note's harmony depends on its sixteenth, the chord, the role, the direction and the ranges only.

  **As built:** a moved event drops `pitchLocked` too (a generation flag, never read in play); `sixteenths`, `rest` and
  `mark` are written only when the lead's event has them, so absent stays absent. Mutants run by hand: the roll keyed
  on the note's order (4 fail); the lead read unsounded, `pitchStep` ignored (4); the lead's range used for the chair
  (3); the rest dropped (1); the `pitchStep` kept (2); the roll off by one sixteenth (4).

  **Verification:**
  - [x] `npx vitest run src/engine/companySeats.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 7.

  **Files:** `src/engine/companySeats.ts`, `src/engine/companySeats.test.ts`

  **Estimated scope:** S (one function, one test file)

- [x] **Task 9: the worlds sweep and the leads run**

  **Description:** Two files. `src/engine/companySeats.worlds.test.ts`, as `melodyDevelopment.worlds.test.ts` is built:
  the 121 sim worlds' roster baselines, each seeded company's founder as its lead (the lowest index), its home melody
  (`composeRobotMelody`) and its developed melody at positions 1 to 4 (`developMelody`), both chair roles, both
  directions, on each of the twelve chord rows. And `scripts/sketch/companyLeads.harness.ts` with `"sketch:leads":
  "vitest run --config vitest.sketch.config.ts scripts/sketch/companyLeads.harness.ts"` in `package.json`: the lead
  probe's rows (notes a bar median, three or fewer, pitches a bar median, one pitch repeated, four-plus notes and
  three-plus pitches, never develops; worlds with a one-pitch lead) with the band and with it off (a `founder: false`
  baseline), the chord-pulse count, founders the rail holds under 40, the chair-interval tables (third/fourth/fifth, a
  second or tritone, the same note; per role; beside the C branch's plan Results), the no-room share and what it fell
  to, and the same under each Melody aspect. It asserts nothing; the rows go into Results below.

  **Proof:** RED test — `src/engine/companySeats.worlds.test.ts`: every chair note's slot is 0 to 7 and a slot of the
  chord; a chair's events have the lead's starts, lengths and marks; each chair note is `min(interval, room)` rungs
  along the ladder laid over its range, its octave inside the range; a chair's note is never the lead's own unless the
  interval was 0 or there was no room. Run — `npm run sketch:leads` prints its tables.

  **Acceptance criteria:**
  - [x] The sweep passes for all 288 leads, 5 positions, 2 roles, 2 directions, 12 rows.
  - [x] The harness runs under `npm run sketch:leads` and `npm test` does not pick it up.
  - [x] Its rows are copied into Results (Gate A) below.

  **Verification:**
  - [x] `npx vitest run src/engine/companySeats.worlds.test.ts` passes.
  - [x] `npm run sketch:leads` prints the tables; the output is pasted into Results.
  - [x] `npm run build:types`, `npm run lint` clean.

  **As built:** the sweep tests code built in Tasks 4 to 8, so it passed on its first run; its proof is hand-run
  mutants against the worlds file alone. A first run left "the interval read against the wrong table" alive, because
  the sweep read `chairInterval` as its own oracle; it now reads Crawford's table written out in the test, and the
  mutant dies. All killed (1 of 3 cases each): the fall in the other direction, the room counted without the range,
  the roll keyed on the note's order, the lead read unsounded, the wrong table, the mark dropped, the start always the
  range's middle. A chair in the sweep is the company's second member's `seatChair(worldKey, 'sim-<index>')` with its
  direction forced both ways; in the harness every other member is a chair, in both roles (707 chairs). The lead's
  octave range serves its chairs too (a seeded member's is its founder's). "Pitches a bar" counts distinct slot and
  octave pairs, as the 2026-12-02 probe did, and the band-off row reproduces that probe exactly. "Under each Melody
  aspect" is every founder dealt the aspect, drawn as the deal draws (`deriveMelodyFields` at the founder's index
  under `resolveBands('classic', { melody })`, narrowed or not). The harness runs twice (the base config's two
  projects), as `sketch:songs` does; the outputs are identical.

  **Dependencies:** Tasks 2, 5, 8.

  **Files:** `src/engine/companySeats.worlds.test.ts`, `scripts/sketch/companyLeads.harness.ts`, `package.json`

  **Estimated scope:** M (one test file, one harness, one script line)

### Checkpoint B = Gate A: the numbers (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. Run 2026-12-03 at Task 9: 374 files, 15,175 pass, 0
      fail, 1 skipped (+68: 16 `chordLadder`, 49 `companySeats`, 3 worlds sweep); types clean; lint 0 errors (the 4
      old `gemShape.tsx` warnings).
- [x] The leads run's rows are in Results: the chord-pulse count under the band (spec §5.5 wants 0 over the 121 worlds),
      the founders the rail holds, the chair intervals per role. The chord-pulse count is 17, a miss; Results gives
      the cause and a what-if.
- [x] **Crawford reads the run and keeps or moves the two floors (`FOUNDER_BANDS`) and the chair tables
      (`SEAT_*_CHAIR_ODDS`).** Nothing is heard yet. Stop here until he has. Read 2026-12-03, his answers to the four
      Gate A questions in Results: "1) keep 2) sure. 3) fine for now. 4) a fourth member should play the first lead's
      melody". So the floors and the tables stay; the founder band takes a Pitch Repeat ceiling of 40; a later lead
      sings the first lead's melody. Task 10 builds the first two moves; Task 12 the last.

- [x] **Task 10: his picks, pinned**

  **Description:** Whatever Gate A moves: the floors in `founder.ts`, the odds in `constants/index.ts`, and the tests
  that pin them (`founder.test.ts`'s narrowed values, `companySeats.test.ts`'s boundaries and shares). The run is run
  again and its rows replace Gate A's in Results. If he keeps everything, this task is the Results note alone and no
  commit.

  **Amended at Gate A (2026-12-03, his answers in Results):** the floors and the chair tables stay as they are. Two
  moves, both RED tests first:
  - `FOUNDER_BANDS` takes a fourth key, `'robot.pitchRepeat': { max: 40 }` (his "sure" to a ceiling of 40, the value
    the what-if took to 0 pulses). `founderBands` narrows it as a range: `[min, min(max, 40)]`, the theme's or
    aspect's band standing when that is empty. `founder.test.ts` pins Classic's 0 to 40 and a band that stands;
    `robotFieldDerivation.test.ts`'s founder sweep adds "never a Pitch Repeat over 40 unless the theme's floor is";
    `spawnSystem.families.test.ts` and `aspectDeal.test.ts` check a founder's Pitch Repeat with the other three. Spec
    §1.7 gains the key (written at Gate A); the spec's "three keys" wording elsewhere follows in Phase 5.
  - `seatsAt`: a later lead (the fourth member out, the seventh, ...) names the company's FIRST lead as its `leadId`,
    not itself (his "a fourth member should play the first lead's melody"). Task 5's "four out" and "six out" cases
    move to name the first lead. What a later lead sings is Task 12's.

  The run is then run again and its rows go beside Gate A's in Results; the chord-pulse count should read 0.

  **Proof:** Run — `npm run sketch:leads` after the move; the pinned tests pass at the new values.

  **Acceptance criteria:**
  - [x] The constants hold his numbers and the tests pin them.
  - [x] Results show the before and after rows.

  **As built:** `founderBands` cuts Pitch Repeat with a `ceilinged` helper beside `floored` (a range's `[min, min(max,
  40)]`, the band standing when that is empty). `seatsAt` names `company.leadId` on every seat. Pins moved, old to new:
  `founder.test.ts`'s "three keys pass through" is now two (Pitch Repeat is narrowed);
  `robotFieldDerivation.test.ts`'s "Motif Length and Pitch Repeat are the unnarrowed draw" is Motif Length alone, with
  a Pitch Repeat case beside it; `spawnSystem.families.test.ts`'s "the band moves only the three fields" is four, and
  the baseline's "nothing else moves" leaves Pitch Repeat out too; `companySeats.test.ts`'s "four out" and "six out"
  name the first lead. New cases: Pitch Repeat bands that stand (Hypnotic, Mechanical, Chanting), one cut (Telegraph
  40 to 60 to 40), ones untouched (Wandering, Tumbling), one touching the ceiling; the sweep's even draw into 0 to 40;
  a founder dealt Telegraph at 40, one dealt Mechanical at 70 or more; seven out and two interleaved companies' later
  leads. Mutants run by hand: the ceiling not applied (4 fail); the ceiling always cut, the tighter band never standing
  (2); a touching band standing, `<` to `<=` (2); the ceiling taken as a floor (4); a later lead naming itself (4).
  Full suite: 374 files, 15,185 pass, 0 fail, 1 skipped.

  **Verification:**
  - [x] `npx vitest run src/data/bands/founder.test.ts src/engine/companySeats.test.ts src/engine/companySeats.worlds.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A.

  **Files:** `src/data/bands/founder.ts`, `src/constants/index.ts`, their tests

  **Estimated scope:** XS

---

## Phase 3: The registry and the engine

- [x] **Task 11: `melodyRegistry.ts` — `barOnMeasure`, the lead's bar for a measure (a refactor)**

  **Description:** `entriesOnStep` is split: `barOnMeasure(robotId, registered, robot, worldKey, bpmTop, measure)`
  hands back `{ byStep, level, floor, key }` (the home `byStep` with key `home` at position 0 or for a Click Track or
  storeless robot; else the developed `EntriesByStep` from `keptByStep` with its kept key), and `entriesOnStep` reads
  `byStep.get(step)` and copies the level and floor on as today. Behaviour is unchanged; the split makes the lead's
  whole bar reachable for Task 12. The new `melodyRegistry.test.ts` starts here with the cases that pin today's
  behaviour: a lead and a freelancer get their own entries on a step; a developed robot gets its developed entries;
  a Click Track robot plays the click track.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts` (new file): the three cases above, written
  against `entriesForStep`'s present signature; they pass before and after the split (parity), and the refactor's
  commit names them as the pin.

  **Acceptance criteria:**
  - [x] Every `AudioEngine.test.ts` case on `stepNotes` passes unmodified.
  - [x] `entriesForStep`'s output is identical before and after for the three new cases.

  **As built:** `barOnMeasure` hands back `{ byStep, level, floor, key }` (`HOME_KEY` = `'home'`); the developed key
  moved into `developedKey` and the build into `developedBar`, both read by `barOnMeasure`. The pin has five cases,
  the plan's three plus a step with no note and a robot the store does not hold; they passed on today's code before
  the split and after it. Mutants run by hand, each killed (1 fail): always the home bar; the level dropped; the click
  track developed; a storeless robot read into a journey.

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts` passes (553).
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None (Phase 3 may start while Gate A is read; nothing here changes what is heard).

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`

  **Estimated scope:** S (one source file, one new test file)

- [x] **Task 12: `melodyRegistry.ts` — `entriesForStep` takes the chord's notes and the seats; a chair's entries built
  from its lead's and kept**

  **Description:** `entriesForStep(robotOf, worldKey, bpmTop, at, palette, seats)` (spec §4). For a robot whose seat
  is `second` or `third`: its lead's `barOnMeasure` (the lead found by `robotOf(leadId)` and `melodyRegistry.get(
  leadId)`), moved by `chairEvents(palette, leadBar, role, seatChair(worldKey, robotId), lead.octaveRange,
  chair.octaveRange)` and kept in the chair's `developed` map under the key the Architecture Decisions pin, then the
  step's entries copied with `robotId` the chair's, `isGroupAccent` the lead's (`lead.accented.has(event.id)`), `level`
  the lead's and `floor` the chair's own (`robotJourney(chair, …).floor`; A9). A chair whose lead has nothing
  registered, or whom the store does not hold, plays its own melody (A12); a Click Track chair plays the click track;
  a Click Track lead is followed as registered (A13). `stepNotes` passes `notes` and an empty map for now, so the live
  world is unchanged until Task 13. Before the commit, the caller check of A10: every reader of `event.id` downstream
  of `stepNotes` (the note cloud, the accent set, the voice reservation) is per robot, and the check is named in the
  commit.

  **Amended at Gate A (2026-12-03):** Crawford: "a fourth member should play the first lead's melody". A robot seated
  `lead` whose `leadId` is not its own (a later lead, from Task 10) gets the first lead's entries on the step as they
  are, not moved, and not its own; the test adds the case ("four out: the fourth sings the first lead's notes"). Two
  follow-ups, answered the same day (Crawford: "1) a later lead plays at its own floor. 2) leave it out."): a later
  lead plays at its own floor, as a chair does (A9), with the first lead's level; and the lift (Task 15) leaves it
  out, so it is not one of the first lead's chairs for `leadLiftDb` and is not lifted itself.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts`: a second chair on a step gets its lead's
  entries with moved slots, the lead's rhythm, level and marks, its own floor; a third chair gets different slots; a
  lead and a freelancer get their own; a chair whose lead has nothing registered gets its own; a chair whose lead is at
  position 2 follows the developed notes; the kept bar is rebuilt when the role, the chord row or the lead's position
  changes and reused when none does (the build counted through a spy on `chairEvents`); a Click Track chair plays the
  click track. Mutants: the role left out of the kept key; the chair's own entries returned beside its lead's.

  **Acceptance criteria:**
  - [x] A chair's entries are its lead's bar moved, never its own, while its seat is a chair.
  - [x] A chair's event carries no `pitchStep`; its `noteIndex` is 0 to 7.
  - [x] The kept key covers role, direction, chair range, palette and the lead's key; a bar is built once per key.
  - [x] Every test file that mocks `melodyRegistry` or `AudioEngine` passes.

  **As built:** `seatedOnStep` in the registry, read by `entriesForStep` before `entriesOnStep`; it hands back null
  where the robot plays its own (no seat, the first lead's own seat, a Click Track robot, a robot or a lead the store
  does not hold, a lead with nothing registered). **The kept key takes one more part than the plan pinned: the lead's
  registration generation** (a counter on `registerMelody`). Without it, a lead that registers a new melody (an edit)
  leaves the chair reading its kept bar of the old one under the same `home` key; the case "a lead that registers a new
  melody is followed at once" pins it. The chair's entries are the lead's entries with the moved event, so the accent
  and the click-track flag are the lead's. `stepNotes` now works out the chord before the entries (it was after) and
  hands in a module `NO_SEATS`. A10's caller check: `NoteParams` carries no event id, so nothing downstream of
  `stepNotes` (the note cloud, the voice reservation) reads one; inside the registry the id keys only the robot's own
  accent set. Mutants run by hand, killed: the role, the chord, the generation or the lead's bar key left out of the
  kept key (1 fail each); the chair's own entries beside the lead's (5); the floor the lead's (2); the level dropped
  (2); the chair's range the lead's (2); the lead's range ignored (1, after the developed case was given a one-octave
  lead whose range turns a stepped note back; it lived on the first run); the lead's `pitchStep` ignored (1); the
  accent dropped (1); a Click Track chair seated (1); a lead the store does not hold followed (1); a later lead
  playing its own (1). One equivalent: the later lead's branch removed, so it goes through `chairEvents`, whose `lead`
  role hands the events back as given; the branch is a shortcut (no `seatChair`, no kept copy per chord), kept.

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts` passes, and the
        files found by `Grep "vi.mock('.*melodyRegistry'\|vi.mock('.*AudioEngine'"` pass (11 files, 1,352 tests).
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 8, 11.

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/AudioEngine.ts` (the call), `src/engine/audioEngine/melodyRegistry.test.ts`

  **Estimated scope:** M (two source files, one test file)

- [x] **Task 13: `AudioEngine.ts` — `stepNotes` reads the seats once a measure and hands them in**

  **Description:** A module-level `seatsForMeasure: Map<number, ReadonlyMap<string, Seat>>` keeping the last two
  measures read. `stepNotes` asks it for `at.measure`, building from `seatsAt(roster)` on the first read of a measure
  from the step's own store read, and passes the map to `entriesForStep`. `killAll` clears it. From this commit the
  live world sings by seat (unlifted).

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: `stepNotes` pitches a second chair's note from its lead's on
  the section's chord inside the chair's range (a world with a company of two out); the chair's `NoteParams` carry no
  `pitchStep` effect (the note name is the moved slot's); a roster edit mid-measure (a member moved out of the company
  on step 5) is still a chair on step 6 of that measure and plays its own on step 1 of the next; a company of one out
  plays its own melody; two companies out at once each follow their own lead. Mutant: the seats re-read each step.

  **Acceptance criteria:**
  - [x] The seats are read once a measure and a mid-measure edit is heard on the next bar line, not before.
  - [x] A chair's note is a slot of the measure's chord inside its own range.
  - [x] Every other `stepNotes` case passes unmodified, but one, re-pinned (below).

  **As built:** `seatsOn(measure, roster)` over a module `seatsForMeasure` map (two kept, the oldest read dropped);
  `killAll` clears it, as it puts the transport back at 0. One pin moved: the melody journey's "members of one Company
  journey at different max intensities" had two company members out, so the shallow one became the deep one's second
  chair; its shallow member is now Docked and `'charging'` (no seat; `stepNotes` reads it all the same), so the case
  still checks the journey and nothing else. Beyond the plan: a `killAll` case (a measure read before it is read
  afresh) and "a measure first read after the edit seats from that read". Mutants run with `-t "roadmap 99 Task 13"`,
  all killed: the seats re-read each step (1 fail); no seats handed in (4); a missing measure reading the newest kept
  seats (1); the chair moved on row 0, not the measure's chord (4); `killAll` keeping the seats (1). Full suite: 375
  files, 15,212 pass, 0 fail, 1 skipped.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts` passes, and the files that mock `AudioEngine` pass.
  - [x] `npm run build:types`, `npm run lint` clean.
  - [x] Look — dev server on Kryndara (12, 68): a company's section sounds as harmony, not twelve independent lines.
        Heard at Gate B, passed (Crawford, 2026-12-03); ticked on his "ok, then i'm calling those checkpoints passed".
        Not done: a listen is an ear's, and the `?debug` seats line that would show the seats lands in Task 19. Owed
        at Checkpoint C. At Checkpoint C a probe showed what it can without an ear (see Checkpoint C): each company
        out sings as one, its chairs on its lead's steps. The listen stays his.

  **Dependencies:** Tasks 5, 12.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S (one source file, one test file)

- [x] **Task 14: `loudnessFloor.ts`, `headroom.ts` — `leadLiftDb` and `SEAT_LEAD_MARGIN_DB`**

  **Description:** `SEAT_LEAD_MARGIN_DB = 3` in `headroom.ts` (Crawford: "about 3 dB"). `leadLiftDb(leadLevel,
  chairLevels, floorLift)` in `loudnessFloor.ts`: `max(clampLift(floorLift), clampLift(max(chairLevels) + margin −
  leadLevel))`; with no chairs, the floor lift; a NaN lead level or an empty mark reads as the floor lift. The parts
  bin's `singerLiftDb` shape. Pure.

  **Proof:** RED test — `src/engine/loudnessFloor.test.ts`: the margin over the loudest chair; never under the floor
  lift; never over `LOUDNESS_LIFT_MAX_DB`; no chairs gives the floor lift; a NaN level gives the floor lift.

  **Acceptance criteria:**
  - [x] `leadLiftDb(−30, [−30, −28], 0)` is 5; `leadLiftDb(−20, [−40], 2)` is 2; `leadLiftDb(−40, [−20], 0)` is 12.

  **As built:** two lines: the loudest chair level (a NaN chair passed over), then `max(clampLift(floorLift),
  clampLift(loudest + margin − lead))`. The first cut had an early return for no chairs or a NaN lead; its mutant lived,
  because the loudest of no chairs is −Infinity and a NaN sum clamps to 0, so both already give the floor lift; it was
  deleted. Beyond the plan's cases: a NaN chair passed over, a silent chair (−Infinity) marking nothing, a silent lead
  lifted to the cap, a floor lift over the cap held at it, a NaN floor lift read as 0. Mutants run by hand, all killed:
  the floor lift not the least (10 fail); no cap on the seat lift (4); the floor lift unclamped (2); the quietest chair
  marking (5); NaN chairs kept (1); no margin (5).

  **Verification:**
  - [x] `npx vitest run src/engine/loudnessFloor.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/loudnessFloor.ts`, `src/engine/audioEngine/headroom.ts`, `src/engine/loudnessFloor.test.ts`

  **Estimated scope:** XS

- [x] **Task 15: `AudioEngine.ts` — the lead's lift on the bus, beside the floor lift**

  **Description:** `seatLifts: Map<string, { gain: number }>`; `takeSeatLifts(world, at)` on the first step of a
  measure (or a measure whose seats were just read for the first time), from the same store read: the seats of the
  measure, and for each lead with a chair its `leadLiftDb` over its chairs' levels (the Architecture Decisions' level
  formula, through `storedVoiceOf`, `ownVoiceLevel`, `floorLiftDb` and `robotBusGain`), kept as a gain; a robot no
  longer leading with a chair deleted. Hands back the robots whose lift moved. `busGainTarget` reads the seat lift in
  place of the floor lift where there is one. `writeFloorLifts` becomes `writeBusLifts` and writes both maps' moves,
  one write a bus a step with `VOLUME_RAMP_SECONDS`. `isFloorOff()` takes nothing and clears the map (A15); `killAll`
  clears it.

  **Amended at Gate A (Crawford, 2026-12-03: "leave it out"):** a later lead (seated `lead`, naming the first lead) is
  left out of the lift: it is not counted among the first lead's chairs, and it takes no seat lift of its own (its
  floor lift stands). "A lead with a chair" means the first lead; the test adds "four out: the fourth's level does not
  move the first lead's lift, and the fourth is not lifted".

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: the lead's bus target carries the lift while it leads with a
  chair (about 3 dB over a same-voice chair at Volume parity, read as a gain ratio); not when alone; not when nobody is
  out; a chair is not lifted beyond its floor lift; a lead that docks falls back to its floor lift on the next bar
  line; `?floor=off` (the `debugParams` mock) lifts no lead. Mutants: the chairs in the rest replaced by the fleet; the
  lift kept after the lead docks.

  **Acceptance criteria:**
  - [x] The lift is a fact about the lead and its own chairs (a louder freelancer beside them does not move it).
  - [x] One write a bus a step; a lift that did not move writes nothing.
  - [x] No new audio node; the floor lift's cases pass unmodified.

  **As built:** the cases went into `src/engine/AudioEngine.floor.test.ts`, not `AudioEngine.test.ts`: the floor lift's
  engine cases live there with the harness that reads a bus (reserveVoice's Gains), and the seat lift shares that bus.
  `seatLifts` is a `Map<string, number>` (a gain); `busGainTarget` reads `liftOf(id)`: the seat lift, else the floor
  lift, else 1. `takeSeatLifts(world, at)` runs on the first step the melody tick plays of a measure (`seatLiftsMeasure`
  marks it), reads the same memoised seats as the notes (`seatsOn`), and lifts each first lead with a chair through
  `seatLevelOf` (voice level, floor lift, and the Volume taper of the robot's own voice entry, as the bus is set from
  it). A robot counts as moved when its lift as `busGainTarget` reads it moved, so a lead whose seat lift equals its
  floor lift writes nothing. `processMelodyStep` merges the floor's and the seats' moves into one `writeBusLifts` (the
  renamed `writeFloorLifts`): one write a bus a step, a seat move a ramp over `VOLUME_RAMP_SECONDS`. `?floor=off` takes
  nothing and drops every lift on its next step; `killAll` clears the map and the measure. Cases beyond the plan's:
  written as a ramp; a lead already 3 dB over keeps its floor lift and writes nothing; a quiet lead over a quieter chair
  keeps its floor lift; the loudest of two chairs marks; a chair at a louder Volume lifts further; a chair edited
  mid-measure moves the lift on the next bar line; the chair that becomes the lead is lifted on that bar line; `?floor
  =off` turned on mid-world. Mutants run by hand, all killed: the chairs replaced by the fleet (2 fail); the lift kept
  after the lead docks (2); a later lead counted as a chair (1); the chair's floor lift left out (1); the chair's Volume
  taper left out (2); the lead's floor lift not the least (1, after a case was added; it lived first); taken every step
  (1, likewise); `?floor=off` ignored (2); `busGainTarget` reading the floor lift first (8); moves read raw, not as
  `busGainTarget` reads them (1); seat moves not written (9); `killAll` keeping the lifts (1).

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.test.ts` passes, and the files that
        mock `AudioEngine` pass (12 files, 1,408 tests).
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 13, 14.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** M (one large source file, one test file)

- [x] **Task 16: integration — one bar line and a handover**

  **Description:** Two `AudioEngine.test.ts` cases over a built store world (the pattern of the song form's Task 35):
  a company of three out on a known section plays, on one step, the lead's slot and two moved slots that are all slots
  of the measure's chord, and the lead's bus is lifted; at a handover (a leaving company Active and `'returning'`
  beside an arriving one Active) each company has its own lead, each lifted over its own chairs (A2), and a Docked
  `'charging'` first member leaves the lead to the next member out.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: the two cases above.

  **Acceptance criteria:**
  - [x] Three sounding notes on the step, three distinct robot ids, three chord slots, one lifted bus.
  - [x] Two leads at a handover, two lifts, each over its own chairs' levels.

  **As built:** a describe nested in Task 13's (it shares its fixtures: the lead's bar, the members' own bars, the
  chord rows of `TEST_INTRO`), over the store as `setupSeats` holds it, not a run of the lifecycle: each robot carries
  a voice the level reads, and a voice reserved on a bus that records its ramps and points (the Gain swapped for the
  reserve, as the fade cases do). One `processMelodyStep` on step 6 of measure 5 (row 4) plays both cases; the lifts
  are worked out by the app's own `ownVoiceLevel`, `floorLiftDb` and `leadLiftDb`. In the handover the arriving
  company is quiet, so its chair counts its floor lift, and the leaving company's chair is louder than it, so a lift
  over the fleet would differ (both checked as preconditions). As the code was built, both cases passed on their first
  run; they were proved by mutants run by hand, all killed: no seats handed in (2 fail); the chord read from row 0 (2);
  the chairs replaced by the fleet (1); seat moves not written (2); a docked member takes a seat (1); one lead for
  every company (1); the chairs' floor lift left out (1, after the arriving company was made quiet; it lived first).

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts` passes (557 tests).
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 15.

  **Files:** `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S (one test file)

### Checkpoint C: the registry and the engine
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; any pre-existing unrelated failure named).
      Run 2026-12-03 at Task 16: 375 files, 15,242 pass, 0 fail, 1 skipped; types clean; lint 0 errors (the 4 old
      warnings).
- [x] `npm run build` clean (the old chunk-size notice only).
- [x] A cast company sings by seat on the dev server, the lead on top; a company of one plays as before.
      Heard at Gate B, passed (Crawford, 2026-12-03); ticked on his "ok, then i'm calling those checkpoints passed".
      Seen, not heard (2026-12-03): a headless probe on the dev server (Vite on 5199) played the three presets for 2
      to 2.5 minutes each, wrapping `processMelodyStep` and `scheduleNote` in the page and reading `seatsAt` over the
      store's roster each measure. Every company out sang by seat: Kryndara 56 measures (92 chair bars, 46 later-lead
      bars), Halcyon Drift 48 (76, 0), Vessport Null 39 (72, 36). Every chair note fell on a step its lead sounded, and
      every lead step was matched by each chair (774 of 774, 536 of 536, 804 of 804). A later lead sang its first
      lead's notes unmoved. At Kryndara's handover (m36) both companies were out, each with its own lead and chairs.
      No console error or page exception on any world. Not seen: no company of one came out on any preset in that
      time (its own melody is held by Task 13's case); "the lead on top" is a level the page cannot read without a
      hook into Tone, so it rests on Tasks 15 and 16 and his ear. Seen, for Gate B: a third chair high in its range
      repeats one pitch while its lead moves in some bars (Kryndara 5 of 46 third-chair bars, at B6, Bb6 or Ab6;
      Halcyon Drift 2 of 38; Vessport Null 0 of 36). Left unticked: the box asks for a listen.
- [x] Reviewed with Crawford before Phase 4.
      Passed (Crawford, 2026-12-03, after Gate B: "ok, then i'm calling those checkpoints passed").

---

## Phase 4: The screen, the overlay and the runs

- [x] **Task 17: `CompositionSections.tsx`, `content/copy/probe.ts` — the `chair` prop, the dim and the note**

  **Description:** `'probe.composition.syncing': { human: 'This probe is currently syncing; please wait for changes' }`
  (Crawford's stand-in; Stage 8's words come later). Both sections gain `chair?: boolean`:
  `CompositionRhythmMelodySection` dims Density, Motif Length, Pitch Repeat, Note Variance, Max Intensity and Journey
  when `chair || disabled`, and the Click Track toggle on `disabled` alone; `CompositionDetailsSection` dims Rests and
  Accents on `chair || disabled` (Q2, default) and Octave Min and Max on `disabled` alone. When `chair` is true each
  renders one line, the content entry's `human`, above its box. The content test's "every key referenced" holds because
  the entry and its reader land in one commit.

  **Proof:** RED test — `src/components/robot/CompositionSections.test.tsx`: with `chair` the eight controls render
  `disabled` and the note renders with the entry's text; Octave Min and Max and the Click Track toggle stay live;
  without `chair` nothing is dimmed and no note renders; `disabled` alone dims everything as today, octaves included.

  **As built:** each section returns its box with the note in front of it (a fragment); the note is a
  `<p role="note">` in the held-off note's class (`HeldOffNote.css`, imported by the sections), the look the app
  already gives a line beside dimmed controls. Fourteen cases, RED 5 of them before the prop was read. Hand mutants, both
  killed: the Click Track dimmed by a chair (1 fails); Octave Min dimmed by a chair (2).

  **Acceptance criteria:**
  - [x] Eight controls dimmed, values kept; two octave sliders and the dev toggle live; one note line per open section.
  - [x] `disabled`'s behaviour is unchanged (the company screen's cases pass).

  **Verification:**
  - [x] `npx vitest run src/components/robot/CompositionSections.test.tsx src/content/content.test.ts` passes, and
        `RobotScreen.test.tsx` (which mocks the sections) passes. With `CompanyScreen.test.tsx`: 4 files, 518 tests.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/components/robot/CompositionSections.tsx`, `src/content/copy/probe.ts`, `src/components/robot/CompositionSections.test.tsx`

  **Estimated scope:** S (two source files, one test file)

- [x] **Task 18: `src/hooks/useIsChair.ts`, `RobotScreen.tsx` — the chair read on the robot screen**

  **Description:** `useIsChair(robotId)`: `useLocaleStore((s) => { const role = seatsAt(s.locales[localeId]?.robots ??
  []).get(robotId)?.role; return role === 'second' || role === 'third'; })`, with `localeId` from `useActiveLocaleId`.
  `useRobotSubsectionRenderer` (or `RobotScreenPanel`, wherever the sections' props are built) reads it once and
  passes `chair` to both Composition sections. The company and All Probes screens pass nothing (A23).

  **Proof:** RED test — `src/components/panels/screen/screens/RobotScreen.test.tsx`: the mocked sections receive
  `chair: true` for a robot that is a chair (a company of two Active in the store, the second selected), `false` for
  its lead and for a freelancer; a store write that docks the lead and sets it `'charging'` flips the second to
  `false` on the next render, and one that lands a member out flips it `true`; a battery tick on another robot (an
  `updateRobot` of `batteryLevel`) does not re-render the screen (a render counter on the mocked section).

  **As built:** `useIsChair` is read in `useRobotSubsectionRenderer` (it runs in `RobotScreenPanel`) and joins the
  renderer's deps. Ten cases (the second and third of a company out are chairs; the lead, a later fourth lead and a
  freelancer are not; Details gets the same answer; a member home in its station is not out; a dock write flips a
  chair to false, a landing flips it to true; two battery ticks re-render neither the screen nor the section), all ten
  RED first (`chair` reached the stubs as `undefined`). Hand mutants, all killed: only `second` a chair (1 fails); any
  seat a chair (6); the hook subscribed to the whole roster and worked the seats out after (1, the battery case).

  **Acceptance criteria:**
  - [x] The screen and the engine agree by construction: both read `seatsAt` of the same roster.
  - [x] A battery tick does not re-render; a seat flip does.

  **Verification:**
  - [x] `npx vitest run src/components/panels/screen/screens/RobotScreen.test.tsx` passes (290 tests).
  - [x] `npm run build:types`, `npm run lint` clean.
  - [x] Look — dev server on Kryndara, a chair selected during its company's section: the eight controls dimmed with
        the note, the octaves live; its lead selected: everything live, no note; phone width and desktop.
        Done 2026-12-03, headless on the dev server (Vite on 5199), 1440 and 390 wide: the chair Glass Pilot (second
        seat; lead Solar Seeker) showed the note above each box, Density, Phrase Length, Pitch Repeat, Note Variance,
        Max Intensity, the three Journey options, Rests and Accents dimmed, Octave Min and Max and the Click Track
        live; Solar Seeker showed nothing dimmed and no note. The role was read again at each look (second, lead). No
        console error or page exception.

  **Dependencies:** Tasks 5, 17.

  **Files:** `src/hooks/useIsChair.ts`, `src/components/panels/screen/screens/RobotScreen.tsx`, `src/components/panels/screen/screens/RobotScreen.test.tsx`

  **Estimated scope:** S (one new hook, one component, one test file)

- [x] **Task 19: `hudLines.ts`, `AudioDebugHud.tsx` — the `?debug` seats line**

  **Description:** `HudWorld` gains `robots?: readonly HudRobot[]`; `AudioDebugHud` passes the locale's robots;
  `seatsLine(world)` groups `seatsAt(robots)` by lead in roster order, each company as `<lead name> L · <name> 2 ·
  <name> 3`, companies joined by ` | `, prefixed `seats `; `seats -` with nobody seated or no robots. Added to the
  lines after `songLine` (A21).

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: one company of three gives `seats A L · B 2 · C 3`;
  two companies give both joined by ` | `, in roster order; nobody seated gives `seats -`; no robots gives `seats -`.

  **As built:** a later lead sits with its first lead's company, marked `L` in its place (`seats A L · B 2 · C 3 · D
  L`). Seven `hudLines` cases (one company, two in their leads' roster order, a later lead, a company of one,
  freelancers and members home left out, the three dashes, the placement) and one `AudioDebugHud` case (the locale's
  seats, then a member docking). RED 9: those eight and the song line's placement case, whose next line is now the
  seats line, not the events (a pin moved, `no events` to `^seats `). The overlay selects the locale's whole robot
  array, so a battery tick re-renders it; it re-renders on the 500 ms diagnostics sample anyway. Hand mutant killed:
  no dash with nobody seated (1 fails).

  **Acceptance criteria:**
  - [x] The line is in roster order and reads the same `seatsAt` the engine reads.
  - [x] `AudioDebugHud.test.tsx` passes with the new prop.

  **Verification:**
  - [x] `npx vitest run src/components/debug/hudLines.test.ts src/components/debug/AudioDebugHud.test.tsx` passes (87
        tests; `App.test.tsx`, which mounts the overlay, passes too).
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 5.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/AudioDebugHud.tsx`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** S

- [x] **Task 20: the cost run and the browser runs**

  **Description:** The harness's second `it`: `entriesForStep`'s time a step with twelve robots registered, a company
  of three seated and of six, beside the no-seat read, over enough steps to average (spec §5.3; the bar is 1.5 µs a
  step per chair over today's; the C branch's duet miss, 1.25 µs a part, is the reference; a miss is flagged, not
  fixed). Then the browser runs with `?debug` on Kryndara (12, 68): a chorus watched end to end with the seats line; a
  robot moved out of the singing company mid-section (its own melody from the next bar, the line closing up); a robot
  from earlier in the roster moved in (the lead changes on the next bar); a handover (two leads on the line); the dim
  and the note on a chair. Each is recorded in Results.

  **Proof:** Run — `npm run sketch:leads` prints the cost rows. Look — the five browser runs above, recorded in Results.

  **As built:** the cost is the harness's second `it`. **The bar is MISSED: about 5.2 µs a step a chair** (Results,
  "Task 20"), most of it `seatChair` re-seeded every step; flagged, not fixed. The browser runs were headless (seen,
  not heard); run 3 could not be done as written under the song form and was done as the lead moved out and back in
  (Results says why).

  **Acceptance criteria:**
  - [x] The cost rows are in Results, met or missed.
  - [x] The five browser runs are in Results with what was seen and heard. Seen, all five (run 3 as its equivalent);
        not heard: the listen is Gate B's. Left unticked for that; ticked when Gate B passed (Results, "Gate B").

  **Verification:**
  - [x] `npm run sketch:leads` run; the browser runs done on the dev server; both recorded.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 16, 18, 19.

  **Files:** `scripts/sketch/companyLeads.harness.ts`

  **Estimated scope:** S (one harness file; the runs)

### Checkpoint D = Gate B: the stop point (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
      Run 2026-12-03 at Task 20: 375 files, 15,274 pass, 0 fail, 1 skipped (+32: Tasks 17, 18, 19's 14, 10 and 8);
      types clean; lint 0 errors (the 4 old warnings); build clean (the old chunk-size and dynamic-import notices).
- [x] Results hold Task 20's rows and runs. The cost bar is MISSED (about 5.2 µs a chair against 1.5), flagged with
      its likely cause for his call.
- [x] **Crawford's listen on the three preset worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143,
      −57), eyes off the screen: it passes if he knows a company by its tune the second time its section comes round,
      and no chorus is a one-pitch pulse.** With it: the lead on top of its chairs; a company edit mid-section heard on
      the next bar; the dim and the note on a chair; one phone. Stop here until he has.
      **Passed, nothing moved** (Crawford, 2026-12-03; Results, "Gate B"). On the cost miss he chose the memo (Task 21).

- [x] **Task 21: what he moved, pinned**

  **Description:** Whatever Gate B moves: the chair tables, the margin, the floors, and the tests that pin them. The
  leads run again; its rows and his words go into the spec's "As built" (Task 24) and Results below. If he moves
  nothing, this task is the Results note alone.

  **Proof:** Run — `npm run sketch:leads` after the move; the pinned tests pass.

  **As built:** Gate B moved no number (Results, "Gate B"). On Task 20's cost miss Crawford chose "Add the memo
  first", so this task is the memo, proved by a RED test: `melodyRegistry.ts` keeps a chair's `seatChair` on its
  registration with the world it was drawn in (`keptChair`), drawn on its first read as a chair in a world, drawn again
  in a new world or after a new registration. The chair's kept-bar key gains the world key: without it a chair whose
  direction is the same in two worlds sang the first world's moved home bar in the second (found while writing the
  memo's cases; it was so before the memo too, the rolls are the world's). Six cases in `melodyRegistry.test.ts` (the
  mock now wraps `seatChair` too): one draw a chair over 48 steps; none for a first or later lead; the kept version
  sings what a fresh draw gives; a new world draws again and sings at once; a new world keeping the direction sings
  its own rolls; a new registration draws again. RED 4 of them (48 draws, 4 draws, 96 draws; and the stale home bar).
  Hand mutants, both killed: the memo blind to the world (2 fail); the world left out of the kept key (1). The leads
  run's tables read exactly as at Task 10 (the memo changes no note). The cost, A/B in one session (Results, "Task
  21"): about 6.5 µs a chair less, still over the 1.5 µs bar.

  **Acceptance criteria:**
  - [x] The constants hold his numbers (none moved); the tests pin them; Results show before and after (the cost).

  **Verification:**
  - [x] `npx vitest run src/data/bands/founder.test.ts src/engine/companySeats.test.ts src/engine/loudnessFloor.test.ts`
        passes (84 tests; nothing in them moved). The memo: `melodyRegistry.test.ts`, `companySeats.test.ts`,
        `AudioEngine.test.ts` and `AudioEngine.floor.test.ts`, 683 tests, pass.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate B.

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`

  **Estimated scope:** XS

---

## Phase 5: The docs

- [x] **Task 22: `MELODY_SYSTEM.md`, `HARMONY_SYSTEM.md`, `AUDIO_SYSTEM.md` — the company melody, the ladder, the lift**

  **Description:** `MELODY_SYSTEM.md` gains a section, "The company melody": the seats (§1.3, §1.4), a chair's part
  (§1.5, the sixteenth-keyed roll, the no-room fall, the octave rule), the lift (§1.6), the `?debug` line, and what a
  user's edit does (§1.8's table). `HARMONY_SYSTEM.md` gains `chordLadder` beside `stepInPalette`. `AUDIO_SYSTEM.md`'s
  bus section names the lead lift beside the floor lift in `busGainTarget`, the `seatLifts` map and `?floor=off`.
  Every identifier spot-checked against the shipped source, not this plan.

  **Proof:** Read — human review. No test file.

  **As built:** `MELODY_SYSTEM.md` gains "The company melody (roadmap 99)" (the seats, a chair's part, the lead's lift,
  what a user's edit does, the `?debug` seats line, the founder band) before the world tune's stub, whose last line
  and the Playback Integration paragraph now point at it. The edit table departs from spec §1.8 in one row, as built: a
  lead's edit is followed on the chairs' next read, not the next bar line (a new registration is a new kept bar, Task
  12's case). `HARMONY_SYSTEM.md`'s API block gains `pitchClass` and `chordLadder`, a paragraph on the ladder a chair
  walks, and its `stepNotes` sketch reads the chord before the entries. `AUDIO_SYSTEM.md`'s Note Resolution Pipeline
  gains the seats and the chord read first, the lead's lift, `liftOf`, `takeSeatLifts`, `writeBusLifts` (it named
  `writeFloorLifts`, renamed at Task 15) and `?floor=off` dropping the lead lift. Names spot-checked against the
  source: `seatsAt`, `Seat`, `seatsOn`, `seatsForMeasure`, `seatChair`, `keptChair`, `chairInterval`, `leadSounding`,
  `chairSlot`, `chairEvents`, `seatedOnStep`, `barOnMeasure`, `entriesForStep`, `chordLadder`, `pitchClass`,
  `leadLiftDb`, `SEAT_LEAD_MARGIN_DB`, `SEAT_CHAIR_UP_ODDS`, `SEAT_SECOND_CHAIR_ODDS`, `SEAT_THIRD_CHAIR_ODDS`,
  `takeSeatLifts`, `seatLifts`, `liftOf`, `writeBusLifts`, `isFloorOff`, `seatsLine`, `FOUNDER_BANDS`, `founderBands`,
  `founderIndices`.

  **Acceptance criteria:**
  - [x] Each named function, constant and map exists in the shipped source under that name.
  - [x] No "keep the existing sound" clause (pre-v1).

  **Verification:**
  - [x] Manual review against the final code (mine; Crawford's read is his).
  - [x] `npm run build:types`, `npm run lint` clean (docs-only).

  **Dependencies:** Task 21.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/AUDIO_SYSTEM.md`

  **Estimated scope:** S (docs only)

- [x] **Task 23: `COMPANIES.md`, `SONG_SYSTEM.md`, `PROCEDURAL_GENERATION.md`, `ROBOT_LIFECYCLE.md`, `UI_SHELL.md`**

  **Description:** `COMPANIES.md`: "What a company is to the song" (the seats) and the founder band under families
  (`founderIndices`, `founderBands`, the three callers). `SONG_SYSTEM.md`: "Every robot still plays its own melody"
  becomes the seats' rule (a cast company by seat, freelancers their own). `PROCEDURAL_GENERATION.md`: the `:seat:`
  stream and its 17 draws; the founder band. `ROBOT_LIFECYCLE.md`: one line, a recalled robot keeps its seat until it
  is in its station. `UI_SHELL.md`: the robot screen's dim and note, `useIsChair`.

  **Proof:** Read — human review. No test file.

  **As built:** `COMPANIES.md` gains "The founder band (roadmap 99)" under the family (the four keys, how each narrows,
  `founderIndices` and its five readers: `spawnInitialRoster` (which hands `spawnRobot` its `founder` option),
  `generateRobotRosterBaseline`, `applyDealToBaselines`, `applyAspectDeal`, `rederiveLoading`; the leads run's numbers), its "max intensity
  of 0 keeps the company home" line put in the past, and "A company out sings by seat" in "What a company is to the
  song". `SONG_SYSTEM.md`'s opening line and "The cast" say a cast company sings by seat, and the `?debug` section names
  the seats line. `PROCEDURAL_GENERATION.md` gains a table: the founder band (the same draws into a narrower band), the
  `:seat:` stream and its 17 draws, the seats (no draw). `ROBOT_LIFECYCLE.md`'s Recall gains the line on the seat kept
  to the station. `UI_SHELL.md`'s screens gain the chair's dim, the note, `useIsChair` and `chair` against `disabled`.
  Task 22's two COMPANIES links were pointed at the headings' real anchors. One stale source comment fixed beside it:
  `aspectDeal.ts` said `founderBands` moves "three" Melody keys (four since Gate A).

  **Acceptance criteria:**
  - [x] Each named identifier exists in the shipped source under that name.

  **Verification:**
  - [x] Manual review against the final code (mine; Crawford's read is his).
  - [x] `npm run build:types`, `npm run lint` clean (docs-only).

  **Dependencies:** Task 21.

  **Files:** `docs/COMPANIES.md`, `docs/SONG_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`, `docs/ROBOT_LIFECYCLE.md`, `docs/UI_SHELL.md`

  **Estimated scope:** S (docs only)

- [x] **Task 24: `CLAUDE.md`'s line, the spec's "As built", roadmap 99 and plan.md**

  **Description:** On Crawford's yes to Q4 (2026-12-03), the diff shown to him before the commit: `CLAUDE.md`'s
  `MELODY_SYSTEM.md` reference line gains "the
  company melody: the seats, a chair's part and the lead's lift (roadmap 99)"; the Melody Logic guardrail is
  unchanged. The spec gains an "As built" section: Gate A's and Gate B's numbers and his words, the departures this
  plan's Architecture Decisions made (the `founderIndices` helper, `chairEvents`, `barOnMeasure`, the `seatLifts`
  mechanism, the `chair` prop), and the status line moves to built. Roadmap 99's entry says built and merged-pending;
  plan.md's Stage 2 says done, Stage 3 next.

  **Proof:** Read — human review. No test file.

  **As built:** CLAUDE.md's `MELODY_SYSTEM.md` line gains Q4's words, the diff shown to Crawford before the commit.
  The spec gains §8 "As built" (Gate A's numbers and words, Gate B's, the cost before and after the memo, the nine
  departures, three things found and left open) and its status line says built. Roadmap 99 says built, both gates
  passed, the merge pending, and names Pitch Repeat among the founder's keys; plan.md's Stage 2 says done, Stage 3 next.

  **Acceptance criteria:**
  - [x] CLAUDE.md's one line changed and nothing else in it.
  - [x] "As built" records every number he moved and every decision that departed from the spec.

  **Verification:**
  - [x] Manual review (mine; Crawford's read is his).
  - [x] `npm run build:types`, `npm run lint` clean (docs-only).

  **Dependencies:** Tasks 22, 23.

  **Files:** `CLAUDE.md`, `docs/specs/COMPANY_MELODY.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** XS (docs only)

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
      Run 2026-12-03 after Task 24: 375 files, 15,280 pass, 0 fail, 1 skipped (+6: Task 21's cases); types clean;
      lint 0 errors (the 4 old warnings); build clean (the old chunk-size and dynamic-import notices).
- [x] Every automated acceptance criterion across the tasks is met; every box above is ticked or its miss named.
      Named misses: the cost bar (§5.5), missed at Task 20 and still missed after Task 21's memo (Results, "Task
      21"), then closed at the measured cost (Crawford, 2026-12-04; Results, "The test and the bar"); Task 25 waits
      on the merge. Checkpoints A and C's "Reviewed with Crawford" boxes, Task 16's listen and
      Checkpoint C's listen: passed by Crawford the same day ("ok, then i'm calling those checkpoints passed").
- [x] Docs reflect the shipped API: every documented name spot-checked against source (Tasks 22 to 24's As built).
- [x] Any Look not done this session is named here, never silently skipped. No browser look was run after Task 21:
      the memo changes no note (the leads run's tables read as at Task 10, and the registry's cases pin the chair's
      notes to a fresh draw), so Task 20's runs and Gate B's listen stand for it.
- [x] Ready for Crawford's PR. **He opens and merges it.**

- [x] **Task 25: the archive, after the merge**

  **Description:** On a docs branch from `main` after the merge: roadmap 99 to `docs/todo/archive/` with its stub
  (the archive conventions), the plan's boxes ticked on his word, and plan.md's Stage 2 line pointing at the archive.

  **Proof:** Read — human review.

  **Acceptance criteria:**
  - [x] Roadmap 99 archived with a stub; plan.md's stage line updated.

  **Verification:**
  - [x] `npm run lint` clean (docs-only).
  - [ ] Manual review by Crawford. Each link was checked by a script (file and heading anchor) on 2026-12-04: the
        archived 99, the stub, plan.md, backlog.md and this file, none broken.

  **Dependencies:** The merge.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/archive/…`, `docs/todo/plan.md`, this file

  **Estimated scope:** XS

  **As built (2026-12-04):** on `docs/archive-99` from `main` at the merge (PR #676). Roadmap 99 moved whole to the
  archive, links rebased; its stub keeps the heading and has no open item. plan.md does as it did for Stage 1 (roadmap
  97's Task 45): Stage 2's section is gone and the intro names roadmap 99 in the archive and says Stage 3 is next, the
  stage numbers kept.

## Results

Filled in as the gates are run. Gate A: the leads run's tables (Task 9), with the band and without, under Classic and
each Melody aspect; the chord-pulse count; the founders the rail holds; the chair intervals per role. Task 10: his
picks, before and after. Task 20: the cost rows and the five browser runs. Gate B: his words on the three worlds and
the phone; Task 21: what he moved, before and after.

### Gate A: the leads run (Task 9, 2026-12-03)

`npm run sketch:leads` at the Task 9 commit, first cuts in place (Density floor 40, Note Variance floor 3, lit 1; the
chair tables 90/7/3 and 35/25/40). 121 worlds, 288 seeded company leads. The tables are as the harness wrote them.

#### The lead probe (home melodies, Classic)

| Run | Leads | Notes a bar (median) | 3 or fewer | Pitches a bar (median) | One pitch (chord pulse) | 4+ notes and 3+ pitches | Never develops | Worlds with a one-pitch lead | Founders under the Density floor |
|---|---|---|---|---|---|---|---|---|---|
| band on | 288 | 8 | 13.9 % | 5 | 17 (5.9 %) | 79.9 % | 0.0 % | 16 of 121 | 138 (47.9 %) |
| band off | 288 | 5 | 33.7 % | 3 | 56 (19.4 %) | 51.4 % | 27.8 % | 44 of 121 | 214 (74.3 %) |

The band-off row is the 2026-12-02 probe, row for row. "Founders under the Density floor" with the band on are the
ones the attack rail holds (a slow attack caps density below 40).

#### Every founder dealt each Melody aspect (home melodies)

| Run | Leads | Notes a bar (median) | 3 or fewer | Pitches a bar (median) | One pitch (chord pulse) | 4+ notes and 3+ pitches | Never develops | Worlds with a one-pitch lead | Founders under the Density floor |
|---|---|---|---|---|---|---|---|---|---|
| hypnotic, band on | 288 | 7 | 13.9 % | 2 | 68 (23.6 %) | 29.5 % | 0.0 % | 59 of 121 | 138 (47.9 %) |
| hypnotic, band off | 288 | 7 | 13.9 % | 2 | 68 (23.6 %) | 29.5 % | 27.8 % | 59 of 121 | 138 (47.9 %) |
| mechanical, band on | 288 | 7 | 21.2 % | 4 | 44 (15.3 %) | 70.8 % | 0.0 % | 37 of 121 | 138 (47.9 %) |
| mechanical, band off | 288 | 7 | 21.2 % | 2 | 68 (23.6 %) | 47.2 % | 27.8 % | 58 of 121 | 138 (47.9 %) |
| wandering, band on | 288 | 6 | 19.1 % | 6 | 0 (0.0 %) | 80.9 % | 0.0 % | 0 of 121 | 138 (47.9 %) |
| wandering, band off | 288 | 4 | 25.7 % | 4 | 0 (0.0 %) | 74.3 % | 27.8 % | 0 of 121 | 237 (82.3 %) |
| chanting, band on | 288 | 8 | 0.0 % | 2 | 73 (25.3 %) | 28.1 % | 0.0 % | 62 of 121 | 138 (47.9 %) |
| chanting, band off | 288 | 8 | 0.0 % | 2 | 73 (25.3 %) | 28.1 % | 27.8 % | 62 of 121 | 138 (47.9 %) |
| tumbling, band on | 288 | 7 | 20.8 % | 6 | 0 (0.0 %) | 79.2 % | 0.0 % | 0 of 121 | 138 (47.9 %) |
| tumbling, band off | 288 | 7 | 20.8 % | 6 | 0 (0.0 %) | 79.2 % | 27.8 % | 0 of 121 | 138 (47.9 %) |
| telegraph, band on | 288 | 2 | 97.2 % | 1 | 152 (52.8 %) | 1.0 % | 0.0 % | 98 of 121 | 288 (100.0 %) |
| telegraph, band off | 288 | 2 | 97.2 % | 1 | 152 (52.8 %) | 1.0 % | 27.8 % | 98 of 121 | 288 (100.0 %) |

#### Chair intervals (home and position 2; 707 chairs, each in both roles and both directions; each lead's own range)

| Role | Direction | Chair notes | Third, fourth or fifth | Second or tritone | Same note | Same note an octave away |
|---|---|---|---|---|---|---|
| second | up | 147336 | 74.3 % | 15.9 % | 9.8 % | 0.0 % |
| second | down | 147336 | 75.7 % | 15.8 % | 8.6 % | 0.0 % |
| second | both | 294672 | 75.0 % | 15.8 % | 9.2 % | 0.0 % |
| third | up | 147336 | 52.3 % | 20.2 % | 7.1 % | 20.4 % |
| third | down | 147336 | 51.2 % | 22.8 % | 5.8 % | 20.1 % |
| third | both | 294672 | 51.8 % | 21.5 % | 6.5 % | 20.3 % |

| Chord | Rungs | Second: 3rd/4th/5th | Second: 2nd/tritone | Second: same | Second: octave | Third: 3rd/4th/5th | Third: 2nd/tritone | Third: same | Third: octave |
|---|---|---|---|---|---|---|---|---|---|
| C G E D B | 5 | 85.1 % | 5.5 % | 9.4 % | 0.0 % | 51.3 % | 15.5 % | 6.7 % | 26.5 % |
| C G F D A | 5 | 82.3 % | 8.4 % | 9.3 % | 0.0 % | 52.8 % | 14.2 % | 6.6 % | 26.5 % |
| D A F C | 4 | 83.4 % | 7.6 % | 9.0 % | 0.0 % | 56.2 % | 18.6 % | 6.3 % | 18.9 % |
| F G B D | 4 | 63.3 % | 28.1 % | 8.6 % | 0.0 % | 56.2 % | 19.2 % | 5.8 % | 18.8 % |
| G D B A | 4 | 82.4 % | 7.0 % | 10.5 % | 0.0 % | 43.8 % | 28.6 % | 7.8 % | 19.8 % |
| A D C G E | 5 | 81.0 % | 8.3 % | 10.7 % | 0.0 % | 51.6 % | 14.0 % | 7.9 % | 26.5 % |
| Bb D C G F | 5 | 83.4 % | 6.0 % | 10.7 % | 0.0 % | 47.9 % | 17.7 % | 7.9 % | 26.5 % |
| Bb Eb C G F D | 6 | 83.5 % | 7.6 % | 8.9 % | 0.0 % | 67.5 % | 26.3 % | 6.1 % | 0.0 % |
| Ab Eb C G D | 5 | 66.6 % | 22.5 % | 10.9 % | 0.0 % | 41.4 % | 23.9 % | 8.2 % | 26.5 % |
| Db F C Ab Bb | 5 | 82.3 % | 10.7 % | 7.0 % | 0.0 % | 49.8 % | 19.5 % | 4.2 % | 26.5 % |
| B F# D# C# A | 5 | 64.1 % | 27.2 % | 8.7 % | 0.0 % | 43.1 % | 24.5 % | 5.9 % | 26.5 % |
| E C G# D Bb B | 6 | 42.4 % | 50.9 % | 6.7 % | 0.0 % | 59.7 % | 36.4 % | 3.9 % | 0.0 % |

#### No room (share of chair notes; a rolled 0 is not a fall)

| Role | Direction | Rolled 0 | Walked into another octave | No room, fell part way | No room, fell to the lead | No room, all |
|---|---|---|---|---|---|---|
| second | up | 2.9 % | 25.3 % | 6.1 % | 6.9 % | 13.1 % |
| second | down | 2.9 % | 22.7 % | 6.0 % | 5.7 % | 11.6 % |
| second | both | 2.9 % | 24.0 % | 6.0 % | 6.3 % | 12.3 % |
| third | up | 0.0 % | 55.4 % | 21.6 % | 7.1 % | 28.7 % |
| third | down | 0.0 % | 54.5 % | 21.9 % | 5.8 % | 27.7 % |
| third | both | 0.0 % | 54.9 % | 21.8 % | 6.5 % | 28.2 % |

#### What the run says (my reading; nothing moved)

- **The chord-pulse count is 17, not 0 (spec §5.5 MISSED).** 17 of 288 banded leads (5.9 %, 16 worlds) are still one
  pitch, down from 56 (19.4 %, 44 worlds). Every one of the 17 has a high Pitch Repeat (58 to 99), which the founder
  band does not touch; 15 of them are also held by the attack rail at a density of 15 to 30 (2 or 3 notes a bar), and
  5 have Note Variance off. A scratch what-if outside the harness (the founder's Melody fields drawn at its index under
  the narrowed Classic bands plus one more key), one-pitch leads of 288: the band as built 17 (16 worlds); plus a
  Pitch Repeat ceiling of 60, 3; of 40, **0**; Note Variance's off share at 0 alone, 15; both with a ceiling of 60, 2;
  both with 40, 0. The median of five pitches a bar and the 40 leads with three notes or fewer do not move in any of
  them.
- **The rail holds 47.9 % of founders under the Density floor** (138 of 288): the floor reaches about half of them.
  Raising it would not reach the rest; the rail wins (A18).
- **The second chair lands a third, fourth or fifth on 75.0 % of its notes** (the C branch's final run: 83.6 %), the
  lead's own note on 9.2 % (C: 2.9 %), because a founder's own octave range runs out of room more often than C's fixed
  `[3, 5]` did: 12.3 % of second-chair notes and 28.2 % of third-chair notes fell for want of room. Rough chords for
  the second chair: E C G# D Bb (50.9 % seconds or tritones), F G B D (28.1 %), B F# D# C# A (27.2 %), Ab Eb C G (22.5 %).
- **The third chair doubles the lead an octave away on 20.3 % of its notes** (C: 31.2 %) and in unison on 6.5 %; on
  the two six-rung chords it never doubles at the octave.
- **The theme stands where it is tighter, as designed:** Telegraph's leads are 52.8 % one-pitch with the band on or
  off, Chanting's 25.3 %, Hypnotic's 23.6 %, Mechanical's 15.3 % (23.6 % off). Wandering and Tumbling have none.

**For Gate A (his):** keep or move the Density floor (40) and Note Variance floor (3); whether the founder band takes
a fourth key, a Pitch Repeat ceiling (40 reaches 0 pulses here; a spec change, §1.7 names three keys); keep or move
the chair tables. One more question from Task 5: a company's fourth member out is dealt `lead` again and, as the spec
reads ("a lead's entry names itself"), has no chairs and plays its own melody. For a seeded family that is a different
tune from the first lead's. Keep it, or have a second lead double the first lead's melody (Task 12's to build)?

#### Gate A decisions (Crawford, 2026-12-03)

His words, to the four questions above in order: "1) keep 2) sure. 3) fine for now. 4) a fourth member should play
the first lead's melody".

1. **The floors stay:** Density 40, Note Variance 3 (and lit 1).
2. **The founder band takes a Pitch Repeat ceiling of 40** (`'robot.pitchRepeat': { max: 40 }`), the value the what-if
   took to 0 chord pulses. Built in Task 10; spec §1.7 amended.
3. **The chair tables stay** (90/7/3 and 35/25/40), "fine for now": Gate B may move them by ear.
4. **A later lead sings the first lead's melody,** not its own: `seatsAt` names the first lead as its `leadId` (Task
   10), and the registry gives it the first lead's entries (Task 12). Spec §1.3 amended.
5. **Follow-ups on the later lead** (his words: "1) a later lead plays at its own floor. 2) leave it out."): it plays
   at its own floor, as a chair does (Task 12), and the lead's lift leaves it out, neither counted as a chair nor
   lifted itself (Task 15). Spec §1.5 and §1.6 amended.

### Task 10: the run after his picks (2026-12-03)

`npm run sketch:leads` with the Pitch Repeat ceiling of 40 in the founder band (the floors and the chair tables as at
Gate A). Only the rows that moved are shown: the five Melody aspects other than Telegraph read exactly as at Gate A
(Hypnotic, Mechanical and Chanting stand, their Pitch Repeat bands lying wholly over 40; Wandering's and Tumbling's lie
wholly under it).

#### The lead probe (home melodies, Classic), after

| Run | Leads | Notes a bar (median) | 3 or fewer | Pitches a bar (median) | One pitch (chord pulse) | 4+ notes and 3+ pitches | Never develops | Worlds with a one-pitch lead | Founders under the Density floor |
|---|---|---|---|---|---|---|---|---|---|
| band on, Gate A | 288 | 8 | 13.9 % | 5 | 17 (5.9 %) | 79.9 % | 0.0 % | 16 of 121 | 138 (47.9 %) |
| band on, after | 288 | 8 | 13.9 % | 5 | **0 (0.0 %)** | 86.1 % | 0.0 % | 0 of 121 | 138 (47.9 %) |
| band off | 288 | 5 | 33.7 % | 3 | 56 (19.4 %) | 51.4 % | 27.8 % | 44 of 121 | 214 (74.3 %) |

The chord-pulse count reads 0, as spec §5.5 wants.

#### Telegraph, after (its 40 to 60 cut to 40 for a founder)

| Run | Leads | Notes a bar (median) | 3 or fewer | Pitches a bar (median) | One pitch (chord pulse) | 4+ notes and 3+ pitches | Never develops | Worlds with a one-pitch lead | Founders under the Density floor |
|---|---|---|---|---|---|---|---|---|---|
| telegraph, band on, Gate A | 288 | 2 | 97.2 % | 1 | 152 (52.8 %) | 1.0 % | 0.0 % | 98 of 121 | 288 (100.0 %) |
| telegraph, band on, after | 288 | 2 | 97.2 % | 2 | 110 (38.2 %) | 0.7 % | 0.0 % | 82 of 121 | 288 (100.0 %) |

#### Chair intervals, after (the leads moved, so the chairs' notes did)

| Role | Direction | Chair notes | Third, fourth or fifth | Second or tritone | Same note | Same note an octave away |
|---|---|---|---|---|---|---|
| second | up | 147336 | 73.8 % | 16.1 % | 10.0 % | 0.0 % |
| second | down | 147336 | 75.5 % | 15.6 % | 8.8 % | 0.0 % |
| second | both | 294672 | 74.7 % | 15.9 % | 9.4 % | 0.0 % |
| third | up | 147336 | 51.9 % | 20.4 % | 7.3 % | 20.4 % |
| third | down | 147336 | 49.9 % | 23.5 % | 6.1 % | 20.4 % |
| third | both | 294672 | 50.9 % | 22.0 % | 6.7 % | 20.4 % |

| Chord | Rungs | Second: 3rd/4th/5th | Second: 2nd/tritone | Second: same | Second: octave | Third: 3rd/4th/5th | Third: 2nd/tritone | Third: same | Third: octave |
|---|---|---|---|---|---|---|---|---|---|
| C G E D B | 5 | 84.2 % | 6.0 % | 9.8 % | 0.0 % | 49.3 % | 16.6 % | 7.2 % | 26.9 % |
| C G F D A | 5 | 81.7 % | 8.6 % | 9.7 % | 0.0 % | 51.8 % | 14.3 % | 7.0 % | 26.9 % |
| D A F C | 4 | 83.3 % | 7.9 % | 8.8 % | 0.0 % | 55.6 % | 19.7 % | 6.1 % | 18.7 % |
| F G B D | 4 | 63.2 % | 27.9 % | 8.8 % | 0.0 % | 55.6 % | 19.3 % | 6.1 % | 18.9 % |
| G D B A | 4 | 82.0 % | 7.3 % | 10.7 % | 0.0 % | 43.0 % | 29.7 % | 7.9 % | 19.4 % |
| A D C G E | 5 | 80.2 % | 8.6 % | 11.2 % | 0.0 % | 50.5 % | 14.2 % | 8.6 % | 26.8 % |
| Bb D C G F | 5 | 82.8 % | 6.0 % | 11.2 % | 0.0 % | 46.3 % | 18.4 % | 8.6 % | 26.8 % |
| Bb Eb C G F D | 6 | 83.3 % | 7.4 % | 9.3 % | 0.0 % | 67.1 % | 26.3 % | 6.6 % | 0.0 % |
| Ab Eb C G D | 5 | 65.7 % | 23.2 % | 11.0 % | 0.0 % | 40.5 % | 24.4 % | 8.4 % | 26.8 % |
| Db F C Ab Bb | 5 | 81.6 % | 11.7 % | 6.7 % | 0.0 % | 48.9 % | 20.4 % | 3.9 % | 26.8 % |
| B F# D# C# A | 5 | 65.5 % | 25.1 % | 9.4 % | 0.0 % | 42.3 % | 24.1 % | 6.7 % | 26.9 % |
| E C G# D Bb B | 6 | 42.5 % | 50.8 % | 6.7 % | 0.0 % | 60.1 % | 36.1 % | 3.9 % | 0.0 % |

#### No room, after

| Role | Direction | Rolled 0 | Walked into another octave | No room, fell part way | No room, fell to the lead | No room, all |
|---|---|---|---|---|---|---|
| second | up | 2.9 % | 24.6 % | 6.2 % | 7.1 % | 13.3 % |
| second | down | 2.9 % | 24.1 % | 6.3 % | 5.9 % | 12.2 % |
| second | both | 2.9 % | 24.3 % | 6.2 % | 6.5 % | 12.8 % |
| third | up | 0.0 % | 54.0 % | 21.8 % | 7.3 % | 29.1 % |
| third | down | 0.0 % | 54.4 % | 21.7 % | 6.1 % | 27.8 % |
| third | both | 0.0 % | 54.2 % | 21.7 % | 6.7 % | 28.5 % |

What moved, in short: no seeded lead is a chord pulse now (17 to 0); a lead meeting four notes and three pitches rose
from 79.9 % to 86.1 %; the chairs' shares moved by under a point each (the second chair's third, fourth or fifth 75.0 %
to 74.7 %, its same note 9.2 % to 9.4 %). Under Telegraph a founder's Pitch Repeat is 40 exactly, and its one-pitch
leads fall from 152 to 110.

### Task 20: the cost run and the browser runs (2026-12-03)

#### The cost (`npm run sketch:leads`, its second `it`)

`entriesForStep` a step, twelve robots registered, as the engine reads it (`robotOf` a roster find, the measure's chord
row, the seats worked out once a measure outside the step's time), over the first 8 sim worlds, 1,024 steps a case a
round, 7 rounds a world, the three cases timed in turn; a case's time is the median of its 56 rounds. The sketch config
runs the harness twice (its two projects); both runs:

| Case | Chairs | Later leads | µs a step | Over no seats | A chair | A seated member | Bar (1.5 µs a chair) |
|---|---|---|---|---|---|---|---|
| no seats | 0 | 0 | 16.93 / 16.01 | - | - | - | - |
| a company of three | 2 | 0 | 27.22 / 26.68 | 10.29 / 10.67 µs | 5.14 / 5.34 µs | 5.14 / 5.34 µs | **MISSED** |
| a company of six | 4 | 1 | 37.87 / 36.97 | 20.94 / 20.97 µs | 5.23 / 5.24 µs | 4.19 / 4.19 µs | **MISSED** |

**The bar is missed, about 3.5 times over** (spec §5.5: "a miss is flagged, not fixed"; nothing changed). Where it
goes, from a scratch timing of the pieces `seatedOnStep` runs each step for each chair (not in the repo): `seatChair`
(an alea seeded on the world key and robot id, then 17 draws) **2.95 µs a call**, re-run every step though its answer
never changes within a world; `robotJourney` 0.07 µs; the chair's kept-bar key string 0.20 µs; the rest is the lead's
`barOnMeasure` read again for each chair. Holding the chord on one row (so a chair's bar is moved once, not once a
measure) saves only 0.4 to 0.5 µs a chair (4.99 and 5.24 against 5.49 and 5.65 in that run), so the move itself is not
the cost. Context: twelve robots with no seats read in 16 to 17 µs a step, and a step at the top tempo (200 BPM) is
75 ms apart; a company of six adds 21 µs a step. A memo of `seatChair` by world key and robot id would take about
3 µs a chair off; that is a change for Crawford to choose, not made here.

#### The browser runs (Kryndara 12, 68, `?debug`, headless on the dev server)

Seen, not heard: two headless runs on Vite (port 5199) wrapped `processMelodyStep` and `scheduleNote` in the page and
logged, each measure, `seatsAt` over the store's roster, the overlay's song and seats lines, and every robot's notes.
No console error or page exception in either run.

1. **A chorus end to end with the seats line.** Song 0's chorus (section 2 of 5, 24 bars) from its first bar, m13, to
   m36: `seats Solar Seeker L · Glass Pilot 2 · Null Nomad 3 · Drift Beacon L` on every bar, every chair note on a step
   its lead sounded (8 of 8 a bar). The verse that followed (m37 to m60, Azure Courier's company) and song 1's verse,
   verse outro and chorus held the same way; 156 measures in all, every chair note on its lead's steps.
2. **A chair moved out mid-section.** Solar Courier (second chair, Azure Courier's company) was made a freelancer at
   m36 step 7, its company's arrival bar before the verse: it sang its chair through m36 (nine notes, every one on
   its lead's steps), and from m37 its own melody (4 of 4 and 5 of 5 notes on its own registered steps); the line closed up on the
   next bar, `Azure Courier L · Solar Courier 2 · Glass Seeker 3 · Null Nomad L` to `Azure Courier L · Glass Seeker 2 ·
   Null Nomad 3`.
3. **A robot from earlier in the roster moved in.** Not as written: under the song form every robot out belongs to the
   cast company outside a handover bar, so in 7 minutes no robot out sat earlier in the roster than a singing lead.
   Done instead in a second run: the lead Solar Seeker (roster 0) made a freelancer at m12 step 6, so Glass Pilot
   (roster 1) led from m13 (`Glass Pilot L · Null Nomad 2 · Drift Beacon 3`); Solar Seeker, out and earlier in the
   roster, moved back in at m14 step 4 (chorus bar 2) and led again from m15 (`Solar Seeker L · Glass Pilot 2 · Null
   Nomad 3 · Drift Beacon L`), the chairs on its steps (8 of 8). In both directions the lead changed on the next bar.
4. **A handover.** Two leads seated on m36, m60 and m145, each the bar where the arriving company is out before its
   section's first bar and the leaving one has not yet gone home; each company sang by its own seats there (m36: 26 of
   26 chair notes on their own lead's steps).
5. **The dim and the note on a chair.** Task 18's look: Glass Pilot (second chair) dimmed with the note, its lead
   Solar Seeker live, at 1440 and 390 wide.

Seen along the way, for Gate B: **two robots share the name Null Nomad** (roster 3 in Solar Seeker's company, roster 10
in Azure Courier's), so the seats line, which prints names, reads the same name in both companies. The overlay's line
is read when React renders, so on a section's arrival bar it can show the old seats for that one bar (m12, m36 above)
while the engine already sings the new ones.

### Gate B (Crawford, 2026-12-03)

His answers, picked in a question dialog: Gate B **"Passed, nothing moved"**: the chair tables (90/7/3 and 35/25/40),
the lead's margin (`SEAT_LEAD_MARGIN_DB` 3) and the founder band (Density floor 40, Note Variance floor 3, lit 1, Pitch
Repeat ceiling 40) stand as built. On Task 20's cost miss: **"Add the memo first"**: a chair's `seatChair` is kept
rather than drawn every step, built RED first as Task 21 before the docs, and the cost run again.

### Task 21: the memo's cost (2026-12-03)

`npm run sketch:leads -t cost`, A/B in one session: B (the memo) twice, then A (the per-step draw put back by hand),
then B again. Each run prints both projects' tables; all four B tables and both A tables are below. The machine ran
slower than at Task 20 (the no-seats read was 16 to 17 µs a step then, 30 to 37 now, with rounds from 15 to 60), so
only the A/B within this session is a fair comparison; Task 20's absolute numbers are not.

| Run | No seats, µs a step | Company of three: a chair | Company of six: a chair | Company of six: a seated member |
|---|---|---|---|---|
| B, the memo (run 1) | 33.35 / 31.07 | 2.78 / 3.88 µs | 3.63 / 4.05 µs | 2.90 / 3.24 µs |
| B, the memo (run 2) | 31.69 / 29.89 | 4.40 / 3.05 µs | 3.29 / 3.28 µs | 2.63 / 2.62 µs |
| A, a draw every step | 36.67 / 31.32 | 10.14 / 9.69 µs | 11.07 / 9.94 µs | 8.86 / 7.95 µs |
| B, the memo (run 3) | 33.86 / 30.76 | 3.88 / 3.81 µs | 3.67 / 3.52 µs | 2.94 / 2.82 µs |

**The memo takes about 6.5 µs a chair off in this session (about two thirds of a chair's cost); the bar (1.5 µs a
chair) is still MISSED,** at 2.8 to 4.4 µs here. Scaled by the no-seats read to Task 20's machine (about 1.9 times
faster), a chair would be about 1.8 to 2.1 µs: over the bar, by much less than Task 20's 5.2. What is left, from Task
20's scratch timing: the lead's `barOnMeasure` read again for each chair, `robotJourney` for the chair's floor (0.07
µs) and the kept-bar key string (0.20 µs). Not chased further: a miss is flagged, not fixed (spec §5.5).

### After the five-axis review (2026-12-04)

The review (correctness, readability, architecture, security, performance) of Tasks 1 to 24 found one required change;
Crawford: "go with A, and fix the consider items and nits". Spec §8.6 has the why. Five commits, each with its proof:

| Commit | What | Proof |
|---|---|---|
| `b1f0acd8` feat | A seeded member takes its founder's Volume (spawn and the roster baseline) | RED first: the families test's inherited fields gain `masterVolume` |
| `e42b886e` feat | The lead's lift reads voices, not Volume (`seatLevelOf` drops the taper) | RED first: "a chair's Volume does not move the lead's lift", "the lead's Volume edit stands across the bar line"; Task 15's cases moved from Volume to voice, named old to new in the commit; 2 mutants killed |
| `7631e4a5` refactor | `seatedBar` and `entriesOn` in place of `seatedOnStep`'s three-way answer | The registry and engine cases unmodified; one case added for a survivor (a later lead's kept copy keyed without the lead's bar); 4 mutants killed |
| `eefde54d` refactor | The lifts move to `src/engine/audioEngine/busLifts.ts`; the engine's `takeBusLifts` decides when | The engine and floor cases unmodified (1,456); one case added for a survivor there before the move (`killAll` keeping the lift's measure); 5 mutants killed |
| `7a133f77` refactor | `founderIndices(membership)` with one `founderOf` rule; `founderBands` generic | `src/systems` and `src/data/bands` unmodified but for the callers handing the membership in (2,914); 1 mutant killed |

Then the docs (this section, spec §1.6 and §8.6, AUDIO_SYSTEM.md, MELODY_SYSTEM.md, COMPANIES.md; CLAUDE.md's line
needed no change) and Checkpoint Complete again: 375 files, 15,284 pass, 0 fail, 1 skipped (+4: the review's four
new cases); types clean; lint 0 errors (the 4 old warnings); build clean. **Not listened to:** the out-of-the-box mix
moves (members at their founder's Volume, the lead's lift by voice), so a listen is Crawford's. Left open, not asked
for: no test pins `SEATS_KEPT` at 2, and the cost bar stays missed (spec §8.6).

### The test and the bar (2026-12-04)

The review's two open items, at Crawford's word: "fix the test. close the bar."

| Commit | What | Proof |
|---|---|---|
| `4a1ae4e6` test | "A member moved out late in a bar is still a chair to its end, though the next bar was read early", in Task 13's block of `AudioEngine.test.ts` | Passes on the code as it stood (no source change); the mutant `SEATS_KEPT = 1` fails this case alone, the block's other nine pass under it; types and lint clean; `AudioEngine.test.ts` 558 pass. The full suite was not run again (one case added) |

**The cost bar is closed at the measured cost** (spec §5.5, §8.3): not met, accepted. The bar was a guess; a chair's
extra is about one more robot's own read, and a company of six costs under 0.03 % of a step at 200 BPM. Task 20's
reading of what is left (the lead's bar read again per chair) is doubtful on a later read of the code, the kept-bar key
the likelier part; not measured. Spec §8.3 names two cheap changes should it ever reopen, neither built.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Spawn, the baseline and the deal narrow a founder differently, so an untouched world stops diffing to `{}` and every save grows | High | One helper (`founderIndices`) read by all four callers; Task 2's and Task 3's `sessionDiff.test.ts` runs; Checkpoint A. |
| The band moves pinned rows in `even*`, `sessionDiff` and the families' lit share, and a re-pin hides a real regression | Medium | Only a founder's three fields may move (Task 2's criterion); every other field is asserted unchanged, and the commit names each pin old to new. |
| A chair's kept bar goes stale: the key misses an input (the lead's position, the chord, the role) and a chair sings last measure's harmony | High | The kept key is pinned in the Architecture Decisions; Task 12's rebuild/reuse case and its mutant (the role left out). |
| The lead's whole bar is not reachable from one step's read, and a chair is built from a partial bar | Medium | Task 11's refactor makes `barOnMeasure` the one source; parity by the existing `stepNotes` cases. |
| The seats memo keyed on the measure misses a company edit for up to a whole bar (4 s at 60 BPM, 12 s at the slider's 20 BPM) | Low | By design (A5, Crawford's "next available down beat"); Task 13's test pins it; Gate B hears it. |
| The lift's level formula (own level + taper + floor lift; the taper dropped after the five-axis review, as it undid a lead's Volume) misreads a hand-built company, lifting a quiet lead to the cap or not at all | Medium | Task 15's seeded-family case (about 3 dB at parity) and the cap case; Gate B's listen with the margin his to move (Task 21). |
| `entriesForStep`'s cost rises past the bar on a company of six | Low | Task 20 measures it; a miss is flagged, not fixed (spec §5.5). It missed, and was closed at the measured cost (Crawford, 2026-12-04). |
| `useIsChair` runs a roster pass on every store write (battery ticks included) across every open robot screen | Low | One screen is open at a time; a pass over twelve robots is microseconds; Task 18's test proves no re-render on a tick. |
| The 288-lead sweep (Task 9) slows the suite | Medium | Its own file, in parallel as the other `*.worlds.test.ts` files run; if it passes 10 s, it is thinned to the 121 founders' home and position-2 melodies and the plan says so. |
| Gate A moves the chair tables after Phase 2's tests pin them | Low | Task 10 is the re-pin, run before any wiring. |
| The parts bin's `chairSlot` is reshaped, not copied, and the move's arithmetic drifts from C's | Medium | Task 7's cases are C's cases restated for a range; the worlds sweep checks `min(interval, room)` for every note. |

## Open Questions

Spec §7.2's five, answered by Crawford 2026-12-03 on their defaults ("defaults are fine for all five"); the two
below them are the plan's own, resolved by it.

1. **One branch or two (Q1).** **Resolved:** one, `feature/company-melody`, the band first.
2. **Rests and Accents dimmed with the six (Q2).** **Resolved:** dimmed (Task 17).
3. **The founder band's first cuts (Q3).** **Resolved:** Density floor 40, Note Variance floor 3, lit 1, kept for Gate A
   and moved there if the run says so (Task 10).
4. **CLAUDE.md's reference line (Q4).** **Resolved:** the one line, written at Task 24 (his yes covers it; Task 24
   still shows him the diff before the commit, as every CLAUDE.md edit does).
5. **The lift's rest (Q5).** **Resolved:** the lead over its own chairs, not the fleet (Task 15).
6. **The `?debug` seats line's name token.** The spec's example shows two-letter tokens (`Ab L · Cd 2`); the plan
   prints the whole name. **Resolved** (Architecture Decisions): the whole name; a dev overlay, and his to shorten.
7. **Where the sections' `chair` prop is read on the robot screen.** The plan says `useRobotSubsectionRenderer` or
   `RobotScreenPanel`, wherever the sections' props are built. **Resolved** at Task 18 by the builder: the hook is
   called once per screen, in the component that hands the Composition sections their props.
