# Intent: The song's singers — up to three freelancers sing tunes written to a song's chords

**Shipped 2026-12-17 as roadmap
[103](../todo/archive/roadmap-archive.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords),
now archived; the spec's As built is where the build moved from this file.**

Confirmed via `interview-me` on 2026-12-11 (nine questions, each guess confirmed or corrected, then the restate:
"yes, write the intent file"). Ahead of a `spec-driven-development` pass. It is Stage 6 of [plan.md](../todo/plan.md)
and roadmap [103](../todo/roadmap.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords),
opened by this interview. [The idea](../ideas/the-singer.md) holds what Crawford said before the interview, the code
facts and measurements behind it and the direction he confirmed on 2026-12-10; this file holds what the interview
changed and what the stage builds. Where the two differ, this file is the record.

Where a line is Claude's and not something Crawford ruled on, it says so. The restate carried nine of Claude's leans
(the edges of a song, the range, coming back developed, the fuller choruses, room and level, the phone, the fallback,
CLAUDE.md, the build order) and his "yes" struck none: they are marked "Claude's assumption" below and the spec puts
each in front of him again.

**The Highlight test, before the interview** (the idea's first assumption): Crawford highlighted a freelancer in a
chorus on a preset world, with nothing built. "It still sounds like a loop." The tune is the missing part, not the
spotlight.

## Outcome

Each song has up to three singers, all freelancers, and each sings tunes written to that song's chords. The main
singer is out for the whole song and sings the verse; a chorus singer and a bridge singer come out for their own
sections. On the fuller choruses the others join at times, with a harmony or a counter-melody. A section's tune comes
back as itself each time the section does, busier or calmer with the song, so the chorus can be hummed the second
time it comes round.

Today every part in the box is one bar long: a robot plays its home melody every bar, developed by its group's
fullness, and a company's chairs follow their lead a few chord tones away
([MELODY_SYSTEM.md](../MELODY_SYSTEM.md)). Nothing plays a line longer than a bar, and nobody is out for a whole song.

## Why now

- **Where it started:** "i still feel like a soloist of sorts is missing but don't know how to implement it"
  (2026-12-10).
- **The chord grammar is in** (roadmap
  [102](../todo/archive/roadmap-archive.md#102-the-chord-grammar-a-worlds-chords-built-from-rules-in-keys-of-their-own),
  closed 2026-12-11): every section has a key and a progression of its own and every chord marks its passing tones, so
  a tune can be written to the chords it sounds over. The world tune of roadmap 95 was one tune bent over a fixed lap
  of twelve chords.
- **The Highlight test** above: a freelancer in the spotlight still plays a loop.
- **It changes what a seed plays,** so it lands before the mix and before the three preset links are fixed
  (plan.md's later stages). "Before launch, after the chords" (2026-12-10).
- **The listener** is whoever leaves the box on: Crawford first, then the curious non-musician the launch is for.

## Behavior

### The tune: a form drawn from a set, a letter a pass

- **A tune's unit is a whole pass** (Q1: "the sentence, but it should be longer than two bars, it should be the length
  of the progression of whatever it's singing over"). One letter of a tune's form is one pass of its section's chords:
  4 to 6 chords, 8 to 12 bars at 100 BPM, about 12 to 36 seconds at any tempo from 40 BPM up.
- **The form is drawn from a set** (Q2: "i'm not scared of variety here. question and answer should be one form, but
  i'm not siloing us to just that one form. AABA, AABB, plenty of other options are on the table"). The set holds the
  sentence (an idea, the idea again, then a climb to the tune's high point and a landing), question and answer (the
  first pass ends in the air, the next comes home), AABA, AABB and others. B is a second idea over the same chords:
  the section's progression does not change under it.
- **Drawn, not saved.** A song draws its forms and its tunes from the world, the song's place in the setlist and the
  section type, as it draws its walks, so nothing new is saved and a link plays the same tunes.
- **The same tune, developed** (his, 2026-12-10): a section's tune returns as itself each time the section does,
  busier or calmer with how full the song is at that point, never a new tune each time.

### The passes come first

- **A section keeps the passes the song form gives it** (Q3), 2 to 4 for a verse or a chorus, 2 for a bridge, and its
  tune's form is drawn from the forms with that many letters. The form never sets a section's length: section lengths
  passed roadmaps 97 and 101's listens, and a song with no singer keeps the same length as one with.

### Who sings: the first freelancers, made able to

- **The singers are the world's first freelancers in roster order** (Q4: "let's go with the first freelancer that
  appears"). There is no filter by attack and no merging of notes for a slow singer.
- **A guardrail when the world is generated or loaded** makes each singer able to play every note its tunes need (Q4:
  "let's put some guardrails up on it's seeding/loading so that it can play all notes needed for the melody"). It
  holds where a robot is first given its sound: at spawn, in the session baseline, and in the loading screen's aspect
  deal and its re-deal.
- **A user can break it, and that is fine** (Q4: "this could theoretically be broken by a user changing the robot or
  tempo but that's ok, as long as it starts sounding good"). Nothing re-applies the guardrail after a hand edit or a
  tempo drag.
- **The singer wins over a slow pick, on attack only** (Q8). A singer dealt the Envelope row's Swelling (attack 0.3 to
  1.2 s) or Bowed (0.4 to 1.2 s) gets an attack quick enough for its tunes and keeps the rest of the pick (its sustain
  and release), so a Bowed singer still sounds bowed, only in time. This is the reverse of the founder rule
  ("any theme etc that has tighter rules takes precedence of course", [COMPANIES.md](../COMPANIES.md)) for this one
  field on these robots, by his word.
- **The range too** (Claude's assumption): the guardrail also gives a singer an octave range that holds its tunes, and
  where a Voice pick fights it, the singer wins as it does on attack.
- **Freelancers today keep the theme's bands** ("a thin freelancer is texture", COMPANIES.md). The first three no
  longer do on these fields; every other freelancer is unchanged, slow pads included.

### Up to three, cast per song

- **Up to three singers** (Q5: "up to three. a separate one could sing the chorus. a third could sing the bridge"):
  the main singer (the verse), a chorus singer and a bridge singer, the first three freelancers. Every seeded world has
  at least two freelancers and 80 of the 121 sim worlds have three or more; in a world of two the bridge stays with the
  main singer.
- **Each song draws its casting** (Q6: "per song"): one voice for the whole song, a separate chorus singer, or all
  three, so the songs of a setlist differ in who sings what. The 2026-12-10 "sometimes let's have a second singer sing
  the chorus" is this draw.
- **Fewer freelancers** (Claude's assumption): in a user's world with one freelancer it sings every section; with none,
  the lead of the group in front sings the tune and its chairs harmonise it (his variation 6, 2026-12-10). No second
  singer, harmony or counter-melody without a second singer.

### Where the singers are

- **The main singer is out for the whole song; the chorus and bridge singers come out for their own sections** (Q7).
  While the chorus singer sings, the main singer plays its own one-bar melody in the band, so it is already out when a
  fuller chorus wants it. The chorus and bridge singers come out and go home with their sections, the way groups do
  today, so a second voice arriving is something you see. Everyone goes home for the break between songs.

### The fuller choruses: harmony and counter-melody

- **On the fuller choruses the singers join at times** (Q5: "on more developed choruses they could sing harmonies or
  even counter melodies at times"), drawn per song with the casting (Q6). This replaces the 2026-12-10 duet, which was
  only for a chorus repeated at a song's end.
- **A harmony** is the tune's own rhythm a few chord tones away, as a company's chairs follow their lead today. **A
  counter-melody** is a second tune with its own rhythm, moving where the tune holds and holding where it moves. (Both
  definitions are Claude's, put to him in Q9 and not corrected.)
- **"Fuller" means a chorus the song's intensity map rates high,** most often the later ones (roadmap 100's rating).
  (Claude's assumption.)

### The edges of a song

- **The intro sings the chorus's tune, calm,** where it plays the chorus's chords (three intros in four), so the tune
  is heard once before the chorus; **the outro sings the tune of the section before it,** where it plays that
  section's chords; **the connectors rest.** (Claude's assumption.)
- **The opener has singers like any song.** It reaches its chorus in about 70 seconds; its tune is a stranger's first.
  (Claude's assumption.)

### Room and level

- **The band makes room with notes, not volume** (his, 2026-12-10: "no pumping"). While a phrase sounds, the group in
  front plays no busier than written; in the tune's rests it plays at its rating. (Claude's assumption, the mechanism.)
- **The singer sits over the loudest robot out,** as a company's lead sits over its chairs. (Claude's assumption.) The
  cap and the margin are first cuts, set at a listen.
- **On a phone** (four robots sound) the singers are admitted with the group in front. (Claude's assumption.)
- **A `?debug` line names the singers** and what each is singing. (Claude's assumption.)

### The stop point, then the slices

- **One roadmap item, built in slices, a listen at each.** The order (Claude's assumption, his "yes"):
  1. **The tune, read on paper and heard on a switch.** The tune maker alone, pure; a sweep that prints each world's
     tunes as note names over their chords, as the chord sweep prints chords; and a dev-only switch that hands one
     robot a tune. **The stop point:** done when Crawford reads the sweep and hears the three preset worlds' chorus
     tunes as tunes. If they are not tunes, the stage stops here.
  2. **The singers:** the guardrail, the casting per song, where they are, the fallback.
  3. **Room and level:** the band calmer under a phrase, the singer's margin, the phone, the `?debug` line.
  4. **The harmony** on the fuller choruses.
  5. **The counter-melody** (Q9: "both, built last"), on the tune maker step 1 proved.
- **Then the twenty-minute listen** on the three preset worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon
  Drift 143, −57).

## Style / constraint

- **A music box, not a generator.** A tune comes round and is known; its success is the four tests of 2026-12-10: a
  tune he can hum, a tune that goes somewhere, one voice on top, the band makes room.
- **Seeded behaviour, no control.** The user sets none of it and nothing new is saved; an untouched world still saves
  and shares as `robotOverrides: {}`.
- **Melody Logic holds as written** (Claude's assumption): a tune stores note indices, every note sounds inside its
  bar, and a note takes its letter from the chord of the measure it sounds in. A tune longer than a bar is a list of
  bars, so the guardrail needs no new sentence; MELODY_SYSTEM.md takes the singers into CLAUDE.md's reference line.
- **On the one music clock.** Singers come out and go home on bar lines through the docking machine, and a tune's
  bars are counted in measures like everything else in a song.
- **Pre-v1: no "keep the existing sound" clause.** What every seed plays changes, the first three freelancers' sounds
  included.

## Out of scope

- **Any control over the singers** (a dial, a picker, a mute of their own): the box plays them, and Mute, Solo and
  Highlight already reach any robot.
- **A new tune each time a section comes round,** as a jazz solo would.
- **A tune setting its section's length** (Q3).
- **Choosing singers by attack, or merging a slow singer's notes** (Q4's two options, not taken).
- **A new singer each song, turned through every freelancer** (Q5's second option, not taken): it would make every
  freelancer quick.
- **A note held over a bar line.**
- **Room made by volume.**
- **The camera following a singer:** a new idea before launch goes on the After launch list.
- **A robot or a voice for the singers alone:** the roster is twelve robots, and a robot's sound is its own.
- **A solo section, and fills that answer the lead** (the versions not taken on 2026-12-10).

## For the spec

Open after the interview; the spec settles each and puts it in front of Crawford.

- **The forms:** the set's first cut by number of passes (two, three and four letters), how a form is drawn, and what
  a doubled chorus (twice its passes) and the ending chorus sing.
- **The tune maker:** how a pass-long idea is built so it can be hummed (the 2026-12-10 lean: a rhythm cell of two or
  three note lengths repeated, chord tones on the beats, passing tones between, a high point and a landing), how B
  differs from A, how the question ends in the air and the answer comes home, and its shortest note.
- **The guardrail's numbers:** how quick is quick enough (eighths or sixteenths, at the top of the theme's tempo band),
  the range it gives, and where it sits in the derive path (beside the founder bands) so the baseline and the deal stay
  one derivation and an untouched world still diffs to `{}`.
- **The casting draw:** the shares of one voice, a chorus singer and all three, and how often a fuller chorus takes a
  harmony or a counter-melody.
- **How a singer sits with the cast's groups:** the main singer out for a whole song while its group (the "elsewhere"
  group, or a section's in a world of one or two companies) keeps its own sections and spells.
- **The edges' details:** what an intro or an outro with a walk of its own sings (one in four of each), and how the
  tune lands where an outro's last role is swapped for one a song may end on (`OUTRO_VARIANT_ODDS`,
  [SONG_SYSTEM.md](../SONG_SYSTEM.md)).
- **Where the singers go in a thinning fade's order home,** and under a master fade.
- **The singer's fullness:** the group in front's, its own group's, or the section's rating.
- **The harmony's notes** (which, and how far away) and **the counter-melody's rules.**
- **The sweep's columns and the dev switch's form** (a `?pin=` entry or a parameter of its own; dev server only).
- **The name.** "Soloist" was his first word; "Solo" is Monitor Mode's control, so the docs say singer.
