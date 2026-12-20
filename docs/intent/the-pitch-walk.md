# Intent: The pitch walk — the singer's tune moves by step, in a shape, and comes home

**Shipped 2026-12-20 as roadmap
[104](../todo/archive/roadmap-archive.md#104-the-pitch-walk-the-singers-tune-moves-by-step-in-a-shape-and-comes-home),
now archived (PRs #706 and #707); the spec and the plan's Results are where the build moved from this file.**

Confirmed via `interview-me` on 2026-12-17 (five questions, each guess confirmed, then the restate: "yes, write the
intent file"). Ahead of a `spec-driven-development` pass. It is roadmap
[104](../todo/archive/roadmap-archive.md#104-the-pitch-walk-the-singers-tune-moves-by-step-in-a-shape-and-comes-home); where it sits
in [plan.md](../todo/plan.md), and whether it is built before launch, is Crawford's to settle (the plan's After launch
list carries it in a line until he does).

**The interview corrected the roadmap entry's premise.** As raised on 2026-12-17 the entry read Crawford's "the main
song's melody" as the robots' own one-bar melodies (`generateMelodyForRobot`) and said the singer's tune "is not what
this is about". That was Claude's reading. His first answer: **"the singers tune. the bands sound fine."** So the
subject is the tune maker of roadmap
[103](../todo/archive/roadmap-archive.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords)
(`src/engine/tuneMaker.ts`, [the tune sheet](../reference/TUNE_SHEET.md)), which already picks pitches by rule; the
robots' melodies and the generator are untouched.

Where a line is Claude's and not something Crawford ruled on, it says so.

## The description he brought

Before the interview Crawford pasted a description of what makes a Western melody good, "to keep in mind of some
options and ideas". Its points, condensed, are the measure the spec writes to:

1. **Contour.** The arch: a line rises to one high point, holds or stresses it, and comes back to rest. Mostly steps
   (seconds), leaps sparingly, and a leap paid back by a step the other way (gap fill).
2. **Tension and resolution.** The tonic triad's notes rest; the 2nd, 4th, 6th and 7th pull. A question phrase ends on
   an open note (the 2nd or the 5th); the answer lands on the root.
3. **Motif, repetition, variation.** A figure of three or four notes with its own rhythm, repeated so the listener
   learns it, moved up or down the scale (a sequence) so it stays familiar while it builds, and changed a little (the
   last note, the rhythm, a widened leap) so the ear stays with it.
4. **Rhythm is half of it.** A melody is known by its rhythm alone; rests are punctuation; a note placed off the strong
   beat gives the line momentum.

The whole, in one line: a balance of predictability and surprise.

## Outcome

One pass of the singer's tune sounds like a line you could hum back. It moves by real scale steps most of the time,
leaps at most about once an idea and pays the leap back by step, stays inside about an octave with one high point
reached once, states a figure in its first half and repeats it moved up or down the scale in its second half with only a
tiny variation, and answers the first half's open ending by landing home.

Today's tune ([how an idea is written](../reference/TUNE_SHEET.md#how-an-idea-is-written)) is built on a ladder of
the chord's four core tones, so a move of one rung is a second, a third or a fourth and the line is an arpeggio however
well shaped; its second half is a fresh draw on every note, leaning up inside a window; its figure is re-rooted on each
chord's nearest core tone, so the repeat sounds like the figure but not quite; and its window is 19 semitones for an
idea and two octaves for the tune. Those four are what "random" names.

## Why now

- **The singer's five slices are merged and Gate L passed on the band** (2026-12-17): the room, the lift, the casting
  and the added parts stand. "The bands sound fine." The tune inside them still sounds like dice while it plays.
- **It is inside one pass** (Q2: "correct" to inside one pass, not across passes). The tune comes back as itself; the
  trouble is that what comes back does not go anywhere.
- **It changes what a seed plays,** so if it is built before launch it lands before the three preset links (backlog 45),
  as plan.md says of Stages 1 to 6 and 8.

## Behavior

### Real steps

- **The line moves by steps of the scale** (Q3: "correct" to real steps), which means notes the chord does not hold:
  the D between C and E on a C chord. Not only its chord tones with smaller leaps.
- **A sung note is still a slot of the chord of its measure** (Melody Logic). The chord's eight slots hold its four or
  five chord tones and, in the back slots, a kept note, a colour or a passing tone some of the time
  ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#the-back-slots)), so a scale step the slots cannot sing is dropped today
  (a between note with no slot is not sung). The spec settles how a step is always singable: the tune gets a say in a
  back slot, or a step the chord cannot sing falls back to the nearest chord tone (both put to him in Q3's guess; he
  confirmed the aim, not a mechanism).
- **The scale a step moves on** is the chord's passing scale (`passingScale`: the key's major scale on a diatonic chord,
  the chord's own on a borrowed one), so no step breaks the chord's colour. (Claude's assumption, from the back slots'
  own rule.)

### Leaps, range, high point

- **A leap** (a fourth or more) **about once an idea, always paid back by a step the other way** (Q5: "correct").
- **The whole tune inside about an octave** (Q5), down from today's 19-semitone idea window and two-octave tune span.
- **One high point an idea, reached once** (Q5), the arch his description names.

### The figure, then the figure moved

- **The first half states a figure; the second half is the figure again, moved up or down the scale** (Q4: "correct"), a
  sequence, in place of today's fresh-draw climb.
- **With a tiny variation** (Q4: "it can have a little variation, but just a tiny bit, too"): a changed last note or
  one note moved, never a new shape.
- **The answer is the landing.** The first half ends in the air (the 2nd or the 5th, the half close); the second half
  lands home on the root or the third. The two landings and the forms (`TUNE_FORMS`) stay as they are. (Claude's
  reading of Q4's guess, which he confirmed.)
- **The figure keeps its intervals across a chord change** (Claude's assumption, from "the figure again"): a sequence
  is the same shape in semitones moved along the scale, not the same rung moves on a new ladder.

### What does not move

- **The rhythm cells** (`TUNE_CELLS`), the forms and families, the casting, the room and the lift, the harmony and
  the counter-melody, the singer's octaves (3 to 6) and the guardrail.
- **The robots' own melodies and the generator** (`generateMelodyForRobot`, Note Variance, Pitch Repeat), the company
  melody and its chairs: "the bands sound fine."

## Style / constraint

- **Melody Logic holds as written:** a tune stores a place in its chord and an octave, never a pitch string, and a
  note takes its letter from the chord of the measure it sounds in. A step onto a non-chord tone must be a slot of that
  chord.
- **Seeded and deterministic:** the same world and song write the same tune, on the tune's own streams; a draw added
  or moved must not shift the draws after it without the spec saying so. Even draws where a pick is seeded.
- **A music box, not a generator:** no control; nothing new is saved; an untouched world still saves and shares as
  `robotOverrides: {}`.
- **Predictability and surprise:** a walk that is all steps on a short scale is a scale exercise. The surprise budget
  (the leap, the variation, the between note if it stays) is a number or two he tunes by ear.
- **Pre-v1: no "keep the existing sound" clause.** Every seed's tunes change.

## Out of scope

- **The robots' own melodies and `generateMelodyForRobot`:** the roadmap entry's first reading, struck in Q1.
- **The company melody and the chairs.**
- **The rhythm cells, the forms, the casting, the room, the lift, the harmony and the counter-melody.**
- **Recognisability across passes:** development of the tune at the group's fullness, and how many tunes a song and a
  setlist carry. Q2 placed the randomness inside one pass.
- **A new tune each time a section comes round.**
- **Any control over the tune.**

## For the spec

Open after the interview; the spec settles each and puts it in front of Crawford.

- **How a step is always singable:** the tune's say in a back slot (the voicing reserving a slot for the tune's passing
  note, which touches `voiceChord` and the chord grammar's own rules for the back slots), or the fall-back to the nearest
  chord tone (which keeps the chords as they are and lets some steps become thirds). Which, and how often the fall-back
  would fire over the sweep's worlds.
- **What a step is on each chord:** the passing scale, and whether a step onto a note the chord's quality takes out
  (the third over a sus) is skipped.
- **The between note's fate** under real steps: struck, or kept as the one ornament.
- **The numbers:** the window (about an octave), the leap's share and size, the variation's share, the high point's
  place in the idea.
- **How B relates to A under the new rules:** today B takes another cell, starts two rungs over A, climbs every chord
  and holds the tune's high point. Whether B is a second figure built the same way, and whether the lift and the high
  point rule stay.
- **The sequence across a chord change:** the figure's shape in semitones moved along the scale, and what happens where
  the moved figure meets a chord that cannot sing one of its notes.
- **The sweep** (`npm run sketch:tunes`): a `step` check that counts semitones, not rungs, and tallies steps, leaps and
  leaps paid back; the tune sheet's rules rewritten.
- **The gate:** his listen on the three presets (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57),
  under `pin=sing:<n>` and without.
- **Where it sits in plan.md,** and whether before launch (his).
