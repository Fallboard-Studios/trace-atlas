# Phase Spec: The World Melody — a tune each world keeps, sung by one robot at a time

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/harmonySystem.test.ts src/engine/melodyJourney.test.ts src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts src/engine/tunePresentation.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`

**Status:** spec written 2026-11-27 from the confirmed intent
[docs/intent/world-melody.md](../intent/world-melody.md) (`interview-me`, 2026-11-27: eight answers, the restate, and
his ruling that a hanging note rings). Roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots), the first of its three
features. **Approved by Crawford, 2026-11-27,** with his answers to §7.2's seven questions; Q2's answer changed §1.15
(the dial is drawn again with each world, and is not built on Humanize's path). The plan is
[docs/tasks/WORLD_MELODY.md](../tasks/WORLD_MELODY.md). **Built 2026-11-29** on `feature/world-melody`; §8, "As
built", lists the constants as shipped, what each gate moved, §5.5 criterion by criterion and where the build left
this spec. §1.18 records the rules his listens changed.

**Where the facts come from.** Everything marked **(code)** was read on 2026-11-27 on `docs/world-melody-idea`, which
sits on `main` at c32a5212. Numbers marked **(measured)** are from the scratch probes recorded in
[the idea](../ideas/world-melody.md#what-was-measured-2026-11-27) or from the Results of roadmap 92's and 94's task
files. Every new number in this spec is a **first cut**: Gate A (§5.4) reads them before anything is heard, and Gate B
is his ear.

**Whose is what.** The intent is Crawford's. Where this spec fills a gap, the line carries an assumption number
(**A1** to **A26**, §7.1), and each of those is Claude's until he rules on it. He ruled on §7.2's questions on
2026-11-27; the assumptions stand as first cuts for the two gates, A23 as his answer to Q2 left it.

---

## 0. Scope check

One capability: a world has a tune and one robot at a time sings it. The tune, the rule for who sings it in a measure,
the dip on the others and the dial are faces of that one change, and none can be judged alone: a tune nobody sings is
silent, and a dip with no tune is nothing. So no capability map here. The map for the whole of roadmap 95 is the idea
doc's three features, and this spec is the first. The build is staged and gated instead (§5.4): the tune and the
presentation as pure modules with their numbers first, then the engine and the ear.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **A robot plays one bar of its own.** `Robot.melody` is its home melody, one bar of `MelodyEvent`s on a 16-step
  grid, registered with the engine (`registerMelody`, `src/engine/audioEngine/melodyRegistry.ts`). For each robot and
  measure `entriesOnStep` picks what plays: the registered entries (at home, on the Click Track, or a robot the store
  does not hold) or the journey's developed ones (`developMelody`). `entriesForStep` gathers every robot's, in
  registration order.
- **One place turns a step into notes.** `stepNotes(at, time)` (`src/engine/AudioEngine.ts`) reads the active locale
  once, asks the registry, and resolves each event: its slot through `paletteForMeasure(at.measure)`, a `pitchStep`
  through `stepInPalette`, a `sixteenths` length in seconds at the live tempo, a rest or a mark, and the journey's
  level. The trigger (`processMelodyStep`, on the `16n` tick) and the note cloud's early announcement
  (`announceUpcomingStep`, which reads a later step while a listener asks for a preview) both call it.
- **One gate says whether a robot may trigger.** `mayRobotTrigger(robotId)`: Mute, Solo and the dock
  (`isRobotAudible`, `src/utils/robotAudibility.ts`), the Audio Load budget's sounding set, and a reserved voice.
- **The chords are one table for every world.** `HARMONY_PALETTES` (`src/engine/harmonySystem.ts`) is twelve entries
  of eight note names, not in pitch order, with repeats. `MEASURES_PER_PALETTE_ENTRY` (2) is private to that file and
  read by one function, `paletteForMeasure`, which has one caller, `stepNotes`.
- **The fleet has a journey with trips.** Its key is `journeyKey(worldKey, { kind: 'fleet' })`
  (`src/engine/melodyJourney.ts`). A trip is one stretch away from home on one side, counted on the journey's shares
  (`tripOfNext`) and kept beside them in a private memo. `journeyAt(...).trip` is one robot's read of it, which lags
  while the robot is still on the side it is leaving. Nothing exports where a trip starts and ends. A pair's time is
  an even number of measures except around a drop, so a turn is a chord change today; 18.9 % of trips open with a drop
  and so start on an odd measure (**measured**).
- **Freelancers come and go on the fleet's turns** (`groupJourneyKey`, `src/systems/shiftPlan.ts`). A robot that is
  out and due to leave carries `exitsAtMeasure`, the turning measure it fades over (`src/types/Robot.ts`).
- **Every bus-gain write has one target.** `busGainTarget(robotId, masterVolume)` (`AudioEngine.ts`) is the Volume
  taper and headroom trim (`robotBusGain`), times Highlight's dip when a Highlight is live and this robot is not one,
  times the station fade's share. `writeBusGain` leaves a robot under a station fade alone. `rampOver`
  (`src/engine/audioEngine/voiceEntry.ts`) is the timed ramp with a length of its own. `killAll` clears the station
  fades and leaves the Highlight set.
- **A robot's voice plays one note at a time:** one `Tone.Synth` a layer
  (`src/engine/audioEngine/compositeVoice.ts`).
- **A seeded robot has three octaves.** `OCTAVE_REGISTERS` (`src/data/octaveRegisters.ts`) runs from `[1, 3]` to
  `[5, 7]`; a hand edit of Octave Min and Max can make any range from 1 to 7, one octave included.
- **A robot's floor** is the shortest note its attack can climb at the theme's top tempo, in sixteenths
  (`developmentFloor`, `src/engine/melodyDevelopment.ts`). Over the 1,452 robots of the 121 sim worlds, 443 have a
  floor of 1, 196 of 2, 169 of 3, 214 of 4, and 430 of 5 to 7 (**measured**, roadmap 92).
- **The slot weights are private.** `NOTE_INDEX_WEIGHTS` (0.35 down to 0.03) is a constant inside
  `src/engine/melodyGenerator.ts`.

### 1.2 The shape of it

1. **The tune** is worked out once per world from its coordinates: a rhythm over two bars from three seeded shares
   and a seeded syncopation (§1.3 to §1.5), and a note for each onset from the eight notes the chords use most (§1.6).
   It is kept as index data and never stored on a robot or in a save.
2. **On each chord** every tune note becomes an ordinary slot index: the slot that holds it, or the closest chord
   note where the chord lacks it (§1.7). A singer adds its register and leaves out what its attack cannot reach
   (§1.8).
3. **A span** is a trip of the fleet's journey, with any short trips after it (§1.9). A seeded roll against the dial
   says whether a span carries the tune (§1.10).
4. **In a span that carries it**, one robot, the lead, sings the tune for two bars and its own melody for two, over
   and over (§1.11). The lead is the first robot in a seeded order that can sing: freelancers first (§1.12).
5. **The engine** hands the lead the tune's events in place of its own on those bars (§1.13), and turns every other
   robot's bus down while the span has a lead, further for the tune's first statement after a passage without it
   (§1.14).
6. **One dial** in Fleet Params sets how many spans carry the tune (§1.15).

Everything in 1 to 4 is a pure function of the world's key, the chord table, the dial and the measure, plus who can
sing now. The engine keeps memos of those reads and no running count.

### 1.3 The shares

Three shares add up to 100 %: long notes (longer than a quarter), short notes (a quarter and shorter) and rests. All
from the world's key (§4).

| Step | Rule |
|---|---|
| Which leads | Long notes on a roll under 0.5, short notes under 0.8, rests otherwise. |
| The leader's share | Long or short notes leading: an even draw from 50 to 70 %. Rests leading: from 40 to 60 %. |
| The second share | An even draw from 15 to 25 % **of what is left** (**A1**). It goes to rests when long or short notes lead, and to short notes when rests lead. |
| The third share | The remainder: short notes when long lead, long notes when short or rests lead. |
| Into sixteenths | The three shares of the two bars' 32 sixteenths, rounded by largest remainder so they sum to 32 (**A2**). |

On two bars this gives (**measured**, 200,000 draws):

| Leader | Worlds | Long | Short | Rest |
|---|---|---|---|---|
| Long notes | 50 % | 16–23 | 7–14 | 1–4 |
| Short notes | 30 % | 7–14 | 16–23 | 1–4 |
| Rests | 20 % | 10–16 | 2–5 | 13–19 |

**Syncopation** is one more even draw, from 0 to 100 %. It runs the musical way: the share of notes that start
between a bar's four beats (Crawford, 2026-11-27). A note starts on a beat when its sixteenth, counted from the bar's
first as 0, divides by 4.

### 1.4 The long notes

They go in first. A long note is 5 to 16 sixteenths long (**A3**).

1. **The lengths.** The long share's sixteenths are split into as many different lengths as fit: the most parts *k*
   for which 5 + 6 + … reaches no further than the share. Among the ways to split the share into *k* different
   lengths of 5 to 16, one is drawn evenly (**A4**). On two bars *k* is 1 for a share of 7 to 10, 2 for 11 to 17 and 3
   for 18 to 23.
2. **How many off the beat.** `round(syncopation × k)` (**A5**).
3. **The places.** The lengths are put in a drawn order. Among every way to set them down in that order, inside the
   two bars and without overlap, the ones with exactly that many off-beat starts are kept, and one is drawn evenly.
   If no way has that count, the nearest count that some way has is used. A note may cross the middle bar line; none
   runs past the end of bar 2 (**A3**).

"Respecting syncopation is more important than variety" (Crawford): if no split into *k* different lengths can be
placed at the wanted count, a split into *k* − 1 is tried before the count is given up. On two bars that never
happens: with at most 23 sixteenths of long notes there are at least 9 free, and three notes need at most 9 to shift
onto or off a beat. The rule is written for a tune of another length.

### 1.5 The short notes and the rests

A short note is 1 to 4 sixteenths long.

1. **The lengths.** "The same rules for long notes apply here for short notes" (Crawford), so as many different
   lengths as possible: 1 + 2 + 3 + 4 for every whole 10 sixteenths of the short share, and what is left as the most
   different lengths of 1 to 4 that sum to it, a drawn pick among the ways (**A6**).
2. **How many off the beat.** `round(syncopation × the number of short notes)`, and which of them is drawn.
3. **The places,** longest first. A note may start wherever it fits whole on free sixteenths inside the two bars.
   Among the starts of its kind (on the beat or off it) one is drawn evenly; with none of its kind, among the others;
   with nowhere at all, the note is made one sixteenth shorter and tried again, and a note that reaches nothing is
   left out (**A6**).
4. **The rests** are the sixteenths no note covers.

So the long share is met exactly, the short share can fall short by what does not fit, and the rest share takes the
difference (**A2**). Gate A reports by how much.

### 1.6 The notes

> Changed after the first listen, 2026-11-28: see §1.18, which is what is built.

- **The commonest notes.** `commonNotes()` ranks the chord table's notes by how many chords hold them, then by how
  many slots, then from C upward, and gives the first eight (**A8**). Today: D, C, G, F, A, B, Bb, Ab (**measured**:
  held by 10, 9, 8, 6, 5, 5, 4 and 3 of the twelve chords). The tune stores each note as its place in that list, 0 to
  7, and nothing else (the Melody Logic guardrail; Crawford's yes, 2026-11-27). The list is worked out from the
  table, so the tune follows the table (**A26**).
- **Bar 1.** Each note that starts in bar 1, in order, takes a place by a weighted draw, the commoner the likelier:
  `NOTE_INDEX_WEIGHTS`, place 0 at 0.35 (**A7**). If bar 1 has two notes or more and every one drew the same place,
  its last note is drawn again from the other seven (**A9**).
- **Bar 2 echoes bar 1.** Pitch Repeat is an even draw from 20 to 100 % (Crawford). Each note that starts in bar 2
  takes the place of the matching note of bar 1 on a roll under Pitch Repeat, and a weighted draw of its own
  otherwise. The match is by order, round and round if bar 2 has more notes (**A10**). A bar 1 with no note gives
  bar 2 nothing to echo.
- **One octave.** The tune has no octaves of its own (**A12**). Its notes sit side by side in one octave of whoever
  sings it (§1.8), so its shape is the order of the letters from C up to B.

**An example, written by hand** (not the generator's output). Shares of 19, 10 and 3 sixteenths; syncopation 30 %.

- *Long notes.* 19 splits into three different lengths: 5, 6 and 8. One of the three starts off the beat
  (`round(0.3 × 3)`). In the order 6, 8, 5: the 6 on sixteenth 0, the 8 on 8, the 5 on 18, which is off the beat.
- *Short notes.* 10 is 1 + 2 + 3 + 4, and one of the four starts off the beat, say the 3. Longest first: the 4 on
  24, the 3 on 29 (off the beat), the 2 on 16, the 1 on 28.
- *Rests.* Sixteenths 6, 7 and 23: the 3 aimed for.
- *The tune.* Notes start on 0, 8, 16, 18, 24, 28 and 29, with lengths 6, 8, 2, 5, 4, 1 and 3. Two start in bar 1
  and five in bar 2.
- *Notes.* Bar 1 draws places 0 and 2: D, G. At a Pitch Repeat of 60 %, say bar 2's first, second and fourth notes
  echo and the other two draw places 1 and 3. Bar 2 is D, G, C, G, F.

### 1.7 The tune on a chord

For a chord, each tune note becomes a slot and an octave shift:

| The chord | The note plays |
|---|---|
| holds the note | from the first slot that holds it, as written. |
| lacks it | as the chord note fewest semitones away, up or down, for as long as the chord holds (Crawford). |
| lacks it, and two are equally close | as the one that is not a tune note this chord holds; if both or neither are, the lower (**A11**). |

A bend that goes down past C (C to B) is an octave lower, and one that goes up past B an octave higher, so a bend is
always the small step it looks like.

On today's table (**measured** with every tie sent down,
[the idea](../ideas/world-melody.md#what-was-measured-2026-11-27)): every bend of the eight commonest notes is one or
two semitones; a tune of them plays as written on 67 % of note-and-chord pairs under the weights; the direction
between two tune notes never flips, and on 12.5 % of pairs two notes become one. The tie rule above is there to bring
that last number down.

The result is an ordinary array of slot indices for that chord: Crawford's "replace the index for that note for the
length of the chord", done for every note on every chord. It is worked out from the chord's eight names, so nothing
here reads how many measures a chord holds.

### 1.8 A singer's version

> Changed after the first listen, 2026-11-28: see §1.18, which is what is built.

"The singer gives the tune its voice and its register, and nothing else."

- **The register.** The tune sits in the middle octave of the singer's `octaveRange`, `floor((min + max) / 2)`
  (**A12**). A bend's octave shift is taken when it stays inside the range, and dropped when it does not. A seeded
  robot has three octaves, so its middle one has room both ways.
- **The slow singer.** With the singer's floor *f* (`developmentFloor` of its attack, as the journey reads it), over
  the tune's notes in order (**A13**):
  1. A note at least *f* sixteenths long is kept.
  2. Any other note is tied into the kept note before it: it is left out, and that note sounds on to its end.
  3. A note with no kept note before it is left out.
  4. If no note of the tune is *f* long, its longest note (the earliest of equals) is kept as if it were.

  A robot with a floor of 1 sings every note. A tied note can be longer than a bar.
- **As written.** A tune note carries no rest, no mark, no motif accent and no journey level, so `stepNotes` plays
  it at its written length and at the velocity any unaccented note has. The singer's Dynamics and the fleet's
  Humanize apply, as to every note a robot plays (**A22**).
- **A hanging note rings** (Crawford, 2026-11-27). A note that crosses the middle bar line is not cut there, whether
  or not a chord changes on it. It sounds on the pitch it was struck on until its length ends or the singer's next
  note takes the voice.

### 1.9 Spans: where a presentation holds

"A presentation holds for one trip of the fleet's journey and changes only on a trip's first measure."

- **A trip** is read from the fleet's journey by a new export, `journeyTripAt(key, measure)`: the trip's count from 0
  and the measures it runs over, counted on the journey's shares and never one robot's lagging read.
- **A short trip joins the one before.** A trip of `TUNE_SHORT_TRIP_MEASURES` (4) measures or fewer starts nothing
  (**A14**; one trip in seven is that short, **measured**).
- **A span** is a trip that is not short, with every short trip after it. Span 0 starts at measure 0 whatever its
  first trip's length. A span starts on the first measure at or after its trip's start on which a chord begins
  (`nextChordStart`, a new export of `harmonySystem.ts`), so a trip that opens with a drop hands over a bar later, on
  the chord change the drop lands on (**A14**). It ends where the next span starts.

### 1.10 Which spans carry the tune

> Changed after the first listen, 2026-11-28: see §1.18, which is what is built.

- **Span 0 never does,** so a world opens on its texture (**A14**).
- **Every later span** carries it when its roll, `` alea(`${worldKey}:tune:span:${index}`) ``, is under the dial's
  share. The dial is 0 to 100 % of spans (§1.15). Raising it only adds spans, and 0 is off (**A15**).
- **No history.** A change to the dial re-reads every span as if the new value had always held, as the journey's
  settings do.

### 1.11 The statement cycle

"In a trip that carries the tune, one robot sings it on every other chord and plays its own melody on the chords
between" (Crawford: "correct for now").

A carrying span is cut into **cycles** of `2 × TUNE_BARS` (4) measures from its first measure: the tune's two bars,
then two bars of the lead's own melody (**A16**). The bar that plays is counted on this cycle, never from a chord's
first measure. With two-measure chords and a span that starts on a chord, a cycle is two chords: the tune over the
first, the lead's own melody over the second.

A statement that would not finish before the span ends is not started: those measures are the lead's own melody.

### 1.12 Who sings

> Changed after the first listen, 2026-11-28: see §1.18, which is what is built.

"The singer is a freelancer. A company robot sings only when no freelancer is out. Where there is a choice, a
different freelancer has the tune each trip."

- **The order.** Each robot has a place, a draw from `` alea(`${worldKey}:tune:order:${robot.id}`) ``. The
  freelancers (no `companyId`) come first in the order of their draws, then the company robots in theirs. Each list
  is turned by the number of carrying spans before this one, so the next carrying span starts on the next robot
  (**A17**). The roster is read when the lead is chosen, so a robot moved into or out of a company changes lists from
  the next cycle.
- **Eligible.** A robot can sing when the store holds it, it is not on the Click Track, `mayRobotTrigger` passes it,
  no station fade is recorded for it, and its `exitsAtMeasure` is not one of the statement's two measures
  (**A18**). So a muted robot, a robot in its station, a robot outside a phone's four voices and a robot not soloed
  under a Solo are passed over, and a robot is not handed a statement it would fade out of.
- **The lead** is the first eligible robot in the order, read when a cycle's first measure is first asked for and
  kept for the cycle's four measures (**A19**). If it can no longer trigger, the first eligible robot in the order
  takes over from that measure. With nobody eligible there is no lead and no tune until a later measure finds one.

### 1.13 The engine plays it

- **The read.** `stepNotes` asks once a step for the measure's lead: the robot, which bar of the tune it is on (or
  none, on the cycle's other two bars), and whether this is a statement in the clear (§1.14). The engine keeps the
  answer for each cycle it has read, so the trigger, the early announcement and the dip agree by construction.
- **The switch.** `entriesForStep` is handed the lead. For the lead on a tune bar, `entriesOnStep` gives the tune's
  entries for that bar, this measure's chord and this singer in place of the robot's own. Every other robot, and the
  lead on its own bars, gets exactly what it gets today.
- **Kept, not rebuilt.** The tune is worked out once per world key; its slots once per chord; a singer's entries by
  step once per bar, chord, floor and octave range, a few kept per robot as the developed melodies are.
- **Off costs nothing.** With the dial at 0, or in a span with no tune, the engine makes the reads it makes today
  and one span lookup a measure.

### 1.14 The dip, and the statement in the clear

"The others stay turned down for the whole trip."

- **The dip.** While a measure has a lead, every other robot's bus target is multiplied by `TUNE_DIP_GAIN`
  (`TUNE_DIP_DB`, −4): a new factor in `busGainTarget`. It holds on the lead's own bars as on the tune's.
- **In the clear.** "The tune is stated in the clear when it comes back." In the first cycle of a carrying span that
  follows a span without the tune, the others sit at `TUNE_CLEAR_GAIN` (`TUNE_CLEAR_DB`, −12) for the tune's two
  bars, then at the dip (**A21**).
- **With a Highlight on,** a robot subject to both takes the deeper of the two dips, not their product (**A20**).
- **The writes.** On a measure's first step the melody tick compares the measure's lead and level with the last it
  set. On a change, every reserved voice ramps to its new target over `TUNE_DIP_RAMP_SECONDS` (0.5) from the tick's
  own time (`rampOver`). A robot under a station fade is left alone, as in `writeBusGain`. No change, no write
  (**A20**).
- **A voice built later** starts at the right level, because `reserveVoice` reads `busGainTarget`.
- **`killAll` clears it,** with the kept leads, so a replaced world starts with no dip.

### 1.15 The dial

One fleet setting, `tuneAmount`: a whole number from 0 to 100, the share of spans that carry the tune, with 0 as off
(**A23**). It is a pacing setting of the world, **drawn again with each world's name, as the tempo is** (Crawford,
2026-11-27: "the dial should start again in each world"; "don't mimic humanize"). Humanize is seeded once a session
behind a sentinel and carried from world to world; the dial does not take that path. Where a model is needed it is
the tempo's (**code**):

| What | The tempo today | The dial |
|---|---|---|
| The field and its setter | `bpm` and `setBPM` in `src/stores/audioStore.ts`: written, then pushed to the engine | `tuneAmount`, `setTuneAmount`: truncated to a whole number, clamped to 0–100, a NaN read as 0, written, then pushed to the engine. 0 until the first draw, as `bpm` is 60. No sentinel. |
| The engine's copy | `AudioEngine.setBPM` | `AudioEngine.setTuneAmount`: module state, never read from a store on the tick, kept through `killAll`. |
| The seed | `generateAttenuationStyleBpm` in `src/utils/bpmSeed.ts`: an even draw (`getUniformSeededVal`) on the world's name, at `'globalAudio.bpm'`, into `getBand('bpm')` | `generateTuneAmount` in `src/utils/globalAudioSeed.ts`, at `'globalAudio.tuneAmount'`, into `getBand('tuneAmount')`, quantized to the slider's step. |
| When it is drawn | `regenerateBpmFromSeed`: at page load and on every change of the world's name (the style-sync in `audioStore.ts`), and where a theme riding on a plot move reseeds the global half (`regenerateGlobalHalfFromSeed` in `src/systems/worldTransition.ts`). A plot move alone leaves it. | `regenerateTuneAmountFromSeed`, called beside it in both places. A new name starts the dial again, a hand-set value included. A plot move under the same name leaves it, as it leaves the tempo (the plan's Open Question 8). |
| A theme change | `GlobalHalfMoves.bpm`, `deriveGlobalHalfMoves` and `applyGlobalHalfMoves` in `audioStore.ts` | A `tuneAmount` beside `bpm`: drawn again when the new theme's band moves the draw. |
| The band | `'bpm'`, a key of its own in `src/data/bands/bandKeys.ts`; `bpm: { min: 40, max: 100 }` in `src/data/bands/classic.ts` | `'tuneAmount'` joins `WORLD_RANGE_KEYS`; Classic's is `{ min: 70, max: 100 }` (Q1, set at Gate A). No theme or aspect column names it. |
| The control | `BPM_SCHEMA` in `src/data/audioRigConfig.ts`; `PacingPanel` in `src/components/panels/screen/screens/FleetParamsScreen.tsx`, box `fleetParams.pacing.p1` | `TUNE_AMOUNT_SCHEMA`: a horizontal `SliderLinear`, 0 to 100 by 1, id `audioRig.tuneAmount`. A third row of that box, under Tempo and Humanize (Q3). |
| The words | `'fleet.pacing.tempo'` in `src/content/copy/fleet.ts`, and a line in the `'fleet.pacing'` and `'fleet.world'` intros | `'fleet.pacing.tuneAmount'`: "Melody", a unit of " %", one line of help, and a line in each intro. Stand-in, marked for backlog 62's pass (Q1). |
| A save | `SessionPayload.bpm` in `src/types/session.ts`; `buildSessionPayload` and `applySessionPayload` in `src/utils/sessionDiff.ts` | `tuneAmount?`: the live value written every time and restored through the setter, after the world change. A value that is not a finite number is ignored. A save without it leaves the dial as the world change left it. |
| A link | `bpm` in `WorldSeedBaseline`, `WorldDiff` and `PACING_KEYS` in `src/utils/seedBaseline.ts`; `b` in `src/utils/worldDiffCodec.ts` | `tuneAmount` in all three, and the short key `ta`, on the link only when the value differs from the name's seed. |

A world's settings are seeded from its name and its robots from its coordinates (`seedBaseline.ts`: "the plot seeds
nothing world-level"). So the dial is drawn on the name, and the tune on the coordinates.

Nothing else is on screen (Crawford, 2026-11-27).

### 1.16 The listening switch

For Gate B, two query parameters, parsed in `src/utils/debugParams.ts` beside `?notes=` and read under `DEV_TUNING`
only (**A24**, Q5):

- `?tune=always`: every span carries the tune, span 0 included.
- `?lead=<n>`: the robot at place *n* of the roster, 1 to 12, is first in the order.

Neither is stored, saved or linked. No control and no content string.

### 1.17 What does not change

`Robot.melody`, the home melodies and their generator; the journey and how it is drawn; the lifecycle and the shift
plan; the chord table; the note cloud, which draws the tune because it draws what the robot plays; Solo, Mute and
Highlight; the Audio Load budget's admission. The engine reads a robot's `exitsAtMeasure` and writes nothing to the
lifecycle. No audio node is added.

### 1.18 After the first listen (2026-11-28)

Crawford listened and said two things: the wait for the tune was too long, and the tune was boring. Six rules changed
that day. Where this section and a section above disagree, this section is what is built.

**The wait** (replaces parts of §1.8, §1.10, §1.12 and §1.14; A13, A14, A17, A21).

- **A world opens on its tune.** Span 0 carries the tune at every dial above 0. Later spans still roll against the
  dial, so the dial is the share of *later* spans that carry it, and 100 is every span. Span 0's first statement is
  in the clear: it follows no carrying span.
- ~~**The lead sings every note.**~~ ~~**The quickest attack leads.**~~ Both turned back at Gate B (2026-11-29,
  below): the order picks the lead again, and a slow lead ties away at its own floor.

**Gate B (2026-11-29)** (replaces the two rules struck through above; §1.8, §1.12 and A13, A17 stand as first
written). Crawford: "Let slow robots lead too", then, asked how, "Order, ties away".

- **The order picks the lead.** The lead is the first robot of the order (§1.12) that can sing, however slow its
  attack. `?lead=<n>` keeps its place when that robot can sing. A lead is still chosen once a cycle and kept (A19).
- **A lead sings at its own floor.** The registry asks `singersTune` for the lead's floor as the journey reads it
  (`robotJourney`: `developmentFloor` of its stored attack, at the top of the bpm band), so a slow lead ties away the
  short notes its attack cannot reach (§1.8, A13). The kept tune is keyed by the floor too, so an attack edit works
  it out again.
- **Later (his, not built):** variations of the two-bars-on, two-bars-off cycle come next, and slow robots may then
  sing only in some of them.

**The tune** (replaces §1.6's "Bar 1" and "Bar 2 echoes bar 1"; A7 in part, A9, A10). The rhythm rules (§1.3 to
§1.5) are as they were.

- **The ladder.** `commonLadder()` lists the places of the commonest notes from the lowest note to the highest:
  today C, D, F, G, Ab, A, Bb, B. A rung holds a place, never a letter.
- **A line.** The tune's first note is a weighted draw (`NOTE_INDEX_WEIGHTS`). Every other note of its own moves from
  the note before it: a step of 1 or 2 rungs, or on a roll under `TUNE_LEAP_ODDS` (0.2) a leap of 3 or 4
  (`TUNE_STEP_RUNGS`, `TUNE_LEAP_RUNGS`). The rung is a weighted draw among those in reach. A note never repeats the
  note before it, so A9's redraw is gone.
- **Bar 2 answers bar 1.** Its first `round(Pitch Repeat × (its notes − 1))` notes take the places of bar 1's first
  notes, in order, and no more than bar 1 has. Every later note is its own and moves from the note before it. So bar
  2's last note is always its own. Pitch Repeat keeps its range (20 to 100 %) and its draw; there is no per-note roll.
- **A shape.** `TUNE_LINE_TRIES` (8) lines are drawn. Each is ended on the commonest note (its last note moved to
  place 0, for a tune of two notes or more), and the first that has the shape is kept:
  `TUNE_MIN_PITCHES` (4) different pitches or more, or as many as the tune has notes of its own if fewer; one highest
  note among its own notes; and an ending that is a step or a leap. With no such line, the one with the most
  different pitches is kept, the earliest of equals. Every try's draws are taken whichever is kept.

**Measured** over the 121 sim worlds, before and after: tunes with four pitches or more, 48 and 101; tunes of one or
two pitches, 28 and 1; notes that repeat the note before, a median of 13 % and 0. In the Kryndara listening world
(0:-40), read headless for 200 s with no switch: before, 4 of 41 tune bars were sung whole under `?tune=always`;
after, every tune bar is whole and the first statement starts at measure 0.

**Not re-measured.** The Gate A tables in the plan's Results (Tasks 16 and 17) were made under the first rules. The
shares, the long and short notes, and the spans are as they were; the note rows, the slow singers' rows and the
presence numbers are not.

---

## 2. Target File Structure

```text
src/engine/
├── harmonySystem.ts                # + commonNotes() (§1.6), noteOnChord() (§1.7), nextChordStart() (§1.9)
├── harmonySystem.test.ts
├── melodyJourney.ts                # + journeyTripAt(key, measure) (§1.9). Reads the memo the shares keep.
├── melodyJourney.test.ts
├── melodyGenerator.ts              # NOTE_INDEX_WEIGHTS exported, unchanged
├── worldTune.ts                    # NEW, pure: the shares, the rhythm and the notes from a world key (§1.3–§1.6);
│                                   #   the tune on a chord (§1.7); a singer's version as events by bar (§1.8)
├── worldTune.test.ts               # NEW
├── worldTune.worlds.test.ts        # NEW: the 121 sim worlds' tunes held to §5.1's invariants
├── tunePresentation.ts             # NEW, pure: spans, which carry, the cycle, the order (§1.9–§1.12)
├── tunePresentation.test.ts        # NEW
├── audioEngine/melodyRegistry.ts   # entriesForStep takes the measure's lead; the lead's tune entries (§1.13)
├── audioEngine/melodyRegistry.test.ts  # NEW (the plan's): the switch, tested before the engine reads it
├── AudioEngine.ts                  # the lead for a measure and its memo, setTuneAmount, the dip in busGainTarget,
│                                   #   the write on a measure's first step, killAll (§1.12–§1.14)
└── AudioEngine.test.ts
src/engine/audioEngine/headroom.ts  # TUNE_DIP_DB, TUNE_CLEAR_DB and their gains, beside HIGHLIGHT_DIP_DB
src/types/Robot.ts                  # MelodyEvent.sixteenths' comment: the tune writes it too, and past 16
src/constants/index.ts              # §4's other constants

# The dial (§1.15), each with the test file it already has
src/stores/audioStore.ts            # tuneAmount, setTuneAmount, regenerateTuneAmountFromSeed, the style-sync's call,
                                    #   GlobalHalfMoves
src/systems/worldTransition.ts      # regenerateGlobalHalfFromSeed draws the dial where it draws the tempo
src/utils/globalAudioSeed.ts        # generateTuneAmount
src/data/bands/bandKeys.ts          # 'tuneAmount' joins WORLD_RANGE_KEYS
src/data/bands/classic.ts           # Classic's band
src/data/audioRigConfig.ts          # TUNE_AMOUNT_SCHEMA
src/content/copy/fleet.ts           # 'fleet.pacing.tuneAmount' and the two intros
src/components/panels/screen/screens/FleetParamsScreen.tsx   # the third row of Pacing's first box
src/types/session.ts                # SessionPayload.tuneAmount
src/utils/sessionDiff.ts            # buildSessionPayload, applySessionPayload
src/utils/seedBaseline.ts           # the baseline, the diff, PACING_KEYS
src/utils/worldDiffCodec.ts         # the short key 'ta'
src/testUtils/worldLinkFixtures.ts  # the two shared payloads carry the dial
src/utils/debugParams.ts            # the listening switch (§1.16)

docs/MELODY_SYSTEM.md               # a section for the tune; the registry's switch
docs/HARMONY_SYSTEM.md              # the three new exports (and stepInPalette, which its API section omits today)
docs/AUDIO_SYSTEM.md                # the note resolution pipeline's read; busGainTarget's fourth factor; the third
                                    #   world key in the band table
docs/SESSION_STORAGE.md             # the dial in a save and on the link
docs/PROCEDURAL_GENERATION.md       # the ':tune:' streams and the dial's dataId
CLAUDE.md                           # the Melody Logic line and the MELODY_SYSTEM.md line (ask first, §7.2 Q6)
docs/todo/roadmap.md                # entry 95
docs/specs/WORLD_MELODY.md          # an "As built" section
docs/tasks/WORLD_MELODY.md          # the plan, from TASK_TEMPLATE.md, once this is approved
```

`melodyDevelopment.ts`, `regenerateMelody.ts`, `spawnSystem.ts`, `robotSystems.ts`, `shiftPlan.ts`, `workLoop.ts`,
`audioBudgetSystem.ts`, `robotAudibility.ts` and the note cloud are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each (Crawford's TDD rule). A task with no
  behaviour (docs, copy, a comment) gets no test and names its proof.
- `worldTune.ts` and `tunePresentation.ts` are pure: no store, no clock, no Tone, no GSAP. So are the new exports of
  `harmonySystem.ts` and `melodyJourney.ts`.
- The tune is index data from end to end: a place in `commonNotes()` as kept, a slot index as played. No note name
  is stored on a tune note, an event, a robot or a save.
- Every draw is seeded from the world's key through `alea`, with a fixed number of draws per decision, taken whether
  used or not.
- Everything musical is counted in measures and read from the tick's own position. The tune's notes go through
  `stepNotes` and `scheduleNote`, with `MIN_LEAD`, like every other note.
- The dial's label and help live in `src/content/`.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any change to how a journey or a home melody is drawn, or to the chord table.
- Any new control, readout or content string beyond the dial.
- A field on the robot, or anything saved or linked, beyond the dial.
- The wording of CLAUDE.md's Melody Logic guardrail and reference lines.
- A new dependency.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this timing.
- A Tone node, a synth or a timeline for the tune. It is sung by the voices that exist.
- A running count of who has sung, or any state that a jump to a measure could not rebuild from the measure.
- A write to `audioMode`, to a robot's settings or to the lifecycle from the tune.
- An assumption that a chord holds two measures, outside `harmonySystem.ts`.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc (pre-v1 rule).

---

## 4. Code Style & Architecture Conventions

The tune as it is kept, in `src/engine/worldTune.ts` (names provisional; the plan pins them):

```typescript
/** One note of a world's tune (spec §1.3–§1.6). Index data: `common` is a place in the chord table's commonest
 *  notes, never a letter (the Melody Logic guardrail). */
export interface TuneNote {
  /** The sixteenth it starts on, counted from the tune's first as 0. */
  start: number;
  /** Its length in sixteenths: 1 to 4 a short note, 5 to 16 a long one. */
  sixteenths: number;
  /** Its place in commonNotes(), 0 (the commonest) to 7. */
  common: number;
}

/** A world's tune and the draws it came from (spec §1.3). */
export interface WorldTune {
  notes: readonly TuneNote[];
  /** The three shares in sixteenths as aimed for; they sum to 16 × TUNE_BARS. */
  shares: { long: number; short: number; rest: number };
  syncopation: number; // 0 to 1
  pitchRepeat: number; // 0.2 to 1
}

/** A world's tune (spec §1.3–§1.6): a pure function of the key and the chord table, memoised per key. */
export function worldTune(worldKey: string): WorldTune;

/** What a singer brings to the tune (spec §1.8). */
export interface TuneSinger {
  floor: number;
  octaveRange: readonly [number, number];
}

/** The tune as `singer` plays it on `palette`, one array of events a bar (spec §1.7, §1.8). Each event is an
 *  ordinary MelodyEvent: a slot index, an octave, a start step and a length in sixteenths. */
export function singersTune(tune: WorldTune, palette: readonly string[], singer: TuneSinger): MelodyEvent[][];
```

The streams, each its own `alea` so a change to one rule does not reshuffle the others:

| Stream | Draws |
|---|---|
| `` `${worldKey}:tune:shares` `` | which leads, the leader's share, the second share, syncopation |
| `` `${worldKey}:tune:rhythm` `` | the long split, the long order, the long places; the short split, which are off the beat, each short place |
| `` `${worldKey}:tune:notes` `` | Pitch Repeat; then two draws a note in order (the roll and the pick), with bar 1's redraw after its last note, each taken whether used or not |
| `` `${worldKey}:tune:span:${index}` `` | whether span `index` carries the tune |
| `` `${worldKey}:tune:order:${robot.id}` `` | a robot's place in the order |

The presentation, in `src/engine/tunePresentation.ts`:

```typescript
/** A span of the fleet's journey (spec §1.9): its count from 0 and the measures it runs over, [start, end). */
export interface TuneSpan {
  index: number;
  start: number;
  end: number;
}

/** Where a measure sits in the tune's presentation (spec §1.10, §1.11). */
export interface TunePlace {
  span: TuneSpan;
  /** How many carrying spans came before this one: what turns the order (spec §1.12). */
  carried: number;
  /** The first measure of this measure's cycle. */
  cycleStart: number;
  /** The bar of the tune this measure plays, or null on the cycle's other bars. */
  bar: number | null;
  /** A statement in the clear (spec §1.14). */
  clear: boolean;
}

/** The measure's place, or null when its span has no tune. `amount` is the dial, 0 to 100. Pure. */
export function tunePlaceAt(worldKey: string, amount: number, measure: number): TunePlace | null;

/** Who may be asked to sing, first to last (spec §1.12). Pure. */
export function tuneOrder(worldKey: string, roster: readonly Pick<Robot, 'id' | 'companyId'>[], carried: number): string[];
```

What the registry is handed, and the two reads the other modules gain:

```typescript
/** The robot singing in a measure (spec §1.12, §1.13). */
export interface TuneLead {
  robotId: string;
  bar: number | null;
  clear: boolean;
}

// melodyJourney.ts
export interface JourneyTrip { index: number; start: number; end: number }
export function journeyTripAt(key: string, measure: number): JourneyTrip;

// harmonySystem.ts
export function commonNotes(): string[];
export function noteOnChord(palette: readonly string[], name: string, inUse?: ReadonlySet<string>): { noteIndex: number; octaveShift: -1 | 0 | 1 };
export function nextChordStart(measure: number): number;
```

The constants, beside the journey's in `src/constants/index.ts`, every value a first cut:

```typescript
export const TUNE_BARS = 2;                    // Crawford, 2026-11-27: "for now let's go with two bars"
export const TUNE_LONG_MIN_SIXTEENTHS = 5;     // longer than a quarter
export const TUNE_NOTE_MAX_SIXTEENTHS = 16;
export const TUNE_LEAD_ODDS_LONG = 0.5;        // Crawford's draft
export const TUNE_LEAD_ODDS_SHORT = 0.3;       // rests lead on the rest, 0.2
export const TUNE_LEAD_SHARE_MIN = 0.5;        // long or short notes leading
export const TUNE_LEAD_SHARE_MAX = 0.7;
export const TUNE_REST_LEAD_SHARE_MIN = 0.4;
export const TUNE_REST_LEAD_SHARE_MAX = 0.6;
export const TUNE_SECOND_SHARE_MIN = 0.15;     // of what is left
export const TUNE_SECOND_SHARE_MAX = 0.25;
export const TUNE_PITCH_REPEAT_MIN = 0.2;      // Crawford's draft
export const TUNE_PITCH_REPEAT_MAX = 1;
export const TUNE_SHORT_TRIP_MEASURES = 4;
export const TUNE_AMOUNT_MIN = 0;
export const TUNE_AMOUNT_MAX = 100;
```

And the mix, beside `HIGHLIGHT_DIP_DB` in `src/engine/audioEngine/headroom.ts`, with the ramp's length beside
`HIGHLIGHT_RAMP_SECONDS` in `AudioEngine.ts`:

```typescript
export const TUNE_DIP_DB = -4;
export const TUNE_DIP_GAIN = 10 ** (TUNE_DIP_DB / 20);
export const TUNE_CLEAR_DB = -12;
export const TUNE_CLEAR_GAIN = 10 ** (TUNE_CLEAR_DB / 20);

const TUNE_DIP_RAMP_SECONDS = 0.5; // AudioEngine.ts
```

- Names follow the neighbours': `worldTune.ts` and `tunePresentation.ts` beside `melodyJourney.ts` and
  `melodyDevelopment.ts`, pure with their own test files; `journeyTripAt` beside `journeyAt`; `TUNE_*` beside
  `JOURNEY_*`; the dial's draw beside the tempo's (§1.15).
- "Tune" in code, never "melody": a robot's melody is its own.
- The generator is built from pure steps that take their numbers and a `rand` as arguments (the shares, the long
  notes, the short notes, the notes). `worldTune` only makes the streams and calls them, so a test can hand a step a
  syncopation of 0 or 1 without hunting for a world that draws it.
- Memos follow the journey's: keyed on what the value depends on, drawn as far as asked, never handed out.
- The engine's new state (the dial's value, the kept leads, the dip last set) is module state in `AudioEngine.ts`,
  pushed in or worked out on the tick, never read from a store on the tick beyond `stepNotes`' one read.
- Each new function's doc comment names the spec section it implements.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`harmonySystem.test.ts`** — `commonNotes` gives today's eight in order, and the tie rules on a table written for
the test; `noteOnChord` gives the first slot that holds a held note, the closer of two for a lacking one, the one not
in use on a tie and the lower when that does not decide, and an octave shift across C and across B only;
`nextChordStart` gives a chord's own first measure and the next chord's for a measure inside one. Mutants: the tie
sent up; the shift dropped; the rank by slots first.

**`melodyJourney.test.ts`** — `journeyTripAt` gives one trip for every measure inside it and the next from its end;
the trips cover the measures with no gap; a trip that opens with a drop starts on an odd measure; a robot that has
crossed reads the same count from `journeyAt`; the same key gives the same trips whichever measure is asked first.
Mutants: a robot's lagging trip; the end read from the first pair.

**`worldTune.test.ts`** — the shares: each leader at its odds over many keys, each share inside its range, the three
summing to 32; the long notes: their sixteenths equal the long share, the most different lengths the share allows,
none overlapping, none past the end of bar 2, every start on a beat at syncopation 0 and none at 1; the short notes:
never more sixteenths than the short share, lengths 1 to 4, the same two syncopation ends where a start of that kind
exists; the notes: commoner places drawn more often over many keys, bar 2 equal to bar 1's places at Pitch Repeat 1,
bar 1 never all one place with two notes or more; the same key gives the same tune, and the three streams are
independent (a forced syncopation moves no note's place in the list). `singersTune`: a held note on its first slot; a
bent one on the closest; the octave shift taken inside the range and dropped outside; the middle octave; each of the
slow singer's four rules; a floor of 1 changing nothing; no event with a rest, a mark or a pitch step. Mutants: the
second share taken as points; the long notes placed before the lengths are split; the echo by step in place of
order; the tie rule's third case dropped; rule 4 dropped.

**`worldTune.worlds.test.ts`** — the 121 sim worlds' tunes: no overlap, nothing outside the two bars, the long share
met exactly, at least one note, and every event's slot between 0 and 7 on each of the twelve chords.

**`tunePresentation.test.ts`** — spans: a short trip joins the span before, span 0 starts at 0, a span starts on a
chord's first measure, the spans cover the measures with no gap; carrying: never span 0, none at 0, every later span
at 100, and a span carried at 30 still carried at 60; the cycle: bars 0 and 1 then two nulls, from the span's start,
and no statement that would run past the span's end; in the clear: the first cycle of a carrying span after one that
did not carry, and no other; the order: freelancers before company robots, the same order for the same world, turned
by one for the next carrying span, and a robot's place unchanged when another robot changes lists. Mutants: the roll
compared the wrong way; the turn by span index; the short-trip rule off by one.

**`audioEngine/melodyRegistry.test.ts`** (new; the plan's) — handed no lead, or a lead off the tune's bars, every
robot's entries are today's; the lead on a tune bar gets the tune's entries for that bar, chord and singer, with no
accent and no level; a Click Track robot or one the store does not hold plays what is registered; the kept entries
are rebuilt only when the bar, the chord, the floor, the octave range or the world key changes.

**`AudioEngine.test.ts`** — the lead: the first eligible robot in the order, a muted one, a docked one, one outside
the sounding set, one on the Click Track and one whose exit turn is in the statement each passed over, kept for the
cycle, replaced when it can no longer trigger, none when nobody is eligible; `stepNotes`: the lead's tune notes on the
tune's bars and its own on the others, every other robot's notes as with the dial at 0, a tune note with no accent
and no level, and the same notes from the trigger's read and an earlier read of the same step; the dip: the lead's
bus at its Volume and the others at the dip, at the clear level in a clear statement, the deeper of the two under a
Highlight, a robot under a station fade untouched, one ramp a change from the tick's time, no write when nothing
changed, and nothing left after `killAll`; `setTuneAmount` clamped, a NaN read as 0. Mutants: the dip on the lead;
the dips multiplied; the write on every step; the memo keyed on the measure alone.

**The dial**, in the test files these modules already have:

- `src/stores/audioStore.test.ts`: drawn as a whole number inside its band on module load and pushed to the engine
  once; the clamp table; a NaN read as 0. The `AudioEngine` mocks there and in `audioStore.tempoSync.test.ts` gain
  `setTuneAmount`.
- `src/systems/worldTransition.test.ts`, beside the tempo's cases: a change of the world's name draws the dial again
  and pushes it, a hand-set value replaced; a plot move under the same name leaves it; a theme riding on a plot move
  draws it again.
- `src/utils/globalAudioSeed.test.ts`: `generateTuneAmount` inside its band, whole, filling the band over many names,
  the same for the same name, drawn on its own dataId.
- `src/data/audioRigConfig.test.ts`: the schema's range, step, id and labels.
- `src/components/panels/screen/screens/FleetParamsScreen.test.tsx`: Pacing's first box holds Tempo, Humanize and the
  dial, a row each; an edit calls `setTuneAmount` once and no other setter.
- `src/utils/sessionDiff.test.ts`: a save captures it, a load restores it through the setter, and a save without it,
  or with a value that is not a finite number, leaves the dial as the world change left it.
- `src/utils/seedBaseline.test.ts` and `src/utils/worldDiffCodec.test.ts`: compared on its own against the seed;
  `ta` on the wire when it differs and absent when it does not; a `ta` that is not a number fails the shape check.
- `src/data/bands/resolveBands.test.ts`: the new world key. Its pinned count of world keys goes from 2 to 3 and its
  slider-range table gains the key, in the commit that adds the key.
- `src/systems/aspectDeal.widened.test.ts`: a theme whose band moves the draw writes the dial through its setter.
- The two query parameters' parsers, beside `parseNotesParam`'s tests.

Mutants: the setter not pushing; the draw skipped on a later name change; `ta` written when equal to the seed.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

Over the 121-coordinate grid, written into the plan's Results:

- **The tunes.** For each world: which share leads, the shares aimed for and met, the notes in the tune, the long
  lengths, the syncopation aimed for and met. Across the worlds: how many tunes share a rhythm, how many share their
  notes, how many are the same tune.
- **On the chords.** How much of each tune plays as written across the twelve chords, and the largest bend.
- **The singers.** For each world, how many of its twelve robots sing the tune whole, and what its slowest robot's
  version keeps.
- **Presence.** With the dial at 30, 50, 70 and 100: the share of measures a statement sounds in, the wait for the
  first entry in measures and in seconds at 60 BPM, and the longest passage without the tune, over 2,000 measures.
- **Casting.** From the shift sim at 60 BPM: the share of statements with a freelancer out, with only a company
  robot out, and with nobody the order can use. The sim counts docking only, so it stands for the Full tier (**A25**).
- **Cost.** `entriesForStep`'s time per step with twelve robots, with the dial at 0 and at 100, beside the 13.5 µs
  measured for roadmap 93.

### 5.4 Gates (stop)

- **Gate A, the numbers.** After the pure modules and §5.3's runs, before the engine is wired. Crawford reads the
  tables and keeps or moves §4's constants and §7.1's rules. Nothing is heard yet.
- **Gate B, his ear.** On the wired build, with the listening switch, on desktop and on a phone, in at least three
  worlds: one led by long notes, one by short notes, one by rests. He judges: is it heard as the tune; would he know
  it again; the bends on the Db and B chords; a slow singer's version; the dip's depth and its ramp; the statement in
  the clear; the cycle of tune and own melody; how much of it there is at the seeded dial. What he moves is recorded
  in "As built".

### 5.5 Success criteria

First cuts; Gate A may move any of them.

- A world's tune is the same on every load, and a world's presentation the same at the same measure with the same
  robots out (tests).
- Every note the tune sounds is a note of its measure's chord: every event's slot is 0 to 7 on every chord (a test).
- The long share is met exactly in every grid world; no tune has overlapping notes or a note past bar 2 (a test).
- At most one robot is on the tune in any measure, and no other robot's notes differ from the dial at 0 (tests).
- With the dial at 0 the engine's notes are today's, step for step (a test).
- The trigger and the early announcement give the same notes for a step (a test).
- The bus targets are as §1.14 says, written once a change, cleared by `killAll` (tests).
- The dial is drawn with each world's name, saved, loaded and linked (tests).
- `entriesForStep` costs no more than 2 µs a step over today's with the dial at 100.
- Gate A's tables are in the plan's Results; Gate B passed, its answers recorded; the docs of §2 updated.

---

## 6. Git & Workflow Context

- The idea, the intent and this spec are on `docs/world-melody-idea`, from `main`. Crawford opens and merges the PR.
- The build branch is `feature/world-melody`, from `main` once those docs are on it.
- The plan is [docs/tasks/WORLD_MELODY.md](../tasks/WORLD_MELODY.md), written 2026-11-27 from
  `docs/tasks/TASK_TEMPLATE.md` on his approval: the harmony and journey reads; the shares and the rhythm; the notes;
  the tune on a chord and a singer's version; spans, carrying, the cycle and the order; §5.3's runs and Gate A; the
  registry and the lead; the dip; the dial; the listening switch and Gate B; the docs. §5.3's cost row is run after
  the registry's switch exists, not at Gate A.
- One commit per task, message in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (what this spec filled in; each is Claude's, not Crawford's)

- **A1. "Of the remaining percentage" is a share of what is left.** Read as points, 88 % of short-led worlds fit no
  long note in a bar. Put to him on 2026-11-27 and not objected to.
- **A2. The shares are aims.** They are rounded to sixteenths by largest remainder; the long share is met exactly,
  the short share can fall short, and rests take the difference. His draft: "round them as necessary".
- **A3. A long note is 5 to 16 sixteenths, and every note is written inside the two bars.** A note may cross the
  middle bar line. The intent allowed the last note to run past bar 2 into the next chord; this spec writes none that
  does, so the shares of the two bars are exact, and a slow singer's tie ends where its last tied note ended. If he
  wants that overhang, it is a change to §1.4's third rule.
- **A4. "As many different long notes as possible" is the split into the most different lengths,** a drawn pick
  among such splits, placed by a drawn pick among the placements that meet the syncopation count.
- **A5. The syncopation count is rounded per kind:** `round(syncopation × count)` for the long notes, and again for
  the short ones.
- **A6. The short notes:** all four lengths for each whole 10 sixteenths, the most different lengths for what is
  left, placed longest first, shortened when they fit nowhere. His draft says only that the long notes' rules apply.
- **A7. The eight commonest notes under `NOTE_INDEX_WEIGHTS`.** Shown to him in the restate; it drops the draft's
  "Note variance should be set to the max".
- **A8. The ranking** counts each chord once, breaks a tie by slots and then from C upward. When chords hold
  different lengths, counting by measures is the other reading.
- **A9. Bar 1 uses two different notes at least.** Under the weights about one four-note bar in sixty would
  otherwise be one note.
- **A10. The echo is by order,** round and round, with two draws a note whether used or not.
- **A11. A tie goes to the note the tune is not using on that chord, else down;** a held note plays from the
  chord's first slot that holds it. About a third of bends are ties (**measured**).
- **A12. One octave, the singer's middle one, and no octave jumps.** His draft gave notes "the same way robots'
  regular melodies get notes", which jump octaves 15 % of the time; his later construction named letters and no
  octaves. One octave keeps the shape the same in every voice, and the middle of three has room for a bend either way.
- **A13. The slow singer's four rules.** He confirmed the outcome (it sings the tune's long notes, every robot can
  sing); the rules are the reading. Rule 4 exists because 119 robots have a floor of 7 and a tune's long notes can
  all be 5 or 6.
- **A14. Spans.** A trip of 4 measures or fewer joins the span before; a span starts on a chord's first measure, so
  a trip that opens with a drop hands over a bar later; span 0 never carries the tune. The first and last were shown
  in the restate.
- **A15. A span carries the tune on a seeded roll under the dial,** so raising the dial only adds spans.
- **A16. The cycle is the tune's bars, then as many of the lead's own,** from the span's start, and a statement
  that cannot finish is not started. "Every other chord" in his words; this wording still means something when
  chords vary.
- **A17. The order** is a draw per robot id, freelancers first, turned by the count of carrying spans before. A
  shuffle of the list would move every robot when one changes lists.
- **A18. Eligible** is "may trigger now", not on the Click Track, not under a station fade, and not leaving during
  the statement. The last reads `exitsAtMeasure`, which roadmap 94 put on the robot.
- **A19. The lead is read at a cycle's first measure and kept for the cycle.** A robot higher in the order that
  comes out mid-cycle takes the tune at the next cycle, so a statement is not split between two voices.
- **A20. The dip** is −4 dB, ramped over half a second from the bar line, set on a measure's first step by the
  melody tick, and the deeper of it and a Highlight's applies. A Volume swell on a robot mid-ramp would finish that
  robot's ramp in one tick, since each swell write ramps to the whole target (read from `rampOrSet`, not measured).
- **A21. In the clear** is −12 dB for the tune's two bars, in the first cycle of a carrying span that follows a span
  without the tune. If nobody can sing then, that span has no statement in the clear.
- **A22. Dynamics and Humanize apply to the tune.** Not asked about; they are the performer's and the fleet's.
- **A23. The dial** is a whole number from 0 to 100, the share of spans, seeded evenly from 70 to 100 on the world's
  name (Crawford at Gate A, 2026-11-28: "For now 70 - 100"; the first cut was 30 to 70), with the label "Melody"
  ("Fine for now"). **It is drawn again with each world's name, as the tempo is** (Crawford's
  answer to Q2, 2026-11-27, and "don't mimic humanize": the first draft of this line carried it from world to world,
  as Humanize and the automation settings are). A new name replaces a hand-set value; a save or a link then sets it.
  Still Claude's: a plot move under the same name leaves the dial where it is, because that is what the tempo does
  (the plan's Open Question 8).
- **A24. The listening switch** is two query parameters read only under `DEV_TUNING`, which is `import.meta.env.DEV`:
  true on the dev server and false in a built app. The intent put the switch there. The parameters beside it
  (`?debug`, `?latency=`, `?notes=`) work in any build. See Q5.
- **A25. No phone sim.** The Light tier's four voices are first come, first served in `audioBudgetSystem`, which no
  headless sim runs; Gate B on a phone stands in for it.
- **A26. The tune follows the chord table.** If the table is ever edited or seeded, the commonest notes are ranked
  again and a world's tune can change. Roadmap 90's to weigh.

### 7.2 Open questions (answered by Crawford, 2026-11-27)

His answers, in his words: "1) fine. 2) the dial should start again in each world. 3) sounds good. 4) ok. 5) ok 6)
ok. 7) no." Each question is kept as it was asked, with its answer after it.

- **Q1. The dial's seeded band and its label.** 30 to 70 % of spans and "Melody" are stand-ins. With the cycle
  halving it again, 50 % of spans is a statement in about a quarter of measures. Default: as written; Gate A's
  presence table is where he sets it. **Answer: "fine".** The default stood until Gate A (2026-11-28), where he
  read the presence table, said of 30 "that's way too sparse", and moved the band: **"For now 70 - 100".** The label
  stays "Melody". Classic's row and the plan's Task 18 carry it.
- **Q2. Does the dial start again in each world?** As first written it followed Humanize: seeded when the page
  loads, then left where it is as he moves from world to world, and set by a save or a link. The other reading draws
  it again for every world, as Tempo is. Default: as Humanize. **Answer: "the dial should start again in each
  world", and then "don't mimic humanize".** §1.15, §2, §5.1 and A23 are rewritten to it: the dial is drawn with each
  world's name, on the tempo's path.
- **Q3. Where the dial sits in Fleet Params.** Default: World > Pacing, a third row under Tempo and Humanize.
  **Answer: "sounds good".**
- **Q4. How the statement in the clear arrives.** As written, the others fall back over half a second from the bar
  line the tune starts on, so its first note sounds while they are still falling. The other reading starts the fall a
  beat early, so they are already back when it starts. Default: the bar line; Gate B hears it. **Answer: "ok".**
- **Q5. The listening switch.** Two query parameters, read only on the dev server. If he listens on a phone from a
  built app, they would have to work in any build, as `?debug` and `?notes=` do. Default: the dev server only, as the
  intent has it. **Answer: "ok".** The phone at Gate B opens the dev server over the network.
- **Q6. CLAUDE.md.** The Melody Logic guardrail says "Melodies must store note indices (0..7), never literal pitch
  strings." The tune keeps to it. Proposed for the docs task: one sentence there naming the tune's places in the
  commonest notes, and the MELODY_SYSTEM.md reference line naming the tune. Confirming, because the guardrails are
  his. **Answer: "ok".** The wording is in the plan's Task 37 and is shown to him again before that commit.
- **Q7. The cost bar.** 2 µs a step over today's is a guess at "not measurable in `perf:audio`". Is a per-step
  measurement enough, or does he want the Pixel listen before the merge, as the audio palette series had? **Answer:
  "no".** Read as: no Pixel listen before the merge, the per-step measurement is the bar. The question had two
  halves, so the reading is Claude's (the plan's Open Question 7).

---

## 8. As built (2026-11-29)

Built on `feature/world-melody`, one commit a task, Tasks 1 to 37 with Task 34a. The plan's Results hold every run,
every mutant and every check; this section is the summary. The docs describe the tune as it is now:
[MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-world-tune-roadmap-95), [HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#api),
[AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#note-resolution-pipeline), [SESSION_STORAGE.md](../SESSION_STORAGE.md) and
[PROCEDURAL_GENERATION.md](../PROCEDURAL_GENERATION.md).

### 8.1 The constants as shipped

In `src/constants/index.ts`: `TUNE_BARS = 2`; `TUNE_LEAD_ODDS_LONG = 0.5`, `TUNE_LEAD_ODDS_SHORT = 0.3`;
`TUNE_LEAD_SHARE_MIN = 0.5`, `TUNE_LEAD_SHARE_MAX = 0.7`; `TUNE_REST_LEAD_SHARE_MIN = 0.4`,
`TUNE_REST_LEAD_SHARE_MAX = 0.6`; `TUNE_SECOND_SHARE_MIN = 0.15`, `TUNE_SECOND_SHARE_MAX = 0.25`;
`TUNE_LONG_MIN_SIXTEENTHS = 5`, `TUNE_NOTE_MAX_SIXTEENTHS = 16`; `TUNE_PITCH_REPEAT_MIN = 0.2`,
`TUNE_PITCH_REPEAT_MAX = 1`; `TUNE_SHORT_TRIP_MEASURES = 4`; `TUNE_AMOUNT_MIN = 0`, `TUNE_AMOUNT_MAX = 100`. Added
after the first listen (§1.18): `TUNE_LEAP_ODDS = 0.2`, `TUNE_STEP_RUNGS = 2`, `TUNE_LEAP_RUNGS = 4`,
`TUNE_MIN_PITCHES = 4`, `TUNE_LINE_TRIES = 8`.

In `src/engine/audioEngine/headroom.ts`: `TUNE_DIP_DB = −4`, `TUNE_CLEAR_DB = −12` and their gains. In
`AudioEngine.ts`: `TUNE_DIP_RAMP_SECONDS = 0.5`, `TUNE_MEASURES_KEPT = 8`, `TUNE_CYCLES_KEPT = 3`. In
`src/data/bands/classic.ts`: `tuneAmount: { min: 70, max: 100 }`.

### 8.2 What each gate moved

- **Gate A** (read 2026-11-28, after the build had gone past it on his prompt): the dial's band, 30–70 to **70–100**
  ("For now 70 - 100"; Task 18). The label stays "Melody" ("Fine for now"). The `singersTune` floor rule is kept
  ("Keep it"). No constant and no rule A1–A22 moved.
- **His first listen** (2026-11-28, not a gate): six rules, §1.18. A world opens on its tune; the tune is a shaped
  line on `commonLadder()` whose second bar answers its first. Two of the six (the lead sings every note; the
  quickest attack leads) were turned back at Gate B.
- **Gate B** (2026-11-28 and 29, all eight questions answered, in the plan's Results): one rule moved, Task 34a. The
  order picks the lead, and a slow lead ties away at its own floor ("Let slow robots lead too", "Order, ties away").
  `quickestSinger` was then removed at his word. The dip and its ramp were "fine"; the cycle "works as is"; the
  amount at 70–100 "about right". Two things were not heard: the bends on the Db and B chords, and the statement in
  the clear ("Didn't notice", both). Nothing moved for them.
- **Open Question 8** (2026-11-28): a plot move under the same name keeps a hand-set dial, as it keeps the tempo
  ("Oh right. B.").

### 8.3 §5.5, criterion by criterion

- [x] **A tune is the same on every load, a presentation the same at the same measure with the same robots out.**
  `worldTune.test.ts` (same key, same tune; frozen), `tunePresentation.test.ts` (same world, same spans, rolls and
  order, whichever measure is asked first).
- [x] **Every event's slot is 0 to 7 on every chord.** `worldTune.worlds.test.ts`, the 121 sim worlds on the twelve
  chords.
- [x] **The long share met exactly; no overlap; nothing past bar 2.** `worldTune.worlds.test.ts`.
- [x] **At most one robot on the tune; no other robot's notes differ from the dial at 0.** `AudioEngine.test.ts`'s
  `stepNotes` cases.
- [x] **With the dial at 0 the engine's notes are today's, step for step.** `AudioEngine.test.ts`, and the
  world-transition case moved at ff7426c6 to set the dial to 0.
- [x] **The trigger and the early announcement give the same notes for a step.** `AudioEngine.test.ts` (a measure's
  answer is kept once read).
- [x] **The bus targets as §1.14 says, written once a change, cleared by `killAll`.** `AudioEngine.test.ts`. Built
  stricter than written: a voice whose target has not moved gets no write.
- [x] **The dial drawn with each world's name, saved, loaded and linked.** `audioStore.test.ts`,
  `worldTransition.test.ts`, `sessionDiff.test.ts`, `seedBaseline.test.ts`, `worldDiffCodec.test.ts` (Tasks 27, 30,
  31).
- [x] **No more than 2 µs a step over today's at a dial of 100.** Measured 0.61 µs, the median of six rounds; one
  round read 3.28 µs and is kept in the table as a disturbed one (the plan's Task 24).
- [x] **Gate A's tables in Results; Gate B passed with its answers recorded; the docs of §2 updated.** Tasks 16, 17
  and 18 (presence run again at the new band); Gate B's eight answers; Tasks 35 to 37. Two caveats: the tables of
  Tasks 16 and 17 for the notes and the slow singers were made under the first rules and not made again (§1.18); and
  no phone listen is recorded for Gate B, which §5.4 asked for.

### 8.4 Where the build left this spec

Each is in its task's commit and the plan's Results, checkpoint by checkpoint.

- **§1.18 is what is built** where it differs from §1.6, §1.10 and §1.14: span 0 carries the tune whenever the dial
  is on, and is in the clear; the tune is a shaped line (A9's redraw and A10's per-note echo are gone; Pitch Repeat is
  how much of bar 2 opens as bar 1 did). §1.8, §1.12, A13 and A17 stand as written, after Gate B.
- **The dial is the share of later spans,** span 0 carrying at every value above 0 (§1.18), where §1.15 and A15 say
  "the share of spans".
- **Names and types the spec left open:** `ChordSlot { noteIndex, octaveShift }`; `MeasureTune { lead, palette }`,
  the registry's fifth argument; `WorldTune` carries `leader` by extending `TuneShares`; `tuneShares` takes the
  grid's length as the placing steps do; `commonLadder()` is a fourth harmony read; `stepNotes` takes the step's
  store read as an optional third argument, shared with the dip.
- **The long notes' draws** are even picks among what can keep the syncopation count, and a count is given up only
  for the nearest any way of the most lengths has (A4). On two bars neither changes a tune.
- **Edge reads the spec does not cover:** a negative or non-finite measure reads as the first trip and span 0;
  `tunePlaceAt` does not clamp the amount (the engine and the store do); a trip whose chord begins no later than the
  last span's start starts no span; a chord with no note answers slot 0; a lead named on a bar the tune does not have
  plays its own melody; on a tune bar its version has no note in, the lead is silent.
- **The lead and the dip:** a kept lead stays while the store holds it, it is off the Click Track and it can trigger,
  so a fade or exit after the hand-over does not take the tune (A19); leads are kept three cycles deep and answers
  eight measures; the dip is taken on the first of a measure's steps that fires, not step 1 alone; a voice whose
  target has not moved gets no write; a bus whose ramp throws is logged and skipped.
- **The dial:** its unit is "%"; it has no lore word, and its copy is stand-in; no theme names its band, so a theme
  change in the app never moves it (the path is tested with a column written for the test); loading a save under
  another name pushes the new name's draw, then the save's value.
- **The listening switch:** `readTuneSwitch(search, dev)` is the pure boot read; a `?lead` place is digits only;
  under `?tune=always` the order turns once more than without it, because span 0 counts as carrying.
- **Found at the docs pass:** `generateTuneAmount`'s doc comment (`src/utils/globalAudioSeed.ts`) still named
  Classic's band as [30, 70]; fixed to [70, 100] at his word after Task 37. **Found, not changed:** `AudioEngine.test.ts` is past 500 kB, so lint prints a Babel note on every
  run (his: "Leave it, gonna do a re-org later").
