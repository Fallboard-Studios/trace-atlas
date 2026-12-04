# Phase Spec: The Company Melody — a company sings its lead's melody by seat

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/companySeats.test.ts src/engine/harmonySystem.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts src/engine/loudnessFloor.test.ts src/systems/robotFieldDerivation.test.ts src/systems/spawnSystem.families.test.ts src/systems/aspectDeal.test.ts src/components/panels/screen/screens/RobotScreen.test.tsx src/components/debug/hudLines.test.ts`
> - The leads run (§5.3): `npm run sketch:leads` (a harness, as `sketch:songs` is; the plan adds it)
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev` (for a phone: `npx vite --host`)

**Status:** spec written 2026-12-03 from the confirmed intent
[docs/intent/company-melody.md](../intent/company-melody.md) (`interview-me`, 2026-12-03: the melody interview that
paused on 2026-12-02, resumed on the song form, seven questions and the restate). Roadmap
[99](../todo/roadmap.md#99-the-company-melody-a-company-sings-its-leads-melody-by-seat), Stage 2 of
[plan.md](../todo/plan.md), step 2 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order). **Approved
by Crawford, 2026-12-03:** "defaults are fine for all five" (§7.2, each answer written in). §7.1 lists what this spec
filled in on its own. The plan is [docs/tasks/COMPANY_MELODY.md](../tasks/COMPANY_MELODY.md), written the same day;
where it departs from this spec its Architecture Decisions say so. **Built 2026-12-03** on `feature/company-melody`,
Gates A and B passed; [§8, "As built"](#8-as-built) records the gates, the cost and every departure. The merge is
Crawford's PR.

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-03 on `docs/company-melody-intent`,
which sits on `main` at d0691445 with roadmap 97 merged (PRs #670 to #674). Numbers marked **(measured)** are the
launch-scope idea doc's lead probe of 2026-12-02 or the song form's Gate A; no number new to this spec is measured yet.
§5.3's run measures them before anything is heard (Gate A). The chair rule is read from `feature/world-melody-c`
(62e50256), the parts bin: its spec [WORLD_MELODY_C.md](WORLD_MELODY_C.md) §1.3, §1.4 and §1.10 and its code
(`chordLadder`, `tuneChair`, `chairInterval`, `chairSlot`, `singerLifts`, `singerLiftDb`), none of which is on `main`.

---

## 0. Scope check

Two pieces, judged together.

| Module id | What it is | Depends on |
|---|---|---|
| `founder-band` | A spawn change: a founder draws Density, Note Variance and Max Intensity from a band nested inside the theme's or aspect's, so every company has a tune worth harmonising | — |
| `company-seats` | The feature: a cast company sings its lead's melody by seat, the chairs harmonising the lead's developed notes on the chord of the measure, the lead lifted, the chairs' composition controls dimmed | — (reads the live roster; the band only makes the tune fuller) |

Build order: `founder-band` → `company-seats`, on **one branch** (§6; Q1). The band changes what every seeded world
plays and is heard only through the seats, and the stop point ("no chorus is a one-pitch pulse") judges the two
together, so neither merges before the other. The band goes first because its number (§5.3's lead run) is Gate A's,
read before the seats are wired.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **Every robot out plays its own melody,** whatever its company. `entriesForStep(robotOf, worldKey, bpmTop, at)`
  ([melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts)) walks the registry in registration order and
  hands back each robot's entries on the step from its melody for the measure (`entriesOnStep`: the stored robot's
  journey, `journeyAt`, `developMelody`, kept per position in `developed`, four positions a robot). Nothing reads a
  role. The world tune's parts went with roadmap 97's Part 1.
- **A developed note is a slot plus a step.** A `MelodyEvent` stores `noteIndex` (0 to 7, a slot of the chord row),
  `octave`, and on a developed event `pitchStep`, which `stepNotes`
  ([AudioEngine.ts](../../src/engine/AudioEngine.ts)) resolves with `stepInPalette(notes, noteIndex, octave,
  pitchStep, octaveRange)`: that many places through the chord's distinct pitch classes in rising order, the octave
  carried across the ends, turned back inside the robot's range (forward, else back, else the event's own note).
- **The chord of a measure** is `chordRow(chordRowAt(song, at.measure, env))`, read once a step in `stepNotes` after
  the entries are gathered. A row is eight note names; `stepInPalette` already sorts a row's distinct classes, which is
  the ladder the C branch's `chordLadder` returns as slots.
- **A seeded company is a family** ([COMPANIES.md](../COMPANIES.md)): one founder (the lowest roster index,
  `companyFounders(membership)`) and its members, which inherit the voice, the register, Density, Motif Length, Note
  Variance, Pitch Repeat, Max Intensity, the performance fields, the LFO links and the sends, each with its own
  `compositionSeed`, so one voice and one rhythm with notes by chance. Every member is on Journey Company, so the
  company develops as a section on one journey. Spawn (`spawnRobot`'s founder branch), the roster baseline
  (`generateRobotRosterBaseline`) and the deal (`applyDealToBaselines`, `dealtFields` at `lineage.founderIndex`) read
  the founders the same way, so an untouched world saves as `robotOverrides: {}`.
- **The Melody draw** is `deriveMelodyFields(noiseMap, spawnIndex, bands, attackSeconds)`
  ([robotFieldDerivation.ts](../../src/systems/robotFieldDerivation.ts)): Density an even draw over
  `audibleDensityBand(band, attack, bpm)` (the attack rail caps the band so a note reaches `ATTACK_REACH_SHARE` of its
  peak; a cap under the band's bottom collapses the band onto the cap); Motif Length and Note Variance through
  `seedToggleValue(raw, ToggleBand)` (`offShare`, then the whole numbers `min..max`); Max Intensity through
  `seedJourneyMaxIntensity(litRoll, t, SendBand)` (0 unless the lit roll is under `lit`). Classic's bands:
  `robot.rhythmicDensity` 0 to 100; `robot.noteVariance` offShare 0.15, 1 to 8; `robot.journeyMaxIntensity` 1 to 16, lit
  0.7 ([classic.ts](../../src/data/bands/classic.ts)). A Note Variance that is **off** draws pitches unweighted (up to
  eight); a value of 1 is one pitch ([melodyGenerator.ts](../../src/engine/melodyGenerator.ts)).
- **How full a lead is (measured, 2026-12-02,** the 288 seeded company leads of the 121 sim worlds): a median 5 notes a
  bar and 3 different pitches; 33.7 % have three notes a bar or fewer; **19.4 % are one pitch repeated**; 27.8 % never
  develop (max intensity 0). 44 of the 121 worlds have a lead on one pitch
  ([launch scope](../ideas/launch-scope.md#measured-how-full-a-company-leads-melody-is)).
- **Who is out** is the song form's cast, read on the measure tick ([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-step)): a
  section casts whole groups, a company lands `Active` and is recalled on one bar line, and a recalled robot plays all
  the way home. The sound's own test of "in the station" is `isDockMuted(docking, activity)`
  ([robotAudibility.ts](../../src/utils/robotAudibility.ts)): Docked or Undocking **and** `'charging'`; a Docked robot
  still `'returning'` is heard.
- **The bus** is `busGainTarget(robotId, masterVolume) = robotBusGain(volume) × highlight dip × floor lift × station
  fade`. The loudness floor's lift (`floorLifts`, `takeFloorLifts`, `floorLiftDb(ownVoiceLevel(voice))`, capped at
  `LOUDNESS_LIFT_MAX_DB` 12) is re-read each step only where the voice's reads changed, and written with a one-tick
  ramp. The singer's half (`singerLiftDb`, `sungVoiceLevel`, the margin) went with Part 1; the quiet robot's lift
  stays.
- **The chair rule, on the parts bin** (`feature/world-melody-c`, not merged): `chordLadder(palette)`, the slots of a
  chord's distinct pitch classes lowest to highest; `tuneChair(worldKey, robotId, noteCount)`, one `alea` stream a
  robot, the direction then one roll a note; `chairInterval(role, roll)` against the two tables; `chairSlot(palette,
  lead, interval, up, octaves)`, the move along the ladder into the octaves of room, the interval falling by one in
  the same direction while there is no room, down to the lead's own; `singerLifts`, the lead put
  `TUNE_SINGER_MARGIN_DB` (3) over the loudest robot not lifted, as each sounds (own level, floor lift, Volume taper),
  never under its floor lift, never over the cap. The constants: `TUNE_CHAIR_UP_ODDS` 0.5, `TUNE_SECOND_CHAIR_ODDS`
  `[0.9, 0.07, 0.03]`, `TUNE_THIRD_CHAIR_ODDS` `[0.35, 0.25, 0.4]`.
- **The robot screen** selects its robot's own object from the store and hands the two Composition halves
  (`CompositionRhythmMelodySection`, `CompositionDetailsSection`) a memoised value and handlers, with no `disabled`;
  the company screen passes `disabled` for a company with no members. Journey is already dimmed while Max Intensity
  is 0 (`journeyDisabled`), the standing rule for an inert control.
- **The three preset worlds** of the listen: Kryndara (12, 68), Vessport Null (−84, 131), Halcyon Drift (143, −57).

### 1.2 The shape of it

```
the live roster, in roster order ──▶ the seats of each company with members out        (a pure read, once a measure)
                                        └─ lead: the first member out; then second, third, lead, … down the roster
                                                 │
                           ┌─────────────────────┼──────────────────────────┐
                    the lead's own            a chair's part               the lead's lift
                 developed entries       (the lead's notes moved        (3 dB over its loudest
                  for the measure,         along the chord's ladder      chair as it sounds, on
                    as today               by the chair's seeded          the bus, like the floor)
                                           direction and rolls)
```

Three facts, each read live and none stored:

- **The seats** are a function of the roster as it stands this measure: which robots are in which company, in what
  order, and which are out. Nothing is written to a robot, a company or the locale.
- **A chair's part** is a function of the lead's developed notes on the measure's chord, the chair's seeded direction
  and rolls, its role and its octave range. Index data from end to end: a rung is a slot of the chord.
- **The lift** is a function of the seats and the voices, re-read each measure like the floor lift.

Freelancers play their own melodies, as today. The journeys, the cast and the chords are untouched.

### 1.3 Who sings

- **The cast company sings its lead's melody by seat, every time it is out.** No row field says so (that is Stage 4's
  arrangement field): a section casts one group, and whenever that group is a company its members out sing by seat.
- **A company's seats are read from its members that are out.** A member is **out** when the sound would hear it:
  not `isDockMuted(docking, activity)` (**A1**). So a recalled member swimming home still sings its seat, and a member
  landed Docked but still `'returning'` sings until it is in its station; an Undocking member (the bar before its
  entrance) is not yet out.
- **The lead is the first in roster order** among the company's members out (Crawford: "top on mobile, top left on
  desktop"; the roster board lists the locale's robots in roster order filtered by `companyId`,
  [rosterRows.ts](../../src/utils/rosterRows.ts), not `Company.robotIds` order). The seats run down the roster from
  there: lead, second chair, third chair, lead, second, third, … (Crawford: "if there are four robots in a company
  there are two leads, one second chair, and one third chair"). **A later lead sings the first lead's melody** (Gate A,
  Crawford 2026-12-03: "a fourth member should play the first lead's melody"): every seat names the company's first
  lead, a later lead included, and the first lead's entry alone names itself.
- **A company with one member out** has a lead and no chair: it plays its own melody, unlifted, its controls live.
- **Freelancer groups never sing by seat.** The intro (the elsewhere group, freelancers in every seeded world) and a
  bridge played by freelancers are where everyone plays their own melody.
- **A chair sings its chair and nothing else** while its company is out. Alternating is a Stage 4 row, not a step 2
  rule, so a seeded member's own notes are unheard until then.
- **At a handover** (a leaving company playing its way home beside an arriving one) each company has its own seats
  and its own lead, worked out independently (**A2**). A company whose first member is docked (one moved in while
  home) is led by the next member out.
- **Mute, Solo and the Audio Load budget are not read by the seats** (**A3**), as the cast does not read them: a muted
  lead still leads, and its chairs harmonise a tune nobody hears. It is the user's doing, as a muted cast is.

### 1.4 The seats, worked out

A pure read, `seatsAt(roster)` in a new `src/engine/companySeats.ts` (**A4**): the roster in order, grouped by
`companyId` (a robot with none is a freelancer and has no seat), each company's members that are out (§1.3) dealt
`lead`, `second`, `third` round robin in roster order. It hands back, per robot with a seat, its role and its lead's
id; the first lead's entry names itself, and a later lead's names the first lead (Gate A, §1.3). A company with no
member out has no seats.

- **Read once a measure, in the engine's step.** `stepNotes` reads the seats for `at.measure` from the same store read
  it already makes for the roster, memoised on the measure (**A5**: a bar line is where the seats may change, since the
  docking machine moves on the measure tick; a company edit is read on the next bar line too, §1.8). The seats are
  handed to `entriesForStep` beside the chord's notes (§1.5), so the registry still reads no store.
- **The roster order is the store's `locale.robots` order,** the same list the roster board draws and `castGroups`
  reads.
- **Nothing is written.** "All robots recalculate" is this read.

### 1.5 A chair's part

The C branch's rule, carried over as built (intent, "The chairs"), with the lead's notes now a developed melody rather
than a tune.

- **The lead's notes for the measure** are its own developed entries on the step, exactly what `entriesOnStep` hands
  back for it today (its journey, its position, its trip). A chair follows the developed lead bar for bar (Crawford:
  members share their founder's rhythm and journey, so the lead's developed notes are the chord the chairs
  harmonise).
- **The lead's rung** is the rung its note **sounds** on this chord: its `noteIndex` resolved by `pitchStep` as
  `stepInPalette` resolves it, inside the lead's own octave range (**A6**). So a chair follows the lead as it is heard,
  not as it was drawn. `chordLadder(palette)` (from the parts bin, into `harmonySystem.ts` beside `stepInPalette`,
  whose sorted classes are the same rungs) gives the ladder: four to six rungs on today's twelve rows, one octave, no
  wrap of its own.
- **The chair's direction, up or down, is one seeded draw per robot:** the first draw of
  `` alea(`${worldKey}:seat:${robotId}`) ``, up under `SEAT_CHAIR_UP_ODDS` (1/2).
- **A chair's interval roll is keyed on the sixteenth the lead's note starts on** (**A7**): the next sixteen draws of
  the same stream, one per `startStep` 1 to 16, so the stream takes `1 + DEFAULT_SUBDIVISIONS` draws, used or not. C
  rolled one per tune note in start order; a developed lead adds and splits notes, and in start order every note after
  an added one would change its interval as the lead develops. Keyed on the sixteenth, a note keeps its harmony as the
  lead fills in around it, and a chair's version of a bar is the same every time the lead plays that bar.
- **The roll is read against the role's table** (Crawford's, 2026-12-01; `chairInterval(role, roll)`):

  | Role | Sings | Interval table (rungs away) |
  |---|---|---|
  | **Lead** | its own developed melody, as today | none |
  | **Second chair** | the lead's notes moved | 2 on a roll under 0.90; 1 under 0.97; the lead's own note otherwise (3 %) |
  | **Third chair** | the lead's notes moved | 3 under 0.35; 4 under 0.60; 5 otherwise (40 %) |

  He moves the tables by ear at the listen, not on paper.
- **The move** (`chairSlot`, from the parts bin): from the lead's rung, `interval` rungs in the chair's direction,
  walking on past the ladder's ends into the next octave rung for rung, as far as the chair's own octave range
  reaches. Where there is no room the interval falls by one in the same direction until it fits, down to the lead's
  own note (so a note that cannot move at all doubles the lead in the chair's register). The slot sung is the rung's
  slot, an ordinary `noteIndex` 0 to 7.
- **The octave** starts from the lead note's sounding octave when that is inside the chair's range, else from the
  chair's middle octave `floor((min + max) / 2)` (**A8**; for a seeded family the two ranges are one, so this is C's
  "the chair's own middle octave moved by the lead's shift"). The move takes the next octave up or down past the
  ladder's ends and never leaves the chair's range.
- **The rhythm is the lead's, note for note:** `startStep`, `length`, `sixteenths`, the rest and accent marks and the
  motif-group accent are the lead's entry's; the journey `level` is the lead's (one journey); the `floor` is the
  chair's own, as its attack gives it (**A9**). A chair's event carries no `pitchStep` (its slot is already moved) and
  keeps the lead event's `id` (**A10**: nothing keys an event across robots; the note cloud and the accent are per
  robot; the plan's caller check confirms). **A later lead** (§1.3, Gate A) sings the first lead's entries as they are,
  unmoved, with the first lead's level and at its own floor (Crawford, 2026-12-03: "a later lead plays at its own
  floor").
- **Where the part is built.** `entriesForStep` gains the chord's notes and the seats (§1.4) and, for a robot with a
  chair, hands back its lead's entries on the step moved as above instead of its own (**A11**). The moved entries are
  kept per chair as developed positions are kept (`keptByStep`, `DEVELOPED_KEPT`), keyed on the lead's developed key,
  the chord row, the role, the direction and the chair's octave range, so a bar is moved once and read as a map while
  nothing changes. A chair whose lead has no entries registered, or whose lead the store does not hold, plays its own
  melody (**A12**). A Click Track chair plays the click track; a Click Track lead is followed as registered (dev only,
  **A13**).
- **Melody Logic holds:** a rung is a slot of the chord row, a chair's note is a slot index; no letter is stored
  anywhere.

### 1.6 The lead's lift

- **The lead sits `SEAT_LEAD_MARGIN_DB` (3) over its loudest chair by voice** (Crawford: "about 3 dB", C §1.10
  carried over): each chair read at its own voice level (`ownVoiceLevel`) and its floor lift; the lead at its own
  voice level; the lift `max(the lead's floor lift, mark + margin − lead level)`, never over `LOUDNESS_LIFT_MAX_DB`
  (`leadLiftDb`, `singerLiftDb`'s shape, in `loudnessFloor.ts`). Volume is not read: it acts on top, so a lead or
  chair turned up or down, by hand or by a swell, is heard so across bar lines. A seeded member takes its founder's
  Volume, so for a seeded family (one voice, one Volume) the lead comes out about 3 dB over its chairs; a hand-built
  company with a quiet lead is lifted further, up to the cap. *Amended after the five-axis review (§8.6, option A):
  as first written, each level carried its Volume's taper, which undid a lead's Volume on the next bar line.*
- **The rest is the lead's own chairs, not the fleet** (**A14**). C lifted the lead over everyone not lifted, for a
  tune competing with eleven robots; here nothing is dipped and robots out beside the singing company play at their
  own level (intent, "No dip"), so the lift is a fact about the company alone. At a handover each lead is lifted over
  its own chairs (**A2**).
- **A lead with no chair is not lifted** beyond its floor lift. A company of one member out sounds as today.
- **A later lead is left out of the lift** (Gate A, Crawford 2026-12-03: "leave it out"): it is not one of the first
  lead's chairs in `leadLiftDb`, and it is not lifted itself beyond its floor lift.
- **Per robot, per measure.** The lift is re-read with the seats on the bar line and written where it moved, with the
  floor lift's one-tick ramp, through `busGainTarget` (a `seatLifts` map beside `floorLifts`, or the floor lift
  replaced by the larger lead lift while a robot leads; the plan pins the mechanism). A robot that stops leading
  falls back to its floor lift on the next bar line. No new audio node.
- **`?floor=off` turns the lead lift off** with the floor lift (**A15**), so the dev switch still means "every robot
  at its Volume".

### 1.7 The founder band

- **A founder draws Density, Note Variance and Max Intensity from a band nested inside the theme's or aspect's.**
  The founder band is one partial band table, `FOUNDER_BANDS`, in `src/data/bands/founder.ts` (**A16**), first cuts
  for Gate A:

  ```typescript
  export const FOUNDER_BANDS = {
    'robot.rhythmicDensity': { min: 40 },           // a floor on notes: about 6 a bar before rests (first cut)
    'robot.noteVariance': { min: 3 },               // a floor on pitches when the toggle is on; off stays off
    'robot.journeyMaxIntensity': { lit: 1 },        // never a max intensity of 0 (Crawford)
  } as const;
  ```

  **Gate A (Crawford, 2026-12-03):** the three first cuts stay, and the band takes a fourth key,
  `'robot.pitchRepeat': { max: 40 }`, narrowed as a range (the theme's or aspect's band standing when the
  intersection is empty). The leads run found 17 of 288 banded leads still one pitch, every one with a Pitch Repeat of
  58 to 99; a ceiling of 40 took that to 0 (the plan's Results). His answer: "sure".

- **A tighter band wins** (Crawford: "any theme etc that has tighter rules takes precedence of course").
  `founderBands(bands)` narrows the Melody draw's bands field by field (**A17**):
  - a range: the intersection, `[max(min), min(max)]`; an empty intersection (the theme's whole band below the
    founder's floor, as Sparse's Density 5 to 20 is) leaves the theme's band as it stands;
  - a toggle: `offShare` the theme's (an off Note Variance draws pitches unweighted, which is not thin); `min` and
    `max` the intersection, the theme's band standing when it is empty (Hypnotic's 1 to 2 "keeps its pitch close" and
    stands);
  - a lit band: `lit` the founder's 1 (`max(lit)`), the range the theme's.
- **The attack rail still wins** (**A18**): `audibleDensityBand` is applied after the narrowing, so a slow-attack
  founder whose cap sits under the floor collapses onto the cap as any robot does. A note that cannot reach its peak
  is no help to a tune. §5.3's run counts how many founders the rail holds under the floor.
- **One derivation, three callers.** `deriveMelodyFields` is handed the narrowed bands by each caller that knows the
  index is a founder's: `spawnRobot` (an original whose index is a founder of `companyFounders(membership)`; the alea
  no-noise-map fallback narrows too), `generateRobotRosterBaseline` (the same test on the same membership) and the
  deal (`dealtFields` at a deal index that is a founder's, live and in `applyDealToBaselines` alike). A member
  inherits the founder's fields as today, so the whole company carries the band. An untouched world still saves and
  shares as no overrides (the spawn and the baseline narrow alike), and a dealt founder is what it would have been
  had it spawned under the aspect (the deal narrows alike).
- **The same draws, into a narrower band.** No dataId or offset moves; a founder's roll lands higher in the same
  band, so every other field of every robot is as today. What seeded worlds play changes, and the sims' pinned rows
  move (pre-v1).
- **Freelancers keep today's bands.** A thin freelancer is texture. A hand-built company's lead draws no band.
- **Turned down:** casting the chorus by the fullness of the tune (the cast turns in roster order, song form Open
  Question 8).

### 1.8 The user's hands

| The user | The next bar line | The next section |
|---|---|---|
| Moves a robot out of a singing company | It plays its own melody; the company's seats close up down the roster | Who is out is re-cast (as today) |
| Moves a robot into a singing company while that company is out | It takes its seat from the next bar: the lead's, if it is earlier in the roster than every other member out | — |
| Moves a robot into a singing company while it is docked | Nothing is heard | It waits to be cast (the cast's rule stands) |
| Makes or deletes a company | A deleted company's members are freelancers and play their own melodies from the next bar | Re-cast as today |
| Edits a lead's composition controls | The lead's melody regenerates at once, as today, and its chairs follow the new notes from the next bar line | — |
| Edits a chair's composition controls | The controls are dimmed (§1.9) | — |
| Drags the tempo, Mute, Solo, Highlight, a sound setting | As today, at once | — |

- **A company edit is audible on the next downbeat** (Crawford: "i'm happy with it taking over at the next available
  down beat"): the seats are a pure read of the live companies in roster order, worked out per measure (§1.4).
- **A hand-built company sings as a seeded one does,** voices mismatched and all. A robot from earlier in the roster
  moved into a company becomes its lead and its melody the company's tune.
- **Nothing is written to Robot or Company.**

### 1.9 The chair's controls

- **While a robot sings a chair, its composition controls are dimmed, their values kept:** Density, Motif Length, Note
  Variance, Pitch Repeat, Max Intensity and Journey (the intent's six), through the sections' existing `disabled`.
  **Rests and Accents are dimmed with them** (**A19**, Q2): both are baked into the robot's own melody, which nobody
  hears while it is a chair (a chair plays the lead's marks). **Octave Range stays live,** since the chair sings in
  its own range (the intent). The dev-only Click Track toggle stays live (it overrides the seat, A13).
- **A note says why.** While the controls are dimmed the Composition tab shows one line above the open sub-tab's box:
  the content entry `probe.composition.syncing`, stand-in copy from Crawford's draft, "This probe is currently
  syncing; please wait for changes" (the final words are Stage 8's; the line lives in `src/content/` from the start).
  The company and All Probes screens broadcast to every member, lead included, so they have no dim and no note.
- **The read.** `useIsChair(robotId)` (**A20**), a store selector that returns one boolean: whether `seatsAt(robots)`
  gives this robot a chair role. A boolean selector re-renders the screen only when the answer flips, which it does
  on a bar line (a member docking or landing, a company edit), never on a battery tick. It reads the same pure
  function the engine reads, so the screen and the sound agree.
- **Turned down: a half-dim,** live controls whose edits take effect when the robot stops harmonising (Crawford:
  "it's too confusing for the user otherwise, cause everything else you hear immediately").

### 1.10 Seeing it: the `?debug` line

One line on the dev overlay (**A21**, the song form's A17 exception: a dev overlay, not a readout), from the same
`seatsAt` read of the roster: each company with seats, its lead's name and the chairs' roles in roster order, as
`seats Ab L · Cd 2 · Ef 3 | Gh L · Ij 2`; `seats -` with nobody seated. It is how he checks after a listen who led
and who harmonised.

### 1.11 What does not change

The song form, its tables, the cast and the chords; every robot's own melody and the melody journey, Journey and Max
Intensity beyond the founder band; the recall lead, the station fade and the turn-back; the work loop; Mute, Solo,
Highlight and the Audio Load budget's first-come rule (a cast larger than the tier is heard in part, lead or chair
alike, **A3**); the day; saves and links (no field is added or removed); the note cloud, which draws what a robot plays
(a chair's cloud shows its harmony); every screen apart from the robot screen's Composition tab and the dev overlay.
No audio node is added; nothing is saved, linked or stored.

---

## 2. Target File Structure

```text
src/engine/
├── companySeats.ts                  # NEW, pure: Seat, SeatRole, seatsAt(roster) (§1.4); seatPart: chordLadder's
│                                    #   rungs, leadRung, chairInterval, chairSlot, the chair's stream (§1.5)
├── companySeats.test.ts             # NEW
├── companySeats.worlds.test.ts      # NEW: the 121 sim worlds' leads, both roles, both directions, every chord (§5.1)
├── harmonySystem.ts                 # + chordLadder(palette) (from the parts bin, §1.5)
├── harmonySystem.test.ts
├── loudnessFloor.ts                 # + leadLiftDb (§1.6)
├── loudnessFloor.test.ts
├── audioEngine/melodyRegistry.ts    # entriesForStep takes the chord's notes and the seats; a chair's entries built
│                                    #   from its lead's and kept (§1.5)
├── audioEngine/melodyRegistry.test.ts   # NEW (the registry has no test file of its own today)
├── audioEngine/headroom.ts          # + SEAT_LEAD_MARGIN_DB
├── AudioEngine.ts                   # stepNotes reads the seats once a measure and hands them in; the lead lift in
│                                    #   busGainTarget, taken and written with the floor lift (§1.6)
└── AudioEngine.test.ts              # a chair's note pitched from its lead's; the lift
src/data/bands/
├── founder.ts                       # NEW: FOUNDER_BANDS, founderBands(bands) (§1.7)
└── founder.test.ts                  # NEW
src/systems/
├── robotFieldDerivation.ts          # deriveMelodyFields unchanged in shape; the narrowing is the caller's
├── spawnSystem.ts                   # spawnRobot's original branch and generateRobotAudioBaseline narrow for a founder
├── aspectDeal.ts                    # dealtFields narrows at a founder's deal index
└── (tests)                          # robotFieldDerivation, spawnSystem.families, aspectDeal: the founder cases
src/constants/index.ts               # SEAT_CHAIR_UP_ODDS, SEAT_SECOND_CHAIR_ODDS, SEAT_THIRD_CHAIR_ODDS
src/components/panels/screen/screens/RobotScreen.tsx   # useIsChair; disabled and the note into the Composition halves
src/components/robot/CompositionSections.tsx           # the note line (one small component, or a prop); octave stays live
src/content/copy/probe.ts            # + 'probe.composition.syncing'
src/components/debug/hudLines.ts     # + the seats line (§1.10)
scripts/sketch/companyLeads.harness.ts   # NEW: the leads run, `npm run sketch:leads` (§5.3)
package.json                         # + "sketch:leads"

docs/MELODY_SYSTEM.md                # a new section: the company melody, the seats, a chair's part, the lift
docs/HARMONY_SYSTEM.md               # chordLadder
docs/AUDIO_SYSTEM.md                 # busGainTarget's lead lift beside the floor lift
docs/COMPANIES.md                    # "What a company is to the song": the seats; the founder band under families
docs/SONG_SYSTEM.md                  # "Every robot still plays its own melody" becomes the seats' rule
docs/PROCEDURAL_GENERATION.md        # the `:seat:` stream; the founder band
docs/ROBOT_LIFECYCLE.md              # one line: a recalled robot keeps its seat
docs/UI_SHELL.md                     # the robot screen's dim and note
CLAUDE.md                            # MELODY_SYSTEM.md's reference line names the company melody (ask first, Q4)
docs/todo/roadmap.md, plan.md        # entry 99; archive after the merge
docs/specs/COMPANY_MELODY.md         # an "As built" section after Gate B
docs/tasks/COMPANY_MELODY.md         # the plan, from TASK_TEMPLATE.md, once this is approved
```

`songForm.ts`, `robotSystems.ts`, `melodyJourney.ts`, `melodyDevelopment.ts`, `voiceLevel.ts`, `stationFadeSystem.ts`,
`audioBudgetSystem.ts`, the company store, the session and the link codec, and every component but the robot screen's
Composition tab are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (docs, a
  comment, the stand-in copy) gets no test and names its proof (CLAUDE.md).
- `companySeats.ts`, `harmonySystem.ts`, `loudnessFloor.ts` and `founder.ts` stay pure: no store, no clock, no Tone,
  no GSAP. The registry reads no store: the seats and the chord's notes are handed in.
- A part is index data from end to end: a rung is a slot of the chord row, a sung note a slot index 0 to 7. No note
  name is stored on an event, a robot or a save (the Melody Logic guardrail).
- Every draw is seeded from the world's key through `alea`, one stream per robot, a fixed number of draws, taken
  whether used or not.
- Seats are read on the measure, in the engine's step, as the chord is (the one music clock). The notes go through
  `stepNotes` and `scheduleNote` with `MIN_LEAD`.
- Spawn, the roster baseline and the deal narrow a founder's bands the same way, or an untouched world stops
  diffing to `{}`.
- Every user-facing string in `src/content/`; the one new entry is read from the robot screen.
- A pinned sim row is re-pinned in the commit that moves it, and the commit says so.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any change to the chair tables, the no-room rule or the margin beyond what Gate A and Gate B record.
- Any change to how a journey is drawn, to the cast, to the recall lead or the station fade.
- A field on `Robot`, `Company` or `Locale`; anything saved or linked.
- A control or readout for the lead, the seats or the tune (the `?debug` line is the one exception, a dev overlay).
- A dip, or any other mix move (Stage 6's).
- The wording of CLAUDE.md's guardrails or reference list beyond Q4.
- Merging the parts bin, or taking from it more than §1.1 names.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this timing.
- Audio scheduling from a GSAP callback (Strict Separation).
- A Tone node, a synth or a timeline for a part.
- A running count of who has led or sung, or state a jump to a measure could not rebuild: the seats are a function of
  the roster this measure, never of what was heard.
- A write to a robot's settings, a company or the lifecycle from the seats, the registry or the lift.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc. What a seed plays changes, and the sims' pinned rows move.
- Merging `feature/company-melody` before Gate B.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```typescript
// src/engine/companySeats.ts

/** The three seats of a company's members out (spec §1.3). */
export type SeatRole = 'lead' | 'second' | 'third';

/** What the seats read of a robot, in roster order. */
export type SeatRobot = Pick<Robot, 'id' | 'companyId' | 'docking' | 'activity'>;

/** A robot's seat this measure: its role and its company's lead (itself, for a lead). */
export interface Seat {
  role: SeatRole;
  leadId: string;
}

/** The seats of every company with members out, by robot id (spec §1.4): the members out (not isDockMuted) of each
 *  company in roster order, dealt lead, second, third round robin. A freelancer, a docked member and a company with
 *  nobody out have none. Pure. */
export function seatsAt(roster: readonly SeatRobot[]): ReadonlyMap<string, Seat>;

/** A chair's seeded version (spec §1.5, A7): its direction along the chord's ladder, and one roll per sixteenth of the
 *  bar, keyed on a lead note's startStep. `${worldKey}:seat:${robotId}`, 1 + DEFAULT_SUBDIVISIONS draws. Pure. */
export interface SeatChair { up: boolean; rolls: readonly number[] }
export function seatChair(worldKey: string, robotId: string): SeatChair;

/** The interval a roll gives a chair role, in rungs (spec §1.5; Crawford's tables): second 2 / 1 / 0, third 3 / 4 / 5. */
export function chairInterval(role: 'second' | 'third', roll: number): number;

/** A slot of the chord and the octave it sounds in. */
export interface SoundingSlot { noteIndex: number; octave: number }

/** The rung and octave a lead's event sounds on `palette` (spec §1.5, A6): its noteIndex moved pitchStep places as
 *  stepInPalette moves it, inside `octaveRange`. Pure. */
export function leadSounding(palette: readonly string[], event: MelodyEvent, octaveRange: readonly [number, number] | undefined): SoundingSlot;

/** The slot a chair sings for the lead's sounding slot (spec §1.5; the parts bin's chairSlot): `interval` rungs of
 *  chordLadder(palette) in the chair's direction from the lead's rung, walking on into the octaves of `range` past the
 *  ladder's ends, the interval falling by one in the same direction while there is no room, down to the lead's own.
 *  Starts from the lead's octave inside `range`, else the range's middle (A8). Pure. */
export function chairSlot(palette: readonly string[], lead: SoundingSlot, interval: number, up: boolean, range: readonly [number, number]): SoundingSlot;

// src/engine/harmonySystem.ts

/** A chord's ladder (spec §1.5; the parts bin's): the slots of its distinct pitch classes, lowest to highest from C,
 *  each the first slot that holds it. Four to six rungs on today's table, one octave, no wrap of its own. Pure. */
export function chordLadder(palette: readonly string[]): number[];

// src/engine/loudnessFloor.ts

/** A lead's lift (spec §1.6): enough to put it SEAT_LEAD_MARGIN_DB over the loudest of `chairLevels`, never under its
 *  `floorLift`, never over the cap. With no chair, the floor lift. Pure. */
export function leadLiftDb(leadLevel: number, chairLevels: readonly number[], floorLift: number): number;

// src/engine/audioEngine/melodyRegistry.ts

/** Every registered robot's entries on `at.step` (spec §1.5): its own developed entries, or, for a robot with a chair
 *  in `seats`, its lead's entries moved along `palette`'s ladder by its seeded chair. */
export function entriesForStep(
  robotOf: (robotId: string) => Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
  palette: readonly string[],
  seats: ReadonlyMap<string, Seat>,
): MelodyEventEntry[];

// src/data/bands/founder.ts

/** The founder band (spec §1.7): what a founder's Melody draw is narrowed to. First cuts for Gate A. */
export const FOUNDER_BANDS: { 'robot.rhythmicDensity': { min: number }; 'robot.noteVariance': { min: number }; 'robot.journeyMaxIntensity': { lit: number } };

/** `bands` narrowed to the founder band where the founder's is tighter (spec §1.7, A17): a range's intersection,
 *  a toggle's min and max, a lit band's lit; a band the founder's would empty stands. Pure. */
export function founderBands(bands: MelodyDrawBands): MelodyDrawBands;
```

```typescript
// src/constants/index.ts
export const SEAT_CHAIR_UP_ODDS = 0.5;                            // a chair's direction (the parts bin's TUNE_CHAIR_UP_ODDS)
export const SEAT_SECOND_CHAIR_ODDS = [0.9, 0.07, 0.03] as const; // Crawford, 2026-12-01: 2, 1, 0 rungs away
export const SEAT_THIRD_CHAIR_ODDS = [0.35, 0.25, 0.4] as const;  // Crawford, 2026-12-01: 3, 4, 5 rungs away

// src/engine/audioEngine/headroom.ts
export const SEAT_LEAD_MARGIN_DB = 3;                              // Crawford: "about 3 dB"; the parts bin's TUNE_SINGER_MARGIN_DB
```

| Stream | Draws |
|---|---|
| `` `${worldKey}:seat:${robotId}` `` | the chair's direction, then one roll per sixteenth of the bar (17) |

- Names follow the neighbours': `companySeats.ts` beside `songForm.ts` and `melodyJourney.ts`, pure with its own
  test file and a worlds sweep as `melodyDevelopment.worlds.test.ts` is; `founder.ts` beside the themes and the
  aspects. "Seat" and "role" in code and docs; "chair" for the two harmony seats; never "harmony" as a type name.
- The kept entries follow the registry's pattern: `keptByStep`, `DEVELOPED_KEPT`, a string key of what the bar was
  built from.
- The lift follows the floor lift's pattern: a map by robot id, read in `busGainTarget`, taken in the step and
  written where it moved, with `VOLUME_RAMP_SECONDS`.
- Each new function's doc comment names the spec section it implements.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`companySeats.test.ts`**

- `seatsAt`: a company of three out gives lead, second, third in roster order; four gives lead, second, third, lead;
  two gives lead and second; one gives a lead alone; none out gives no seats. A docked member is skipped and the
  seats close up (the first member docked, the second leads); a member Docked but `'returning'` is out; an Undocking
  member is not. Freelancers have no seat. Two companies out at once each have their own lead. `Company.robotIds`
  order is not read: a roster in one order and `robotIds` in another seats by the roster. Mute and Solo change
  nothing. Mutants: the lead read from `robotIds[0]`; a recalled member skipped; the deal starting on second.
- `seatChair`: 17 draws; the same robot the same chair; two robots differ; the direction's share near 1/2 over many
  ids. `chairInterval`: the two tables at their boundaries (0.9 and 0.97; 0.35 and 0.6); the shares over many rolls
  near 90/7/3 and 35/25/40.
- `leadSounding`: a home event (no `pitchStep`) is its own slot's rung and octave; a stepped event lands where
  `stepInPalette` lands it, the octave carried and turned back inside the range.
- `chairSlot`: two rungs up from the bottom of a five-rung chord; with no octave of room a move past the top falls to
  the largest that fits, and a move from the top rung in its direction gives the lead's own slot; with room it walks
  into the next octave and falls only past the range's end; a chord written for the test with repeats moves by
  classes, not slots; the start is the lead's octave inside the range, else the middle.
- Mutants: the fall in the other direction; the interval read against the wrong table; the roll keyed on the note's
  order instead of its sixteenth.

**`companySeats.worlds.test.ts`** — the 288 seeded company leads of the 121 sim worlds, each lead's home melody and
its developed melody at positions 1 to 4, both chair roles, both directions, on each of the twelve chord rows: every
chair note's slot is 0 to 7 and a slot of the chord; a chair's events have the lead's starts, lengths and marks; each
chair note is the place `min(interval, room)` along the ladder laid over its range, its octave inside the range; a
chair's note is never the lead's own unless the interval was 0 or there was no room.

**`harmonySystem.test.ts`** — `chordLadder`: today's twelve rows give four to six rungs, each a slot whose class is
distinct, in rising pitch class, each the first slot holding its class; a row with a repeat later keeps the first
slot. Mutant: the last slot kept for a repeat.

**`loudnessFloor.test.ts`** — `leadLiftDb`: the margin over the loudest chair; never under the floor lift; never over
the cap; no chairs gives the floor lift; a NaN level reads as the floor lift.

**`audioEngine/melodyRegistry.test.ts`** (new file) — a second chair on a step gets its lead's entries on that step
with moved slots and the lead's rhythm, level and marks, at its own floor; a third chair gets different slots; a lead
and a freelancer get their own entries; a chair whose lead has nothing registered gets its own; a chair whose lead is
developed follows the developed notes (the lead at position 2 and the chair's slots moved from those); the kept bar is
rebuilt when the role, the chord row or the lead's position changes and reused when none does; a Click Track chair
plays the click track. Mutants: the role left out of the kept key; the chair's own entries returned beside its lead's.

**`AudioEngine.test.ts`** — `stepNotes` pitches a chair's note from its lead's on the section's chord, inside the
chair's range; a chair carries no `pitchStep`; the seats are read once a measure (a roster edit mid-measure is heard on
the next bar line); the lead's bus target carries the lift while it leads with a chair and not when alone or when
nobody is out; two leads at a handover each lifted over their own chairs; a chair is not lifted; `?floor=off` lifts
no lead. Mutants: the seats re-read each step; the chairs in the rest replaced by the fleet; the lift kept after the
lead docks.

**`founder.test.ts`, `robotFieldDerivation.test.ts`** — `founderBands`: Classic's three bands narrowed as §1.7 says;
Sparse's Density (5 to 20) stands; Hypnotic's Note Variance (1 to 2) stands; a theme's `offShare` stands; `lit`
becomes 1. `deriveMelodyFields` under the narrowed bands never gives a density under the floor unless the rail's cap
is under it (then the cap), never a Note Variance on and under 3, never a max intensity of 0; every other field and
every draw's dataId as today (the even-draw cases still pass).

**`spawnSystem.families.test.ts`, `aspectDeal.test.ts`** — over the sim worlds: every seeded founder's fields are in
the founder band (or on the rail's cap); its members inherit them; a freelancer's are the theme's; the roster baseline
mirrors spawn field for field (`robotOverrides: {}` for an untouched world, the existing diff case re-run); a Melody
aspect dealt to a company narrows at the founder's index live and in the baseline alike, and a founder under Sparse
takes Sparse's Density.

**`RobotScreen.test.tsx`** — a chair's eight controls render `disabled` and the note renders with the content
entry's text; a lead's and a freelancer's render live with no note; Octave Min and Max stay live on a chair; the
Click Track toggle stays live; a member that docks (a store write) undims on the next render and a member that lands
out dims; a battery tick on a chair does not re-render the screen (the selector's boolean is unchanged).

**`hudLines.test.ts`** — the seats line for one company, two companies and nobody seated.

**`content.test.ts`** — the new key is referenced (always on; no change needed).

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

**The leads run,** `npm run sketch:leads`, a harness over the 121 sim worlds (the roster baseline, each robot's home
melody as `melodyDevelopment.worlds.test.ts` composes it), under the founder band and without it:

- the lead probe of 2026-12-02 again, row for row: notes a bar (median), three notes a bar or fewer, different pitches
  a bar (median), one pitch repeated, four or more notes and three or more pitches, never develops; by world, how many
  have a lead on one pitch;
- **chord-pulse choruses:** leads whose melody has one pitch, as a share of leads and of worlds (the intent's "no
  chorus is a one-pitch pulse");
- founders the attack rail holds under the Density floor, as a share of founders;
- the chair intervals: for each lead's home melody and its position-2 melody, each chair role, both directions, on each
  of the twelve chord rows, the share of chair notes a third, fourth or fifth from the lead's, a second or tritone, the
  same note; per role; beside the C branch's plan Results;
- no room: the share of chair notes whose rolled interval had no room in the chair's direction, and what it fell to;
- the same under Sparse, Hypnotic and the other Melody aspects, so he sees where the theme stands.

**Cost.** `entriesForStep`'s time a step with twelve robots registered, a company of three seated and of six, beside
today's no-seat read; a `vitest bench` or a timed run, as the C branch measured its parts.

**In the browser,** `?debug` on, on Kryndara (12, 68): a chorus watched end to end with the seats line; a robot moved
out of the singing company mid-section (its own melody from the next bar, the line showing the seats close up); a
robot from earlier in the roster moved in (the lead changes on the next bar); a handover (two leads on the line).

### 5.4 Gates (stop)

- **On paper.** Crawford answers §7.2 and strikes or keeps the founder band's numbers (§1.7) and the chair tables
  (§1.5). His answers are written into this spec.
- **Gate A, the numbers.** After `founder.ts`, the narrowing in its three callers, `companySeats.ts` and the leads
  run; before the registry, the engine and the screen are wired. He reads the run and keeps or moves the band's two
  floors and the chair tables. Nothing is heard yet.
- **Gate B, the stop point.** On the wired `feature/company-melody`, before the merge. His listen on the three preset
  worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57), eyes off the screen: **it passes if he
  knows a company by its tune the second time its section comes round, and no chorus is a one-pitch pulse.** With
  it: the lead on top of its chairs ("correct, i hope": whether the lift alone is enough is the listen's to settle); a
  company edit mid-section heard on the next bar; the dim and the note on a chair; one phone. What he moves (the
  tables, the margin, the floors) is recorded in "As built".

### 5.5 Success criteria

First cuts; Gate A may move any of them.

- The same roster in the same state gives the same seats, and the same lead's bar on the same chord gives a chair the
  same notes: pure functions of the roster, the key, the chord and the role (tests).
- Every chair note is a slot of its measure's chord, 0 to 7, inside the chair's range, for every lead of the 121
  worlds, home and developed, both roles, both directions (a test).
- A chair's rhythm, marks and level are its lead's, on the lead's developed notes (tests).
- The second chair's intervals land 90 / 7 / 3 and the third's 35 / 25 / 40 before the no-room fall, over many rolls
  (tests); the sounded intervals are a third, fourth or fifth for most chair notes (the run, Gate A).
- A company edit is heard on the next bar line and not before; who is out still changes at the next section (tests).
- The lead is lifted over its loudest chair by about 3 dB, never over the cap; a lead alone and every chair are not
  lifted; two leads at a handover are each lifted over their own (tests).
- Under the founder band no seeded company lead is one pitch repeated, no founder's max intensity is 0, and the
  theme's band stands where it is tighter (tests; the run's chord-pulse count is 0 over the 121 worlds, or Gate A
  moves the floors).
- An untouched world saves and shares as no overrides; a dealt world is what it would have been had it spawned under
  the aspect (tests).
- A chair's eight composition controls are dimmed with the note, its Octave Range live, and the screen does not
  re-render on a battery tick (tests).
- `entriesForStep` costs no more than 1.5 µs a step per chair over today's read, on a company of three and of six (a
  run); the C branch's duet miss (1.25 µs a part) is the reference; a miss is flagged, not fixed. *Closed after the
  build (Crawford, 2026-12-04, "close the bar"): missed, then accepted at the measured cost (§8.3).*
- Gate A's tables in the plan's Results; Gate B passed with his answers in an "As built" section; §2's docs updated;
  roadmap 99 archived after the merge.

---

## 6. Git & Workflow Context

- The intent and this spec are on `docs/company-melody-intent`, from `main` (d0691445). Uncommitted until Crawford
  says; he opens and merges the PR.
- **One build branch,** `feature/company-melody`, from `main` once these docs are on it (Q1). The listen happens on
  it, before the merge, as Stage 1's did.
- The plan is `docs/tasks/COMPANY_MELODY.md`, from `docs/tasks/TASK_TEMPLATE.md`, written on his approval, roughly:
  `founder.ts` and its narrowing in spawn, the baseline and the deal; `chordLadder`; `companySeats.ts` (the seats, the
  chair's stream and tables, the lead's sounding slot, the move); the worlds sweep; the leads run and Gate A; the
  registry's chair entries; `stepNotes`'s seat read and the lift; the robot screen's dim and note; the `?debug` line;
  the browser runs and Gate B; the docs. Where it departs from this spec, its Architecture Decisions say so.
- One commit per task, in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (what this spec filled in; each is Claude's, not Crawford's)

- **A1. "Out" is the sound's test,** not `isDockMuted`. The intent's "not docked" read as "would be heard": a
  recalled member swimming home sings its seat, and a member landed Docked but still `'returning'` sings until it is
  in its station, so the seats and the sound never disagree.
- **A2. At a handover each company's seats are independent,** and each lead is lifted over its own chairs.
- **A3. Mute, Solo and the Audio Load budget are not read by the seats,** as the cast does not read them. A muted
  lead's chairs harmonise a silent tune; the budget's first-come rule may sound a chair and refuse its lead at Light.
  The run counts neither; Gate B's phone hears the second.
- **A4. The seats live in a pure module,** `companySeats.ts`, read by the engine and the screen alike, not in the
  registry (which keeps no roster) and not in the lifecycle tick (which would make them state).
- **A5. The seats are read once a measure,** on the bar line, memoised on the measure. A company edit mid-measure is
  heard on the next bar line, Crawford's "next available down beat". A per-step read would cost a roster pass a step
  for a change that can only matter on a bar.
- **A6. A chair follows the lead's note as it sounds,** its `pitchStep` resolved first as `stepInPalette` resolves it
  (turnback included), so the harmony is of the melody heard, not the slot drawn. The C branch had the same rule for
  the tune's bend.
- **A7. The chair's roll is keyed on the sixteenth the lead's note starts on,** sixteen rolls a robot, not one roll per
  note in start order as C had it. The intent named start order as "the obvious read" and left it to the spec; this
  keeps a note's harmony fixed as the lead develops around it (a split or an added note changes the notes after it in
  start order). Two notes of one robot never start on the same sixteenth.
- **A8. A chair's octave starts from the lead's sounding octave** when it is inside the chair's range, else the chair's
  middle. For a seeded family (one range) this is C's rule exactly; for a hand-built company it keeps the chair near
  the lead where it can.
- **A9. A chair's `floor` is its own,** its `level` the lead's. One journey, one level; the floor is a property of the
  attack, which a hand-built chair may not share.
- **A10. A chair's event keeps the lead event's id.** Nothing keys an event across robots (the note cloud and the
  accent are per robot). The plan's caller check confirms before the task.
- **A11. The registry builds a chair's entries,** with the chord's notes and the seats handed in by `stepNotes`, so
  the one place that turns a step into entries stays one place and `stepNotes` stays a resolver.
- **A12. A chair with no lead entries plays its own melody.** A lead the store does not hold or with nothing
  registered is a gap the chair should not fall silent in.
- **A13. Click Track overrides a seat** on the chair; a Click Track lead is followed as registered. Dev only.
- **A14. The lead is lifted over its own chairs, not the fleet.** The intent's "the lead sits about 3 dB over its
  chairs" and its "No dip" together: a company-local fact, so robots beside the singing company are neither dipped nor
  a mark for the lift.
- **A15. `?floor=off` turns the lead lift off too,** so the switch keeps its meaning.
- **A16. The founder band is one partial table in `src/data/bands/founder.ts`,** three keys, not a column of the band
  table: it is not a theme or an aspect and no picker names it.
- **A17. "Tighter wins" is read as an intersection,** the theme's band standing where the intersection is empty, and
  `lit` as `max`. The first cuts: Density floor 40, Note Variance floor 3 (when on), lit 1. The probe moves the two
  floors; Q3.
- **A18. The attack rail wins over the Density floor.** A note that cannot reach its peak is no help to a tune; the
  run counts the founders it holds under the floor.
- **A19. Rests and Accents are dimmed with the intent's six.** They are baked into the robot's own melody, which a chair
  does not play (it plays the lead's marks). Q2.
- **A20. The screen's read is a boolean selector** over the same `seatsAt`, so the screen re-renders on a flip and not
  on a battery tick, and agrees with the sound by construction.
- **A21. A `?debug` seats line,** the song form's A17 exception again: a dev overlay for checking a listen, not a
  readout.
- **A22. No perf gate beyond the cost bar.** The seats are one roster pass a measure; a chair's bar is moved once and
  read as a map.
- **A23. The note renders in the Composition tab above the open sub-tab's box,** on the robot screen only; the
  company and All Probes screens have no dim and no note (the intent).

### 7.2 Questions for Crawford (answered 2026-12-03: "defaults are fine for all five")

- **Q1. One branch or two?** §0 proposes one, `feature/company-melody`, the band first on it, because the band is heard
  only through the seats and the stop point judges both. The other reading gives the band its own branch and PR, as
  the world tune's removal had, so a failed listen still lands the fuller leads. **Default: one.** **Answered: one.**
- **Q2. Rests and Accents.** The intent names six controls to dim; this spec dims Rests and Accents too (A19), since a
  chair plays the lead's marks and its own are inert. **Default: dim them.** The other answer leaves them live.
  **Answered: dim them.**
- **Q3. The founder band's first cuts.** Density floor 40 and Note Variance floor 3 (on the toggle's on span), both
  Claude's, both moved by Gate A's run. Strike or keep on paper; or name a target ("at least five notes a bar") for the
  run to hit. **Default: keep for Gate A.** **Answered: keep for Gate A.**
- **Q4. CLAUDE.md's reference line.** `MELODY_SYSTEM.md`'s line in the reference list gains "the company melody: the
  seats, a chair's part and the lead's lift (roadmap 99)". The Melody Logic guardrail is unchanged: a rung is a slot of
  the chord table, which it already says. **Default: the one line.** **Answered: the one line** (written at the plan's
  Task 24, on the branch that builds what it names).
- **Q5. The lift's rest.** The lead over its own chairs (A14), not over everyone not lifted as C had it. With a dip
  gone, over-everyone would lift a lead over a louder freelancer beside it and reintroduce the dominance the intent
  struck. **Default: its chairs.** **Answered: its chairs.**

---

## 8. As built

Built on `feature/company-melody` (from `main` f508cdde, after the docs merged as PR #675), Tasks 1 to 24 of
[the plan](../tasks/COMPANY_MELODY.md), 2026-12-03. Both gates passed; the merge is Crawford's PR, and Task 25 (the
archive) follows it. The plan's Results hold every table.

### 8.1 Gate A (Crawford, 2026-12-03)

The leads run (`npm run sketch:leads`, 288 seeded company leads over the 121 sim worlds) with the first cuts found 17
leads still one pitch, every one with a Pitch Repeat of 58 to 99. His words, to the four questions: "1) keep 2) sure.
3) fine for now. 4) a fourth member should play the first lead's melody"; and to two follow-ups, "1) a later lead
plays at its own floor. 2) leave it out."

- **The floors stay:** Density 40, Note Variance 3, `lit` 1.
- **The founder band takes a fourth key,** `'robot.pitchRepeat': { max: 40 }` (§1.7 amended; A16's "three keys" is
  four). One-pitch leads 17 to **0**; leads of four notes or more on three pitches or more 79.9 % to 86.1 % (51.4 %
  with no band).
- **The chair tables stay,** 90/7/3 and 35/25/40. The second chair lands a third, fourth or fifth on 74.7 % of its
  notes (C's 83.6 %), because a founder's own range runs out of room more often than C's fixed `[3, 5]` did.
- **A later lead sings the first lead's melody** (§1.3 amended), at its own floor, and is left out of the lift (§1.5,
  §1.6 amended).

### 8.2 Gate B (Crawford, 2026-12-03)

**Passed, nothing moved:** the tables, the margin (`SEAT_LEAD_MARGIN_DB` 3) and the band stand as built. On the cost
miss below he chose the memo, built as the plan's Task 21.

### 8.3 The cost (§5.3, §5.5)

**The bar (1.5 µs a step per chair over the no-seat read) is missed.** At Task 20 a chair cost about 5.2 µs a step,
most of it `seatChair` seeding its stream and taking 17 draws on every step. Task 21 keeps a chair's version on its
registration (`keptChair`): measured A/B in one session (a slower machine that day), a chair went from 9.7 to 11.1 µs
to 2.8 to 4.4 µs, about 6.5 µs off; scaled to Task 20's machine about 1.8 to 2.1 µs. What is left was put down to the
lead's bar read again per chair, the chair's journey read for its floor and the kept-bar key. On a later read of the
code the first is doubtful: a seated chair skips its own bar's read, so reading its lead's mostly stands in for a cost
the no-seat read already pays, and the kept-bar key (a new string each step, the chord's notes and the lead's bar key
joined into it) is the likelier part. Not measured.

**Closed (Crawford, 2026-12-04: "close the bar").** The bar is accepted at the measured cost, not met. It was a guess
taken from the C branch's duet miss, not a measured need: a chair's extra is about one more robot's own read (twelve
robots read in about 16 µs a step), and at the top tempo (200 BPM) a step is 75 ms apart, so a company of six costs
under 0.03 % of one. If it is ever reopened, time the parts on the code first; two cheap changes are named, neither
built: key the chord by its row rather than its notes joined, and share a lead's bar between its chairs within a step.

### 8.4 Where the build departs from this spec

Each is in the plan's Architecture Decisions or a task's "As built".

- **One reading of a founder,** `founderIndices(membership)` in `spawnSystem.ts` (it took the noise map and the count
  until §8.6), read by `spawnInitialRoster`
  (which hands `spawnRobot` a `founder: true` option), `generateRobotRosterBaseline`, `applyDealToBaselines`,
  `applyAspectDeal` and **`rederiveLoading`**, a third deal caller §1.7 did not name (Task 3).
- **A chair's bar is one pure function,** `chairEvents(palette, leadEvents, role, chair, leadRange, chairRange)` in
  `companySeats.ts`, which the registry and the worlds sweep both call. `chairSlot` takes a `SoundingSlot` and the
  chair's range; `leadSounding` gives the slot.
- **The lead's whole bar is reachable:** `barOnMeasure` in `melodyRegistry.ts` (Task 11, a refactor), so a chair is
  moved from the lead's whole developed bar. `entriesForStep` takes the chord's notes and the seats; `seatedBar`
  gives a later lead's or a chair's bar, or none (`seatedOnStep` handed back a step until §8.6).
- **The kept bar's key** holds the role, the direction, **the world**, the chair's range, the chord, **the lead's
  registration** and the lead's bar key (§1.5 named five of the seven). The registration means a lead's edit is
  followed on its chairs' next read, not on the next bar line as §1.8's table says (Task 12). The world was added at
  Task 21: without it a chair whose direction is the same in two worlds sang the first world's moved home bar in the
  second.
- **A chair's seeded version is kept** on its registration with its world (`keptChair`, Task 21; Gate B's choice).
- **The seats are kept per measure in the engine,** `seatsOn` over `seatsForMeasure` (two measures), cleared by
  `killAll`.
- **The lift's mechanism** (§1.6 left it to the plan): a `seatLifts` map taken once a measure by `takeSeatLifts`;
  `liftOf` reads `seatLifts.get(id) ?? floorLifts.get(id)?.gain ?? 1`, the lead lift standing in for the floor lift
  it already holds; `writeFloorLifts` became `writeBusLifts`, one write a bus a step for either lift. Since §8.6 the
  lifts live in `src/engine/audioEngine/busLifts.ts`; the engine's `takeBusLifts` decides when they are taken.
- **The dim is a `chair` prop,** not the sections' `disabled` (§1.9 said "through the sections' existing
  `disabled`"), because `disabled` dims the octaves too. `useIsChair` lives in `src/hooks/useIsChair.ts` and is read
  in `useRobotSubsectionRenderer`. The note is a `<p role="note">` in the held-off note's look.
- **The `?debug` seats line** prints whole names, a later lead marked `L` in its first lead's company.

### 8.5 Found along the way, left open

- **Two robots can share a name** (Kryndara: Null Nomad at roster 3 and 10, in different companies), so the seats
  line, which prints names, can read the same name twice.
- **The overlay's seats line lags a bar on a section's arrival bar:** it is read when React renders, while the engine
  already sings the new seats.
- **The browser run "a robot from earlier in the roster moved in"** could not be done as written under the song form
  (no robot out sits earlier than a singing lead outside a handover bar); it was done as the lead moved out and back
  in, the lead changing on the next bar both ways.

### 8.6 After the five-axis review (2026-12-03, built 2026-12-04)

A review of the branch across correctness, readability, architecture, security and performance found one required
change. Crawford: "go with A, and fix the consider items and nits".

- **Required, the lead's lift read Volume.** Each level carried its Volume's taper (§1.6 as first written), so while
  a lead had a chair its Volume slider and a Volume swell were undone on the next bar line inside the lift's 0 to
  12 dB window: with a chair at 0.8, every lead Volume from 0.60 to 0.85 gave the same bus. **Option A:** the lift
  reads voices alone, as the floor lift does (§1.6 amended), and **a seeded member takes its founder's Volume**
  (`spawnRobot`, `generateRobotRosterBaseline`), so a seeded company still starts with its lead about 3 dB over its
  chairs. A member drew its own Volume until then, up to 8 dB off its founder's. The out-of-the-box mix moves:
  members sound at their founder's level.
- **Consider, the registry's three-way answer.** `seatedOnStep` handed back entries, null (nothing on this step) or
  undefined (not seated, play your own). `seatedBar` now hands back the measure's bar or null, and one `entriesOn`
  reads the step; a later lead's renamed copy is kept per lead bar, as a chair's is.
- **Consider, the lift code in the engine.** The floor's and the lead's lifts move to
  `src/engine/audioEngine/busLifts.ts`; the engine keeps when they are taken (`takeBusLifts`) and the writes. A test
  gap found by a mutant on the move, and there before it: `killAll` forgetting the measure the lead's lifts were
  taken on passed every test (the count starting again would skip the lead's lift for its first bar). A case covers
  it.
- **Nits.** `founderIndices` takes the membership, the founder rule (`founderOf`) read once by it and
  `companyFounders`; `founderBands` is generic over the table it narrows, so the deal no longer merges twice.
- **Left open by the review, both closed 2026-12-04** (Crawford: "fix the test. close the bar."): no test pinned
  `SEATS_KEPT` at 2 (1 passed every test), though the note cloud reads the next bar's notes up to 0.46 s early, so
  with one kept a mid-bar edit in a bar's last steps would be heard early; a case in Task 13's block now fails alone
  under that mutant. The cost bar (§8.3), missed at under 0.03 % of a step at 200 BPM for a company of six, is closed
  at the measured cost.
