# Intent: The chord grammar — a world's chords built from rules, in keys of their own

Confirmed via `interview-me` on 2026-12-07 (nine questions, each guess confirmed or corrected, then the restate:
"yes, save it to docs/intent"). Ahead of a `spec-driven-development` pass. It is Stage 5 of [plan.md](../todo/plan.md),
the chord-progression revamp, and roadmap [102](../todo/roadmap.md#102-the-chord-grammar-a-worlds-chords-built-from-rules-in-keys-of-their-own),
opened by this interview. [The idea](../ideas/chord-grammar.md) holds what Crawford said before the interview, the
code facts verified for it and the direction he confirmed; this file holds what the interview added and what the
stage builds.

Where a line is Claude's and not something Crawford ruled on, it says so. The restate carried three predictions as
Claude's own (the twelve rows become recipes; 101's Gate B leftovers stay; Claude writes the first cut of the roles
table) and his "yes" struck none: they are marked "Claude's assumption" below and the spec puts each in front of him
again.

## Outcome

Every world's chords are built by rules, not picked from hand-written rows. A moves table of about a dozen roles,
written once in roman numerals relative to a key, and a voicing recipe per quality that turns a role and a key into
eight notes with a fixed skeleton and voice-led back slots. The song form changes with it: a song's verse and chorus
are walked first, each in a key of its own, and the small sections become connectors put in only where the join needs
one.

Today a chord is one of twelve hand-voiced rows in C ([`HARMONY_PALETTES`](../../src/engine/harmonySystem.ts)), a
progression is a named list of row numbers ([`PROGRESSIONS`](../../src/data/songTables.ts)), and a song's shape fixes
where its small sections fall.

## Why now

- **Roadmap 101 closed with no batch written.** 28 hand-written progressions as row numbers would not survive the
  reshape Crawford wants ("changing how we construct chord progressions, the shape of the chord palette data, some big
  things"), so he finished 101 as it stood and put the revamp in as a stage of its own.
- **What he wants from the chords** (his paragraph to Gemini, in the idea doc): "I'd kind of rather write the rules
  about how the palette array entries are created, and so even the notes chosen are going to be super unique."
- **The listener** is whoever leaves the box on: Crawford first, then the curious non-musician the launch is for.
- **It changes what a seed plays,** so it lands before the three preset links are fixed (plan.md, Stage 11).

## Behavior

### A progression is drawn once a song

- **Per song, not per section instance.** A song's chorus is built once and returns as itself every time it comes
  round, as today's does. The verse, the chorus and the bridge each get one walk per song. (Claude's guess, "correct".)
- Why: the launch line is "a music box, not a music generator". A chorus that returns as itself is what makes a song
  read as a song, and it keeps "no two songs of a setlist alike" meaningful, since there is a fixed thing per song to
  compare.

### What a built progression is

- **A key and a roman-numeral string,** such as `verse in A · I ii7 V I`. That is the written label the deal, the
  alike rules, the pin and the `?debug` song line read in place of today's id. ("Option 1.")
- **So a progression can be written as well as replayed:** the string can be typed into the pin
  (`pin=verse:A:I-ii7-V-I` or a form the spec settles) and heard. The seed that drew it exists underneath but nothing
  reads it. The thing Crawford strikes on the sweep's paper and the thing he types into the address bar are the same
  written thing.
- The alternative, a seed number with the chord list it came out as, was laid out and not taken: it replays a walk
  but cannot write one.

### Keys: every section has one, and C is nobody's home

- **Roman numerals are relative to each section's key, not to C.** `I ii7 V` in a verse keyed on A is A, Bm7 and E;
  the same roles in a bridge keyed on D are D, Em7 and A. The moves table is written once, as roles, and the key
  letter carried on the built section is the one extra fact that turns a role into a chord name. Written in absolute
  chord names the table would be twelve copies of itself, one a root.
- **No chord is required anywhere.** Crawford, on whether C stays the anchor: "There is no requirement that C be used,
  we're just using it as an anchor to limit the music theory aspect of all this when writing notation." Then, asked
  whether even that anchor should stay: no. A section's first chord, a connector's path and a song's last chord are
  the table's and the seed's; C has no special place in the notation or the music. If a world's first section is in C
  it is because the seed drew it.
- **A section may start on any chord,** away from its key's home included. His words: "Anything may start on away
  from home. A verse can start on a VI major chord if it needs to." So the roles table holds roles outside the key's
  own scale (`bIII`, `bVII`, a `VI` major), each voiced from its own chord's scale.
- **The seed picks the next section's key from the keys that share a chord with the section before,** so a connector
  always exists. The rating says how far the key may move: low keeps the same or a near key, high lets it go further.
  **The same key is kept more often than not,** so a key change is an event in a song, not every join. (Claude's guess,
  "correct".) Drawing from any of the twelve was laid out and not taken: some joins have no common chord, and a
  connector that has to invent a path is where a chord that makes no sense after the one before comes from.
- Where home is heard was asked as gravity versus a gate at a song's edges; his answer made both moot. The roles
  table's distance-from-home column and the rating's band remain how far a walk may drift inside its key; nothing is
  a gate.

### The form: verse, then chorus, then the joins

Crawford, 2026-12-07: "we should write the verse, then the chorus, then we add verse intro/outros and chorus
intro/outros as needed to get back to C (for outros if needed) or get from C to whatever key the verse/chorus we're
leading to is. intros and outros are not required. songs also have intros and outros. those don't neccesarily need to
be in C either - ideally they're variants on the chorus or verse most of the time. i know this is a big change." (The
"get back to C" was relaxed two answers later: see the connectors below.)

- **The verse is walked first, then the chorus,** each in its key, each free to start on any chord. The bridge, in a
  song that has one, is walked the same way.
- **The four small sections (verse intro, verse outro, chorus intro, chorus outro) stop being fixed parts of a song
  shape.** They are connectors, and they are not required.
- **A connector is needed when the moves table has no direct move** from one section's last chord to the next
  section's first. If the verse's last chord has the chorus's first on its "can come next" list, they join directly
  and nothing is written. If not, a short connector of two to four chords is walked from the verse's last chord to a
  chord that leads into the chorus's first. (Claude's guess, "correct".) A rule by section type ("a chorus always gets
  an intro") was laid out and not taken: the table's rule is the one that gives "as needed" a checkable meaning, and
  it is what the sweep shows, a connector exactly where the join needed one.
- **The seed may also add a connector for the breath** where the join is legal, drawn from the rating, so songs do
  not all compress to verse-chorus-verse-chorus. (Claude's addition in the same guess, confirmed with it.)
- **A connector does not go through C or any required chord.** His clarification: "we don't have to have intros and
  outros of verses/choruses go through a C chord. perhaps they have a common chord they can use to traverse, or do
  something similarly like the song intro/outro where it borrows from the verse/chorus." So a connector joins on a
  chord both keys own (A is `I` in A and `V` in D, so a verse in A hands off to a bridge in D through A itself), or
  borrows from the verse or chorus the way a song intro does.
- **The exit column of the idea doc** (each section type saying what its last chord wants to lead into) is replaced
  by this: the join is read from the two sections' actual chords and keys, not from a per-type rule.
- **The four song shapes of roadmap 97** (the opener, `two-verses`, `bridge`, `back-to-verse`) are reshaped by this.
  What of them survives (the count of verses and choruses, whether there is a bridge, the doubled chorus and the
  endings of 101) is for the spec. (Claude's reading of the change.)

### A song's intro and outro

- **Most of the time a variant of the chorus or verse: the same chords, played plainer.** The intro is the chorus's
  chord list as it stands, voiced with fewer colours because the song map's rating is low there, so the listener hears
  the chorus coming before it arrives. The outro is the verse's or chorus's list, its last chord swapped for one the
  table lets the song end on. ("those are all great.")
- **Now and then its own walk,** about one song in four, so a setlist is not all preview-and-reprise. (Claude's
  reading of "most of the time", confirmed with the above.)
- **Not pinned to any key or chord.** An intro that borrows from the chorus is in the chorus's key.
- A slice (the first two or three chords held, the last two or three to land) was laid out and not taken; it stays the
  fix for an outro that sounds like a fifth chorus, if the listen finds one.

### The voicing, the ladder and the dial

From the idea doc, confirmed there and not reopened here:

- **A voicing recipe per quality** (major, minor 7, dominant 7, sus, add 9, 6/9) turns a role and a key into eight
  notes. Slots 0 to 2 are the skeleton (bass, fifth, third or fourth). Slots 3 and 4 are the colours the rating
  admits. Slots 5 to 7 are voice-led from the previous row, each taking the nearest chord tone of the new chord to the
  note it held, so a repeated motif steps instead of leaping; or, on a chord's last bar, the move's written bridge
  notes.
- **The ladder is built first,** from chord tones only; a row's data marks which slots are chord tones and which are
  bridge tones, because the chairs and the pitch step walk every distinct note of a row today.
- **The rating is the dial, loosely:** `ratingAt` sets a band for how far from the key's home a move may go, how many
  colours a voicing takes, and now how far a key may move at a join. Busy and rich become one dial.
- **The bridge column** on a move: written, optional, sparse, off key allowed; in slots 5 to 7 of the chord being
  left, for the last bar of its hold only; never invented by the generator.
- **Every other note is from its chord's own scale.** No altered chords at launch.
- **The character moves by section,** not by world or by song.

### The sweep, then the listen

- **Read first, then ear.** A harness prints a world's setlist by section as `<type> in <key> · <roman numerals>` and
  as chord names, every row with its eight notes and the reason on each slot (skeleton, the ninth, voice-led from G,
  bridge from the move), every chord with the move it came from, and every connector marked as one, for the three
  preset worlds and a hundred seeds. Crawford reads hundreds of worlds on paper and strikes a reason, not a note,
  before listening to any.
- **Done when** the sweep reads clean to him and then the three preset worlds (Kryndara 12, 68; Vessport Null −84,
  131; Halcyon Drift 143, −57) pass the twenty-minute listen with whatever they draw. 101's done line, carried over.

### One roadmap item, in slices

- **Roadmap 102, built in slices, one PR a slice, the sweep rerun on each, the listen at the end.** ("one item in
  slices.") The order is a lean for the plan: the sweep print first, on today's twelve rows read as recipes; then the
  keyed walk and the connectors (the song form change); then the voicing recipe and the ladder; then the rating dial
  and the bridge column.
- Two items (the form and the walk heard on today's voicings, then the voicing work) was laid out and not taken: a
  listen at the end of the first on voicings already known to be the thing to change tells little, and read-then-listen
  is the whole method.

## Style / constraint

- **A wrong note is the failure that counts:** a note in a row that clashes with its chord, or a chord that makes no
  sense after the one before. Drab sameness and losing home come after it (the idea session's ranking, kept).
- **Crawford's evenings are the limit.** Claude writes the first cut of the roles table, the moves, the recipes and
  the rating's bands; he strikes on the sweep. (Claude's assumption.)
- **Seeded behaviour, no control.** The user sets none of it and nothing new is saved: the same world plays the same
  songs with the same chords, and a link holds.
- **The pin stays developer-only,** read only on the dev server, as 101 built it.
- **Melody Logic holds, reshaped.** A melody still stores slot numbers 0 to 7, never a note; a note still takes its
  letter from the chord of the measure it sounds in. What a progression stores changes from rows of a table to a key
  and roles, and the guardrail's wording moves with it: that is a documented change to CLAUDE.md's guardrail, not a
  relaxing of it, and the spec writes the new sentence.
- **On the one music clock.** Chords change on bar lines by the hold; a connector is counted in measures like any
  section.
- **Pre-v1: no "keep the existing sound" clause.** What every seed plays changes; the twelve rows and twelve
  progressions are not protected.

## Out of scope

- **Generated chromatic approach tones:** a wrong note's home. Off-key notes come only from the written bridge column.
- **A per-world harmonic weather** of continuous dials (Gemini's Direction B); its masks and checks live on as tests.
- **A mood tag, a Mood row and a tag filter.** Backlog [7](../todo/archive/backlog-archive.md#7-audio-tagged-chord-progressions-seeded-mood-chain--tag-filter)
  closes with this stage without them: its "can come next" list is the moves table, and its "C major is home" is
  dropped by Crawford's word.
- **Per-robot or per-company voicings.** After launch.
- **A chord's own length** (101's Q3): every chord still lasts the hold.
- **Altered chords** (row 11, E7 altered, goes with the rows) and a second key held across a whole world.
- **Hand-written batches of progressions as row numbers:** the thing this stage replaces. The
  writing sheet (`CATALOGUE_SHEET.md`) is rewritten or retired by the spec. (Retired: removed at the spec's Q14, and
  the [chord grammar's sheet](../reference/CHORD_GRAMMAR_SHEET.md) took its place.)
- **The twelve rows and twelve progressions** go, surviving only as the recipes' worked examples. (Claude's
  assumption.)
- **101's Gate B leftovers** (a thinning fade's last group heard in the break after a drag; fewer notes after a drag
  to 160 BPM; songs over 7 minutes) and backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)
  stay where they are unless the form change moves one for free. (Claude's assumption.)

## For the spec

Open after the interview; the spec settles each and puts it in front of Crawford.

- The exact form of the pin and the `?debug` lines for a keyed, built progression, and how a built row is spelt
  (sharps or flats by key).
- The roles table's first cut: the roles, their recipes, home distances, section tags and "can come next" lists;
  which keys count as sharing a chord; the rating's bands for distance, colours and key moves at 20, 50 and 80.
- What of the four song shapes survives, and how the opener, the doubled chorus and the three endings of 101 sit on
  a form of walked sections and connectors.
- The "no two songs of a setlist alike" and "verse, chorus and bridge differ" rules on key-and-roles strings.
- Whether the bridge column is gated by the rating and by section type.
- How a connector's chords count for fullness and the cast (the small sections carry cast rows and section maps
  today).
- The order of the slices and what each one's sweep column shows.
