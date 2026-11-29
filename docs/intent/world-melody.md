# Intent: The World Melody — a tune each world keeps, sung by one robot at a time

Confirmed via `interview-me` on 2026-11-27 (eight questions, each guess confirmed, then the restate), after an
`/idea-refine` session the same day ([the idea](../ideas/world-melody.md), which holds his draft, the measurements and
the features that follow this one). Ahead of a `spec-driven-development` pass. It covers the first of roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots)'s three features: the tune and
one singer. Raised by Crawford on 2026-11-27.

Where a line is Claude's first cut and not something Crawford ruled on, it says so. He saw each of those in the restate
and let them stand for the spec and his ear.

## Outcome

Each world has one two-bar tune of its own, worked out from its coordinates, and one robot at a time sings it over the
fleet in place of its own melody, with the others turned down. A listener can pick it out and would know it again.

Today ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md)) every robot plays its own one-bar home melody as its journey develops
it. A world shares its chords ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md)) and, inside a company, a rhythm, and nothing
else: no voice is in front. This feature adds the tune (a pure function of the coordinates and the chord table), the
rule for who sings it in a measure (read where a robot's melody for a measure is chosen today, `entriesOnStep` in
[melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts)), a dip on the other robots' bus gains
(`busGainTarget` in [AudioEngine.ts](../../src/engine/AudioEngine.ts)) and one dial in Fleet Params.

## Why now

The melody journey (roadmap 92), journey dynamics (93) and companies together (94) are on `main`: the fleet has a
texture that moves, and groups that come and go on its turns. Crawford, 2026-11-27: "Now we have a nice background
setting with all of the companies and journey etc. We now need a melody to be highlighted above all the rest."

## Behavior

### The tune

- **One tune per world, two bars long.** It comes from the world's coordinates ("Seeded by coords, of course") and is
  the same every time the world loads. Two bars is "for now": "later chords will be variable measure length, so we
  might need to make the length dynamic but for now let's go with two bars."
- **Its rhythm comes from three shares that add up to 100 %:** long notes (anything longer than a quarter), short
  notes (a quarter and shorter) and rests. The seed picks which leads: long notes half the time, short notes three
  times in ten, rests two in ten. Long or short notes leading take 50 to 70 %, then rests take 15 to 25 % of what is
  left and the other kind takes the remainder. Rests leading take 40 to 60 %, then short notes take 15 to 25 % of what
  is left and long notes the remainder. ("Of the remaining percentage" is read as a share of what is left: read as
  points, most short-led worlds have no room for a long note. Claude's reading, put to him.)
- **The shares run once across both bars**, so the two bars have different rhythms. Long notes go in first: their
  share is how much of the two bars sounds long notes, not how many there are, with as many different long lengths as
  possible, and "respecting syncopation is more important than variety". Short notes then fill in around them by the
  same rules. The shares rarely land on the grid exactly and are rounded as needed.
- **Syncopation is a seeded percentage, and it runs the musical way.** At 0 % every long note starts on one of a bar's
  four beats; at 100 % every long note starts between them. The same number steers the short notes. (The draft read
  the other way round, "how many of the long notes should land on down beats"; confirmed in the interview.)
- **Its notes are the ones the chords use most, and it keeps them.** In his words: "we should look over the notes in
  the pallette and determine the most frequently used notes. then we find the indices that most commonly line up with
  those notes and prefer those for the melody note array. we also keep track of what letter note is intended with the
  index. THEN, when we get to a chord and a note from the melody doesn't existin in the chord array, we find the
  closest note and replace the index for that note for the length of the chord." So on a chord that holds a tune note,
  it plays; on a chord that lacks it, it bends to the closest chord note, a semitone or two away, until the chord
  changes.
- **The commoner a note, the likelier it is in the tune.** The tune draws on the eight commonest notes (today D, C, G,
  F, A, B, Bb and Ab, in that order). This drops the draft's "Note variance should be set to the max". (Claude's first
  cut.)
- **Bar 2 echoes bar 1.** Each note of bar 2 has a seeded chance of repeating the matching note of bar 1, and that
  chance is the draft's Pitch Repeat, seeded between 20 and 100 %. The answer is the question's notes in a new rhythm,
  more or less.
- **A note that hangs over rings.** With syncopation a long note will often sound across the tune's middle bar line,
  and the last may sound past the end of bar 2 into the next chord. It is not cut at the bar line or at the chord
  change (Crawford, 2026-11-27: "let the hanging note ring"). It keeps the pitch it was struck on.

### Who sings it, and when

- **A presentation holds for one trip of the fleet's journey** and changes only on a trip's first measure. "Ideally
  the trips line up with the changes in the melody presentation." A trip is one stretch away from home on one side
  ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-journey-srcenginemelodyjourneyts)); it starts on a turn of the journey,
  where freelancers also come and go.
- **In a trip that carries the tune, one robot sings it on every other chord** and plays its own melody on the chords
  between ("correct for now"). Its own melody is whatever its journey makes of it, as today.
- **The singer is a freelancer.** A company robot sings only when no freelancer is out. Where there is a choice, a
  different freelancer has the tune each trip, so it moves from voice to voice. More ways of presenting it come in the
  later features.
- **Some trips have no tune.** "i don't want to oversaturate, there can be passages without it, it doesn't have to
  start right off the bat etc."
- **A world does not open with it.** The first trip never carries the tune. (Claude's first cut.)
- **A trip of four measures or fewer carries on as the trip before it.** One trip in seven is that short. (Claude's
  first cut.)

### How it is heard

- **The others stay turned down for the whole trip.** While a trip carries the tune, every robot but the singer sits
  lower, on the chords where the singer is on its own melody too. The singer is the lead for the trip, the level moves
  only at the trip's start and end, and nothing pumps every two bars.
- **How far down is for his ear.** The draft says "lowered by 10% so the melody playing robot stands out a little
  bit". 10 % of gain is under a decibel and will not be heard; 10 % of the Volume slider is 4 dB. It starts near 4 dB.
  (Claude's first cut.)
- **The tune is stated in the clear when it comes back.** On its first entry after a passage without it, the others
  drop well back while it is sung once, then return to the trip's level ("a good idea"). Exactly when, and how far
  back, is Claude's first cut.
- **The singer gives the tune its voice and its register, and nothing else.** The tune sits inside the singer's own
  octave range, so it moves up and down in height as it changes hands. It is sung as written and at full strength: the
  singer's journey does not make it busier, calmer or quieter, and the robot's own rests and accents are not stamped
  on it.
- **A slow robot sings what its attack can reach.** Notes too short for it are tied into the note before, so it sings
  the tune's long notes. Every robot can take its turn, and no world is left without a singer.

### The dial

- **One dial in Fleet Params: how much melody, with 0 as off.** It is saved and linked like any fleet setting. No
  robot or company has a say in who sings.
- **It is the share of trips that carry the tune,** seeded per world, with stand-in copy for its name. (Claude's first
  cut.)
- **Nothing else new is on screen.** No strip showing the tune, no mark on the singer, no word on a card. The singer's
  note cloud draws the tune's notes because it draws whatever the robot plays.

## Style / constraint

- **"A tune I'd know again" is the measure,** chosen over a clear lead, audible sections and robots singing together
  as the one that wins when they pull apart. After a few minutes in a world Crawford could hum it, and he would know it
  on a return visit, without it being oversaturated. Judged by his ear, on desktop and on a phone, at a gate the spec
  names.
- **The Melody Logic guardrail holds: index data, never a letter.** The tune stores positions in the chord table's
  most-used-notes list, and the letter is looked up from the table. For each chord the engine is handed an ordinary
  array of slot indices: his "replace the index for that note for the length of the chord", worked out for every note
  on every chord. (His yes to this reading, 2026-11-27.)
- **The same world at the same measure plays the same thing.** The tune, the trip and who sings are pure functions of
  the coordinates, the chord table, the measure and who is out. Nothing keeps a running count.
- **On the one music clock.** Everything is counted in measures; no timer. The tune's notes are scheduled like any
  robot's, through `stepNotes`, with `MIN_LEAD`.
- **No new audio nodes, and it works with four voices.** A phone plays four robots at most
  ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#audio-load-budget)), so the singer has to be one of the robots sounding. The
  dip rides each robot's existing bus gain, ramped, never a pop.
- **Nothing assumes a chord holds two measures.** Each bar of the tune is read against its own measure's chord through
  the harmony lookup, and which bar plays is counted on the tune's own cycle, never from a chord's first measure.
  Crawford plans chords of variable length and asked which to build first; this is built first, on Claude's
  recommendation.
- **It leaves room for the later features.** The tune is a list of one-bar cells, so its length is data, and a
  presentation is a pure rule from the trip, the measure and who is out to who sings which bar.
- **The dial's words live in the content layer** ([CONTENT_LAYER.md](../CONTENT_LAYER.md)), marked as stand-in.
- Pre-v1: no "keep the existing sound" clause. Every world gains a tune.

## Out of scope

- **More than one singer at a time:** the duet, the choruses, wandering and sparse. The second feature.
- **Harmony.** The draft's "harmonized" versions are the third feature.
- **A separate secondary melody.** The draft had a primary and a secondary of one bar each; this is one two-bar tune.
- **Anything on screen beyond the dial,** and any say in who sings.
- **Chords of variable length,** and a tune whose length follows a chord's. Roadmap
  [90](../todo/roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts).
- **A chord table per world, or an editable one.** The tune is worked out from the table, so it follows one when it
  comes.
- **Changes to the robots' own melodies, their journeys or their comings and goings.** This reads the fleet's journey
  and who is out; it writes neither.
- **A new voice for the lead.** The robots sing it.
- **The draft's slot-index notes and its "least played" count.** Replaced by his construction and by a seeded order.

## Known implementation notes (not yet spec'd)

- **The measurements** behind this are in [the idea](../ideas/world-melody.md#what-was-measured-2026-11-27): the
  trips' lengths, the notes the chords use, how much of a tune survives each chord, the floors, the dip in decibels.
- **A trip's first and last measure.** The journey counts trips on its shares (`tripOfNext` in
  [melodyJourney.ts](../../src/engine/melodyJourney.ts)), and nothing exports where a trip starts and ends; the spec
  adds a pure read. 18.9 % of trips open with a drop, so they start on an odd measure, a bar before a chord change:
  Claude's lean is that the tune waits for the chord change.
- **The tune per chord.** Twelve arrays, one per chord, built once per world. A bend that crosses the octave line (C
  down to B) takes the octave with it. About a third of bends are ties between two equally close chord notes: Claude's
  lean is the one the tune is not already using, else down.
- **The hanging note.** It rings (Behavior, above). A robot's voice plays one note at a time (one `Tone.Synth` a
  layer, [compositeVoice.ts](../../src/engine/audioEngine/compositeVoice.ts)), so it rings until its written length
  ends or the singer's next note takes the voice, whichever comes first; after bar 2 that next note is the first of
  the singer's own melody. The spec says how a note longer than what is left of its bar is written: the journey's
  developed melodies never put a note outside the bar, and the tune will.
- **"Every other chord".** Counted from the trip's first chord change. With two-measure chords it is every other time
  through the tune; the spec words it so that it still means something when chords vary.
- **Casting.** A seeded order over the freelancers; the singer is the first that is out and sounding. If it goes home,
  is muted or loses its slot on a phone mid-trip, the next takes over. Nobody eligible: no tune until someone is. A
  Solo wins over the tune. A Click Track robot is never cast. All Claude's leans.
- **The dip.** A fourth factor in `busGainTarget`, beside the Volume taper and trim, Highlight's dip and the station
  fade. With a Highlight on, Claude's lean is the deeper of the two, not the sum. The spec sets the ramp and the deeper
  drop for the statement in the clear.
- **The slow singer's ties.** `developmentFloor` in
  [melodyDevelopment.ts](../../src/engine/melodyDevelopment.ts) already gives the shortest note a robot's attack can
  climb, and the journey's calm side already ties notes away. By roadmap 92's count 31 % of robots can speak a
  sixteenth at the top tempo, 44 % an eighth and 70 % a quarter.
- **What the singer still adds.** Its Dynamics and the fleet's Humanize were not asked about; Claude's lean is that
  both apply to the tune, as to any note the robot plays.
- **The dial.** Where the field lives, its band and its seeded default, its save and link key, its place in Fleet
  Params and its content entry are the spec's.
- **Two things to measure with the spec:** how often a freelancer is out and sounding when a trip starts, at Full and
  at Light; and how many measures in ten minutes carry the tune across the dial's range.
- **A listening switch** behind `DEV_TUNING`: force the tune on and pick the singer, for the gate.
- **The docs.** `MelodyEvent`'s comments say `sixteenths` is written on developed events only; the tune writes it too.
  Whether CLAUDE.md's Melody Logic line should name the tune is an ask-first item for the build's docs task.
