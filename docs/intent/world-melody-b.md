# Intent: The World Melody, feature B (first slice) — four presentations, and slow robots kept off the first hearing

Confirmed via `interview-me` on 2026-11-29 (ten questions, each guess confirmed or corrected, then the restate:
"correct, write the intent file"). Ahead of a `spec-driven-development` pass. It covers the first slice of roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots)'s second feature,
presentations picked by the trip ([the idea](../ideas/world-melody.md#b-presentations-picked-by-the-trip-second)), as
Crawford scoped it on 2026-11-29: "variations of the two-bars-on, two-bars-off cycle", and "at that point i think i'll
silo out slow robots to play only during certain variations". Feature A, which this stands on, is built and merged
(PR #662): its [intent](world-melody.md), its [spec](../specs/WORLD_MELODY.md) (§1.18 and §8, "As built") and
[MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-world-tune-roadmap-95).

He brought his original ten types to the interview ("not set in stone, and i'm open to adding/rethinking more
ideas"); the four below are the ones that need no harmony. Where a line is Claude's and not something Crawford ruled
on, it says so.

## Outcome

A carrying span no longer always presents the tune the same way. It picks one of four presentations (alternating,
duet, wandering, sparse), and a slow robot is kept from giving a span its first hearing of the tune.

Today ([tunePresentation.ts](../../src/engine/tunePresentation.ts), `tuneLeadAt` in
[AudioEngine.ts](../../src/engine/AudioEngine.ts)) there is one presentation: a carrying span is cut into cycles of
four bars from its first, the tune's two bars then two of the lead's own; the lead is the first robot of `tuneOrder`
that can sing, chosen once a cycle and kept; and the order turns only between carrying spans, so one robot leads every
cycle of a span unless it stops being able to sing. A slow lead ties away what its attack cannot reach (Gate B: "Let
slow robots lead too", "Order, ties away").

## Why now

Feature A is built and heard. At Gate B the cycle "works as is", and Crawford's next idea was variations of it, with
slow robots siloed once there are variations to silo them into.

## Behavior

### The tune as two melodies

- **The two bars are two one-bar melodies: the primary (bar 1) and the secondary (bar 2).** A presentation calls on
  each by itself. "We should think of this one as two one bar melodies though (one primary, one secondary), as chords
  will not always neccesarily be two bars long in the future." The tune itself does not change.
- **Presentations are written in bars and cycles, never in chords.** Chords will vary in length later (roadmap
  [90](../todo/roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts)).

### The four presentations

- **Alternating: today's cycle, unchanged.** A cycle of four bars: the primary, the secondary, then two bars of the
  lead's own melody. His draft's "every third or fourth time it plays the secondary" is dropped ("fine for this
  particular variant").
- **Duet: two robots, overlapping.** A robot sings the primary on every bar of the span. A robot of another group (a
  different company, or a freelancer against a company robot) sings the secondary over it on every second bar. So bar
  by bar: the primary alone, the primary with the secondary, and again. Neither plays its own melody in the span. The
  primary's robot is quick; the secondary's may be slow, since the primary has been heard whole by its first bar.
  Crawford chose overlapping over trading the bars ("overlapping"), knowing the two bars were drawn as one line and
  may clash on some chords: his ear judges that at the gate.
- **Wandering: a different robot each bar.** Every bar of the span is sung, by the robot that has sung least so far in
  this span, ties going to the seeded order. Each bar is a seeded roll: two in three the primary, one in three the
  secondary. The span's first bar is the primary, sung by a quick robot. "Least played this journey" is counted from
  the span's start, so it is still a pure read: the same world gives the same singers at the same bar. His draft's
  33 % chance of a harmony is left for feature C.
- **Sparse: the edges of the span only.** The primary on the span's first bar and the secondary on its last, by two
  different quick robots; every bar between is everyone's own melody. The dip holds on those two bars only. A span of
  one bar sings only the primary.

### How a span picks one

- **Span 0 is always alternating,** so a world opens on its plainest statement.
- **Every later carrying span rolls on a front-weighted list of the four, seeded per world** (his draft's
  "front-weighted seeded list").
- **A presentation that cannot be cast when its span starts falls back to alternating.** Duet needs two robots of
  different groups; wandering needs two or more.
- **The trip's side, depth and length do not weight the draw.** (Claude's old lean, dropped for this slice.)
- Which spans carry the tune is as today: the dial, the span rolls, span 0 on whenever the dial is.

### Slow robots

- **Slow is per world.** A robot is slow when its version of this world's tune ties away a note: its floor
  (`developmentFloor`, as the tune reads it today) is longer than the tune's shortest note. A world whose tune has no
  sixteenths lets a floor-2 robot sing first. Not a fixed floor, which would bar most robots in every world.
- **A slow robot never gives a span its first hearing of the tune.** That protects "a tune I'd know again": a slow
  robot's version is the tune thinned. So a slow robot may be duet's secondary or sing a later bar of wandering, and
  never sparse.
- **When no quick robot can sing, a slow one leads anyway,** as today. Quick robots come first, but that never leaves
  the tune out (Gate B's "Let slow robots lead too"; the first listen's "too long to wait").

### How it is heard

- **The statement in the clear stays:** the others drop to the clear level on the first tune bars of a carrying span
  that follows one without the tune, whichever presentation that is. (Claude's guess in the restate, confirmed with
  it.)
- **The dip holds wherever a robot is singing the tune,** as today, except sparse, where it holds on its two bars
  only.

## Style / constraint

- **"A tune I'd know again" is still the measure,** judged by his ear at a gate the spec names.
- **The same world at the same bar plays the same thing.** Which presentation, who sings and which melody are pure
  functions of the world's key, the dial, the measure and who is out. Wandering's "least sung" is counted from the
  span's start, not kept as history.
- **Nothing assumes a chord holds two bars;** everything is counted in bars and cycles on the one music clock, with
  `MIN_LEAD`, through `stepNotes`.
- **No new audio nodes;** the dip rides the existing bus gains, ramped.
- **The Melody Logic guardrail holds:** the tune stays places in the chord table's commonest notes, played as slot
  indices worked out for each chord.
- **The robot lifecycle may move later.** "When the time comes i'm ameniable to updating the robot lifecycle timing as
  needed", so casting is not bound to who is out today forever. Not part of this slice.
- Pre-v1: no "keep the existing sound" clause.

## Out of scope

- **The six chorus types** (primary, secondary and mixed; growing and static) and **any harmonized version or part**,
  wandering's 33 % harmony roll included. Feature C.
- **The trip weighting the draw** (its side, depth or length).
- **Chords of variable length.**
- **Any change to the tune itself, or to the dial** (its band, its seed, its copy).
- **Anything on screen.** No mark on a singer, no word for the presentation.
- **Changes to the robot lifecycle** (open later, his word).

## Known implementation notes (not yet spec'd; Claude's)

- **More than one singer.** Today a measure has one lead (`TuneLead`, kept per cycle) and the dip exempts one robot
  (`tuneDip.leadId`). Duet has two at once; wandering changes singer every bar, so a lead is chosen per bar there, not
  per cycle.
- **A melody that crosses the bar line.** A's long notes may cross from bar 1 into bar 2. Sung as one-bar melodies
  (duet's primary on every bar, wandering's single bars), what a note hanging past its bar does is the spec's: cut by
  the next bar's first note, as a voice already is, or kept inside its bar.
- **Who counts as another group** for duet: a different `companyId`, a freelancer counting as a group of its own.
  Claude's reading; whether two freelancers may duet is open.
- **"Quick" when casting** is read at the first hearing's bar (canSing, plus the per-world slow test). Whether a quick
  robot later in the order is preferred over a slow one earlier, or the slow test only reorders, is the spec's: the
  ruled behaviour is that a slow robot gives the first hearing only when no quick robot can.
- **The front-weighted list's weights** are not set. The spec proposes them, and the gate hears them.
- **The fallback** is decided once, when the span starts. What happens when a duet's second robot leaves mid-span is
  the spec's (the next that can sing takes the part, as A's lead does).
- **Phones.** The Light tier sounds four robots, so a duet's two singers are half the voices; casting at Light wants a
  measurement, as A's did.
- **Measurements for the spec:** how often each presentation can be cast at span start, Full and Light; how often no
  quick robot is out at a first hearing; the share of robots that are slow by the per-world test, over the 121 sim
  worlds.
