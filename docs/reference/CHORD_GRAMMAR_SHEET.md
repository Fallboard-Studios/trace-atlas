# The Chord Grammar: the sheet

What to have in front of you when reading the chord sweep and striking what it shows (roadmap 102, Stage 5 of
[plan.md](../todo/plan.md)). It is kept true as the table changes: every strike updates it on the branch that makes
it.

**This sheet replaced the catalogue's writing sheet** (`CATALOGUE_SHEET.md`), whose chord table and twelve
progressions the walks replaced. That sheet was removed at Gate R2 (Crawford, 2026-12-08, the spec's Q14); it is in
the git history.

- The record of what was decided: [the intent](../intent/chord-grammar.md). The design:
  [the spec](../specs/CHORD_GRAMMAR.md), §1.3 to §1.15, and where the build moved from it, its
  [§8, "As built"](../specs/CHORD_GRAMMAR.md#8-as-built). The plan and its Results:
  [docs/tasks/CHORD_GRAMMAR.md](../tasks/CHORD_GRAMMAR.md).
- The code: the roles table is `ROLES` in
  [src/data/chordRoles.ts](../../src/data/chordRoles.ts); the walk, the keys and the joins are in
  [src/engine/chordWalk.ts](../../src/engine/chordWalk.ts); the dial is `dialOf` and `bandOf` in
  [src/engine/songDial.ts](../../src/engine/songDial.ts); the recipes, the spelling, the scales, the slot order and
  the passing tones are in [src/engine/harmonySystem.ts](../../src/engine/harmonySystem.ts)
  (`RECIPES`, `spellChord`, `SCALES`, `slotOrder`, `passingScale`, `TAKEN_OUT`), and a section's chords are voiced by
  `chordOf` in [src/engine/songWalks.ts](../../src/engine/songWalks.ts); the numbers are the chord grammar block of
  [src/constants/index.ts](../../src/constants/index.ts); the sweep is
  [src/systems/chordSweep.ts](../../src/systems/chordSweep.ts) (the rows), with its checks, tallies and report beside
  it (`chordSweepChecks.ts`, `chordSweepTallies.ts`, `chordSweepReport.ts`).

## The words

- **A key** is one of twelve major keys, named with flats: C, Db, D, Eb, E, F, Gb, G, Ab, A, Bb, B. Each section has
  its own.
- **A role** is a chord named by its place in a key: `ii7` is the minor seventh on the key's second degree, Dm7 in C
  and Bm7 in A. A song stores roles and keys, never a letter.
- **A move** is one role to the next, allowed where the next is on the first's list.
- **A walk** is a section's roles, each a move from the one before. A section played more than once is a cycle: its
  last role moves to its first, so a pass can start again.
- **A written progression** is a key and a walk: `verse in A · I ii7 V I`.
- **A connector** is two to four chords written at a join between two sections, so the leaving chord gets to the
  arriving one.
- **The dial** is a section's reading of its song's map at its place, plus its type's lean, 0 to 100. **The band** is
  the third it falls in: low, mid or high. The band sets how far a walk reaches, the colours, how far a key moves and
  how often a join breathes.
- **A passing tone** is a note off the chord, in one of its back slots: from the key's scale on a chord the key owns,
  from the chord's own on a borrowed one.

## The roles table

As `ROLES` holds it (2026-12-10). The chord column is the role in C, for reading only. **Distance** is from home: 0
home, 1 the key's own chords, 2 the edge, 3 away. **Sections** is where a walk may pick the role ("all" is intro,
verse, chorus, bridge and outro); a connector may use any role. **Ends** marks the roles a song may end on.

| Role | In C | Quality | Distance | Sections | Can come next | Ends |
|---|---|---|---|---|---|---|
| `I` | C | major | 0 | all | `ii7` `iii7` `IV` `V` `V7` `vi7` `bVII` `Isus` `VI` | yes |
| `Isus` | Csus | sus | 0 | all | `I` `IV` `V` `ii7` `bVII` | yes |
| `ii7` | Dm7 | minor 7 | 1 | all | `V` `V7` `IV` `I` `iii7` `bVII` | no |
| `iii7` | Em7 | minor 7 | 2 | verse, bridge | `vi7` `IV` `ii7` | no |
| `IV` | F | major | 1 | all | `I` `V` `V7` `ii7` `vi7` `bVII` `Isus` | yes |
| `V` | G | major | 1 | all | `I` `vi7` `IV` `Isus` `bVI` | no |
| `V7` | G7 | dominant 7 | 1 | all | `I` `vi7` `bVI` | no |
| `vi7` | Am7 | minor 7 | 1 | all | `IV` `ii7` `V` `bVII` `iii7` `I` `II7` `III7` | yes |
| `bVII` | B♭ | major | 2 | intro, chorus, bridge | `IV` `I` `bVI` `bIII` `V` | no |
| `bVI` | A♭maj7 | major 7 | 3 | chorus, bridge | `bVII` `V` `bIII` `IV` | no |
| `bIII` | E♭ | major | 3 | verse, bridge | `bVII` `bVI` `IV` `I` | no |
| `VI` | A | major | 3 | verse, bridge | `ii7` `IV` `bVII` `II7` `III7` | no |
| `II7` | D7 | dominant 7 | 2 | chorus, bridge | `V` `V7` `IV` | no |
| `III7` | E7♭9, the secondary dominant of Am7 | dominant 7 flat 9 | 3 | verse, chorus, bridge | `IV` `ii7` `bVII` `vi7` | yes |

No role lists itself, so no walk plays a chord twice in a row. `I → VI` and `vi7 → II7` were added at Task 5 so `VI`
and `II7` can be reached at all. `III7` was added at Gate R2 (Crawford, 2026-12-08), with the moves into it from
`vi7` and `VI`, and `VI → II7` and `Isus → bVII` beside it. `bV7`, the tritone substitution for `V7`, was added with
it, with moves into it from `I`, `ii7`, `IV` and `II7`, and struck whole at Gate R4 (Crawford, 2026-12-10: "the
tritone sub works in blues and jazz but not here"). `III7`'s flat nine, written by hand on the stepping stone "for
now", went with the stone and came back at Gate R3 (Crawford, 2026-12-08) as a quality of its own, dominant 7 flat
9: F♮ in C's E7♭9, its second colour. The walk hears it as the dominant 7 it is built on, so `III7` of G is `II7` of
A to a key move or a join, as before.

There is no bridge column. One was built (a note raised a half step on the way out of `IV → V`, `V → vi7` and
`I → ii7`) and struck whole at Gate R4 (Crawford, 2026-12-10): every note of a chord is its own for all of its bars.
The spec's [§1.11](../specs/CHORD_GRAMMAR.md#111-the-bridge-column-struck) keeps the record.

## The numbers

The chord grammar block of `constants/index.ts`, first cuts each:

| Constant | Value | What it does |
|---|---|---|
| `DIAL_BANDS` | low 0 to 33, mid 34 to 66, high 67 to 100 | Where a section's dial falls: its band |
| `DISTANCE_BY_BAND` | low 1, mid 2, high 3 | The farthest distance a band's walk may pick |
| `COLOURS_BY_BAND` | low 1, mid 1 or 2 (a draw), high 2 | The colours a band's chords are voiced with |
| `KEY_STEPS_BY_BAND` | low 0, mid 1, high 3 | How far round the circle of fifths a key may move at a join |
| `KEY_KEPT_ODDS` | 2 in 3 | A join that may move its key keeps it this often |
| `BREATH_ODDS_BY_BAND` | low 0.4, mid 0.25, high 0.1 | A direct join still breathes through a two-chord connector this often |
| `WALK_CHORDS` | verse and chorus 4 to 6 (4 to 8 until Gate R2), bridge 4, intro 3 or 4, outro 4 | A walk's chord count, an even draw (a connector is searched, not walked: 2 to 4 chords, `connectorOf`) |
| `WALK_REDRAWS_MAX` | 20 | Walks drawn for a cycle before the fallback `I IV V I` |
| `INTRO_VARIANT_ODDS`, `OUTRO_VARIANT_ODDS` | 0.75 each | The intro plays the chorus, plainer; the outro plays the section before, ended |
| `SLOT_ORDER_ODDS` | root and fifth 0.15, upper slots 0.4 | A chord's root and fifth swap this often; its slots 2 to 4 take another order this often (the one keeping the most of the chord before) |
| `BACK_KEPT_ODDS` | 0.5 | A back slot keeps the note it held in the chord before this often, where the new chord has it |

**The band a section reads.** A section's dial is the song map at its centre (the sections spaced evenly along the
song) plus its type's lean: the chorus +10, the verse and bridge −5, the intro and outro −10. A type's walk and key
move read the lowest band of its sections in the song, so a walk two sections share fits both; a section playing a
copy (an intro the chorus's, an outro the section before's) keeps its source's roles. Its colours are its own band's,
and an intro that plays the chorus plays it at one colour whatever its band. A connector reads the band of the section
it leads into: its search's distance and the odds it breathes. Under Classic's bands the sweep's sections are 12 %
low, 60 % mid and 28 % high.

## How a song is walked

First each section of the shape reads its dial and band. Then the walks, in this order: the verse, the chorus, the
bridge, then the intro and outro, then the joins, whatever the shape's order.

1. **The verse's key** is an even pick of the twelve; its walk is drawn in it, within its band's distance.
2. **The chorus's key** moves from the verse's: in the low band kept; else kept 2 times in 3, else an even pick among
   the keys within the band's steps round the circle of fifths that share a chord with it (every pair of keys does,
   on this table). Its walk is
   drawn again if it plays the verse's roles. **The bridge's key** moves from the chorus's the same way, and differs
   from both by roles.
3. **The intro** plays the chorus 3 times in 4, else its own walk in the key of the section after it. **The outro**
   plays the section before it 3 times in 4, its last role swapped for the first of `I`, `vi7`, `IV`, `Isus` the role
   before can move to; else its own walk, ending on a role that ends.
4. **Each join** between two sections in a row: direct where the leaving chord moves to the arriving one, read in
   either key. Else a connector is **needed**: the shortest path of two to four chords from the leaving chord, which
   may switch to the arriving key on a chord both keys own, to a chord that moves to the arriving one, each within the
   arriving section's band's distance. None inside the band: the band is **lifted** to distance 3. None at four
   chords: the connector is **borrowed** (`V7` when the arriving chord is `I`, else the arriving section's last two
   roles). At a direct join a two-chord **breath** may still be written, at the arriving band's odds. Two choruses in a
   row are one section's loop and are never joined.
5. **A connector's name:** after a verse a `verseOutro`, after a chorus a `chorusOutro`; after an intro or a bridge
   the arriving section's intro, `verseIntro` or `chorusIntro`. It borrows its neighbour's players, plays once, and
   nobody comes out for it.

## How a role becomes a chord

A role in a key is a root (the key's tonic plus the role's degree) and a quality. The quality's **recipe** turns it
into eight notes (`voiceChord`; the [spec](../specs/CHORD_GRAMMAR.md)'s §1.9; the whole of it, with the old twelve
rows as worked examples, in [HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#the-recipe)). Five recipes, each five tones: the
skeleton, then the first and the second colour.

| Quality | Roles | Skeleton | First colour | Second colour | Scale |
|---|---|---|---|---|---|
| major | `I` `IV` `V` `bVII` `bIII` `VI` | root · fifth · third | ninth | sixth | major |
| major 7 | `bVI` | root · fifth · third | major seventh | ninth | major |
| minor 7 | `ii7` `iii7` `vi7` | root · fifth · minor third | seventh | eleventh | dorian |
| dominant 7 | `V7` `II7` | root · fifth · third | seventh | ninth | mixolydian |
| dominant 7 flat 9 | `III7` | root · fifth · third | seventh | flat ninth | phrygian dominant |
| sus | `Isus` | root · fifth · fourth | ninth | sixth | major |

**The slots.** The front, 0 to 4: the skeleton (root, fifth, third or fourth), then the first colour, then the second
colour at two colours or the third (or fourth) again at one. Four distinct chord tones at one colour, five at two.
The back, 5 to 7: the notes the chord's song's tune needs of it first (reserved, on a sung section), then a note
kept from the chord before, else picked: the colours first, then a passing tone, then root,
fifth and third. So `I` in C, with no chord before, is `C G E D A D A F` at two colours (F the passing tone) and
`C G E D E D F C` at one; `ii7` in C is `D A F C G C G E`.

- **The colours** are the band's: one in the low band, one or two in the mid (a draw a section type), two in the high;
  an intro that plays the chorus takes one, its plainer voicing.
- **The slot order:** a chord's root and fifth swap about one chord in seven (`SLOT_ORDER_ODDS`, 0.15), so slot 0
  plays the fifth; its slots 2 to 4 take another order 2 times in 5, the one that keeps the most notes of the chord
  before in their slots. The name stays the role's root.
- **The back slots:** in this order, the reserved first (a rule of the tune's, `reserve` on `voiceChord`): the notes
  the chord's song's tune needs of it (`tuneNeeds`, `tuneMaker.ts`) are laid in slots 5 up, each marked as a passing
  tone, and a reserved slot ignores its draw pair, so no pair shifts (slot 6 still keeps and picks on the second pair,
  slot 7 on the third); then, each slot not reserved keeps the note it held in the chord
  before half the time (`BACK_KEPT_ODDS`), where the new
  chord has that note; the rest are picked, the colours first, then a passing tone, then root, fifth and third. No
  note twice, and at most one passing tone a half step from the chord's own notes (a rub); two reserved notes may both
  rub, and a pick never rubs a reserved note.
- **A passing tone** is a note of the key's major scale on a chord the key owns (`I`, `Isus`, `ii7`, `iii7`, `IV`,
  `V`, `V7`, `vi7`), of the chord's own scale on a borrowed one, never one of its five recipe tones and never the note
  its quality takes out (`TAKEN_OUT`: a sus chord's third). So in C `IV` passes on B and E, `V` on C and F, `bVII`
  (borrowed, its own B♭ major) on E♭ and A. About two chords in three play one (64 %); the 4 % outside the key are
  all borrowed chords'.
- **The ladder** the chairs walk and a pitch step are built from the chord tones alone: a passing tone is marked off
  the chord, never a rung.
- **Every chord tone is in the chord's own scale** (the last column). The one altered chord is `III7`'s flat nine, in
  its phrygian dominant.

**The spelling** is from the root: its letter, then each tone by its letter step (a third above B is D♯). A black-key
root takes the spelling with no double accidental and none of C♭ F♭ E♯ B♯; where flat and sharp both qualify, the
key's side decides: sharps in G, D, A, E and B, flats in the rest and in C. So `vi7` in A is `F#m7`. A dominant 7
on D♭ or C♯ has no clean spelling: the key's side is taken with the awkward note named plainly (`V7` in Gb is
`Db Ab F B Eb B Eb Gb`; `II7` in B is `C# G# F B D# B D# F#`), the plan's fill-in, kept at Gate R3, and so is
`III7`'s 7♭9 on C♯, D♯ or G♯ (in A, B and E: `C# G# F B D`, `D# A# G C# E`, `G# D# C F# A`). One kind of
accidental a row, but a flat ninth keeps its flat over a sharp third: `III7` in F is `A E C# G Bb G Bb D`. (Each
row at two colours with no chord before.)

**The name** is the spelt root and the quality's ending: `maj7`, `m7`, `7`, `7b9`, `sus`, or none for a major chord
(`ii7` in A is `Bm7`, `bVI` in C is `Abmaj7`). It is the same at one colour and at two.

## Reading the sweep

`npm run sketch:chords` writes `scripts/sketch/out/chord-sweep.md` (the folder is ignored by git) and prints the
tallies. It sweeps the three preset worlds and the first hundred grid worlds, each its opener and one setlist, under
Classic's bands at 100 BPM (a hold of 2), each section at its own dial and band. Each world is a `## <x>:<y>`
heading, then its songs. The start of Kryndara's (`12:68`), from Task 40's run (2026-12-10, the `bV7` strike):

```
song 0 · opener · ending outro
  intro in D · bVII V IV I · 2 passes · dial 52 mid
    0  bVII   C        C G E E D D E B          bass · fifth · third · third · ninth · ninth · third · passing tone  I → bVII  1 colour (admits 1 or 2) · distance 2 (admits up to 2)
    1  V      A        A E B C# C# G E B        bass · fifth · ninth · third · third · passing tone · fifth · ninth  bVII → V  1 colour (admits 1 or 2) · distance 1 (admits up to 2)
    2  IV     G        G D B B A A F# B         bass · fifth · third · third · ninth · ninth · passing tone · third  V → IV  1 colour (admits 1 or 2) · distance 1 (admits up to 2)
    3  I      D        D A F# E F# A E G        bass · fifth · third · ninth · third again · fifth · ninth · passing tone  IV → I  1 colour (admits 1 or 2) · distance 0 (admits up to 2)
  ↳ chorusIntro in D · V Isus · needed (no move D → D)
    0  V      A        A E F# B C# A E F#       bass · fifth · sixth · ninth · third · root · fifth · sixth  I → V  2 colours (admits 2) · distance 1 (admits up to 3)
    1  Isus   Dsus     A D G E B A E B          fifth · root · fourth · ninth · sixth · fifth · ninth · sixth  V → Isus  2 colours (admits 2) · distance 0 (admits up to 3)
  chorus in D · I bVII I bVII · 3 passes · dial 72 high · key kept
    0  I      D        D A E F# B B E D         bass · fifth · ninth · third · sixth · sixth · ninth · root  bVII → I  2 colours (admits 2) · distance 0 (admits up to 3)
```

- **The song line:** its place in the setlist (0 the opener), its shape, how it ends.
- **A section line:** its written progression, its passes, then what applies of `doubled`, `ending thin` or
  `ending fade`, `(the chorus, plainer)` on an intro that plays the chorus, `(the section before, ended)` on an outro
  that plays the section before it, its dial and band (`dial 52 mid`), the key move on a chorus or a bridge (`key
  kept`, or `key moved C→G (one step; shares C)`, the chord shared the first in the table's order), and the marks
  `fallback` (no walk found its cycle, so `I IV V I` plays) and `unended` (an outro whose last role could not be
  swapped for one that ends).
- **A connector line** (`↳`): its name and keys (`C→G` where it switches, `in C` where it does not), its roles, and
  why it was written: `needed`, `lifted`, `borrowed` or `breath`, with the leaving and arriving chords named.
- **A chord line:** its place, its role, its name, its eight notes, the reason on each slot, the move it came from
  (`first pick` where none), then its colours and its role's distance, each beside what its section admits. A slot's
  reason is read off its note, against its role's recipe in the key: the recipe tone it plays (`root`, `fifth`,
  `third`, `fourth`, `seventh`, `ninth`, `flat ninth`, `sixth`, `eleventh`), `bass` for the root in slot 0, `third
  again` (or `fourth again`) for slot 4 at one colour, `reserved` for a back slot the song's tune needs, whatever its
  note (a passing tone, or the second colour at one colour), `passing tone` for a back slot playing one, `off the chord` for
  a note none of the recipe's tones is. The front reads as the slot order laid it (`fifth · root` where the two
  swapped), and the back as reserved, kept and picked. The back-slots line counts the reserved: `Back slots: N, R reserved; of the C unreserved whose note before the chord has, H play it again (p %).`
- **## Checks:** fifteen. A row of eight notes (`eight`), spelt with one kind of accidental (`spelling`), four or
  five distinct chord tones (`distinct`), every chord-tone slot in its chord's scale (`scale`) and one of its recipe's
  tones (`tone`), its name its role's root and quality's ending (`name`); every move in the table (`move`), every
  section of more than one pass a cycle (`cycle`), every join direct or connected (`join`), every key move within its
  band and sharing a chord (`key`), no chord repeating the one before it (`repeat`); every role within the distance its
  section admits (`distance`), its colours its band's (`colours`); no note twice in the
  back slots and no colour left out for a plainer pick (`back`); every passing tone on the scale its chord passes on,
  none of its own tones or its taken-out note, at most one rub (`passing`). Each failure is listed by world, song,
  section and chord, or `None failed.`
- **## Marks:** every fallback and unended outro, by world, song and section, or `None.`
- **## Tallies:** the connectors a song by why, the key changes a song and the worlds with none, the fallbacks, the
  sections by band, the chords by slot order, the back slots kept and reserved, the passing tones by
  quality; a type's written progressions against the 5 % line (no label in more than 5 % of its type's songs); a
  type's roles against the 40 % line (no role more than 40 % of its type's picks); each shape's songs in bars.

### Striking

Strike a reason, not a note. Each kind of strike is one edit, on the slice's branch, and the sweep is run again:

| What reads wrong | The edit |
|---|---|
| A move that should not be there, or one that is missing | The role's `next` list in `ROLES` |
| A role turning up in a section it does not belong in | The role's `sections` |
| A role too far from home for the music around it | The role's `distance` |
| A song ending on the wrong chord | The role's `ends` |
| A connector that stalls, or too many breaths | The moves it walks through, or `BREATH_ODDS_BY_BAND` |
| A colour that reads wrong for a quality (a sixth where a seventh belongs) | The quality's row in `RECIPES` (`harmonySystem.ts`), and its `SCALES` row if the new tone is off the scale |
| A chord spelt the wrong side | The spelling rule: `SHARP_KEYS` decides a tie, the awkward names and the plain fill-in decide the rest (`spellChord`) |
| A role on the wrong quality (a `VI` that should be minor) | The role's `quality` in `ROLES`; a quality the recipe lacks is asked first ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md#adding-a-quality)) |
| A key move that lurches, or keys moving too often | `KEY_STEPS_BY_BAND`, `KEY_KEPT_ODDS` |
| Sections too long or too short | `WALK_CHORDS` |
| An intro or outro that should be its own more often | `INTRO_VARIANT_ODDS`, `OUTRO_VARIANT_ODDS` |
| Too many sections in one band, or a band edge in the wrong place | `DIAL_BANDS`; a type's lean in `MAP_ROWS` (`songTables.ts`), which moves its dial against the others' |
| A band reaching too far from home, or not far enough | `DISTANCE_BY_BAND` |
| A band's chords too plain or too rich | `COLOURS_BY_BAND` |
| The voicings moving about too much, or too little | `SLOT_ORDER_ODDS` (the front's order), `BACK_KEPT_ODDS` (the back slots kept) |
| A reserved back slot that reads wrong: a note the tune should not need, or one it needs left out | The rule that picks the notes: `tuneNeeds` (`tuneMaker.ts`) or `voiceChord`'s reserve (`harmonySystem.ts`), its test written RED first. Not `BACK_KEPT_ODDS`: a reserved slot ignores its draw |
| A passing tone that breaks a chord's colour | The scale it passes on (`passingScale`: the key's for a diatonic chord, its own for a borrowed one) or its quality's taken-out note (`TAKEN_OUT`) |

A strike that breaks one of the table's own rules (every role reachable, no role its own next, a role tagged
somewhere) fails `chordRoles.test.ts` and is put back to him.

## How to pin one

On the dev server (`npm run dev`) only: a production build never reads it. Add `pin=` to the world's link, reload,
and the world opens on what you pinned:

| World | Link |
|---|---|
| Kryndara | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=verse:A:vi7-ii7-V-I |
| Vessport Null | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=chorus:Eb:vi7-IV-I-V |
| Halcyon Drift | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=verseOutro:A:ii7-V7 |

- **A section:** `<type>:<key>:<roles>`, the roles joined with `-`: `pin=verse:A:vi7-ii7-V-I`. Every section of that
  type plays it, and connectors are still written round it by the join rule, so the join is heard as the world would
  make it.
- **A connector:** `pin=verseOutro:A:ii7-V7`. A connector of that name is forced at every join of its kind and plays
  the typed chords, read in the typed key, whatever the rule would have written or left direct.
- **A move the table lacks is played,** with a console warning (`pin: verse plays I → bIII, a move the table lacks`):
  that is how a move is heard before it is written into the table. A section that plays more than one pass also
  moves from its last chord back to its first, and that move is read too: `verse:A:I-ii7-V-I` warns
  `pin: verse comes round I → I, a move the table lacks`, since no role follows itself. A key written another way
  (`a`, `C#`) or a role the table does not know is ignored, with a warning.
- **The key is written as the table names it:** C, Db, D, Eb, E, F, Gb, G, Ab, A, Bb, B. The types are `intro`,
  `verseIntro`, `verse`, `verseOutro`, `chorusIntro`, `chorus`, `chorusOutro`, `bridge`, `outro`.
- **Several parts,** separated by commas, open on the first: `pin=verse:A:vi7-ii7-V-I,end:fade`. `end:thin`,
  `end:fade` and `double` work as before.
- **A band for every section:** `pin=band:low` (or `mid`, `high`) lays every section of every song in that band, so
  the same song is heard plainer or richer: its reach, its colours, its key steps and its breath odds. The shapes and
  the dials stay the world's.
- **Where the world opens:** `pin=song:2` opens on song 2 (0 is the opener), `pin=song:2,section:3` on its third
  section, counted as the `?debug` song line counts them (`chorus 3/7`). The parts go together:
  `pin=song:2,section:3,band:low,verse:A:vi7-ii7-V-I`. A band, song or section it cannot read, or a section past the
  song's last, is ignored with a warning.
- **`?debug` prints every song to the console** when the world starts: each section's number, key and roles, band and
  dial, colours, passes, bars, chord names and marks, under the pin. Open the browser's console (F12) after the
  reload; the header says where the world opens.
- **`?debug` shows what is playing:** the chord line `chord 2/4 · verse in A · ii7 Bm7 · B F# D A …` (the place, the
  section and key, the role and its name, the notes; a connector that switches names both keys, `verseOutro A→D`),
  and the song line ends ` · pin verse:A:vi7-ii7-V-I` on a pinned section.
- **A pinned section plays at its own band's colours;** the band's distance does not bind it.
