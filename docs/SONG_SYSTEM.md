# Song System Guide

A world plays songs built from sections. The song form decides three things: **the chord** every note takes, **who is
out** playing, and **how busy** each group out plays. The first two are roadmap 97, built from the
spec [docs/specs/SONG_FORM.md](specs/SONG_FORM.md) and the plan [docs/tasks/SONG_FORM.md](tasks/SONG_FORM.md). The
third is roadmap 100, "How busy" ([spec](specs/HOW_BUSY.md), [plan](tasks/HOW_BUSY.md)): each song rolls a **song
map**, each section a **section map** that loosely follows it, and the **rating** on a bar sets how many groups are
out and each one's **fullness** ([How busy](#how-busy-roadmap-100)). Each plan's Results hold its gates' numbers.
The group in front sings by seat when it is a company (the company melody, roadmap 99, [The cast](#the-cast)); a
company behind sings by seat or plays its members' own melodies, by a roll; freelancers play their own. How fullness
becomes a robot's notes is in [MELODY_SYSTEM.md](MELODY_SYSTEM.md#fullness-roadmap-100), and its level on the bus in
[AUDIO_SYSTEM.md](AUDIO_SYSTEM.md). Roadmap 101, the catalogue ([spec](specs/THE_CATALOGUE.md),
[plan](tasks/THE_CATALOGUE.md)), adds the developer's pin ([The pin](#the-pin)) and gives each song a roll: how it
ends (its outro, a thinning fade or a master fade) and whether its last chorus plays twice
([A song's roll](#a-songs-roll-its-ending-and-its-doubled-chorus)), and puts a five-second break between songs
([The break](#the-break)). Roadmap 102, the chord grammar ([spec](specs/CHORD_GRAMMAR.md),
[plan](tasks/CHORD_GRAMMAR.md)), builds a world's chords from rules: each song's verse, chorus and bridge are
**walked** through the roles table in keys of their own ([The setlist and its draws](#the-setlist-and-its-draws)),
and each join between two sections is read and **connected** where it needs it
([The joins and the connectors](#the-joins-and-the-connectors)). The rules, and how Crawford strikes one, are on
[the chord grammar's sheet](reference/CHORD_GRAMMAR_SHEET.md). Every chord is voiced from its role, its key, its
colours and the chord before it by the voicing recipe ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md)), and each section
reads **the dial**, the song map at its place, whose band sets how far its walk reaches, its colours, how far its key
moves and how often a join breathes ([The dial](#the-dial)). Roadmap 103, the song's singers
([spec](specs/THE_SINGER.md), [plan](tasks/THE_SINGER.md)), has built five slices. The first, `tune`: each song's verse,
chorus and bridge has a **tune** written to its chords, worked out from the song like everything else here and read on
paper by the tune sweep. The second, `cast`: each song draws a **casting** (one voice, two or three) from the world's
first three freelancers, who sing those tunes and are laid beside the groups with spells of their own
([The singers](#the-singers-roadmap-103)). The third, `room`: on the bars the tune sounds in (**a sung bar**) the group
in front plays no fuller than as written, the tune's singer is lifted over the band, and on a phone the singers are
admitted before the group in front ([Room on a sung bar](MELODY_SYSTEM.md#room-on-a-sung-bar)). How a tune is written
and read is in [MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-tune-roadmap-103), its rules on
[the tune sheet](reference/TUNE_SHEET.md). The fourth, `harmony`: on a **fuller pass** of a chorus (one whose first bar
rates 67 or over) the main singer sings the chorus singer's tune on a harmony, in a song that drew one
([A fuller pass and the harmony](MELODY_SYSTEM.md#a-fuller-pass-and-the-harmony)). The fifth, `counter`: in a song that
drew a counter-melody the main singer sings a line worked out from the tune, under it, on the same passes
([The counter-melody](MELODY_SYSTEM.md#the-counter-melody)).

```
the world's key ──▶ the setlist: the opener, then 3 or 4 songs, cycled,          (worked out, never stored)
  and the theme's     └─ a song: a shape; its place's walks (each type's key
  three song bands       and roles), and a connector where a join needs one;
                         each section's passes, its ending, its doubled chorus;
                         its song map, and a map for each section
                              └─ the section playing: first bar, bars, hold,    (remembered on the locale)
                                 its map, its take, its groups and their spells
                                     │
                     ┌───────────────┼──────────────────────────┐
              the chord          who is out                each group's fullness
   (stepNotes reads chordAt      (stepSongLifecycle writes  (stepNotes reads partsAt for
    for the measure a note        each robot's two moves     the measure: the notes, who
    sounds in)                    from its group's spell)    sings by seat, the bus)
```

## Where it lives

| File | What it holds |
|---|---|
| [`src/types/song.ts`](../src/types/song.ts) | `SectionType`, `CastRole`, `SongDirection`, `SongCharacter` (roadmap 105), `Written` (its `lengths`, roadmap 105), `BuiltChord`, `SongShape`, `CastRow`, `SongEnding`, `SongSection`, `Song`, `LaidGroup`, `LaidSection`, `SongState`, `SongPin` |
| [`src/data/songTables.ts`](../src/data/songTables.ts) | The three tables: `OPENER` and `SHAPES`, `CAST_ROWS`, and `MAP_ROWS` (`MapRow`: each section type's lean and tilt). Ids, section types and ratings only |
| [`src/data/chordRoles.ts`](../src/data/chordRoles.ts) | The roles table (roadmap 102): `ROLES` (`Role`: its name, degree, quality, distance, sections, `next` and `ends`), `KEYS` (`KeyName`), `Quality`, `DialBand`, `DrawnType`, `roleOf` |
| [`src/engine/chordWalk.ts`](../src/engine/chordWalk.ts) | The walk, pure (roadmap 102): `keyMove`, `fifthsBetween`, `sharesChord`, `chordsOf`, `walkOf`, `parseWritten`, `whereOf`, `labelOf`, `pinFormOf`, `concrete` (`Concrete`), `roleIn`, `movesDirect`, `connectorOf` (`Connector`), `breathOf`, `connectorTypeOf`, `pick` |
| [`src/engine/songForm.ts`](../src/engine/songForm.ts) | The form, pure: `SongEnv`, `holdFor`, `passChoices` (songWalks.ts's), `endingPasses`, `sectionBars`, `gapBars`, `songOf`, `pinFaults`, `setlistSize`, `songPlace`, `castGroups`, `castOf`, `songGroups`, `openingPlace`, `openSong`, roadmap 105's `laySongAt`, `stepSong`, `forecast`, `chordInSection`, `chordAt`, roadmap 106's `heldSection`; a robot's two moves, `spellOf` (`Spell`: a group's spell, else a singer's), `runEnd` and `entranceOf` |
| [`src/engine/songDial.ts`](../src/engine/songDial.ts) | The dial, pure (roadmap 102): `dialOf`, `bandOf` |
| [`src/engine/songPin.ts`](../src/engine/songPin.ts) | What the form reads of the pin, pure (roadmap 101, 102): `pinnedWritten`, `pinnedRoll` (`PinnedRoll`), `endingOf`, `pinnedBand`, `pinnedSong`, `pinnedSection`, roadmap 103's `pinnedSinger` and `pinnedCast`, roadmap 106's `pinnedOnce` and `pinnedCandidate`, `sectionTypeOf`, `CONNECTOR_TYPES`, `firstShapeFor`, `openingParts` (`OpeningPart`), `openingOrder`, `openingAt` |
| [`src/engine/songWalks.ts`](../src/engine/songWalks.ts) | The walks and the joins, pure (roadmap 102): `passChoices`, `wholeBetween`, `orderDraws`, `backDraws`, `walksFor` (`WalkedType`), `coloursOf`, `DialReading`, `chordOf`, `joined` (`joinBetween`, `SongWhere`), `sectionOf` |
| [`src/utils/debugParams.ts`](../src/utils/debugParams.ts) | The pin read from the address bar (roadmap 101): `parsePinParam`, `readSongPin`, `getSongPin`; roadmap 106's `setSongPin`, the listening board's way in ([The parts the listening board sets](#the-parts-the-listening-board-sets-roadmap-106)) |
| [`src/systems/songListing.ts`](../src/systems/songListing.ts) | Every song of a world on paper, for `?debug`'s console (roadmap 102, Task 40a): `songListing` |
| [`src/engine/songMap.ts`](../src/engine/songMap.ts) | The maps, pure (roadmap 100): `placeName`, `songMapOf`, `MapSection`, `sectionMapsOf`, `sectionDraws`, `ratingAt` |
| [`src/engine/sectionGroups.ts`](../src/engine/sectionGroups.ts) | A section's groups, pure (roadmap 100): `groupFullness`, `barsFor`, `TypeRoll`, `typeRollOf`, `GroupsInput`, `layGroups`, `fadeBarsFor`, `groupsOutOn`, `outOn`, `borrowGroups`, `Part`, `partsAt` (a singer out on the bar has a part beside the groups' robots; on a sung bar the group in front is held at 25 at the most, roadmap 103's room), `ownIds`, `frontIds`; roadmap 101's `endingGroups` and `songShareOn` |
| [`src/constants/index.ts`](../src/constants/index.ts) | `HOLD_SLOW_BELOW_BPM`, `HOLD_FAST_FROM_BPM`, `LONG_PROGRESSION_OVER`, `PASSES_LONG`, `PASSES_SHORT`, `PASSES_BRIDGE`, `PASSES_INTRO`, `SETLIST_MIN`, `SETLIST_MAX`; `RECALL_LEAD_SECONDS`; roadmap 101's `GAP_SECONDS`, `GAP_BARS_MIN`, `ENDING_ODDS`, `ENDING_THIN_CHORDS`, `ENDING_FADE_CHORDS`, `ENDING_THIN_TO`, `ENDING_FADE_CURVE`, `DOUBLE_CHORUS_ODDS`; roadmap 100's `SONG_MAP_POINT_ODDS`, `SONG_MAP_BEND`, `SECTION_DRIFT`, `SECTION_LONG_CHORDS`, `SECTION_BEND`, `RATING_BRACKETS`, `ALLOWANCE_AT_66`, `ALLOWANCE_AT_75`, `GROUP_WEIGHT_MAX`, `TAKE_MIN`, `FULLNESS_AS_WRITTEN`, `SPELL_EDGE_SECONDS`, `SPELL_MIN_SECONDS`, `OWN_ODDS_MIN`, `OWN_ODDS_MAX`, `JOIN_FADE_ODDS`, `JOIN_FADE_SECONDS`; roadmap 102's `DIAL_BANDS`, `DISTANCE_BY_BAND`, `COLOURS_BY_BAND`, `KEY_STEPS_BY_BAND`, `KEY_KEPT_ODDS`, `BREATH_ODDS_BY_BAND`, `WALK_CHORDS`, `WALK_REDRAWS_MAX`, `INTRO_VARIANT_ODDS`, `OUTRO_VARIANT_ODDS`, `SLOT_ORDER_ODDS`, `BACK_KEPT_ODDS`; roadmaps 103 and 104's tune block, the four left as constants, `TUNE_SLOTS_PER_CHORD` to `TUNE_REDRAWS_MAX` (the rest are Hymn's fields since roadmap 105: [the tune sheet](reference/TUNE_SHEET.md#the-numbers)) |
| [`src/data/tuneTables.ts`](../src/data/tuneTables.ts) | The tune's tables (roadmap 103): `TUNE_CELLS` (`TuneCell`, its groups `TuneGroup` since roadmap 105, `TuneCellName`) and `TUNE_FORMS` (`TuneFamily`). Written rows only |
| [`src/data/tuneCells.ts`](../src/data/tuneCells.ts) | A cell read in beats (roadmap 105): `TUNE_SLOTS_PER_BEAT`, `meterGroups`, `strongBeats`, `cellNotes` (`CellNote`) ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-grid)) |
| [`src/data/tuneStyles.ts`](../src/data/tuneStyles.ts) | The style record (roadmap 105): `TuneStyle`, `TUNE_STYLES` (Hymn, the only one), `styleOf`, the style of a character ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-style-and-the-character)) |
| [`src/engine/tuneMaker.ts`](../src/engine/tuneMaker.ts) | The tune maker, pure (roadmaps 103 and 104): `coreTones`, `stepScale`, `tuneNeeds`, `stepDegrees`, `nearestStep`, `stepsBetween`, `tuneCells`, `heightOf`, `toneAt`, `tuneWindow`, `framesOf`, `tuneWindowOf`, `writeBody`, `ideaBody`, `landingsOf`, `writeIdea` (`Idea`, `TuneNote`), `writeTune` (`Tune`), `relanded`, `counterOf`, `formFor` ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-tune-roadmap-103)) |
| [`src/engine/tuneBars.ts`](../src/engine/tuneBars.ts) | A tune read and in bars, pure (roadmap 103): `ideaOnChords` (`TuneSection`, `ReadNote`), `tuneBar` (`TuneAt`, `TuneSinger`), `tuneChanges` ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#read-on-a-sections-chords-in-bars-in-an-octave)); where a measure falls in a section, `chordPlaceIn`, and since roadmap 105 `PlaceSection`, `chordLengths`, `holdsIn`, `placeIn` (`SectionPlace`) ([A length on every chord](#a-length-on-every-chord-roadmap-105)) |
| [`src/engine/songSingers.ts`](../src/engine/songSingers.ts) | Who sings and what, pure (roadmap 103): `songTunes` (`TuneType`), `sectionTune` (`SectionTune`), `tuneBarOn`; roadmap 105's `sectionCharacter` and `songStyles` (`TuneStyles`); the casting, `castingOf` (`Casting`), `dealtRoster`, `tuneSingerOf`, `laySingers`; what a singer plays on a bar, `singerPartOn` (`SingerPart`) and `sungBarsOn` (`SungWorld`, `SungRobot`); the room, `isSungBar` and `partsOn`; the pass the `?debug` sings line reads, `passIndexOn` and `passLetterOn` |
| [`src/data/bands/singer.ts`](../src/data/bands/singer.ts) | The singer guardrail's bands (roadmap 103): `singerAttackCap`, `singerBands` ([COMPANIES.md](COMPANIES.md#the-singer-guardrail-roadmap-103)) |
| [`src/data/bands/`](../src/data/bands/) | The theme's three song bands: `SONG_PICK_KEYS`, `SONG_RANGE_KEYS` and `SongBands` (`bandKeys.ts`), Classic's (`classic.ts`), the thirteen themes' (`themes.ts`), `songBandsOf` (`resolveBands.ts`), `currentSongBands` (`loadingContext.ts`) |
| [`src/engine/harmonySystem.ts`](../src/engine/harmonySystem.ts) | The voicing recipe (roadmap 102): `voiceChord`, `slotOrder`, `spellChord`, `chordScale`, `passingScale`, `chordTones`, `TAKEN_OUT`, `QUALITY_SUFFIX`, the pitch step `stepInPalette` and the ladder `chordLadder`. `songWalks.ts`'s `chordOf` is `voiceChord`'s caller in the form ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md)) |
| [`src/systems/robotSystems.ts`](../src/systems/robotSystems.ts) | The docking step on the form: `stepSongLifecycle`, `SongLifecycleSnapshot`, `recallLeadBars`, the tick `tickRobotLifecycle`, `replayLifecycle` ([ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md)) |
| [`src/systems/spawnSystem.ts`](../src/systems/spawnSystem.ts) | The start on the opener, and since roadmap 105 at any place: `generateSongStart`, `generateSongStartAt`, `SongStartEntry`, `StartGroup`, `StartSection`, `songStartState`, `companyIdsByIndex`, `spawnInitialRoster`; roadmap 103's `StartSinger` and `singerIndices` |
| [`src/engine/AudioEngine.ts`](../src/engine/AudioEngine.ts) | `stepNotes` reads a note's chord as `chordAt(song, at.measure, env).notes`, and each measure's `MeasureRead` (its seats, its parts, the song's place, and since roadmap 101 the song's share, `songShareOn`'s; since roadmap 103 the sung bars, `sungBarsOn`'s, and its parts held on a sung bar, `partsOn`'s) from the section `sectionOn` gives |
| [`src/systems/lifecycleSim.ts`](../src/systems/lifecycleSim.ts) | The song sim and the song run's rows: `buildSongSimRoster`, `runSongSim`, `tallySongRun`, `formatSongReport` |
| [`src/systems/busyRun.ts`](../src/systems/busyRun.ts) | The busy run's rows (roadmap 100): `tallyBusyRun`, `simPlayersOf`, `formatBusyReport` |
| [`src/systems/catalogueRun.ts`](../src/systems/catalogueRun.ts) | The catalogue's rows (roadmap 101): `tallyCatalogueRun`, `formatCatalogueReport`, `CatalogueRunRow`, `SongKind` |
| [`src/systems/chordSweep.ts`](../src/systems/chordSweep.ts), [`chordSweepChecks.ts`](../src/systems/chordSweepChecks.ts), [`chordSweepTallies.ts`](../src/systems/chordSweepTallies.ts), [`chordSweepReport.ts`](../src/systems/chordSweepReport.ts) | The chord sweep (roadmap 102): its rows, `sweepSong`, `sweepWorld`, `sweepWorlds`, `slotReasons`, `SWEEP_BPM`; its checks, `sweepChecks`; its tallies, `sweepTallies`; its report, `formatSweep` |
| [`src/systems/tuneSweep.ts`](../src/systems/tuneSweep.ts), [`tuneSweepReport.ts`](../src/systems/tuneSweepReport.ts) | The tune sweep (roadmap 103): its rows, `tuneRow`, `sectionRead`, `tuneSweepSong`, `tuneSweepWorld`, `tuneSweepWorlds`; its checks, `TUNE_CHECKS` and `tuneChecks` (`TuneFault`); its tallies, `tuneTallies`; its report, `formatTuneSweep` |
| [`scripts/sketch/songRun.harness.ts`](../scripts/sketch/songRun.harness.ts), [`scripts/sketch/howBusy.harness.ts`](../scripts/sketch/howBusy.harness.ts), [`scripts/sketch/chordGrammar.harness.ts`](../scripts/sketch/chordGrammar.harness.ts), [`scripts/sketch/tunes.harness.ts`](../scripts/sketch/tunes.harness.ts) | The song run, `npm run sketch:songs`; the busy run, `npm run sketch:busy`; the sweep, `npm run sketch:chords`; the tune sweep, `npm run sketch:tunes` |
| [`src/components/debug/hudLines.ts`](../src/components/debug/hudLines.ts) | The `?debug` overlay's song line (with its tails), chord line, busy line (with its `room` mark), seats line and sings line |
| [`docs/reference/CHORD_GRAMMAR_SHEET.md`](reference/CHORD_GRAMMAR_SHEET.md) | The chord grammar's sheet (roadmap 102): the words, the roles table, the numbers, how a song is walked, how to read the sweep and strike a reason, how to pin one. It replaced the catalogue's writing sheet (`CATALOGUE_SHEET.md`, removed at the chord grammar spec's Q14) |
| [`docs/reference/TUNE_SHEET.md`](reference/TUNE_SHEET.md) | The tune sheet (roadmap 103): the words, the cells, the families and their forms, the numbers, the rules, how to read the tune sweep and strike a row, and the switch with Gate T's links |

`songForm.ts`, `chordWalk.ts`, `songMap.ts` and `sectionGroups.ts` are pure: no store, no clock, no Tone, no GSAP;
so are `songDial.ts` and `songPin.ts`, the dial and the pin's readers `songForm.ts` reads.
They import one way, `songForm.ts` → `sectionGroups.ts` → `songMap.ts`, with `songForm.ts` → `chordWalk.ts` beside
it, and beyond each other only `alea`, the constants, the tables (the roles table among them), the
voicing recipe (`harmonySystem.ts`), types and (`songForm.ts`, for an env with no bands) Classic's song bands. The theme's bands are handed in;
none of them reads the loading context. Their memos only save redrawing. Roadmap 103's `tuneMaker.ts`, `tuneBars.ts`
and `songSingers.ts` are pure too: the tune maker imports `alea`, `chordWalk.ts`, `harmonySystem.ts`, the constants,
the tables, and since roadmap 105 the cells' helpers (`tuneCells.ts`) and the style record (`tuneStyles.ts`); `tuneBars.ts` imports it, `harmonySystem.ts` and the constants; `songSingers.ts` imports both, the style record (`styleOf`, roadmap 105), `sectionGroups.ts` (`outOn`), `songMap.ts` (`placeName`) and `songPin.ts`,
and nothing from `songForm.ts`, so every reader hands the song in.

## The words

- **A section** is one part of a song: one of nine **section types** (`SectionType`): `intro`, `verseIntro`, `verse`,
  `verseOutro`, `chorusIntro`, `chorus`, `chorusOutro`, `bridge`, `outro`. The four with `Intro` or `Outro` in the name
  are the **small** types. Since roadmap 102 no shape plays one: they are the connectors' names.
- **A key** (roadmap 102) is a major key named by its tonic, one of twelve (`KeyName`: `C Db D Eb E F Gb G Ab A Bb
  B`, the black keys as flats, so a name never holds the `#` that ends a URL). **The world's key** (`worldKey`,
  `x:y`) is the coordinate string the setlist is drawn from, a different thing, always written in full.
- **A role** is a chord named relative to a key in roman numerals (`I`, `ii7`, `V7`, `bVII`, `Isus`): the same role
  is a different chord in every key. **The roles table** (`ROLES`) holds fourteen, each with its quality, its
  distance from home, the section types it may be picked in, the roles that can come next, and whether a song may end
  on it ([the sheet](reference/CHORD_GRAMMAR_SHEET.md#the-roles-table)). **A move** is one role followed by another
  the table allows.
- **A walk** is a seed stepping through the table, one move a chord, for a section's chord count. **A written
  progression** (`Written`) is a key and roles in playing order, `A · I ii7 V I`: what a walk gives and what the pin
  takes. Its **label** is `<type> in <key> · <roles>`, `verse in A · I ii7 V I` (`labelOf`). Since roadmap 105 it may
  carry a **length** for each role, in holds (`lengths`); none is written yet, so every chord is one hold
  ([A length on every chord](#a-length-on-every-chord-roadmap-105)).
- **A chord** (`BuiltChord`) is a role in a key: its name (`Bm7`), its eight notes and which of them are chord tones,
  the order its front slots are laid in, and the move it came from.
- **The dial** (roadmap 102) is a section's reading of its song's map at its place, plus its type's lean, 0 to 100;
  **the band** is the third of the dial it falls in, `low`, `mid` or `high` (`DialBand`). The band sets the
  section's walk's reach, its colours, its key move and its breath ([The dial](#the-dial)).
- **A connector** is a short section of two to four chords written between two sections where their join needs one,
  or now and then for breath, named by one of the four small types
  ([The joins and the connectors](#the-joins-and-the-connectors)).
- **The sweep** is `npm run sketch:chords`: a hundred worlds' songs on paper, every chord with its move and reasons,
  for Crawford to read before a listen ([The runs and the gates](#the-runs-and-the-gates)).
- **A tune** (roadmap 103) is what a song's verse, chorus or bridge sings: two ideas, A and B, each one line over a
  pass of the type's chords, laid over the section's passes a letter a pass by its **form** (`aA`, `aAB`). **The tune
  sweep** is `npm run sketch:tunes`, the same hundred worlds' tunes on paper
  ([The runs and the gates](#the-runs-and-the-gates)); [the tune sheet](reference/TUNE_SHEET.md#the-words) has the
  tune's own words.
- **A shape** (`SongShape`) is a written order of section types. The **opener** is the shape every world starts on;
  the setlist takes the other three in a shuffled order.
- **A song** (`Song`) is a shape as a world's key draws it: a written progression and its chords for each section
  type, a connector at each join that needs one, each section's passes (`SongSection`), and its `ending`
  (`SongEnding`: `outro`, `thin` or `fade`).
- **A song's character** (roadmap 105, `Song.character`, a `SongCharacter`) is the kind of song it is, and it picks
  the style its tunes are written in (`styleOf`). There is one, `hymn`, and every song `songOf` hands back is Hymn's:
  nothing draws one (no stream, no theme key, no pin part, no `?debug` line). A section may carry its own
  (`SongSection.character`); absent, it is its song's (`sectionCharacter`). Nothing sets a section's yet. A tune type's
  style is its first section's that is no connector (`songStyles`), so a song and `songTunes`' reading of it key the
  tunes memo alike ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-style-and-the-character)).
- **A song's roll** (roadmap 101) is its ending and whether its last chorus doubles, both drawn with the song.
  **The ending chorus** is the chorus that takes a fade ending's outro's place, thinning or fading
  (`SongSection.ending`); **the doubled chorus** is a last chorus that plays twice its passes (`SongSection.doubled`).
- **The setlist** is a world's opener and the 3 or 4 songs after it. Song 0 is the opener, played once; songs 1, 2, 3
  and on take the setlist's slots in turn, round and round.
- **The pin** (roadmap 101) is the developer's `?pin=` on the dev server: a written progression played in every
  section of a type, or a connector forced at every join of its kind, the world opened on it ([The pin](#the-pin)).
- **The hold** is the bars one chord lasts. **A pass** is one time through a section's chords.
- **The cast** is dealt from **four groups** (`CastRole`): `verse`, `chorus`, `bridge` and `elsewhere`. A section's
  type casts one of them, **the group in front**, out for the whole section. Any other group out with it is **a group
  behind**.
- **The break** is the silence after a song: nobody out, the last chord held, five seconds in whole bars and two at
  least ([The break](#the-break)). The code and the `?debug` line call it the gap.
- **The song map** is a line of two to four ratings along a song; **a section map** is two or three along a section.
  **The rating** is a whole number from 0 to 100 read on a bar from the section map. **A bracket** is one of its
  ranges: 0 to 33, 34 to 50, 51 to 66, 67 to 75, 76 to 100.
- **A join rating** is the rating at which one group behind comes out. **A spell** is the bars one group is out for
  inside one section.
- **Fullness** is how developed a group plays on a bar, 0 to 100: its share of the rating. **The take** and each
  group's **weight** set how the rating is shared.
- **A laid section** (`LaidSection`) is a section as it was laid out on its first bar: its place in the shape
  (`index`; one past the last is the gap), its first bar (`start`), its `bars`, its `hold`, its section map (`map`),
  its `take` and its `groups` (`LaidGroup`: each group's robots, its spell `from` and `to`, its `weight`, and `own` and
  `fadeBars` where they apply), the group in front first. An ending chorus is laid with its `ending`, and the break
  after a master fade with `faded`.
- **The forecast** is the sections after the one playing, through the next song's first, laid out as they would be if
  the tempo, the companies and the theme stayed as they are now.

## What is worked out, and what is remembered

**Worked out from the world's key alone,** every time it is asked, never stored: which songs, each song's shape, how
it ends and whether its last chorus doubles. The break's length is the tempo's, not the song's. The same world plays
the same songs, whichever song is asked for first. **Worked out from the world's key and the theme** (roadmap 100),
never stored either: each song's map and its sections' maps (`songMapOf`, `sectionMapsOf`), and since roadmap 102
each section's dial and band, and so each section type's key and walk, how many passes it plays on that many chords,
each chord's colours and each join's connector (`songOf` with the theme's bands). **Worked out from the song**
(roadmap 103), never stored either: each tune type's tune (its family, its cells and its two ideas, `songTunes`, from
the type's first written progression on the song's own streams) and what each section sings (`sectionTune`). The
tunes are remembered beside the song only as the songs are, in a memo (`songTunes`', up to 256 sets of a song's tunes,
emptied when full) that saves writing them again: a song keeps its tunes each time it comes round because they are
drawn from its world and place, not because they are kept. Nothing of a tune is on `Locale.song`, saved or linked. A
song's **casting** (`castingOf`, roadmap 103) is worked out from the world, the place and the roster as it stands when
a song is laid, and is not stored; what the form keeps of it is the laid section's `singers` (below).

**Remembered** on the locale as `Locale.song` (a `SongState`: `songIndex` and the laid `section`), because a section
is laid out once and then kept: where it began, its bars, the hold it took from the tempo on its first bar, its map in
the theme loaded then, its take, and its groups and their spells, from the companies as they stood then, and since
roadmap 103 its singers and their spells (`singers`). Everything
read on a bar (the rating, who is out, each group's fullness, who is behind, the fade) is a pure function of the laid
section and the measure, so nothing is counted as the music plays. It is plain JSON and live state like `docking`:
the lifecycle tick writes it on the measure a section begins and on no other, and it is never saved, linked or shown.
A new world, a loaded save and an opened link each build a new locale, so each starts on its opener. A power-off pause
freezes the measures, so the song resumes on the bar it stopped on.

## The three tables

The shapes, the cast rows and the map rows ([A map row](#a-map-row)) are in
[`src/data/songTables.ts`](../src/data/songTables.ts). Crawford left every row unstruck on 2026-12-02, and Gate A
moved none of them. The fourth, the progressions (`PROGRESSIONS`, twelve ids of chord-table rows, dealt round the
setlist by roadmap 101), went with roadmap 102: a section's chords are walked from **the roles table** (`ROLES` in
[`src/data/chordRoles.ts`](../src/data/chordRoles.ts)), written out with its first cuts on
[the sheet](reference/CHORD_GRAMMAR_SHEET.md#the-roles-table) and in the spec's §1.4. The roles table is Crawford's to
strike at Gate R2, a move or a tag at a time.

### The shapes (`OPENER`, `SHAPES`)

| Id | Order |
|---|---|
| `opener` (`OPENER`) | intro · chorus · verse · chorus · outro |
| `two-verses` | intro · verse · chorus · verse · chorus · outro |
| `bridge` | intro · verse · chorus · bridge · chorus · outro |
| `back-to-verse` | verse · chorus · verse · outro |

Roadmap 102 took the small types out of the shapes (`two-verses` had a `verseOutro` before each chorus, `bridge` a
`chorusIntro`, `back-to-verse` a `verseIntro` before each verse and a `chorusOutro`): they are laid at the joins as
connectors where a join needs one ([The joins and the connectors](#the-joins-and-the-connectors)), so a small type is
heard where a world's joins call for it, not in every world. `back-to-verse` opens cold on its verse. A song ends when
its shape runs out, whatever its last section is; nothing in the form says an outro ends a song.

### The cast rows (`CAST_ROWS`)

One row per section type (`CastRow`): either the groups it has out of its own (`{ out: [...] }`), or the players of
the section beside it (`{ borrows: 'next' | 'before' }`).

| Section type | Row | Who is out |
|---|---|---|
| `intro` | `{ out: ['elsewhere'] }` | The elsewhere group |
| `verseIntro` | `{ borrows: 'next' }` | The next section's players (the verse's) |
| `verse` | `{ out: ['verse'] }` | The verse group |
| `verseOutro` | `{ borrows: 'before' }` | The section before's players (the verse's) |
| `chorusIntro` | `{ borrows: 'next' }` | The next section's players (the chorus's) |
| `chorus` | `{ out: ['chorus'] }` | The chorus group |
| `chorusOutro` | `{ borrows: 'before' }` | The section before's players (the chorus's) |
| `bridge` | `{ out: ['bridge'] }` | The bridge group |
| `outro` | `{ borrows: 'before' }` | The section before's players, whoever they are |

The connectors and the outro borrow, so nobody comes out for a connector or for a section shorter than the trip home.
A connector after a verse or a chorus is an outro type and borrows the section before, so its players play on through
the join; one after an intro or a bridge is an intro type and borrows the next, so the arriving players come out
early. A borrower
borrows the **groups**, not the robots: it reads its neighbour's row from the companies as they stand on its own first
bar, as every section does (`castOf` recurses to the neighbour with the same groups). With the companies unchanged
that is the neighbour's robots exactly. Every row names one group, the group in front. Since roadmap 100 the groups
behind come out by the rating ([How busy](#how-busy-roadmap-100)), and a borrower keeps out every group its neighbour
has out beside it.

## A section's length: the hold and the passes

**bars = the holds in a pass × the hold × the passes** (`sectionBars(holds, hold, passes)`). The holds in a pass are
its chords' lengths added up (`holdsIn`), which is its chord count while every chord is one hold, as every chord is
today ([A length on every chord](#a-length-on-every-chord-roadmap-105)).

**The hold** (`holdFor(bpm)`) is the world's alone, never a section's: 1 bar under `HOLD_SLOW_BELOW_BPM` (80), 4
from `HOLD_FAST_FROM_BPM` (160), 2 between. A section takes its hold from the tempo on its first bar and keeps it to
its last. Crawford moved the thresholds from 60 and 120 to 80 and 160 at Gate A (2026-12-03, "go with option 2"), so
from 40 BPM up a chord lasts 3 to 6 seconds; under 40 a chord holds one bar and cannot be shorter.

| Tempo | Hold | One chord lasts |
|---|---|---|
| 20 (the slider's floor) | 1 | 12 s |
| 25 (the slowest seeded) | 1 | 9.6 s |
| 40 | 1 | 6 s |
| 79 | 1 | 3.0 s |
| 80 | 2 | 6 s |
| 159 | 2 | 3.0 s |
| 160 (the fastest seeded) | 4 | 6 s |
| 200 (the slider's top) | 4 | 4.8 s |

**The passes** (`passChoices(type, chordCount)`):

| Section type | Passes |
|---|---|
| `verse`, `chorus` | `PASSES_LONG` (2 or 3) on more than `LONG_PROGRESSION_OVER` (4) chords; `PASSES_SHORT` (3 or 4) on four or fewer |
| `bridge` | `PASSES_BRIDGE` (2) |
| `intro` | `PASSES_INTRO` (2) |
| `outro` and a connector (the four small types) | 1 |

A walk reads the table too: a section that may draw more than one pass on its chord count is walked as a cycle, so a
pass can start it again ([The walks](#the-walks)).

A song draws its chorus's passes once, so every chorus of a song is the same length. Each verse of a shape draws its
own, so two verses of one song differ by one pass at most, on the same chords with the same robots.

### A length on every chord (roadmap 105)

A written progression may carry a length for each role, in holds (`Written.lengths`, one a role): a chord of length 2
lasts two holds. Absent, every chord is one hold. **Nothing draws or writes a length yet**, so every `Written` the app
makes is a key and roles as before, and its memo key, its pin form and its label are untouched. Drawing a length,
pinning one and singing a long chord are phase 5's (the audio overhaul's harmony phase,
[the idea file](ideas/audio-overhaul/05-harmony-and-mood.md)).

What is ready for it is the bar arithmetic, in `tuneBars.ts`:

- `chordLengths(section)`: each chord's length, 1 where none is written; `holdsIn(section)`, their sum, the holds in a
  pass.
- `placeIn(section, laid, measure)`: where a measure falls in a laid section (a `SectionPlace`), the chord and the bar
  inside that chord counted from its first bar. A pass is `holdsIn × the hold` bars, round and round; each chord takes
  its length × the hold of them in turn; before the section's first bar, its first chord, bar 0. `chordPlaceIn` is its
  chord, and `chordInSection` and `chordAt` read it ([The chord](#the-chord)).

Every count of a section's bars reads the holds in a pass, not its chords: `barsOf` (the form's), `passIndexOn` and
`isFullerPass` (a pass's bars), `tuneBarOn` and `counterBarOn` (the bar inside a chord, through `placeIn`), the
`?debug` console's `songListing`, the chord sweep's tallies and the tune sweep's own recount. The counts that are
about the chords themselves (a walk's length, a role drawn for a slot, the HUD's `chord 2/4`, a tune's chords) still
count chords.

**Left counting chords, for phase 5 to rule on:**

- `passChoices` and `endingPasses`: how many passes a section of so many chords plays.
- The section maps (`MapSection.chords`; phase 5's file says a long chord counts once there).
- `endingGroups` and the singers' `leaveBy` (private to `songSingers.ts`), which count holds as `bars ÷ hold` and so
  already follow a section's bars, but would let a group leave partway through a long chord.

**The tune reads no length.** A chord is its 16 slots to `writeTune`, `tuneBar` and `counterBar` whatever its length,
so a length other than 1 is not sung yet: on a chord of two holds the tune falls in the chord's first hold and its
second is silent, and a sung bar (`isSungBar`) is read the same way. That is what the arithmetic gives, not a rule; how
a long chord is sung is phase 5's, by ear.

## The setlist and its draws

`songOf(worldKey, songIndex, pin?, bands?)` hands back a copy of song `songIndex` of a world (with a pin, the pinned
song: [The pin](#the-pin)), built in the theme's song bands (Classic's when none are handed in: [The dial](#the-dial));
`setlistSize(worldKey)` how many songs its setlist holds (3 or 4, the opener not among them). The key is
`worldKeyOf(coordinates)` ([`src/utils/worldKey.ts`](../src/utils/worldKey.ts)), `${x}:${y}`. Seven kinds of `alea`
stream on it. The setlist's draws read no bands and are memoised per key; a song built on them is memoised on the key,
its place, the bands' values and the pin, up to 256 songs before the memo empties:

| Stream | Draws |
|---|---|
| `${worldKey}:song:setlist` | The setlist's size, `SETLIST_MIN` to `SETLIST_MAX`; then the order of `SHAPES`, shuffled. Slot *i* takes shape *i* of that order, round, so every shape is in before one repeats |
| `${worldKey}:song:slot:${i}` | Slot *i*'s song: its passes, its ending, its doubled chorus |
| `${worldKey}:song:opener` | The opener's song |
| `${worldKey}:song:${placeName}:walk:${type}` | One section type's walk at a place (roadmap 102), one stream a type: `verse`, `chorus`, `bridge`, `intro`, `outro` ([The walks](#the-walks)); last, its colour draw (`colourDraw`, [The dial](#the-dial)), none on an intro that plays the chorus's |
| `${worldKey}:song:${placeName}:join:${fromType}-${toType}` | The connector at a join from one type to the next (roadmap 102, [The joins and the connectors](#the-joins-and-the-connectors)) |
| `${worldKey}:song:${placeName}:order:${source}` | Two draws a chord in playing order, the order its front slots are laid in (`orderDraws`, read by `slotOrder`: [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#the-slot-order)) |
| `${worldKey}:song:${placeName}:back:${source}` | Six draws a chord in playing order, a keep and a pick for each of slots 5, 6 and 7 (`backDraws`, read by `voiceChord`: [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#the-back-slots)) |

`${source}` is a section type, or a join's `${fromType}-${toType}` for its connector. A copy draws on its source's
streams, so it swaps and keeps where its source does: an intro that plays the chorus's on `chorus`'s, an outro that
plays the section before on that section's type's; a connector the pin forces on its own type's. The order and back
streams are their own, so no walk, colour, key, pass or join draw moves for them, and a list's first n are the same
whatever its length.

`${placeName}` is `placeName(songPlace(worldKey, songIndex))`'s, `opener` or `slot:${i}`, so a song keeps its walks
and its joins each time it comes round. Until roadmap 102 the setlist's stream also drew **the deal** (roadmap 101:
each type's progressions shuffled, a song taking its place's turn); with walks there is nothing to deal, and the
sweep's tallies read the variety it held.

### The walks

`walksFor` (CHORD_GRAMMAR spec §1.5, §1.7, §1.8) walks every type a song plays in this order, whatever its shape's
order, each on its own stream, so a redraw of one moves nothing else:

1. **The verse:** its key an even pick of the twelve, then its walk.
2. **The chorus:** its key moved from the verse's (`keyMove`), then its walk.
3. **The bridge:** its key moved from the chorus's, then its walk. It is walked whether the shape holds a bridge or
   not.
4. **The intro:** on a draw under `INTRO_VARIANT_ODDS` (3 in 4) the chorus's written progression, key and roles (an
   intro that plays the chorus coming, `SongSection.variant` `chorus`); else a walk of its own of 3 or 4 chords in
   the key of the section after it.
5. **The outro:** on a draw under `OUTRO_VARIANT_ODDS` (3 in 4) the written progression of the section before it
   (`variant` `before`), ended: its last role kept where a song may end on it, else swapped for the first of `I`,
   `vi7`, `IV` and `Isus` the role before can move to, else left and marked `unended`. Else a walk of its own of 4
   chords in that section's key, drawn again until its last role ends (up to `WALK_REDRAWS_MAX`), then ended.

**A walk** (`walkOf`): its chord count an even draw from `WALK_CHORDS` (verse and chorus 4 to 6, bridge 4, an own
intro 3 or 4, an own outro 4); its first role an even pick among the roles tagged for its type within the band's
distance (`DISTANCE_BY_BAND`); each next an even pick among the previous role's `next` that are tagged and within the
distance, never the previous role again. A section that may draw more than one pass on that many chords is a cycle:
its last role must also lead to its first. A try with nowhere to go is drawn again from the same stream, up to
`WALK_REDRAWS_MAX` (20) times, then the walk is `I IV V I` in its key, marked `fallback` (`SongSection.fallback`)
for the sweep. Gate R2's sweep found none.

**A key move** (`keyMove`): the key before kept on a draw under `KEY_KEPT_ODDS` (2 in 3); else an even pick among
the keys within the band's steps round the circle of fifths (`KEY_STEPS_BY_BAND`, `fifthsBetween`) that share a chord
with the key before (`sharesChord`: a chord of one, by its roles, with the same root and third as a chord of the
other). So a key change is an event in a song. Only the chorus and the bridge move a key; an own intro and an own
outro take their neighbour's.

**Verse, chorus and bridge differ** by roles, key ignored (the same roles in another key is the same tune moved): a
chorus or a bridge walked to the roles of one walked before it is drawn again on its stream, up to
`WALK_REDRAWS_MAX` times, then kept. The intro and outro variants are meant to match, and are exempt.

### The dial

Roadmap 102 (the CHORD_GRAMMAR spec's §1.6, the plan's slice 4). Before a song is walked, each section of its shape
reads **the dial** (`dialOf(worldKey, place, shape, index, bands)`): the song map in the theme's bands
([How busy](#how-busy-roadmap-100), `songMapOf`) read at the section's centre, the sections spaced evenly along the
song by count (section *i* of *n* at (*i* + 0.5) ÷ *n* of its length: the walk has not happened, so not by chords),
on the straight lines between the map's points; plus its type's lean (`MAP_ROWS`: the chorus +10, the verse and
bridge −5, the intro and outro −10), kept inside 0 to 100 and rounded. **The band** (`bandOf`) is the third of the
dial it falls in (`DIAL_BANDS`): `low` 0 to 33, `mid` 34 to 66, `high` 67 to 100. The ending chorus stands in the
outro's place and reads the outro's dial: it winds the song down. A connector reads the dial of the section it leads
into.

| The band | A walk's reach (`DISTANCE_BY_BAND`) | Colours (`COLOURS_BY_BAND`) | A key move (`KEY_STEPS_BY_BAND`) | Breath (`BREATH_ODDS_BY_BAND`) |
|---|---|---|---|---|
| `low` | 1: the key's own chords | 1 | 0: the key is kept | 0.4 |
| `mid` | 2 | 1 or 2, on the walk's colour draw | up to 1 step round the circle of fifths | 0.25 |
| `high` | 3: every role | 2 | up to 3 steps | 0.1 |

**A type's walk** and its key move read one band (`walkBand`, local to `songWalks.ts`): the lowest of the bands of
the shape's sections of that type, so a walk two sections share (a type is walked once a song) keeps inside each
one's band. A section playing a copy of another type's progression (an intro the chorus's, an outro the section
before's, the ending chorus in the outro's place) does not pull its source's walk down: it keeps its source's roles.
A type the shape lacks (a bridge walked only for the key chain, which nothing hears) reads `high`, the whole table.
The chorus's key moves from the verse's by the chorus's band; the bridge's from the chorus's by the bridge's.

**A section's colours** are its own band's, not its walk's (`coloursOf`): two sections of one type in different bands
play the same roles at different colours. The mid band picks one or two on the type's colour draw, the last draw of
its walk stream, so every section of a type in the mid band takes the same. An intro that plays the chorus's
progression plays it at one colour whatever its band, the chorus plainer. Each chord is voiced by the recipe
(`chordOf` in `songWalks.ts`, [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#the-recipe)) at its section's colours, handed
the chord before it, its slot order and back slots on their own streams.

**A join** reads the arriving section's own band, not its type's walk band: the distance its needed connector is
searched at and the odds it breathes ([The joins and the connectors](#the-joins-and-the-connectors)).

Over the sweep's 103 worlds at Classic's bands, 12 % of sections are low, 60 % mid and 28 % high (399, 1964 and 923 of
3286, connectors among them: [the plan's Results](tasks/CHORD_GRAMMAR.md#gate-r4)).

### What a song draws

A song takes a fixed number of draws from its slot's or the opener's stream for its shape, whatever they are used
for: one for the chorus's passes, one per section of the shape for its passes, then one for its ending and one for
its doubled chorus (roadmap 101; the opener takes both and uses neither). Those two took the place of the gap's
draw, which picked 10 to 20 seconds until the break was fixed at five ([The break](#the-break)). Its walks and its
joins are on their own streams. A section type keeps one written progression for the whole song, so a chorus returns
as itself. A slot that comes out alike to an earlier slot draws again from its own stream, keeping its walks, so no
two songs of a setlist are alike: two songs are alike when their shape, their ending, and every section's label and
passes match (`sameSong`, the spec's §1.12). It draws again at most 100 times (`SLOT_REDRAWS_MAX`, local to
`songForm.ts`), then throws: tables that allow too few songs of a shape to fill a setlist fail on the first read
instead of looping. With keyed walks it almost never draws again. A song comes back as itself, its ending and its
doubled chorus with it: at the same tempo with the same companies it is the same bar for bar.

**What a seed plays is not kept** from one change of the tables to the next: a walk reads the roles table, so a struck
move or tag moves every world whose walks went through it, and the walks themselves (roadmap 102) gave every world
other songs, as the deal (roadmap 101) did before them. Pre-v1, that is by design.

**How busy reads three more kinds of stream** (roadmap 100), keyed on a song's **place** in the setlist, not on how
many songs have played: `songPlace(worldKey, songIndex)` is 0 for the opener and `1 + (songIndex − 1) % slots` after
it, and `placeName(place)` names it `opener` or `slot:${place − 1}`. So a song keeps its map, its type rolls and its
groups' paths when it comes round again. The song form's own streams above are untouched. Each stream takes a
fixed number of draws, used or not:

| Stream | Draws |
|---|---|
| `${worldKey}:busy:${place}:map` | The song map (`songMapOf`, 6): its direction, its point count, its low end, its high end, two bends |
| `${worldKey}:busy:${place}:section:${index}` | Section `index`'s own (`sectionDraws`, 9): its drift, its tilt, its bend; then a fade roll for each of three groups behind, then an own roll for each |
| `${worldKey}:busy:${place}:type:${type}` | A section type's, for the whole song (`typeRollOf`, 11): the order of the groups behind (3), their join ratings (3), four weights, the take |

`${place}` here is `placeName`'s. The theme's three song bands are read on the draws, not in them, so a theme
change gives another map from the same draws.

## The joins and the connectors

Roadmap 102 (the CHORD_GRAMMAR spec's §1.7). Once its sections are written, a song reads each join in song order
(`joinBetween`): the leaving section's last chord and the arriving section's first, each a chord as it sounds
(`concrete`: a root and a quality), in the two sections' keys.

- **Direct** when the table has the move, read in the arriving key (the leaving chord named as a role of it, where it
  is one) or in the leaving key (the arriving chord named as a role of it). Nothing is written. Two choruses in a row
  (a doubled or ending chorus after a chorus) are one section's loop and always direct, and nothing follows an outro.
- **Needed** otherwise (`connectorOf`): the shortest paths of 2 to 4 chords, searched breadth first from the leaving
  chord in the leaving key, each move in the table and within the arriving section's band's distance, the reading
  switched once to the arriving key on a chord both keys own, ending on a chord that moves to the arriving one in the
  arriving key; an even pick among them. None inside the band: the band is lifted to a distance of 3 (`lifted`; at
  the high band it is 3 already). None at four chords: `V7` of the arriving key where the arriving chord is its `I`,
  else the arriving section's last two roles, which lead to its first by its cycle (`borrowed`).
- **Breath** (`breathOf`) at a direct join: on a draw under `BREATH_ODDS_BY_BAND` for the arriving section's band (0.4
  low, 0.25 mid, 0.1 high), two chords walked in the arriving key, the second moving to the arriving chord, so songs
  do not all run verse, chorus, verse, chorus.

Each join reads its own stream, `${worldKey}:song:${placeName}:join:${fromType}-${toType}`, so a join that recurs in a
song lays the same connector.

**A connector** is a `SongSection` of its own, between its two neighbours: its type from `connectorTypeOf` (after a
verse a `verseOutro`, after a chorus a `chorusOutro`; after an intro or a bridge the arriving section's intro, a
`verseIntro` or a `chorusIntro`), its written progression in the arriving key, its chords led from the leaving
section's last, `connector` the reason it was written (`needed`, `breath`, `lifted`, `borrowed`, or `pinned` where
[the pin](#the-pin) forced it), `switched: { from, at }` where its first `at` roles are read in the leaving key, and
one pass. It plays at the arriving section's dial, band and colours, its chords led from the leaving section's last,
its slot orders and back slots on the join's own streams (`order:` and `back:` with `${fromType}-${toType}`). Its cast
row borrows ([The cast rows](#the-cast-rows-cast_rows)), so nobody comes out for a connector, and it draws no map of
its own (`MAP_ROWS` has no row for it): its rating is a line between its neighbours'. It does not go through C or any
chord the form requires: it joins on a chord both keys own, or borrows from the arriving section.

Over the sweep's 103 worlds at Classic's bands a song lays 1.91 connectors, 70 % of them needed (612) and the rest
breaths (263); none lifted or borrowed (Gate R4's numbers, [the plan's Results](tasks/CHORD_GRAMMAR.md#gate-r4)). At
Gate R2, every section at the high band, it was 1.78, 87 % needed: the low and mid bands breathe more often.

## A song's roll: its ending and its doubled chorus

Roadmap 101 ([spec](specs/THE_CATALOGUE.md) §1.8 to §1.12). A song's own stream draws its ending and its doubled
chorus after its passes, so a song has the same roll every time it comes round.

| A song's ending (`SongEnding`) | Odds (`ENDING_ODDS`) | What it plays last |
|---|---|---|
| `outro` | 70 % | Its shape's outro |
| `thin` | 15 % | The ending chorus, thinning: [the thinning fade](#the-thinning-fade) |
| `fade` | 15 % | The ending chorus, fading: [the master fade](#the-master-fade) |

- **The opener always ends on its outro** and never doubles: the first song a visitor hears ends the way a song is
  expected to.
- **A song has a doubled chorus or a fade ending, never both:** either is already a long stretch of chorus. Only a pin
  gives a song both ([The pin](#the-pin)).
- A shape with no chorus has nothing to end on and ends on its outro. No shape lacks one.

Crawford kept these odds at Gate A (2026-12-06). With them, 57 % of the 121 grid worlds play no master fade in their
opener and one setlist.

### The doubled chorus

A song's last chorus plays twice its passes, marked `doubled`, when the song is not the opener, ends on its outro, has
two choruses or more, and its draw is under `DOUBLE_CHORUS_ODDS` (1 in 4). `back-to-verse` has one chorus and never
doubles. Nothing else about it changes: it is a chorus, laid like any, so at 24 chords or more it takes a three-point
map and is long enough for a group to join partway. On a four-chord chorus it adds 12 to 16 chords to the song.

### The ending chorus

Under `thin` or `fade` the shape's last section, its outro, is replaced by a chorus that carries the ending: the
song's chorus, its written progression and chords, from its first chord, round and round, marked with its kind
(`SongSection.ending`). Its passes come from its length in chords (`endingPasses(kind, chords)`):
`ENDING_THIN_CHORDS` (16) or `ENDING_FADE_CHORDS` (12) over the chorus's chords, rounded, at least two. So an ending
runs about as long whatever the chorus's length:

| Chorus | Thinning fade | Master fade |
|---|---|---|
| 4 chords | 4 passes, 16 chords | 3 passes, 12 chords |
| 5 chords | 3 passes, 15 chords | 2 passes, 10 chords |
| 8 chords | 2 passes, 16 chords | 2 passes, 16 chords |

- **It borrows, as the outro it replaces did.** `layOut` lays the section before it beside it, and
  `endingGroups(before, kind, start, bars, hold)` has out the groups that section has out on its last bar, with their
  order, their weights and their `own`, no fade in, and that section's take. Nobody comes out for an ending, and a group
  that left the section before partway stays home.
- **It is outside the song map.** The song map and the section maps are drawn over the song's sections without it, so
  a song reaches the top of its climb on its last real section. Its own map is two points, from the last point of the
  section before: down to `ENDING_THIN_TO` (10) when thinning (flat where that point is already lower), flat when
  fading.
- **The break follows it,** then the next song.

### The thinning fade

The chorus keeps going round while the groups leave one at a time, each playing until it docks. The group in front
plays the whole section. Of the *G* groups out, group *k* (0 in front) plays through chord
`round(chords × (G − k) ÷ G)` of it, at least the first, where chords is its bars over its hold. So the last laid
leaves first, each on a chord change, evenly spaced:

| Groups out at its start | Who is out, over a 16-chord ending |
|---|---|
| 4 | All four for chords 1 to 4, three to chord 8, two to chord 12, the group in front alone to chord 16 |
| 3 | All three to chord 5, two to chord 11, the group in front alone to chord 16 |
| 2 | Both to chord 8, the group in front alone to chord 16 |
| 1 | The group in front for all 16 |

Each leave is the end of a spell like any other: the group is recalled the lead before its last bar (for the first to
leave, that can be before the ending begins), plays on, and is silent from its bar line, its last bar faded or played
to the end by that bar line's roll ([ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md#the-stage-cues)). The rating
falls along the ending's map as the groups leave, so the group in front ends on a few notes a bar. The song's share
stays 1. A group that has left reads the fullness of its spell's last bar, behind, with no fade.

### The master fade

Everyone stays out and keeps playing while the sound sinks to nothing. Every group the ending borrows is out for the
whole section, on a flat map, so each plays its part as it was.

**The song's share** of every bus on a bar is `songShareOn(section, measure)`, at the bar's start and at its end. On
bar *b* of *N* of a master fade, counting from 0, it is `(1 − b ÷ N)` to the power `ENDING_FADE_CURVE` (2) at the
bar's start and the same at *b* + 1 at its end: 1 on the first bar's start, a quarter halfway (12 dB down), 0 at the
last bar's end. Before the fade's first bar it reads 1, past its last 0. Through the break after a master fade (laid
`faded`) it is 0, and anywhere else 1. The engine multiplies it into every robot's bus each step
([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#the-songs-share-the-master-fade-roadmap-101)), never into the master gain.

Every robot's run ends on the song's last bar, so the fleet is recalled the lead (24 s) before it, plays on
while the sound sinks, and docks on the bar line the share reaches 0 on
([ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md#the-endings-and-the-break-roadmap-101)). It looks unlike the thinning fade: there the
groups leave one after another at full level; here they stay together and the sound sinks.

## The break

The silence after every song is `gapBars(bpm)`: `GAP_SECONDS` (5, Crawford's) in whole bars at the tempo on its first
bar, rounded, never under `GAP_BARS_MIN` (2). It is the same after every song, whatever its ending, and nothing is
drawn for it. It is laid as the section one past the song's last, with no map, no take and no groups, so nobody is out
in it; after a master fade it is laid `faded`.

| Tempo | Bars | The break |
|---|---|---|
| 20 BPM (the slider's floor) | 2 | 24 s |
| 25 BPM (the slowest seeded) | 2 | 19.2 s |
| 40 BPM | 2 | 12 s |
| 60 BPM | 2 | 8 s |
| 71 BPM | 2 | 6.8 s |
| 72 BPM | 2 | 6.7 s |
| 100 BPM | 2 | 4.8 s |
| 120 BPM | 3 | 6 s |
| 160 BPM (the fastest seeded) | 3 | 4.5 s |
| 200 BPM (the slider's top) | 4 | 4.8 s |

**Why two bars at the least.** The docking machine moves one state a measure. A robot that plays a song's last bar
lands `Docked` on the break's first bar line, and needs a bar of `Undocking` before it is `Active` again: two bars at
the soonest. When the gap could be one bar (at 20 and 25 BPM before roadmap 101), 345 and 223 of 540 first bars of a
song came out thin. With the floor, none is thin or empty at any tempo the run plays. The price is a break longer than
five seconds under 72 BPM, which Crawford kept at Gate A.

## The cast

`castGroups(roster, songIndex)` hands out the four groups from a roster (`CastRobot`: a robot's `id` and `companyId`,
in roster order), each group a list of ids in roster order. The companies are listed in roster order, by each one's
first robot, and the list is **turned `songIndex` places**, so each company takes the chorus in its turn and no two
songs in a row have the same company on it (Crawford, 2026-12-02: "turn it"; which company starts is not a rule).

| Companies | `chorus` | `verse` | `bridge` | `elsewhere` |
|---|---|---|---|---|
| Four or more | The first in the song's order | The second | The third | The fourth, with the freelancers. A fifth joins the verse, a sixth the bridge, turn about |
| Three | The first | The second | The third | The freelancers |
| Two | The first | The other | The freelancers | The freelancers |
| One, with freelancers | The company | Every second freelancer, from the first | The other freelancers | The bridge group |
| None, or one that holds every robot | Every third robot, from the second | Every third robot, from the first | Every third robot, from the third | The bridge group |

With one company or none there is nothing to turn. A group with nobody in it takes the verse group's robots, so no
section is left empty. Roadmap 100 left the dealing and the turning as they were: it reads these groups and adds who
else is out beside the cast. The cast reads company membership only: never Mute or Solo, and never the Audio Load budget.
The budget reads the cast's group in front: it admits that group's robots before the rest on a low Robot Load
(roadmap 100, [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget)), and past its cap more robots are out than are
heard.

`castOf(song, index, groups)` is the players of section `index`: the groups its row names, or a borrower's
neighbour's. Past the song's sections (the gap) it is nobody. Since roadmap 100 it is the section's group in front:
`songGroups(roster, songIndex, { song, index })` lists the song's distinct groups with `castOf`'s first.

**What a cast company plays** is not the cast's to say: a company in front sings by seat (roadmap 99,
[MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-company-melody-roadmap-99)). `seatsAt(roster, onOwn)` deals each company's
members out, in roster order, lead, second chair, third chair, round robin; the first lead plays its own melody, the
chairs harmonise it on the measure's chord, a later lead doubles it, and the first lead sits about 3 dB over its
chairs. A company behind sings by seat too, unless its spell rolled its members' own melodies (roadmap 100,
[Who sings](#who-sings)): then its robots are in `onOwn` (`ownIds`) and get no seat. A freelancer group (the intro in
every seeded world, a bridge with two companies) plays its own melodies. Each company out has its own seats. No row
field says so: an arrangement field is Stage 4's.

## The singers (roadmap 103)

The singers are the first three robots of the roster in no company, in roster order (`SINGERS_MAX`): the **main
singer**, the **chorus singer** and the **bridge singer**, the same three in every song. What they sing and how a tune
follows the group in front is in [MELODY_SYSTEM.md](MELODY_SYSTEM.md#who-sings-the-tune); this part is the song
form's side of it.

- **The casting and its stream.** `castingOf(worldKey, place, roster, pin?)` makes two draws on the stream
  `<worldKey>:song:<placeName(place)>:singers`, whatever the roster holds, so a song keeps its casting each time it
  comes round and a roster change moves nobody's draw: who sings (`one`, `two` or `three`, on `SINGER_CASTING_ODDS`)
  and the part a fuller chorus adds (`none`, `harmony` or `counter`, on `SINGER_JOIN_ODDS`; drawn and kept as `join`,
  and read by `singerPartOn` on a fuller pass: a harmony, [MELODY_SYSTEM.md](MELODY_SYSTEM.md#a-fuller-pass-and-the-harmony),
  or a counter-melody, [MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-counter-melody)). `kind` is what the freelancers allow of the first draw: `three` reads as `two` with two
  freelancers, every casting as `one` with one, and with none `singers` is empty. `layFresh` takes it once a song is
  laid and hands it to `laySingers` for each section it returns (the ending, borrower and normal paths alike; the gap
  lays none). It is worked out from the roster as it stands then; nothing of it is saved.
- **The singers' spells beside the groups'.** A laid section has `singers` (`LaidSection.singers`, each a `LaidSinger`:
  the robot's `id`, its `cast`, its spell's `from` and `to`, `sings` where it is cast for the section's tune, and on the
  main singer of a song cast two or three `adds`, the part its song adds on its fuller chorus passes: `harmony` or
  `counter`, absent where the song drew none), plain JSON like the groups. The main singer has a spell for the whole of every section; the chorus singer for each section
  whose players are the chorus's (a borrower's resolved as `CAST_ROWS` names them), the bridge singer for the bridge's;
  nobody in the break. A spell runs the section's whole length, except under a thinning fade, where the tune's singer
  stays to the last bar and any other leaves with the first group to go, or halfway through where the group in front
  is out alone; under a master fade every spell is whole and the singers are called home with the fleet. `spellOf`
  answers a group's spell, then a singer's, so `runEnd` and `entranceOf` need no new rule; `outOn` lists the groups'
  robots out on a bar, then the singers (the main singer first); `partsAt` gives each singer out a part
  ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#who-sings-the-tune)); `frontIds` and the fullness are the groups' alone.
- **The cast is dealt without them.** `layFresh` deals the groups from `dealtRoster(roster, casting)`, the roster
  without the singers the casting uses, because a robot has one spell in a laid section and the main singer is out for
  all of every section while its group is not. A freelancer the casting does not use stays in the roster and in the
  cast; a group left with nobody takes the verse group's robots, as before. A song with singers is as long as one
  without: the passes, the hold, the walks, the keys and the chords do not read them.
- **The start.** A world opens with its main singer out: `generateSongStart` lays the opener with its singers and
  starts each one out on the start bar `Active`, a singer the opener has not out `Docked` with its entrance on the first
  bar of its first spell (`StartSinger`, a laid singer with its robot as a roster index, `songStartState`).

## How busy (roadmap 100)

Each song rolls a map of how busy it is along its length, and each section a map of its own that loosely follows
it. The rating read off a section's map on a bar sets which groups are out and how full each plays. Nothing about it
is a fixed rule: no check says a chorus never comes back thinner or that a song starts thin. The maps and the groups
are `songMap.ts` and `sectionGroups.ts`; `songForm.ts`'s `layOut` lays them on a section's first bar.

### The song map

`songMapOf(worldKey, place, bands)`: two to four points, each a rating from 0 to 100, spaced evenly along the song
**in chords** (each section's chords × its passes), so a tempo drag does not move where a section sits on it.

- **The direction** is a weighted pick from the theme's `'song.direction'` band: `climb`, `level` or `fall`
  (`SongDirection`). Classic's weights are 7, 2 and 1.
- **The two ends.** The low end is an even draw in `'song.low'` (Classic 20 to 40) and the high end in `'song.high'`
  (Classic 70 to 100). A climb runs low to high, a fall high to low, and a level song holds the midpoint of the two
  draws at both ends.
- **The points:** two 70 % of the time, three 20 %, four 10 % (`SONG_MAP_POINT_ODDS`). A middle point sits on the
  straight line between the ends, moved either way by an even draw of up to `SONG_MAP_BEND` (25), kept inside 0 to
  100. So a three-point climb can fill early and hold, or stay low and fill late, and a level song can arch.
- Unrounded; memoised on the key, the place and the bands.

### The section maps and the rating

`sectionMapsOf(worldKey, place, sections, bands)` lays every section's map of a song at once (`sections` is each
section's type and chords, `MapSection`), since the centring is over the whole song.

- **A section's centre** is the song map's average over the section's share of the song's chords, plus its type's
  **lean**, plus a **drift**: an even draw of up to `SECTION_DRIFT` (8) either way. The drawn sections' leans and
  drifts are shifted by their average, weighted by chords, so over a song they cancel.
- **Its tilt** is how far its last point sits above its first, an even draw in its type's band; the two points are
  half the tilt either side of the centre, each kept inside 0 to 100.
- **A long section** (`SECTION_LONG_CHORDS`, 14 chords or more: a verse or a chorus on its larger pass count) takes a
  third point in its middle, moved by up to `SECTION_BEND` (12) either way.
- **A connector draws nothing.** A connector (a small type, with no row in `MAP_ROWS`) is one line from the last
  point of the drawn section before it to the first point of the drawn section after it, its share by chords. With no drawn section before it, the line starts on the song map's first point; with none after,
  it ends on the last.

| Section type | Lean | Tilt (last point less first) | Reads as |
|---|---|---|---|
| `intro` | −10 | 0 to +20 | Starts under the song and builds in |
| `verse` | −5 | −5 to +20 | A little under, and usually rising |
| `chorus` | +10 | −5 to +10 | Over the song, and holding |
| `bridge` | −5 | −20 to +20 | Either way |
| `outro` | −10 | −25 to 0 | Winds down |

**The rating on a bar** is `ratingAt(section, measure)`: the first bar plays the map's first point and the last bar
its last, a third point falls halfway, and the bars between are on the straight lines, rounded to a whole number. A
measure outside the section reads the nearer end. In a gap (an empty map) there is no rating.

### The groups a section has out

**The song's groups** are `songGroups(roster, songIndex)`: the distinct lists `castGroups` hands out, each once,
chorus, verse, bridge, elsewhere; two roles with the same robots are one group. A world with three companies and
freelancers has four, one with two companies three, and one with one company or none three (the cast's own dealing).
For a section the list is turned so its group in front is first.

**A section type's roll** (`typeRollOf(worldKey, place, type)`, a `TypeRoll`) is drawn once for the whole song, so
every section of that type in the song brings its groups out the same way and a chorus that returns fuller is the
earlier chorus with a group added:

- `order`: the order the groups behind come out in;
- `joins`: their join ratings, one in each bracket from 34 to 75 (`RATING_BRACKETS`): the first between 34 and 50,
  the second between 51 and 66, the third between 67 and 75;
- `front` and `behind`: four weights from 1 to `GROUP_WEIGHT_MAX` (2), the largest the group in front's;
- `take`: from `TAKE_MIN` (0.5) to 1.

**The spells** (`layGroups(input)`, read from the section's map at the tempo on its first bar):

- The group in front is out for the whole section, never `own` and never fading.
- A group behind is **wanted** on every bar whose rating is at or over its join rating. Its spell runs from the first
  bar it is wanted on to the last, played through any dip between. A group never wanted is not laid, and a world of
  three groups lays at most three.
- **A spell is squared to the section's ends:** one that would start within `SPELL_EDGE_SECONDS` (24, the recall
  lead) of the first bar starts on it, and one that would end within it of the last bar ends on it, in bars at the
  tempo (`barsFor`, rounded up as `recallLeadBars` is). So nobody is sent home seconds before everyone changes, and a
  group that has just gone home is not called straight back.
- **A short spell is dropped:** one with an edge partway that is shorter than `SPELL_MIN_SECONDS` (36) is not played.
  One that covers the whole section is always kept. So a group joins or leaves partway only in a section of a minute
  or more.
- **Its two rolls**, from the section's own stream by the group's place in the order: it is `own` when its own roll is
  under the odds at the rating on its spell's first bar, which run from `OWN_ODDS_MIN` (0.1) at the floor of that
  rating's bracket to `OWN_ODDS_MAX` (0.9) at its top. It fades in (`fadeBars`) only when it joins partway and its fade
  roll is under `JOIN_FADE_ODDS` (1 in 2), over `JOIN_FADE_SECONDS` (8) to the nearest bar, at least one, at most half
  the spell (`fadeBarsFor`). A group that leaves partway has no fade of its own: it plays to its bar line, and
  that bar line's roll fades its last bar or lets it play out, as any exit's.
- **The group before plays on** (roadmap 102, Task 40b; Crawford, 2026-12-10: "just don't have a total fade out until
  the outro"). A section after its song's first is handed `held`: the groups out on the last bar of the section it
  follows (`heldBefore`: the one before it, passing over a verse or chorus intro, which has out this section's own
  first bar; laid beside it at the tempo and the roster now, as a borrower lays its neighbour). Where no robot of them
  is out on this section's first bar, the first held group (the one that was in front) that shares a robot with a
  group behind keeps that group behind out. It is wanted on the first `SPELL_MIN_SECONDS` in bars as well as on the
  bars its join rating wants it, so its spell starts on the first bar, runs at least the least spell and is squared to
  the last bar as any spell: never dropped, never fading in, its weight, its join and its `own` roll its place's in the
  order. So no join inside a song empties, and the borrower between (the intro the arriving section borrows its first
  bar for) has it out too. Before it, about one join in ten inside a song had nobody out on both sides of its bar
  line, two-thirds of them after the intro (whose `elsewhere` group handed over to the verse's or the chorus's): the
  section sank to nothing under the fade every exit then had, and the next started cold.

**A borrower lays nothing of its own.** A connector or an outro lays its neighbour beside it, at the tempo and
the companies now, and has out the groups its neighbour has out on the bar beside it (the section before's last bar
for a `'before'` borrower, the section after's first for a `'next'`) for its whole length, with their order, weights
and `own`, no fade, and the neighbour's take (`borrowGroups`). So nobody goes home for a two-chord section, and a song
that ends full ends with everyone and stops together. A group that left the neighbour partway stays home.

**Who is out on a bar** is `groupsOutOn(section, measure)` (the groups whose spell holds it, the group in front
first) and `outOn(section, measure)` (their robots, each once). A gap has none.

A chorus of 32 bars at 100 BPM (16 chords, a hold of 2; the lead is 10 bars, the least spell 15), its map 44 · 60 · 70,
in a world of four groups, with join ratings 41, 58 and 70:

| Group | Wanted from | What happens |
|---|---|---|
| In front | — | Out for all 32 bars |
| First behind (41) | Bar 1 (the rating is 44) | Out for all 32 bars |
| Second behind (58) | Bar 15 | Joins on bar 15, 10 bars or more in, for 18 bars (43 s): kept |
| Third behind (70) | Bar 32 | One bar: dropped |

### Fullness: the table as arithmetic

`groupFullness(rating, weights, take)` is Crawford's table made into a number for any rating and any count of
groups out. "Total" is the groups' fullness added together.

- One group out plays the rating.
- Up to 50 the total is the rating.
- From 50 to 75 the total may be more than the rating, by an allowance that grows in a straight line: none at 50,
  `ALLOWANCE_AT_66` (half as much again) at 66, `ALLOWANCE_AT_75` (three quarters) at 75. The take sets how much of
  it the groups use.
- The groups share the total by weight, so no group's fullness is more than double another's.
- Over 75 every group climbs in a straight line from where it stands at 75 to 100. No group is over 100.
- While a group fades in, its weight counts by its share at the bar's end, so the groups already out thin as it
  arrives and not a bar ahead of it.

The brackets, the two allowances and the limit of double are Crawford's, and so is `FULLNESS_AS_WRITTEN` (25), the
fullness at which a robot plays its melody as written: it is the number the table shares out around (two groups at
50 are at 25 each), so a group plays as written by the top of each bracket. One group alone at 25 or 30 plays its
melody whole; a song's opening is thin only where the theme's low band puts it under 25.

**A robot's part on a bar** is `partsAt(section, measure)`, a `Part` for every robot the section has a spell for:

| Field | What it is |
|---|---|
| `fullness` | Its group's, 0 to 100 |
| `behind` | Its group is not the group in front |
| `own` | Its group rolled its members' own melodies |
| `fade` | The fade's share at the bar's start and at its end; `[1, 1]` off the fade's bars |

A robot outside its spell reads its group's fullness on the nearer end of the spell, with no fade. A robot the
section has no spell for is not in the map, and plays as written. Pure: the laid section and the measure, nothing
else, so a jump to any measure rebuilds it. `ownIds(section)` is the robots of the groups laid `own`, and
`frontIds(section)` the robots of the group in front.

What the engine does with a part: the notes (`positionAtFullness`) and the performance (`levelAtFullness`) are in
[MELODY_SYSTEM.md](MELODY_SYSTEM.md#fullness-roadmap-100); the level behind and the fade on the bus, and the
budget's rank for the group in front, in [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md).

### Who sings

- **The group in front sings by seat** when it is a company.
- **A company behind** sings by seat or plays its members' own melodies, by its spell's own roll, for the whole
  spell. With no seat a robot plays its own bar, its company's lead is not lifted, and its composition controls are
  live (`useIsChair` reads `seatsAt` with the same `ownIds`).
- **Freelancers play their own melodies,** in front or behind, except a song's singers
  ([The singers](#the-singers-roadmap-103)): the one cast for the section's tune sings it, and the others it casts play
  their own melodies as a group behind does.
- A robot moved into a company on its own melodies mid-section is not in the laid group, so it is seated alone and
  plays its own melody too.

## The step

Once a measure, inside the lifecycle's own tick and before any robot moves, the song moves on (`stepSong`). Inside the
section playing it hands back **the same object**: its bars, hold, map, take and groups stay as laid out, whatever the
tempo, the companies and the theme do. On the bar line after its last bar, the next section is laid out there, with
its hold from the tempo then, its map in the theme then and its groups from the companies as they then stand: the
next section of the song, the gap after the last, the next song's first after the gap. A jump of many measures lays
each section out in turn. `openSong(start, env, roster)` lays the opener's intro out on `start` (under a pin, the
section `openingPlace(env)` names: [The pin](#the-pin)). It is `laySongAt(openingPlace(env), start, env, roster)`
(roadmap 105): `laySongAt(place, start, env, roster)` lays any section of any song on `start`, the `place` a
`{ songIndex, index }`, as the step would lay it on reaching that place there; one past a song's last section is its
break, nobody out. The place comes from its argument and the song from the env, so a pin still changes what the song
is. It only works things out, no store write and no engine call; its callers are `openSong` and the start's
`generateSongStartAt` ([The start](#the-start)), and the lifecycle tick's own `openSong` (for a locale with no song)
is as it was. `layOut` remembers what it laid by everything it read (the world's key, the tempo, the
bands, each robot's id and company, and the pin), so the step and the forecast do not lay the same section again each
measure, and a pinned read is never handed to an unpinned one.

**The env** (`SongEnv`) is the tempo, the world's key, the theme's song bands (`bands`) and the pin (`pin`, roadmap
101). The three live callers that lay a section a robot or a note reads (the lifecycle's tick, the engine's
`sectionOn`, the start) hand `currentSongBands()` and `getSongPin()` in, so a section is laid in the theme loaded on
its first bar and a pinned world plays the pinned song. An env with no bands lays Classic's, which is what the loading
context holds until a world installs its theme. Since roadmap 102 the chords read the bands too: the engine hands
`chordAt` the theme's bands and the pin on every step, and `songOf` builds the song in them ([The dial](#the-dial)).
The laid section keeps no bands of its own, so a theme change reaches the chords at once (the table below). An env
with no pin, or a null one, plays exactly what the world's key gives.

**The break** (the gap, in the code) is laid at the tempo on its first bar ([The break](#the-break)). It has no map
and no groups, so the run of every robot out ends on the song's last bar. After a plain outro or a master fade the
sound stops together on that bar line; after a thinning fade only the group in front is left to stop there. No ending
needs a docking rule of its own: each is spells.

**The forecast** (`forecast(song, env, roster)`) is what lets robots move before a bar line: a robot leaving at a
boundary is recalled `recallLeadBars(bpm)` before it (`RECALL_LEAD_SECONDS`, 24 s, in bars rounded up), and one
coming out begins `Undocking` one bar before it, because the docking machine moves one state a measure. From inside a
gap the forecast is the next song's first section alone. A join partway needs no forecast: it is laid on its
section's first bar and is at least the lead after it, so the robot has its 24 seconds and its bar of undocking.

`stepSongLifecycle(roster, song, measure, env)` returns `{ roster, song }`. It steps the song, reads the forecast once,
writes each robot's two moves from the section playing and the forecast, moves each robot one state at most, and
steps each battery's gauge. The moves are written again every measure, so a tempo change or a company edit is read on
the next tick. A robot's spell in a laid section is `spellOf(section, id)`:

| Robot | Its move |
|---|---|
| `Active`, inside its group's spell on the measure | `exitsAtMeasure` is the last bar of its **run** (`runEnd`): its spell's last bar, and on through the next section's spell while one ends on its section's last bar and the next starts on its section's first |
| `Active`, outside any spell on the measure | It leaves at once: the exit it has if sooner, or the lead from now |
| `Docked`, inside its group's spell | `entersAtMeasure` is the next measure |
| `Docked`, with a spell to come | `entersAtMeasure` is that spell's first bar (`entranceOf`): later in the section playing, else the first in the sections to come |
| `Undocking` or `Recalled` | It keeps its hold and its moves |

So a group comes out and goes home whole, on one bar line: a section's, or its spell's. At a boundary the leavers
land `Docked` and the arrivals land `Active` on the same measure, and the leavers are silent from it.
A robot whose spells run on from one section into the next stays out (a verse company plays through the verse outro,
and a group behind that is out to a section's end stays out if the next section has it out from its first bar). At a
join inside a song somebody always does: where nobody would, the group before plays on
([The groups a section has out](#the-groups-a-section-has-out)), so only the song's last section goes home to nothing.
A group that leaves partway is recalled the lead before its spell's last bar and plays until it docks. The battery is a
gauge on the two moves: 10 on the bar line after the exit, 100 on the entrance. The docking machine itself, its
transitions, the tick and the replay are in [ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md).

**"At the next section."** For the chords this is exact. For who is out it is exact unless a company changes in a
section's last 24 seconds: then the bar line reads the companies fresh, and the machine puts it right with what it
already has. A robot already recalled that the new groups want lands `Docked` on its hold and comes straight back out
(called back where it is, if it is still in view); one left `Active` that the new groups do not want is recalled on
that tick and plays until it docks. A big tempo jump upward late in a section can recall a robot with less than the
lead left; it too plays until the bar line it docks on. A borrower is laid fresh too, so a tempo drag inside the
section before it can change which groups the borrower has out, and call a group back out for it.

| The user | The section playing | The next section |
|---|---|---|
| Drags the tempo | Keeps its bars, its hold, its map, its groups and their spells, in bars; its notes speed up or slow down at once | Is laid at the tempo on its first bar: its hold, and the lead and the least spell in bars |
| Makes or deletes a company, or moves a robot between companies | Keeps its groups; a moved robot stays where it is, out or home, keeps its group's fullness and level, and takes its new seat on the next bar line | Is laid from the companies as they stand |
| Changes the theme on a live world (powered off, then on) | Keeps its bars, hold, map and groups; its chords are the new theme's at once, on the same bar: the song is built again in the new bands, and where they lay other connectors the section's place in the song slips (Gate R4's look: Classic's connector's bars played as Float's last chorus) | Is laid on the new theme's song map |
| Edits Max Intensity | Heard on the robot's next bar | — |
| Changes a robot's sound, Mute, Solo or Highlight | At once | — |

Mute, Solo and the Audio Load budget are not read by the maps, the groups or the fullness. A chorus that returns on
the other side of a hold edge has the same chords, passes, map and groups, half or twice the bars, and about the same
seconds.

## The chord

`chordAt(song, measure, env)` is the chord a measure plays (a `BuiltChord`: its role, its name, its eight notes and
which are chord tones, its slot order and the move it came from): in
the section it falls in (`chordInSection(section, laid, measure)`), the chord `chordPlaceIn` places it in: each chord
for its length × the hold bars, round and round (`placeIn`,
[A length on every chord](#a-length-on-every-chord-roadmap-105)). While every chord is one hold, as every chord is
today, that is chord `floor((measure − its first bar) ÷ its hold)` of its chords, modulo their count. So every section
starts on its first chord, and a pass starts it again. A
measure past the section playing is read from the sections to come, laid out at `env` as the forecast lays them, so
the engine and the lifecycle tick give the same chord whichever runs first (a section's bars never depend on who is
out, so no roster is read). In a gap it is the last chord the song played; with no song (no locale) it is `I` in C at
two colours. Each call hands back its own copy of the notes, the same on every bar of the chord's hold. It replaced
roadmap 97's `chordRowAt`, which named a row of the chord table.

`stepNotes` reads it with the engine's own tempo (its transport's `bpm`), the locale's `song` and the pin, and takes
the note names from its `notes`. In a gap nobody is out, so only a soloed robot sounds, or, after a tempo drag, a
`Recalled` one whose hold runs into it, which plays until it docks; after a master fade both are at a share of 0. How a
note turns a slot number into a pitch is in [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md).

## The start

A world starts on its opener. `generateSongStart(noiseMap, { bpm, worldKey, startMeasure, bands, pin })` is pure,
from the noise map: it lays the opener's intro (under a `pin`, the section `openSong` opens a pinned world on) out on
`startMeasure` in `bands` (Classic's with none) with
`companyIdsByIndex`'s companies, starts the robots its groups have out on that bar (`outOn`) `Active` at 100 with
their exit on the last bar of their run, and every other robot `Docked` at its `'roster.dockedBattery'` draw with its
entrance on the first bar of its first spell to come. The two moves come from `runEnd` and `entranceOf`, the step's
own rule. It runs before the robots exist, so it hands the section back with each group's robots as roster indices
(`StartSection`, `StartGroup`), and the song's number beside it (0, or the pin's song). `spawnInitialRoster` hands in
`currentSongBands()` and `getSongPin()`, warns each of `pinFaults(pin, env)` once (`devWarn`), prints the world's songs
to the console under `?debug` on the dev server (`songListing`, [The pin](#the-pin)), places the roster and writes
`Locale.song` in the same store write, the indices named by the spawned robots' ids
(`songStartState(section, ids, songIndex)`);
`spawnInitialCompanies` then makes the same companies from the same membership, so the groups match the store. A
locale with no song (one a test builds by hand) is given its opener on its `createdAtMeasure` by the first tick, and
caught up. The opener's first section is laid when the world is built, at the tempo then, so a tempo set before
Power on reaches the sections after it.

**A start at any place** (roadmap 105). `generateSongStart` is `generateSongStartAt(noiseMap, env,
openingPlace(env))`. `generateSongStartAt` takes the same env and a `{ songIndex, index }` place, lays that section on
`startMeasure` (`laySongAt`), and gives what `generateSongStart` gives: each roster index's start, the section with its
robots as roster indices, and the song's number. Any section, not only a song's first: the robots out on the start bar
start `Active` with their exit from `runEnd`, the rest `Docked` with their entrance from `entranceOf`, read off the
laid section and its `forecast`; a borrower is laid beside its neighbour; one past a song's last section is its break,
with nobody out. The pin still rides in the env. It is pure (no store write, no engine call); the app calls it only
through `generateSongStart`, and it is ready for a board that opens a song on, say, its chorus.

## The pin

A developer's switch for hearing a written progression where it is asked for (roadmap 101, the
[spec](specs/THE_CATALOGUE.md)'s §1.6; its form since roadmap 102, the [chord grammar's spec](specs/CHORD_GRAMMAR.md)'s
§1.13; how Crawford uses it, with three preset links, is on
[the chord grammar's sheet](reference/CHORD_GRAMMAR_SHEET.md#how-to-pin-one)). `?pin=` is read once at boot, beside
`?floor`, and only on the dev server (`DEV_TUNING`): `readSongPin(search, dev)` is null with `dev` false, so a
production build never reads it. `parsePinParam` reads the parts between commas into a `SongPin`
(`src/types/song.ts`): `<section type>:<key>:<roles>` into `progressions` (split at the first colon, so
`verse:A:vi7-ii7-V-I` keeps `verse` and `A:vi7-ii7-V-I`, both as typed), `end:<kind>` into `ending`, `double` into
`doubled`, `band:`, `song:` and `section:` into `band`, `song` and `section` (roadmap 102, Task 40a), `sing:` into
`sing`, `cast:` into `cast` and `join:` into `join` (roadmap 103), each as typed, and the first part kept that the world can open on (a type, `end` or `double`)
as `opensOn`, none for a pin of a band, a song, a section, a singer, a casting or a join alone. A part with an empty side, a bare word other than `double`, and a second part of a name already read
are dropped; nothing is checked against the tables there. `getSongPin()` hands back a copy of the boot read.

| Part | What it does | Example |
|---|---|---|
| `<type>:<key>:<roles>` | Every section of that type plays the written progression: the key's name, a colon, the roles joined with `-` | `verse:A:vi7-ii7-V-I`, `chorus:Eb:vi7-IV-I-V` |
| `<connector type>:<key>:<roles>` | A connector of that type is forced at every join of its kind, and plays the typed roles in the typed key | `verseOutro:A:ii7-V7` |
| `end:<kind>`, `double` | The ending and the doubled chorus, below | `end:fade`, `double` |
| `band:<band>` | Every section of every song is laid in that band, below | `band:low`, `band:high` |
| `song:<n>`, `section:<n>` | The song the world opens on (0 is the opener) and the section of it, counted from 1 as the song line counts | `song:2`, `song:2,section:3` |
| `sing:<n>` | Robot `n` of the roster (1 the first) is the song's one voice, below (roadmap 103) | `sing:1`, `section:3,sing:1` |
| `cast:<kind>` | Every song is cast that way: `one`, `two` or `three` voices, below (roadmap 103) | `cast:three`, `cast:two,section:3` |
| `join:<part>` | Every song's fuller choruses add that part: `none`, `harmony` or `counter`, below (roadmap 103) | `cast:two,join:harmony` |

**It is handed in, not read.** `songForm.ts` stays pure: the pin reaches it on `SongEnv`, as the theme's bands do,
from the tick, the engine (`sectionOn` and the chord in `stepNotes`), the start and the `?debug` overlay.

- **A pinned type** plays the typed written progression in every section of that type, in every song, the opener
  included, its roles tagged for that type or not. Its passes are picked by the song's own draw from the choices on
  that many chords (five chords in a chorus play 2 or 3), and nothing else of the song moves: the walks are still
  drawn, and shape, cast, maps, groups and fullness are the world's own. Each section of it plays at its own band's
  colours, its type's colour draw kept, its slot orders and back slots on its type's own streams. The band's
  distance does not bind a pin: a pinned role far
  from home plays in a low section too. A pinned type is not held to "verse, chorus and bridge differ". **A
  typed move the table lacks is played**, and named in `pinFaults`: that is how a move is heard before it is written
  into the table.
- **A pinned connector type** is forced at every join of its kind (`connectorTypeOf`), where the rule would have
  written another connector or left the join direct, and is marked `pinned`. It plays at the arriving section's
  colours, its slot orders and back slots on its type's own streams. The other joins are written round the pinned
  sections by the rule, so a join is heard as the world would make it.
- **Song 0 takes a shape that holds the pinned types.** Of the opener and the three shapes, in the tables' order, the
  first that holds every pinned type (a connector type where one of its joins falls); failing that, the first that
  holds the type the world opens on. It is drawn from the opener's own stream for that shape, on place 0's walks,
  with the pin over it. Songs 1 and on keep their shapes.
- **`end:<kind>` gives every song that ending** (`outro`, `thin` or `fade`), the opener included, over its roll.
  **`double` doubles the last of each song's own choruses** (never the ending chorus) wherever a song has two,
  whatever its ending, the opener included. Together they give a song both, which the roll never does.
- **The world opens on the first part pinned** (`openSong`): a type on song 0's first section of that type (a
  connector type on the first connector it forces), `end` on
  the section before the last (so the ending is heard coming in), `double` on the doubled chorus. Where song 0 has
  none of the first part, it opens on the next part pinned, else on its first section. A borrower opened on is laid
  beside its neighbour, which for one that borrows the section before sits on the bars before the world's first. The
  start lays it, so the robots that section has out start `Active`.
- **`band:<band>` lays every section of every song in that band** (`low`, `mid` or `high`; Task 40a): its walk's
  distance, its colours, its key steps and its breath odds, and the joins and connectors read it as any other. Its
  dial is still read off the song map and carried, so the listing shows where the dial would have put it. The setlist,
  the shapes, the maps, the groups and the fullness do not move; the chords do, as the walks draw again in the band.
- **`song:<n>` and `section:<n>` say where the world opens** (`openingPlace(env)`; Task 40a): song `n` (0 is the opener;
  past the setlist, round as the step goes), and its section `n` counted from 1 as the `?debug` song line counts them
  (`chorus 3/7`), connectors and the ending chorus among them. A section goes over the pinned part the world would open
  on; with a song and no section, the world opens on that song's first pinned part, else its first section. Past the
  song's last section, the world opens as it would without one. The start lays it, writes `Locale.song` at that song,
  and the step goes on to the next song after it.
- **`sing:<n>` makes robot `n` the song's one voice** (roadmap 103; the spec's §1.13): `n` is the robot's number in the
  roster in the store's order, 1 the first, up to `MAX_ROBOTS` (`pinnedSinger`). `castingOf` reads it: every song is
  cast `one` and its main singer is robot `n`, in a company or not (`join` as drawn), so `n` leaves its group, is out
  for the whole of every section (`laySingers`) and sings the tune of every section that sings one, by the path
  [MELODY_SYSTEM.md](MELODY_SYSTEM.md#who-sings-the-tune) has: in octaves 3 to 6 whatever its own range
  (`TUNE_OCTAVES`, his at Gate T), developed by the group in front, resting where the tune rests. A pin never changes a
  robot's sound, so the guardrail is not applied to it, and a `sing` that names no robot of the roster is read as no
  pin. Its chairs follow it as they follow any lead's bar. While it sings the tune, every other robot, companies and
  freelancers alike, sits 3 dB down with one robot of the band out and a dB more for each further one (the singer's
  room, `SINGER_ROOM_DIP_DB` and `SINGER_ROOM_DIP_STEP_DB`; [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md), beside Highlight's dip;
  Crawford, 2026-12-12, kept 2026-12-13, stepped by the band out 2026-12-17). The dip is read from the laid section's singer, not from the
  pin, so it is the song's own rule: it holds on the bars of a section whose singer sings the tune, with the pin or
  without, and nobody is dipped in a section that sings nothing, with a singer on its own melody, with no freelancer or
  in the break; the pin only decides, once a song is laid, who the singer is (roadmap 103 Task 53). With `section:` it
  opens straight on a chorus, as
  [the tune sheet](reference/TUNE_SHEET.md#the-switch-pinsingn)'s three links for Gate T do
  (`?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:1`). **With `?debug` too, robot `n` wears a red ring in the world** (`Robot.tsx`, `.robot__singer-ring`;
  Crawford, 2026-12-12), so the ear can find it: a dev aid beside the body in its row, clearing the canvas at the
  robot's own body scale, taking no clicks, whether or not the robot is singing that bar. It reads the body's scale and
  writes nothing to it, so it is no overlay (ROBOT_DESIGN.md's three stand). Without `?debug`, no robot wears it.
  **With `?debug` alone, no pin, the ring marks every singer the section playing has out** (the laid singers, the tune's
  or not), so the casting the world drew can be found by eye: the main singer in every section, with the harmony it
  sings on a fuller pass (§1.17), and the chorus and bridge singers in theirs. It goes when a singer's spell does, and
  nobody wears it in the break or in a world with no freelancer (Crawford, 2026-12-15). Under `sing:` the pinned robot
  wears it as above.
- **`cast:<kind>` casts every song that way** (roadmap 103, its `cast` slice; `one`, `two` or `three`, `pinnedCast`):
  `castingOf` still takes both draws, so no other song's draw moves, and the pin stands in for the first: `drawn` is the
  pin's and `kind` what the freelancers allow of it (`three` is `two` with two freelancers, `one` with one), the second
  draw as drawn. A song with no bridge lays no bridge singer under `three`, so `cast:three` lays two voices there and
  all three in a song with a bridge. It is ignored beside a good `sing` (a one-singer cast), and `pinFaults` names a
  `cast` that is none of the three. It goes with `section:` and `song:` as any part does
  (`?seed=kr1nd4ra&x=12&y=68&debug&pin=cast:three,song:2`). Nothing else of the song moves.
- **`join:<part>` makes every song's fuller choruses add that part** (roadmap 103, its `harmony` and `counter` slices; `none`,
  `harmony` or `counter`, `pinnedJoin` in `songPin.ts`, read by `pinFaults` and `castingOf` alike): it stands in for
  the **second** draw as `cast:` does the first, the casting as drawn, and the draws are both still taken, so no other
  song's draw moves. It forces the part, not the casting: a song cast `one` has no second singer on its chorus and adds
  nothing, so to hear a harmony on every song it goes with a cast of two or three (`cast:two,join:harmony`). A harmony comes
  in only on a fuller pass (a chorus pass whose first bar rates 67 or over), so open a world on a chorus that reaches
  it (`?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,cast:two,join:harmony`: the sings line reads `harmony` on its
  second and third passes). It is ignored beside a good `sing` (one voice), and `pinFaults` names a `join` that is none
  of the three. `join:counter` forces the counter-melody the same way
  (`?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,cast:two,join:counter`: the sings line reads `counter` on the second
  and third passes). The pin reaches the sung bars
  through the casting: `laySingers` lays the part on the main singer (`LaidSinger.adds`), and the engine's measure read
  and the sings line read it there.
- **`?debug` prints the world's songs to the console when it starts** (`songListing(env)`, the dev server only; Task
  40a): a header (`songs of 12:68 at 89 BPM, hold 2 · opens on song 0, section 1`), then every song from the opener to
  the setlist's last (a song past it plays a setlist song again, and the header names which: `opens on song 9 (song 1
  again), section 1`), a line a song and a line a section, as the pin and the
  theme's bands lay them:

  ```
  song 2 · bridge · ends thin
    1. intro in B · IV Isus I · low 27 · 1 colour · x2 · 12 bars · E Bsus B
    2. verseIntro in B · vi7 I · mid 42 · 2 colours · x1 · 4 bars · G#m7 B · breath
    3. verse in B · iii7 IV V I · mid 42 · 2 colours · x3 · 24 bars · D#m7 E F# B
    4. verseOutro in B · V Isus · high 68 · 2 colours · x1 · 4 bars · F# Bsus · needed
    5. chorus in B · I ii7 V7 vi7 · high 68 · 2 colours · x3 · 24 bars · B C#m7 F#7 G#m7
  ```

  (Kryndara, 12:68, at 89 BPM: the first five sections of its song 2.)

  Each section line: its number, its label (type, key and roles), its band and dial, its colours, its passes, its bars
  at the tempo the world started at, its chord names, and its marks (a connector's reason, `end thin` or `end fade`,
  `doubled`, `as the chorus` or `as the section before`, `fallback`, `unended`). It is printed once, at the start: a
  theme or tempo change after it reaches the sections to come but not the printout.
- **What the form does not know is ignored** (a type that is not one of the nine, a key that is not one of the twelve
  as written, a role the table lacks, an ending that is none of the three, a band that is none of the three, a song
  that is not a whole number, a section that is not a whole number from 1, a singer that is not a whole number from 1
  to 12: `pin: "13" is not a robot's number (1 to 12); "sing:13" is ignored`, and a `cast` that is none of `one`, `two`
  and `three`: `pin: "four" is not a casting (one, two or three); "cast:four" is ignored`, and a `join` that is none of
  `none`, `harmony` and `counter`: `pin: "duet" is not a join (none, harmony or counter); "join:duet" is ignored`),
  and `pinFaults(pin, world?)` lists it as
  plain sentences, with each typed move the table lacks and, handed the world, a section past the last of the song
  the world opens on (`pin: song 2 has 7 sections; "section:9" is ignored`), which `spawnInitialRoster` hands to
  `devWarn`, once a world. It
  also names a part that comes round on a move the table lacks (since Gate R2): where the type may play more than one
  pass on that many chords (`passChoices`), its last role must lead to its first, so `verse:A:I-ii7-V-I` warns
  `pin: verse comes round I → I, a move the table lacks` and is still played. A part that plays once (a connector or an
  outro) is not read for it.
- **Nothing is stored, saved or linked.** The setlist's memo stays the unpinned world's; a pinned song is worked out
  from it on each read, and the laid-section memo's key holds the pin. A pinned world's save is the unpinned world's,
  and a Share link carries only the world's own params. The address bar keeps `pin=` as it keeps `debug`, and the boot
  pin holds for every world loaded until a reload without it.

### The parts the listening board sets (roadmap 106)

Three more parts of `SongPin` exist for [the listening board](LISTENING_BOARD.md) alone: `once`, `candidate` and
`develop`. **None is read from `?pin=`**, and `parsePinParam` knows none of them. The board sets the whole pin with
`setSongPin(pin)` (`debugParams.ts`, beside `getSongPin`), which does nothing outside `DEV_TUNING`, so no production
build can set one. `getSongPin()` then hands back the set pin, a copy as before; `copyPin` copies a candidate whole.
Under them the pin's other parts read as above (the board carries the address's `cast` and `join`, and sets `song` and
`section`).

- **`once: true`: the section playing is followed by its song's break, whichever section it is** (`pinnedOnce`,
  `songPin.ts`). `nextPlace` gives the break after any section of the song; after the break, the next song's first
  section, as without it. The forecast then reads the break, so every robot out has its exit written inside the
  section, as a song's last section writes them. A listen opens on its section and the board pauses inside the break,
  so nothing after it is heard.
  - **The break records the section it follows** (`LaidSection.after`, the section's index; absent after a song's last
    section, on every other break and on every section). It holds that section's last chord: `heldSection` (in
    `songForm.ts`, read by `chordAt` and the `?debug` chord line alike) gives the section `after` names, falling back
    to the song's last for an `after` the song lacks, so a note sounded in the break (a soloed robot's) takes its
    letter from the chord the listen ended on.
  - **It is `faded` only after a master fade's ending chorus** (`layFresh` lays a break `faded` only with no `after`),
    so a break under `once` after any other section lets the last notes ring out.
- **`candidate`: the tune of one type is written from a whole style record the board made** (`pinnedCandidate`;
  `TuneCandidate` in `src/types/song.ts`: the tune `type`, the whole `style` record, the `stream` it is written on and
  a `key` that names its values). `songFrom` puts it on the song it hands back (`Song.candidate`), and every reader of a
  song's tunes reads it there:
  - `songStyles(song)` gives the candidate's style for its type and the character's for the other two;
  - `tunesFor` writes the candidate's type on the candidate's stream, the other two in the song's own style on their
    own streams (when the candidate is the verse, the chorus and the bridge still avoid its busy cell, as `taken`
    has it);
  - `tunesOf`'s memo key for the candidate's type is `candidate:<key>@<stream>`, so one key on two streams is two
    writings and an edited round never reads another's entry;
  - so `songFrom` reserves, and `sectionTune`, `isSungBar`, `sungBarsOn` and the HUD read, **one** writing, and every
    sung note is a note its chord holds.

  A `Tune` written from a candidate still says `style: 'hymn'`, so no reader looks a candidate's numbers up by id: the
  engine's readers take the style from the song (`SectionTune.style`; `relanded`, `tuneWindowOf`, `tuneBar` and
  `counterBar` take it as an argument; `sectionNeeds` takes the styles `songFrom` wrote in). A song with no candidate
  reads the styles it always has. `pinFaults` names a candidate whose type the song does not play
  (`pin: song 0 has no bridge; the bridge candidate is not heard`).
- **`develop: 'plain' | 'busiest'`: the singer's tune at a fixed position for a listen** (the listening board's spec,
  §7.1 ruling 15). The engine hands it to the sung bars (`SungWorld.develop`, read by `sungBarsOn`): `plain` is the
  tune as written on every bar (position 0: no calm tie, no busy strike); `busiest` is the pass's whole busy count on
  every bar. Without it the group in front's fullness develops the tune, as
  [MELODY_SYSTEM.md](MELODY_SYSTEM.md) has it. A harmony follows the tune singer's bar, so it moves with it; a
  counter-melody stays as written. Nothing else of the song moves.

Like the rest of the pin, none of the three is stored, saved, linked or shown, and a world with none of them plays
exactly what it played before roadmap 106: every stream and the order of its draws are untouched.

## Seeing it: the `?debug` line

With `?debug` on, the overlay shows where the world is in its setlist, from the locale's song and the measure:

```
song 2 · chorus 4/8 · bar 5/16 · hold 2 · out 7      the song's number (0 is the opener), the section type and its
                                                     place in the shape, the bar in the section, the hold, the robots
                                                     out on the bar (outOn)
song 2 · gap · bar 3/9                               in a gap
song -                                               no song
song 0 · verse 4/8 · bar 2/16 · hold 2 · out 4 · pin verse:A:vi7-ii7-V-I
                                                     in a pinned world, on a section that plays a pinned progression
song 2 · chorus 7/8 · bar 5/32 · hold 2 · out 9 · x2 a doubled chorus
song 3 · chorus 8/8 · bar 9/32 · hold 2 · out 6 · end thin
                                                     a thinning fade
song 1 · chorus 8/8 · bar 13/24 · hold 2 · out 11 · end fade 25
                                                     a master fade, the song's share at the bar's start in percent
song 0 · chorus 5/5 · bar 1/24 · hold 2 · out 12 · end fade 100 · pin end:fade
                                                     a pinned ending, its mark after the tail it caused
```

What the song rolled is said where it applies: ` · x2` on its doubled chorus, ` · end thin` on a thinning ending,
` · end fade NN` on a master fade, NN the song's share at the bar's start (`songShareOn`, rounded). In a pinned world
the line reads the pinned song: a pinned ending or doubling is marked after the tail it caused (` · pin end:fade`,
` · pin double`), and a section that plays a pinned written progression ends with its pin form,
` · pin <type>:<key>:<roles>`, last (a connector the pin forced among them). A rolled ending under a pin that did not
ask for it has no pin mark. A tailed line runs past the overlay's 52 columns and wraps.

The chord line under it (roadmap 101; its form since roadmap 102, the spec's §1.14) names the chord playing, read from
the laid section as `chordAt` reads it (`chordPlaceIn`, in `tuneBars.ts`, which `chordInSection` and the tune's and the harmony's bars read): its place in the section's chords, the section's type and
key, the chord's role and name and its eight notes, so a correction by ear can be matched to what is on screen:

```
chord 2/4 · verse in A · ii7 Bm7 · B F# A D E A E B
chord 1/2 · verseOutro A→D · Isus Dsus · A D G E B E B C#  a connector searched between two keys: leaving, arriving
chord held · outro in D · vi7 Bm7 · B F# D A D A G D    in a gap: the song's last section on its last chord
chord -                                                 no song
```

(Kryndara, `12:68`, pinned `verse:A:I-ii7-V-I`, at Task 40's code: the opener's verse and outro, and song 1's
verseOutro, since the `bV7` strike joins the opener's verse to its last chorus direct.)

The notes are the recipe's ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#the-recipe)).

The line after that (roadmap 100) shows what the song asks for on the bar, from the laid section as the engine reads
it:

```
busy 58 · Solar Seeker 28 · Glass Pilot 18 · Null Nomad 24 own fade 1/3
busy 58 · Solar Seeker 25 room · Glass Pilot 18       a sung bar: the group in front held
busy -                                               in a gap, or with no song
```

The rating, then each group out on the bar by its first robot's name, the group in front first, with its fullness
rounded; `room` after the group in front's number on every sung bar (roadmap 103; [the room rule](MELODY_SYSTEM.md#room-on-a-sung-bar)),
whether or not its number moved, and on no other group and no other bar, so the breath's bars, a section that sings
nothing and a world with no coordinates read without it (the number is `partsOn`'s, the engine's own); `own` after a
group laid on its own melodies that holds a company member (a group of freelancers alone is never marked); `fade k/N` on
bar k of a fade in of N bars. It is a dev overlay for checking a listen, not a readout.

The line after the busy line shows the seats of the companies out (roadmap 99,
[MELODY_SYSTEM.md](MELODY_SYSTEM.md#seeing-it-the-debug-seats-line)): `seats Solar Seeker L · Glass Pilot 2 · Null
Nomad 3`, or `seats -`. A company the section laid on its own melodies has no seats there, as the engine reads it.

The line after the seats line (roadmap 103; `singsLine`, `hudLines.ts`) says who sings, from the laid section's singers
out on the bar and the song as the engine reads it:

```
sings Solar Tide chorus a 1/3 · Azure Seeker own     the tune's singer, the type, the pass's letter and pass k of N, then each other singer out and what it plays
sings Solar Tide chorus A 2/3 · Azure Seeker harmony the main singer on a harmony: a fuller pass of a chorus in a song that drew one
sings Solar Tide chorus A 2/3 · Azure Seeker counter the same, in a song that drew a counter-melody
sings rest · Azure Seeker own · Solar Tide own       the section sings nothing on this bar
sings -                                              no singer laid, a gap, or no song
```

The tune's singer by name, then the section's type, the letter of the pass playing (`passLetterOn`: the pass's own, so
a doubled chorus's fourth pass reads the first letter of its second form, and a form's letters print as the sweep
prints them, `a A B` for a chorus) and `pass/passes` (`passIndexOn`, counted from 1); then each other singer out, with what it plays as
`singerPartOn` answers it (`own`, or `harmony` for the main singer on a fuller pass of a song that drew one, or that
the pin's `join` forces, or `counter` for the main singer on a counter-melody on the same passes). `sings rest` is said where
nothing sings the tune on the bar (a section that sings nothing, the tune's singer home, a pass past the form: an
outro's later passes); the singers out follow it. A robot laid for two casts shows once, and never as another of the
tune's singer. A singer with no roster entry is named by its id. Read against [the tune sheet](reference/TUNE_SHEET.md#reading-the-sings-and-busy-lines)'s
page for the section, the line's letter and pass are the sweep's.

## The runs and the gates

`npm run sketch:songs` runs [`scripts/sketch/songRun.harness.ts`](../scripts/sketch/songRun.harness.ts), a harness and
not a test (it asserts nothing; `npm test` never runs it). It prints the song run (`runSongSim` over the 121-world grid,
the opener and one whole setlist a world, at 20, 25, 40, 48, 60, 71, 72, 79, 80, 120, 159, 160 and 200 BPM, tallied by
`tallySongRun` and printed by `formatSongReport`; the spec's worked table, `WORKED_CHORDS`, which counted SONG_FORM's
drafted progressions, was removed at roadmap 102's Gate R2, the walks having replaced them), then the catalogue's rows (roadmap
101, tallied by `tallyCatalogueRun` and printed by `formatCatalogueReport`): the roll, the song lengths by shape and by ending, the endings
in seconds (a thinning fade's stages and the time between its leaves; how long a master fade's robots are at work
before the first is recalled), and the break with the songs' first bars after it, thin and empty. Then the loop sim on
the song step at 20, 110 and 200 BPM, the specs' measured criteria, met or missed, and the lines the catalogue's Q2
(the break under 72 BPM) and Q5 (endings rolled or dealt) were read against.

`npm run sketch:busy` runs [`scripts/sketch/howBusy.harness.ts`](../scripts/sketch/howBusy.harness.ts) (roadmap 100),
a harness too. It prints the busy run: the song sim over the same grid at 25, 60, 100 and 160 BPM, tallied by
`tallyBusyRun` and printed by `formatBusyReport` under Classic (the song maps, the two choruses, where a song peaks,
who is out, joins and leaves partway, how thin it is, notes a bar by bracket, a join's thinning, by seat or own, and
the phone's admission at a cap of 4 and 8, in which the tune's singer and the other singers out are admitted before
the group in front, so "bars the tune's singer waits" is 0 and a robot of the group in front waits more; and, since
roadmap 103's `room` slice, the last chorus fuller than the first worked out twice, with the room rule (`partsOn`) and
without it (`partsAt`) in a column of its own, and a last table of the group in front's mean fullness on the sung bars
and on the band's, each with its count of bars, so a fall the rule makes is on the page), then the maps and how thin it
is under each of the thirteen themes, the
spec's measured criteria met or missed, and the cost of `entriesForStep` a step. The robots play their Classic
melodies under every theme, so the notes are printed under Classic alone. An ending chorus is read apart (roadmap
101): it is never a song's last chorus, never the place a song peaks, and its leaves are not leaves partway, but who
is out on its bars, how thin and the notes read it as any section. The run counts the endings it read by kind.

`npm run sketch:chords` runs [`scripts/sketch/chordGrammar.harness.ts`](../scripts/sketch/chordGrammar.harness.ts)
(roadmap 102), a harness too: the chord sweep, the read of a world's chords on paper before the listen. It sweeps the
three preset worlds (Kryndara `12:68`, Vessport Null `-84:131`, Halcyon Drift `143:-57`) and the first hundred worlds
of the 121-world grid, each its opener and one whole setlist, under Classic's bands at `SWEEP_BPM` (100: a hold of 2),
each section at its own dial and band. It is far too long for a terminal, so it writes
`scripts/sketch/out/chord-sweep.md` (the folder is ignored by git) and prints the tallies.
[`chordSweep.ts`](../src/systems/chordSweep.ts) builds it from `songOf` alone (its checks in `chordSweepChecks.ts`, its
tallies in `chordSweepTallies.ts`, the text in `chordSweepReport.ts`). The file has, a world at a time:

```
song 0 · opener · ending outro
  intro in D · bVII V IV I · 2 passes · dial 52 mid
    0  bVII   C        C G E E D D E B          bass · fifth · third · third · ninth · ninth · third · passing tone  I → bVII  1 colour (admits 1 or 2) · distance 2 (admits up to 2)
    …
  ↳ chorusIntro in D · V Isus · needed (no move D → D)
    0  V      A        A E F# B C# A E F#       bass · fifth · sixth · ninth · third · root · fifth · sixth  I → V  2 colours (admits 2) · distance 1 (admits up to 3)
    1  Isus   Dsus     A D G E B A E B          fifth · root · fourth · ninth · sixth · fifth · ninth · sixth  V → Isus  2 colours (admits 2) · distance 0 (admits up to 3)
  chorus in D · I bVII I bVII · 3 passes · dial 72 high · key kept
    …
```

(Kryndara's opener, `12:68`, at Task 40, the `bV7` strike.)

A line a song (its shape and ending); a line a section (its label, its passes, `doubled` or its ending, a variant
intro or outro, its dial and band, its key move from the section before and how far round the circle of fifths, and
`fallback` or `unended` where marked); for a connector, its label (both keys where it switched) and why it was
written, naming the leaving chord and the arriving one; a line a chord (its place, its role, its name, its eight
notes, the reason on each slot, read off its note against its role's recipe, `passing tone` on a back slot's passing
tone, the move it came from, its colours and its role's distance, each beside what its section admits). Then **the
checks** that failed, fifteen, by world, song, section and chord:

- **The row:** eight names, each a letter with one kind of accidental and the row one kind throughout (`eight`,
  `spelling`), of four or five distinct chord tones (`distinct`); every chord-tone slot in its chord's scale and one
  of its recipe's tones (`scale`, `tone`), a passing tone left out of these three; the chord's name its role's root
  in its key, wherever its slot order lays it, and its role's quality's ending (`name`).
- **The walk:** every move in the table (`move`; a connector's first chord read from the chord it leaves); a section of
  more than one pass cycles (`cycle`); every join direct or connected (`join`); a key move within its band and sharing
  a chord (`key`); no chord following itself (`repeat`).
- **The dial** (Task 37): every role within the distance its section admits (`distance`: its walk's band, a copy's
  source's, a connector's arriving section's); its colours its band's, and its chords holding that many chord tones
  (`colours`). Its `ladder` and `bridge` checks went with the bridge column (Tasks 38d and 38e).
- **The back slots** (Tasks 38a and 38b): no note twice in slots 5 to 7, and no slot picked off the colours while a
  colour the chord plays is left out (`back`); every passing tone on the scale its chord passes on, none of the
  chord's own tones or its taken-out note, at most one rubbing, and none left out for a root, fifth or third once the
  colours are in (`passing`).

Then **the marks** (every fallback walk and unended outro), and **the tallies**: the counts (connectors by kind, key
changes, worlds with no key change, fallbacks, unended outros, sections by band, chords by slot
order, back slots kept, passing tones by quality); by section type the songs that play it, its labels and the most
shared label's share against the spec's 5 % line, and its roles picked, most first, against the 40 % line; and each
shape's songs in bars, least, median and most. How to read it and strike a reason is on
[the sheet](reference/CHORD_GRAMMAR_SHEET.md#reading-the-sweep).

`npm run sketch:tunes` runs [`scripts/sketch/tunes.harness.ts`](../scripts/sketch/tunes.harness.ts) (roadmap 103), a
harness too: **the tune sweep**, the read of the tunes on paper before anything is heard (Gate T). It sweeps the same
103 worlds, each its opener and one whole setlist, under Classic's bands; a tune is on slots, so it reads every
section at a hold of 1, 2 and 4 in place of a tempo.
[`tuneSweep.ts`](../src/systems/tuneSweep.ts) builds it from `songOf`, `songTunes` and `sectionTune` (its rows and its
eleven checks), and [`tuneSweepReport.ts`](../src/systems/tuneSweepReport.ts) its tallies and its text. It writes
`scripts/sketch/out/tune-sweep.md` (the folder is ignored by git) and prints the tallies, in about 4 seconds; the
cost tables after it take longer. The page opens with Gate T's three links, then a world at a time: for each song's
verse, chorus and bridge its written progression, its family and forms, and each idea chord by chord (its notes on
eight positions of two slots, a contour, its lowest, highest and peak notes and its two landings); for each section
what it sings, a letter a pass. With each world's roster handed in (the harness
builds it from the world's coordinates), a song's row gains its **casting** and a section's line who sings it: a `casting
two (drawn three) · added part harmony` line above the song's sections (the casting as sung and, where the roster
allowed less, as drawn; `nobody` where no freelancer is cast), and `sung by chorus · main out` on a section's line (its
cast, `the lead` where nobody is cast, and each other singer `laySingers` lays). The tallies gain the castings drawn
beside `SINGER_CASTING_ODDS`, as sung (a `three` drawn over two freelancers is sung as `two`), and the added parts
drawn beside `SINGER_JOIN_ODDS`; and, laying each song on its roster at the chord sweep's tempo (`SWEEP_BPM`, 100), a
chorus's line names its **fuller passes** and the part its song adds on them (`fuller passes 2, 3 of 3 · harmony`) and
the tallies count the choruses that have one; a sweep with no roster prints none of it. Then **the checks**, each failure by world,
song and place: on paper `scale`, `grid`, `window`, `step`, `shape`, `peak`, `landing`, `breath` and `alike`; read on
each section's chords at a hold of 1, 2 and 4, `slot` and `bars`. Then **the tallies** (the families, the forms by
passes, the cells, the kinds, B own or swap, the moves by size, the spans, notes a chord, the redraws, the flat and
`low` ideas kept, the reserved slots, `unsung`). How to read it and strike a
cell, a form, a number or a rule is on [the tune sheet](reference/TUNE_SHEET.md#reading-the-sweep). The harness also
times the tunes (`songTunes` cold, a measure's sung bars, a step of `entriesForStep` with them and without); its
numbers are in [the plan's Results](tasks/THE_SINGER.md#gate-t).

**The tune's numbers** (roadmap 104's run on `0a2619df`, [the tune sheet](reference/TUNE_SHEET.md#reading-the-sweep),
for Gate W): 103 worlds, 458 songs, 1,035 tunes, 2,070 ideas, one flat idea kept and 55 of 624 own-figure Bs kept `low`. The sweep's `## Checks` is not `None.`:
1,862 faults (`step` 1,266, `shape` 409, `peak` 187) in 338 tunes, in five classes none yet struck or ruled; they are
Gate W's ([the plan's Results](tasks/THE_PITCH_WALK.md), "Task 29"). The tunes are written once a song and read once a
measure; the cost rows are in the same Results.

Always on in `npm test`:
- `lifecycleSim.test.ts`, a grid pass at 60 and at 120 BPM: every bar of a section has a group out on it and somebody
  out, and nobody is out in a gap; and the loop sim's rows on the form (nobody `'offstage'` while visible at 20,
  110 and 200 BPM).
- `sectionGroups.worlds.test.ts`, every section of the opener and one setlist of the 121 worlds at 25, 60, 100 and
  160 BPM: every bar has its group in front out, first; every rating is whole, 0 to 100; no group behind is out under
  its join rating but in a dip, the lead of an end or a borrower; no spell with an edge partway is under the least or
  inside the lead of an end; no world lays more groups than its song has, and no robot is in two; every fullness is 0
  to 100, none more than double another off a fade, and a group's robots share it. The endings again (roadmap 101), as
  the worlds roll them and with every song pinned `end:thin`, then `end:fade`: each kind laid; in every ending chorus
  the group in front out to its last bar and every spell ending on a chord change, a master fade's on its last bar;
  no robot coming out for an ending; and on every bar of a master fade and the break after it, a share from 0 to 1
  that never rises.

**The song form's numbers** (roadmap 97's plan's Results, 2026-12-03, after Gate A's move; the players run again on
roadmap 100's groups, [its plan's Results](tasks/HOW_BUSY.md#results)). The song lengths and the thin first bars here
are from before the catalogue; its own numbers follow.

- **Song lengths:** from 40 BPM up, 100 % of songs run 2 to 7 minutes at 60, 79, 120, 159 and 200 BPM, and 91.3 % at
  40, 80 and 160 (only the longest Two verses run over, to 7:48). Under 40 BPM songs run long: 2.0 % fit at 25, none
  at 20.
- **The opener reaches its chorus** in 18 to 36 seconds from 40 BPM up, 58 at 25 BPM, 72 at the slider's 20.
- **The players,** with the groups behind out: the first chorus has more robots out than the verse in most songs (427
  larger, 76 equal, 37 smaller of 540 at 60 BPM). More than 4 robots are out on about 82 % of bars, more than 8 on
  about 55 %, never more than 12.
- **Every robot is out** in every setlist; freelancers are out a median 65 to 67 % of a setlist's bars.
- **Thin first bars** (a one-bar gap, a first-out robot not yet `Active`) only at 20 and 25 BPM (345 and 223 of 540).
- **The loop sim** on the form: 0 late members, 0 turn-backs and 0 robots charging while visible at 20, 110 and 200
  BPM; door waits a median 17.0 to 18.8 s. (History, here and in the two loop sim lines below: the loop before roadmap
  107, whose robots swam home to a charging station while they still played. The stations are gone, and today's rows
  are in [its plan's Results](tasks/ROBOTS_OUT_OF_SIGHT.md#results).)

**How busy's numbers** (roadmap 100's Gate A, the busy run under Classic, 2026-12-04):

- **The last chorus is higher** than the first in 81.2 % of the 399 songs with two choruses (the bar was 70 %).
- **Where a song peaks:** 5 to 7 places in each shape hold a song's highest rating (the bar was 3). In three shapes it
  is most often the last chorus; in back-to-verse, the outro (65 of 141).
- **Notes a bar** at the median rise bracket to bracket: 22, 43, 68, 90 and 107.
- **As written:** 71 to 73 % of group-bars are at a fullness of 25 or over; a group on a song's first bar is at 21 to
  23 at the median, so it plays thinned. Under four themes (float, trench, floe, openWater) about half, with one to
  three songs of 540 never at it.
- **Joins partway are rare:** none in a song at the median, at most 4 at 25 BPM. A join in at full drops the groups
  already out about 9 to 10 points; a fade spreads the fall.
- **By seat or own:** about half the spells of a company behind play their own melodies.
- **The phone:** at a cap of 4 a song puts out 6 robots at the median for the group in front; at a cap of 8, 1.
- **The cost:** about 19 µs a step for `entriesForStep` on a rating that moves every bar, 9 µs held, 0.025 % of a
  step at 200 BPM. No bar was set.

**The catalogue's numbers** (roadmap 101's Gate A, the song run at 13 tempos, 2026-12-06,
[its plan's Results](tasks/THE_CATALOGUE.md#gate-a)):

- **The deal** (gone with roadmap 102): no setlist song took a progression an earlier song had while one of its type
  was still unplayed, and no song played one progression as two of verse, chorus and bridge.
- **The roll,** of the 419 setlist songs: 70.2 % end on their outro, 16.0 % thin, 13.8 % fade; 12.2 % double their
  last chorus. 57.0 % of worlds play no master fade in their opener and one setlist.
- **Song lengths:** the plain songs run exactly as before. With the endings and the doubled chorus, 130 of 540 songs
  run over 7 minutes at 40, 80 and 160 BPM (75.9 % inside 2 to 7; about 47 before), the longest 9:12; 6 at 200 BPM.
  Crawford kept them at Gate A.
- **The endings:** a thinning fade leaves in four stages at the median, 12 → 8 → 4 → 3 robots, the leaves 12 to 96 s
  apart; a master fade runs 36 to 144 s, and its robots are at work for its first 9 to 108 s before the recall.
- **The break:** 0 thin and 0 empty first bars of 540 after it at every one of the 13 tempos (345 and 223 thin at 20
  and 25 BPM before).
- **The loop sim:** 0 late members and 0 turn-backs at 20, 110 and 200 BPM.

**The chord grammar's numbers** (roadmap 102's Gate R2, the walk slice on the stepping stone, 2026-12-07, rerun
2026-12-08 on his strikes, [its plan's Results](tasks/CHORD_GRAMMAR.md#gate-r2)); the song lengths above are the
catalogue's, and these replace them where they differ:

- **The sweep,** 103 worlds and 458 songs: 0 checks failed, no fallback and no unended outro. 1.85 connectors a song
  (739 needed, 110 breaths, none lifted or borrowed); 0.43 key changes a song, and 15 of 103 worlds with none. No
  section type's most shared label is over the 5 % line (the most, a chorusIntro at 2.2 %; every type was over it on
  the twelve progressions), and no role over 40 % of its type's picks (the most, 22.0 %).
- **Song lengths** grew with a verse or chorus of 4 to 8 chords and came part way back at 4 to 6 (Gate R2). Over 7
  minutes, 190 of 540 songs at 40, 80 and 160 BPM (298 at 4 to 8; the catalogue's 130), 49 at 48 (131), 2 at 60 and
  120 (18), 35 at 200 (108). The opener reaches its chorus in up to 84 s at 40, 80 and 160 BPM (108), 70 s at 48 (90)
  and 56 s at 60 and 120 (72), against the 70 s the catalogue met at every tempo.
- **The always-on lines** hold: every bar of a section has somebody out, nobody is out in a break, and every bar of a
  connector has its neighbour's players. 0 late members and 0 turn-backs at 20, 110 and 200 BPM.
- **The cost** (measured on 2026-12-07): `songOf` for a world's opener and setlist about 0.8 ms from a cold memo
  (about 24 times the deal's, once a world), the chord a step reads about 0.8 µs (about 3 times `chordRowAt`'s).

**The dial's numbers** (roadmap 102's Gate R4, the dial slice, 2026-12-09, rerun at Tasks 38a to 38e and at Task 40,
the `bV7` strike, [its plan's Results](tasks/CHORD_GRAMMAR.md#gate-r4)); they replace Gate R2's sweep line above:

- **The sweep,** 103 worlds and 458 songs at Classic's bands, each section at its own: 0 of fifteen checks failed,
  no fallback and no unended outro. Sections by band: low 399, mid 1,964, high 923. 1.91 connectors a song (612
  needed, 263 breaths, none lifted or borrowed); 0.43 key changes a song, 15 of 103 worlds with none; the key kept at
  65.9 % of the joins that could move it (`KEY_KEPT_ODDS`, 2/3). No label over 5 % of its type's songs (the most,
  2.3 %) and no role over 40 % of its type's picks (the most, `I` in the verseIntro at 24.0 %). The other twelve
  themes' bands swept with 0 checks failed.
- **The voicings:** of 13,459 chords, 7,072 in the recipe's slot order, 1,174 with the
  root and fifth swapped, 4,439 with the upper slots reordered, 774 both. Of the 27,908 back slots whose note the
  chord before held there is one of the new chord's own, 17,292 play it again (62.0 %). 8,923 passing tones in 8,577
  chords (63.7 %); 390 (4.4 %) outside the key's major scale, every one a borrowed chord's (`bVII`, `bVI`, `bIII`,
  `VI`).
- **The cost:** `songOf` for a world's opener and setlist about 2.1 ms (about 2.6 times the recipe slice's), the chord
  a step reads about 1.5 µs a world at a time (about 2 times); the back slots added about 15 % on a world's songs and
  13 % on a step in Task 20's loop. No bar: reported.
- **In the browser** (looked at, not listened to, on Task 37's code): every chord line of Kryndara's song 0 and song
  1's start found on the sweep's page; the pins and the hold edge play as the sweep says; a theme change reaches
  the playing section's chords at once ([The step](#the-step)). The listen is Gate L's.

**Roadmap 101's gates.** Gate A (the numbers) and Gate B (his listen on the three preset worlds, each ending and the
doubled chorus pinned) both passed on 2026-12-06 with nothing moved: "Keep them all", "everything sounds good for
now". Left as they are, from the browser runs ([Task 29](tasks/THE_CATALOGUE.md#task-29)): the last group of a
thinning fade sounded a few notes on the break's first bar at full level after a tempo drag (heard before
roadmap 107, when a robot sounded until it reached home; a docked robot is silent now, but one still `Recalled` in the
break would play until it docks, and it has not been listened to again); and fewer notes a bar sounded after a
drag up to 160 BPM, not looked into.

**Roadmap 97's gates.** Gate A (the numbers, before anything was heard): Crawford moved the hold's thresholds to 80 and
160. Gate B (his listen on the three preset worlds, Kryndara (12, 68), Vessport Null (−84, 131) and Halcyon Drift (143,
−57), and one phone): passed, 2026-12-03, "sections sound different and songs end". One thing seen in the browser runs
is open as backlog [98](todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars): a tempo drag up can
leave an outro with nobody out for two bars, because a robot recalled on the old forecast keeps its moves.

**Roadmap 100's gates.** Gate A and Gate B both passed on 2026-12-05 with nothing moved ("all sounds good"): every
first cut stands. Left as they are: after a leave partway the groups left rise about 10 points on one bar, with no
fade; and a borrower laid fresh after a tempo drag can call a group back out for it.

## Adding a row

Each change below moves what seeded worlds play: a shuffle or an even pick reads the length of the list it works
from, and a walk reads every list it steps through, so a new row or a struck move changes other worlds' draws, and the
sims' numbers move. Run `npx vitest run src/data/chordRoles.test.ts src/engine/chordWalk.test.ts
src/data/songTables.test.ts src/engine/songForm.test.ts src/engine/songMap.test.ts src/engine/sectionGroups.test.ts
src/engine/sectionGroups.worlds.test.ts src/systems/lifecycleSim.test.ts`, then `npm run sketch:chords`,
`npm run sketch:songs` and `npm run sketch:busy`, and read the sweep, the song lengths, the players and the busy run
against the numbers above. The specs ask Crawford first for a cast row that names more than one group (SONG_FORM spec
§3, "Ask first"), any fixed rule on a map, or a change to the brackets, the two allowances or the limit of double
(HOW_BUSY spec §3).

### A role or a move

The progressions table (`PROGRESSIONS`, roadmap 97 and 101) is gone: a section's chords are walked from the roles
table, so a new chord sound is a role or a move, written into `ROLES` in
[`src/data/chordRoles.ts`](../src/data/chordRoles.ts). Crawford strikes reasons, not notes: a move off a role's list,
a role's tag, a distance, an ends mark; each strike is an edit to one field of one row or to one constant, and
[the sheet](reference/CHORD_GRAMMAR_SHEET.md#striking) lists which. Then the sweep is run again.

- **A move** is a name added to (or struck from) the leaving role's `next`. Written as where it lands (`I → bIII`),
  never as a distance, so a walk can never arrive off the table. Hear it first with the pin: a typed move the table
  lacks is played, with a warning ([The pin](#the-pin)).
- **A role** is a row: its `name` in roman numerals (relative to the key, never a letter: CLAUDE.md's Melody Logic),
  its `degree` (semitones above the tonic), its `quality` (`major`, `major7`, `minor7`, `dominant7`, `dominant7b9`,
  `sus`), its
  `distance` from home (0 to 3; the band caps it), its `sections` (where a walk may pick it), its `next` and whether a
  song may `ends` on it. At least one other role must list it in its `next`, or nothing reaches it. The recipe for
  its quality voices it in every key; a quality the recipe lacks is asked first
  ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#adding-a-quality)).
- `chordRoles.test.ts` holds the table's own rules: every name in a `next` list is a role, no
  role is its own next, every role is reachable from every other within three moves (so a connector search can always
  finish), a low-band walk can start and move in every drawn type, five roles end a song (`I` among them), no two
  roles share a degree and quality, every role is tagged for a drawn type at a distance of 0 to 3. A strike that
  breaks one is put back to him.
- **A band edge or a band's number** is one constant: `DIAL_BANDS` (where low, mid and high meet),
  `DISTANCE_BY_BAND`, `COLOURS_BY_BAND`, `KEY_STEPS_BY_BAND`, `KEY_KEPT_ODDS`, `BREATH_ODDS_BY_BAND`; the voicings'
  odds are `SLOT_ORDER_ODDS` and `BACK_KEPT_ODDS`
  ([the sheet](reference/CHORD_GRAMMAR_SHEET.md#striking) names each).

**The small types' rows.** The four small types keep their rows in `CAST_ROWS` as borrowers (an intro type the next,
an outro type the one before), which is how a connector has players; they have no row in `MAP_ROWS`, and no shape
plays them (`songTables.test.ts` holds both).

### A shape

Add an entry to `SHAPES` (the setlist shuffles it; `OPENER` is the one shape every world starts on):

```typescript
{ id: 'chorus-first', sections: ['chorus', 'verse', 'chorus', 'outro'] },
```

- Its types are drawn types alone (`intro`, `verse`, `chorus`, `bridge`, `outro`), each with a cast row of its own and
  a map row; never a small type, which the joins lay. `songTables.test.ts` checks it.
- The song ends when the shape runs out; the break follows. Under a fade ending the shape's last section is the one
  the ending chorus replaces, so a shape should end on its outro and hold a chorus.
- Its length in seconds is its holds (each section's holds in a pass × passes, which is its chords × passes while
  every chord is one hold, and a connector's 2 to 4 at the joins that lay one) × the hold's seconds. Work it out at 3
  and 6 seconds a hold (its fast and slow ends) against "2 to 7 minutes, roughly".
- The setlist holds 3 or 4 songs, so with more than four shapes a world hears only some of them. The shuffle reads the
  list's length, so every world's order changes.
- `songTables.test.ts` pins `SHAPES` at three; that case changes with the row.

### A cast row

`CAST_ROWS` has exactly one row per section type, so a cast row is changed, not added. Give a type its own players
with `{ out: ['verse'] }` (any of `'verse'`, `'chorus'`, `'bridge'`, `'elsewhere'`), or a neighbour's with
`{ borrows: 'next' }` or `{ borrows: 'before' }`. Who is in each group is `castGroups`'s table above, not a row of
`CAST_ROWS`. A row of two groups lists both groups' robots, the first group's first; none does yet, and the spec asks
Crawford first. A short section given players of its own brings robots out for less than their trip home (16 to 22
seconds); the run's turn seconds show it, and a connector is that short. A section type that gains players of its own
should gain a row in `MAP_ROWS` too, or its map joins its neighbours' as a connector's does.

### A map row

`MAP_ROWS` has a row for each section type that draws its own map (`intro`, `verse`, `chorus`, `bridge`, `outro`);
a type with none is a small type, a connector's. Change a row's `lean` (how far its centre sits over or under the song map) or
its `tilt` band (least then most: how far its last point sits above its first). The leans are centred over each song,
so a lean moves a type against the song's other sections, not the song as a whole. The busy run's peaks and choruses
tables show it.

### A theme's song bands

Each theme's column in `src/data/bands/themes.ts` may name the three song keys: `'song.direction'` (weights for
climb, level and fall), `'song.low'` and `'song.high'` (ranges of ratings). A key a theme does not name is Classic's:
Anchor names only the two ends, so it climbs as Classic does. Keep the low band under the high band, or a climb can
fall. The busy run prints each theme's maps and how thin it is.

### A new section type

A tenth type is not a row but a change to the form: add it to `SectionType` (`src/types/song.ts`); give it a row in
`CAST_ROWS`; a drawn type needs a row in `MAP_ROWS`, a place in `DrawnType` and roles tagged for it (`ROLES`'s
`sections`) and a walk in `walksFor`, and a connector type a place in `connectorTypeOf` and `CONNECTOR_TYPES`; give
it a case in `passChoices` (TypeScript fails the build until it has one); and add it to `SECTION_TYPES` in
`songForm.ts` (the types the pin reads), to `SECTION_ORDER` in `lifecycleSim.ts` (the report's order) and to the list
in `songTables.test.ts`.

## Testing

- `src/data/songTables.test.ts`: the tables are whole (above).
- `src/data/chordRoles.test.ts`: the roles table's own rules (above). `src/engine/chordWalk.test.ts`: a shared chord,
  the circle of fifths, a key move, a walk (its pool, its cycle, the redraw and the fallback), the written form and
  its label, a connector (direct, needed, switched, lifted, borrowed), a breath, a connector's type, and a built chord
  and a written progression through JSON.
- `src/engine/harmonySystem.test.ts`: the recipe on every role in every key at one and two colours (`voiceChord`,
  `spellChord`, `chordScale`, `chordTones`), the slot order, the back slots kept and picked with their passing tones,
  the pitch step and the ladder with and without the chord-tone mark ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md#testing)).
- `src/utils/debugParams.test.ts`: the pin parsed, and read at boot on the dev server alone; the `sing` part read as
  typed, never a part the world opens on, and dropped with an empty side, bare or twice (roadmap 103).
- `src/engine/songForm.test.ts`: the hold at the edges, the passes and bars, the setlist (the same whichever is asked
  first, every shape before a repeat, no two alike, the opener never a slot), the walks (their keys, their streams,
  verse, chorus and bridge differing, the intro's and outro's variants and their own walks) and the joins, a pinned
  song (a written progression, a forced connector, a move the table lacks) and the section a pinned world opens on,
  the cast for every roster row and the
  rosters it does not name, the turn, the borrowers, the step (the same object inside a section, the gap, the next
  song, a jump), a tempo change, a company edit or a theme change inside a section, the gap's bars, the forecast, and
  the chord; a song's place and groups, a laid section's map, take and groups, a spell, a run and an entrance. Roadmap
  101's: the break's bars (`gapBars`) and an ending's passes (`endingPasses`); a song's ending (the odds over 3,000
  keys, the opener plain, the same each time round, the sections before it untouched); the ending chorus laid (its
  map, the maps before it, the faded break, JSON); the doubled chorus (the odds, the songs that never double, twice
  the bars); and the pin's `end:` and `double` (every song, both together, where a world opens, an unknown ending).
  Roadmap 102's dial slice: `dialOf` and `bandOf`, every section's dial and band, `chordAt` and the lay reading the
  env's bands, the bands applied (the walk's reach, the colours, the key move, the breath), the slot order and the
  back slots led round a section's cycle. Roadmap 103's: `pinFaults` naming a `sing` that is no robot's number, and
  `sing:4` alone moving nothing of the song or the sections laid. `songForm.forced.test.ts`: a bridge drawn again until it differs, and a borrowed connector;
  `songForm.pinMemo.test.ts`: a pinned song worked out once a place and pin.
- `src/engine/songMap.test.ts`: the song map (the same whichever song is asked first, the point odds, a climb, a fall
  and a level song, the bends, a song that comes round again, another theme's bands), each section's draws, the
  section maps (the third point, the centring, the tilts, a run of sections with no map row) and the rating on a bar.
- `src/engine/sectionGroups.test.ts`: the table as arithmetic at every bracket, seconds to bars, a type's roll, the
  spells (the edges, the least, a dip), a spell's two rolls, who is out, a borrower's groups, a robot's part, and the
  robots on their own melodies and in front; an ending's groups (`endingGroups`: thinning and fading, a group that
  left partway, `partsAt` on a thinning ending) and the song's share on a bar (`songShareOn`: the curve, its ends, the
  faded break). `sectionGroups.worlds.test.ts`: the worlds sweep and its endings (above).
- `src/systems/robotSystems.test.ts`: the moves table row by row on spells, one bar line at a boundary, a join and a
  leave partway, the ending and the gap, a company changed inside the lead, a tempo jump, the gauge, the tick writing
  `Locale.song` only when it changes and laying it in the installed theme, and the prove-it (the live tick against one
  `replayLifecycle`, through two boundaries, an ending and a gap); and the endings and the break through the step (a
  thinning fade's groups recalled and docked in turn, nobody out in the break, a master fade's fleet recalled the lead
  before the song's last bar) with a prove-it through an ending.
- `src/systems/spawnSystem.songStart.test.ts`: the start on the opener, the groups matching the store; a pinned
  start, and the pin's faults warned once.
- `src/engine/AudioEngine.test.ts`: a note pitched from the section's chord, the first step of a new section, a note
  played at its group's fullness, and a pinned world's chord and the section laid ahead.
- `src/utils/sessionDiff.test.ts`: a pinned world's save is the unpinned world's.
- `src/systems/workLoop.integration.test.ts`: the real tick into the real work loop and stage cues, at 60 and 200
  BPM: a boundary and an ending on one bar line, a join and a leave partway.
- `src/systems/lifecycleSim.test.ts`: the always-on rows (above), and the run's rows on hand-built traces.
  `src/systems/busyRun.test.ts`: the busy run's rows on two hand-laid worlds, and an ending chorus read apart.
  `src/systems/catalogueRun.test.ts`: the catalogue's rows on hand-built traces (the roll, the lengths, the endings in
  seconds, the break). `src/systems/chordSweep.test.ts`: the sweep's lines, checks, marks and tallies on hand-built
  songs; `src/engine/songForm.fallback.test.ts`: a fallback walk marked through to the sweep.
  `src/systems/tuneSweep.test.ts` (roadmap 103): the tune sweep's rows, each of its eleven checks on a hand-made fault,
  its tallies and its report; over the 121 grid worlds, the checks that fail (`step` and `window`, only in B, as found)
and the read ones that fail nowhere. The tune maker's and the singers' own tests
  are listed in [MELODY_SYSTEM.md](MELODY_SYSTEM.md#testing-notes). Since roadmap 102 the
  `lifecycleSim.test.ts` grid pass also holds that every bar of a connector has its neighbour's players out.
- `src/components/debug/hudLines.test.ts`: the `?debug` song line (its tails and its pin marks), the chord line, the
  busy line (and its `room` mark on a sung bar, on no other group and no other bar) and the sings line (its three
  shapes, the pass's own letter).
- The song's share on the bus is tested in `AudioEngine.floor.test.ts` and `busLifts.test.ts`
  ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#the-songs-share-the-master-fade-roadmap-101)).
