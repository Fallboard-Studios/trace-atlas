# Phase Spec: How Busy — a song's intensity map sets who is out and how developed they play

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/songMap.test.ts src/engine/sectionGroups.test.ts src/engine/songForm.test.ts src/engine/melodyDevelopment.test.ts src/engine/companySeats.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts src/systems/robotSystems.test.ts src/systems/lifecycleSim.test.ts src/data/bands/resolveBands.test.ts src/utils/sessionDiff.test.ts src/utils/worldDiffCodec.test.ts src/components/debug/hudLines.test.ts`
> - The busy run (§5.3): `npm run sketch:busy` (a harness, as `sketch:songs` and `sketch:leads` are; the plan adds it)
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev` (for a phone: `npx vite --host`)

**Status:** spec written 2026-12-04 from the confirmed intent [docs/intent/how-busy.md](../intent/how-busy.md)
(`interview-me`, 2026-12-04: ten questions and the restate). Roadmap
[100](../todo/roadmap.md#100-how-busy-a-songs-intensity-map-sets-who-is-out-and-how-developed-they-play), Stage 3 of
[plan.md](../todo/plan.md), step 3 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order).
**Crawford answered §7.4's eight questions on 2026-12-04:** one branch; join ratings; the level behind as his Volume
at three quarters (not the default); the fade as written; the group in front admitted first on a low Robot Load (not
the default); all thirteen theme rows; "as written" moved from 50 to 25 (his number); the three CLAUDE.md lines.
§7.1's ten were put to him in plain terms with them and he struck none. The plan is
[docs/tasks/HOW_BUSY.md](../tasks/HOW_BUSY.md). §7.2 lists what this spec filled in on its own and §7.3 holds every
first-cut number in one place. **Built 2026-12-04 to 2026-12-05** on `feature/how-busy`. Gates A and B passed with
nothing moved. [§8, "As built"](#8-as-built) records the gates, the cost, every departure and what was left as it
is, and §8.7 the five-axis review, his answer to its one question and its follow-ups. **Merged as PR #679
(2026-12-05)**, and roadmap 100 archived the same day (the plan's Task 46).

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-04 on `docs/how-busy-intent`, which
sits on `main` at d8a9940b with roadmap 99 merged and archived (PRs #676, #677). Numbers marked **(measured)** are the
song form's Gate A run or the launch-scope notes of 2026-12-02. **No number new to this spec is measured yet:** every
rule in §1.3 to §1.10 is a first cut, and §5.3's run measures them before anything is heard (Gate A).

**The words** are the intent's: the **song map**, a **section map**, the **rating**, a **bracket**, **fullness**.
This spec adds four, each plain:

- **The group in front** is the section's own group, the one its type casts today. **A group behind** is any other
  group that is out with it.
- **A join rating** is the rating at which one group behind comes out.
- **A spell** is the bars one group is out for inside one section. (The sims' "stint" is one robot's landing to its
  recall, and can run through several spells.)

---

## 0. Scope check

Four pieces, built in order and judged together at one listen.

| Module id | What it is | Depends on |
|---|---|---|
| `song-maps` | The song map and the section maps, rolled from the world's key and the theme's three new bands; the rating on a bar | — |
| `groups-out` | Who is out bar by bar: a laid section's groups and their spells, and the lifecycle's two moves read from them | `song-maps` |
| `fullness` | Each group's fullness on a bar, and what the engine does with it: the notes, who sings, the level behind, the fade in, the group in front admitted first on a low Robot Load (Q5), the `?debug` line | `groups-out` |
| `journey-removal` | The Journey control and the journeys' walks taken out; an old save or link still loads | `fullness` (the engine must no longer read a journey) |

Build order: `song-maps` → `groups-out` → `fullness` → `journey-removal`, on **one branch** (§6; Q1). The first two
are pure and are what Gate A's numbers read. Nothing here is heard as intended until the third is wired, and the
fourth removes a control that only stops meaning something once the third exists, so none merges before the others.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **Development is a seeded walk that knows nothing of the song.** `barOnMeasure`
  ([melodyRegistry.ts](../../src/engine/audioEngine/melodyRegistry.ts)) reads `robotJourney(robot, worldKey, bpmTop)`
  and `journeyAt(journey.key, bounds, measure)` (`melodyJourney.ts`, removed by this phase) for a robot's
  **position** (whole changes from home), its **trip** and its **level** (−1 to 1), and hands the position to
  `developMelody` with `{ key, trip }` as the variation
  ([melodyDevelopment.ts](../../src/engine/melodyDevelopment.ts)). The walk starts at home on measure 0 and is keyed on
  the world and the robot's Journey setting (`'own'`, `'company'`, `'fleet'`).
- **The calm side is capped by Max Intensity.** `pairIntensity` scales a calm share by
  `Math.min(bounds.maxIntensity, bounds.calmLimit)`, and `journeyAt` returns position 0 and level 0 at a max intensity
  of 0. So a robot at 0 never moves, and Classic's band leaves three robots in ten there
  (`'robot.journeyMaxIntensity': { min: 1, max: 16, lit: 0.7 }`); the founder band leaves no founder there (`lit: 1`).
- **The changes** are `developMelody(home, position, options)`: below 0 that many ties (`calmer`; the floor is the
  bar's first note alone, `calmLimit(home)` = the note count less one), above 0 that many busy changes in five phases
  (splits, two thresholds, fills, octave jumps, shifts). A trip's order draws come from
  `` alea(`${key}:${trip}:order`) `` and a robot's directions from `` alea(`${seed}:development:${trip}`) ``.
- **The performance follows the level** in `stepNotes` ([AudioEngine.ts](../../src/engine/AudioEngine.ts)): on the
  busy side a note sounds up to `JOURNEY_BUSY_LENGTH_CUT` (0.4) shorter and an accent up to
  `JOURNEY_BUSY_ACCENT_GAIN` (0.5) deeper; on the calm side every note is up to `JOURNEY_CALM_VELOCITY_CUT` (0.4)
  quieter.
- **A section casts one group, whole, for all of its bars.** `layOut` ([songForm.ts](../../src/engine/songForm.ts))
  writes `LaidSection.cast` once, on the section's first bar, from `castOf(song, index, castGroups(roster,
  songIndex))`. Every row of `CAST_ROWS` names one group or borrows its neighbour's
  ([songTables.ts](../../src/data/songTables.ts)). `castGroups` hands back four lists (`chorus`, `verse`, `bridge`,
  `elsewhere`), two of which are the same robots in most worlds.
- **The lifecycle reads the cast.** `writeSongMoves` ([robotSystems.ts](../../src/systems/robotSystems.ts)) asks
  `playing.cast.includes(robot.id)`, `runEnd(sections, id)` and `entranceOf(ahead, id)`. A robot is recalled
  `recallLeadBars(bpm)` before its exit (`RECALL_LEAD_SECONDS`, 24: 6 bars at 60 BPM, 10 at 100, 20 at 200) and begins
  `Undocking` one bar before its entrance. It sounds from the bar it lands `Active` and plays all the way home; the
  station fade ramps its bus to 0 over its last half bar to one bar
  ([stationFadeSystem.ts](../../src/systems/stationFadeSystem.ts)). That is the app's only fade.
- **A song is worked out from the world's key alone.** `songOf(worldKey, songIndex)` reads no theme. `SongEnv` is
  `{ bpm, worldKey }`. Song 0 is the opener; songs 1 and on take the setlist's 3 or 4 slots in turn
  (`slots[(songIndex − 1) % slots.length]`).
- **How long sections are.** A section's bars are its chords × the hold × its passes, and one chord lasts 3 to 6
  seconds from 40 BPM up ([SONG_SYSTEM.md](../SONG_SYSTEM.md#a-sections-length-the-hold-and-the-passes)). So in
  chords and seconds: a chorus 12 to 16 chords (36 to 96 s), a verse 10 to 16 (30 to 96 s), a bridge 8 (24 to 48 s),
  an intro 6 (18 to 36 s), an outro 4 (12 to 24 s), a small section 2 (6 to 12 s).
- **Every company with members out sings by seat.** `seatsAt(roster)`
  ([companySeats.ts](../../src/engine/companySeats.ts)) seats each company's members that are out; nothing reads
  whether the company is the section's own. `useIsChair` reads the same function for the dimmed controls.
- **The bus** is `busGainTarget = robotBusGain(volume) × the Highlight dip × liftOf(robotId) × stationFadeFactor`
  (AudioEngine.ts). The two lifts (the loudness floor's and the lead's) live in
  [busLifts.ts](../../src/engine/audioEngine/busLifts.ts). Nothing dips a robot for where its group stands.
- **The Audio Load budget** admits eligible robots in the order they became eligible; a robot already sounding keeps
  its slot and a new arrival joins the back of the queue (`orderByArrival`,
  [audioBudget.ts](../../src/utils/audioBudget.ts)). The cap is 2 to 12 by the Robot Load slider.
- **Seeded worlds have two companies or three** (`INITIAL_COMPANIES_MIN` 2, `INITIAL_COMPANIES_MAX` 3), of 3 or 4
  robots each, and always at least two freelancers (`FREELANCERS_MIN`). So a seeded world has three distinct groups
  (two companies: 62 % of worlds, measured 2026-12-02) or four (three companies: 38 %). No seeded world has no
  company.
- **Journey's footprint.** The Journey setting is read or written in `Robot.ts`, `Company.ts`, `session.ts`,
  `localeStore.ts` (the normaliser), `robotOptionsActions.ts` (`applyJourney`), `robotOptionsConfig.ts`
  (`JOURNEY_SCHEMA`), `probe.ts` (the copy), `CompositionSections.tsx`, `RobotScreen.tsx`, `useCompanyOptions.ts`,
  `companyOptions.ts`, `spawnSystem.ts` (four writes), `sessionDiff.ts` (diff and apply) and `worldDiffCodec.ts` (the
  link's `jy`). `worldKeyOf`, which the engine, the lifecycle tick, spawn, `regenerateMelody.ts` and the dev overlay
  read, lives in `melodyJourney.ts`. The walk's six constants are read by that file alone.

### 1.2 The shape of it

```
the world's key, the theme's three bands ──▶ the song map: 2 to 4 ratings along the song        (worked out)
                                                └─ a section map: 2 or 3 ratings that loosely follow it
                                                       │
       the section, laid out on its first bar:  its map, its groups and each group's spell     (remembered)
                                                       │
                              the rating on a bar ─────┤
                                                       ▼
                    who is out on the bar          each group's fullness on the bar
                 (the lifecycle writes each     (the engine: the notes, who sings by seat,
                  robot's two moves from          the level behind, the fade in)
                  its group's spell)
```

Two kinds of fact, as the song form has today:

- **Worked out, never stored:** the song map and each section map, from the world's key, the song and the theme.
- **Laid out once and kept** on `Locale.song`, like the cast today: a section's map, its groups and their spells,
  from the tempo and the companies as they stood on its first bar. Everything read on a bar (the rating, who is out,
  each group's fullness, who is behind, the fade) is a pure function of that laid section and the measure. Nothing is
  counted as the music plays, so a jump to any measure rebuilds it.

### 1.3 The song map

- **Each song rolls one,** from its own stream (§4). It is a line of two to four **points**, each a rating from 0 to
  100, spaced evenly along the song.
- **Its direction** is a weighted pick from the theme's `'song.direction'` band: **climb**, **level** or **fall**.
  Classic: 7 to 2 to 1.
- **Its two ends.** The low end is an even draw in the theme's `'song.low'` band (Classic 20 to 40) and the high end
  in `'song.high'` (Classic 70 to 100). A climb runs low to high, a fall high to low, and a level song holds the
  midpoint of the two draws.
- **Usually two points** (`SONG_MAP_POINT_ODDS`: two 70 %, three 20 %, four 10 %). A middle point sits on the
  straight line between the ends, moved up or down by an even draw of up to `SONG_MAP_BEND` (25), kept inside 0 to
  100. So a three-point climb can fill early and hold, or stay low and fill late, and a level song can arch.
- **"Along the song" is counted in chords** (each section's chords × its passes), which the tempo does not change
  (**A1**). A section's place on the map is its share of the song's chords.
- **A song keeps its map when it comes round again** (**A2**): the stream is keyed on the song's place in the setlist
  (the opener, or its slot), not on how many songs have played, as the song's chords and lengths are.
- **Nothing is a fixed rule.** No check says a chorus never comes back thinner or that a song starts thin; both are
  what a climb usually gives.

### 1.4 The section maps and the rating

- **A section's centre** is the song map's average over the section's place, plus its type's **lean** (below), plus
  a **drift**: an even draw of up to `SECTION_DRIFT` (8) either way. So a centre is drawn within 18 of the song map.
- **Over the whole song the leans and drifts cancel** (**A3**): each song's leans and drifts are shifted by their
  average, weighted by chords, so the sections' centres average to the song map's own average. This is the stretch
  "the average follows it" is measured over.
- **A section's tilt** is how far its last point sits above its first: an even draw in its type's tilt band. The
  first point is the centre less half the tilt and the last the centre plus half, each kept inside 0 to 100.

  | Section type | Lean | Tilt (last point less first) | Reads as |
  |---|---|---|---|
  | `intro` | −10 | 0 to +20 | Starts under the song and builds in |
  | `verse` | −5 | −5 to +20 | A little under, and usually rising |
  | `chorus` | +10 | −5 to +10 | Over the song, and holding |
  | `bridge` | −5 | −20 to +20 | Either way |
  | `outro` | −10 | −25 to 0 | Winds down |

- **A long section takes a third point** in its middle: the middle of its line moved by an even draw of up to
  `SECTION_BEND` (12) either way. Long is `SECTION_LONG_CHORDS` (14) chords or more: a verse or a chorus on its
  larger pass count (15 or 16 chords), 45 seconds or more. Every other section has two points.
- **A small section draws nothing** (**A4**). Its map runs from the last point of the section before it to the first
  point of the section after it, so a pre-chorus lifts from where the verse ends to where the chorus starts. With no
  section before it, it starts on the song map's first point.
- **The rating on a bar** is read along the section's map, bar by bar: the first bar plays the first point, the last
  bar the last, a third point falls halfway, and the bars between are on the straight lines, rounded to a whole
  number (`ratingAt(section, measure)`).
- **In a gap there is no rating.** Nobody is cast.

### 1.5 Who is out: groups, join ratings and spells

- **The groups of a song** are the distinct lists `castGroups(roster, songIndex)` hands out (**A5**): four in a world
  with three companies and freelancers, three in a world with two companies, three in a world with one company or
  none (the cast's own dealing, which Crawford kept: "we don't need to change it"). Nothing is invented to make a
  fourth.
- **The group in front** is the one the section's type casts today, and it is out for the whole section. So every
  rule the song form has about never being silent inside a song still holds.
- **The other groups come out in a rolled order,** one order for each section type in a song (**A6**): every chorus
  of a song brings the same group out first, so a chorus that returns fuller is the earlier chorus with a group
  added.
- **Each group behind has a join rating** (**A7**), drawn once for the section type in the song, inside its bracket:
  the first to come out between 34 and 50, the second between 51 and 66, the third between 67 and 75. A group is
  **wanted** on every bar whose rating is at or over its join rating. This is what picks the count inside "up to":
  low in a bracket fewer groups are out, and by the bracket's top the next one is.
- **One spell a section.** A group's spell runs from the first bar it is wanted on to the last. If the rating dips
  under its join rating in between, it plays through the dip.
- **A spell is squared to the section's ends.** A spell that would start within the recall lead of the section's
  first bar (`SPELL_EDGE_SECONDS`, 24, in bars at the tempo on that bar) starts on it. One that would end within the
  lead of the last bar ends on it. So nobody is sent home seconds before everyone changes anyway, and a group that
  has just gone home is not called straight back.
- **A short spell is dropped.** A spell that starts or ends partway and is shorter than `SPELL_MIN_SECONDS` (36, in
  bars) is not played: the group stays home for the section. A spell that covers the whole section is never dropped,
  as a cast is not today.
- **So a group joins or leaves partway only in a section of a minute or more** (the lead, then the least spell). In
  a shorter section a group behind is out for all of it or none of it.
- **A group leaves partway** when its spell ends before the section does (the intent's assumption, §7.1). It is
  recalled the lead before its last bar and plays its way home, as any robot does.
- **A small section and an outro lay no spells of their own** (**A8**). A `'before'` borrower has out the groups that
  are out on the last bar of the section before it; a `'next'` borrower the groups out on the first bar of the
  section after it; each for its whole length, with the same group in front. So nobody goes home for a two-chord
  section, and a song that ends full ends with everyone, and stops together.
- **"Up to" also covers the world.** A world with three groups has at most three out.

A chorus of 32 bars at 100 BPM (16 chords, a hold of 2, 77 seconds; the lead is 10 bars, the least spell 15), its map
44 · 60 · 70, in a world of four groups, with join ratings 41, 58 and 70:

| Group | Wanted from | What happens |
|---|---|---|
| In front | — | Out for all 32 bars |
| First behind (41) | Bar 1 (the rating is 44) | Out for all 32 bars |
| Second behind (58) | Bar 15 | Joins on bar 15, 10 bars or more in, for 18 bars (43 s): kept |
| Third behind (70) | Bar 32 | One bar: dropped |

### 1.6 Fullness: the table as arithmetic

Crawford's table, made into something that gives a number for any rating and any number of groups out. "Total" is
the groups' fullness added together.

- **One group out plays the rating,** at any rating.
- **Up to 50 the total is the rating** (his table as read back: two groups add up to it; §7.1).
- **From 50 to 75 the total may be more than the rating,** by an **allowance** that grows across each bracket
  (**A9**): none at 50, half as much again at 66 (his "up to 50 % more"), three quarters as much again at 75 (his
  "up to 75 % more"). It grows in a straight line through each bracket, as the top bracket's climb does, so no bar
  line jumps.
- **How much of the allowance is used** is one draw for the section type in the song, the **take**, from
  `TAKE_MIN` (0.5) to 1 (**A10**). This is the lower end of "adds up to as much as": between half the allowance and
  all of it.
- **The shares.** Each group has a **weight** from 1 to 2, drawn once for the section type in the song, and takes the
  total in proportion. So no group's fullness is more than double another's, at any rating and for any groups out
  (his limit, which he gave for 51 to 75; here it also answers how two groups share a rating from 34 to 50).
  **The group in front takes the largest weight** (**A11**).
- **From 75 to 100 every group climbs** in a straight line from where it stands at 75 to 100 (his "a smoother climb
  at the end"). At 100 every group out is at 100.
- **No group is over 100.**
- **While a group fades in, its weight counts by how far in it is** (**A12**), so the groups already out thin as it
  arrives and not a bar ahead of it.

The chorus of §1.5, with weights 1.9 (in front), 1.2 and 1.6 and a take of 0.8:

| Bar | Rating | Out | Total | In front | First behind | Second behind |
|---|---|---|---|---|---|---|
| 1 | 44 | 2 | 44 | 27 | 17 | — |
| 14 | 57 | 2 | 67 | 41 | 26 | — |
| 15 (the join, in at full) | 58 | 3 | 70 | 28 | 18 | 24 |
| 32 | 70 | 3 | 104 | 42 | 27 | 35 |

**Where "as written" sits (Q7, his answer).** Shared out this way, a group sits at about a third or less until the
rating reaches 75, however many are out (one group at 33; two at 25 each at 50; three at 33 each at 66; four at
about 33 each at 75). With 50 as the melody as written, this spec's first reading, a group reached it only at a
rating of about 80, and a song that stayed under that never played a melody whole. Crawford moved it on 2026-12-04
("how's 25?"): **`FULLNESS_AS_WRITTEN` is 25,** the number his table shares out around.

| Groups out | The rating at which the average group plays as written |
|---|---|
| One | 25 |
| Two | 50, the top of the bracket (the group in front sooner: from about 38 at the most uneven weights) |
| Three | about 59 to 63, by the take |
| Four | about 67 to 74, by the take |

Just after a join the groups out sit under it (about 17 each at 34 and at 51), a third of the way to one note a
bar, and fill back to it across the bracket. From 75 up every group climbs past it to its busiest. **The price:** a
song's quiet opening is no longer thin. One group alone at a rating of 25 or 30 plays its melody as written, where
with 50 it played about half of it, the consequence he confirmed in the interview. If an opening should still be
thin, the lever is the theme's low band. The run prints how often a group is at as written or over (§5.3), and Gate
A reads it.

### 1.7 Fullness to notes

- **A robot's position** comes from its group's fullness on the bar (`positionAtFullness`), around
  `FULLNESS_AS_WRITTEN` (25; Q7):
  - at 25, position 0: the melody as written;
  - under 25, `−round((25 − fullness) ÷ 25 × its calm limit)`: at 0, the bar's first note alone;
  - over 25, `round((fullness − 25) ÷ 75 × its Max Intensity)`: at 100, its Max Intensity.
- **The sparse side is the song's.** The cap that held a robot at Max Intensity 0 still goes: it thins with its
  group below 25 and plays as written from 25 up.
- **A group's robots share its fullness** (§7.1), each scaled by its own Max Intensity and its own melody's calm
  limit. A seeded company's members take both from their founder's fields and rhythm, so they move together.
- **The changes are today's.** `developMelody` is handed the position as now. Nothing in the splits, fills, jumps,
  shifts or ties changes.
- **The same path each time in a song** (§7.1). The variation `developMelody` reads keeps its shape and changes its
  meaning: the key is the robot's company in this world (the fleet's, for a freelancer) and the "trip" is the song.
  So the order a company's notes are added or taken away in is the same every time a section of that song comes
  round, and a different one in the next song.
- **The performance follows fullness** (§7.1): the level `stepNotes` reads runs from −1 at 0 through 0 at as
  written to 1 at 100 (`(fullness − 25) ÷ 25` under 25, `(fullness − 25) ÷ 75` over it), in place of the journey's. It is the group's, whatever a robot's Max Intensity (**A13**): a robot at 0 plays no
  busier than written at 100, but its notes shorten and its accents deepen with its group's.
- **A chair follows its lead's developed bar,** as roadmap 99 built it; the lead's bar is now the bar at the
  company's fullness.
- **A robot heard with no fullness of its own** (**A14**): a late member still on its way home after its spell, or
  before its spell begins, reads the nearer end of its spell; a robot the section has no spell for (a late member
  from the section before, a soloed robot in its station, anyone in a gap) plays its melody as written, at level 0.

### 1.8 Who sings

- **The group in front sings by seat,** every time, when it is a company: roadmap 99's rule, now for the group in
  front only.
- **A company behind sings by seat or plays its members' own melodies, by a roll** taken for its spell (**A15**: a
  group has one spell a section, so "once for a section" and "each time it joins" are the same thing). The odds of
  its own melodies run from `OWN_ODDS_MIN` (0.1) at the floor of the bracket the rating is in on the spell's first
  bar to `OWN_ODDS_MAX` (0.9) at its top (Crawford: "more likely to play their own individual melodies the higher
  the intensity rating is within the current intensity band"). It holds for the whole spell.
- **Freelancers play their own melodies,** in front or behind, as now.
- **How.** `seatsAt(roster, onOwn)` gives no seat to a robot in `onOwn`, the robots of the playing section's groups
  that rolled their own melodies. With no seat a robot plays its own bar, its company's lead is not lifted, and its
  composition controls are live, since `useIsChair` reads the same function with the same set.
- **A robot moved into a company on its own melodies** mid-section is not in the laid group, so it is seated alone
  and plays its own melody too.

### 1.9 In front and behind

- **Every robot of a group behind is read at three quarters of its Volume** (`BEHIND_VOLUME`, 0.75), for its whole
  spell (Q3, his answer): its bus sits where it would with its Volume slider at three quarters of where it is. On
  the slider's taper that is 10 dB down for a robot at full Volume and less for a quieter one: 6.5 to 8.5 dB on a
  seeded robot (seeded Volumes run from 65 to 85 %), close to Highlight's 10 dB dip. The slider does not move and
  nothing is saved. The group in front plays at its own level.
- **Whichever kind of group is in front or behind** (**A16**): a company behind freelancers is turned down as
  freelancers behind a company are. The intent has the group in front "at full volume, whether it is a company or
  the freelancers".
- **This ends roadmap 99's "nobody is dipped".** The lead's lift stays a fact about one company: it reads voices,
  not Volume, so a company behind that sings by seat keeps it. A seeded company's members share their founder's
  Volume and come down together, the lead still 3 dB over its chairs. Where the user has set a company's Volumes
  apart, the louder robot comes down further, so the company's own balance narrows a little while it is behind.
- **Where.** In `busGainTarget`, the Volume position is multiplied by the robot's level behind before the taper. It
  is read from the laid section once a measure, with the seats, and written where it moved with the lifts' ramp. A
  group behind that becomes the group in front on a section's first bar comes up on that bar line. `?floor=off`
  leaves it out, so the switch still means "every robot at its Volume" (**A17**).

### 1.10 The fade in

- **A group that joins partway rolls how it joins:** under `JOIN_FADE_ODDS` (1 in 2) it fades in, else it is in at
  full on its first bar (Q4).
- **A fade lasts `JOIN_FADE_SECONDS` (8),** in whole bars at the tempo on the section's first bar: at least one bar
  and at most half the spell.
- **Only a join partway fades.** A group that comes out on a section's first bar is in at full, as every cast is
  today, and the group in front never fades.
- **A group that leaves partway has no new fade.** It plays its way home and the station fade ends it, as for every
  robot going home.
- **Where.** A share from 0 to 1 on the bus, beside the level behind: on each bar of the fade the engine ramps the
  bus from that bar's share to the next bar's across the bar, on the melody tick's bar line. It is read from the
  laid section and the measure and nothing else, so a tempo drag stretches it and a voice built mid-fade starts
  where the fade is. No timer and no GSAP.

### 1.11 The lifecycle: a robot's two moves

`LaidSection.cast` gives way to `groups`, each with its robots and its spell (§4). The step (`stepSongLifecycle`)
is unchanged in shape; `writeSongMoves` reads spells where it read the cast:

| Robot | Its move |
|---|---|
| `Active`, inside its group's spell | `exitsAtMeasure` is the last bar of its **run**: its spell's last bar, and on through the next section's spell when this one ends on the section's last bar and that one starts on its first |
| `Active`, outside any spell on this measure | It leaves at once: the exit it has if that is sooner, or the lead from now (today's rule) |
| `Docked`, inside its group's spell | `entersAtMeasure` is the next measure |
| `Docked`, with a spell to come | `entersAtMeasure` is that spell's first bar: later in the section playing, else the first in the sections to come |
| `Undocking` or `Recalled` | It keeps its hold and its moves |

- **Known far enough ahead.** A join partway is at least the recall lead after the section's first bar (§1.5), and
  it is laid on that bar, so the robot has its 24 seconds and its bar of undocking. A join on a section's first bar
  is in the forecast, as a cast is today.
- **A group still comes out and goes home whole, on one bar line:** a section's bar line, or the bar line of its
  spell.
- **The start.** `generateSongStart` starts `Active` the groups out on the opener's first bar.
- **The gauge** follows the two moves, unchanged.
- **The always-on sim rows hold:** no section with nobody out (the group in front has all of it), nobody out in a
  gap.

### 1.12 The user's hands

| The user | The section playing | The next section |
|---|---|---|
| Drags the tempo | Keeps its bars, its map, its groups and their spells, in bars | Is laid at the tempo on its first bar: its hold, and the lead and least spell in bars |
| Makes or deletes a company, or moves a robot between companies | Keeps its groups; a moved robot keeps its group's fullness and level to the section's end, and takes its new seat on the next bar line (roadmap 99) | Is laid from the companies as they stand |
| Changes the theme on a live world | Keeps its map | Reads the new theme's song map |
| Edits Max Intensity | Heard on the robot's next bar | — |
| Changes a robot's sound, Mute, Solo or Highlight | At once | — |

- **Mute, Solo and the Audio Load budget are not read** by the maps, the groups or the fullness, as the cast and the
  seats do not read them.
- **The phone's cap stands, and the group in front is admitted first** (Q5, his answer). Today a robot already
  sounding keeps its slot, so a group that stayed out into the next section as a group behind would hold the slots
  on a low Robot Load, and the section's own group could be the one that waits. So the budget's admission gains one
  rank: **Solo, then Highlight, then the group in front, then everyone else** (**A22**).
  - A robot of the playing section's group in front that is not sounding takes a free slot, else the slot of the
    newest robot of the lowest rank: a group behind's, or a late robot's on its way home. That robot stands by, as
    one a Solo puts out does today.
  - One that finds only the group in front, Highlights and Solos in the slots waits, first come first served.
  - When the cap falls, the lowest rank gives up its slots first.
  - The budget reads who is in front from the laid section (`frontIds`) and reconciles when that changes, so a group
    behind that becomes the group in front on a bar line takes its slots then, and a group that was in front and
    stays out behind drops to the lowest rank on the same bar line.
  - With no song laid, the order is today's.
- **Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** is not fixed and not
  aimed at. Its cause (a robot recalled on the old forecast keeps its moves) is untouched. An outro with more than
  one group out is harder to empty, so it may be seen less; the run does not drag the tempo and cannot say.

### 1.13 Journey goes, Max Intensity stays

- **The Journey control is removed** (Crawford: "correct, journey goes"): the radio on the robot screen's
  Composition tab, the same control on the company and All Probes screens, its schema, its copy entry and the rule
  that dimmed it at a Max Intensity of 0.
- **The field goes with it:** `Robot.journey`, `JourneySetting`, `JOURNEY_SETTINGS`, `DEFAULT_JOURNEY`, the company
  option, `applyJourney`, the store's normaliser branch, spawn's four writes, and the override's `journey` key.
- **An old save or link still loads** (§7.1). A save that carries `journey` loads with the key ignored, as
  `tuneAmount` is. The link's `jy` code is retired as `ta` was: ignored whatever it holds, never written, never
  reused. An untouched world still saves and shares as no overrides, since spawn and the roster baseline stop
  writing the field alike.
- **The walk goes:** `melodyJourney.ts`'s `journeyKey`, `journeyShares`, `robotPairs`, `positionInPairs`,
  `journeyAt` and their types, and the six constants only the walk reads (`JOURNEY_HOME_ODDS`, `JOURNEY_MIN_MOVE`,
  `JOURNEY_TIME_LEAN`, `JOURNEY_DROP_ODDS`, `JOURNEY_DROP_MIN_MOVE`, `JOURNEY_TIME_MAX`). `worldKeyOf` and what is
  left of `robotJourney` (a robot's floor, seed, octave range and Max Intensity) move to homes the plan names.
- **Max Intensity stays,** slider, range (0 to 16), band and all. The stored field keeps its name,
  `journeyMaxIntensity`, and the link its `ji`, so saves and links load. Its help copy is rewritten as a stand-in
  ("how busy this probe gets when the song is at its fullest"); the final words are Stage 8's.
- **The three performance constants keep their names** (`JOURNEY_BUSY_LENGTH_CUT`, `JOURNEY_BUSY_ACCENT_GAIN`,
  `JOURNEY_CALM_VELOCITY_CUT`): they are read as before, by the level.

### 1.14 Seeing it: the `?debug` line

One line on the dev overlay after the song line (**A18**, the song form's A17 exception again: a dev overlay, not a
readout), from the locale's song and the measure:

```
busy 58 · Solar Seeker 28 · Glass Pilot 18 · Null Nomad 24 own fade 1/3
busy -                                                                     in a gap, or with no song
```

The rating, then each group out on the bar by its first robot's name, the group in front first, with its fullness;
`own` for a company on its members' own melodies; `fade 1/3` on the bars of a fade in. The song line's `cast 4`
becomes `out 7`, the robots the section has out on the bar. It is how he checks after a listen what the song asked
for.

### 1.15 What does not change

The setlist, the shapes, the progressions, the hold, the passes and the gap; the cast's four groups and how they are
dealt and turned; the chord of a measure; every robot's home melody and how it is generated; `developMelody`'s
changes; the chair rule, its tables and the lead's 3 dB; the founder band; the recall lead, the station fade, the
turn-back and the work loop; the docking machine's four states and its one state a measure; Mute, Solo, Highlight and
the budget's first-come rule; the day; the note cloud, which draws what a robot plays; Max Intensity's control. No
audio node is added. Nothing new is saved or linked: the laid section grows, and it is live state like `docking`.
Nothing new reaches a robot's body.

---

## 2. Target File Structure

```text
src/engine/
├── songMap.ts                       # NEW, pure: the song map, a section map, ratingAt (§1.3, §1.4)
├── songMap.test.ts                  # NEW
├── sectionGroups.ts                 # NEW, pure: a song's groups, a section's laid groups and spells (§1.5), a bar's
│                                    #   parts: fullness, behind, own, fade (§1.6, §1.8 to §1.10)
├── sectionGroups.test.ts            # NEW
├── sectionGroups.worlds.test.ts     # NEW: every section of every setlist of the 121 sim worlds
├── songForm.ts                      # layOut lays the map and the groups; runEnd and entranceOf read spells;
│                                    #   SongEnv gains the theme's song bands; a song's place in the setlist
├── melodyDevelopment.ts             # + positionAtFullness, levelAtFullness; the variation is a group's path in a song
├── melodyJourney.ts                 # DELETED: the walk goes; worldKeyOf and a robot's development options move
├── companySeats.ts                  # seatsAt(roster, onOwn)
├── audioEngine/melodyRegistry.ts    # barOnMeasure reads a robot's fullness, not journeyAt
├── audioEngine/busLifts.ts          # + the level behind and the fade's share, taken once a measure
├── audioEngine/headroom.ts          # + BEHIND_VOLUME
└── AudioEngine.ts                   # stepNotes reads the laid section of the measure and hands its parts in;
                                     #   busGainTarget reads the level behind and the fade's share
src/utils/audioBudget.ts             # reconcileSounding: the group in front ranks over the rest (§1.12, Q5)
src/systems/audioBudgetSystem.ts     # hands the playing section's group in front to the admission
src/types/song.ts                    # LaidGroup; LaidSection: + map, take, groups; cast gives way to groups
src/data/songTables.ts               # + the lean and tilt of each section type (§1.4)
src/data/bands/bandKeys.ts           # + 'song.direction', 'song.low', 'song.high'
src/data/bands/classic.ts            # Classic's three
src/data/bands/themes.ts             # the thirteen themes' columns (§7.3's draft, Q6)
src/constants/index.ts               # §7.3's first cuts; the walk's six constants go
src/systems/robotSystems.ts          # writeSongMoves on spells; the tick hands the bands in
src/systems/spawnSystem.ts           # generateSongStart on groups; the journey writes go
src/systems/lifecycleSim.ts          # the song run's rows on groups; the busy run's tallies
src/hooks/useIsChair.ts              # reads the playing section's own-melody groups
src/components/debug/hudLines.ts     # + the busy line; the song line's "out" count
scripts/sketch/howBusy.harness.ts    # NEW: the busy run, `npm run sketch:busy` (§5.3)
scripts/sketch/songRun.harness.ts, scripts/sketch/companyLeads.harness.ts, scripts/perf/robot-loudness.mjs
                                     # their reads of the cast and the journey
package.json                         # + "sketch:busy"

# Journey's removal (§1.13)
src/types/Robot.ts, src/types/Company.ts, src/types/session.ts
src/stores/localeStore.ts
src/systems/robotOptionsActions.ts, src/systems/companyOptions.ts
src/components/company/useCompanyOptions.ts
src/components/robot/CompositionSections.tsx
src/components/panels/screen/screens/RobotScreen.tsx
src/data/robotOptionsConfig.ts
src/content/copy/probe.ts            # the journey entry goes; Max Intensity's help is a new stand-in
src/utils/sessionDiff.ts, src/utils/worldDiffCodec.ts

docs/SONG_SYSTEM.md                  # the song map, the section maps, the rating, the groups and their spells, the step
docs/MELODY_SYSTEM.md                # "The melody journey" becomes fullness; the two settings become one
docs/ROBOT_LIFECYCLE.md              # the moves table on spells; a join and a leave partway
docs/AUDIO_SYSTEM.md                 # the level behind and the fade in on the bus; the level the performance follows;
                                     #   the Audio Load budget's new rank
docs/COMPANIES.md                    # the Journey option gone; who sings by seat
docs/SESSION_STORAGE.md              # the retired field and link code
docs/PROCEDURAL_GENERATION.md        # the new streams and band keys
docs/reference/THEME_AND_ASPECT_SHEETS.md   # each theme's three keys
CLAUDE.md                            # three reference lines (ask first, Q8)
docs/todo/roadmap.md, plan.md        # entry 100; archive after the merge
docs/specs/HOW_BUSY.md               # an "As built" section after Gate B
docs/tasks/HOW_BUSY.md               # the plan, from TASK_TEMPLATE.md, once this is approved
```

`harmonySystem.ts`, `melodyGenerator.ts`, `loudnessFloor.ts`, `stationFadeSystem.ts`, `workLoop.ts`,
`founder.ts`, the company store and every component but the two
Composition sections, the two screens that feed them and the dev overlay are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (docs, the
  stand-in copy, a deletion) gets no test and names its proof (CLAUDE.md).
- `songMap.ts`, `sectionGroups.ts`, `songForm.ts`, `melodyDevelopment.ts` and `companySeats.ts` stay pure: no store,
  no clock, no Tone, no GSAP. The theme's bands are handed in (`SongEnv`), never read from the loading context
  inside them. The registry reads no store: a robot's fullness is handed in.
- Everything read on a bar is a pure function of the laid section and the measure. The laid section is plain JSON.
- Every draw is seeded from the world's key through `alea`, a fixed number of draws a stream, taken whether used or
  not. Even draws for every pick.
- A rating is read on the measure, in the engine's step, as the chord and the seats are (the one music clock). The
  notes go through `stepNotes` and `scheduleNote` with `MIN_LEAD`. The fade and the level behind are bus writes from
  the melody tick.
- A development change moves a note along the chord's slots, never to a letter (the Melody Logic guardrail).
- Spawn and the roster baseline stop writing `journey` together, or an untouched world stops diffing to `{}`.
- Every user-facing string in `src/content/`.
- A pinned sim row is re-pinned in the commit that moves it, and the commit says so.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any fixed rule on a map ("a chorus never comes back thinner", "a song starts thin"). Crawford turned both down.
- Any change to the brackets, the two allowances or the "no more than double" limit, which are his, beyond what
  Gate A and Gate B record.
- Any change to how the cast deals or turns its groups, to the recall lead, the station fade or the docking machine.
- Any change to `developMelody`'s changes, or to Max Intensity's range.
- Any change to how the Audio Load budget admits robots beyond the one rank Q5's answer adds (§1.12), or to its
  caps.
- A field on `Robot`, `Company` or `Locale` beyond the laid section; anything saved or linked.
- A control or readout of a map, a rating or a fullness (the `?debug` line is the one exception).
- A mix move beyond the level behind (Stage 6's).
- The wording of CLAUDE.md beyond Q8.
- A new dependency.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this timing.
- Audio scheduling, or a fade, from a GSAP callback (Strict Separation).
- A Tone node, a synth or a timeline for any of it.
- A running count of who has joined or how full a group has been, or any state a jump to a measure could not
  rebuild.
- A write to a robot's settings or a company from the maps, the groups or the fullness.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc. What a seed plays changes, and the sims' pinned rows move.
- Merging `feature/how-busy` before Gate B.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```typescript
// src/types/song.ts

/** One group a section has out (spec §1.5): its robots, its spell and how it plays. Plain JSON. The first of a
 *  section's groups is the group in front, out for the whole section. */
export interface LaidGroup {
  /** Its robots, in roster order, from the companies as they stood on the section's first bar. */
  ids: string[];
  /** The measures of the first and last bar of its spell. */
  from: number;
  to: number;
  /** Its share of the total, 1 to 2 (§1.6). */
  weight: number;
  /** A group behind whose companies play their members' own melodies, not by seat (§1.8). */
  own?: true;
  /** A group behind that fades in over this many bars from `from` (§1.10). */
  fadeBars?: number;
}

/** A section as it was laid out on its first bar (§1.2). `cast` gives way to `groups`. */
export interface LaidSection {
  index: number;
  start: number;
  bars: number;
  hold: 1 | 2 | 4;
  /** The section map: two ratings, or three for a long section (§1.4). Empty in a gap. */
  map: number[];
  /** How much of a bracket's allowance its groups use, 0.5 to 1 (§1.6). */
  take: number;
  /** The groups it has out, the group in front first. Empty in a gap. */
  groups: LaidGroup[];
}
```

```typescript
// src/engine/songMap.ts

export type SongDirection = 'climb' | 'level' | 'fall';

/** The theme's three song bands (spec §1.3), handed in by the caller from the loading context. */
export interface SongBands {
  direction: PickBand<SongDirection>;
  low: RangeBand;
  high: RangeBand;
}

/** The song map of song `songIndex` (spec §1.3): two to four ratings, evenly spaced along the song's length in
 *  chords. Keyed on the song's place in the setlist (A2). Pure; memoised on the key and the bands. */
export function songMapOf(worldKey: string, songIndex: number, bands: SongBands): number[];

/** The map of section `index` (spec §1.4): two ratings, three for a long section; a small section's runs from the
 *  section before to the section after. Pure. */
export function sectionMapOf(worldKey: string, songIndex: number, index: number, bands: SongBands): number[];

/** The rating on `measure` (spec §1.4): along the section's map, bar by bar, a whole number 0 to 100. */
export function ratingAt(section: Pick<LaidSection, 'start' | 'bars' | 'map'>, measure: number): number;

// src/engine/sectionGroups.ts

/** The distinct groups of a song (spec §1.5, A5): castGroups' lists, each once. */
export function songGroups(roster: readonly CastRobot[], songIndex: number): string[][];

/** What a robot does on a bar (spec §1.6 to §1.10). */
export interface Part {
  /** Its group's fullness, 0 to 100. */
  fullness: number;
  /** Its group is behind: its bus is read at BEHIND_VOLUME of its Volume. */
  behind: boolean;
  /** Its group plays its members' own melodies: no seat. */
  own: boolean;
  /** The fade's share at the bar's start and at its end; [1, 1] with no fade. */
  fade: readonly [number, number];
}

/** Every robot the section has a spell for, and its part on `measure` (spec §1.6 to §1.10, A14). Pure: the laid
 *  section and the measure, nothing else. */
export function partsAt(section: LaidSection, measure: number): ReadonlyMap<string, Part>;

/** The robots of the section's group in front (spec §1.12): what the Audio Load budget admits first. */
export function frontIds(section: LaidSection): readonly string[];

/** The fullness of each of `weights`' groups at `rating` (spec §1.6): the total by the bracket's allowance and the
 *  take, shared by weight; the straight climb to 100 over 75. Pure. */
export function groupFullness(rating: number, weights: readonly number[], take: number): number[];

// src/engine/melodyDevelopment.ts

/** A robot's position at its group's fullness (spec §1.7): 0 at FULLNESS_AS_WRITTEN (25); down to minus its calm
 *  limit at 0; up to its Max Intensity at 100; whole changes, rounded alike on both sides. Pure. */
export function positionAtFullness(fullness: number, maxIntensity: number, calmLimit: number): number;

/** The level the performance follows (spec §1.7): −1 at 0, 0 at FULLNESS_AS_WRITTEN, 1 at 100, straight between. */
export function levelAtFullness(fullness: number): number;

// src/engine/companySeats.ts

/** As today, less the robots in `onOwn`, which get no seat (spec §1.8). */
export function seatsAt(roster: readonly SeatRobot[], onOwn?: ReadonlySet<string>): ReadonlyMap<string, Seat>;

// src/utils/audioBudget.ts

export interface AdmissionRanks {
  soloIds: readonly string[];
  highlightIds: readonly string[];
  /** The robots of the playing section's group in front (spec §1.12, Q5): ranked over the rest, under a
   *  Highlight. Absent or empty, the order is today's. */
  frontIds?: readonly string[];
}
```

| Stream | Draws (a fixed count, used or not) |
|---|---|
| `` `${worldKey}:busy:${song}:map` `` | The song map: its direction, its point count, its low end, its high end, two bends (6) |
| `` `${worldKey}:busy:${song}:section:${index}` `` | A section's own: its drift, its tilt, its bend; then a fade roll and an own roll for each of three groups behind (9) |
| `` `${worldKey}:busy:${song}:type:${type}` `` | A section type's, for the whole song: the order of the groups behind (3), their join ratings (3), four weights, the take (11) |

`song` is `opener` or `slot:${i}` (A2). The song form's own three streams are untouched, so every song keeps its
shape, progressions, passes and gap.

- Names follow the neighbours': `songMap.ts` and `sectionGroups.ts` beside `songForm.ts` and `companySeats.ts`, pure,
  each with its own test file, and a worlds sweep as `companySeats.worlds.test.ts` is. "Rating", "fullness",
  "bracket", "spell" and "take" in code and docs; never "density", "leg", "band" or "guide" for any of them
  (the intent's table of words).
- The level behind and the fade follow the lifts' pattern: kept by robot id in `busLifts.ts`, read in
  `busGainTarget`, taken in the step and written where they moved.
- Each new function's doc comment names the spec section it implements.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`songMap.test.ts`**

- `songMapOf`: the same key, song and bands give the same map, whichever song is asked first; two to four points in
  the odds' shares over many keys; a climb's first point is in the low band and its last in the high; a fall is the
  other way; a level song's ends are one number; a middle point is within the bend of the line and inside 0 to 100;
  song 5 of a four-slot setlist has song 1's map (A2); another theme's bands give another map from the same draws.
  Mutants: the map keyed on the song's number; the high band read for the low end.
- `sectionMapOf`: two points, three at 14 chords or more and never under; a centre within the lean and the drift of
  the song map's average; the sections' centres average to the song map's, weighted by chords, within 2; each type's
  tilt inside its band; a small section runs from the section before's last point to the section after's first, and
  from the song map's first point when it opens a song. Mutants: the centring left out; a small section drawing its
  own.
- `ratingAt`: the first and last bar play the first and last point; a third point falls halfway; a one-bar section
  plays its first point; whole numbers; a measure outside the section reads the nearer end.

**`sectionGroups.test.ts`**

- `songGroups`: four groups with three companies and freelancers; three with two companies; three with one company
  and freelancers; three with none; two with two companies and no freelancers (the fill is not counted twice).
- The laid groups: the group in front is first and has the whole section; a group behind is wanted from its join
  rating; one spell, played through a dip; a spell starting inside the lead of the first bar starts on it, and one
  ending inside the lead of the last ends on it; a spell with an edge partway under the least is dropped, and one
  covering the section is not, however short the section; a `'before'` borrower has the groups of the section
  before's last bar and a `'next'` borrower those of the section after's first, for its whole length; the order of
  the groups behind, their join ratings, weights and take are the same for both choruses of a song and differ
  between songs; a world of three groups never lays a fourth. Mutants: the edge rule on one end only; the least
  spell applied to a whole-section spell; the order keyed on the section, not its type.
- `groupFullness`: one group is the rating at every rating; two groups at 34 to 50 add up to the rating; the total
  at 66 and at 75 is the rating times 1.5 and 1.75 at a take of 1, and halfway there at a take of 0.5; no step at
  50, 66 or 75 (a rating one higher moves no group by more than a few points); no group over double another; every
  group at 100 at a rating of 100; none over 100. Mutants: the allowance stepped at 51; the climb started from 76's
  own share.
- `partsAt`: a robot in a spell reads its group's fullness; the group in front is not behind and every other group
  is; `own` and the fade as laid; the fade's two shares rise bar by bar from 0 to 1 over its bars; a fading group's
  weight counts by its share, so the others thin as it arrives; outside its spell a robot reads the nearer end; a
  robot the section has no spell for is not in the map. Mutant: the fade's share applied to the level only.

**`sectionGroups.worlds.test.ts`** — every section of the opener and one whole setlist of the 121 sim worlds, at 25,
60, 100 and 160 BPM: every bar has the group in front out; every rating is a whole number 0 to 100; no group behind
is out under its join rating except inside a dip or a borrowed section; no spell with an edge partway is under the
least, and no edge partway is inside the lead of a section's end; every fullness is 0 to 100 and none more than
double another's on its bar; every robot of a group has the same fullness.

**`songForm.test.ts`** — a laid section holds its map and groups and keeps them inside the section whatever the
tempo and the companies do; the gap has neither; `runEnd` runs through a spell that ends on a section's last bar
into one that starts on the next's first, and stops at a spell that ends partway; `entranceOf` finds a spell later
in the section playing before one in a section to come; `chordRowAt` gives the rows it gives today.

**`melodyDevelopment.test.ts`** — `positionAtFullness`: 0 at 25, minus the calm limit at 0, Max Intensity at 100,
whole and monotone between; a Max Intensity of 0 gives a negative position under 25 and 0 from 25 up; a one-note
melody stays at 0. `levelAtFullness`: −1, 0 and 1 at 0, 25 and 100. The same group and song give the same order
draws, and another song others.

**`companySeats.test.ts`** — `seatsAt` with `onOwn`: a company wholly on its own melodies has no seats; with none,
today's seats exactly; a member moved in mid-section (not in the set) is a lead alone.

**`audioEngine/melodyRegistry.test.ts`** — a robot's bar is its home melody at fullness 25, thinned below it and
developed above it to its Max Intensity; a robot at Max Intensity 0 thins; two members of a seeded company at one
fullness make the same rhythm changes; the entries carry the fullness's level; a chair follows its lead's bar at
the company's fullness; a robot with no part plays its home bar at level 0; a developed bar is rebuilt when the
fullness moves the position and reused when it does not. Mutant: the calm side capped by Max Intensity.

**`AudioEngine.test.ts`** — `stepNotes` reads the laid section of the measure, one bar ahead of the lifecycle's tick
included, and the two agree; a group behind's bus target is its Volume at `BEHIND_VOLUME` (10 dB down at full
Volume, 6.5 dB at 65 %) and the group in front's is its own; a company behind that sings by seat keeps its lead's
lift under it; a company behind on its own melodies has no seat
and no lift; a fading group's bus rises across each bar of its fade and holds at its level after; `?floor=off`
leaves every robot at its Volume. Mutants: the level behind applied to the group in front; the fade read from the
clock.

**`robotSystems.test.ts`** — the moves table row by row on spells (§1.11); a group that joins partway begins
`Undocking` one bar before its spell and lands `Active` on its first bar, whole; a group that leaves partway is
recalled the lead before its last bar and lands `Docked` on the bar line after it, as the others play on; a group
out in two sections in a row stays out; the ending and the gap as today; the prove-it (the live tick against one
`replayLifecycle`) through a join partway, a boundary and an ending.

**`lifecycleSim.test.ts`** — the always-on rows still hold on the new step.

**`audioBudget.test.ts`, `audioBudgetSystem.test.ts`** — a robot of the group in front takes a free slot, else the
newest slot of the lowest rank, and waits when every slot holds the group in front, a Highlight or a Solo; a
Highlight and a Solo still outrank it; a falling cap puts out the lowest rank first; with no front ids every case
of today's passes unmodified. The system hands in the playing section's group in front and reconciles when it
changes with no robot docking; with no song laid it hands in none. Mutant: the group in front ranked with the rest.

**`resolveBands.test.ts`, `classic.test.ts`** — the three new keys are in every theme's resolved table, each inside
its field (a rating 0 to 100, low under high, weights not all 0).

**`sessionDiff.test.ts`, `worldDiffCodec.test.ts`** — a save that carries `journey` loads and the robot has no such
field; a link that carries `jy` loads and nothing is written for it; an untouched world diffs to `{}`; Max
Intensity still round-trips on both.

**`CompositionSections.test.tsx`, `RobotScreen.test.tsx`, `useCompanyOptions.test.ts`** — no Journey control on the
robot, company or All Probes screens; Max Intensity renders live at 0; a member of a company on its own melodies has
live composition controls and no note.

**`hudLines.test.ts`** — the busy line for one group, three groups, a group on its own melodies, a fade's bars and a
gap; the song line's `out` count on a bar before and after a join.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

**The busy run,** `npm run sketch:busy`, a harness over the 121 sim worlds (the opener and one whole setlist a
world, at 25, 60, 100 and 160 BPM), under Classic and then each theme:

- **the song maps:** the share that climb, hold level and fall; the share with two, three and four points; the
  first and last rating (median and range);
- **the done-when, in numbers:** of songs with two choruses, the share whose last chorus has a higher average rating
  than its first, and a higher total fullness; where in each shape the highest rating falls, as a spread;
- **who is out:** the share of bars with one, two, three and four groups out; robots out on a bar (median, most),
  and the share of bars over 4, 8 and 12, the Robot Load's caps;
- **joins and leaves partway:** how many a song; the share of verses and choruses long enough to have one; the
  shortest spell in seconds; fades against in-at-full;
- **how thin it is:** each group's fullness as a spread; the share of group-bars at as written (25) or over, by song
  and over all; the share of songs in which no group ever reaches it; the fullness of a song's first bar (§1.6's
  price);
- **notes a bar:** the notes all robots out play in a bar, by bracket (the home melodies as
  `melodyDevelopment.worlds.test.ts` composes them, developed at each robot's position), so a quiet section is shown
  to be quiet;
- **a join's thinning:** on the bar a group joins, how far the fullness of the groups already out falls;
- **by seat or own:** the share of spells of a company behind on its own melodies, by where in the bracket it
  joined;
- **the phone:** at a Robot Load of 4 and of 8, under the new rank (Q5): how often a robot of a group behind is put
  out to make room for the group in front, how many a song, and how often a robot of the group in front still waits
  (a group in front larger than the cap).

**The song run and the loop sim again** (`npm run sketch:songs`): song lengths, casts and the readiness rows on the
new step, beside the numbers in [SONG_SYSTEM.md](../SONG_SYSTEM.md#the-runs-and-the-gates). Late members and
turn-backs at 20, 110 and 200 BPM are the swim's proof.

**Cost.** `entriesForStep`'s time a step with twelve robots registered and a rating that moves every bar, beside
today's read; reported in µs and as a share of a step at 200 BPM. No bar is set: roadmap 99's was a guess and was
closed at the measured cost.

**In the browser,** `?debug` on, on Kryndara (12, 68): a song watched end to end with the busy line; a join partway
with a fade and one without; a leave partway; a robot moved out of a group behind mid-section; a tempo drag across a
join; and at a Robot Load of 4, a section whose own group arrives while another group stays out behind.

### 5.4 Gates (stop)

- **On paper.** Crawford answers §7.4, keeps or strikes §7.1's eight, and strikes or keeps §7.3's numbers and its
  theme table. His answers are written into this spec. **Done 2026-12-04** for §7.4 and §7.1; §7.3's numbers stand
  as first cuts for Gate A.
- **Gate A, the numbers.** After `song-maps` and `groups-out` (the bands, the two pure modules, the laid section,
  the lifecycle's moves on spells) and the busy run; before the engine is wired. He reads the run and keeps or moves
  the first cuts. Nothing is heard yet.
- **Gate B, the listen.** On the wired `feature/how-busy`, after Journey's removal, before the merge. His listen on
  the three preset worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift 143, −57) and on one of them with
  its companies deleted by hand, since no seeded world has none. **It passes if a last chorus is usually fuller than
  a first, songs differ in where they fill out, a quiet section sounds quiet, and a group joining never sounds like
  a mistake.** With it: the level behind by ear; the fade's length; a join's thinning; a melody thinned to half
  still read as its company's tune; a song's opening at "as written" 25; one phone, on a low Robot Load, where a
  robot of a group behind put out for the group in front must not sound like a mistake either. Numbers first, then
  his ear, then his phone. What he moves is
  recorded in "As built".

### 5.5 Success criteria

First cuts; Gate A may move any of them.

- The same world, theme, tempo and companies give the same maps, groups, spells and fullness: pure functions (tests).
- Every bar of every section has its group in front out, a whole rating from 0 to 100, every fullness from 0 to 100
  and none more than double another's (the worlds sweep).
- One group out plays the rating; two groups up to 50 add up to it; the total at 66 and at 75 is at most 1.5 and
  1.75 times the rating; every group is at 100 at 100; no bar line inside a spell moves a group by more than a few
  points (tests).
- No spell with an edge partway is under 36 seconds, and no edge partway is inside the recall lead of a section's
  end, at the tempo the section was laid at (the worlds sweep).
- A group comes out and goes home whole on one bar line; the loop sim has no more late members or turn-backs than
  today (0 and 0 at 20, 110 and 200 BPM), or the difference is flagged.
- Under Classic, in at least 70 % of songs with two choruses the last chorus's average rating is over the first's
  (the run).
- The place in a shape that holds a song's highest rating differs between songs: at least three places for each
  shape over the 121 worlds, with the spread printed (the run).
- The notes robots out play in a bar rise from each bracket to the next, at the median (the run).
- A robot at Max Intensity 0 thins under 25 and never plays busier than written (tests).
- A group behind is read at `BEHIND_VOLUME` of its Volume and the group in front is not; a fade rises from 0 over
  its bars (tests).
- At any cap, a robot of the group in front waits only when every slot holds the group in front, a Highlight or a
  Solo (tests).
- An untouched world saves and shares as no overrides; a save and a link that carry a Journey setting load (tests).
- No Journey control on any screen; Max Intensity is live (tests).
- Gate A's tables in the plan's Results; Gate B passed with his answers in an "As built" section; §2's docs updated;
  roadmap 100 archived after the merge.

---

## 6. Git & Workflow Context

- The intent and this spec are on `docs/how-busy-intent`, from `main` (d8a9940b). Uncommitted until Crawford says;
  he opens and merges the PR.
- **One build branch,** `feature/how-busy`, from `main` once these docs are on it (Q1). The listen happens on it,
  before the merge, as Stages 1 and 2 did.
- The plan is `docs/tasks/HOW_BUSY.md`, from `docs/tasks/TASK_TEMPLATE.md`, written on his approval, roughly: the
  three band keys and Classic's; `songMap.ts`; `sectionGroups.ts` and its worlds sweep; the laid section and
  `songForm.ts`; the lifecycle's moves on spells and the sims; the busy run and **Gate A**; fullness in the registry
  and `stepNotes`; the seats' `onOwn`; the level behind and the fade; the `?debug` line; Journey's removal and the
  walk's; the themes' columns; the browser runs and **Gate B**; the docs. Where it departs from this spec, its
  Architecture Decisions say so.
- One commit per task, in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 The intent's eight, put to him again

The interview's restate listed these as Claude's own, and "sounds good" answered the whole message without naming
them. Each is built on below; strike any.

| # | The assumption | Where this spec builds on it |
|---|---|---|
| 1 | A theme sets the odds of the song map's direction and how low and high it runs | §1.3; three band keys; §7.3's theme table |
| 2 | A company's members share its fullness, and a freelancer group's robots share theirs | §1.7 |
| 3 | Within one song a group develops along the same path each time | §1.7; the path keyed on the company and the song |
| 4 | The performance follows fullness: shorter notes and deeper accents when busy, quieter notes when sparse | §1.7; A13 |
| 5 | A group can leave partway, when the rating falls | §1.5; a leave is the ordinary trip home |
| 6 | Nothing new is saved, and an old save or link with a Journey setting still loads | §1.2, §1.13 |
| 7 | The phone's cap stands | §1.12; Q5's answer keeps the cap and changes who is admitted first |
| 8 | From 34 to 50 the two groups add up to the rating (the other reading: each at the rating) | §1.6 |

Two more were Claude's readings, in the read-back he answered without objecting: **the rating moves bar by bar and
the small sections have maps too** (§1.4, A4), and **the section's own company always sings by seat** (§1.8).

**Put to him again on 2026-12-04,** all ten in plain terms beside §7.4's questions ("strike any"). He answered the
eight questions and struck none of these, so each stands.

### 7.2 What this spec filled in (each is Claude's, not Crawford's)

- **A1. The song map is laid along the song in chords,** not bars or seconds, so a tempo drag does not move where a
  section sits on it.
- **A2. A song keeps its map when it comes round again.** The streams are keyed on the opener or the slot. The other
  reading rolls a new map each time a song returns.
- **A3. The leans and drifts are centred over the whole song,** so "the average follows the song map" is true of
  the song, and a section may sit up to 18 from it.
- **A4. A small section's map joins its neighbours** and draws nothing.
- **A5. The groups are the cast's distinct groups,** counted once each. With four companies or more a group can hold
  two companies; each is seated on its own, and the group has one fullness.
- **A6. The order of the groups behind, their join ratings, their weights and the take are a section type's for the
  whole song,** as its progression is. So every chorus of a song fills out the same way and to a different height.
- **A7. A join rating picks the count inside "up to".** The other reading was a coin for each section.
- **A8. A small section and an outro keep out whoever is out next to them,** for their whole length.
- **A9. The allowance grows across its bracket** in a straight line. His table reads as a step at 51 and at 67; a
  step moves every group out by half as much again on one bar line.
- **A10. The take, half to all of the allowance,** is the lower end of "adds up to as much as".
- **A11. The group in front takes the largest weight.** His rule is the limit (none over double another), not who is
  largest. With the group in front largest, a join thins it least.
- **A12. A fading group's weight counts by how far in it is,** so the thinning of the groups already out arrives
  with it.
- **A13. The level is the group's, whatever a robot's Max Intensity.** Today a robot at 0 has a level of 0.
- **A14. A robot heard outside its spell reads the nearer end of it; one with no spell plays as written.**
- **A15. By seat or own is rolled once for a spell,** read at the rating on its first bar.
- **A16. The level behind applies whatever kind of group is in front.**
- **A17. `?floor=off` leaves the level behind out,** as it leaves the lead's lift out.
- **A18. A `?debug` busy line,** a dev overlay for checking a listen, not a readout.
- **A19. A robot moved between companies mid-section keeps its laid group's fullness and level,** as it keeps its
  place in the cast today.
- **A20. No perf gate.** The cost is measured and reported (§5.3).
- **A21. The three performance constants and `journeyMaxIntensity` keep their names.** Renaming them is churn with
  no behaviour.
- **A22. "Put the group in front ahead" is a rank, not a reserve of slots** (added 2026-12-04 with Q5's answer):
  under a Highlight, over everyone else, and it puts out the newest robot of the lowest rank as a Solo does today.
  The other reading holds slots empty for a group in front that has not arrived.

### 7.3 The first cuts, in one table

Every number below is Claude's unless marked his. Strike or change any on paper; Gate A's run then measures them.

**Gate A, 2026-12-05:** Crawford's word, after Phase 6: "all sounds good". Every number below is kept as it stands;
the plan's Results hold the run ("Gate A") and his words ("Gate A decisions").

| What | First cut | Constant or band |
|---|---|---|
| The brackets | 33, 50, 66, 75 (**his**) | — |
| The allowances | 1.5 at 66, 1.75 at 75 (**his**) | — |
| No group over double another | weights 1 to 2 (**his limit**) | — |
| The melody as written | a fullness of 25 (**his**, Q7; this spec's first reading was 50) | `FULLNESS_AS_WRITTEN` |
| A song map's points | two 70 %, three 20 %, four 10 % | `SONG_MAP_POINT_ODDS` |
| How far a middle point bends | 25 | `SONG_MAP_BEND` |
| How far a section drifts from the song map | 8, before its lean | `SECTION_DRIFT` |
| A long section | 14 chords or more | `SECTION_LONG_CHORDS` |
| How far a third point bends | 12 | `SECTION_BEND` |
| Each type's lean and tilt | §1.4's table | in `songTables.ts` |
| The least of the allowance used | half | `TAKE_MIN` |
| A spell's edge | 24 s, the recall lead | `SPELL_EDGE_SECONDS` |
| The least spell | 36 s | `SPELL_MIN_SECONDS` |
| A fade in | 1 in 2, 8 s | `JOIN_FADE_ODDS`, `JOIN_FADE_SECONDS` |
| Own melodies, across a bracket | 10 % at its floor to 90 % at its top | `OWN_ODDS_MIN`, `OWN_ODDS_MAX` |
| The level behind | its Volume at three quarters: 6.5 to 8.5 dB down on a seeded robot (**his**, Q3) | `BEHIND_VOLUME` |

**What a theme sets, key by key (a draft, Q6).** Three keys: the direction's odds (climb to level to fall), where
the low end is drawn and where the high end is drawn. Each row leans on the theme's own column comments in
[themes.ts](../../src/data/bands/themes.ts).

| Theme | Climb : level : fall | Low end | High end | Leaning on |
|---|---|---|---|---|
| Classic | 7 : 2 : 1 | 20 to 40 | 70 to 100 | Crawford: "most will start at low numbers and get more intense" |
| Float | 3 : 5 : 2 | 15 to 30 | 45 to 65 | "each probe speaks seldom" |
| Anchor | 7 : 2 : 1 | 30 to 45 | 80 to 100 | "the note lands" |
| Shatter | 6 : 1 : 3 | 30 to 50 | 85 to 100 | "jagged" |
| Undertow | 5 : 3 : 2 | 20 to 35 | 60 to 85 | "notes arrive slowly" |
| Trench | 3 : 5 : 2 | 10 to 25 | 40 to 60 | "the pulse is a crawl" |
| Tidepool | 6 : 3 : 1 | 25 to 40 | 65 to 85 | "a light, quick-ish pulse" |
| Floe | 2 : 6 : 2 | 15 to 30 | 40 to 60 | "slow and still" |
| Thicket | 6 : 3 : 1 | 30 to 45 | 75 to 100 | "two or three of itself" |
| Wreck | 3 : 3 : 4 | 20 to 35 | 60 to 85 | "a grain on the notes", "slow" |
| Open Water | 4 : 4 : 2 | 10 to 25 | 45 to 70 | "every call comes back late" |
| Vent Field | 7 : 1 : 2 | 25 to 40 | 80 to 100 | "the filter sweeps on most of them" |
| Beacon | 2 : 7 : 1 | 35 to 50 | 55 to 70 | "a long figure that is always on" |
| Polar Low | 5 : 0 : 5 | 10 to 30 | 85 to 100 | "surges and drops" |

### 7.4 Questions for Crawford

**Answered 2026-12-04,** asked in plain terms: "1) A 2) A 3) B 4) A 5) B 6) A 7) B, how's 25? 8) A". Each question
keeps its text as asked; his answer follows it. Three are not the default: Q3, Q5 and Q7.

- **Q1. One branch or two?** Stage 1 took the old thing out on its own branch first; Stage 2 used one.
  - *One* (`feature/how-busy`): Journey's control is removed on it once the engine no longer reads a journey.
  - *Two:* Journey's control removed first, on its own branch and PR, with every robot travelling as seeded worlds
    already do until the second lands.
  - **Default: one.** The control only stops meaning something once fullness exists, so removing it first would
    land a change whose reason is not built yet, and a failed listen would leave the walks with no control.
  - **Answer: one.**
- **Q2. The count inside "up to".** Each group behind has a join rating drawn inside its bracket, and is out
  whenever the section is at or over it (A7). So low in a bracket fewer are out, and near its top the next has
  joined. The other answer is a coin for each section, which lets a section at 74 have one group out.
  **Default: join ratings.** **Answer: join ratings.**
- **Q3. The 75 %.** Two readings.
  - *A gain of 0.75:* every robot behind is about 2.5 dB down, the same for all. A little less than the 3 dB a lead
    sits over its chairs.
  - *The Volume slider at three quarters of where it is:* 6.5 to 8.5 dB down on seeded robots (more for a louder
    one), close to Highlight's 10 dB dip.
  - **Default: the gain,** moved by ear at Gate B. It applies whichever kind of group is in front (A16).
  - **Answer: the Volume slider at three quarters** (not the default). §1.9 is written on it; `BEHIND_VOLUME`
    (0.75) takes `BEHIND_GAIN`'s place. Still his to move by ear at Gate B.
- **Q4. The fade in.** One join partway in two fades in, over 8 seconds; a group that leaves partway gets no new
  fade, since its trip home already ends in the station fade. **Default: as written.** **Answer: as written.**
- **Q5. The phone.** The cap stands (§7.1), and a robot already sounding keeps its slot. So when a group stays out
  into the next section as a group behind, on a low Robot Load the section's own group can be the one that waits,
  and what is heard is the group behind at 0.75.
  - *Leave it:* the run counts how often it happens at a Robot Load of 4 and 8, and the phone at Gate B hears it.
  - *Put the group in front ahead:* the budget admits the group in front before a group behind. A change to the
    budget's admission rule, which no stage has touched.
  - **Default: leave it, and decide at Gate B with the count in hand.**
  - **Answer: put the group in front ahead** (not the default). §1.12 has the rule, one new rank in the admission
    (A22); the run counts what it puts out and the phone at Gate B hears it.
- **Q6. The themes.** §7.3's table gives all thirteen themes their three keys now, struck row by row on paper. The
  listen's three worlds are Classic unless he picks a theme, so the themes are judged by the run's numbers and not
  by ear until Stage 6. The other answer builds Classic's alone and leaves the thirteen on Classic's bands until
  then. **Default: build the table.** **Answer: build the table.**
- **Q7. How thin it is.** §1.6: with his table and 50 as written, a group plays its melody as written only from a
  rating of about 80, and a song whose sections stay under that never does. Nothing to decide on paper unless he already knows
  it is wrong; the run prints the share and Gate A is where it moves. **Default: build it as written and read the
  number.**
  - **Answer: change it now; "how's 25?"** (not the default). Worked through his table, 25 is the number it shares
    out around (two groups at 50 are at 25 each), so a group plays as written by the top of each bracket and not
    only from 80. §1.6 has the table and the price (a song's opening is no longer thin); §1.7 reads
    `FULLNESS_AS_WRITTEN`. A first cut like the rest: the run prints it and Gate A reads it.
- **Q8. CLAUDE.md.** Three lines of the reference list change; no guardrail does. Drafts:
  - `docs/ROBOT_LIFECYCLE.md`: "a cast coming out and going home whole on a section's bar line" becomes "a section's
    own group out for all of it and the groups behind for their spell of it, each coming out and going home whole on
    a bar line".
  - `docs/SONG_SYSTEM.md` gains "the song map, the section maps and the rating, and the groups a section has out
    with their spells and fullness (roadmap 100)".
  - `docs/MELODY_SYSTEM.md` gains "and fullness: how a group's number from the song becomes each robot's notes
    (roadmap 100)".
  - **Default: the three lines,** written on the branch that builds what they name.
  - **Answer: the three lines,** their wording shown to him before the commit. Q5's answer adds the Audio Load
    budget's new rank to what `docs/AUDIO_SYSTEM.md` describes; if its CLAUDE.md line needs a word for that, it is
    shown with the three.

## 8. As built

Built on `feature/how-busy`, from `main` after the docs merged (PR #678). That is Tasks 1 to 45 of
[the plan](../tasks/HOW_BUSY.md), with 18b and 30b, built 2026-12-04 to 2026-12-05. Phases 5 and 6 were built at his
word before Gate A. Both gates passed on 2026-12-05 and moved nothing. It merged as PR #679 on 2026-12-05, and Task
46 archived roadmap 100 the same day. The plan's Results hold every table.

### 8.1 Gate A (Crawford, 2026-12-05)

His word, after Phase 6: **"all sounds good."** It is read as Gate A kept whole. Every first cut of §7.3 stands as
the busy run measured it, as §7.3 records, and so do his two changed answers: Q7 ("as written" at 25) and Q5 (the
group in front admitted first). The busy run (`npm run sketch:busy`) met every §5.5 number. Four things were put to
him under "Worth his eye", and he moved none:
- joins partway are rare: none in a song at the median, at most 4 at 25 BPM;
- a join's fall in points, before the fade spreads it;
- back-to-verse peaks on its outro in 65 of 141 songs;
- four themes (Float, Trench, Floe, Open Water) have one to three songs never at as written.

### 8.2 Gate B (Crawford, 2026-12-05)

His word, after Phase 6 with the listen links: **"all sounds good."** It is read as passed with nothing moved:
- the level behind (`BEHIND_VOLUME`, 0.75);
- the fade's odds and length;
- a join's thinning;
- "as written" at 25;
- the admission as Task 18b's rank.

Which worlds and which devices he heard is not recorded.

### 8.3 The cost (§5.3, A20: reported, no bar)

`entriesForStep` was timed on Kryndara's twelve robots, two companies seated:
- **18.7 µs a step** with a rating that moves every bar;
- **8.8 µs** with every robot held at as written;
- at the top tempo (200 BPM) a step is 75 ms, so the moving read is 0.025 % of one.

The slowest single step, 1.7 to 2.6 ms, came in both reads, so it does not come from the moving rating. It is most
likely the runtime pausing (plan Results, "Task 40").

### 8.4 Where the build departs from this spec

Each item is in the plan's Architecture Decisions or a task's "As built".

**Where the code lives**
- **The modules take data, and import one way:** `songForm.ts` → `sectionGroups.ts` → `songMap.ts`. §2's
  signatures read a song by `songIndex`, which would make an import cycle. So:
  - the two new modules are handed the song's sections and groups;
  - `songForm.ts` assembles them;
  - `songGroups` lives in `songForm.ts`, not in `sectionGroups.ts`;
  - `sectionMapsOf` lays every section map of a song at once, because A3 centres them over the whole song.
- **`SongBands` lives in `bandKeys.ts`,** with the other band kinds, not in `songMap.ts`.
- **`SongEnv.bands` is optional** and reads as Classic's when absent. The three live callers (the tick, the engine's
  read and the start) hand in `currentSongBands()`, each tested under a theme.

**The order of the work**
- **The themes' columns came before Gate A** (Task 2), not after Journey's removal as §6's rough order had it, so the
  busy run could print every theme.

**The bands and the maps**
- **Anchor's column names two song keys, not three.** Its direction in §7.3 is Classic's, and a column names no band
  equal to Classic's.
- **A run of small sections is one line** on the section map. It runs from the drawn section before the run to the
  one after it. §1.4 runs each small section to its neighbours, which goes round in a circle when two come in a row
  (`back-to-verse`'s chorus outro and verse intro).
- **A small section that closes a song** ends on the song map's last point.
- **"Within 2 of the song map"** (§5.1) holds for 99.9 % of songs, not all. It fails where a point is held at 0 or
  100.

**The groups**
- **A borrower re-derives its neighbour's groups on its own first bar,** at the tempo and with the companies then. It
  takes the neighbour's order, weights, take and `own`, and no fade. The spec did not say where a borrower's weights
  and take come from.
- **"A few points" (§5.1) is 4** in the no-step test.
- **Seconds to bars is one function,** `barsFor`, rounded up as `recallLeadBars` rounds. A fade's bars are the
  exception: `JOIN_FADE_SECONDS` rounded to the nearest bar, at least one, at most half the spell (`fadeBarsFor`,
  exported). With the first cuts that cap never binds.
- **Every group behind is rolled for its own melodies, freelancers too.** A freelancer group's roll changes nothing,
  because freelancers have no seats, so the busy run and the `?debug` line count and mark `own` on companies alone.

**Fullness in the engine**
- **The engine reads the measure once.** `seatsForMeasure` became `readsForMeasure`: a `MeasureRead` (seats, parts,
  place) for each of the last two measures. `sectionOn` lays a measure one ahead at the engine's tempo, as the tick
  will lay it.
- **`entriesForStep` gains the parts and the place.**
- **What is left of `robotJourney`** is `developmentOptionsOf` in `melodyDevelopment.ts`. `worldKeyOf` moved to
  `src/utils/worldKey.ts`.

**The bus**
- **The fade is written step by step, not as one ramp a bar** (§1.10). Each step writes the moved buses with the
  lifts' one-tick ramp, so a fade is sixteen short ramps a bar. One ramp a bar would be cut short by every other bus
  write: a Volume edit, a swell, Highlight, a rebuilt voice. A fade's first write lands as a point, so the bus is at
  the fade's floor before the first note.
- **Outside its spell a robot's fade share is 1.** A14's nearer end applies to fullness only. Applied to the fade, a
  robot soloed in its station would be silent before its group faded in.
- **`writeBusLifts` skips a robot with a station fade** (Task 29), so a fade in's first write cannot cut the
  station's ramp.

**Beyond the plan**
- **The seats line reads `ownIds`,** as the engine does (Task 31). It had been seating a company on its own melodies.
- **Max Intensity fills its row alone.** At 390 px that row and its panel are shorter by the radio's height (Task 34).
- **One more test case went** than Task 33 named: Task 23's parity check against the walk.

### 8.5 Found and left as it is

Each was put to him with a gate's report, and none moved:
- **After a leave partway,** the groups left rise about 10 points on one bar, with no fade (Task 40, look 4).
- **The borrower's risk happened:** after a tempo drag inside a last chorus, its four-chord outro borrowed three groups
  where it would have borrowed two, and the freelancers were called back out for it, on time (Task 40, look 7).
- **A link or a save cannot carry a deleted company.** The payload diffs only the companies still live. The gap is
  the session diff's (roadmap Phases 20 and 21), not this phase's.
- **A tempo set before Power on does not reach the opener's first section,** which was laid when the world was
  built.
- **For a moment around a bar line,** the engine's seats and `useIsChair`'s can differ (Task 27).
- **Kryndara's company 1 never got busier on the look.** Its attack moved slow while it played, and the floor that
  gives held its bar as written (Checkpoint E).
- **The look on Kryndara had 2,742 underruns in three minutes,** headless and not measured against `main`
  (Checkpoint E).
- **At 20 and 25 BPM,** more robots land a bar late on a song's first bar after a one-bar gap (Task 16).
- **No spell starts or ends partway on Kryndara at its own tempo.** Its own tempo is 89 BPM, so Checkpoint C's Look
  is pointed at (4, 18) at 80 BPM, and it is his.
- **The lore label "Drift Reach"** still suggests the journey (Task 39).

### 8.6 Backlog 98

**Not seen.** No run dragged the tempo up across an outro, the drag backlog 98 needs. The nearest was a drag down
(look 7 above), and its outro had groups out throughout. As §1.12 said, the cause is untouched: a robot recalled on
the old forecast keeps its moves. Backlog
[98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars) stays open.

### 8.7 The five-axis review (2026-12-05)

`code-review-and-quality`'s five axes, run on Tasks 1 to 45 at `35e85d50`. The verdict was approve. 43 conditions in
the new code were flipped one at a time: 41 failed a test, one changes nothing (a borrower's neighbour laid on the
wrong side gives the same groups), and one was a real gap.

**His answer to its one question: A, "keep it".** The spec did not say whether the level behind (§1.9) reaches a
robot nothing else moves. It does, and that is now the rule: Solo plays a robot as it sits in the mix.
- **A soloed robot** takes no station fade, so it follows its group's level wherever its group goes: at a bar line
  it moves 6.5 to 10 dB as its group goes from in front to behind or out, or back.
- **A late robot,** still swimming home with no fade yet after the next section starts, comes back up to its full
  Volume on that bar line. The sims count none.

B, which he did not pick, would have played both at the robot's own Volume.

**Built from it, at his word ("add the test and fix the nits"),** each its own commit:
- **The gap's test.** On a world's first step a quiet robot behind takes its first floor lift and its level behind
  together; `takeBusLifts` keeps the lift a point. `AudioEngine.floor.test.ts` now pins it, and fails with the line
  cut to the floor's `first` alone.
- **The rating brackets are written once.** `sectionGroups.ts` exports `BRACKET_TOPS`, `bracketOf`, `bracketFloor`
  and `placeInBracket`; `ownOddsAt` is the straight line on `placeInBracket`, and the busy run imports them in place
  of its copies.
- **`partsAt` works out a bar's shares once a call,** not once a group.
- **`runEnd` is none** for a robot with no spell in the first section, as `spellOf` and `entranceOf` are. It had
  thrown on a `!`. Neither caller asks it that.

**Left, not asked for:**
- `AudioEngine.ts` is 2,058 lines. The measure read (`MeasureRead`, `readsForMeasure`, `sectionOn`, `readOn`) could
  move under `audioEngine/`, as `busLifts.ts` did in roadmap 99.
- `busyRun.ts`'s header says it uses no Tone, but `regenerateMelody` brings the engine in. It runs only in the sketch
  harness and its tests.
- The PR is 59 commits, because of Q1's one branch; it reads phase by phase.
