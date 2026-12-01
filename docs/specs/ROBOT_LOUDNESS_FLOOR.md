# Phase Spec: A Loudness Floor for Every Robot — a hidden lift for the quiet ones, and a singer louder than the rest

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/voiceLevel.test.ts src/engine/loudnessFloor.test.ts src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts src/systems/robotFieldDerivation.test.ts scripts/perf/robot-loudness-lib.test.mjs`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`
> - The probe: `npm run perf:loudness -- --json loudness.json` (the dev server running; about half an hour)
> - The output level: `npm run perf:level`

**Status:** spec written 2026-11-30 from the confirmed intent
[docs/intent/robot-loudness-floor.md](../intent/robot-loudness-floor.md) (`interview-me`, 2026-11-30: six questions,
the restate, "write the intent file"). Backlog
[96](../todo/backlog.md#96-audio-robots-are-wildly-uneven-in-loudness-and-bass-robots-vanish-on-small-speakers), open
point 2. Open point 3 (bass on small speakers) is not here. **Not yet approved in words.** Crawford asked for the plan
on 2026-11-30 without answering §7.2, so [the plan](../tasks/ROBOT_LOUDNESS_FLOOR.md) takes each default as standing
and names the tasks a different answer would move. **Built 2026-11-30 to 2026-12-01** on
`feature/robot-loudness-floor`; both gates kept every pick, and every §5.5 criterion is met (one by the code rather
than a test). See [§8, "As built"](#8-as-built).

**Where the facts come from.** Everything marked **(code)** was read on 2026-11-30 on `docs/backlog-96-intent`, which
sits on `main` at 3930d3ed (PR #665). Everything marked **(run)** is arithmetic over the saved full run of
`npm run perf:loudness` behind the backlog's "Measured, 2026-11-30" section: 1,452 robots of the 121 sim worlds, under
Classic, at 70 BPM, 1,449 of them read on all three programmes. That arithmetic was done in throwaway scripts on
2026-11-30. Neither they nor the saved run are in the repo, so §5.3 has the built probe print the same tables, and
Gate A reads those. No theme other than Classic has been measured.

**Whose is what.** The intent is Crawford's. Where this spec fills a gap, the line carries an assumption number
(**F1** to **F17**, §7.1), each Claude's until he rules on it. One default departs from the interview's wording: the
seed rule's mechanics (§1.6, **F11**, Q1).

---

## 0. Scope check

One capability: every robot's bus carries a lift worked out from one estimate of how loud its voice is. The everyday
floor and the singer's level are two readings of that estimate through the same bus gain, and the seed rule removes
the robots the lift cannot reach, so they are not split. No capability map. The build is staged and gated (§5.4): the
estimate and its numbers first, then the engine and his ear.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **The bus.** A robot's voice runs `composite → panner → busGain → busFilter → the chain`, the five sends tapped
  after the filter (`reserveVoice`, `AudioEngine.ts`). Every bus-gain write goes through
  `busGainTarget(robotId, masterVolume)`:
  `robotBusGain(masterVolume) × min(highlight dip, tune dip) × the singer's lift × the station fade`
  (`robotBusGain` is the 40 dB Volume taper times `HEADROOM_TRIM_GAIN`, −12 dB; `audioEngine/headroom.ts`).
- **The only lift is the singer's.** `takeTuneDip` runs once a measure, on the measure's first `16n` step, inside
  `processMelodyStep`. It calls `singerLifts`, which reads each singer from the step's own store read and calls
  `tuneLift(layerGainSum, attack, noteSeconds)` (`src/engine/tuneLift.ts`): `TUNE_LIFT_REFERENCE` (1.8) over the
  layer-gain sum times the attack's reach, from 1 up to `TUNE_LIFT_MAX_GAIN` (+12 dB). A singer a Highlight dips
  loses it. Every voice whose target moved ramps over `TUNE_DIP_RAMP_SECONDS` (0.5 s) from the tick's time.
- **A robot on its own melody gets nothing.**
- **How a setting reaches the engine.** A hand edit, a company broadcast, the deal and a swell all write the store
  and then call the engine (`robotOptionsActions.ts`): the filter through `updateRobotBusFilter`, layer gain, detune,
  phase and pulse width through `updateVoiceLayerParams`, the envelope through `updateVoiceEnvelope`, a waveform
  change through a rebuild (`reReserveVoice`). The octave range never reaches the engine as a setting: it regenerates
  the melody. A swell writes through the same actions on a `BeatClock` tick, so the stored setting itself moves.
- **The seed.** `generateAudioAttributes` (`spawnSystem.ts`) draws the register (`deriveOctaveRange`, the
  `robot.octaveRegister` pick, a theme's key that no aspect family sets) and then the voice (`deriveVoiceFields`,
  `robotFieldDerivation.ts`): an accent robot (`robot.accentFilterFreq`'s `lit`, 0.2 under Classic) is band-pass on a
  coin (`ACCENT_BANDPASS_SHARE`, 0.4) and a resonant low-pass otherwise. The deal re-derives a robot's voice under a
  Voice aspect through the same function (`aspectDeal.ts`).
- **Pulse width is never seeded per layer** (`reserveVoice` is handed `layers[0]?.pulseWidth`, which a seeded layer
  does not have), so a seeded pulse layer runs at Tone's own default width.

### 1.2 The shape of it

Each robot has a **voice level**: an estimate, in decibels, of how loud its notes come out with its Volume at 100 %.
It is worked out from the robot's sound-shaping settings alone, with no render (§1.3).

Two lifts come from it:

- **The floor lift** (§1.4). A robot whose voice level is under the floor has its bus raised by the difference, up to
  the cap. A robot at or over the floor gets none. Always on, for every robot with a voice.
- **The singer's lift** (§1.5). A robot singing the world's tune has its bus raised until it is louder than every
  other robot as that robot sounds this measure, by a margin, up to the same cap. Never less than its floor lift.

Both are factors in `busGainTarget`, ramped, on the `16n` tick. Nothing is stored, saved, linked or shown. A lifted
robot sounds like itself turned up.

The seed stops dealing the one kind of robot no lift can reach (§1.6).

### 1.3 The voice level

A pure function of a robot's voice settings and a note length:
`estimateVoiceLevel(voice, noteSeconds)`, in dB.

**What it reads:** the sounding layers (each one's waveform, gain and pulse width), the bus filter (type, cutoff, Q),
the octave range (`robot.octaveRange`, the one a hand edit writes), and the envelope's attack, decay and sustain.

**How it works.** For the middle of each octave in the robot's range it adds up the power of every harmonic of every
sounding layer, each weighed by what the bus filter passes at that frequency and by the loudness curve. The octaves
are averaged, the envelope's share is added, and a fixed offset puts the answer in the probe's units.

```text
level   = 10·log10( mean over octaves o of P(f_o) )  +  envelope(noteSeconds)  +  offset
P(f)    = Σ layers (gain > 0)  Σ n = 1..N   (a_n · gain)² / 2  ·  |H(n·f)|²  ·  |K(n·f)|²
f_o     = the middle of octave o (F♯): 261.63 · 2^(o − 4) · √2 Hz
N       = min(96, floor(12,000 / f))
a_n     = sine: 1 at n = 1 · square: 4/(πn), odd n · sawtooth: 2/(πn) · triangle: 8/(π²n²), odd n
          · pulse: 4/(πn) · |sin(πn(1 − w)/2)|, w the layer's pulse width, Tone's default where it has none
H       = the Web Audio biquad of the robot's filter type at its cutoff and Q, at 48 kHz
          (a low-pass and a high-pass read Q in dB, a band-pass as a plain Q; a cutoff of 0 is the open filter)
K       = BS.1770's K curve (its two filters), at 48 kHz
envelope(T) = the mean square, in dB, of the envelope over a note's first T seconds:
          a straight attack to 1 over `attack`, then Tone's approach to `sustain`
          (time constant ln(decay + 1) / ln(200))
```

Layers add in power (**F1**). The offset is a measured constant, one for each of the two note lengths below (**F2**).

**Two note lengths, one estimate.** The everyday reading uses `FLOOR_NOTE_SECONDS`, 1 s. The singer's uses
`TUNE_NOTE_SECONDS`, 2 s, because `singersTune` ties the tune's short notes away (**F3**).

**What it does not read** (**F4**): Volume (§1.4); how many notes a bar, the rests and the note lengths; the tempo;
the journey's level; velocity, Dynamics and accents; the release; detune, phase and glide; pan; the sends and the
global chain; a robot's LFO links. A shaped attack curve is counted as a straight one.

**How well it follows the render (run).** The reading less the Volume taper, against the estimate:

| Programme | Note length | Error (sd) | 5th to 95th percentile |
|---|---|---|---|
| A held note | 2 s | 2.3 LU | |
| The world's tune | 2 s | 2.3 LU | −3.5 to +4.1 |
| Its own melody | 1 s | 4.3 LU | −7.4 to +6.4 |

On the tune this is the better part of the spread (6.7 LU sd as measured). On a robot's own melody it is weaker: the
worst robot reads 22.7 LU under its estimate and the best 14.5 over. What it misses there is what it does not read: a
sparse melody, and a slow attack on short notes. A straight-line fit of the same reading on eleven settings, the
backlog's, was about as close on the own melody (9.6 LU from p10 to p90 against this estimate's 10.1), but it counts
how many notes a bar, and it has seen only seeded values. This estimate holds for settings no seed deals: a
high-pass, a cutoff or Q outside the bands, a pulse width (**F5**).

**Cost.** At most 96 harmonics an octave, three octaves, the filter and the curve worked out once a frequency. It is
recomputed only when a setting it reads has changed (§1.7).

### 1.4 The floor

- **The lift** is `clamp(LOUDNESS_FLOOR_LKFS − level, 0, LOUDNESS_LIFT_MAX_DB)` decibels on the robot's bus.
- **The floor is a fixed level,** not a place in the robot's own world (**F6**): `LOUDNESS_FLOOR_LKFS`, −26, in the
  probe's units with Volume at 100 %. That is 3.5 LU under the median seeded robot (−22.5) and about the 25th
  percentile. One robot's lift never depends on another robot's settings.
- **The cap** is `LOUDNESS_LIFT_MAX_DB`, +12 dB, feature B's (**F7**).
- **Volume is left out** (**F8**). The voice level is read with Volume at 100 %, and the robot's own Volume then
  places it. A robot's Volume, seeded or set by hand, is never made up for: the slider keeps its whole range, zero is
  silence, and a theme that seeds quiet robots (Open Water) keeps them quiet. A robot at the floor with a seeded
  Volume of 65 % sits 14 dB under the floor's level.
- **Nothing is turned down.** The lift is never under 0 dB.
- **A robot the cap cannot reach stays quiet.**
- **Kept at Gate A** (Crawford, 2026-12-01: "keep them all"): the floor at −26 and the cap at +12, read against the
  built probe's tables ([the plan's Results, "Task 7"](../tasks/ROBOT_LOUDNESS_FLOOR.md#task-7-2026-12-01-the-run-and-the-two-offsets)).
  On the fleet after the seed rule they lift 26.7 % (a median 3.8 dB; 2.6 % at the cap) and leave 4.3 / 1.4 / 0.3 %
  at 10 / 15 / 20 LU.

**What it does to the seeded fleet (run),** the lift added to each reading by arithmetic, at a floor of −26 and a cap
of +12:

| | As seeded | With the floor |
|---|---|---|
| Robots lifted | none | 27.6 % (a median 3.8 dB; 3.2 % at the cap) |
| 6 LU or more under their world's median | 16.4 % | 12.8 % |
| 10 LU or more under | 8.6 % | 4.6 % |
| 15 LU or more under | 4.1 % | 1.7 % |
| 20 LU or more under | 1.5 % | 0.3 % |
| A world's summed level: median, 90th percentile, loudest | −18.3, −14.8, −11.0 | −17.8, −14.5, −11.0 |

So the floor takes most of the far tail and about half of the 10 LU tail. It does not empty it. Of the 66 robots
still 10 LU or more under their world: 44 have a seeded Volume of −10 dB or lower, which the floor leaves alone by
design; 41 reach under half their attack on their home melody's notes, and 38 play three notes a bar or fewer, which
the estimate does not read; 10 are at the cap. The loudest world's level does not move.

Other picks, for the gate (the 10 / 15 / 20 LU shares): a floor of −28 lifts 18.7 % and leaves 5.5 / 1.9 / 0.4 %;
−24 lifts 40.3 % and leaves 3.9 / 1.2 / 0.3 %; −22 lifts 56.7 % (more than half the fleet, a levelling) and leaves
3.8 / 1.2 / 0.2 %. A cap of +15 or +18 at −26 leaves 4.3 or 4.2 % at 10 LU: the cap is not what holds the tail, so
this spec does not spend headroom on a higher one.

### 1.5 The singer

Taken once a measure by `takeTuneDip`, as today, for each robot singing a bar of the tune (`singingIdsOf`).

- **The rest's level.** For every other robot that has a voice, is not singing this measure and has no station fade
  recorded: its voice level (1 s), plus its floor lift, plus its Volume's taper, plus the tune's level for this
  measure where it is not exempt (`TUNE_DIP_DB`, or `TUNE_CLEAR_DB` in the clear). The loudest of those is the mark
  (**F9**).
- **The singer's level** is its voice level at the tune's note length (2 s) plus its Volume's taper.
- **The singer's lift** is `clamp(max(floor lift, mark + TUNE_SINGER_MARGIN_DB − the singer's level), 0,
  LOUDNESS_LIFT_MAX_DB)`. `TUNE_SINGER_MARGIN_DB` is 3. A singer already over the mark by the margin gets its floor
  lift and no more. A singer with nobody else out gets its floor lift.
- **Volume is counted here, on both sides** (**F10**). "Louder than the rest" is about levels as they sound, and the
  seed gives treble robots a median Volume 8 dB under bass robots'. So a singer whose Volume is low is lifted toward
  the mark while it sings, up to the cap. Zero is still silence: the lift is a multiplier.
- **Two singers** (a duet) are each measured against the robots that are not singing.
- **A Highlight still wins.** A singer that a live Highlight dips keeps its floor lift and loses the rest, as it loses
  `tuneLift` today.
- **`tuneLift` is retired:** the function, its test, `TUNE_LIFT_REFERENCE` and `TUNE_LIFT_MAX_*`.
- **Kept at Gate A** (Crawford, 2026-12-01): the margin at 3 dB and the cap at +12. On the built probe the singer is
  as loud as every other robot for 66.0 %, as three in four for 89.6 %, as the median for 95.2 % (a median lift
  6.7 dB, 21.6 % at the cap).

**What it does (run).** Each robot in turn as its world's one singer, the rest on their own melodies under the floor
and the dip (−4 dB), the lifts added by arithmetic:

| The singer is as loud as, or louder than | No lift | `tuneLift` | This spec |
|---|---|---|---|
| every other robot | 20.6 % | 38.6 % | 65.6 % |
| three in four of the others | 45.1 % | 65.8 % | 89.0 % |
| the others' median | 63.8 % | 83.6 % | 94.8 % |

The lift is a median 6.7 dB, and 22 % of singers reach the cap. "Always" is not reached: the cap, the estimate's error
on the others' own melodies (4.3 LU) and a loud robot 8 LU over its world's median stand in the way. A cap of +18
gives 72.6 / 93.8 / 98.3 %.

### 1.6 On seed

**The rule.** No robot is dealt all three together: a band-pass bus filter, sounding layers that are every one a sine
or a triangle, and a register of bass, low or mid.

**Why those registers (run).** Classic's accent band sits at 400 to 2,500 Hz, Q 3 to 8. Over that band, the estimate
says a band-pass takes from a one-layer pure robot a median 34 dB at bass, 28 at low, 21 at mid, and 11 at high and at
treble. The cap is 12. The census agrees where it has robots: the four pure band-pass robots at bass read a median
−57 with Volume at 100 % (three of them read nothing on at least one programme), the eight at mid −45 (five of them still 3 LU or more under the floor
after +12), against −22.5 for the fleet. There is no pure band-pass robot at low in the census; the estimate puts it
between the two. So "the low octaves" are bass, low and mid (**F12**). Kept at Gate A (Crawford, 2026-12-01).

**Which side gives way (F11, Q1).** This spec proposes that the **filter** gives way: such a robot takes the accent's
low-pass, at the cutoff and Q it drew. Its register, its melody, its seeded Volume and its body are what they were.
The interview's words were that these instruments "can't have those octaves", which reads as the register giving way.
The proposal departs from that for two reasons found in the code:

1. Trench deals only sines and triangles, and only bass and low. Every band-pass robot there is one of these, and the
   theme leaves it no register to move to.
2. The register is the theme's and the voice is a Voice aspect's. If the register gave way, dealing a Voice aspect
   would move a robot's octaves, and with them its melody, its seeded Volume and its body's size.

Either way the combination is never dealt. Under Classic the rule touches 12 of the census's 1,452 robots.

- **Sounding layers** are the ones dealt a gain above 0 (**F13**). A robot with one pure layer among richer ones is
  not covered: the richer layer carries it (the census's mixed band-pass robots at mid read a median −37, one of
  thirteen short of the floor after the lift).
- **Where it lives:** in `deriveVoiceFields`, which is handed the robot's register, so the spawn, the roster baseline
  and the deal agree field for field. Every draw keeps its dataId and offset.
- **A user can still build one by hand.** No rule blocks or bends the edit. The lift does what it can up to the cap.

**What the rule does not cover (run; Q2).** A band-pass robot at bass is quiet whatever its waves: the census's
sixteen that are not pure read around −45 (a median −44 for the thirteen mixed ones, −49 for the three with no pure
layer), and twelve of them are still 3 LU or more under the floor after +12.
Crawford ruled on the pure ones. These stay as dealt unless he widens the rule.

### 1.7 Live, on the tick

- **Where.** In `processMelodyStep`, on every `16n` step, beside `takeTuneDip` and on the same store read. For each
  robot with a voice the engine checks whether a setting the voice level reads has changed since its last look, and
  works the level out again only then (**F14**).
- **The ramp.** A bus whose target moved ramps to it from the tick's time over one tick. When the measure's dip moves
  on the same step, the dip's own ramp (0.5 s) carries the move. One write a bus a step, and none when nothing moved.
  A robot with a station fade recorded is left to its fade.
- **So an edit is followed within one sixteenth:** a hand edit, a company broadcast, the deal, a loaded world, and a
  swell (**F15**). An LFO link is not followed: it moves around the setting, and the lift reads the setting.
- **A new voice.** The engine keeps each robot's lift across a rebuild, so a voice rebuilt by an edit starts where
  its robot's lift was. A robot's first lift lands as a point at the tick, before its first note. `killAll` drops
  every lift with the world.
- **The singer's lift** is taken once a measure, as now. An edit in mid-measure reaches it at the next bar line.
- **A paused world** has no ticks and no sound; the first step after power-on puts every lift right.
- **No new timing path:** no timer, no node, no store field. The lifts are engine module state.

### 1.8 What does not change

The Volume slider and its taper; the seeded Volume band and its bias; `HEADROOM_TRIM_DB`, the ceiling, the tune's dip
and clear level, the Highlight's dip; the casts, `singersTune` and the dial; Solo and Mute; the station fade; the
sends (they tap after the bus, so a lifted robot's rooms rise with it, as they do under Volume); every screen and
string; a saved world and a link.

---

## 2. Target File Structure

```text
src/engine/
├── voiceLevel.ts                   # NEW  estimateVoiceLevel(voice, noteSeconds): pure (§1.3)
├── voiceLevel.test.ts              # NEW
├── loudnessFloor.ts                # NEW  floorLiftDb(level), singerLiftDb(singer, rest, floorLift): pure (§1.4, §1.5)
├── loudnessFloor.test.ts           # NEW
├── tuneLift.ts                     # DELETED
├── tuneLift.test.ts                # DELETED
├── audioEngine/headroom.ts         # + LOUDNESS_FLOOR_LKFS, LOUDNESS_LIFT_MAX_DB, TUNE_SINGER_MARGIN_DB, the two note
│                                   #   lengths and offsets; − TUNE_LIFT_REFERENCE, TUNE_LIFT_MAX_DB / _GAIN
├── audioEngine/headroom.test.ts
├── AudioEngine.ts                  # the per-step refresh, the kept lifts, busGainTarget's factor, takeTuneDip's
│                                   #   singer lift (singerLifts rewritten), killAll (§1.5, §1.7)
├── AudioEngine.tune.test.ts        # the singer's cases rewritten on the new lift
└── AudioEngine.test.ts             # the floor's cases (or a new AudioEngine.floor.test.ts; the plan picks)
src/systems/
├── robotFieldDerivation.ts         # deriveVoiceFields takes the register; the seed rule (§1.6)
├── robotFieldDerivation.test.ts
├── spawnSystem.ts                  # generateAudioAttributes hands the register in
└── aspectDeal.ts                   # the Voice re-derive hands the robot's register in
src/utils/debugParams.ts            # ?floor=off, dev server only (Q5)
src/utils/debugParams.test.ts
scripts/perf/
├── robot-loudness.mjs              # each robot's estimate and lifts beside its readings; the tune's lift is the new one
├── robot-loudness-lib.mjs          # the tables of §5.3
└── robot-loudness-lib.test.mjs

docs/AUDIO_SYSTEM.md                # busGainTarget's factors: the floor lift, the singer's lift; tuneLift out
docs/MELODY_SYSTEM.md               # "How it sounds": the singer's lift
docs/PERFORMANCE.md                 # the probe's new tables, and a dated run
docs/PROCEDURAL_GENERATION.md       # the seed rule, if deriveVoiceFields is described there (the plan checks)
docs/todo/backlog.md                # 96: open point 2 answered
docs/specs/ROBOT_LOUDNESS_FLOOR.md  # an "As built" section
docs/tasks/ROBOT_LOUDNESS_FLOOR.md  # the plan, from TASK_TEMPLATE.md, once this is approved
CLAUDE.md                           # AUDIO_SYSTEM.md's reference line names the floor (ask first, Q6)
```

`robotOptionsActions.ts`, the stores, `volumeTaper.ts`, `globalFx.ts`, `tunePresentation.ts`, `worldTune.ts`,
`melodyRegistry.ts`, `audioSwells.ts` and every component are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (docs, a
  deletion) gets no test and names its proof.
- `voiceLevel.ts` and `loudnessFloor.ts` stay pure: no store, no clock, no Tone.
- Every bus-gain write goes through `busGainTarget`, and every one is a ramp or a timed point from a tick's time.
- The lift is never under 0 dB and never over the cap, whatever the settings (a muted robot, no sounding layer, a NaN).
- The seed rule keeps every draw's dataId and offset; the spawn, the baseline and the deal share one derivation.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any new dependency.
- Any change to the Volume taper, the seeded Volume band, `HEADROOM_TRIM_DB`, the ceiling, `TUNE_DIP_DB`,
  `TUNE_CLEAR_DB` or `HIGHLIGHT_DIP_DB`.
- A control, a readout or a content string for the lift; a field on a robot; anything saved or linked.
- Widening the seed rule past §1.6, or any other change to what a seed deals.
- The wording of CLAUDE.md's lines.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this.
- A Tone node, an analyser or a render at run time: the level is arithmetic on settings.
- A lift, a level or a timeline in Zustand or component state.
- A write to a robot's settings from the lift.
- A lift that turns a robot down.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```ts
/** What the voice level reads off a robot. Nothing else moves it. */
export interface VoiceSettings {
  layers: readonly Pick<OscillatorLayer, 'type' | 'gain' | 'pulseWidth'>[];
  adsr: Pick<ADSREnvelope, 'attack' | 'decay' | 'sustain'>;
  filterFreq: number | undefined;
  filterQ: number | undefined;
  filterType: RobotFilterType | undefined;
  octaveRange: readonly [number, number];
}

/** How loud the voice's notes come out with Volume at 100 %, in the probe's units (§1.3). Pure. */
export function estimateVoiceLevel(voice: VoiceSettings, noteSeconds: number): number;

/** The floor's lift in dB: 0 at or over the floor, never over the cap (§1.4). Pure. */
export function floorLiftDb(level: number): number {
  return Math.min(LOUDNESS_LIFT_MAX_DB, Math.max(0, LOUDNESS_FLOOR_LKFS - level));
}
```

- The filter's cutoff, Q and type resolve through `busFilter.ts`'s own resolvers, so the estimate reads an absent or
  zero value as the engine does.
- Constants live in `audioEngine/headroom.ts` beside the dips, each with a comment saying where its number came from.
- Comments say what the code does and why, in the repo's voice. No display string anywhere.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`voiceLevel.test.ts`** — a sine an octave under a band-pass's centre reads far under the same sine at it; a sawtooth
under the same band loses less than a sine; a low-pass cutoff under the fundamental lowers the level and one far over
it does not; doubling every layer's gain adds 6 dB; a muted layer adds nothing; a second sounding layer adds power; a
slow attack against the note length lowers the level and a longer note recovers it; a lower sustain lowers a long
note and not one shorter than the attack; a cutoff of 0 reads as open; a high-pass over the range lowers it; a pulse
width near 1 reads under one at Tone's default; no sounding layer, and NaN fields, give a finite floor value, never
NaN. Mutants: Q read as plain for a low-pass; the octave mean taken over the top octave only; the envelope's share
dropped; a layer's gain unsquared.

**`loudnessFloor.test.ts`** — `floorLiftDb`: 0 at and over the floor; the difference under it; the cap past it; 0 for
NaN. `singerLiftDb`: the floor lift when the singer is over the mark by the margin; the shortfall when under; the cap;
the floor lift with no rest; a dipped rest lowers the mark by the dip; never under the floor lift. Mutants: the
margin's sign; the mark taken as the quietest; the cap not applied.

**`AudioEngine` tests** (the existing Tone mocks) — a voice whose robot is under the floor ramps to its Volume times
the lift on the next step, and one over the floor gets no write; an edit of the cutoff, a layer's gain, the attack or
the octave range in the store moves the target on the next step, and a step with nothing changed writes nothing; a
Volume edit keeps the lift and a Volume of 0 is 0; a rebuilt voice starts at its robot's kept lift; a Highlight's dip
multiplies the floor lift and drops the singer's extra; the tune's dip and the floor lift multiply; a robot under a
station fade is not written; `killAll` drops the lifts. The singer: lifted to the mark plus the margin from the
loudest other robot as dipped; a loud singer gets its floor lift only; a second singer is not in the rest; a robot
with no voice or under a station fade is not in the rest; one ramp a change. Mutants: the refresh skipped when only
the octave range moved; the rest's dip left out; the singer's own Volume left out.

**`robotFieldDerivation.test.ts`** — a pure robot at bass, low or mid whose type coin lands band-pass is a low-pass at
the cutoff and Q it drew; the same robot at high or treble stays band-pass; a robot with one sawtooth layer sounding
stays band-pass at bass; a muted pure layer does not count; over the 121 sim worlds, under Classic and under Trench,
no dealt robot has all three, and every robot the rule does not touch is field for field what it was. Mutants: mid
left out of the registers; the muted layers counted; the rule applied to a low-pass accent.

**`scripts/perf/robot-loudness-lib.test.mjs`** — the new summary tables from made-up rows: the estimate's error by
programme; the tail with the floor's lift added; the singer's table.

**`debugParams.test.ts`** — `?floor=off` reads as off on the dev server and as nothing outside it (if Q5 keeps it).

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

- **The probe, before the engine is wired (Gate A).** `npm run perf:loudness` over the 121 sim worlds, printing: the
  estimate against each programme's reading (the offset and the error, §1.3's table); the two offsets to set; the
  share of robots lifted, the median lift and the share at the cap; the tail at 6, 10, 15 and 20 LU with the lift
  added (§1.4's table); the singer's table (§1.5's); the worlds' summed levels. The lifts are added by arithmetic, as
  `tuneLift`'s was, since the render stops at the bus.
- **The same run after the seed rule,** for the census without the robots it removes.
- **`npm run perf:level`** on the roadmap-54 worlds, the floor on: the master stays under full scale.
- **The estimate's cost,** once, in a throwaway script: one call for a bass robot of three sawtooth layers.
- **Not run:** a theme other than Classic (the probe loads Classic); a phone; 40 BPM.

### 5.4 Gates (stop)

- **Gate A, the numbers.** After `voiceLevel.ts`, `loudnessFloor.ts` and the probe's tables, before the engine reads
  any of it. Crawford reads §5.3's tables from the built code and keeps or moves the floor, the cap and the margin, or
  sends the estimate back. Nothing is heard yet.
- **Gate B, his ear, on desktop.** On the wired build, in three worlds the plan picks from the run (one with a
  band-pass robot at the cap, one with a low-pass robot the floor lifts, one the floor leaves alone), and on the tune
  in each. He judges: is there a robot he has to hunt for; is the tune always clear; does a lifted robot sound like
  itself; does the lift breathe when he drags a filter or a layer gain. `?floor=off` on the dev server is the
  comparison. What he moves is recorded in "As built". A phone is not part of this gate.

### 5.5 Success criteria

First cuts; Gate A may move any of them. Gate A (2026-12-01) kept them all, and every probe criterion below was met
on the built probe (the plan's Results, "Task 7").

- **His ear (Gate B):** no robot he has to hunt for, and the tune always clear.
- The voice level follows the render to 2.5 LU (sd) on the tune and 4.5 LU on the own melody (the probe).
- With the floor, the robots 15 LU or more under their world's median are 2 % or fewer (4.1 % today), those 20 LU or
  more 0.5 % or fewer (1.5 %), those 10 LU or more 5 % or fewer (8.6 %) (the probe).
- A singer is as loud as three in four of the others, as dipped, for 85 % of singers or more (65.8 % with `tuneLift`),
  and as loud as every other for 60 % or more (38.6 %) (the probe).
- The loudest world's summed level rises by no more than 0.5 dB, and `perf:level` keeps the master under full scale.
- No lift under 0 dB or over the cap; a Volume of 0 is silence; no robot's stored setting is written (tests).
- An edit of a setting the level reads moves the lift within one sixteenth, by a ramp (tests).
- No dealt robot is band-pass, all pure and at bass, low or mid, over the sim worlds under Classic and Trench (a test).
- `tuneLift` and its constants are gone; §2's docs updated; Gate B passed with his answers recorded.

---

## 6. Git & Workflow Context

- The intent and this spec are on `docs/backlog-96-intent`, from `main` (3930d3ed). Uncommitted until Crawford says;
  he opens and merges the PR.
- The build branch is `feature/robot-loudness-floor`, from `main` once these docs are on it.
- The plan is `docs/tasks/ROBOT_LOUDNESS_FLOOR.md`, written from `docs/tasks/TASK_TEMPLATE.md` on his approval,
  roughly: the estimate; the lifts; the probe's tables, the run and Gate A; the engine's refresh and
  `busGainTarget`; the singer's lift and `tuneLift`'s removal; the seed rule and the second run; the dev switch and
  Gate B; the docs.
- One commit per task, message in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (what this spec filled in; each is Claude's, not Crawford's)

- **F1. Layers add in power.** Adding same-phase layers in amplitude was tried and followed the render no better.
- **F2. The offsets are measured constants:** −14.4 dB at 1 s against the own melody and −16.1 dB at 2 s against the
  tune (run). The probe prints both, and Gate A sets them from the built code.
- **F3. The note lengths are fixed:** 1 s for the everyday reading and 2 s for a singer. Over the run, 1 s followed
  the own melody best (4.3 LU against 4.7 at 1.5 s and 5.1 at 2 s) and 2 s the tune (2.3 against 3.0 at 1 s). The
  robot's real notes are not read.
- **F4. The estimate reads the voice, not the composition.** A sparse robot whose notes are loud is not lifted
  (Q4). The journey lengthens a slow robot's notes live, so its home melody is the quiet end of what it does.
- **F5. A physical estimate, not the backlog's straight-line fit,** because a user can set what no seed deals.
- **F6. A fixed floor, not one measured against the robot's world.** A floor against the world would make one
  robot's lift move when another robot is edited.
- **F7. The cap stays +12 dB.** A higher one buys under half a point of the tail (§1.4).
- **F8. A seeded Volume counts as the user's.** The floor cannot tell a dealt Volume from an edited one, and the
  intent keeps the seeded band and its bias out of scope.
- **F9. "The rest" is the loudest other robot, as it sounds this measure.** Measuring against the others' median
  plus 9 dB gave the same shares within two points.
- **F10. The singer's lift counts Volume on both sides** (Q3).
- **F11. The filter gives way in the seed rule, not the register** (Q1).
- **F12. The registers are bass, low and mid.**
- **F13. Only sounding layers count, and only a robot whose every sounding layer is pure.**
- **F14. The refresh rides the `16n` step and compares settings by identity,** so a quiet step costs twelve
  comparisons and no arithmetic.
- **F15. The lift follows a swell,** because a swell moves the stored setting. A swell that takes a lifted robot's
  layer gain down is partly made up; one that takes it up needs less lift.
- **F16. A Highlight's dip multiplies the floor lift.** The floor lift is part of the robot's own level.
- **F17. Tone's pulse width and envelope are as §1.3 writes them** (a pulse's duty is (1 + width) / 2, default width
  0.2; the decay approaches sustain with time constant ln(decay + 1) / ln(200)). **Checked 2026-11-30** in Tone's
  installed source while the plan was written: `PulseOscillator` (a triangle through a threshold, default width 0.2),
  `Envelope` (a straight attack by default) and `Param.exponentialApproachValueAtTime`.

### 7.2 Open questions (Crawford's, before the plan)

- **Q1. In the seed rule, which gives way?** *Default: the filter* (the robot keeps its register and takes the
  accent's low-pass). The other reading of the interview: the register (the robot keeps its band-pass and is dealt
  high or treble). That one needs a second rule for Trench, which allows neither, and it lets a Voice aspect move a
  robot's octaves, melody, Volume and body size.
- **Q2. Widen the rule to every band-pass robot at bass?** *Default: no, as ruled.* The census has sixteen that are
  not pure; twelve of them cannot be lifted to the floor, and they are a large part of the 0.3 % still 20 LU under.
- **Q3. Does a singer's lift make up for its Volume?** *Default: yes.* Without it a treble singer starts 8 dB under a
  bass accompanist and "always louder" fails by the seed. With it, turning a singing robot's Volume down does less
  than the slider says until it stops singing, down to the cap; zero is still silence.
- **Q4. Should a sparse robot be lifted?** *Default: no.* Its notes are as loud as its voice; it just plays few of
  them. Counting notes a bar would follow the probe's reading more closely (it explains about 8 points more of the
  variance) and would lift robots for how they are composed.
- **Q5. A dev-server switch, `?floor=off`,** for the ear gate's comparison? *Default: yes, dev only, as `?tune=` is.*
- **Q6. CLAUDE.md:** may AUDIO_SYSTEM.md's reference line name the loudness floor? *Default: yes, one clause, his
  wording.*

---

## 8. As built

Built 2026-11-30 to 2026-12-01 on `feature/robot-loudness-floor`, the plan's 22 tasks one commit each
([the plan](../tasks/ROBOT_LOUDNESS_FLOOR.md); its Results hold every run, mutant count and check). Q1 to Q5 were
built at their defaults, not answered in words. Q6 was answered at Task 22 (Crawford, 2026-12-01): CLAUDE.md's
AUDIO_SYSTEM.md line gains one clause, "the loudness floor (a hidden lift on a quiet robot's bus, and on a world-tune
singer's, worked out from its voice settings; backlog 96)", the wording shown to him and picked before its commit. The docs §2 names are updated (AUDIO_SYSTEM.md,
MELODY_SYSTEM.md, PERFORMANCE.md, PROCEDURAL_GENERATION.md, backlog 96); COMPANIES.md needed nothing, since it names
`deriveVoiceFields` without its inputs.

### 8.1 The constants as shipped

All in `src/engine/audioEngine/headroom.ts` unless named.

| Constant | Value | Where it came from |
|---|---|---|
| `LOUDNESS_FLOOR_LKFS` | −26 | first cut, kept at Gate A |
| `LOUDNESS_LIFT_MAX_DB` | 12 | first cut, kept at Gate A |
| `TUNE_SINGER_MARGIN_DB` | 3 | first cut, kept at Gate A |
| `FLOOR_NOTE_SECONDS`, `TUNE_NOTE_SECONDS` | 1, 2 | F3, unchanged |
| `OWN_LEVEL_OFFSET_DB` | −14.36 | first cut −14.4, moved +0.04 by the plan's Task 7 run |
| `SUNG_LEVEL_OFFSET_DB` | −16.12 | first cut −16.1, moved −0.02 by the same run |
| The seed rule's registers (`SEED_RULE_REGISTERS`, `robotFieldDerivation.ts`) | bass, low, mid | F12, kept at Gate A |
| A moved lift's ramp (`VOLUME_RAMP_SECONDS`, `AudioEngine.ts`) | 0.05 s | the Volume's own ramp; a first lift is a point |

### 8.2 What each gate moved

- **Gate B** (Crawford, 2026-12-01, desktop, on the first-cut constants): "everything sounds good". Nothing moved.
- **Gate A** (Crawford, 2026-12-01, on the plan's Task 7 tables): "keep them all". Nothing moved.
- **The order was not §5.4's.** The engine (Phases 3 and 4), the seed rule (Phase 5) and Gate B (Phase 6) were built
  on Crawford's prompts before the plan's Task 7 run and Gate A, so the live branch lifted robots on first cuts before
  anyone had read the built estimate's numbers, and Gate B heard them. Task 7 then read the fleet after the seed rule,
  not the census before it, and moved the two offsets by 0.04 and 0.02 dB: a floor lift under the cap is 0.04 dB
  lower than what Gate B heard, and a singer's lift set by the mark 0.02 to 0.06 dB higher.

### 8.3 §5.5, criterion by criterion

| Criterion | Built | |
|---|---|---|
| His ear: no robot to hunt for, the tune always clear | "everything sounds good" (Gate B, desktop) | met |
| The level follows the render: tune ≤ 2.5 LU sd, own melody ≤ 4.5 | 2.31, 4.29 | met |
| With the floor, 10 / 15 / 20 LU under the world's median: ≤ 5 / 2 / 0.5 % | 4.3 / 1.4 / 0.3 % (8.1 / 3.7 / 1.2 as seeded) | met |
| A singer as loud as three in four of the others, as dipped: ≥ 85 % | 89.6 % (45.4 % unlifted) | met |
| A singer as loud as every other: ≥ 60 % | 66.0 % (20.5 % unlifted) | met |
| The loudest world's summed level rises ≤ 0.5 dB | 0.0 dB (one quiet world rose 5.64 dB) | met |
| `perf:level` keeps the master under full scale | 0 of 239 readings at full scale on all seven links, peak −3.8 dB | met, with two limits (below) |
| No lift under 0 dB or over the cap; a Volume of 0 is silence (tests) | `loudnessFloor.test.ts`; `AudioEngine.floor.test.ts` ("keeps a Volume of 0 at 0 whatever the lift", "lifts a buried robot by the cap and no more") | met |
| No robot's stored setting is written (tests) | no test asserts it; the lift code reads `world().roster` and has no store write | met by the code, not by a test |
| An edit moves the lift within one sixteenth, by a ramp (tests) | `AudioEngine.floor.test.ts`, Task 10's describe | met |
| No dealt robot band-pass, all pure and at bass, low or mid, under Classic and Trench (a test) | `spawnSystem.evenDraws.test.ts` | met |
| `tuneLift` and its constants gone; §2's docs updated; Gate B's answers recorded | `tuneLift.ts` and its test deleted (Task 13); docs Tasks 20 to 22; the plan's Results, "Phase 6" | met |

`perf:level`'s two limits: its hand-pushed runs went without their robot Volumes at 100 %, because
`--robot-volume-full` no longer finds the Volume slider (likely since Levels' sub-tabs, roadmap 91; not fixed here),
and every world now reads far quieter than at roadmap 54's gate, so what the floor adds to the master is not isolated.

### 8.4 Where the build left this spec

- **A moved lift ramps over `VOLUME_RAMP_SECONDS` (0.05 s), not over one tick** (§1.7 said "over one tick"); a
  robot's first lift is a point at the tick, so its first note starts lifted (the plan's Q7).
- **No lift when no melody is registered**, as the notes take none; and a robot whose layers the store does not hold
  gets no lift, as §1.5 says of the singer.
- **The level reads `robot.octaveRange`**, the stored register, not the journey's live range, and a layer with no gain
  as sounding at 1, as `reserveVoice` builds it.
- **The singer's rest works its floor lifts out again** from the store rather than reading the kept ones; the
  singer's and the rest's Volumes are the voices' own, so a Volume edit reaches the singer's lift at the next bar line.
- **The names the plan pinned:** `ownVoiceLevel` and `sungVoiceLevel` over `estimateVoiceLevel`; the engine's floor
  tests in their own file, `AudioEngine.floor.test.ts` (36 cases).
- **The seed rule reads the register by its range**, one of the three registers end for end; a range that is none of
  the five, or an unknown register (`undefined`), keeps the coin; a voice with no sounding layer is not pure. It moves
  12 of 1,452 robots under Classic and **every band-pass robot under Trench**, so Trench deals none (foreseen in §1.6,
  reason 1; his to keep or rule on). The dealt band-pass share under Classic is 0.33 to 0.38 of the accents.
- **`?floor=off` reads `off` alone** (any case), once at boot; `0`, `false` and a bare `?floor` leave the floor on.
- **A held note reads 1.75 LU under the sung level.** It is not one of the two programmes an offset is set for, so
  it is left there.
- **`--summarize` cannot show a moved constant**: it reads the levels and lifts a run saved. Task 7 made a second full
  run after moving the offsets.
- **The estimate costs 32.1 µs a call** on a desktop under Node, 0.39 ms for twelve, against a 150 ms sixteenth at
  100 BPM; it runs only on a change. A phone was not timed.
- **Noticed, not touched:** the engine and the probe give every layer the first layer's pulse width, where the
  estimate reads each layer's own. No seeded robot carries a pulse width, so only a hand edit reaches it.

### 8.5 Not done

No listen or look at Checkpoints B, C or D in session. Crawford listened, and on 2026-12-01 called Checkpoints A to
D checked, their review boxes included ("call the checkpoints checked. i listened."). Not run: a phone, a
theme other than Classic in the probe (Trench only in the seed rule's test), 40 BPM. Backlog 96's open point 3 (bass
on small speakers) waits for his phone listen.
