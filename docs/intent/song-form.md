# Intent: The Song Form — a world plays songs, on today's notes

Confirmed via `interview-me` on 2026-12-02 (eight questions, each guess confirmed or corrected, then the restate:
"we'll leave tempo as is for now, same with 32nd notes. agreed, re the branch. write the intent file"). Ahead of a
`spec-driven-development` pass. It is step 1 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order),
Stage 1 of [plan.md](../todo/plan.md) and roadmap
[97](../todo/roadmap.md#97-the-song-form-a-world-plays-songs-built-from-sections). The idea doc holds what Crawford
decided in the `/idea-refine` session of the same day; this file holds what the interview added and what step 1
builds.

Where a line is Claude's and not something Crawford ruled on, it says so.

## Outcome

A world plays a setlist of songs. One song form says, for any measure, which song is playing, which section and
which bar of it, and two things read it: who is out, and which chords play. Every robot stays on its own melody and
development stays with the journeys. The world tune and its dial (`tuneAmount`) come off `main`.

Today those two things run on clocks that do not know each other
([the idea](../ideas/songs-and-sections.md#what-the-code-says-verified-2026-12-02)). The chords are one fixed lap of
12 chords, 2 bars each, the same in every world (`paletteForMeasure`,
[harmonySystem.ts](../../src/engine/harmonySystem.ts)). Each group plans its own exits and entrances on the turns of
its own journey ([shiftPlan.ts](../../src/systems/shiftPlan.ts),
[ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#the-plan-roadmap-94)).

## Why now

Crawford, 2026-12-02: "I need to tie all of these systems together so the app builds cohesive songs." The company
melody (Stage 2), development by song (Stage 3) and the catalogue (Stage 4) each need a section to hang from, so the
form comes first.

It is also the stop point. If step 1 does not sound like songs, Stages 1 to 4 fall back to the launch scope's melody
and chords ([items 1 and 2](../ideas/launch-scope.md#scope-in-order)), and nothing later has been built on it.

## Behavior

### Carried from the idea session

These are Crawford's, decided on 2026-12-02 before the interview, and step 1 builds them
([the idea](../ideas/songs-and-sections.md#what-crawford-wants-his-words-and-decisions-2026-12-02)):

- **A world has a setlist** it draws once and cycles, and the first song after power-on is the opener. Four to six
  songs, and an opener that reaches a chorus inside about 70 seconds, are Claude's numbers.
- **A song's order is one of a few written shapes,** and the seed picks one.
- **A section type keeps its draw for the whole song,** so a chorus returns as itself.
- **The cast tries for one company on verses, one on choruses, one on the bridge and one everywhere else,** with
  fallbacks, and freelancers stand in as the fourth company.
- **The small sections are sections:** a verse intro, verse outro, chorus intro or chorus outro is a short part with
  its own chords.
- **Silent robots leave,** or try to; one called back before it is docked turns back.
- **After an outro the sea is empty for 10 to 20 seconds,** then the next song's intro brings some robots out.

### A section's length

- **A section's length comes from its chord progression.** Crawford: "verses are not the same length in evey world
  (or song, and they can even be different lengths within a song (although not wildly different, at most a
  difference of 6 bars is probably fine), and they should be determined by the chord progression used."
- **A section is its progression played a number of times.** "longer chord progressions should tend to be only
  played two or three times, shorter progressions i would expect to typically be played more. let's say a long chord
  progression is more than 4 chords in this case."
- **A long progression (more than four chords) plays 2 or 3 passes; a shorter one plays more.** Three or four passes
  for a shorter one is Claude's number.
- **A verse draws its passes each time it comes round,** from the range its progression's length sets. So two verses
  in one song may differ by one pass, on the same chords with the same robots. Nothing else makes them differ.
- **"Six bars" is read as "one pass".** He gave the figure before the chord's hold was settled; a pass of four chords
  is 4 bars in a slow world and 16 in a fast one for the same seconds. (Claude's reading, confirmed.)
- **A chorus keeps its length every time in step 1.** A chorus that doubles is Stage 4's (below).
- **A small section plays its progression once.**

### Tempo

- **A chord's hold follows the tempo: 1 bar in a slow world, 2 in a middling one, 4 in a fast one.** Asked what gives
  when a world is slow (the song runs long, the progression plays fewer times, or each chord holds for fewer bars),
  he took the third. The repeat counts above stay as he gave them.
- **The thresholds, about 60 and 120 BPM, are Claude's,** and are tuned by ear. With them one chord lasts 4 to 8
  seconds from 30 BPM up, and 12 seconds at the slider's floor of 20.
- **The cost he accepted:** a slow world changes chord twice as often as it does today, when every chord holds 2
  bars at any tempo.
- **The tempo range and the 16-step bar stay as they are.** His aside in the interview: "tempo goes up to 200 bpm,
  which is kind of silly. i should really just allow 32nd notes and cap bpm lower than that so it isn't a problem."
  His ruling at the restate: "we'll leave tempo as is for now, same with 32nd notes." So the form is built for 20 to
  200 BPM.

### The user's hands

- **The song takes notice at the next section.** A tempo drag, a company made or deleted, and a robot moved between
  companies all wait for the bar line that ends the section playing.
- **The section playing finishes as it was laid out,** with its bars and its cast.
- **The next section is read fresh:** the chord hold for the tempo at that moment, and the cast from the companies
  as they then stand.
- **What stays immediate:** the notes speed up or slow down with the tempo, and a robot's own sound settings apply,
  as today.
- **The cost he accepted:** after a big tempo drag the rest of that one section is hectic or sluggish.
- **Turned down:** a song that keeps its layout to its end, so that only the next song takes notice. It leaves
  minutes of wrong-paced chords, not seconds.

This is his rule from the paused melody interview, "company B keeps doing what it's doing until the next leg in the
journey", applied to everything; the leg is a section.

### The ending

- **Step 1 has one ending, the plain outro.** Everyone heads home during it, the sound stops together on its last
  bar line, and the sea is then empty for the 10 to 20 seconds.
- **A robot whose part is ending sets off early and plays until it is docked,** as today: it is recalled ahead of
  its exit, plays all the way home and fades into its station on the bar line
  ([the spec](../specs/PLAY_UNTIL_IN_THE_STATION.md), `stationFadeSystem.ts`). It never falls silent first and then
  swims. This answers the question left open in the idea session.
- **The form is built so that an ending is a row.** Step 1 runs on one row per section type, and the other endings
  below are added in Stage 4 by writing rows, plus one engine piece.

### The stop point

- **The listen is Crawford's, on the three preset worlds, eyes off the screen.** It passes if sections sound
  different from each other and a song has an end.
- **A chorus he cannot yet pick out is not a fail.** At this step only two things return with a chorus, its cast and
  its chords from bar 1; the tune that makes a chorus a chorus arrives in Stage 2.
- **The listen happens on the feature branch, before the merge.** A fail then needs no revert, and roadmap 94's
  planner is replaced on `main` only once he has said it sounds like songs. (Claude's proposal; "agreed, re the
  branch".)

### Who writes what the first listen plays

- **Claude drafts all of it as plain tables in the spec:** the shapes, one cast row per section type, and the first
  progressions, cut from today's 12-chord table and tagged with the sections they can go in. Three shapes plus the
  opener, and a handful of progressions of three to six chords, are Claude's numbers.
- **Crawford strikes what is musically wrong on paper, then corrects the rest by ear at the listen.** He writes
  nothing before the build.

## For Stage 4

Said in this interview and not built in step 1. They are recorded here so the catalogue's interview starts from his
words.

- **A chorus can double.** "choruses can occasionally double as the song develops."
- **A chorus can end the song.** "they can also replace the outro and fade out sometimes as the end of the song."
- **The thinning fade.** The chorus keeps going round while robots leave a few at a time, each playing all the way
  home, until the sea is empty. (Claude's guess at a fade-out, which he called "partially correct" and added the
  next to.)
- **The master fade.** "another outro variant for fading out is every robot stays on, playing their parts while the
  master volume fades to 0 - this can happen on a bar line but the fade should be slow enough that we can't really
  tell audibly if that's the case, then once volume hits 0 the robots can head home."
- **Two things follow from the master fade** (Claude's reading, in the restate he confirmed). It is the one case
  where a robot does not play until it is docked: the robots swim home in silence. And it is one mix change before
  launch; sections that set the mix stay after launch.

## Style / constraint

- **Seeded behaviour, no control.** Nothing for the user to set, and nothing saved: the same world plays the same
  songs. The line that names the section on screen is Stage 5's.
- **Judged by Crawford's ear** at the stop point above. Headless runs back it with numbers before he listens
  (Claude's lean, from [the idea's assumptions](../ideas/songs-and-sections.md#key-assumptions-to-validate)): no
  section empty, a chorus fuller than its verse, each shape's length in seconds at both ends of each hold.
- **On the one music clock.** The form is counted in measures and read on the measure tick (BeatClock, never a
  timer), as the chords and the docking are today.
- **Strict Separation holds.** Who is out changes through the docking machine and its seam; no GSAP callback
  schedules audio.
- **CLAUDE.md changes with it.** Its Melody Logic guardrail names the world tune, which this stage removes; Crawford
  rewords the guardrail, and the reference list follows the build.
- **Crawford's evenings are the limit.** That is why Claude drafts the tables and why step 1 has one row per type.
- Pre-v1: no "keep the existing sound" clause. What a seed plays changes, and the sims' pinned rows move.

## Out of scope

- **The company melody** (Stage 2). Every robot plays its own melody, and no one sings by seat.
- **Development by song** (Stage 3). The journeys' walks, Journey and Max Intensity are untouched.
- **New progressions, the 28 variation rows, both fade endings and the doubled chorus** (Stage 4).
- **The line on the Deck** (Stage 5).
- **A tempo cap and 32nd notes.** Left as they are for now, at his word; a line on plan.md's After launch list.
- **Any control over the song** (a skip, a song picker, an editor of shapes or rows), and **saving where the song
  is.**
- **A mood, and a list of what "can come next".** One mood in one key at launch; both are the catalogue's.
- **Sections that set the mix, a tempo that eases in an outro, a vamp, alternate verses, robots that gather on
  screen.** After launch, as the idea doc has them.

## Known implementation notes (not yet spec'd)

- **The tempo facts, corrected.** The idea doc gave the seeded tempo as 40 to 100 BPM, which is only Classic's band
  ([classic.ts](../../src/data/bands/classic.ts)). The themes seed from 25 BPM (Trench) to 160 (Polar Low)
  ([themes.ts](../../src/data/bands/themes.ts)); of the eleven themes that set their own band, seven top out at 80
  or lower. The Tempo slider runs 20 to 200. At today's 2-bar hold, a four-chord progression played three times (24
  bars) lasts 3 min 50 s at 25 BPM, 2 min 24 s at 40, 1 min 36 s at 60, 58 s at 100 and 36 s at 160, which is why
  the hold follows the tempo. With the hold at 1, 2 or 4 bars the same verse lasts about 50 to 95 seconds from 30 to
  200 BPM.
- **The progression's shape arrives here.** Step 1 was to cut loose pieces from today's table; they are now real
  progressions with a length and section tags, so the data shape is step 1's and Stage 4 fills the catalogue.
  Today's table walks from C out to distant keys over its 12 entries, so which runs of it sound like a verse or a
  chorus is a first cut for him to strike. Whether a hold of 1, 2 or 4 bars is the world's alone, or a progression
  may also say how long its own chords hold, is the spec's.
- **The form is no longer the measure alone.** The idea doc's lean was a form worked out from the world and the
  measure, with nothing remembered. The next-section rule breaks that: a section's bar count depends on the tempo
  when it began, and its cast on the roster then. The spec says what is remembered, where, and that it is not saved
  (a loaded world starting at its opener is Claude's reading of "saving where the song is: not doing").
- **A hold changes at a threshold.** A world seeded near 60 or 120 BPM, and a drag across one, change the hold at a
  section boundary. The spec says what a verse and its chorus on different holds do to "a chorus returns as itself"
  (in seconds it is about the same music).
- **What it replaces.** `paletteForMeasure`'s fixed lap; roadmap 94's planner (`shiftPlan.ts`: the windows, the
  odds, the drifting exits) and the stay, so the never-silent rule is reversed between songs and only there; the
  world tune (`worldTune.ts`, `tunePresentation.ts`, and `tuneAmount` through the audio store, the session, the link
  codec, the bands and the content). `replayLifecycle` has no live caller, so no save or link breaks on the planner.
- **The lifecycle meets short sections.** A robot is recalled 24 seconds before its exit (`RECALL_LEAD_SECONDS`) and
  the swim home takes 16 to 22. A small section that plays four chords once lasts 16 to 32 seconds, so the idea
  doc's lean stands: nobody comes out for a small section alone, and it is played by robots of the section beside
  it. Turn-backs, which only a hidden tab reaches today, become ordinary, and the loop sim has to drive them.
- **The gap is in seconds and the form is in measures.** The 10 to 20 seconds become bars at the live tempo, and a
  tempo drag during the gap needs a rule.
- **The opener's 70 seconds.** With a chord lasting 4 to 8 seconds, 70 seconds is 9 to 17 chords before the first
  chorus. The spec works out whether an intro and one verse fit at every hold, or the opener's shape starts nearer
  the chorus.
- **A song's length.** "2 - 7 minutes, roughly" still stands. The spec works out each shape in seconds at both ends
  of each hold before any shape is written.
- **The fallback cast.** The idea doc's rows for two and for three companies are his; the rows for four or more,
  one, none, and a company that holds every robot are Claude's first cut, for the spec.
- **More robots than the tier sounds.** The Light tier sounds four at once and the Robot Load cap is first come,
  first served. With everyone on their own melody that is today's rule; the spec says whether step 1 changes it.
- **The battery.** `batterySize` is a seeded fact with no control, read only by the planner being replaced. The
  gauge follows the plan today and can still pace itself when the form is known ahead; what the size is for once
  the song sets the pace is open.
- **A power-off pause** freezes the measures ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md)), so a song resumes where
  it stopped. (Claude's reading; not asked.)
- **The number.** Roadmap 97, for this step alone (Crawford, 2026-12-02: "97 alone"). Each later step takes its own
  when its interview opens.
