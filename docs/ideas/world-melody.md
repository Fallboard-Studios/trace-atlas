# Idea: The world melody — a tune each world keeps, sung by its robots

**Status: replaced 2026-12-02.** Crawford chose a simpler melody (a company sings its lead's melody with harmonies by
seat), so the world tune is to be removed and feature C is not continued: [the launch scope](launch-scope.md). What
follows is the record as it stood.
**Feature A built and merged** (2026-11-29, PR #662; its spec's §8, "As built"). **Feature B's first slice is
built and merged** (2026-11-30, PR #664; its spec's §8, "As built"): alternating, duet, wandering and
sparse picked per span, quick robots first, and Gate B passed on desktop. Its [intent](../intent/world-melody-b.md),
[spec](../specs/WORLD_MELODY_B.md) and [plan](../tasks/WORLD_MELODY_B.md) are the record for it. The
rest of B, and C, are one feature, **interviewed, specced and planned 2026-12-01**: its [intent](../intent/world-melody-c.md),
[spec](../specs/WORLD_MELODY_C.md) (approved 2026-12-01) and [plan](../tasks/WORLD_MELODY_C.md) are the record (three chorus presentations in roles, a lead
and two chairs on seeded harmony parts, wandering's lone part; see [What comes next](#what-comes-next-2026-11-29)). Refined with Crawford in
one `/idea-refine` session, 2026-11-27. The first feature
was interviewed, specced and planned the same day: its [intent](../intent/world-melody.md), its
[spec](../specs/WORLD_MELODY.md) (approved 2026-11-27) and its [plan](../tasks/WORLD_MELODY.md) are the record for
that feature, and where they differ from the leans and open questions below (who sings, how bar 2 is made, Pitch
Repeat and Note Variance), they stand. Recorded as roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots). It
stands on the melody journey and the companies' comings and goings (roadmap
[92](../todo/roadmap.md#92-the-melody-journey-a-home-melody-and-a-seeded-walk-that-makes-it-busier-and-calmer),
[93](../todo/roadmap.md#93-journey-dynamics-a-melody-journey-you-can-hear) and
[94](../todo/roadmap.md#94-companies-together-a-company-leaves-as-one-and-comings-and-goings-land-on-the-journeys-turns)),
and it touches roadmap [90](../todo/roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts)
(the score) and backlog
[65](../todo/backlog.md#65-robot-a-melody-strip-under-the-accents-slider-and-later-editing-the-notes) (the melody
strip).

Crawford's points, Claude's leans and the open questions are kept apart below. A lean is not a decision.

## Problem statement

How might we give each world a tune a listener can pick out and would know again, sung by the robots themselves, so
that the fleet's texture becomes its accompaniment and not its competition?

In Crawford's words: "Now we have a nice background setting with all of the companies and journey etc. We now need a
melody to be highlighted above all the rest."

## What Crawford wants (his words and decisions, 2026-11-27)

### The draft he brought

In his words, "none of which i'm married to. i think it'll likely be a few features but we'll see." As he wrote it,
less its two opening sentences (quoted above):

```text
A world should have a melody that different robots sing occasionally instead of their prescribed melody. The
melody should be proc generated, but have the following rules:
1) There should be different variables that all add up to 100%. One is long notes (anything longer than a
   quarter note), one is rests, and one is short notes (a quarter note and shorter).
1a) The seed decides which variable is decided first, 50% chance for long notes, 30% chance for short notes,
    and 20% chance for rests, again all are seeded.
1b) if long notes win, long notes gets a number assigned to it between 50 and 70% (seeded). Rests get 15 - 25%
    (seeded) of the remaining percentage and short notes get the rest.
1c) if short notes win, short notes gets a number assigned to it between 50 and 70% (seeded). Rests get 15 - 25%
    (seeded) of the remaining percentage and long notes get the rest.
1d) if rests win, rests gets a number assigned to it between 40 and 60% (seeded). Short notes get 15 - 25%
    (seeded) of the remaining percentage and long notes get the rest.
2) Two seeded melodies (by the coords) are generated - one primary melody and one secondary melody. Each melody
   is one measure long.
2a) the rhythm of the melodies is determined by the long/short/rest percentages above i instead of density like
    the robot melodies. The percentages frequently won't line up perfectly with our intervals, round them as
    necessary while building the rhythm.
2b) melodies get a syncopation, seeded by the coords as well, which is a percentage.
2c) the syncopation percentage determines how many of the long notes should land on down beats.
2d) Long notes get applied first. The long note percentage determines how much of the measure should have long
    notes sounding, not how many there are. The idea here is to get as many different long notes (more than a
    quarter note) as possible while respecting the syncopation rule. Respecting syncopation is more important
    than variety.
2e) short notes come in next and fill in spaces around the long notes as required by the short note percentage.
    The same rules for long notes apply here for short notes.
2f) Apply notes to the rhythm the same way robots' regular melodies get notes. Pitch repeat chance should be
    seeded and between 20% and 100%. Note variance should be set to the max.

Melodies then get played by different robots following different types of rules; one type of rules is employed
per journey, then when a new journey starts, a new melody type is employed. Seeded by coords, of course. Similar
to note selection, there's an array of melody types to be employed, and the closer to the front of the array the
more likely the type will be selected.
glossary:
harmonized/harmonized: When melodies are harmonized, a robot plays the same melody but the note index for each
note should stay the same or go up or down one or two. Indices at the bounds of the array don't wrap to the
other side of the array, though. 8 can't become 0, only 8, 7, or 6. Likewise, 1 can only become 0, 1, 2, or 3. A
robot's version should be seeded and the same for the same robot each time they play it.

1) alternating - A freelance robot (if available, otherwise a robot in a company) plays the primary melody every
   other measure on odd measures. It plays its own melody on the alternating measures. Every third or fourth
   time that it would normally play the main melody it plays the secondary melody.
2) duet - two robots that are not in the same company are chosen. One plays the main melody each measure, and
   the other plays the secondary melody on even measures.
3) primary growing chorus - a whole company plays the primary melody. Half should play the main melody as is.
   The other half should play the primary melody as is for the first half of the journey, then play the
   harmonized version during the second half.
4) primary static chorus - one robot from a company plays the primary melody, the rest play harmonized melodies.
5) secondary growing chorus - growing chorus but with the secondary melody
6) secondary static chorus - static chorus but with the secondary melody
7) mixed growing chorus - one company plays the primary growing chorus, another plays the secondary growing
   chorus
8) mixed static chorus - one company plays the primary static chorus, another plays the secondary static chorus
9) wandering - each measure the melody is played by a different robot. Robots that have played the melody the
   least this journey are top contenders for the next robot to play the melody. Robots have a 33% chance to play
   the secondary melody instead of primary. Once their melody is selected, robots have a 33% chance of playing
   their harmony instead of the melody.
10) sparse - a different robot plays the melody on the first and last measure of the journey only

Application: robots not playing the primary or secondary melody or their variants should have their max volume
lowered by 10% so the melody playing robot stands out a little bit.
```

### What he decided in the session

- **Success is "a tune I'd know again".** Chosen over "someone is in front", "the piece has sections" and "robots
  singing together" as the one that wins when they pull against each other.
- **A presentation holds for one trip of the fleet's journey.** The draft says "per journey", and a journey in the
  code has no start or end. "Ideally the trips line up with the changes in the melody presentation."
- **The trip picks the presentation** ("sounds good"): a trip has a side, a depth and a peak, and the draw can lean on
  them.
- **Not too much of it.** First "nearly always", then revised: "i don't want to oversaturate, there can be passages
  without it, it doesn't have to start right off the bat etc."
- **The fleet makes room** ("a good idea"): the others drop back so the tune is stated in the clear.
- **One fleet dial:** how much melody, with 0 as off. No per-robot or per-company say in who sings.
- **The notes come from the chords, and the tune keeps them** (his construction, replacing "the same way robots'
  regular melodies get notes"): "we should look over the notes in the pallette and determine the most frequently used
  notes. then we find the indices that most commonly line up with those notes and prefer those for the melody note
  array. we also keep track of what letter note is intended with the index. THEN, when we get to a chord and a note
  from the melody doesn't existin in the chord array, we find the closest note and replace the index for that note for
  the length of the chord."
- **Two bars, for now.** One two-bar tune, in place of two one-bar melodies: "later chords will be variable measure
  length, so we might need to make the length dynamic but for now let's go with two bars."
- **The letter stays out of the data** (yes to the reading of the Melody Logic guardrail under
  [Recommended direction](#recommended-direction)).
- **The first feature is the tune with one singer** (yes to feature A below).

## What was measured (2026-11-27)

Three scratch probes over the pure engine modules (`melodyJourney.ts`, `harmonySystem.ts`), run with `vite-node`; not
repo code. The lifecycle and attack numbers are from the Results of roadmap 94's and roadmap 92's task files.

**How long "a journey" is.** The fleet's journey over 121 world keys and 4,000 measures each:

| Span | Median, measures | 10th to 90th percentile | |
|---|---|---|---|
| Turn to turn | 8 | 1 to 13 | |
| A trip (one stretch away from home on one side) | 12 | 2 to 26 | 15.1 % are 4 measures or fewer; 4.1 % are over 32 |
| Home to home | 28 | 12 to 70 | |

A world's first trip runs a median 10 measures (4 to 26, the longest 48). 18.9 % of trips open with a drop, so they
start on an odd measure, one bar before a chord change; the rest start on a chord change. A company's time out is a
median 21 bars at 60 BPM.

**His rhythm split, on one bar and on two.** A long note is 5 sixteenths or more. "15 - 25% of the remaining
percentage" is read as a share of what is left (read as points, 88 % of short-led worlds fit no long note in a bar).

| Leader | Worlds | One bar: long / short / rest, sixteenths | Two bars: long / short / rest |
|---|---|---|---|
| Long notes | 50 % | 8–11 / 4–7 / 1–2. Two different long lengths fit in 23 %. | 16–23 / 7–14 / 1–4. Three different long lengths fit in 77 %. |
| Short notes | 30 % | 4–7 / 8–11 / 1–2. No long note fits in 24 %. | 7–14 / 16–23 / 1–4. Two different long lengths fit in 45 %. |
| Rests | 20 % | 5–8 / 1–2 / 6–10. One long note. | 10–16 / 2–5 / 13–19. Two different long lengths fit in 94 %. |

**The notes the twelve chords use.** By the chords that hold each: D 10, C 9, G 8, F 6, A 5, B 5, Bb 4, Ab 3, Eb 3,
E 3, Db 2, F# 1.

**An index does not carry a note.** D's best slot holds D on 5 of the 12 chords, C's on 5, G's on 4, F's and A's on
3. No slot holds one note on more than 5 chords.

**A tune built from the commonest notes, each bent to the closest chord note where a chord lacks it:**

| The tune draws on | Plays as written | Shape holds |
|---|---|---|
| The 3 commonest (D C G) | 75 % | 100 % |
| The 5 commonest (adds F A) | 63 %, or 71 % with the commoner notes picked more often | 94 % |
| The 8 commonest (adds B Bb Ab) | 52 %, or 67 % picked that way | 88 % |

Every bend is one or two semitones (with five notes: 17 of one, 5 of two). About a third of bends are ties, with two
chord notes equally close. "Shape holds" is the direction from one tune note to another, ties sent down: it never
turns upside down, and where it does not hold, two notes have become one. For comparison, the direction between two
slots holds on 65 % of chords, so a slot tune changes shape with most chord changes. "Picked more often" uses the
generator's own front-weighting, `NOTE_INDEX_WEIGHTS`.

A made-up tune, D G C F A, on each chord, bent notes in bold, ties sent down:

| Chord's notes | The tune sounds as |
|---|---|
| C G E D B | D G C **E** **G** |
| C G F D A | D G C F A |
| D A F C | D **F** C F A |
| F G B D | D G **B** F **G** |
| G D B A | D G **B** **G** A |
| A D C G E | D G C **E** A |
| Bb D C G F | D G C F **Bb** |
| Bb Eb C G F D | D G C F **Bb** |
| Ab Eb C G D | D G C **Eb** **Ab** |
| Db F C Ab Bb | **Db** **Ab** C F **Ab** |
| B F# D# C# A | **C#** **F#** **B** **F#** A |
| E C G# D Bb B | D **G#** C **E** **G#** |

**What "harmonized" sounds like.** The interval between a note and its harmony, over the twelve chords:

| Rule | A third, fourth or fifth away | A second or a tritone away | The same note |
|---|---|---|---|
| The draft: the slot index up or down one or two | 70.5 % | 25.6 % | 3.8 % |
| Two chord notes up or down in pitch (`stepInPalette`) | 90.2 % | 9.9 % | 0 % |

One chord note up or down is a second 55 % of the time, so it is a neighbour and not a harmony.

**The dip.** 10 % of the Volume slider is 4 dB (the taper spans 40 dB). 10 % of gain is 0.9 dB, which will not be
heard. Monitor Mode's Highlight dips the others by 10 dB.

**Who is out, and who can sing.** 5.4 to 6.0 robots sound on average (2 to 9 between the 10th and 90th percentile),
and at most four on a phone (the Light tier). A robot's floor is the shortest note, in sixteenths, its attack can
climb at the theme's top tempo. Over the 1,452 robots of the 121 sim worlds (roadmap 92's Results):

| Floor | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Robots | 443 | 196 | 169 | 214 | 144 | 167 | 119 |

So 31 % can speak a sixteenth, 44 % an eighth and 70 % a quarter. The other 30 % speak only notes longer than a
quarter.

## What exists (verified against the code, 2026-11-27)

- **One place decides what a robot plays in a measure:** `entriesOnStep` in
  `src/engine/audioEngine/melodyRegistry.ts`. Today it picks the home melody or the journey's developed one.
- **The engine already resolves what a tune needs.** `stepNotes` in `src/engine/AudioEngine.ts` reads each event's
  slot from the measure's palette, moves it `pitchStep` chord notes when the event has one, and sounds `sixteenths`
  for a length with no note name (5, 6, 7 sixteenths). The trigger and the note cloud's early announcement both read
  it, so they cannot disagree.
- **The chord table is one constant for every world:** `HARMONY_PALETTES` in `src/engine/harmonySystem.ts`, twelve
  entries of eight note names, two measures each. So "the notes the chords use most" is the same list in every world
  today.
- **A trip is counted on the journey's shares** (`tripOfNext` in `src/engine/melodyJourney.ts`), so every robot on one
  journey counts alike. No export gives a trip's first and last measure yet. `journeyTurns` gives the turns.
- **A ramped dip exists.** `busGainTarget` in `AudioEngine.ts` is the one target every bus-gain write uses: the
  Volume taper and headroom trim, times Highlight's dip, times the station fade.
- **Pitch Repeat and Note Variance do not carry over as built.** Pitch Repeat copies a tiled motif's first cell onto
  its later cells (`computePitchLockPlan`), and this tune has no cells. Note Variance at 8 draws all eight slots before
  any repeats.
- **Freelancers come and go on the fleet journey's turns**, companies on their own journeys' turns
  ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#the-plan-roadmap-94)).
- **The Audio Load Budget admits robots first come, first served**
  ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#audio-load-budget)), so on a phone a singer has to be one of the four sounding.

## Recommended direction

**The tune is a set of notes that holds still while the chords move.** Each world gets one two-bar tune from its
coordinates. Its rhythm comes from Crawford's long, short and rest shares and his syncopation rule. Its notes come
from the notes the chords use most, the commoner the likelier. On each chord a tune note plays if the chord holds it,
and otherwise bends to the closest chord note, by a semitone or two. Measured, that keeps most of the tune as written
and keeps its shape, which is what "a tune I'd know again" needs. It replaces both the draft's slot notes and Claude's
earlier suggestion of a pitch-step shape.

**The letter stays out of the data.** The Melody Logic guardrail says melodies store note indices, never pitch
strings. So the tune stores positions in the chord table's most-used list (0 is D today), and the letter is looked up
from the table. For each chord the engine is handed an ordinary array of slot indices: Crawford's "replace the index
for that note for the length of the chord", worked out for every note on every chord, once per world. Nothing stored
holds a pitch, the tune is a pure function of the coordinates and the chord table, and it follows the table if the
chords ever become editable or seeded.

**The presentation changes with the fleet's trips, and some trips have no tune.** Who sings, and how, is drawn once per
trip and changes only on a trip's first measure, a turn of the journey, where freelancers also come and go. "No tune"
is one of the draws, and the dial sets how many trips carry it. It is built as three features, the tune first, because
everything else rests on one untested thing: whether a robot singing this tune a few decibels up is heard as the tune.

## The three features

### A. The tune and one singer (first; Crawford's yes, 2026-11-27)

In:

- The two-bar tune: the rhythm rules, the notes from the chords' most-used list, the bend to the closest chord note.
- One robot sings it for a trip, a different robot each trip. Some trips have no tune.
- The first entry after a passage without it is stated in the clear: the others drop well back for it.
- The dip: the others sit lower while a robot sings, tuned by ear.
- The dial in Fleet Params, saved and linked like any fleet setting.
- A switch for listening while it is tuned (force the tune on, pick the singer), behind `DEV_TUNING`.

Out: every presentation with more than one singer, harmony, a strip that shows the tune, any mark on the singer.

It has to leave room for the rest. The tune is a list of one-bar cells, so its length is data. Each bar is read against
its own measure's chord through the harmony lookup, and which bar plays is counted on the tune's own cycle, never from
a chord's first measure, so nothing assumes a chord holds two measures. And a presentation is a pure rule from the
trip, the measure and who is out to who sings which bar.

### B. Presentations picked by the trip (second)

Crawford's ten types, restated for one two-bar tune (the restating is Claude's, for this feature's interview). With
one tune, its first bar is the question and its second the answer, so the types that set the primary against the
secondary become call and response, and the two "secondary chorus" types fold into the others.

| His type | Restated | Needs out at once |
|---|---|---|
| Alternating | One robot sings the tune on every other chord and its own melody between. | One robot |
| Duet | One robot sings the question, a robot of another company the answer. | Two robots of different groups |
| Growing chorus | A company sings the tune as one; half of it moves to its parts partway through the trip. | A company |
| Static chorus | One member sings the tune, the rest sing their parts. | A company |
| Mixed chorus | One company sings the question, another the answer. | Two companies |
| Wandering | A different robot each time through the tune, in a seeded order that skips whoever is home. | Two robots or more |
| Sparse | The tune stated in the clear at the trip's edges, by different robots. | One robot |
| (none) | No tune this trip. | Nobody |

The trip's side, depth and length weight the draw, with his front-weighted seeded list behind it.

### C. Harmony parts (third)

A robot's part is the tune two chord notes above or below the note the lead is sounding, seeded per robot and kept. It
arrives with the chorus presentations, and a part never sounds without its lead.

## What comes next (2026-11-29)

Feature A is built as its spec's §8 records. Every lead now comes from the order, and a slow lead ties away what its
attack cannot reach (Gate B, "Let slow robots lead too", "Order, ties away").

**Crawford's next idea** (2026-11-29, his words): variations of the two-bars-on, two-bars-off cycle come next, and "at
that point i think i'll silo out slow robots to play only during certain variations". Interviewed
2026-11-29: four presentations (alternating, duet, wandering, sparse), picked per span, and a slow robot never gives a
span its first hearing. The [intent](../intent/world-melody-b.md), the [spec](../specs/WORLD_MELODY_B.md) and the
[plan](../tasks/WORLD_MELODY_B.md) are the record.

**The order (Claude's recommendation, 2026-11-29; he asked for it to be recorded):**

1. **Feature B, interviewed with the cycle variations as its first slice.** A variation of the cycle is a
   presentation (B above), so the variations and where slow robots sit in them are B's opening question, not a
   separate piece of work. The ten types in B's table are the rest of B, for the same interview or later slices.
2. **Feature C, harmony parts,** after B: a chorus is a presentation, so C stands on B. It gets its own interview.
   **Interviewed 2026-12-01** with the three chorus types as one feature: the [intent](../intent/world-melody-c.md) is
   the record, the [spec](../specs/WORLD_MELODY_C.md) (written and approved the same day) fills its gaps, and the
   [plan](../tasks/WORLD_MELODY_C.md) (the same day, 26 tasks) orders the build. Where it differs from C above (a part is a role, not one interval: a lead, a second chair at 90 / 7 / 3
   for two, one and no chord notes away, a third chair at 35 / 25 / 40 for three, four and five; a part may sound
   without its lead in wandering; the mixed chorus trades bars rather than overlapping), the intent stands.

**Loose ends from A, for B's listen:**

- No phone listen is recorded for A's Gate B. A phone sounds four robots (the Light tier), so who can sing differs
  there.
- The bends on the Db and B chords and the statement in the clear were not noticed at Gate B ("Didn't notice").
  Either they work unheard or they want more weight; a listen aimed at each would tell.
- The dial's copy is stand-in: the label "Melody", its help line, its line in the Pacing and World intros (backlog
  62's content pass).

**A constraint for B's spec:** chords are to vary in length later (roadmap 90). A reads a chord boundary only through
`nextChordStart` and counts its cycle in bars, so B's presentations should be written in cycles and bars too, never as
"every other chord".

## Leans (Claude's, unconfirmed)

- **The rhythm shares are spread over both bars,** where they have room, and bar 2 is an answer made from bar 1 (the
  same rhythm with a new ending, say), not a second draw.
- **Pitch Repeat becomes the chance a note repeats the one before; Note Variance becomes how many of the common notes
  the tune draws on.** Both seeded per world.
- **A tie goes to the chord note the tune is not already using, else down.**
- **The first trip never carries the tune,** so a world opens on its texture.
- **A trip of 4 measures or fewer carries on with the presentation before it.**
- **A trip that opens with a drop** starts a bar before a chord change; the tune waits for the chord change.
- **The singer comes from a seeded order of the robots:** the first that is out and sounding. If it goes home or loses
  its slot mid-trip, the next takes over. This replaces wandering's "least played", which needs a running count.
- **The dial is the share of trips that carry the tune,** seeded per world from the theme's band.
- **The dip starts near 4 dB** and goes through `busGainTarget`, as a fourth factor, ramped. With a Highlight on, the
  deeper of the two applies, not the sum.
- **A slow singer ties away the notes its attack cannot reach,** so it sings the tune's long notes. The other ways:
  cast only robots that can speak the tune, or make an eighth the tune's shortest note.
- **The tune is sung as written:** not developed by the singer's journey, no rests or accents stamped on it, no motif
  accent. Humanize and Dynamics are the singer's own.
- **Harmony as parts** (feature C), not the draft's per-note nudge.
- **The melody is built before chords of variable length** (Crawford asked which should come first, 2026-11-27). In
  the code a chord's length is one constant read by one function, `paletteForMeasure`, which has one caller, and the
  tune reads chords only through it, a measure at a time. The larger work in variable lengths is elsewhere: where the
  lengths come from, and the journey's turns, which are counted in even measures so that they land on chord changes,
  with the companies' comings and goings on them. Hearing the tune first should also say what chord lengths ought to
  be: a whole number of tunes, or not. One rule is left for then: what the tune does on a chord of one or three bars
  (carry on across the change, start again with the chord, or stretch).

## Key assumptions to validate

- [ ] **Must be true: one robot singing this tune a few decibels up is heard as the tune.** Feature A is the test, by
  Crawford's ear, on desktop and on a phone.
- [ ] **Must be true: its singers can speak it.** Seven robots in ten cannot speak a sixteenth at the top tempo. Count
  the floors of the robots that are out, world by world, and listen to a slow singer on the tune's long notes alone.
- [ ] **Should be true: tunes from the same few notes differ enough between worlds.** The chord table is the same
  everywhere, so rhythm has to carry the difference. Hear twenty worlds' tunes back to back before feature B.
- [ ] **Should be true: the bends sound like the tune leaning, not like a wrong note,** most of all on the Db and B
  chords, where most of it slides a semitone.
- [ ] **Should be true: a trip is a good length for a section.** One in seven is 4 measures or fewer.
- [ ] **Should be true: the cast is there when a presentation wants it.** One row of the shift sim can count how often
  each of feature B's presentations can be cast, at Full and at Light.
- [ ] **Might be true: a few decibels is enough.** If not, the statement in the clear and the singer's register are
  the next levers.

## Not doing (and why)

- **All ten types in the first feature.** Ten casting rules in front of an untested tune, and no way to tell whether a
  bad result is the tune or the type.
- **Slot notes "as robots get them".** A slot tune changes shape with most chord changes; the rhythm would be all that
  stays.
- **A pitch-step shape** (Claude's first suggestion). It keeps the contour and moves the notes with every chord.
  Crawford's construction keeps the notes, which is the stronger form of "I'd know it again".
- **A letter stored on the melody.** The guardrail; the letter is looked up from the chord table.
- **Two separate one-bar melodies.** One two-bar tune for now (Crawford).
- **Wandering's running count of who has sung.** A seeded order gives the same fairness and needs no history.
- **A harmony heard without its lead.** The draft's wandering type allows it; it works against knowing the tune.
- **A say in who sings, per robot or per company.** One fleet dial (Crawford).
- **A thirteenth voice for the lead.** The robots sing it; no new audio nodes.
- **Turning the others calm to make room.** It would override journeys the fleet is on. The dip and the statement
  first.
- **A strip that shows the tune, or a mark on the singer.** The strip waits for backlog 65 and the layout work; a mark
  on a robot's body would need the Visual Mapping guardrail changed. The note cloud already draws whatever the singer
  plays.
- **A chord table per world.** Roadmap 90 and backlog 7. The tune is worked out from the table, so it follows.

## Edge cases found so far

For the spec. Each first cut is Claude's.

The tune:

- A chord lacks a tune note: the closest chord note (Crawford). A tie: the lean above.
- Two tune notes land on one chord note (6 % of pairs with five notes): accepted, and avoided where a tie allows.
- A bend crosses the octave line (C down to B): the octave moves with it.
- A tune wider than its singer's octave range: placed by whole octaves, then folded at the range's edge.
- A share that rounds to less than a long note: on two bars the probe never found one.
- Chords of variable measure length, later (Crawford): each bar is read against its own measure's chord, so a change
  mid-tune bends bar 2 to the new chord. Whether the tune's length should follow the chord's is open.

The presentation:

- A trip of 4 measures or fewer, a trip that opens with a drop, the first trip: the leans above.
- The singer goes home, is muted by the user, or loses its slot on a phone: the next in the order. Nobody eligible: no
  tune until someone is.
- A Solo is on: the user's monitor mode wins; the tune is heard only if its singer is soloed.
- A singer on its way home keeps singing through its station fade; the next singer starts on the turn.
- A Click Track robot is never cast.
- A robot moved between companies mid-trip: the cast is read from the roster each measure.
- A tempo change, a power-off pause, a jump to a measure
  (backlog [86](../todo/archive/backlog-archive.md#86-world-move-the-whole-world-to-a-measure)): the tune and the trip are functions
  of the measure, so nothing moves.

The engine:

- The early announcement and the trigger must read the same cast for a measure: both go through `stepNotes`.
- The tune's twelve per-chord arrays are built once per world, not per step.

## Open questions

For the interview on feature A, in rough order. All eleven were asked or settled on 2026-11-27; the answers are in the
[intent](../intent/world-melody.md).

1. Within a trip that carries the tune, does the singer sing it on every chord, or on every other chord with its own
   melody between?
2. Who sings: any robot that is out, or freelancers first, as the draft's alternating type had it?
3. How bar 2 is made: an answer built from bar 1, or drawn on its own. And whether the shares spread over both bars.
4. What "down beats" means in the syncopation rule: the first beat of a bar, or any of its four beats.
5. How far the others drop for the statement in the clear: nearly silent, or only well back.
6. The dial: its name, what its range means, and whether it is seeded per world.
7. Whether the singer's journey still shapes how the tune is played (louder and shorter when busy, quieter when calm).
8. A slow singer: tie away what it cannot speak, or never cast it.
9. Whether Pitch Repeat and Note Variance mean what the leans say.
10. Whether a listener should be able to see who is singing.
11. What the feature is called in the app.

For later features: whether a separate secondary tune comes back (B); the restated types (B); parts against the draft's
nudge (C); whether the tune's length follows a chord's length once chords vary (roadmap 90).
