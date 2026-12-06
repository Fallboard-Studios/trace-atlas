# Idea: Songs and sections — a world plays songs

**Status: refined with Crawford in one `/idea-refine` session, 2026-12-02.** The direction is confirmed ("yes, B");
nothing is interviewed, specced or built. It began as the interview on [launch-scope.md](launch-scope.md)'s item 1,
the melody, which paused at its third question when the answer turned out to need a clock the app does not have.
This doc revises that doc's items 1 and 2 (melody and chords): both become steps of the build below.
[plan.md](../todo/plan.md) was re-ordered to the five steps the same day (its Stages 1 to 5).

**Step 1 interviewed 2026-12-02:** [the song form](../intent/song-form.md). For step 1 it settles four of the open
questions below: which way a silent robot leaves, how a song holds its length across tempos, how long a section is,
and what a tempo drag or a user's edit does mid-song. It also corrects the seeded tempo given below. Step 1 shipped
as roadmap 97 on 2026-12-03.

**Step 2 interviewed 2026-12-03:** [the company melody](../intent/company-melody.md), roadmap 99. It settles the
questions carried from the paused melody interview (below): the cast company sings every time it is out, with no
row field until Stage 4; seats past three go round again; a hand-built company sings as a seeded one; a chair's
composition controls are dimmed, values kept, under a note that the probe is syncing; the lead is lifted over its
chairs and nobody is dipped (until step 3, which reads a group behind at three quarters of its Volume); alternating and the other arrangements are Stage 4's rows. It also settles "a thin lead
does not sink a chorus" with a founder band at spawn, and changes one rule of step 1's: a company edit changes who
sings on the next downbeat, while who is out still waits for the next section. One line under "What the code says"
is out of date: the engine's silent part (`sings === 'rest'`) went with the world tune in roadmap 97's Part 1.

**Step 3 interviewed 2026-12-04:** [how busy](../intent/how-busy.md), roadmap 100. It settles two of the open
questions below: how "how busy" is written (a rating from 0 to 100 on each bar of a section, shared out among the
groups that are out), and what happens to Journey and Max Intensity (Journey goes; Max Intensity stays as how busy a
robot gets at the top). It also changes three things this doc says. How busy is rolled for each song from an
intensity map the theme weights, not written on a variation row. A section can have more than one group out, and a
group can join partway through it. And a company that joins behind the section's own may play its members' own
melodies in place of its tune by seat.

**Step 4 interviewed 2026-12-05:** [the catalogue](../intent/the-catalogue.md), roadmap 101. It settles two of the
open questions below: what a variation row holds (nothing: steps 1 to 3 took who is out, who sings and how busy, so
no variations table is written and his 28 is a count of progressions by section type), and whether "can come next"
ships at launch (no). It also changes three things this doc says. The quiet after an outro is 5 seconds, not 10 to
20. Crawford writes the progressions himself, and new chords join the chord table. And a song can end on its chorus
in two new ways, thinning out or fading out, or double a chorus late on; alternating and the arrangement field are
not built.

Crawford's points, Claude's leans and the open questions are kept apart below. A lean is not a decision.

## Problem statement

How might we make a seeded world play one song after another, each with a beginning, parts that return and an end,
by letting one song form decide who is out, the chords, who sings and how busy they are, in place of the separate
clocks that decide those things today?

In Crawford's words: "A great music teacher of mine used to always say 'great art has unity, variety, and
cohesion'." And: "I need to tie all of these systems together so the app builds cohesive songs."

## What Crawford wants (his words and decisions, 2026-12-02)

### The idea, as he wrote it

- "I'm thinking we add 'sections' that do so. A section would control the company timings, chord progressions, and
  melody development. There would be different types of sections, not all required - intro, outro, verse, verse
  intro, verse outro, chorus, chorus intro, chorus outro, a bridge, a vamping section, alternate verses….there's
  probably more we could come up with."
- "there can be variations of each song section - multiple outros to choose from etc. and also when an outro plays,
  it's the end of a song, and all robots should exit for a time before some come back to play the intro of the next
  song".
- The company melody: "one robot is deemed the lead and it plays its melody. The remaining robots then become second
  or third chairs, and play harmonies against the melody. Those roles are handed out in a round robin style, so if
  there are four robots in a company there are two leads, one second chair, and one third chair."
- The chords: "When i add new palettes, they're going to contain a list of chords that can come next, so we don't get
  weird mishmashes of styles when changing palettes. I'm considering adding a tag to the palettes as well that
  describes the mood of the progression, so we have a little more unity there."

### From the paused melody interview

- Two companies out at once: "most of the time i think one company will do the group melody and the other (likely
  smaller or came later company) will just play the robots' regular melodies."
- When the singing company goes home: "company B keeps doing what it's doing until the next leg in the journey, when
  a new melody variant comes into effect." The leg is now a section.

Both replace launch-scope.md's "each time a company comes out, it draws one arrangement".

### His decisions in the session

- **A chorus returns as itself.** Within one song each chorus is the same variation: "yes, although they can be more
  or less developed as the song develops."
- **A song lasts** "2 - 7 minutes, roughly."
- **The first catalogue** is "4 intros, 4 outros, 2 verse intros, 4 verses, 2 verse outros, 2 chorus intros, 4
  choruses, 2 chorus outros, 4 bridges is plenty for now": 28 variations over nine types. The vamp and the alternate
  verse of his first list are not in it.
- **The cast.** "typically i'd go with one for verse and one for chorus, but we don't know how many companies we'd
  have at a given moment, as the user can still create/delete companies. so TRY for the one company on verses, one on
  chorus, one on bridge, one everywhere else, but we'll need fallbacks."
- **A variation holds the parts only:** who is out, who sings and how busy they are. Chords come from a separate
  list of progressions.
- **Progressions are tagged with the sections they can go in:** "sections will also need to be able to select
  appropriate chord progressions; i think just tagging each chord progression with sections it can go in is probably
  fine."
- **One mood at launch, two at most.** "i agree with the chord cataloge pushback for launch."
- **A song's order is one of a few written shapes,** and the seed picks one.
- **The quiet after an outro is 10 to 20 seconds.**
- **The small sections are sections.** "an verse intro is a short motif only played before the verse. same with
  chorus intro. verse outro and chorus outro are also just little bits after a verse or chorus."
- **Silent robots leave.** "i want silent robots to leave. or try to, at least, i get that sometimes they'll be
  leaving and get called back before they're gone, that's fine." So a song's cast does not stay out for the whole
  song.
- **In, each on "i like this":** the setlist, the opener, freelancers as the fourth company and the section on
  screen (all under [Recommended direction](#recommended-direction)).
- **After launch ("agreed"):** sections that set the mix, a tempo that eases in an outro, robots that gather on
  screen.
- **The build is direction B:** the whole design, built in five steps that can each be heard, with the first as a
  stop point ("yes, B").

## What the code says (verified 2026-12-02)

- **A world runs four kinds of clock that do not know each other.**
  - The chords: one fixed progression of 12 chords, 2 bars each, a 24-bar lap, the same in every world
    (`paletteForMeasure`, `src/engine/harmonySystem.ts`).
  - Development: the fleet's journey and one per company, each a seeded random walk of moves that last up to 16 bars
    (`src/engine/melodyJourney.ts`). A world has three or four.
  - Coming and going: each group plans its own exits and entrances on the turns of its own journey
    (`src/systems/shiftPlan.ts`, [ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#the-plan-roadmap-94)).
  - The world tune's spans, on the fleet's journey (`src/engine/tunePresentation.ts`).
- **A chord is eight slots,** with the root at slots 0 and 5 and the fifth at slot 1, and a melody is slot numbers
  that lean low. So a tune keeps its shape over any progression that keeps that convention.
- **A seeded company is one voice and one rhythm.** Its members take the founder's voice, register, rhythm settings,
  dynamics, rests, accents and sends, and keep their own notes ([COMPANIES.md](../COMPANIES.md)). A robot moved in by
  hand keeps everything of its own.
- **Seeded worlds have two companies (62 %) or three (38 %), never four,** of three or four robots each, with at
  least two freelancers. A user can make up to six, delete them all, or put every robot in one.
- **A robot heading home plays until it is in its station.** It is recalled 24 seconds before its exit
  (`RECALL_LEAD_SECONDS`), a little over the longest trip home on record (about 22 seconds; a median of 16 to 18),
  and its sound ends on a bar line ([spec](../specs/PLAY_UNTIL_IN_THE_STATION.md)).
- **A robot called back before it is docked turns back to work** (`turnBackAtPort` and the work loop's Turn-back).
  The code is built and tested, but today it cannot happen on its own: a group stays home at least 43 seconds, so
  only a hidden tab reaches it. Songs would make it ordinary.
- **The fleet is never silent today.** The last group out stays until another is out (backlog
  [60](../todo/archive/backlog-archive.md#60-audio-cover-the-silence-when-every-active-robot-is-charging), then
  roadmap 94). A gap between songs reverses that rule.
- **Nothing live replays the lifecycle.** `replayLifecycle` is proven by a test and has no caller, so replacing the
  planner breaks no save and no link.
- **Tempo is seeded between 25 and 160 BPM** across the themes (corrected 2026-12-02: 40 to 100 is Classic's band
  alone), and the user can drag it from 20 to 200. Sixteen bars last 96 seconds
  at 40 and 38 seconds at 100.
- **The Light tier sounds four robots at once** (the Audio Load Budget's tier for phones,
  [AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#audio-load-budget)).
- **One function decides what a robot plays in a measure** (`entriesOnStep`,
  `src/engine/audioEngine/melodyRegistry.ts`), and it already has a silent part (`sings === 'rest'`).
- **Leads are uneven** (launch-scope.md's probe): 19.4 % of company leads are one pitch repeated, and 27.8 % never
  develop.

## Recommended direction

**One song form per world, and everything reads it.** The form is worked out from the world and the measure alone,
as the chord of a measure is today, so nothing new is saved and a link plays the same songs. For any measure it says
which song, which section and which bar of the section. (Claude's lean; the shape of the code is the spec's.)

**A world has a setlist.** It draws four to six songs once and cycles them, as a music box has a cylinder. A
twenty-minute listen hears a song come back, and a preset world's whole repertoire can be auditioned before launch.
The first song after power-on is the opener: a short shape that reaches a chorus inside about 70 seconds, so a
stranger's first two minutes hold one. (Four to six and 70 seconds are Claude's numbers.)

**A song is a written shape filled from two lists.** The shape is an order of section types. For each type the
song draws one variation, which it keeps every time the type returns, and one progression tagged for that section,
all in the song's one mood. A variation is a row: who is out, who sings and in which arrangement, and how busy.
Unity is the chorus coming back as the same music; variety is the next song's draw; cohesion is everyone changing on
the same bar line.

| A section sets | It replaces |
|---|---|
| Its progression, restarted at the section's first bar | The fixed 24-bar lap, and launch-scope.md's tagged meander |
| Who is out | Each group's own plan (roadmap 94's windows, odds and drifting exits), and the stay |
| Which company sings its melody by seat, and how | The world tune, its spans and its dial; "a visit draws one arrangement" |
| How busy each group is, on the song's arc | The three or four journeys' random walks |

**The cast tries for four companies and falls back to freelancers.** A seeded world never has four, so the
fallback is the common case. The rows for two and for three companies are what Crawford said yes to; the others are
Claude's first cut, for the interview.

| Companies | Verse | Chorus | Bridge | Everywhere else |
|---|---|---|---|---|
| Four or more | One | The biggest | A third | A fourth |
| Three | One | The biggest | The third | Freelancers |
| Two | One | The bigger | Freelancers | Freelancers |
| One | Its lead, thin | The whole company | Freelancers | Freelancers |
| None | Freelancers | Freelancers | Freelancers | Freelancers |

Freelancers play their own melodies, so a bridge with no company melody is the contrast a bridge wants. Robots that
are out and not singing play their own melodies, as today. With no company, sections differ by who is out and how
busy.

**The small sections borrow their players.** A verse intro, verse outro, chorus intro or chorus outro has its own
bars and its own chords, but it is shorter than the swim home, so nobody comes out for it alone. It is played by
robots of the section beside it. (Claude's lean, from the 24 seconds.)

**A song ends.** During the outro every robot heads home. The sea is empty for 10 to 20 seconds, then the next
song's intro brings some out. Inside a song every section names someone, so the only silence is the one between
songs.

**Silent robots leave, as well as they can.** The form is known ahead, so a robot whose part is ending can set off
early and play all the way in, as today, and one whose next part starts before it has docked turns back. At a fast
tempo a robot cast for one section is out for a few seconds before it turns for home. Crawford: "that's fine."

**The section is on screen.** One read-only line on the Deck, such as "Song 2 · Chorus". It is the cheapest way
for a non-musician to find out what they are hearing, and it may be launch-scope.md's one line on the Deck.

## Scope, in order

Five steps, each of which can be heard. Each "done when" is Claude's first cut, to be settled in the step's own
interview.

1. **Songs on today's notes.** The form, the written shapes, who is out by section, the gap, the setlist and the
   opener. Chords restart with each section, using pieces cut from today's 12-chord table. Every robot still plays
   its own melody. The world tune and its dial come off `main` here. *Done when* a listener on the three preset
   worlds can say where a song ends and when a chorus comes back. **This is the stop point:** if it does not sound
   like songs, the fallback is launch-scope.md's plan as written (the company melody and a chord meander, no songs
   before launch).
2. **The company melody.** Seats and harmonies, and the variation says who sings and in which arrangement. This is
   the paused interview, and it is smaller now: who sings when is the section's. *Done when* Crawford knows a
   company by its tune the second time its section comes round.
3. **How busy.** The song's arc and the section set development, in place of the journeys. *Done when* a last chorus
   is audibly fuller than a first.
4. **The catalogue.** One mood of progressions, each tagged with the sections it can go in, and the variation rows
   filled to the 28. *Done when* the three preset worlds pass the twenty-minute listen.
5. **The line on the Deck.** *Done when* a stranger can say which part of the song is playing.

launch-scope.md's items 3 to 8 (mix, options, content, UI, docs, launch) follow unchanged. Steps 1 to 4 change what
a seed plays, so they land before the preset links.

## Key assumptions to validate

- [ ] **Sections sound different with four things to change** (who is out, who sings, the chords, how busy). Step 1
      on the three preset worlds, by ear.
- [ ] **Written rows hold on any roster:** two or three companies, two to six freelancers, and whatever a user
      builds. A headless run over the 121 sim worlds, counting the robots out in every section of every song: no
      section empty, a chorus fuller than its verse.
- [ ] **A chorus still reads on a phone,** where four robots sound at once. The same run at the Light tier, then
      Crawford's phone.
- [ ] **A song stays between 2 and 7 minutes from 40 to 100 BPM,** and through a tempo drag. Work out each shape's
      length in bars at both ends of the band before any shape is written.
- [ ] **Robots that shuttle in and out at a fast tempo look charming, not broken.** Crawford's eye at step 1, at
      100 BPM.
- [ ] **Turn-backs hold up as an everyday event.** Today only a hidden tab reaches them. The loop sim, with the
      form driving it.
- [ ] **A thin lead does not sink a chorus.** One company lead in five is one pitch repeated. Step 2's interview: a
      fuller band for leads, or the fuller tune gets the chorus.
- [ ] **28 rows and a mood of progressions can be written and auditioned in the time there is.** Step 1 runs on one
      row a type; count the hours the first full set takes before promising the rest.

## Not doing (and why)

- **One trip per song** (a cast that stays out and rests in place). Crawford wants silent robots to leave.
- **Transitions as a way of playing a boundary.** He hears a verse intro as a short section with its own chords.
- **Sections that cast from whoever happens to be out.** A song cannot end while companies leave on their own
  clocks.
- **Rules that build a song's order, and variations drawn from bands.** Shapes and rows are written by hand, so each
  can be heard and judged.
- **A third mood at launch.** One, or two at most: progressions are tagged by section, so every mood multiplies the
  catalogue.
- **A vamp and alternate verses.** Named in his first list, not in his launch catalogue.
- **Sections that set the mix, a tempo that eases in an outro, robots that gather on screen.** After launch.
- **A control over the song** (a skip, a song picker, an editor of shapes or rows). Not asked for; Claude's lean is
  that the box plays and the line on the Deck only reads.
- **Saving where the song is.** The form is worked out from the measure, as the chords are.

## Open questions

- **Which way a silent robot leaves.** Setting off early and playing all the way in (today's rule, and Claude's
  assumption), or falling silent on the bar line and then swimming home. Asked on 2026-12-02 and not answered.
- **How a song holds its length across tempos,** and what a tempo drag does to a song that is playing. Claude's
  lean: a song's bars are fixed when it starts.
- **How long each section type is,** in bars, and how a section's length meets its progression's.
- **How many shapes, and which.** How many songs in a setlist (four to six is Claude's number).
- **The fallback cast** for one company, for none and for a company that holds every robot, and which company gets
  the chorus: the bigger, or the one with the fuller tune.
- **What a variation row holds, field by field,** and how "how busy" is written: one level for the section, or one
  for each group.
- **What happens to Journey and Max Intensity,** two controls on every robot, once the song sets development, and to
  the 27.8 % of leads that never develop.
- **What the battery size is for** once the song sets the pace. Today a founder's sets its company's time out.
- **Who sounds when a section names more robots than the tier allows.** The Robot Load cap is first come, first
  served.
- **What a user's edit does mid-song** (a robot moved, a company made or deleted). Claude's lean: the cast is read
  again at the next section, as his "keeps doing what it's doing until the next leg" suggests.
- **Whether "can come next" ships at launch.** With one mood in one key any progression can follow any other, so
  Claude's lean is that the list arrives with the second mood. His earlier "C major is home" stands; how it applies
  is not settled.
- **The wording and place of the line on the Deck.**
- **Carried from the paused melody interview:** seats past three, what "a company changes" covers, companies built
  by hand, the dimmed controls of a member that is not the lead, whether anyone is turned down while a company
  sings, and which arrangements a variation may name (launch-scope.md's candidates).
- **CLAUDE.md.** Its Melody Logic guardrail names the world tune, and its reference list describes the lifecycle's
  plan. Crawford rewords the guardrail; the rest follows the build.
- **The numbers.** Settled 2026-12-02 (Crawford: "97 alone"): each step takes its own number when its interview
  opens, and step 1 is roadmap [97](../todo/roadmap.md#97-the-song-form-a-world-plays-songs-built-from-sections).

## What comes next

[plan.md](../todo/plan.md) holds the order, and launch-scope.md, backlog 7 and roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots) point here. Next is
`/interview-me` on step 1, songs on today's notes. The melody interview resumes at step 2.
