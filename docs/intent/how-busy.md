# Intent: How Busy — a song's intensity map sets who is out and how developed they play

Confirmed via `interview-me` on 2026-12-04 (ten questions, each guess confirmed or corrected, then the restate:
"sounds good, write the intent file"). Ahead of a `spec-driven-development` pass. It is step 3 of
[songs and sections](../ideas/songs-and-sections.md#scope-in-order), Stage 3 of [plan.md](../todo/plan.md) and
roadmap [100](../todo/roadmap.md#100-how-busy-a-songs-intensity-map-sets-who-is-out-and-how-developed-they-play).
The idea doc holds what Crawford decided before the interview; this file holds what the interview added and what
step 3 builds.

Where a line is Claude's and not something Crawford ruled on, it says so. The restate listed eight assumptions as
Claude's own, and his "sounds good" answered the whole message without naming any of them: they are marked
"Claude's assumption" below and the spec puts each in front of him again.

## Outcome

How busy the music is follows the song. Each song rolls a **song map**, each section rolls a **section map** that
loosely follows it, and a section's **rating** on each bar sets two things: how many groups are out, and how
developed each one plays. The journeys' random walks go, and the Journey control with them.

Today each robot's development is a seeded walk from measure 0, keyed on the world and the robot's Journey setting
(Own, Company or Fleet), that knows nothing of the song
([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-melody-journey-roadmap-92),
[melodyJourney.ts](../../src/engine/melodyJourney.ts)). A section casts one group and every chorus of a song has the
same robots, chords and length ([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-cast)), so the only thing that could make a
last chorus fuller than a first is the walk, and the walk is as likely to make it thinner.

## Why now

Stage 1 made the sections and Stage 2 gave a company its tune. Both intents left development alone ("the journeys'
walks, Journey and Max Intensity are untouched"). So a song now has a form and a tune, and no arc: nothing makes it
build, hold or wind down.

## The words

The names below are the ones this file, the spec and the code use. Claude suggested them after the interview, where
four of Crawford's words turned out to mean something else in the app already, and he took them all: "i like all of
your suggestions, let's use them." His quotes further down keep his own words.

| Name | What it is | His word in the interview | Why it was renamed |
|---|---|---|---|
| **The song map** | A song's intensity as a line of two to four points | "intensity map of the song", "the song intensity guide" | The Guide is roadmap 51's teaching branch |
| **A section map** | A section's own line, two points or three | "the section intensity map", "legs" | A leg is one swim of a robot's work loop ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md), `workLoop.ts`) |
| **The rating** | A section's number on a bar, 0 to 100, read off its section map | "intensity rating" | Kept |
| **A bracket** | One row of the table below | "intensity band" | A band is a theme's seeded range (`src/data/bands/`) |
| **Fullness** | One group's number, 0 to 100, from one note a bar to as busy as it goes | "sparse value", "sparse rating" | It read backwards: a sparse value of 100 was the least sparse |

- **"Density" is not used here.** He also said "density legs". Density stays the robot's control, the notes in its
  written melody.
- **"Intensity" keeps both its uses.** The rating is the section's intensity, and Max Intensity is how far one robot
  goes when its group's fullness is 100. The stored field keeps its name (`journeyMaxIntensity`) so saves and links
  still load; the spec confirms that. (Claude's suggestion, taken with the rest.)

## Behavior

### The song map

- **Each song rolls one.** "perhaps we should have some sort of intensity map of the song - most will start at low
  numbers and get more intense, but occasionally some will stagnate or even reduce, which will be largely influenced
  by theme."
- **Two to four points, usually two.** "the song intensity guide can have up to 4 points that the song generally
  follows, but usually it's just two."
- **Rolled, not written.** Claude guessed the build would be typed into each song order by hand, as the shapes and
  cast rows are. Crawford: "let's update this to rolled. we'll need to have some rules about it of course." So two
  songs on one order can fill out in different places.
- **The theme sets the odds, and the user sets nothing.** "it should be influenced by theme as well, but not user
  editable."
- **Nothing here is a fixed rule.** Claude offered "a chorus never comes back thinner" and "a song starts and ends
  thin" as rules. On the first: "usually this will happen, but it's not set in stone." On the second: "see item 1."
  Both are what the song map usually gives.
- **What a theme sets** is the odds of the song map's direction and how low and high it runs; Classic mostly climbs.
  (Claude's assumption.)

### The section maps

- **A section map loosely follows the song map.** "the song gets it's general map of intensity, then the legs of the
  sections loosely follow that map."
- **It has two points, and can go either way.** "legs can grow or shrink in density and i suppose should have two
  values to map that out."
- **A long section can have a third, in the middle.** "the section intensity map can have one point in the middle as
  well for the section to follow, but usually is just two. it should probably only have that third when a section
  will last for a long time."
- **Section types move at their own rates.** "it shouldn't always be a straight ramp from end to end, maybe verses
  get more intense at a different rate than choruses, as long as the average of the development matches the song
  intensity guide." Asked whether verses and the bridge may come back fuller or thinner: "yes, i expect this to be
  the case wtih the item 1 system."
- **The rating moves bar by bar** from one point of the section map to the next, and the small sections have maps
  too. (Claude's reading, in the restate.)

### The table

His rule, as he wrote it:

> song intensity level guide: up to 33% is just one company playing that intensity rating, up to 50% is up to 2
> companies who's sparse rating equals the intensity rating, up to 66% it can be up to three comapnies who's total
> sparse can be up to 50% more than the intensity rating, up to 75% it can be up to four companies whose total sparse
> can be up to 75% more than the intensity rating, and up to 100% it's up to four companies playing at the intensity
> rating. note that from 51% to 75% the multiple companies should have some variance, but nothing too lopsided, no one
> company's spare value should be more than double of any other company's sparse value. so it's dynamic, always
> slightly different, and allows for hopefully a lot of dynamic room

As Claude read it back, five brackets, "total" being the groups' fullness added together:

| Bracket (rating) | Groups out | Their fullness | Example |
|---|---|---|---|
| 0 to 33 | 1 | The rating | Rating 30: one at 30 |
| 34 to 50 | Up to 2 | Adds up to the rating | Rating 40: two at 20 and 20 |
| 51 to 66 | Up to 3 | Adds up to as much as 1.5 × the rating; uneven, none more than double another | Rating 60: three at 35, 30, 25 (total 90) |
| 67 to 75 | Up to 4 | Adds up to as much as 1.75 × the rating; the same limit on unevenness | Rating 70: four at 40, 32, 28, 22 (total 122) |
| 76 to 100 | Up to 4 | A smooth climb to every group at 100 | See below |

- **The top bracket is smooth.** Claude read "up to four companies playing at the intensity rating" as each group at
  the full rating, and pointed at the jump that makes at 76 (four groups from about 30 each to 76 each in one step).
  Crawford: "a smoother climb at the end would be better." How it climbs is the spec's; Claude's first cut is an even
  climb from where the groups stand at 75 (about a third each) to all of them at 100.
- **The 34 to 50 bracket is Claude's reading,** shown to him with its example and not struck: the two groups add up
  to the rating, so a second group changes the texture before it adds any density. The other reading is each group
  at the rating.
- **"Up to"** covers the roll and the world: a world with fewer groups has fewer out.

### Fullness

- **50 is the melody as written, 0 is one note a bar, 100 is as busy as it goes.** Claude's guess, confirmed
  ("correct") with its consequence in front of him: a company alone at the start of a song, at a rating of 25 or 30,
  plays its melody with about half its notes taken out, and the melody as written is first heard when a section
  reaches the middle of the scale.
  **Moved 2026-12-04, after the spec:** shown that his table then gave a melody as written only from a rating of
  about 80, he moved "as written" to **25** ("how's 25?"; [spec](../specs/HOW_BUSY.md) §1.6 and Q7). Read "50" in
  the bullets below as that point on the scale. A company alone at 25 or 30 now plays its melody as written.
- **The changes are the ones the app has.** Below 50 notes are tied away; above 50 notes are split, gaps filled,
  octaves jumped and pitches shifted ([melodyDevelopment.ts](../../src/engine/melodyDevelopment.ts)). Only what picks
  the amount is new.
- **A company's members share its fullness,** and a freelancer group's robots share theirs, each on its own melody.
  (Claude's assumption.)
- **Within one song a group develops along the same path each time,** so a chorus that returns is the earlier chorus
  with notes added or taken away. (Claude's assumption, from his 2026-12-02 line that a chorus is the same each time
  in a song "although they can be more or less developed as the song develops".)
- **The performance follows fullness** as it follows the journey's level today: shorter notes and deeper accents on
  the busy side, quieter notes on the sparse side. (Claude's assumption.)

### Who is out

- **More groups can be out at once.** Claude guessed "fuller" meant the same robots playing more notes. Crawford:
  "sometimes more companies can come out."
- **The section's own group is in front.** It is the group the section's type names today (the verse company on a
  verse, the freelancers on an intro), turned song by song as now, at full volume, whether it is a company or the
  freelancers. (Claude's guess, confirmed: "correct".)
- **A group that joins plays behind it, at about 75 %.** "when there's a company playing harmonies and more
  companies come out they should be at 75% volume (actual value tbd, but that's a start)." This changes roadmap 99's
  "nobody is dipped".
- **The freelancers count as one group.** A world with three companies reaches four groups; a world with two tops out
  at three, and nothing is invented to make a fourth. (Confirmed.)
- **Which group joins is rolled,** from the groups the section is not cast for. (Confirmed.)
- **A world with no companies keeps today's groups.** Crawford asked, and first leaned towards each freelancer as its
  own company ("might sound bad, though"). Claude pointed at the rule the cast has today, which deals the twelve
  robots into three groups of four, every third robot in roster order
  ([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-cast)), and he ruled after reading this file: "we'll go with the existing
  freelancer system, we don't need to change it." So the table counts those groups and tops out at three, and one
  company with freelancers is likewise three groups. The top of the scale is twelve separate melodies there, so a
  no-company world is one of the listens.

### Joining partway

- **A group can join in the middle of a section.** Claude assumed who is out would be settled on a section's first
  bar. Crawford: "i'm ok with a company joining mid section. sometimes they should fade in, sometimes not."
- **How it joins is rolled:** a fade in, or in at full on a bar line.
- **A group can also leave partway** when the rating falls into a lower bracket. (Claude's assumption.)

### What an added company plays

- **Either its tune by seat or each member's own melody, rolled.** "secondary companies can play either their own
  individual melodies or their harmonized versions. for now, let's say they are more likely to play their own
  individual melodies the higher the intensity rating is within the current intensity band." So at the bottom of a
  bracket an added company is mostly in harmony, and at the top mostly separate lines.
- **The section's own company still sings by seat, always.** Roadmap 99's rule ("the cast company sings, every time
  it is out", [company melody](company-melody.md#who-sings)) now holds for the group in front only. (Claude's
  reading, in the read-back he answered without objecting.)
- **A freelancer group plays its own melodies,** in front or behind, as now.

### The controls

- **Journey is removed.** "correct, journey goes." A company moves together because the song gives it one fullness,
  so the control has nothing left to choose.
- **Max Intensity stays,** as how busy a robot gets when its group's fullness is 100. It bounds the busy side only.
  The sparse side is the song's, so a robot at 0 still thins out in a quiet section. (Claude's guess, confirmed with
  the same word.)
- **An old save or link that carries a Journey setting still loads.** (Claude's assumption.)

### The listen

- **Done when** a last chorus is usually fuller than a first, songs differ in where they fill out, a quiet section
  sounds quiet, and a group joining never sounds like a mistake.
- **On** the three preset worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57) and one world
  with no companies.
- **Numbers first, then his ear, then his phone,** on the feature branch before the merge, as Stages 1 and 2 did.

## Style / constraint

- **Rolled from the world's key.** The same world plays the same songs the same way, and a link holds. Nothing new
  is saved. (Claude's assumption on "nothing new is saved".)
- **No control.** The user edits no song map, no section map and no rating.
- **A robot has to swim.** Who is out on a bar, a mid-section join included, is known far enough ahead for the
  lifecycle to send the robot ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#the-song-decides-who-is-out-roadmap-97)).
- **The phone's cap stands.** The Audio Load budget admits robots first come, first served, 2 to 12 by the Robot
  Load slider, so a full section on a low tier is heard in part
  ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#audibility-and-the-audio-load-budget)). (Claude's assumption.)
- **Melody Logic holds.** A change moves a note along the chord's slots, never to a letter, and measures count the
  music; the day stays on the wall clock.
- **On the one music clock.** A rating is read on the measure, in the engine's step, as the chord and the seats are.
  A fade in is the engine's, on the transport, never a GSAP callback.
- **Nothing new reaches a robot's body.** The visual guardrail's dials are untouched.
- Pre-v1: no "keep the existing sound" clause. What a seed plays changes, and the sims' pinned rows move.

## Out of scope

- **Any control or readout** of the maps or the ratings on the Deck. The line on the Deck is Stage 5.
- **The catalogue** (Stage 4): the variation rows, new progressions, the arrangement field.
- **Tuning the mix** (Stage 6). 75 % is a starting number.
- **New kinds of melody change.** The splits, fills, jumps, shifts and ties stay as built.
- **Removing Max Intensity,** or changing its range.
- **Each freelancer as its own company,** and any other change to how the cast deals its groups. Turned down:
  "we don't need to change it."
- **Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** (a tempo drag that
  empties an outro), though the spec should say whether this stage moves it.

## Open for the spec

Crawford asked for rules ("we'll need to have some rules about it of course") and gave the ones above. These were not
asked, and the spec drafts each for him to strike:

- **How loose "loosely" is:** how far a section map may sit from the song map, and over what stretch "the average
  follows it" is measured.
- **What "long" is,** for a section that takes a third point.
- **What picks the count inside "up to",** and the lower end of "adds up to as much as".
- **How the two groups share a rating from 34 to 50** (the unevenness limit is his for 51 to 75 only).
- **The odds of a fade in,** its length, and whether a group that leaves partway fades out.
- **Whether 75 % is a gain or a Volume position,** and whether it applies when the group in front is the
  freelancers.
- **When "by seat or own melodies" is rolled:** once for a section, or each time the company joins.
- **What a theme sets,** key by key.
- **One branch or two:** Stage 1 took the old thing out on its own branch first.

## Known implementation notes (not yet spec'd)

- **The seam.** The registry reads `journeyAt(journey.key, bounds, measure)` for a robot's position, trip and level,
  and hands the position to `developMelody` with the trip as its variation
  ([melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts)). Step 3 changes where the position and the
  level come from: the fullness of the robot's group on that measure. What is left of `melodyJourney.ts` once the
  walk has no reader is the spec's.
- **Fullness as a position.** 50 is position 0; 0 is the calm limit (`calmLimit(home)`, the note count less one, so
  the bar's first note alone); 100 is the robot's max intensity. Today the calm side is capped at the smaller of max
  intensity and the calm limit (`robotPairs`, `Math.min(bounds.maxIntensity, bounds.calmLimit)`), which is why a
  robot at 0 never moves; "the sparse side is the song's" removes that cap.
- **A join thins the groups already out.** Under the table a second group arriving at 34 takes the first from about
  33 to about 17, and a mid-section join does that on a bar line. It is what his table says and Claude showed him the
  20-and-20 example; whether it reads as a change of texture or as a mistake is the listen's.
- **The path.** A trip's order draws are keyed on the journey's key and the trip (`${key}:${trip}:order`). "The same
  path each time in a song" would key them on the group and the song.
- **The cast is laid once.** A section's cast is worked out on its first bar and kept (`LaidSection.cast`,
  `castOf`), every row of `CAST_ROWS` names one group, and the lifecycle's step reads the playing section's cast
  and the forecast to write each robot's entrance and exit. A group that joins or leaves partway needs the laid
  section to say who is out on which bar, known on its first bar and in the forecast, so the recall lead (24 s) and
  the bar of undocking still hold. A join in a section shorter than the swim cannot happen; the roll has to know.
- **The fade in is new.** Today's only fade is the station fade, which ramps a homebound robot's bus to 0; an
  arriving robot lands `Active` on a bar line and sounds at once. (Claude's reading of
  [ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#the-song-decides-who-is-out-roadmap-97).)
- **The 75 %.** A bus level beside the two lifts in `src/engine/audioEngine/busLifts.ts` (the loudness floor's and
  the lead's). Monitor Mode's Highlight is a dip the app already has.
- **By seat or not.** `seatsAt(roster)` seats every company with members out
  ([companySeats.ts](../../src/engine/companySeats.ts)). A company behind on its own melodies needs the seats to
  leave it out for that stretch, and the chair's dimmed controls (`useIsChair`) follow, since its members are then
  no chairs.
- **The theme.** The seeded bands live in `src/data/bands/` (`classic.ts`, `themes.ts`, `aspects.ts`); the song
  map's odds as band keys is the obvious home. `songOf(worldKey, songIndex)` works a song out from the world's key
  alone, so a song map that reads the theme is the first part of a song that also reads the loading identity.
- **Journey's footprint.** `journey` and `journeyMaxIntensity` are named 86 times across 23 non-test source files:
  the control schemas, the store's normaliser, the session diff, the link codec, the spawn derivation, the deal and
  the company options. The Journey half comes out; the save and the link must still read a payload that carries it.
- **Max Intensity at spawn.** Classic's band leaves three robots in ten at 0 (`lit: 0.7`) and the founder band
  leaves no founder there. Under the new rule a robot at 0 thins with its group and never plays busier than written.
- **Seeing it.** The `?debug` overlay has a song line and a seats line; a line for the rating and each group's
  fullness is what the listen needs. (Claude's lean.)
- **The runs.** `npm run sketch:songs` and `npm run sketch:leads` are the harnesses Stages 1 and 2 took their gate
  numbers from.
- **CLAUDE.md.** Its `docs/ROBOT_LIFECYCLE.md` line says "a cast coming out and going home whole on a section's bar
  line", which a mid-section join ends. The edit is Crawford's to approve.
- **The number.** Roadmap 100, for this step alone.
