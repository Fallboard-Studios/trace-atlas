# Intent: The World Melody, feature C — the chorus presentations and harmony parts

Confirmed via `interview-me` on 2026-12-01 (nine questions, each guess confirmed or corrected, then the restate:
"correct, write the intent file"). Ahead of a `spec-driven-development` pass. It covers what is left of roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots): the three chorus types that
were the rest of feature B, and feature C's harmony parts, which every chorus needs, so the two are one piece of work
([the idea](../ideas/world-melody.md#c-harmony-parts-third)). It stands on feature A ([intent](world-melody.md),
[spec](../specs/WORLD_MELODY.md), merged PR #662) and B's first slice ([intent](world-melody-b.md),
[spec](../specs/WORLD_MELODY_B.md), merged PR #664): the four presentations alternating, duet, wandering and sparse,
picked per span, with the tune's two bars as two one-bar melodies, the primary and the secondary.

Where a line is Claude's and not something Crawford ruled on, it says so.

## Outcome

A company out together sings the world's tune as one body, in roles: a lead on the melody and chairs on seeded
harmony parts. Three chorus presentations join the span's draw (static, growing, mixed), and wandering gets its roll
to a lone part.

Today a measure's cast holds at most two parts (`TuneParts` in
[tunePresentation.ts](../../src/engine/tunePresentation.ts)), and a part is only which bar of the tune a robot sings:
the primary, the secondary, its own melody or a rest. The registry swaps that bar in for the robot's own entries, at
its own floor and register ([melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts), `tuneOnStep`). A
harmony is a new kind of part: a bar of the tune plus a chair's interval rule, worked out from the lead's notes on
that chord.

## Why now

A is built and heard, B's first slice is built and heard, and the loudness floor (backlog 96, PR #667) settled how a
singer sits over the fleet. The three chorus types are what is left of B, and each needs parts.

## Behavior

### A harmony part

- **A part is the lead's melody moved along the chord's notes, note by note.** The interval is counted in chord notes
  (positions in the measure's palette), never in semitones, and the chord table's eight notes do not wrap: a note with
  no room in one direction has none.
- **The direction, up or down, is seeded per robot.** (Claude's reading of "steps away"; confirmed in the restate.)
- **Each note's interval is a seeded roll, seeded per robot and kept,** so a robot's version of a part is the same
  every time it sings it (his glossary: "seeded and the same for the same robot each time").
- **A part follows its lead bar for bar:** on the primary it harmonises the primary, on the secondary the secondary.
  The rhythm is the tune's, at the robot's own floor (a slow robot ties away, as a slow lead does).

### The roles

- **Lead:** sings the melody as written (its bar of the tune, as today).
- **Second chair:** two chord notes away 90 % of the time, one away 7 %, the lead's own note 3 %.
- **Third chair:** three to five chord notes away: three 35 %, four 25 %, five 40 %. "Five steps away is far less
  likely to be available", so when there is no room for five it tries four, and when there is no room for four it goes
  to three.
- **More members fill the roles round robin:** lead, second, third, lead, second, third. A second robot on the lead's
  role **doubles the melody as written** (the lead role is fixed: "sing the melody", and more melody serves "a tune I'd
  know again"). A second robot on a chair role **gets its own seeded roll**, so two second chairs can differ, thickening
  the chord rather than doubling a line.
- **Roles are dealt quick members first.** The lead is quick whenever the company has a quick member; slow members
  take chairs and sing their part thinned, tying away at their own floor. A company with no quick member still sings
  its chorus with a slow lead, as a slow robot leads today when no quick one can. The slow test never bars a company
  from being cast.

### The three chorus presentations

Every chorus sings on alternating's cycle: the tune's two bars (the primary, then the secondary), then two bars of
everyone's own melody. The parts follow the lead through both bars. This folds his draft's primary and secondary
chorus types into one: the secondary is half of what every chorus sings.

- **Static chorus:** one company, in its full arrangement, for the whole span.
- **Growing chorus:** one company. Everyone opens on the melody as written, for the first cycle or two. Then members
  peel off to their roles one at a time, third chairs last, until the company sits in its full arrangement for the
  rest of the span. The number of steps comes from the span's length, so a long span grows slowly and a short span in a
  bar or two. A span too short to grow is a static chorus. Both the melody-only opening and the arrival at the full
  arrangement are to be heard: the tune first, then the thickening.
- **Mixed chorus:** two companies. Company A sings the primary in full arrangement; company B answers with the
  secondary in full arrangement; between, both sing their own melodies. (His change in the interview, from the draft's
  simultaneous primary and secondary: "Company A should sing the primary melody in full harmony, then Company B should
  sing the secondary melody in full harmony. when not singing in harmony they can sing their regular melodies.")

### Wandering's lone part

- **A part may sound without its lead.** In wandering, once a bar's singer is chosen, a seeded one-in-three roll sends
  it to its **second-chair part** instead of the tune, so for that bar the tune is heard through one robot's harmony of
  it (his draft's 33 %, left for C by B's intent).
- **Never on the span's first bar,** which is the first hearing.
- **Alternating, duet and sparse stay as they are** in this feature ("correct for now"); a lone part "might be added to
  existing variants" later.

### Casting and fallback

- **Two members out is a chorus:** a lead and a second chair is already "singing together", and the third chair
  arrives whenever a third member is out.
- **Mixed needs two companies of two or more out at once.** Rare on the Full tier and nearly never on a phone, today.
- **A span whose draw cannot be cast falls back to alternating,** as the four presentations do, decided once at the
  span's start.
- **Casting is written against who is out, not tuned to today's numbers:** "i also plan on revamping the lifecycle
  timing so this is less of an issue in the future."

### How it is heard

- **Three tiers.** The lead alone gets the singer's lift (the loudness floor's 3 dB over the loudest robot that is not
  singing), so the tune as written stays on top of its own harmony. The chairs are exempt from the dip and sit at their
  natural level, under the lead and over the fleet. Everyone not in the chorus dips, as today.
- **The statement in the clear stays** as B left it, whichever presentation a span draws.

## Style / constraint

- **"A tune I'd know again" is still the measure,** judged by his ear at a gate the spec names. At the gate: the tune
  stays recognisable under its own harmony, a growing chorus is heard to thicken, and the mixed chorus is heard as a
  call and an answer between two companies.
- **The same world at the same bar plays the same thing.** Which presentation, who is in it, each robot's role and each
  note's interval are pure functions of the world's key, the dial, the measure and who is out.
- **Nothing assumes a chord holds two bars;** everything is counted in bars and cycles on the one music clock, with
  `MIN_LEAD`, through `stepNotes`.
- **The Melody Logic guardrail holds:** the tune stays places in the chord table's commonest notes, played as slot
  indices worked out for each chord, and a part is a move along those slots, never a letter.
- **No new audio nodes;** the lift and the dip ride the existing bus gains, ramped.
- Pre-v1: no "keep the existing sound" clause.

## Out of scope

- **Lone parts in alternating, duet or sparse.**
- **Any change to the tune itself, or to the dial** (its band, its seed, its copy).
- **The robot lifecycle's timing** (his separate revamp, later).
- **Anything on screen.** No mark on a singer or a chorus, no word for the presentation.
- **Phone casting measurements** beyond what the spec asks for.
- **Chords of variable length** (roadmap 90).

## Known implementation notes (not yet spec'd; Claude's)

- **The cast grows from two parts to a company.** `TuneParts` (first, second) becomes a list of parts, each with a
  robot, a bar and a role; the mixed chorus casts two companies, the growing chorus a role per member per cycle.
- **A member leaving mid-span:** the next member of the company that can sing takes the role, as duet's second does
  today. Whether the roles re-deal (so the lead stays filled) or the empty role is simply skipped is the spec's.
- **The draw's weights** over seven presentations (his front-weighted seeded list) are the spec's; the gate hears them.
- **How many steps a growing chorus takes,** and how many cycles its melody-only opening lasts, are the spec's, read
  from the span's length in cycles.
- **Where a chair's interval has no room in its seeded direction** (the chord's eight notes do not wrap), whether it
  tries the other direction or falls to the next interval down is the spec's; the third chair's five, four, three
  order is his.
- **The loudness floor's singer lift** is one robot's today (`singerLifts`); the spec says how the lead is told apart
  from its chairs, and how a chair is exempt from the dip without the lift.
- **Phones.** The Light tier sounds four robots, so a chorus of three is most of the voices; casting at Light wants a
  measurement, as B's did.
- **Measurements for the spec:** how often a company of two or more is out at a span's start, and two companies, Full
  and Light, over the 121 sim worlds; how many bars the median carrying span gives a growing chorus; how often a
  chair's interval has no room in a direction, per chord.
