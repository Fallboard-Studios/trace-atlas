# Idea: The song's singer — a line over the band

**Shipped 2026-12-17 as roadmap
[103](../todo/archive/roadmap-archive.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords),
now archived; where the build moved from this idea is in [the spec's As built](../specs/THE_SINGER.md). The status
below is as it stood before the spec.**

**Status: refined with Crawford in one `/idea-refine` session, 2026-12-10, and interviewed on 2026-12-11
([the intent](../intent/the-singer.md), roadmap
[103](../todo/roadmap.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords)).** The
direction is confirmed: direction 2, the song's singer, with a second singer and an end-of-song duet that he added.
Nothing is specced or built. The interview changed four things this file leans on: up to three singers, the world's
first three freelancers made able to sing by a guardrail at spawn and loading, not one picked among the quick ones;
a casting drawn per song, with a bridge singer as well as a chorus singer; a tune's form drawn from a set (the
sentence, question and answer, AABA, AABB and others), each letter a whole pass; and harmonies and counter-melodies on
the fuller choruses at times, in place of the duet on an end repeat. The intent file is the record where the two
differ. It is Stage 6 of [plan.md](../todo/plan.md), put in after the chord grammar (Stage 5) at his word on
2026-12-10.

Crawford's points, Claude's leans and the open questions are kept apart below. A lean is not a decision.

## Problem statement

How might we give each song one voice that plays a line lasting several bars, written to its section's chords and
clearly on top of the band, so a listener knows the chorus's tune when it comes back, without turning the music box
into a generator or bringing back the world tune?

## What Crawford wants (his words and decisions, 2026-12-10)

- **Where it started:** "i still feel like a soloist of sorts is missing but don't know how to implement it."
- **A line over the section.** Of three versions put to him (a line over the section, a solo section, fills that
  answer the lead), the first.
- **Success is all four of:** a tune he can hum (the chorus's line known the second time the chorus comes round); a
  line that goes somewhere (it builds, peaks and comes home over a section, not one bar on repeat); one voice on top
  (at any moment you can tell which robot is singing); the band makes room (the others thin out or drop back while the
  line plays).
- **A freelancer sings it,** not the company's lead.
- **The line comes back developed:** a section's line returns as itself, busier or calmer with how full the song is
  at that point, the way melodies develop today.
- **Before launch, after the chords:** a stage after the chord grammar and before the mix, since it changes what a
  seed plays.
- **Three of seven variations:** question and answer (the line spans two passes, the first ending in the air, the
  second coming home); the band thins under it (room made with notes, not volume); the lead steps in when no
  freelancer can sing.
- **Direction 2, the song's singer:** each song sends one freelancer out for the whole song to sing its lines. Not
  "whoever's out", a freelancer picked a pass at a time from the robots the section has out, and not "the company
  sings it", the lead playing the line with its chairs.
- **His additions:** "sometimes let's have a second singer sing the chorus, and sometimes when the chorus repeats at
  the end of a song both can sing, with some harmonies."

## What the code says (verified 2026-12-10)

- **Every part in the box is one bar.** A home melody is 16 sixteenths (`MelodyEvent.startStep` 1 to 16), played
  every bar and developed by its group's fullness (`developMelody`), which never puts a note outside the bar
  ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-changes-srcenginemelodydevelopmentts)). Nothing plays a line longer
  than a bar.
- **A company moves as a block.** Its chairs play the lead's bar note for note, a few chord tones away
  (`chairEvents`, `chairSlot` on `chordLadder`), and the lead sits `SEAT_LEAD_MARGIN_DB` (3 dB) over its loudest chair
  ([the company melody](../MELODY_SYSTEM.md#the-company-melody-roadmap-99)).
- **A section plays its chords in passes.** A verse or chorus walks 4 to 6 chords (`WALK_CHORDS`) and plays them 2
  to 4 times; a bridge and an intro twice; an outro and a connector once. From 40 BPM up a chord lasts 3 to 6 seconds
  (the hold), so one pass of a verse or chorus runs about 12 to 36 seconds
  ([SONG_SYSTEM.md](../SONG_SYSTEM.md#a-sections-length-the-hold-and-the-passes)).
- **Since the chord grammar a line can be written to the chords.** Each section has its own key and progression, each
  chord marks its passing tones (`BuiltChord.tones`), and `passingScale` gives a chord inside the key its passing
  tones from the key ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md)). The world tune had one tune bent over a fixed lap of
  12 chords.
- **One function decides what a robot plays in a bar:** `entriesForStep` in
  [melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts), where `seatedBar` hands a chair its lead's bar,
  moved. A singer would be one more case there.
- **Who is out is the song's.** `castGroups` deals the companies and the freelancers into groups by section,
  `layGroups` lays each section's spells on its first bar, and the group in front is out for its whole section. The
  freelancers are a group of their own (the "elsewhere" group, and the bridge's in a world of two companies). Nobody
  is out for a whole song today.
- **The chorus already repeats at a song's end in two ways:** the doubled chorus (a last chorus at twice its passes,
  1 in 4 of the songs that can) and the ending chorus (the outro replaced by the chorus, thinning out or under a
  master fade, 15 % each) ([a song's roll](../SONG_SYSTEM.md#a-songs-roll-its-ending-and-its-doubled-chorus)).
- **On a phone four robots sound,** admitted Solo first, then Highlight, then the section's group in front, then the
  rest (`reconcileSounding`, [AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#audio-load-budget)).
- **"Solo" is taken:** it is Monitor Mode's control, so this doc says singer. Highlight turns every other robot down
  10 dB (`HIGHLIGHT_DIP_DB`).

### Measured (a scratch probe over the 121 sim worlds, Classic, one setlist each)

A world has two freelancers in 41 worlds, three in 5, four in 30, five in 30 and six in 15. A singer needs an attack
quick enough for the line's shortest note: its development floor at the top of the theme's tempo band (100 BPM under
Classic).

| Shortest note the attack can play | Worlds with one such freelancer | With two |
|---|---|---|
| A sixteenth | 71 of 121 | 35 |
| An eighth | 92 | 55 |
| A quarter | 113 | 85 |

Under "whoever's out" (direction 1, not taken) a freelancer was out on 80 % of chorus bars and 43 % of verse bars, the
same at 60, 100 and 160 BPM. The verse would have gone to the company's lead more often than not, and a freelancer
coming out partway would have picked a phrase up in the middle. That is why direction 2 sends the singer out on
purpose.

## What the world tune taught (roadmap 95, removed in 97)

It was hard to hear: the others dropped only 4 dB, and one or two robots were out for a world's first two and a half
minutes. In 67 of 121 worlds every note was a different length, so there was no rhythm to hold onto. Slow attacks
swallowed its notes. It was bent onto chords it was not written for. And it came round rarely: "that's way too long to
wait and a pretty boring sounding melody." The direction below answers each of these.

## Recommended direction

All of it is Claude's lean, except where it repeats a decision above.

**A song has a singer.** Each song picks one freelancer whose attack can play the line, turned song by song as the
chorus's company is, so the next song has another voice where the world has one. It comes out for the song's first
section and stays out to the song's end, then goes home for the break with everyone else. It stays in its group: in
its group's own sections it is the one singing the line, and the rest play their own melodies.

**The line.** Each song draws one line for each section type that carries one, from the world, the song's place in
the setlist and the type, as it draws the walks, so nothing is saved and a link plays the same line. A line is a
question and an answer over two passes: the first half ends on the chord's third or fifth, the second comes home to
the key's root on the section's last chord, and on an odd number of passes the last pass answers. It is built from one
short rhythm cell of two or three note lengths, repeated with its ending changed. Chord tones fall on the beats and
passing tones between them. Its notes stay inside the bar, so a note takes its letter from its own measure's chord as
the Melody Logic guardrail has it, and its shortest note is never shorter than the singer's attack can play. It comes
back developed: each bar of it goes through `developMelody` at the singer's fullness, on a path of its own.

**Where it sings.** The verse, the chorus and the bridge draw lines. The intro, which plays the chorus's chords three
times in four, plays the chorus's line calm, so the tune is heard once before the chorus; the outro, which plays the
section before it three times in four, does the same with that section's line. Connectors rest.

**On top, with room.** The singer is lifted over the loudest robot out, as a lead is over its chairs. While a phrase
sounds the group in front plays no busier than written, and in the line's rests it plays at its rating. The volume
stays steady (no pumping, his ruling on the world tune's dip). On a phone the singer is admitted with the group in
front.

**The second singer** (his). In some songs, where the world has a second freelancer that can sing, the chorus goes to
the second singer, out for the choruses, and the first sings the verse and the bridge. Lean: during the second
singer's chorus the first goes back into the band on its own melody.

**The duet** (his). In some of those songs, when the chorus repeats at the end (the doubled chorus or the ending
chorus), both sing: the chorus's singer the line, the other a harmony on the chord's ladder as a second chair finds
one, on some notes only (the answer half, or the long notes), so the second voice is heard joining.

**The fallback** (his variation 6). In a world with no freelancer that can sing (8 to 50 of 121, by how short the
line's notes go, or a user's world with no freelancers), the lead of the group in front plays the line and its chairs
harmonise it. No second singer and no duet without two singers.

## Scope, in order

Each step can be read or heard. Each "done when" is Claude's first cut, for the interview.

1. **The line, read on paper and heard on a switch.** The line maker alone, pure, with a sweep that prints each
   world's lines as note names over their chords (as the chord sweep prints chords), and a dev-only switch that hands
   one robot the line. *Done when* Crawford reads the sweep and hears the three preset worlds' chorus lines as tunes.
   **This is the stop point:** if they are not tunes, the idea stops here.
2. **The singer.** Picked per song, out for the whole song, singing its sections' lines; the fallback. *Done when*
   the three preset worlds have a singer on top through every song.
3. **Room and level.** The band calmer under a phrase, the singer's lift, its place on a phone, a `?debug` line that
   names the singer. *Done when* the singer is clear over a full chorus on a desktop and on a phone.
4. **The second singer and the duet.** *Done when* he hears a song with a second singer and a duet chorus on a
   preset world.

Then the twenty-minute listen on the three preset worlds.

## Key assumptions to validate

- [x] **The line is what is missing, not the spotlight.** Highlight a freelancer during a chorus on a preset world,
      with nothing built: if a one-bar loop on top still sounds like a loop, the line is the missing part. (Crawford,
      2026-12-11: "it still sounds like a loop".)
- [ ] **Rules can write a line you would hum.** Step 1's read and listen: the stop point.
- [ ] **A line over two passes is not a riff** when a chorus plays three or four.
- [ ] **A robot out for a whole song looks and sounds right:** two to seven minutes of one robot at work, at 40 and
      160 BPM.
- [ ] **The room does not undo "How busy":** a last chorus still fuller than its first (roadmap 100's done-when),
      counted on the song sim.
- [ ] **The singer reads on a phone,** at four robots.
- [ ] **No group is emptied:** 41 of 121 worlds have two freelancers, and a singer stays in its group.
- [ ] **The duet sounds like two singers,** not a company's block. His ear at step 4.
- [ ] **The cost stays small:** a step's read near today's (the cost table of `npm run sketch:busy`).

## Not doing (and why)

- **"Whoever's out" and "the company sings it"** (directions 1 and 3): the first changes voice mid-song and leaves
  the verse to the lead; the second is the block again.
- **A new line each time,** as a jazz solo would: his "same line, developed"; a music box comes round.
- **A solo section, and fills that answer the lead:** the two versions not taken.
- **Any control over the singer** (a dial, a picker, a mute of its own): the box plays it, and Mute, Solo and
  Highlight already reach any robot.
- **The camera following the singer:** a new idea before launch goes on the After launch list.
- **A note held over a bar line:** keeps the Melody Logic guardrail as written.
- **A robot or a voice for the singer alone:** the roster is twelve robots, and a robot's sound is its own.
- **Room made by volume:** his "no pumping".

## Open questions

- **Which sections carry a line,** and whether the intro and the outro preview it.
- **Whether the opener has a singer.** It reaches a chorus in about 70 seconds; a singer there is a stranger's first
  tune.
- **How the singer is picked:** the quickest attack, or a seeded draw among those quick enough; and how quick is
  enough (eighths or quarters).
- **Where the singer's fullness comes from:** the group in front's, its own group's, or the section's rating.
- **The second singer:** how often, whether it comes out only for the choruses, and what the first singer does
  meanwhile.
- **The duet:** which end repeats it takes (the doubled chorus, the thinning fade, the master fade), how often, which
  notes harmonise and how far away.
- **The endings:** where the singer goes in a thinning fade's order home.
- **How much room and how much lift:** the cap under a phrase, the singer's margin in dB.
- **The phone:** a rank of its own, or the group in front's.
- **The name.** "Soloist" was his first word; "Solo" is Monitor Mode's control, so this doc says singer.
- **CLAUDE.md:** whether the Melody Logic guardrail or the reference list needs a line for the singer. His wording.

## What comes next

The Highlight test passed and the interview ran on 2026-12-11, opening roadmap 103; [the intent](../intent/the-singer.md)
answers the open questions above that it reached and lists the rest under "For the spec". The spec
(`spec-driven-development`) is next, then the plan.
