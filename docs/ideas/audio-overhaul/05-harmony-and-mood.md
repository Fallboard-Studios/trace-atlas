# Idea: Audio overhaul phase 5 — harmony and mood: chord leans per character, minor-centred songs

**Status: idea, 2026-12-20 ([the overview](00-overview.md)). Next: `interview-me`, spec, tasks.** Needs phase 3.

## Problem statement

How might a song's chords carry its character and mood, so a Hook song loops, a Drift song barely pulls, and some
songs sit in minor, while the chord grammar's rules and Melody Logic hold?

## Crawford's decisions (2026-12-20)

- Chord progressions and development should be tied in, "or at least influenced by theme in the same way the melody
  is". Built in steps, designed together.
- "I'm not averse to adding more minor chords and allowing minor-centric songs."
- Keep all fourteen themes; the new attributes pull overlapping ones apart.

## What the code says (verified 2026-12-20)

- The chord grammar (`docs/specs/CHORD_GRAMMAR.md`, `docs/reference/CHORD_GRAMMAR_SHEET.md`, `songWalks.ts`,
  `chordWalk.ts`): twelve major keys named by tonic; a roles table of fourteen roles (`I Isus ii7 iii7 IV V V7 vi7 bVII
  bVI bIII VI II7 III7`), each with "can come next", distance 0–3, sections and ends. Walks are even picks among
  allowed moves; chord counts 4–6 (verse, chorus), 4 (bridge); cycles; alike rules.
- Themes reach chords only through the song map: the dial (`songMapOf` at the section's centre plus a type lean) sets
  distance allowed, colours and key moves at joins (low/mid/high bands).
- No minor keys at launch: "a section that wants to sit dark starts on `vi7` and stays near it."
- A tune is written to its song's chords; `tuneNeeds` reserves the back slots its notes need.

## Recommended direction

### Chord leans per character (leans on the walk, not new rules)

| Character | Chord count | Role leans | Colours | Feel |
|---|---|---|---|---|
| Hymn | 4–6 | even (today) | by the dial | unchanged |
| Hook | 2–4, a short loop | `I` `V` `vi7` `IV`, `bVII` | fewer | a loop you hear repeat |
| Groove | 2–4 | `ii7` `V7` `vi7` `II7` `III7` | more | sits on one or two chords |
| Drift | 3–4 | `Isus` `IV` `vi7` `bVII`, home favoured | more, never altered | nothing pulls hard |
| Fanfare | 4–5 | `I` `IV` `V` `bVI` `bVII` | fewer | strong landings home |

Leans weight the even pick among allowed moves; they never allow a move the table forbids.

### Mood: minor-centred songs

Each song draws a **mood**, major or minor, weighted by theme and character (Wreck, Trench, Polar Low lean minor;
Classic about one in four).

Two ways (Claude recommends the first):
1. **Centre on the relative minor.** Keep the twelve major keys and the table; a minor song's home is `vi7`: the walk
   starts and ends there, `III7` is its strong cadence, the tune lands home on `vi7`'s root. Add a few roles (`iii` as a
   plain minor chord, `iv` borrowed) and lean on `ii7`, `bVI`, `bVII`, `III7`. Key names, links and Melody Logic
   don't change.
2. **True minor keys:** twelve minor keys and their own roles (`i iv v V7 bIII bVI bVII iiø`). More idiomatic; doubles
   key names in links (`Am`) and the grammar's tables and tests.

Following the mood: the tune's step scale becomes the minor scale on a minor song's home chord; landings come home to
the minor root (fifth as the open ending); a join can move to the relative major for a chorus; the world's theme
(phase 6) takes the host song's mood.

### Chords of different lengths

Crawford, 2026-12-20: "I'm not against different lengths." A length in whole bars (or half bars) doesn't change how
long a measure is, so it needs no clock work; phase 1 gives every chord a length (all 1 today).

- **A chord's length** is a multiple of the section's hold: ½, 1, 2 or 4. Half a hold needs the tune's half-chord cells
  (8 slots) and is the larger change, so whole multiples come first.
- **Drawn with the walk,** per section type per song, on its own stream, so a chorus keeps its lengths when it comes
  back. A pass still restarts the walk; a section's bars are the sum of its chords' lengths times its passes.
- **Leans by character:** Drift holds chords long (2 or 4); Groove sits two bars on one chord and moves quickly between
  others; Hook keeps even lengths so the loop is clear; Fanfare lengthens the chord before home and the landing;
  Hymn mostly even, with the last chord of a phrase sometimes doubled.
- **Common shapes worth weighting:** the last chord of a section held twice as long (a cadence that breathes); two
  quick chords then one long (a push into the long one); an even run.
- **What follows it:** the tune writes a long chord as more slots (a two-hold chord is 32), so a style's cells for a long
  chord are two cells, or one cell at half speed (the spec picks); the band's one-bar melodies repeat across a long
  chord; How Busy's maps already read chords, not bars, so a long chord counts once; connectors and the break are
  unchanged.
- **Checks:** a long chord must not make a section run past the forecast's horizon; the chord sweep prints lengths.

### Theme leans (first cut, Claude's; for Crawford to strike)

| Theme | BPM | Character lean | Mood | Note |
|---|---|---|---|---|
| Classic | default | even | 1 in 4 minor | baseline |
| Float | 40–60 | Hymn, Drift | major | warm, slack |
| Anchor | default | Chant, Hymn | either | held, present |
| Shatter | 110–140 | Cascade, Hook | either | bass weight 0 today |
| Undertow | default | Drift, Groove | either | everything slides |
| Trench | 25–45 | Drift | minor | the deep |
| Tidepool | 90–120 | Folk lilt, Hook | major | small, bright |
| Floe | 30–55 | Drift, Chant | either | slow, glassy |
| Thicket | 50–80 | Folk lilt, Groove | either | swaying |
| Wreck | 40–65 | Chant | minor | winding down |
| Open Water | 45–75 | Fanfare (slow), Drift | major | vast |
| Vent Field | 90–125 | Groove, Cascade | either | bubbling |
| Beacon | 50–80 | Hook, Chant | major | one phrase round and round |
| Polar Low | 120–160 | Cascade, Fanfare | minor | surges or drops |

Values go in the theme sheets first (phase 1's columns).

## Key assumptions to validate

- Leans keep every role reachable and every walk cyclable (the chord sweep's checks).
- Changing chords and tunes at once is hard to judge: this phase lands after the tune styles are settled.

## Not doing (and why)

- Altered chords: the grammar's rule stands.

## Open questions

1. Relative-minor centring (recommended) or true minor keys?
2. The theme table: strike or change each row.
3. Should a minor verse lift to a relative-major chorus by default, or by a draw?
4. Chord lengths: whole multiples only at first (recommended), or half-hold chords in the same phase?
