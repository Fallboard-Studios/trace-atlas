# Intent: A loudness floor for every robot, and a singer that is louder than the rest

Confirmed via `interview-me` on 2026-11-30 (six questions, each guess confirmed or corrected, then the restate: "write
the intent file"). Ahead of a `spec-driven-development` pass. It covers open point 2 of backlog
[96](../todo/backlog.md#96-audio-robots-are-wildly-uneven-in-loudness-and-bass-robots-vanish-on-small-speakers)
(fleet-wide evenness), as Crawford narrowed it in the interview, and defers open point 3 (the octave on small
speakers). It stands on that entry's measurement ("Measured, 2026-11-30") and on `npm run perf:loudness`
([PERFORMANCE.md](../PERFORMANCE.md#robot-loudness--npm-run-perfloudness-backlog-96-2026-11-30)).

Where a line is Claude's and not something Crawford ruled on, it says so.

## Outcome

Every robot has a minimum loudness. A hidden lift brings a quiet robot up to it. The spread above the floor is left
alone: nothing is levelled, and no robot is turned down. While a robot sings the world's tune it is louder than the
rest of the fleet.

In his words: "this more of raising the minimum volume allowed per robot than anything else".

Today the only lift is feature B's, for a singer alone: `tuneLift`
([tuneLift.ts](../../src/engine/tuneLift.ts)) raises a singer's bus from its layer-gain sum and how far its attack
climbs on the notes it sings, up to `TUNE_LIFT_MAX_GAIN` (+12 dB). A robot playing its own melody gets nothing.

## Why now

Crawford heard robots that were "effectively silent even while they sing the tune" (feature B, Gate B, 2026-11-30).
The measurement confirmed it: on its own melody one robot in twelve sits 10 LU or more under its world's median, and
the band-pass robots (6.2 % of robots) read a median 15 LU quieter than the low-pass ones.

## Behavior

### The floor

- **A floor, not a levelling.** The floor raises the quiet tail. A moderate spread between robots stays, as part of
  how worlds differ.
- **A hidden lift.** A lifted robot sounds like itself turned up: a band-pass robot keeps its thin sound. Its sliders
  and settings do not move, and nothing on screen shows the lift. (Chosen over holding the settings themselves inside
  a safe range.)
- **Live, not just at spawn.** The lift follows a robot's sound-shaping settings as they change: filter, layers,
  waveform, envelope, register. A robot the user edits into a quiet state is lifted the same as one the seed dealt
  that way. His words: "not just at spawn".
- **The Volume slider stays the user's.** It keeps its whole range, and zero is silence. The floor makes up for
  settings that starve a robot; it does not override the one control whose job is loudness.
- **The lift is capped.** A robot is never boosted without limit. A robot the capped lift cannot reach stays quiet.

### On seed

- **A band-pass robot whose layers are all sine or triangle is not dealt the low octaves.** These are the robots no
  lift can reach: the band sits above their notes and their waves have nothing up there to pass. His words: "i'm ok
  with saying those two types of instruments can't have those octaves on seed (although yes, a user can break it)".
- **A user can still build one by hand.** The lift does what it can up to the cap, and the robot goes quiet. No rule
  blocks or bends the edit.

### The tune

- **A singing robot is louder than the rest, always.** "i still want the melody to be louder than the rest". The
  singer's floor sits above the others' level as they sit dipped for the tune.
- **One loudness estimate serves both floors:** the everyday one and the singer's higher one. Feature B's `tuneLift`
  formula is retired in its favour. (Claude's guess in the restate, confirmed with it.)

## Success

- **His ear on desktop first:** no robot he has to hunt for, and the tune always clear.
- **Behind that, a re-run of `npm run perf:loudness`** shows the quiet tail gone.
- The floor's height and the cap are proposed in the spec from the measurements, and tuned by his listen.

## Style / constraint

- **The lift is an estimate worked out from a robot's settings,** cheap enough to follow live edits. No render at run
  time.
- **No new timing path:** the lift rides the existing bus gains, ramped, as the singer's lift and the dip do today.
  (Claude's.)
- Pre-v1: no "keep the existing sound" clause.

## Out of scope

- **Making robots even,** or making the Volume slider mean the same on every robot.
- **Turning loud robots down.**
- **Any change to the seeded Volume range or its bias toward bass.**
- **All of open point 3:** bass on small speakers, the tune's bass singers included. It waits for Crawford's listen on
  a phone. The floor is judged on full-range sound, not on a model of a small speaker.
- **Any readout or control for the lift.**

## Known implementation notes (not yet spec'd; Claude's)

- **Which octaves "the low octaves" are.** `OCTAVE_REGISTERS` has `bass` (1 to 3) and `low` (2 to 4). The three
  robots that read nothing in the census were bass; whether the seed rule bars `bass` alone or `low` as well is the
  spec's, from the measurement. So is a robot with one pure layer among richer ones.
- **What the estimate counts.** The measurement ranks the settings: the band-pass filter (16.5 LU), the layer-gain
  sum (10.5), Volume (10.0), notes a bar (8.4), register (4.1), attack (about 3); sustain need not be counted. A
  straight-line estimate from the settings leaves about 10 LU of spread. Since this is a floor and not a levelling,
  the estimate has to be right about the tail more than about the middle; how well it finds the robots 10 LU or more
  under their world is the number to check.
- **Volume and the estimate.** The slider stays the user's, so the estimate leaves Volume out of what it makes up
  for. The seeded Volume (0.65 to 0.90 of the slider, about 10 dB) then still sets a robot's place above the floor.
  Whether a robot dealt a low Volume counts as "quiet by the user's choice" is the spec's to state plainly.
- **What the floor is measured against:** a fixed level, or the robot's own world (so many LU under its median). The
  spec proposes one.
- **The cap.** Feature B's is +12 dB. The band-pass tail sits a median 15 LU under, so the spec weighs a higher cap
  against the headroom of the bus and the master chain ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md)).
- **"Louder than the rest"** is the singer's level against the others as dipped (`TUNE_DIP_DB`, −4 dB). The margin is
  the spec's, and his ear's at the gate. A singer that is already loud needs no lift.
- **Live edits.** The lift is recomputed when a setting it reads changes, and ramped, never stepped. Where that is
  wired (the same place the bus gain target is worked out) is the spec's.
- **Highlight, Solo and the dip** already move the bus gain; the lift composes with them.
- **Phones.** No phone or laptop speaker has been measured, and none is needed for this intent.
