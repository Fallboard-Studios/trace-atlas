# Intent: The Catalogue — more chords for a song to draw from, and three new things a song can do

Confirmed via `interview-me` on 2026-12-05 (seven questions, each guess confirmed or corrected, then the restate:
"yes, write the intent file"). Ahead of a `spec-driven-development` pass. It is step 4 of
[songs and sections](../ideas/songs-and-sections.md#scope-in-order), Stage 4 of [plan.md](../todo/plan.md) and
roadmap
[101](../todo/roadmap.md#101-the-catalogue-more-progressions-two-fade-endings-a-doubled-chorus-and-a-five-second-break),
which takes backlog
[7](../todo/archive/backlog-archive.md#7-audio-tagged-chord-progressions-seeded-mood-chain--tag-filter) in. The idea doc and
[the song form's intent](song-form.md#for-stage-4) hold what Crawford said before the interview; this file holds
what the interview added and what step 4 builds.

Where a line is Claude's and not something Crawford ruled on, it says so. The restate listed four assumptions as
Claude's own under "strike any", and his "yes" struck none: they are marked "Claude's assumption" below and the spec
puts each in front of him again.

## Outcome

A world's songs stop sounding alike. The box holds about 28 chord progressions that Crawford writes, in place of
today's 12, and a song can do three new things: double a chorus late on, end on its chorus thinning out, and end on
its chorus fading out. The break between songs becomes 5 seconds.

Today the whole box has two verse progressions and two chorus progressions
([`PROGRESSIONS`](../../src/data/songTables.ts)), all twelve are orderings of the same twelve chords
([`harmonySystem.ts`](../../src/engine/harmonySystem.ts)), and every song ends the same way: the outro, everyone
home, then 10 to 20 seconds of empty sea.

## Why now

- **What fails the twenty-minute listen today is sameness in the harmony.** Claude's guess, confirmed ("correct."):
  by the third song a listener has heard every chord move the box owns, and a new song is the same moves with
  different robots on them. That every song ends the same way is a distant second. The tunes (Stage 2) and how busy
  a song gets (Stage 3) are not on the list.
- **The listener** is whoever leaves the box on: Crawford first, then the curious non-musician the launch is for.
- **It changes what a seed plays,** so it lands before the three preset links are fixed (plan.md, Stage 11).

## What a variation became

On 2026-12-02 a "variation" was a hand-written row for a section type that held three things: who is out, who sings
and how, and how busy. Stages 1 to 3 took all three:

| A variation held | Now |
|---|---|
| Who is out | One cast row a section type, turned song by song (roadmap 97); the groups behind come out by the rating (roadmap 100) |
| Who sings, and how | The company in front sings by seat (roadmap 99); a company behind sings by seat or plays its members' own melodies, by a roll (roadmap 100) |
| How busy | The song map and the section maps, rolled for each song (roadmap 100) |

- **So no variations table is written.** Asked what makes one chorus different from another today, Claude guessed
  "mostly the chords", expecting to be corrected; Crawford: "correct".
- **The 28 is a count of progressions.** His catalogue of 2026-12-02 ("4 intros, 4 outros, 2 verse intros, 4 verses,
  2 verse outros, 2 chorus intros, 4 choruses, 2 chorus outros, 4 bridges is plenty for now") now says how many
  progressions each section type has to draw from.
- **The word "variation" retires** from Stage 4. plan.md's second item, "the variation rows", is what is left of
  it: the two fade endings and the doubled chorus.

## Behavior

### The progressions

- **About 28, counted by section type.** What the tables hold today against his count:

  | Section type | Today | His count |
  |---|---|---|
  | Intro | 1 | 4 |
  | Outro | 1 | 4 |
  | Verse intro | 1 | 2 |
  | Verse | 2 | 4 |
  | Verse outro | 1 | 2 |
  | Chorus intro | 2 | 2 |
  | Chorus | 2 | 4 |
  | Chorus outro | 1 | 2 |
  | Bridge | 2 | 4 |

  That is 15 more places to fill. One progression can be tagged for more than one type (`pre-chorus` is, today),
  so the number written can be lower than the places filled.
- **Crawford writes them, as chord names.** Stage 1's twelve were Claude's draft, cut from chords he had already
  written. These are his. (Claude's guess, confirmed.)
- **New chords join the chord table.** The table has no chord built on F (the nearest is F over a C bass) and no
  E minor; he adds what he wants. Claude turns each new chord into its eight notes and he corrects by ear.
- **One mood, with C major as home,** as plan.md has it. Each progression is tagged with the sections it can go in
  ("i think just tagging each chord progression with sections it can go in is probably fine", 2026-12-02).
- **Nothing is protected.** Today's twelve progressions count toward the 28, and any of them is his to strike or
  rewrite once he can hear it. The same goes for the eight notes of the twelve chords already in the table.
  (Claude's guess, confirmed.)
- **A world's setlist deals the progressions round,** as it already deals the shapes, so two songs of one world do
  not share a chorus or a verse progression until they have to. Today each song picks evenly on its own: with four
  choruses, a setlist of three songs would repeat one more often than not (62.5 %) and a setlist of four nine times
  in ten (90.6 %). (Claude's assumption.)
- **Every chord in a progression lasts the same length:** 1, 2 or 4 bars by the tempo, as today. A chord written
  twice lasts twice as long, and no chord changes inside a bar. (Claude's assumption. It is a limit on what he can
  write, so the spec asks before he starts.)

### Hearing one: the pin

- **He hears a progression in the real app, with real robots singing on it,** not on a test page with a plain tone.
  What needs judging is how the tunes and the chair harmonies sit on each chord's eight notes. (Claude's guess,
  confirmed.)
- **The preset worlds cannot do it alone.** A setlist is 3 or 4 songs and the opener, and a song draws one
  progression a section type, so most of the 28 never come up in them and none can be asked for.
- **So the stage builds a pin:** a developer-only setting in the address bar, beside `?debug`, that makes a world
  play a progression he names in a section type he names. Nothing on screen, nothing saved, nothing changed for a
  user.

### The doubled chorus

- **Late in a song a chorus can run twice as long.** His words, 2026-12-02: "choruses can occasionally double as
  the song develops." In.
- **Rolled for each song, and kept when the song comes round again.** How often is Claude's first cut, his to move
  by ear. (Claude's assumption.)

### The thinning fade

- **A song can end on its chorus in place of an outro.** His words, 2026-12-02: "they can also replace the outro
  and fade out sometimes as the end of the song."
- **The chorus keeps going round while robots leave a few at a time,** each playing all the way home, until the sea
  is empty. In. (The description is Claude's from Stage 1's interview, which he called "partially correct" and added
  the master fade to.)

### The master fade

- **In.** Claude guessed it would go to After launch, as the second of two new endings and the costlier one.
  Crawford: "yeah, let' skeep 3 in."
- **A song ends on its chorus while the overall volume sinks slowly to zero.** His words, 2026-12-02: "another
  outro variant for fading out is every robot stays on, playing their parts while the master volume fades to 0 -
  this can happen on a bar line but the fade should be slow enough that we can't really tell audibly if that's the
  case, then once volume hits 0 the robots can head home."
- **The robots are called home during the fade, not after it.** This changes his last clause. Everyone stays at work
  while the fade begins; then the whole fleet is called home together while it is still going, plays all the way in
  as robots do today, and the volume reaches zero as the last one docks. The break follows.
- **Why.** As he first said it, the swim home is silent and comes before the break, about 25 to 30 seconds of
  silence against 5 after any other song. Shown the two options, he chose this one ("B").
- **So play-until-docked keeps no exception.** Stage 1's intent read the master fade as "the one case where a robot
  does not play until it is docked"; that no longer holds.
- **It still looks unlike the thinning fade:** there robots leave a few at a time at full volume; here they stay
  together and the sound sinks.
- **It is the one mix change by section before launch.** Sections that set the mix stay After launch.

### The endings, together

- **Rolled for each song.** Most songs keep the plain outro, and a song keeps its ending each time it comes round.
  The odds are Claude's first cut, his to move by ear. (Claude's assumption.)

### The break

- **Five seconds between songs,** in place of 10 to 20. Raised by Crawford while the master fade's silence was being
  asked: "I want breaks between songs to be 5 seconds, actually."
- **Every song, whichever ending it has.** (Claude's reading, in the reply he answered "B" to.)
- **Fixed, no longer drawn.** (Claude's assumption.)
- **It lands near 5 seconds, not on it.** The break is counted in whole bars with a floor of one bar
  ([`songForm.ts`](../../src/engine/songForm.ts)), and he was shown what that gives:

  | Tempo | Bars | The break |
  |---|---|---|
  | 20 BPM (the slider's floor) | 1 | 12 s |
  | 25 BPM (the slowest seeded) | 1 | 9.6 s |
  | 40 BPM | 1 | 6 s |
  | 48 BPM | 1 | 5 s |
  | 71 BPM | 1 | 3.4 s |
  | 72 BPM | 2 | 6.7 s |
  | 100 BPM | 2 | 4.8 s |
  | 160 BPM (the fastest seeded) | 3 | 4.5 s |
  | 200 BPM (the slider's top) | 4 | 4.8 s |

### The listen

- **Done when** every progression has passed his ear once, pinned in the real app, and then the three preset worlds
  (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57) pass the twenty-minute listen with whatever
  they draw.
- **28 is the aim, not the finish line.** If the presets hold twenty minutes on fewer he may stop there; if 28
  still sounds samey he writes more for the type that is thin. (Claude's guess, confirmed.)

### The order of the build

- **The engine pieces go in first, on today's twelve progressions:** the pin, the path for adding a chord, both
  fades, the doubled chorus and the 5-second break.
- **His progressions follow in batches,** as he writes them. Each batch is a small change to the tables that he has
  already heard through the pin.
- **So neither waits on the other.** (Claude's proposal, confirmed.)

## Style / constraint

- **Crawford's evenings are the limit.** He writes the progressions; the build is ordered so that his writing never
  blocks it.
- **Seeded behaviour, no control.** The user sets none of it and nothing new is saved: the same world plays the same
  songs with the same endings, and a link holds.
- **The pin is developer-only.** It follows `?floor=off`, which is read only on the dev server
  ([`debugParams.ts`](../../src/utils/debugParams.ts)).
- **Melody Logic holds.** A progression stores rows of the chord table, never a letter; a new chord is a new row.
- **On the one music clock.** An ending, a doubled chorus and the break are counted in measures and read on the
  measure tick. The master fade is the engine's, on the transport, never a timer and never a GSAP callback.
- **A robot still plays until it is in its station,** in every ending.
- **Who is out still changes through the docking machine.** Strict Separation holds.
- Pre-v1: no "keep the existing sound" clause. What a seed plays changes with every batch, and the sims' pinned
  rows move.

## Out of scope

- **A variations table,** and any hand-written row of who is out, who sings or how busy.
- **Alternating, and any arrangement field.** Claude's guess, confirmed: a company in front always singing by seat
  is what makes it recognisable, and roadmap 100's roll already lets a company behind play its members' own
  melodies. This closes the line the company melody's intent left for Stage 4
  ([there](company-melody.md#out-of-scope)).
- **A Mood row, a tag filter, a second mood, a second key, and a list of what "can come next".**
- **Any control over the song** (a skip, a song picker, an editor of shapes or progressions), and **saving where the
  song is.**
- **The line on the Deck** (Stage 5).
- **Any mix change by section beyond the one master fade,** and tuning the mix (Stage 6).
- **New section types and new song orders,** beyond what ending a song on its chorus needs.
- **A vamp, alternate verses, a tempo that eases in an outro, robots that gather on screen.** After launch, as the
  idea doc has them.

## Open for the spec

These were not asked. The spec drafts each for him to strike.

- **The voicing rule.** How a chord name becomes eight notes. The table's habit is looser than backlog 7 says (see
  the notes below), so the rule has to be written before the first new chord.
- **The writing sheet.** What he needs in front of him to write: the chord table with names, the count by section
  type, how long a chord lasts at each tempo, how many chords a section type takes. And how a batch reaches Claude
  (chord names in a message is the assumption).
- **The odds:** of each ending, and of a doubled chorus. Which chorus doubles ("late in a song"), and whether the
  opener can have any of the three.
- **The thinning fade's "a few at a time":** by group or by robot, in what order, and how many times round the
  chorus goes.
- **The master fade's numbers:** how long it lasts ("slow enough that we can't really tell"), when in it the fleet
  is called home, and how the volume comes back for the next song.
- **What interrupts a master fade:** a power-off, a tempo drag, a world change, the user moving Volume.
- **Ending on a chorus:** a new shape, or a roll on the shapes there are. His word is "replace the outro".
- **The pin:** its name and form, and whether it also pins an ending and a doubled chorus (Claude's lean: yes, or
  they cannot be heard on demand either).
- **The deal:** across a setlist's slots, with the opener, and when a section type has only two progressions.
- **The break under 48 BPM,** where one bar is already longer than 5 seconds.
- **Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** (a tempo drag that
  empties an outro): whether new endings move it.
- **One branch or more,** and how a batch of progressions lands.

## Known implementation notes (not yet spec'd)

- **The tables.** A progression is `{ id, chords, sections }`: rows of the chord table in playing order and the
  section types it can go in ([`song.ts`](../../src/types/song.ts)). The chord table is `HARMONY_PALETTES`, twelve
  rows of eight pitch-class names, read by row through `chordRow`. [SONG_SYSTEM.md](../SONG_SYSTEM.md#adding-a-row)
  says how a row is added to each table today.
- **The table's habit, corrected.** Backlog 7 and the idea doc say every chord puts "the root at slots 0 and 5 and
  the fifth at slot 1", and Claude repeated it in the interview. The twelve rows say less: all twelve put the bass
  note first, six put the fifth second, and five have the root again in the sixth place. What does hold is that a
  melody leans on the low places (`NOTE_INDEX_WEIGHTS`, 0.35 down to 0.03,
  [`melodyGenerator.ts`](../../src/engine/melodyGenerator.ts)), so a chord's first few notes carry most of a tune.
- **The draw.** `drawSong` takes one draw a section type and picks evenly among the progressions tagged for it,
  each song on its own stream; a slot that comes out alike to an earlier one draws again. Dealing progressions
  across a setlist changes that. Adding a progression moves what every world plays, which is why the batches land
  before the preset links.
- **A chorus's length.** A song draws its chorus's passes once, so every chorus of a song is the same length
  ([SONG_SYSTEM.md](../SONG_SYSTEM.md#a-sections-length-the-hold-and-the-passes)). A doubled chorus ends that
  sentence.
- **Ending on a chorus.** Every shape ends on `outro` today, but nothing in the form says an outro ends a song: a
  song ends when its shape runs out ([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-shapes-opener-shapes)). The outro's cast
  row borrows the players of the section before it.
- **Leaving a few at a time.** Since roadmap 100 every group comes out and goes home whole on a bar line, and the
  lifecycle writes a robot's two moves from its group's spell
  ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md)). Groups whose spells end on different bars would thin a chorus
  without a new rule; leaving robot by robot would need one.
- **The master volume is the user's.** `setMasterVolume` writes the Volume control's value straight onto the master
  gain ([`globalFx.ts`](../../src/engine/audioEngine/globalFx.ts)). A fade written to the same gain would fight the
  control, so the fade wants its own stage or its own factor.
- **The call home.** A robot is recalled 24 seconds ahead of its exit (`RECALL_LEAD_SECONDS`) and fades into its
  station on the bar line (`stationFadeSystem.ts`). With the fleet called home during the master fade, the exit is
  the bar the fade reaches zero on.
- **The break in the code.** `GAP_SECONDS_MIN` and `GAP_SECONDS_MAX` (10, 20), drawn as a song's `gapSeconds` and
  turned into bars as `max(1, round(gapSeconds × bpm ÷ 240))`. `gapSeconds` is one of a song's fixed draws and one
  of the things `sameSong` compares.
- **The pin's neighbours.** `debugParams.ts` reads `?debug`, `?latency`, `?notes` and `?floor` once at boot.
- **The docs that follow the build:** SONG_SYSTEM.md (the tables, the draws, the gap, the ending), HARMONY_SYSTEM.md
  (new rows), ROBOT_LIFECYCLE.md ("nobody out in a song's gap", the endings), AUDIO_SYSTEM.md (the fade). Any
  CLAUDE.md line is Crawford's to approve.
- **Roadmap 58's parked question** (whether a theme presets a Mood, "once backlog 7 lands") stays parked: this
  stage builds no mood.
- **The number.** Roadmap 101, for this step alone, with backlog 7 taken in. The numbering is Claude's call, made
  when the file was written; he has not ruled on it.
