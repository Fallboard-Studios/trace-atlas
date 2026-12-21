# Idea: Audio overhaul phase 4 — the band: a bass seat, quoting the tune, development that's heard

**Status: idea, 2026-12-20 ([the overview](00-overview.md)). Next: `interview-me`, spec, tasks.** Needs phase 3's
character. Likely three slices: bass, quotes, development (then the room retune).

## Problem statement

How might every song have a bass that's always there, a band that shares material with the singer, and development
a listener can hear, without burying the singer?

## Crawford's decisions (2026-12-20)

- "We need to somehow get bass represented more, it's often missing completely."
- "I like the idea of the band sometimes quoting the main melody, or parts of it."
- "I don't mind the band using the same octave as the melody."
- Development "is barely noticeable"; the feature that controls how development works should be reconsidered.
- "The singer wasn't noticeable, hence the ducking. We might need to retune that again after all that."

## What the code says (verified 2026-12-20)

**Bass:**
- Registers: `OCTAVE_REGISTERS` (`src/data/octaveRegisters.ts`): bass [1,3], low [2,4], mid [3,5], high [4,6],
  treble [5,7]. Classic weights all five evenly (`classic.ts`), so one robot in five is bass. Shatter weights bass and
  low 0; Trench only bass and low.
- Who is out comes from the cast and How Busy (`sectionGroups.ts`), so a bass robot can sit home for whole sections.
- A bass robot plays a melody over the chord's eight slots, not a bass line on the root.
- Octave 1 (about 30–65 Hz) is close to silent on laptop and phone speakers.
- A phone plays four robots (`AUDIO_SYSTEM.md`, audio load budget); singers are admitted before the group in front.

**Development** (`src/engine/melodyDevelopment.ts`, `MELODY_SYSTEM.md` "The changes"):
- Fullness → position (`positionAtFullness`, around `FULLNESS_AS_WRITTEN` 25). Busier: five phases in fixed order:
  first-pass splits, two thresholds, fills, octave jumps, shifts. Calmer: ties only. Never moves a start; one bar only.
- On a sung bar the group in front plays at fullness 25 at most (the room), i.e. as written.
- Classic's `robot.journeyMaxIntensity` band: 1–16, lit 0.7, so three freelancers in ten never get busier.
- Level effects: `JOURNEY_BUSY_LENGTH_CUT` 0.4, `JOURNEY_BUSY_ACCENT_GAIN` 0.5, `JOURNEY_CALM_VELOCITY_CUT` 0.4.

## Recommended direction

### The bass seat

- **Who:** whenever a section has anyone out, one robot holds the bass: the lowest-register robot available,
  preferring the group in front. If none is low, the lowest plays down in its range.
- **What:** the chord's bass note (slot 0) on each change, plus root, fifth and octave in a rhythm set by the
  character: Hymn half notes; Hook a steady eighth pulse; Groove a syncopated root–octave–fifth; Drift one long note a
  chord.
- **Where:** octave 2 by default, sometimes 3; never octave 1.
- **Heard:** not ducked under the singer. On a phone it takes a voice right after the singers.
- **Voice budget rule** (must land with the seat): singers, then bass, then the group in front, then the rest.
- **Every world has at least one bass- or low-register robot**, whatever the theme (Shatter: open question).
- **Sound:** brighter waveforms carry on small speakers; whether the seat opens the robot's filter is open.

### The band quoting the tune

Some of the time a company behind the singer quotes instead of playing its own melodies, one of four per section,
drawn: the **figure as a riff** (looped under a verse), the **rhythm only** (on one chord note), the **long notes as a
pad** (an octave down), an **echo** (the last phrase in the gap after a landing). The intro previews the chorus figure;
the outro echoes the last landing. The share of quotes is a board dial.

### Development

Fixes in order of payoff:
1. **Develop in the gaps:** busy in the singer's breaths, half closes and between phrases; back to the room's level
   when it sings. The band answers the singer.
2. **Step at section changes:** jump to the new fullness on a section's first bar instead of ramping.
3. **Reorder today's recipe** so audible changes (octave jumps, shifts) come earlier.
4. **A recipe per character:** an ordered, weighted list of change kinds, today's plus new ones:

| New kind | What it does |
|---|---|
| Push | Moves a note's start a sixteenth earlier (syncopation) |
| Ghost | A quiet short note on an off-sixteenth |
| Repeat pulse | A long note becomes repeated notes on one pitch |
| Run | Fills a gap with a scale run |
| Arpeggiate | Breaks a long note into chord tones |
| Sequence | Moves the bar's figure up a step |
| Turnaround | Varies the last bar of a phrase or section, as a fill |
| Settle (calm) | Notes onto root or fifth, held |
| Drop (calm) | The bar down an octave |

| Character | Busier | Calmer |
|---|---|---|
| Hymn | today's | ties |
| Hook | repeat pulse, push, ghost | ties, settle |
| Groove | push, ghost, fills | settle on the root |
| Drift | octave jumps, slow arpeggio | settle, drop, long holds |

5. **Fewer flat robots:** `robot.journeyMaxIntensity` becomes a theme and character key, no zeros in a busy band.
6. **Measure it:** the sweep or board counts changes per section, before and after.

Phrases need the bar's place in its section (bar 4 of 4), read from the laid section, with no history. Paths stay
shared by a company; the attack floor and Max Intensity still apply.

### The room, retuned last

Once tunes have character, the singer should stand out by contrast, so the cap of 25, the 3 dB lift and the dips likely
relax. Tuned on the board.

## Key assumptions to validate

- A bass seat fits the phone's four voices without dropping the group in front in most sections (measure).
- Developing in the gaps doesn't make the singer harder to hear (board listen).

## Not doing (and why)

- A register rule keeping the band out of the singer's octave: Crawford doesn't mind.
- A new voice for the bass: a robot holds the seat.

## Open questions

1. Shatter: does the minimum-one-low-robot rule override its weights, or is its bass a high pulse on purpose?
2. Does holding the seat change the robot's sound (filter opens)?
3. Quote share: how often should the band quote? (Board dial.)
