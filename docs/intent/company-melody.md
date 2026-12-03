# Intent: The Company Melody — a company sings its lead's melody by seat

Confirmed via `interview-me` on 2026-12-03 (the melody interview that paused at its third question on 2026-12-02,
resumed on the song form: seven questions, each guess confirmed or corrected, then the restate: "correct, write the
intent file"). Ahead of a `spec-driven-development` pass. It is step 2 of
[songs and sections](../ideas/songs-and-sections.md#scope-in-order), Stage 2 of [plan.md](../todo/plan.md) and
roadmap [99](../todo/roadmap.md#99-the-company-melody-a-company-sings-its-leads-melody-by-seat). The two idea docs
hold what Crawford decided before the interview ([launch scope](../ideas/launch-scope.md), his notes on the new
melody; [songs and sections](../ideas/songs-and-sections.md), the paused interview's two answers); this file holds
what the interview added and what step 2 builds.

Where a line is Claude's and not something Crawford ruled on, it says so.

## Outcome

Whenever a section casts a company, the company sings its lead's melody by seat. The lead is the company's first
member in roster order, and it plays its own melody, developed on the company's journey as today. The other members
take second and third chair round robin down the roster and sing harmonies of the lead's notes, worked out on the
chord of the measure, by the chair rule built for the world melody's feature C. Freelancers play their own melodies,
as today. Nothing is stored, nothing is saved, and the seats are read from the live companies every measure.

Today every robot out plays its own melody, whatever its company
([SONG_SYSTEM.md](../SONG_SYSTEM.md), "Every robot still plays its own melody"). The engine's step reads each
registered robot's developed melody and nothing about a role (`entriesForStep`,
[melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts)); the world tune's roles and its silent part
went with it in roadmap 97's Part 1. A seeded company is already one voice and one rhythm with notes by chance
([COMPANIES.md](../COMPANIES.md), "A seeded company is a family"), so what changes is where a member's notes come
from while its company is out.

## Why now

Stage 1 made the sections and passed its stop point ("sections sound different and songs end"). Its intent said what
is missing: "the tune that makes a chorus a chorus arrives in Stage 2" ([song form](song-form.md#the-stop-point)).
With a chorus cast and its chords returning, the company's tune is the third thing that returns, and the one a
listener can name.

## Behavior

### Carried from the idea sessions

These are Crawford's, decided on 2026-12-02, and step 2 builds them:

- **The company's own melody is the tune.** "we already have a melody and harmonies written per company. Let's just
  use that, no need for this other primary/secondary melody stuff."
- **The roster order is the hierarchy.** "The UI determines the robot hierarchy (lead, second chair, third chair),
  which is assigned round robin style. The first lead robot (top on mobile, top left on desktop) is the 'primary'
  lead whose melody is used as the basis for the rest of the company."
- **A robot keeps its own melody,** "which they play either as a freelancer or as the primary lead."
- **The chairs harmonise by the chair rules.** "Second chair should gravitate towards 2 steps away, third chair is
  broader than that."
- **Seats past three go round again:** "if there are four robots in a company there are two leads, one second chair,
  and one third chair."
- **With two companies out, one sings and the other plays its regular melodies** (the paused interview, Q1). In step
  1's tables a section casts one group, so this is the handover case: see "Who sings", below.

### Who sings

- **The cast company sings, every time it is out.** No row field says so in step 2: a section casts one group, and if
  that group is a company it sings its lead's melody by seat. The row's "who sings and in which arrangement" field
  arrives in Stage 4 with the variation rows, when there is something to choose between.
- **Freelancer groups never sing by seat.** They have no lead and no shared voice. So the intro (the elsewhere
  group, freelancers in every seeded world) and a bridge played by freelancers are where everyone plays their own
  melody, which is the contrast a bridge wants.
- **A chair sings its chair and nothing else** while its company is out. Alternating, two bars of the arrangement and
  two of everyone's own, was how a member's own melody stayed audible under "a visit draws an arrangement"; now that
  the row will choose the arrangement, alternating is one of Stage 4's rows, not a step 2 rule. So a seeded member's
  own notes are unheard until Stage 4, and that is fine: a company is meant to sound as one tune.
- **Which member leads is read from the members that are out.** The lead is the first in roster order among the
  company's members out of their stations; the seats run down the roster from there. So at a handover, when a leaving
  company still plays its way home beside an arriving one, each sings its own tune, and a company whose first member
  is docked (one moved in while home) is led by the next member out. (Claude's reading, in the restate he confirmed.)

### The chairs

- **The C branch's chair rule, carried over as built** (spec [WORLD_MELODY_C.md](../specs/WORLD_MELODY_C.md) §1.3 and
  §1.4, on `feature/world-melody-c`, kept as a parts bin): the chord's ladder (its distinct pitch classes, lowest to
  highest, no wrapping and no octave); one seeded direction per robot, up under `TUNE_CHAIR_UP_ODDS` (1/2); one
  seeded interval roll per note of the lead's melody, read against the chair's table; where there is no room the
  interval falls by one until it fits, down to the lead's own note; the chair's own middle octave; the lead's rhythm.
- **The tables are his** (2026-12-01): the second chair 2 chord notes away on a roll under 0.90, 1 under 0.97, the
  lead's own note otherwise; the third chair 3 under 0.35, 4 under 0.60, 5 otherwise. He moves them by ear at the
  listen, not on paper.
- **The chairs follow the developed lead, bar by bar.** The lead's melody develops on the company's journey
  ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-melody-journey-roadmap-92)), so a chair's part is worked out from the
  notes the lead plays in the measure, not from its home melody alone. Members share their founder's rhythm and
  journey, so the lead's developed notes are the chord the chairs harmonise.
- **The lead sits about 3 dB over its chairs,** as the C branch had it (spec C §1.10). It is what makes a tune read
  as a tune over its harmony.
- **No dip.** The C branch dipped every robot outside the chorus by about 10 dB for a world tune competing with eleven
  robots on their own melodies. A section casts three to five robots and one company sings, so there is little to
  dip, and the mix is Stage 6's. Robots out beside the singing company play at their own level.

### The founder band

- **A thin lead is fixed at spawn, in step 2.** One company lead in five is a single pitch repeated (19.4 %), a third
  have three notes a bar or fewer, and 27.8 % never develop
  ([launch scope](../ideas/launch-scope.md#measured-how-full-a-company-leads-melody-is)). When that lead's company
  takes the chorus the chorus is a chord pulse.
- **A founder draws Density, Note Variance and Max Intensity from a founder band:** a floor on notes and on pitches,
  and never a max intensity of 0. Its members inherit the founder's fields, as today, so every company has a tune
  worth harmonising.
- **A tighter band wins.** The founder band nests inside the theme's or aspect's band for the robot: where the theme
  or aspect is narrower, its band stands (Crawford: "any theme etc that has tighter rules takes precedence of
  course").
- **Spawn, the deal and the roster baseline derive founders the same way,** so an untouched world still saves and
  shares as no overrides.
- **Freelancers keep today's bands.** A thin freelancer is texture.
- **Turned down:** casting the chorus by the fullness of the tune. The cast turns in roster order with no "biggest
  first" (song form, Open Question 8), and casting by fullness would undo that.

### The user's hands

- **A company edit is audible on the next downbeat.** The seats are a pure read of the live companies in roster
  order, worked out per measure, so a robot moved out of a singing company plays its own melody from the next bar, a
  robot moved in while out takes its seat from the next bar, and a new first-in-roster member becomes the lead from
  the next bar. Crawford: "i'm happy with it taking over at the next available down beat."
- **Who is out still changes at the next section.** That is the cast's rule and stays
  ([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-step)). A robot moved into a singing company while docked waits to be cast.
- **A hand-built company sings as a seeded one does,** voices mismatched and all; that is the user's choice to hear.
  A robot from earlier in the roster moved into a company becomes its lead, and its melody the company's tune.
- **Nothing is written to Robot or Company.** "all robots recalculate" is the engine re-reading seats, not a field.

### The chair's controls

- **A chair's composition controls are dimmed, their values kept, while it sings a chair.** Density, Motif Length,
  Note Variance, Pitch Repeat, Max Intensity and Journey shape a melody nobody hears then. This is the standing rule
  for an inert control (Journey while Max Intensity is 0, `disabled` in
  [CompositionSections.tsx](../../src/components/robot/CompositionSections.tsx)), and the controls come back the
  moment the robot is a lead or a freelancer again.
- **A note says why.** While the controls are dimmed the robot screen shows a line along the lines of "This probe is
  currently syncing; please wait for changes" (Crawford's draft wording; the final words are Stage 8's, the line lives
  in `src/content/` from the start).
- **Turned down: a half-dim,** live controls whose edits take effect when the robot stops harmonising. Crawford asked
  for it, then reversed: "it's too confusing for the user otherwise, cause everything else you hear immediately."
- **Octave Range stays full,** since the chair sings in its own middle octave.

### The listen

- **Done when Crawford knows a company by its tune the second time its section comes round,** on the three preset
  worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57), and no chorus is a one-pitch pulse.
- **The listen happens on the feature branch, before the merge,** as Stage 1's did. (Claude's lean; the branch rule
  was agreed for Stage 1.)
- **"correct, i hope"** was his word on the loudness rule: the lift alone is the design, and whether it is enough is
  the listen's to settle.

## Style / constraint

- **Seeded behaviour, no control.** Nothing for the user to set, nothing saved: the same world sings the same tunes.
- **Melody Logic holds.** A part is a move along the chord's ladder, slots of the chord table, never a letter; the
  note takes its letter from the chord of the measure it sounds in.
- **On the one music clock.** Seats are read on the measure, in the engine's step, as the chord is.
- **Strict Separation holds.** No GSAP callback schedules audio.
- **Judged by Crawford's ear** at the listen above. Headless runs back it with numbers before he listens: the lead
  probe re-run on the founder band, and a count of chord-pulse choruses over the 121 sim worlds (Claude's lean).
- **The parts bin is read, not merged.** `feature/world-melody-c` is where the chair rule lives; step 2 builds from
  `main` and takes what it needs.
- Pre-v1: no "keep the existing sound" clause. What a seed plays changes, and the sims' pinned rows move.

## Out of scope

- **The arrangement field and alternating** (Stage 4). A section's row says nothing about who sings until then.
- **The 10 dB dip, and any other mix move** (Stage 6).
- **Development by song** (Stage 3). The journeys, Journey and Max Intensity are untouched, beyond the founder band.
- **Freelancers singing by seat.**
- **Any control or readout** for the lead, the seats or the tune.
- **The syncing note's final wording** (Stage 8). Step 2 ships it as stand-in copy.
- **The world tune's other machinery:** the spans, the presentation draw, the singing order, the dev ring. Gone with
  roadmap 97's Part 1 and not coming back.

## Known implementation notes (not yet spec'd)

- **The seam.** `entriesForStep` hands back every registered robot's own developed entries for the step; nothing reads
  a role. Step 2 needs, per measure, the seats of each company with members out (from the live companies in roster
  order and the robots' docking state), and for a chair, the lead's developed entries on the measure's chord, moved
  along the ladder. Where the seats are worked out (the registry, or a pure module it calls) is the spec's.
- **The ladder and the roll.** `chordLadder` and `tuneChair` exist on the C branch against `tuneOnChord`'s slot;
  here the lead's slot is a developed event's own (`noteIndex`, moved by `pitchStep` through `stepInPalette`). The
  spec says how a chair's roll is keyed when the lead's notes are a developed melody whose count changes with the
  position: one roll per note in start order, as C had it, is the obvious read.
- **The lead's lift.** C lifted the lead the margin over its loudest chair as it sounds, through the loudness floor's
  bus lift ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md)). The spec says whether a lift is per robot per measure or per
  company, and what it does at the handover when two leads sing.
- **The founder band's home.** `deriveMelodyFields(noiseMap, spawnIndex, bands, attackSeconds)` reads its bands at
  the point of the draw ([robotFieldDerivation.ts](../../src/systems/robotFieldDerivation.ts)); a founder band is a
  narrowing of `bands` for a founder index, applied in `spawnInitialRoster`, in `generateRobotRosterBaseline` and in
  the deal alike, all of which already read `companyFounders(membership)`. The attack rail still caps Density, so the
  floor meets the rail: the spec says which wins for a slow-attack founder.
- **"Never 0" for max intensity** is a `lit` of 1 in the founder's band (`seedJourneyMaxIntensity`). Three in ten
  seeded companies are at home today (the band's `lit` of 0.7); with the founder band none are, and Stage 3 changes
  what development is anyway.
- **Which robots are out** is docking state on each robot; which are cast is `Locale.song.section.cast`. A recalled
  robot swimming home still plays, so "out" for the seats is "not docked", as the sound is. (Claude's reading.)
- **The dim and the note** need a per-robot read of "is a chair now" on the robot screen: a member that is out and
  not the first of its company's members out. It flips on a bar line, as the seats do, so the controls dim and
  undim mid-listen; the spec says what the screen subscribes to without re-rendering on every measure (the station
  fade and docking already drive per-robot renders). The six controls take today's `disabled`; the note is one
  content entry. The company screen broadcasts to every member, lead included, so it has no dim and no note.
- **The number.** Roadmap 99, for this step alone. Backlog 98 took the number between (the outro bug found in Stage
  1's browser runs), with plan.md's no-new-numbers rule noted at the time.
