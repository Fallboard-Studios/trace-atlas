# The Chord Grammar: the sheet

What to have in front of you when reading the chord sweep and striking what it shows (roadmap 102, Stage 5 of
[plan.md](../todo/plan.md)). It is kept true as the table changes: every strike updates it on the branch that makes
it.

**This sheet replaced the catalogue's writing sheet** (`CATALOGUE_SHEET.md`), whose chord table and twelve
progressions the walks replaced. That sheet was removed at Gate R2 (Crawford, 2026-12-08, the spec's Q14); it is in
the git history.

- The record of what was decided: [the intent](../intent/chord-grammar.md). The design:
  [the spec](../specs/CHORD_GRAMMAR.md), §1.3 to §1.15. The plan and its Results:
  [docs/tasks/CHORD_GRAMMAR.md](../tasks/CHORD_GRAMMAR.md).
- The code: the roles table is `ROLES` and the bridge column `BRIDGE_NOTES` in
  [src/data/chordRoles.ts](../../src/data/chordRoles.ts); the walk, the keys and the joins are in
  [src/engine/chordWalk.ts](../../src/engine/chordWalk.ts); the numbers are the chord grammar block of
  [src/constants/index.ts](../../src/constants/index.ts); the sweep is
  [src/systems/chordSweep.ts](../../src/systems/chordSweep.ts).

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

## The roles table

As `ROLES` holds it (2026-12-08). The chord column is the role in C, for reading only. **Distance** is from home: 0
home, 1 the key's own chords, 2 the edge, 3 away. **Sections** is where a walk may pick the role ("all" is intro,
verse, chorus, bridge and outro); a connector may use any role. **Ends** marks the roles a song may end on.

| Role | In C | Quality | Distance | Sections | Can come next | Ends |
|---|---|---|---|---|---|---|
| `I` | C | major | 0 | all | `ii7` `iii7` `IV` `V` `V7` `bV7` `vi7` `bVII` `Isus` `VI` | yes |
| `Isus` | C sus (F over C) | sus | 0 | all | `I` `IV` `V` `ii7` `bVII` | yes |
| `ii7` | Dm7 | minor 7 | 1 | all | `V` `V7` `bV7` `IV` `I` `iii7` `bVII` | no |
| `iii7` | Em7 | minor 7 | 2 | verse, bridge | `vi7` `IV` `ii7` | no |
| `IV` | F | major | 1 | all | `I` `V` `V7` `bV7` `ii7` `vi7` `bVII` `Isus` | yes |
| `V` | G | major | 1 | all | `I` `vi7` `IV` `Isus` `bVI` | no |
| `V7` | G7 | dominant 7 | 1 | all | `I` `vi7` `bVI` | no |
| `bV7` | G♭7, the tritone substitution for G7 | dominant 7 | 1 | all | `I` `vi7` `bVI` | no |
| `vi7` | Am7 | minor 7 | 1 | all | `IV` `ii7` `V` `bVII` `iii7` `I` `II7` `III7` | yes |
| `bVII` | B♭ | major | 2 | intro, chorus, bridge | `IV` `I` `bVI` `bIII` `V` | no |
| `bVI` | A♭maj7 | major 7 | 3 | chorus, bridge | `bVII` `V` `bIII` `IV` | no |
| `bIII` | E♭ | major | 3 | verse, bridge | `bVII` `bVI` `IV` `I` | no |
| `VI` | A | major | 3 | verse, bridge | `ii7` `IV` `bVII` `II7` `III7` | no |
| `II7` | D7 | dominant 7 | 2 | chorus, bridge | `V` `V7` `bV7` `IV` | no |
| `III7` | E7, the secondary dominant of Am7 | dominant 7 | 3 | verse, chorus, bridge | `IV` `ii7` `bVII` `vi7` | yes |

No role lists itself, so no walk plays a chord twice in a row. `I → VI` and `vi7 → II7` were added at Task 5 so `VI`
and `II7` can be reached at all. `bV7` and `III7` were added at Gate R2 (Crawford, 2026-12-08), with the moves into
them from `I`, `ii7`, `IV`, `II7`, `vi7` and `VI`, and `VI → II7` and `Isus → bVII` beside them. On the stepping stone
`bV7` is `II7`'s shape moved to its root, and `III7` is written by hand with a flat nine last, for now.

**The bridge column** (`BRIDGE_NOTES`), written on a move, not a role, as degrees of the key: `IV → V` takes `#4`,
`V → vi7` takes `#5`, `I → ii7` takes `#1`. Nothing plays them yet: the leaving row that carries them comes with the
dial (the plan's Task 35).

## The numbers

The chord grammar block of `constants/index.ts`, first cuts each:

| Constant | Value | What it does |
|---|---|---|
| `DISTANCE_BY_BAND` | low 1, mid 2, high 3 | The farthest distance a band's walk may pick |
| `KEY_STEPS_BY_BAND` | low 0, mid 1, high 3 | How far round the circle of fifths a key may move at a join |
| `KEY_KEPT_ODDS` | 2 in 3 | A join that may move its key keeps it this often |
| `BREATH_ODDS_BY_BAND` | low 0.4, mid 0.25, high 0.1 | A direct join still breathes through a two-chord connector this often |
| `WALK_CHORDS` | verse and chorus 4 to 6 (4 to 8 until Gate R2), bridge 4, intro 3 or 4, outro 4 | A walk's chord count, an even draw (a connector is searched, not walked: 2 to 4 chords, `connectorOf`) |
| `WALK_REDRAWS_MAX` | 20 | Walks drawn for a cycle before the fallback `I IV V I` |
| `INTRO_VARIANT_ODDS`, `OUTRO_VARIANT_ODDS` | 0.75 each | The intro plays the chorus, plainer; the outro plays the section before, ended |
| `BAND_UNTIL_DIAL` | `high` | The band every walk, key move and join uses until the dial exists (the plan's Task 33 removes it) |
| `DIAL_BANDS`, `COLOURS_BY_BAND` | low 0 to 33, mid 34 to 66, high 67 to 100; colours 1, 1 or 2, 2 | Read from the dial slice on |

Until the dial, every section is in the high band, so the sweep shows the whole table and every key move.

## How a song is walked

The order is the verse, the chorus, the bridge, then the intro and outro, then the joins, whatever the shape's order.

1. **The verse's key** is an even pick of the twelve; its walk is drawn in it.
2. **The chorus's key** moves from the verse's: kept 2 times in 3, else an even pick among the keys within the band's
   steps round the circle of fifths that share a chord with it (every pair of keys does, on this table). Its walk is
   drawn again if it plays the verse's roles. **The bridge's key** moves from the chorus's the same way, and differs
   from both by roles.
3. **The intro** plays the chorus 3 times in 4, else its own walk in the key of the section after it. **The outro**
   plays the section before it 3 times in 4, its last role swapped for the first of `I`, `vi7`, `IV`, `Isus` the role
   before can move to; else its own walk, ending on a role that ends.
4. **Each join** between two sections in a row: direct where the leaving chord moves to the arriving one, read in
   either key. Else a connector is **needed**: the shortest path of two to four chords from the leaving chord, which
   may switch to the arriving key on a chord both keys own, to a chord that moves to the arriving one. None inside the
   band: the band is **lifted** to distance 3. None at four chords: the connector is **borrowed** (`V7` when the
   arriving chord is `I`, else the arriving section's last two roles). At a direct join a two-chord **breath** may
   still be written. Two choruses in a row are one section's loop and are never joined.
5. **A connector's name:** after a verse a `verseOutro`, after a chorus a `chorusOutro`; after an intro or a bridge
   the arriving section's intro, `verseIntro` or `chorusIntro`. It borrows its neighbour's players, plays once, and
   nobody comes out for it.

## How a role becomes a chord

A role in a key is a root (the key's tonic plus the role's degree) and a quality, spelt by the key's side: sharps in
G, D, A, E and B, flats in the rest and in C. The name takes the quality's ending: `maj7`, `m7`, `7`, `sus`, or none
for a major chord (`ii7` in A is `Bm7`).

**The recipe:** not yet. Until the recipe slice (the plan's Tasks 24 to 30), every chord's eight notes are **the
stepping stone**: each role's row cut from the old twelve-row table (or written for the three roles it lacked),
moved to the role's root and spelt by the key's side. The sweep's chord line names the row: `row 4 transposed +5`.
The recipes, their slots and the ladder come with that slice, and this section with them.

## Reading the sweep

`npm run sketch:chords` writes `scripts/sketch/out/chord-sweep.md` (the folder is ignored by git) and prints the
tallies. It sweeps the three preset worlds and the first hundred grid worlds, each its opener and one setlist, under
Classic's bands at 100 BPM. Each world is a `## <x>:<y>` heading, then its songs. An illustration (a song from the
sweep's tests, not a real world's; one chord line shown):

```
song 1 · two-verses · ending outro
  verse in C · I ii7 V vi7 · 2 passes
    0  I      C        C G E D B C E G          skeleton · skeleton · skeleton · colour · colour · back · back · back  vi7 → I · row 0 transposed +0
  ↳ verseOutro C→G · IV V · needed (no move Am7 → G)
  chorus in G · I IV V vi7 · 2 passes · key moved C→G (one step; shares C)
```

- **The song line:** its place in the setlist (0 the opener), its shape, how it ends.
- **A section line:** its written progression, its passes, then what applies of `doubled`, `ending thin` or
  `ending fade`, `(the chorus, plainer)` on an intro that plays the chorus, `(the section before, ended)` on an outro
  that plays the section before it, the key move on a chorus or a bridge (`key kept`, or `key moved C→G (one step;
  shares C)`, the chord shared the first in the table's order), and the marks `fallback` (no walk found its cycle, so
  `I IV V I` plays) and `unended` (an outro whose last role could not be swapped for one that ends).
- **A connector line** (`↳`): its name and keys (`C→G` where it switches, `in C` where it does not), its roles, and
  why it was written: `needed`, `lifted`, `borrowed` or `breath`, with the leaving and arriving chords named.
- **A chord line:** its place, its role, its name, its eight notes, the reason on each slot (still "as written" until
  the recipe: skeleton, colour, back), and the move it came from with the stepping stone's row.
- **## Checks:** every chord of eight notes, spelt with one kind of accidental, four to six distinct notes; every move
  in the table; every section of more than one pass a cycle; every join direct or connected; every key move within
  its band and sharing a chord; no chord repeating the one before it. Each failure is listed by world, song, section
  and chord, or `None failed.`
- **## Marks:** every fallback and unended outro, by world, song and section, or `None.`
- **## Tallies:** the connectors a song by why, the key changes a song and the worlds with none, the fallbacks; a
  type's written progressions against the 5 % line (no label in more than 5 % of its type's songs); a type's roles
  against the 40 % line (no role more than 40 % of its type's picks); each shape's songs in bars.

### Striking

Strike a reason, not a note. Each kind of strike is one edit, on the slice's branch, and the sweep is run again:

| What reads wrong | The edit |
|---|---|
| A move that should not be there, or one that is missing | The role's `next` list in `ROLES` |
| A role turning up in a section it does not belong in | The role's `sections` |
| A role too far from home for the music around it | The role's `distance` |
| A song ending on the wrong chord | The role's `ends` |
| A connector that stalls, or too many breaths | The moves it walks through, or `BREATH_ODDS_BY_BAND` |
| A key move that lurches, or keys moving too often | `KEY_STEPS_BY_BAND`, `KEY_KEPT_ODDS` |
| Sections too long or too short | `WALK_CHORDS` |
| An intro or outro that should be its own more often | `INTRO_VARIANT_ODDS`, `OUTRO_VARIANT_ODDS` |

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
- **`?debug` shows what is playing:** the chord line `chord 2/4 · verse in A · ii7 Bm7 · B F# D B …` (the place, the
  section and key, the role and its name, the notes; a connector that switches names both keys, `verseOutro A→D`),
  and the song line ends ` · pin verse:A:vi7-ii7-V-I` on a pinned section.
