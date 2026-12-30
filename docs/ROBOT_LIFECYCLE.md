# Robot Lifecycle Specification

Source of truth: [`src/systems/robotSystems.ts`](../src/systems/robotSystems.ts) (battery and docking,
on the measure tick), [`src/systems/workLoop.ts`](../src/systems/workLoop.ts) (what a robot is doing on
screen, on wall-clock time: work sites, going out of sight and coming back) and
[`src/systems/stageCues.ts`](../src/systems/stageCues.ts) (the `'16n'` tick that brings the music's time
to the work loop).

Robot Lifecycle (Roadmap Phase 7) replaced the dynamic spawn/despawn/persistence machinery that
existed through Phases 4–6 as test scaffolding. A locale's roster is created once, in full, at
locale load. Every robot cycles between `Docked` and `Active` for the rest of the session, sent out
by the song form (roadmaps 97 and 100, below). Nothing is ever removed from the roster.

The Song Form (Roadmap 97, [spec](specs/SONG_FORM.md), [plan](tasks/SONG_FORM.md),
[SONG_SYSTEM.md](SONG_SYSTEM.md)) decides who is out: a world plays songs built from sections, each
section lays out its **groups** from the companies on its first bar, and each measure the step writes
every robot's two moves from the section playing and the sections to come. Since roadmap 100 ("How
busy", [spec](specs/HOW_BUSY.md)) a section's own group, the group in front, is out for all of it,
and the groups behind for their **spell** of it, which the rating on the section's map sets. A group
comes out and goes home whole: recalled together, its sound ending on one bar line (the section's, or
its spell's) as the next group lands; the battery is a gauge that follows the
moves. Since roadmap 101 (the catalogue, [spec](specs/THE_CATALOGUE.md)) a song may end thinning, its
groups going home one after another, or under a master fade, the fleet called home while the sound
sinks, and a break of two bars at the least lies between songs
([The endings and the break](#the-endings-and-the-break-roadmap-101)). Before it, from
2026-11-20 (roadmap 94, [spec](specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md)), each group (a company,
or one freelancer) came and went on its journey's turns by a plan drawn ahead, and the last group out
stayed; until then a robot was recalled when its own battery reached 10 and undocked when it reached
100, each member of a company on its own cycle.

Robot Jobs (Roadmap Phase 43, [spec](specs/ROBOT_JOBS_AND_STATIONS.md)) split what a
robot *is* from what it *looks like it's doing*. J1 renamed the docking states, made the drain flat,
took the job out of the replay and routed every visual consequence of a transition through one seam,
`onLifecycleChange`. J2 points that seam at the **work loop**: robots go to buildings that are ready
for their job and work there. The random wandering and the off-screen dock spot are gone (see "Removed
in Phase 43" at the end). J3 added the remaining job moves
([ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md#job-moves)) and J4 the second robot row, so background
buildings host work too ([ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md#layer-switch)); neither changes
either state machine.

Robots Out of Sight (Roadmap 107, [spec](specs/ROBOTS_OUT_OF_SIGHT.md)) changed where a robot goes
when it is not out: nowhere special. It works until its music ends, finishes its job, powers down and
swims behind the scenery or past the edge of the world, and it comes back by sliding out from there in
the bar before it is heard ([Out of Sight](#out-of-sight-roadmap-107)). The music leads and the picture
follows: a group's sound ends together on a bar line, then its robots leave the picture one by one. The
docking machine's transitions are as they were.

## Core Principles

1. **Fixed roster, created once**: every locale spawns exactly `MAX_ROBOTS` (12) robots at load — no dynamic spawn scheduler, no manual spawn action, no removal.
2. **Two state machines, two clocks**: `Robot.docking` (Docked/Undocking/Active/Recalled) is driven by the song form and ticks once per measure. `Robot.activity` (offstage/emerging/transit/working/waiting/powering-down/leaving) is the work loop's and runs on wall-clock GSAP time. The docking machine never reads `activity`, and neither does audibility (rule 6). The visuals read `docking`: the stage cues act on it, and the work loop checks it where a leg ends, so the picture converges on the lifecycle however far behind it falls.
3. **The song decides; the battery is a gauge** (roadmap 97): each measure a robot's exit and entrance are written from the section playing and the forecast of the sections to come (see "The song decides who is out"), and the docking machine moves on them. The battery follows: it falls in a straight line to 10 on the bar line after the exit and rises to 100 on the entrance (see "Battery"). It is never the cause of a recall or an undocking. The job, the site and the position are live visual state; nothing in the lifecycle reads them.
4. **Measure-quantized transitions**: every docking change is evaluated once per measure via BeatClock — never `setTimeout`/`setInterval`. The step reads the tempo and the world's key, both handed in, and the song, carried from step to step, and nothing else outside the roster. This is what makes the battery, the song and the docking headlessly replayable — see "Deterministic Replay" below.
5. **One seam to the visuals**: the tick writes docking and battery, then calls `onLifecycleChange(localeId, robotId, to)` for the transitions that have a visual consequence. It never starts a swim, writes a position or picks a job itself.
6. **The dock mutes; Solo beats it**: a `Docked` or `Undocking` robot is silent because of its docking (`isDockMuted(docking)` in `src/utils/robotAudibility.ts`), never because of its `audioMode`, and whatever its `activity`. The silence begins on the bar line it docks on ([specs/ROBOTS_OUT_OF_SIGHT.md](specs/ROBOTS_OUT_OF_SIGHT.md) §1.13 step 2): a `Docked` robot finishing its job, powering down or swimming off is silent, and so is an `Undocking` one sliding out. A `Recalled` robot is heard until its hold, and an `Active` one wherever it is, a missed cue's half bar included. The dock stops new notes; one still sounding on the bar line rings out its own release. `audioMode` is the user's alone (Robot Options' and the company screen's Monitor Mode: Auto, Mute, Solo, Highlight; Auto is `'none'`), and nothing in the lifecycle writes it, so a Solo, Mute or Highlight survives every dock and undock (Crawford, 2026-11-11; until then the landings wrote `'mute'` and `'none'` over it). A soloed robot is heard even while docked and out of sight (the body doesn't show for it); Auto and Highlight never make a docked robot heard. A Highlight counts only while its robot is heard: one docked, silenced by another robot's Solo, or standing by is not in the live Highlight set the Audio Load budget pushes, so it dips nobody (backlog 81, [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget)). The melody stays registered the whole time, exactly like an `Active` robot's. The `AudioEngine` voice does not: the Audio Load budget stands every muted robot by — muted by the user, or by the dock unless soloed — so the voice is released after its last note and rebuilt when the budget admits the robot again (backlog 67's G1, [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget)). The rule is enforced at the note trigger (`isRobotAudible` in `triggerWithCap`).
7. **Animation never touches audio**: every work-loop timeline callback calls only work-loop functions or store writes, never `AudioEngine` (the Strict Separation guardrail). The stage cue tick, a Transport callback, may call both. Animation speed doesn't follow the music, with three exceptions: a job's length is read from the tempo when it starts (`jobDuration(bpm)`), a robot going home waits until its bar line is heard before its own pause, and a robot coming back is timed to the bar (the slide out and its power-up end as the entrance is heard; a missed cue's take half a bar).
8. **A pause freezes measures; the day runs**: the power rocker pauses the world rather than tearing it down (`docs/specs/OFF_SCREEN.md` assumption 5; [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#power-is-a-pause)). The AudioContext is suspended, so the measure tick, and with it the song, the battery gauge, the transition hold, the chords and each group's fullness, stop where they are and continue from there on resume — a replay by elapsed measures is unaffected, since no measure elapsed. The work loop's clock is shifted by the paused span and its `'world'` timelines are paused in place, so every robot is where it was and every site cooldown means what it did. The in-world day is wall clock (`DAY_DURATION_MS` from `dayStartTimestamp`) and is never gated: the light moves on while the tablet is off, and a world resumed after ten minutes resumes into a later hour.

## Data Structures

```typescript
// src/types/Robot.ts
const DockingState = {
  Docked: 'docked',
  Undocking: 'undocking',
  Active: 'active',
  Recalled: 'recalled',
} as const;
type DockingState = (typeof DockingState)[keyof typeof DockingState];

const JobType = {
  VentExtraction: 'ventExtraction',
  AcousticSurvey: 'acousticSurvey',
  StructuralInspection: 'structuralInspection',
  FluidMonitoring: 'fluidMonitoring',
  Salvage: 'salvage',
  Maintenance: 'maintenance',
} as const;
type JobType = (typeof JobType)[keyof typeof JobType];

/** The work loop's live visual state. */
type RobotActivity =
  | 'offstage' | 'emerging' | 'transit' | 'working' | 'waiting' | 'powering-down' | 'leaving';
```

The docking names were inverted before Phase 43: `Docking` meant *leaving* the dock and `Departing`
meant *going back to it*. They are now `Undocking` and `Recalled`; the transitions and holds are
unchanged.

Fields on `Robot`:

```typescript
docking: DockingState;
/** Measure at which an Undocking/Recalled hold ends. Undefined when Active. Kept when Docked, as the bar line it was
 *  due to dock on, which the stage cues time its going home from; no deadline. */
dockingHoldUntilMeasure?: number;
/** 0-100, fractional. A gauge: falls while out, rises while home. Seeded at spawn. */
batteryLevel: number;
/** The measure this robot next lands Active on: the first bar of its first spell to come. Set while home, written
 *  again from the form every measure. */
entersAtMeasure?: number;
/** The last bar of its run; its sound ends on the bar line after. Set while out, written again
 *  from the form every measure. */
exitsAtMeasure?: number;
/** Taken with a site (chooseNextSite) and kept across sites until none ready hosts it. Undefined
 *  until the first site; stale while out of sight. */
job?: JobType;
/** Set at spawn ("Roster Creation"), the work loop's after that. */
activity: RobotActivity;
/** The actor id of the work site the robot holds (heading to or working at). */
siteId?: string;
/** The gem canvas's top-left in the scene. Written by the work loop on every leg's arrival. */
position: Vec2;
```

All of these are plain JSON. None of `job`, `activity`, `siteId` or `position` is
replayed or saved in a session (see [SESSION_STORAGE.md](SESSION_STORAGE.md)). The two move
fields are live lifecycle state like `docking`: replayed, never saved, linked or shown; a loaded
world starts again from "Roster Creation". So is the locale's song (`Locale.song`, a `SongState`:
the song's number and the section playing as it was laid out, its map and its groups with their
spells included), which the tick writes on the measure
a section begins ([SONG_SYSTEM.md](SONG_SYSTEM.md#what-is-worked-out-and-what-is-remembered)). Timelines, site cooldowns and DOM refs live outside the
store.

## The Docking State Machine

```
        measure ≥ entrance − 1
Docked ─────────────────────▶ Undocking
  ▲                              │
  │                              │ hold: the entrance
  │                              ▼
  └─────────── Recalled ◀────── Active
   hold: the bar line     measure ≥ exit − lead
   after the exit
```

The step is `stepSongLifecycle(roster, song, measure, env)` (`robotSystems.ts`, roadmap 97), `env`
the tempo, the world's key and the theme's song bands (`SongEnv`), the song carried from step to
step; it returns
`{ roster, song }`. One pass over a working copy in roster order, pure: the song moves on first
(`stepSong`), the forecast of the sections to come is read once, each robot's two moves are written
from them (see "The song decides who is out"), each robot moves at most one state, and each battery
steps its gauge.

- **`Docked` → `Undocking`**: the measure before a `Docked` robot's entrance (`entersAtMeasure`),
  holding until the entrance. `Undocking` is a real held state, and a silent one: `beginUndocking`
  writes the hold only and calls no seam. The stage cues see the state, and the robot slides out into
  view during the bar (see "Coming back").
- **`Undocking` → `Active`**: on its hold, the entrance; the entrance is spent.
- **`Active` → `Recalled`**: the lead before its exit (`exitsAtMeasure − recallLeadBars(bpm)`), held
  until the bar line after its exit. `beginRecall` writes the docking state and hold, then calls
  `onLifecycleChange(…, 'recalled')` (see "Recall" below). Every member of a group whose run ends on
  one bar is recalled on the same measure.
- **`Recalled` → `Docked`**: on its hold; the exit is spent and the hold is kept, for the stage cues.
- **The holds**: an `Undocking` robot's is its entrance; a `Recalled` robot's is the bar line after its
  exit, so its sound can end there (see "Recall"). A move that is overdue (a company edit or a tempo
  jump read on the bar line, a hand-built robot) holds until the next measure, never fires twice in
  one tick. No visual's duration governs a landing: every robot lands on `Docked` still in view, and
  leaves the picture after it.
- **Never silent inside a song, silent in the break.** There is no stay: inside a song every section
  has its group in front out for all of it, so nobody has to be kept out, and the break after a song
  (the gap, in the code) has nobody out, so every robot out goes home on the song's last bar line:
  after an outro or a master fade all together, after a thinning fade the group in front alone, the
  others home already. The rule reads company membership only, never `audioMode` or the Audio Load budget. At a
  steady tempo the always-on song sim holds both halves over the grid; a tempo drag upward can leave
  an outro with nobody out for two bars (backlog
  [98](todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars), not fixed by
  roadmap 100; an outro with more than one group out is harder to empty).
- **A tempo change** (spec §1.12): nothing is rescaled. The section playing keeps its bars, hold and
  groups' spells, in bars; the lead is read in bars at the new tempo on the next tick, and the next
  section is laid at the tempo on its first bar (its hold, and its spells' edges and least in bars).
  A big jump upward late in a section can recall a robot with less than the lead left: it still docks
  on the bar line after its exit, and is silent from there. A `Recalled` or `Undocking` robot keeps its hold. A
  borrower is laid fresh beside its neighbour, so a drag inside the section before it can change which
  groups it has out and call a group back out for it.
- **A company edit** (spec §1.12): the section playing keeps its groups, so a moved robot stays where
  it is, out or home. The moves read the forecast, laid from the companies as they now stand, so the
  edit reaches the sections to come on the next tick. An edit in a section's last 24 seconds is put
  right on the bar line, which reads the companies fresh: a robot already `Recalled` that the new
  groups want keeps its hold, lands `Docked` and comes straight back out, a state a measure (on
  screen it is called back, if it is still in view), and one left `Active` that they do not
  want leaves at once, recalled on that tick and held the lead and one bar.
- **Landing effects** (`landOnActive`/`landOnDocked` in `robotSystems.ts`) are where audio and
  docking authoritatively change; each then calls the seam.

### The song decides who is out (roadmap 97)

The form is [`src/engine/songForm.ts`](../src/engine/songForm.ts), pure; what a setlist, a section,
a group and a spell are, and the tables, are in [SONG_SYSTEM.md](SONG_SYSTEM.md#how-busy-roadmap-100).
The step reads two things of it: the section playing, as it was laid out on its first bar (its first
bar, bars, hold, map, take and groups, each group with its spell), and the forecast, the sections
after it through the next song's first, laid out as they would be at the tempo, the companies and
the theme now. From those it writes each robot's two moves every measure (`writeSongMoves`), reading a
robot's spell in a section with `spellOf`:

| Robot | Its move |
|---|---|
| `Active`, inside its group's spell on the measure | `exitsAtMeasure` is the last bar of its **run** (`runEnd`): its spell's last bar, and on through the next section's spell while one ends on its section's last bar and the next starts on its section's first |
| `Active`, outside any spell on the measure | It leaves at once: the exit it has if that is sooner, or the lead from now |
| `Docked`, inside its group's spell | `entersAtMeasure` is the next measure |
| `Docked`, with a spell to come | `entersAtMeasure` is that spell's first bar (`entranceOf`): later in the section playing, else the first in the sections to come; none if there is none |
| `Undocking` or `Recalled` | It keeps its hold and its moves |

- **A group comes out and goes home whole, on one bar line:** a section's bar line, or its spell's.
  At a boundary the leaving groups are recalled the lead before the section's last bar and land
  `Docked` on the bar line after it, as the arriving groups, which began `Undocking` one bar before,
  land `Active`. The leavers fade to that bar line together or play out to it together, by the exit's
  roll (see "The stage cues").
- **A join partway.** A group behind whose spell starts partway is laid on the section's first bar,
  and a spell never starts inside the lead of it (`SPELL_EDGE_SECONDS`, 24 s), so the group has its
  24 seconds and its bar of undocking: it begins `Undocking` the bar before its spell and lands
  `Active` on its first bar, whole. A join on a section's first bar is in the forecast, as any
  boundary is. A join may fade in on the bus; the lifecycle does not know
  ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md)).
- **A leave partway.** A group whose spell ends partway is recalled the lead before its spell's last
  bar and lands `Docked` on the bar line after it, as the others play on. It has no fade of its own:
  the exit's roll ends its sound, as for every robot going home.
- **A robot out in two sections in a row stays out** when its spell runs to the first section's last
  bar and its next spell starts on the next section's first: a verse company plays through the verse
  outro, and a group behind out to a chorus's end plays the outro and then goes home.
- **Somebody is always out over a join inside a song** (roadmap 102, Task 40b). Where none of the
  groups out on a section's last bar would be out on the next one's first, the first of them (the
  group that was in front) plays on into it as a group behind, for `SPELL_MIN_SECONDS` (36 s) at the
  least, so its run goes over the join, and then leaves partway as any group behind does
  ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-groups-a-section-has-out)). Only a song's last section goes
  home to nothing, into the break.
- **Nobody comes out for a connector** (roadmap 102). The shapes hold no small sections now (the
  opener `intro · chorus · verse · chorus · outro`, `two-verses` `intro · verse · chorus · verse ·
  chorus · outro`, `bridge` `intro · verse · chorus · bridge · chorus · outro`, `back-to-verse`
  `verse · chorus · verse · outro`); a small type is laid only at a join, as a connector of two to
  four chords ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-joins-and-the-connectors)). A connector is a
  borrower: one named for the section it leaves (`verseOutro`, `chorusOutro`) has that section's
  groups out, so they play on through the join and go home on its last bar line or play on into
  the next; one named for the section it arrives at (`verseIntro`, `chorusIntro`) has the arriving
  section's groups out, so they come out on its first bar line, early. Its groups are its
  neighbour's on the bar beside it, read from the companies as they stand on its own first bar, so
  the moves treat it as any section. The song sim holds it over the grid: every bar of a connector
  has its neighbour's players out.
- **The ending** needs nothing of its own: the break has nobody out, so every run ends on the song's
  last bar. The next song's first groups begin `Undocking` on the break's last bar.
- **The lead** (`recallLeadBars`): `RECALL_LEAD_SECONDS` (24) in bars at the tempo, rounded up: 2,
  4, 6, 10 and 20 bars at 20, 40, 60, 100 and 200 BPM.

### The endings and the break (roadmap 101)

Roadmap 101 ([spec](specs/THE_CATALOGUE.md) §1.7, §1.11 to §1.13) added two endings and fixed the
break. The docking machine and the recall lead are as they were, and neither ending
has a docking rule of its own: each is spells, laid by the song form
([SONG_SYSTEM.md](SONG_SYSTEM.md#a-songs-roll-its-ending-and-its-doubled-chorus)), and the moves
table above writes them.

- **A thinning fade sends the groups home one after another.** The ending chorus has out the groups
  the section before had out on its last bar (`endingGroups`). The group in front's spell runs to the
  song's last bar; each group behind's ends on a chord change of its own, the last laid first. Each
  of those is a leave partway: the group is recalled the lead before its spell's last bar (for the
  first to leave, that can be before the ending begins), plays on, and lands `Docked` on the
  bar line after it as the others play on. The groups dock on different bar lines, so each has its own
  roll of the exit. The group in front goes home on the song's last bar line.
  Seen on Kryndara at 89 BPM: three groups of four recalled on measures 24, 36 and 46, docked on 34,
  46 and 56.
- **A master fade calls the fleet home under the fade.** Every group's spell runs to the song's last
  bar, so every robot out is recalled the lead (24 s) before it and lands `Docked` on the bar line
  after it, the break's first: the bar line the song's share reaches 0 on. Everyone is at work through
  the whole fade, recalled or not, and no robot stops playing before it is docked; they leave the
  picture in the break. The fade is on every robot's bus
  ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#the-songs-share-the-master-fade-roadmap-101)), not robots leaving.
- **The break is two bars at the least** (`gapBars`: five seconds in whole bars, never under
  `GAP_BARS_MIN`). The machine moves one state a measure: a robot whose run ends on a song's last bar
  lands `Docked` on the break's first bar line and needs a bar of `Undocking` before it is `Active`
  again. The next song's first groups begin `Undocking` on the break's last bar and land `Active` on
  the song's first, whole. When the gap could be one bar (20 and 25 BPM before roadmap 101), a robot
  out on both sides landed a bar late, and 345 and 223 of 540 first bars came out thin; now 0 at every
  tempo the song run plays.
- **The picture runs into the break, and past it.** Robots leave after they dock, so the break is when
  they are seen going, and some are still in view when the next song's first note sounds (the counts are
  in "Headless Sims"). They are silent.
- **Found and left** (the plan's browser runs, [Task 29](tasks/THE_CATALOGUE.md#task-29)): backlog
  [98](todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars) can reach an ending
  chorus too, since it borrows as the outro did; the runs did not see it.

### A singer's spell (roadmap 103)

A song's singers ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-singers-roadmap-103)) are laid beside its groups
(`LaidSection.singers`), each with a spell, and **the docking machine reads a singer's spell as a group's**: `spellOf`
answers a group's, then a singer's, and `runEnd` and `entranceOf` follow through it. The moves table above is
unchanged, and `robotSystems.ts` has no singer code. A singer is in no group of the song it sings (the groups are dealt
from the roster without it), so it has one spell in a section.

- **An entrance.** A chorus or bridge singer's spell starts on its section's first bar, so it begins `Undocking` the
  bar before and lands `Active` on the bar line, whole: a second voice arriving is seen. Seen on Kryndara at 89 BPM
  (`pin=cast:three`): the chorus singer `undocking` on measure 15, `active` from 16.
- **An exit.** A spell that ends on its section's last bar is recalled the lead before it (`recallLeadBars`) and lands
  `Docked` on the bar line after it, as a group does; one that runs into the next section's spell stays out. Under a
  thinning fade the singers that do not sing the tune leave with the first group to go, or halfway through; the tune's
  singer goes home on the song's last bar line with the group in front. Under a master fade every spell runs to the
  last bar and the singers are called home with the fleet.
- **The main singer's run** is the whole song: its spell is the whole of every section, so `runEnd` carries its exit
  over every join to the song's last bar, and it lands `Docked` on the break's first bar line with everyone else (the
  break has nobody out) and begins `Undocking` on the break's last bar for the next song's first. So in a song with a
  singer laid somebody is out on every bar of it.
- **The song start.** A world opens with its main singer out: `generateSongStart` starts it `Active` at 100 with its exit
  at the end of its run, read through the forecast. A singer the opener has not out (the chorus singer, in an opener
  that has no chorus on its first bar) starts `Docked` at its seeded battery, its entrance the first bar of its first
  spell, read with `spellOf`. The start carries singers by roster index (`StartSinger`).

Held by `spawnSystem.songStart.test.ts` (the start with its main singer) and `lifecycleSim.test.ts` (a singer is out on
every bar of its spell and home on every other, at 60 and 120 BPM over the song sim's 121 worlds).

### The plan (roadmap 94)

History. From 2026-11-20 until roadmap 97 the two moves were drawn ahead by a plan
(`shiftPlan.ts`): each group (a company, or one freelancer) left and came back on turns of its
journey (`journeyTurns`), in out and home windows written in bars at 60 BPM, scaled by the tempo and
by its founder's battery size, with group or drifting exits, together or staggered entrances, a
rescale of each move's aim on a tempo change (`shiftBpm`, `entersAim`, `exitsAim`), and the last
group out staying whole so the fleet was never silent. The step was `stepShiftLifecycle`. Roadmap 97
removed the plan, its step, its start and its constants (Tasks 37 to 40). Its spec is
[specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md](specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md), and
its numbers are in [its plan's Results](tasks/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md#results).

## The Activity State Machine

`Robot.activity` is the work loop's ([`workLoop.ts`](../src/systems/workLoop.ts)), on wall-clock
time. An arrow is the end of a GSAP leg, a stage cue or a seam call:

```
                      ┌────────────── next() ─────────────┐
                      ▼                                   │
'emerging' ──▶ 'transit' ──────────────▶ 'working' ───────┤
    ▲                 ▲                                   │ (no site ready)
    │                 └── next() ── 'waiting' ◀───────────┘
    │
    │ emergeOnBar                          goHome, from any of the four in view
    │ (Undocking)                          (Docked; a job is finished first)
    │                                                     │
    │                                                     ▼
'offstage' ◀──────────── 'leaving' ◀──────────── 'powering-down'
```

| Activity | What the robot is doing | Ends when |
|---|---|---|
| `'offstage'` | Hidden (`autoAlpha: 0`) behind cover, past the edge, or below the world where it spawned | the cue's `emergeOnBar`; the seam's `'active'` (the missed cue) |
| `'emerging'` | Sliding out into view, or, at the end of its slide or called back, standing still until it is `Active` | `Active` with its slide over → it sets off |
| `'transit'` | Swimming to a site's `park`, holding the site (or to the nearest `park` with nothing held, when no site was ready as it came out); first, after a slide out, to its stop-off | arrival → `'working'` (with nothing held → `next()`; at the stop-off → on to the `park`) |
| `'working'` | Its job timeline: bob, orbiters detach, work, reattach | the timeline ends → release → `next()` |
| `'waiting'` | No ready site: one finite bob of `WAIT_RETRY_SECONDS` (2 s) | the bob ends → `next()` |
| `'powering-down'` | Going home and no longer working or moving: its pause, lit, then its power-down | the power-down ends → `'leaving'` |
| `'leaving'` | Swimming off, dark, behind cover or past the edge | the swim ends → `'offstage'` |

`Recalled` is in none of this: a recalled robot takes sites and works as an `Active` one does. A robot
called back while going home leaves `'powering-down'` or `'leaving'` for `'emerging'` where it stands
(see "Called back").

## The Visual Seam

`onLifecycleChange(localeId, robotId, to: LifecycleChange)` (`workLoop.ts`;
`LifecycleChange = 'recalled' | 'active' | 'docked'`) is the only way the measure tick reaches anything
visual. (The stage cue tick is the other caller of the work loop: see "The stage cues".) `robotSystems.ts` imports it from `./workLoop`, and `robotSystems.test.ts` pins that import
as the tick's only route to visuals. It is called after the transition's own store writes have
landed. `Undocking` has no call: its slide out is the stage cues'. A call for a locale other than the
running loop's, or with no loop running, does nothing.

The tick is a BeatClock subscriber, not a GSAP callback, so calling into animation code from it is
allowed (Strict Separation forbids the reverse: GSAP callbacks calling `AudioEngine`).

| `to` | What the work loop does |
|---|---|
| `'recalled'` | Nothing. The robot works on until it is `Docked`. |
| `'active'` | Still going home (no cue called it back): it gives that up and goes back to work (`backToWork`). `'offstage'`: the missed cue (`missedCue`). `'emerging'`: mid-slide, nothing, since the slide's end sends it on; otherwise it sets off now (`sendOut`). Anything else: nothing. |
| `'docked'` | Nothing. The stage cues send it home. |

## The Work Loop

`startWorkLoop(localeId, { now?, rand?, backHosts? })` / `stopWorkLoop()` are an idempotent singleton
pair, like the lifecycle's. `now` defaults to `gsap.ticker.time`, `rand` to
`` Alea(`${localeId}:work`) `` and `backHosts` to `BACK_HOSTS_ENABLED`. A start reads the world's
eligible work sites once (`eligibleWorkSites`, keyed by actor id — unique within any one world), its
midground silhouettes and the cover in front of each robot row (`getRowCover`).

`next(robotId)` is the decision point, called as each leg ends:

- `'leaving'`: nothing — the swim off in flight decides.
- `'offstage'`: the missed cue if `docking` is Active, else nothing.
- Going home (`goHome` was called): its job has just ended, so its pause starts; already
  `'powering-down'`, nothing.
- `Undocking` and in view: it stands where it is, `'emerging'`, until it is `Active`.
- Otherwise, `Active`, `Recalled` or `Docked` alike, `chooseNextSite` (`siteChoice.ts`): keep the
  robot's job at the nearest ready site that hosts it; if none, switch to a job no other robot holds
  (`heldJobs`), weighted by its ready-site count, at its nearest ready site; if nothing is ready,
  `null` → `'waiting'`.

`heldJobs` counts a robot's job while it is out (`'emerging'`, `'transit'`, `'working'` or
`'waiting'`), whatever its docking, except that an `Undocking` one counts only while `'emerging'`. From
`'powering-down'` on it holds none. The choices themselves (the site, the hiding spot, where a slide
ends) are [`siteAndSpot.ts`](../src/systems/siteAndSpot.ts)'s, shared with the loop sim; `workLoop.ts`
holds the spot and starts the leg.

A site is **ready** when nobody holds it and its rest has run out. Leaving a site after working
there sets `readyAt = now + siteCooldown(n)`, where `n` is the world's eligible site count: `n` ×
`COOLDOWN_PER_SITE` (0.3 s), clamped to `COOLDOWN_MIN` (2 s) .. `COOLDOWN_MAX` (30 s). More
buildings, longer rest, so work spreads; few buildings, short rest, so robots don't starve. The
three values were pinned by the readiness sim below. One robot per site. The site state (`Map<siteId, { heldBy?, readyAt }>`) is module state, never Zustand: an
`Actor` write would re-render every factory layer. `getSiteState(siteId)` reads it, for tests and
diagnostics. `stopWorkLoop` clears it.

**A job.** In `'transit'` the robot swims to the site's `park` (`createSwimTimeline`, keyed
`swim-${id}`). On arrival `position` is written and it goes `'working'`: `buildJobTimeline` locks
its orbiters (`getOrbiterWork(id).lock()`), runs one `work-${id}` timeline lasting exactly
`jobDuration(bpm)` (10 s at 20 BPM down to 6 s at 200 BPM, the live tempo read at job start), and
in its `onComplete` unlocks them, releases the site with the cooldown and calls `next()`. The job
picks its moves (`JOB_MOVES`): Vent Extraction gathers and pulses, Acoustic Survey fans then rings,
Structural Inspection traces the outline, Fluid Monitoring traces the pipe then pulses at the valve,
Salvage carries and Maintenance rings with a spark flicker. The timeline itself is in
[ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md#job-timeline). The same timeline carries the job's decoration:
one `.robot__work` group in the robot's row, made when the job starts and removed when it ends or is killed
(animation only, nothing here changes) — [Job decorations](ANIMATION_SYSTEM.md#job-decorations).

**Coordinates.** Site `park`s are robot **centres**; `position`, and a hiding spot's `hidden` and
`short`, are the gem canvas's top-left. `robotCentre(robot, gem)` / `positionForCentre(centre, gem)`
(`animation/jobMoves/sceneToOrbiterLocal.ts`) are the only conversion. Body scale doesn't move
the centre (`g.gem` scales about it), so neither takes a scale.

**Settling.** A leg cut short mid-swim or mid-bob leaves the body ahead of the store's `position`
(the last leg's destination). Before the next leg starts, the body's GSAP `x`/`y` is written back
to `position` if it is more than 0.01 u off.

**Two robot rows** (J4). With `backHosts` (`BACK_HOSTS_ENABLED`, true), background buildings host
too, and a robot working at one is drawn in the back robot row, behind the midground, at
`BACK_LAYER_SCALE` (0.75); `Robot.layer` says which row. A leg into the other row splits at a
switch point clear of every midground silhouette, where the robot's row is written (`layer`; no
re-mount) under a 1 s dissolve; a ready site whose leg has no such point sits out that decision (it is offered as
not ready). A robot goes home in the row it is in, and comes out in its first site's row, written while
it is still hidden, so neither needs a switch point. `layer` is live
visual state like `activity`. The mechanics are in
[ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md#layer-switch).

**No body.** A robot with no mounted body gets keyed, target-less timelines of the same length
(travel time, `jobDuration`, the wait, the slide), so `stopWorkLoop` can still kill them. It has no
power handle either, so its power-down is the wait alone.

**Pause.** `pauseWorkLoop()` / `resumeWorkLoop()` (`docs/specs/OFF_SCREEN.md` assumption 4) freeze and
release the loop's clock without stopping the loop: `now()` is the base clock (`gsap.ticker.time`, or the
injected `now`) less every paused span, and while paused it returns the moment the pause began. So a
`readyAt` stamped before a pause is honoured after it as if no time had passed, two pauses accumulate,
and `startWorkLoop` / `stopWorkLoop` reset the offset. Only the clock: the loop's own timelines pause
through their `'world'` scope in `timelineMap`, which `powerController.pause()` drives beside this call
([ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md#timeline-registry)). The `gsap.ticker` follow listener keeps
running through a pause and copies a frozen body's position, a no-op. Both are idempotent and no-ops with
no loop running.

**Every callback is guarded by run identity**: a leg that ends after a stop or a restart writes
nothing.

## Out of Sight (Roadmap 107)

A robot that is not out is hidden behind the scenery or past the edge of the world, wherever that
happened to be when it left ([spec](specs/ROBOTS_OUT_OF_SIGHT.md) §1.3, §1.6, §1.13 to §1.17). No
building belongs to it and nothing is assigned: each trip finds its own spot.

### The stage cues

[`stageCues.ts`](../src/systems/stageCues.ts) is a `'16n'` repeat (`startStageCues` / `stopStageCues`,
beside the work loop). It is a Transport callback, so it may call both the engine and the loop; the loop
never calls the engine and reads no Transport time. On each sixteenth it first cancels the exit fade of any
soloed robot that has one recorded (`AudioEngine.cancelExitFade`), whatever its docking: mid-fade while
`Recalled`, or once it is home, where the record would hold its bus at 0. Solo beats the dock (rule 6), and
taking the Solo off starts no second fade. Then it does three things:

1. **The exit's roll**, for a `Recalled` robot on its hold's last bar (measure hold − 1). On the first
   tick that sees that bar with `EXIT_FADE_MIN_STEPS` (8, half a bar, inclusive) or more sixteenths left,
   the exit is rolled: `` Alea(`${localeId}:exit-fade:${hold}`) `` under `EXIT_FADE_ODDS` (0.5) fades the
   robot's bus to 0 on the bar line (`AudioEngine.scheduleExitFade`). Otherwise it plays to the end and
   its last note rings out. The key is the bar line's, so robots leaving together all fade or all play
   out. A soloed robot gets no fade. The fade is the sound's alone: nothing moves with it.
2. **Going home**, for a `Docked` robot not `'offstage'` and not already going home (`goingHome`): it
   calls `goHome` once, with the seconds until its hold's bar line is heard and the leave's draws.
3. **The slide out**, for an `Undocking` robot that is `'offstage'`, or still in view and going home: it
   calls `emergeOnBar` once, with the seconds until its entrance is heard and, for the slide, its
   spread.

Seconds are counted to the bar line **as heard**: the tick runs ahead of its audio, so
`AudioEngine.secondsUntilHeard` is added. The exit's roll is seeded on the locale and the hold alone;
every draw below is seeded on the locale, the robot and the hold, each kind on a key of its own:

| Draw | Function | What it sets |
|---|---|---|
| `go-home` | `goHomePause` | the pause before powering down, 0 to `GO_HOME_PAUSE_MAX_SECONDS` (2 s) |
| `leave-way` | `leavesOtherWay` | whether it looks for cover the other way (`LEAVE_OTHER_WAY_ODDS`, 0.3) |
| `leave-to` | `leaveTo` | its band spot, if it leaves by the edge |
| `slide-out`, `slide-to` | `slideOutSpread` | the slide's wait and reach, and its stop-off |

### Cover

[`cover.ts`](../src/systems/cover.ts) answers where a robot can hide. For each robot row it keeps a mask
of the world in `COVER_CELL` (4-unit) cells, a cell solid when its centre is inside an opaque shape drawn
**in front of** that row: for the front row the foreground buildings, scenery and pipe bridges; for the
back row those, the midground's, and the ground. It is measured from the renderers' own output, built once
per placed world (`getRowCover`) and never stored in state.

`findHideSpot` finds the nearest position at which the robot's whole box, as drawn, is over solid cells and
clear of the spots other robots in that row hold. The world's nearer side edge wins instead when there is
no cover, or when its distance is under `EDGE_PREFERENCE` (0.5) times the cover's. The answer is `hidden`
(fully out of sight) and `short` (the nearest clear position on the way back out). A cover spot is held by
the robot using it: from the start of its swim off until `'offstage'`, and from the start of a slide out
until the slide ends. The edge is never held.

### Recall

The measure tick recalls a robot `RECALL_LEAD_SECONDS` (24, in bars at the tempo) before its exit. On
screen **nothing changes**: a `Recalled` robot goes on taking sites and working, and it is heard, until it
docks. A recalled company member keeps its seat (lead or chair) until then too, since the seats read the
same test (`isDockMuted`; roadmap 99,
[MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-company-melody-roadmap-99)).

### Going home

`goHome(robotId, seconds, pause, otherWay, to)`, on the tick that first sees the robot `Docked`. It is
silent throughout (rule 6).

1. **It stops taking work.** A working robot finishes its job at full length, and the site gets its usual
   cooldown. One swimming or bobbing stops where it is, and any site it held is released with **no
   cooldown**, since it never worked there.
2. **It pauses**, `'powering-down'` but still lit, until its bar line is heard or its job ends, whichever
   is later, then for its own `pause` more. So a group that docked together leaves one by one.
3. **It powers down** over `POWER_DOWN_SECONDS` (1): the body's power handle (`getPowerHandle` in
   `robotMotionRegistry.ts`) takes it to the battery dim's deepest look. The battery itself is untouched.
4. **It swims off**, `'leaving'`, in its own row, at the pace of any swim. Behind cover: one swim straight
   to `hidden`; with `otherWay`, to the nearest cover on the opposite side from the nearest, if there is
   any within `LEAVE_OTHER_WAY_REACH` (2) times its distance. By the edge: first to a seeded **band spot**
   (`bandSpot`) in the outer `LEAVE_BAND` (200 units) of the world's left, top or right, then out past the
   nearest of those three edges (`nearestExit`), never the bottom. A robot sent home by an adopt has no
   draws: it takes the nearest cover, or swims straight past the nearer side edge.
5. **It is gone**: `autoAlpha: 0`, its spot let go, `'offstage'`.

A robot may still be swimming off when the next song starts.

### Coming back

`emergeOnBar(robotId, seconds, spread)`, in the `Undocking` bar, for an `'offstage'` robot. It is silent
until it lands `Active`, in full view and fully lit as its first note is heard.

1. **Its first site is chosen now**, from where it hid (`chooseSlideOut`), held, and its job taken. With
   none ready it heads for the nearest site's `park`, holding nothing, and decides there.
2. **It is placed** at the hiding spot nearest that `park`, in the site's row, set dark, then shown.
3. **It waits** up to `SLIDE_OUT_WAIT_SHARE` (0.5) of the time it was given, then **slides out** over the
   rest, and powers up over the last `POWER_UP_SECONDS` (1, or the whole slide when that is shorter). It
   comes to rest past `short`, up to `SLIDE_OUT_REACH_MAX` (0.6) of the way toward its stop-off
   (`slideRest`), as far as a swim could carry it in the time. So a group cued on one bar line starts and
   stops apart.
4. **It sets off** (`setOff`), `'transit'`, once its slide is over and it is `Active`: by its **stop-off** (`stopOff`), a
   seeded point within `SLIDE_OUT_STOP_REACH` (300 units) of the `park` on each axis, and then to the site.

**The missed cue** (`missedCue`): an `Active` robot still `'offstage'`, such as one re-mounted mid-bar. It
slides out at once over half a bar, to `short`, powering up all the way and already heard, then goes to
work with no stop-off.

**Reduced motion** changes none of these moves; only the power-up and power-down lose the glow's flicker.

### Called back

A robot whose next entrance comes before it is out of sight turns round. `emergeOnBar` finds it
`Undocking` and still going home (`callBack`):

- **Finishing its job**: it finishes, still lit, then stands where it is, `'emerging'`.
- **In its pause**: it stands where it is, `'emerging'`, still lit.
- **Powering down or swimming off**: it stops where it is, `'emerging'`, its spot let go, and powers up
  in time for its entrance.

There is no slide. When it lands `Active` it chooses a site from where it stands. If it lands `Active` with
no cue having called it back (`backToWork`), it does the same at once, a dark one powering up over half a
bar.

**This is ordinary, not an edge case.** Robots leave after they dock and the break between songs is about
five seconds, so at 110 and 200 BPM hundreds of leaves are called back in the loop sim (see "Headless
Sims"). A **hidden tab** does the same: the browser slows GSAP while the Transport keeps ticking, so the
lifecycle runs ahead of the visuals. `workLoop.integration.test.ts` drives that at 200 BPM, by running the
Transport ahead of GSAP.

## Battery

Evaluated once per measure by `tickRobotLifecycle(localeId, measure)`, called from a
`subscribeToMeasure` callback registered by `startRobotLifecycle`/`stopRobotLifecycle`. The battery
is a **gauge** (roadmap 94, kept by roadmap 97, [spec](specs/SONG_FORM.md) §1.11): it follows the
two moves the form writes and never causes a move. After the transitions, each robot's level steps a
straight line to its target (`gaugeLevel`), read as the robot stood at the top of the tick, with the
moves the form has just written (so a robot landing this tick finishes its phase on its target):

| Robot (its docking at the top of the tick) | Each measure |
|---|---|
| Out (`Active` or `Recalled`) with an exit not yet passed, above 10 | a straight line to `BATTERY_CRITICAL_THRESHOLD` (10) on the bar line after the exit |
| Out with no exit, or at or under 10 | loses `BATTERY_EASE_SHARE` (⅛) of its level; never reaches 0 |
| Home (`Docked` or `Undocking`) with an entrance | a straight line to `BATTERY_FULL_THRESHOLD` (100) on the entrance |
| Home with no entrance yet (no spell to come for it) | gains ⅛ of what is missing; never reaches 100 |

So the battery falls on every measure a robot is out and rises on every measure it is home, holds
included, reads 10 as its sound ends and 100 as it comes out, and never jumps or sits still. With
the form known ahead it has a target nearly always. A tempo change or a company edit re-aims it by
itself, as the moves are written again.

```typescript
// src/constants/index.ts
BATTERY_CRITICAL_THRESHOLD = 10;  // the gauge's empty, on the bar line after the exit
BATTERY_FULL_THRESHOLD = 100;     // the gauge's full, on the entrance
BATTERY_EASE_SHARE = 0.125;       // the fall and the rise with no move to aim at, a share a measure
```

The battery is a plain fractional number: `localeStore.ts`'s `updateRobot` clamps it to 0–100 (and
drops a `NaN`) but does not truncate it, so the live tick and the replay hold the same value
between measures. Spawn's start batteries stay whole; only the tick makes fractions. The readouts
round it, and the body's dimming tiers read it as before.

### Battery size

History. From 2026-11-11 every robot drew one seeded `Robot.batterySize` at spawn, an even draw at
`'robot.batterySize'` on 0.67–1.5 (`BATTERY_SIZE_MIN`, `BATTERY_SIZE_MAX`). Until roadmap 94 it
divided both the drain and the charge of each robot, every member of a company on its own cycle of 27
to 53 measures; under roadmap 94's plan only a group's founder's size was read, to scale the least of
its out and home windows. The song form reads no size, so roadmap 97 removed the field, its draw and
its three constants (Task 40, spec Q5: "remove"). The old battery step (`stepRobotLifecycle`), its two
rates and its sims were removed on 2026-11-22 (roadmap 94 Task 27, on Crawford's yes).

### Why 6 — the drain sim (Phase 43 Task 2)

History: the rule the tick ran until roadmap 94. The step, the rates (`BATTERY_DRAIN_ACTIVE` 6,
`BATTERY_RECHARGE_RATE` 5) and the drain sim were removed on 2026-11-22 (roadmap 94 Task 27).

Before Phase 43 an Active robot drained `BATTERY_DRAIN_BASE` (2) plus a per-job surcharge (vent
extraction 1, acoustic survey 3, structural inspection 5, fluid monitoring 7). The job is live
visual state now and can't feed a replayed number, so the drain went flat. The value was measured,
not guessed: `stepRobotLifecycle` took an injectable `DrainRule`, and `lifecycleSim.ts`'s
`runDrainSim` replayed real seeded rosters on the districts 121-coordinate grid for 2000 measures
each under the old rule and three flat candidates. Pooled Active count per measure:

| Drain | Mean Active | p10 | p90 |
|---|---|---|---|
| per-job surcharge (retired) | 5.05 | 3 | 7 |
| flat 5 | 5.70 | 2 | 9 |
| **flat 6 (shipped)** | **5.14** | **2** | **8** |
| flat 7 | 4.60 | 1 | 8 |

Flat 6's mean is closest to the old rule's. Its spread is wider (p10–p90 2–8 against 3–7), which
Crawford accepted on 2026-10-07.

Since battery size and the stay-up rule (2026-11-11) the same three base drains, on sized robots on
the 0.67–1.5 band, measure:

| Base drain | Mean Active | p10 | p90 |
|---|---|---|---|
| flat 5 | 5.71 | 3 | 8 |
| **flat 6 (shipped)** | **5.10** | **3** | **7** |
| flat 7 | 4.66 | 2 | 7 |

The mean barely moves and the spread narrows (p10–p90 3–7 against 2–8). `lifecycleSim.test.ts`
pinned these rows until the removal.

## Landing Effects

**`landOnActive(localeId, robotId)`** — called when an `Undocking` robot's hold elapses:
1. Sets `docking: Active` and clears `dockingHoldUntilMeasure`. The docking state unmutes it; its
   `audioMode` is the user's and is left alone.
2. Calls `AudioEngine.cancelExitFade(robotId)`: a robot whose last exit faded sounds at its regular
   volume again, its bus ramping back over `EXIT_FADE_RECOVER_SECONDS` (0.5 s). A no-op with no fade
   recorded. `landOnDocked` does not call it.
3. Calls `onLifecycleChange(localeId, robotId, 'active')`.

Voice reservation and melody registration are **not** done here — every robot gets both once, at
spawn (`spawnSystem.ts`'s `spawnRobot`), regardless of docking state, and they stay put across
dock cycles. The docking state is the only thing that changes.

**`landOnDocked(localeId, robotId)`** — called when a `Recalled` robot's hold elapses:
1. Sets `docking: Docked` and keeps `dockingHoldUntilMeasure`: the bar line it was due to dock on, which the
   stage cues time its going home from (roadmap 107 Task 24j1). Docking mutes it; its `audioMode` is
   left alone.
2. Calls `onLifecycleChange(localeId, robotId, 'docked')`. **No position write** here — position is
   the work loop's.

No voice is released, no melody is unregistered and no melody is written here — the dock's mute is
the docking state alone, and the Audio Load budget releases the voice (rule 6).

**No melody changes at a docking.** Docking pitch drift (a re-roll of a quarter of a robot's notes
at every `Docked` landing, with the dock-cycle count it read) was removed by roadmap 92, the melody
journey ([specs/MELODY_JOURNEY.md](specs/MELODY_JOURNEY.md) §1.11): it ignored the robot's Note
Variance set, any composition edit wiped it, and it happened while the robot was silent. Since
roadmap 100 a robot's melody develops by its group's fullness on the bar, a pure function of the
laid section and the measure ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#fullness-roadmap-100)), so the
lifecycle has no part in it.

## Deterministic Replay (Roadmap Phase 20.5 — World Clock)

Battery, the song and docking are replayable headlessly — given a roster's seeded spawn state, the song
it started on, a tempo and a target elapsed-measures count, the exact end state a real measure-by-measure run would have
produced can be computed in a tight loop, with zero BeatClock subscription and zero
AudioEngine/GSAP side effects. This is the same "store the recipe, not the derived state" principle
melody's own base generation already follows (roadmap Phase 31). **Nothing the work loop owns is
replayed** (Phase 43): job, activity, site, position and robot row (`layer`) are live visual state on
wall-clock time, and nothing the replay computes reads them.

**`Locale.createdAtMeasure: number`** (`types/locale.ts`) — stamped once, at the same point
`dayStartTimestamp` is (`worldTransition.ts`'s `buildLocale`), reading `getCurrentMeasure()` at
that moment. Elapsed measures for replay purposes is always
`getCurrentMeasure() - locale.createdAtMeasure`; no per-measure counter is stored on the locale
(the old per-measure mirror on the locale was removed with the One Day Clock phase, roadmap 48).

**`SongLifecycleSnapshot`** (`robotSystems.ts`, roadmap 97) — the subset of `Robot` a replay reads
or writes, deliberately narrower than `Robot`: `id`, `docking`, `batteryLevel`,
`dockingHoldUntilMeasure`, `companyId` (the groups read it) and the two move fields
(`entersAtMeasure`, `exitsAtMeasure`). `toLifecycleSnapshot` builds it from a live robot.
`RobotLifecycleSnapshot` (`id`, `docking`, `batteryLevel`, `dockingHoldUntilMeasure`) is the narrower
shape the loop sim's scripted steps use. Phase 43 dropped `job`, `octaveRange`, `rhythmicDensity` and
`rhythmicMotifLength`, which only fed job scoring; roadmap 92 dropped `melody`, `dockCycleCount` and
`noteVariance` with pitch drift; roadmap 97 dropped `batterySize`, `compositionSeed` and the plan's
three rescale fields.

**`stepSongLifecycle(roster, song, measure, env): { roster, song }`** (`robotSystems.ts`) — one
measure's worth of transition for an entire roster, pure: "The Docking State Machine", "The song
decides who is out" and "Battery" above. `env` is `{ bpm, worldKey, bands, pin }` (`bands` optional,
Classic's when absent; `pin` the developer's `?pin=`, roadmap 101, absent on every world but a pinned
one on the dev server: [SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)). It mutates a local working
array in roster order and changes neither input. It takes no noise map and draws nothing: the song's
draws are the world key's own streams, worked out by `songOf`.

**`replayLifecycle(roster, song, fromMeasure, toMeasure, env)`** (`robotSystems.ts`) — calls
`stepSongLifecycle` once per measure from `fromMeasure + 1` through `toMeasure` inclusive, carrying
the song from step to step, at one tempo for the whole span; a no-op (the roster and the song it was
given) if `toMeasure < fromMeasure + 1`. The one caller-facing entry point for headless replay, kept
with no live caller (roadmap 97, spec Q5: "keep"). In practice always called with `fromMeasure` = the locale's own
`createdAtMeasure` — replay always fully re-simulates from roster creation, never resumes from a
mid-point checkpoint. The melody needs no replay: the melody of any measure is worked out from the
home melody, the robot's Max Intensity and company, the song, its laid section and the measure
([MELODY_SYSTEM.md](MELODY_SYSTEM.md#fullness-roadmap-100)).

**What replay does *not* reproduce, and why that's fine:** on-screen position, motion, the job and
the activity are not measure-snapshot state — there's no "position at elapsed measure N" to replay
*to*. A replayed world would hand the work loop a roster whose `docking` is correct, and the loop
converges on it the same way it does after a hidden tab: a Docked robot in view is sent home, an
Undocking one slides out, and an Active one decides from where it is, or comes out if it is hidden.

**No consumer wires this in yet.** Session Storage's `SessionPayload`, the shareable link (roadmap
Phase 21), and a future configuration scrubber (roadmap Phase 32) are all real candidates, but none
of them call `replayLifecycle` today — this phase is the foundation, proven by a dedicated test
(`robotSystems.test.ts`'s "prove-it: replay matches realtime on the song step") that a spawned
12-robot roster ticked into its second song and one `replayLifecycle` call from its start converge on
identical state, field for field, the moves and the song included, through two boundaries, an ending
and a gap — not a live UI feature.

A short, non-blocking audit of other timing-dependent systems (audio swells, LFO drift, ping
variance) — whether they're similarly replayable — is recorded in `docs/todo/backlog.md` item 17.
Short version: audio swells' trigger/target logic is already measure-seeded and safe the same way
robot lifecycle is; LFO phase is genuinely not (a real, continuous, wall-clock-driven oscillator,
by design) and would need a different, not-yet-built primitive if a future phase ever needs it.

## Headless Sims (`lifecycleSim.ts`, Phase 43)

`src/systems/lifecycleSim.ts` is pure: real seeded rosters, the real `stepSongLifecycle`, no store,
no BeatClock, no GSAP. It runs over `SIM_SEED_COORDS`, the districts tests' 121-coordinate grid. Its
roster, `buildSongSimRoster(noiseMap, env)`, is `generateSongStart`'s start and the opener's first
section, matching `spawnInitialRoster` robot for robot.

- **Song sim** (`runSongSim`, roadmap 97 Task 26) — each world's roster stepped at a steady tempo
  through its opener and one whole setlist, gaps included, a frame a measure, its sections laid in the
  bands handed in (Classic's with none). Always on, over the grid at 60 and 120 BPM: every bar of a
  section has a group out on it and somebody out, nobody is out in a gap, and (roadmap 102) every bar
  of a connector has its neighbour's players out. `tallySongRun` and
  `formatSongReport` turn the frames into the song run's rows (song lengths by shape, the opener's
  seconds to its chorus, the robots each section type has a spell for, the chorus against the verse,
  shares of bars out, the seconds out before a robot turns for home), which `npm run sketch:songs`
  prints ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-runs-and-the-gates); the numbers are in
  [the plan's Results](tasks/SONG_FORM.md#results)). Since roadmap 101 the same frames give the
  catalogue's rows (`tallyCatalogueRun` in `catalogueRun.ts`): among them a thinning fade's stages and
  the time between its leaves, how long a master fade's robots are at work before the recall, and the
  songs' first bars after the break, thin and empty ([its Results](tasks/THE_CATALOGUE.md#gate-a)).
- **History: the shift cover sim** (`runShiftCoverSim`, roadmap 94 Task 17, with its cover and group
  tallies; removed by roadmap 97 Task 39). Its report against the old battery step is in
  [roadmap 94's Results](tasks/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md#results).
- **History: the old step's cover sim** (`runCoverSim` / `formatCoverReport`, no-silence Tasks 2 and 9,
  removed with the old step in Task 27). It stepped each world's roster-index start, on a
  battery-size band, through the battery step. Over 6,000 measures a world
  ([docs/tasks/NO_SILENCE_AND_COMPANY_FAMILIES.md](tasks/NO_SILENCE_AND_COMPANY_FAMILIES.md),
  Results):

  | Row | Silent measures | Worlds with a stay | Stays / 1,000 measures | Stay length (median, p90, longest) | Sounding (mean, p10–p90) | Cycle lengths |
  |---|---|---|---|---|---|---|
  | Neither (before 2026-11-11) | 3.39 % in 79 / 121 worlds | — | — | — | 5.49, 2–9 | 35 only |
  | Size only (0.67–1.5) | 0.15 % in 108 / 121 worlds | — | — | — | 5.41, 3–8 | 27–53 |
  | Rule only | none | 92 / 121 | 0.13 | 2, 4, 9 | 5.49, 2–9 | 35 only |
  | Both, shipped (0.67–1.5), plain roster draws (2026-11-11, before Even World Draws) | none | 118 / 121 | 0.81 | 2, 5, 9 | 5.41, 3–8 | 27–53 (15) |
  | **Both, shipped (0.67–1.5), even roster draws** | **none** | **114 / 121** | **0.75** | **2, 5, 10** | **5.41, 3–8** | **27–53 (15)** |

  Each half alone leaves something: size alone makes silence rarer but longer and spreads it to more
  worlds; the rule alone fires about once per world and the fleet goes back to looping every 35
  measures. Together a robot is in a stay 0.18 % of measures (0.20 % on the plain roster draws). The
  first four rows were
  measured with the roster's Active count and docked batteries on the plain draw; the last is the
  shipped roster since Even World Draws ([docs/tasks/EVEN_WORLD_DRAWS.md](tasks/EVEN_WORLD_DRAWS.md),
  T3), which starts 2, 3 or 4 robots Active a third of the time each. The rule is structural, so no
  world went silent on either.
- **Loop sim** (`runLoopSim` / `runReadinessSim`, Task 15) — the work loop in seconds (site choice and
  cooldown, swims, jobs, going home, call backs, the slide out, the missed cue), interleaved with
  lifecycle measures at a given BPM, over each world's real work sites and cover. Its choices are the
  loop's own functions (`siteAndSpot.ts`) and its draws the stage cues' own. It pinned the site cooldown at
  0.4/3/30 (Task 15), then, re-run at 20, 110 and 200 BPM once jobs became `jobDuration(bpm)` (6–10 s), at
  **0.3/2/30** (Task 16b); results and method are in
  [docs/tasks/ROBOT_JOBS_AND_STATIONS.md](tasks/ROBOT_JOBS_AND_STATIONS.md), Tasks 15 and 16b. Since
  roadmap 97 Task 36 `runReadinessSim` builds its roster with `buildSongSimRoster` and steps it with
  `stepSongLifecycle`, the song carried. Always on in the suite: no robot is ever `'offstage'` while
  visible, over the grid at the three tempos.

  `npm run sketch:out-of-sight` prints the leaves (`formatOutOfSightReport`). As shipped, over the 121
  placed worlds for 10 minutes each (2026-12-29,
  [the plan's Results](tasks/ROBOTS_OUT_OF_SIGHT.md#results-the-sim-with-the-stop-off-near-the-job-task-33d)):

  | BPM | In view after silence, s (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |
  |---|---|---|---|---|---|---|
  | 20 | 8.8, 15.5, 26.9 | 0 | 16 | 0 | 14.7 % (102 of 694) | 1 |
  | 110 | 7.7, 13.7, 26.1 | 1035 | 927 | 0 | 12.4 % (294 of 2380) | 1 |
  | 200 | 6.5, 12.4, 23.9 | 777 | 676 | 0 | 12.2 % (267 of 2183) | 1 |

  "In view after silence" runs from the bar line a robot docks on to its being hidden, over the leaves
  that finished; a leave called back is counted in its own column. The sim has no audio, so its bar lines
  carry no lead.

The sim models the loop; it doesn't run `workLoop.ts`. The real loop under the real tick is
covered by `workLoop.integration.test.ts`.

Set `LIFECYCLE_SIM_REPORT=1` to print the readiness report and the handoff rows (`formatDoorReport`: turn-backs, robots offstage while visible, the longest a `Docked` robot stayed in view) from `npx vitest run src/systems/lifecycleSim.test.ts`; `npm run sketch:songs` prints the song run and the handoff rows.

## Roster Creation

`spawnInitialRoster(localeId, { bpm })` (`spawnSystem.ts`) creates exactly `MAX_ROBOTS` robots once,
at locale load. Since roadmap 97 a world starts **on its opener**
(`generateSongStart(noiseMap, { bpm, worldKey, startMeasure, bands, pin })`, pure,
[spec](specs/SONG_FORM.md) §1.11), at the tempo `initializeLocale` hands in (the audio store's;
`START_DEFAULT_BPM`, 60, when none is), the world's key, the locale's `createdAtMeasure`, the
installed theme's song bands (`currentSongBands()`, roadmap 100) and the pin read at boot
(`getSongPin()`, roadmap 101; a pinned world starts on the pinned type's first section instead of the
opener's intro: [SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)):

- The opener's first section, its intro, is laid out on the start measure (`openSong`), its groups
  from `generateCompanyMembership`'s companies by roster index (`companyIdsByIndex`). The start runs
  before the robots exist, so it hands the section back with each group's robots as roster indices
  (`StartSection`, `StartGroup`). The group in front is never empty, so at least one robot starts out
  in every world.
- **The start starts the groups out on the opener's first bar** (`outOn`): the group in front, and
  every group behind whose spell starts on that bar. Each starts `Active` at full battery, its exit on
  the last bar of its run (`runEnd`, the step's own rule, in `songForm.ts`). In some worlds that is
  everyone: Kryndara at 60 BPM starts with all three groups out.
- Everyone else starts `Docked` at its own varied starting battery (an even draw per robot,
  `'roster.dockedBattery'`, offset = roster index, 0–99), its entrance on the first bar of its first
  spell to come (`entranceOf`): a join partway in the opener's intro, else a later section.
- **The world's first bar** (roadmap 107): `placeRosterAtStart` puts the robots that are out at work. In
  roster order each `Active` robot takes a first site (`firstPlaces`: `chooseNextSite` with a seeded draw
  of its own, sites already taken left out and jobs already taken counted as held) and stands at that
  site's `park`, in its row, with its job, `'transit'`; with no site left it is `'waiting'` where it
  spawned. Each `Docked` robot is `'offstage'` at its spawn point below the world. So the still world
  behind the off screen already shows the robots at their sites, and at power-on they start their jobs
  there with no swim and no slide.
- The same single store write carries each robot's first moves and the locale's song (`Locale.song`,
  `songStartState(section, ids, songIndex)`: each group's indices named by the spawned robots' ids). `spawnInitialCompanies` then makes the same companies from the same
  membership, so the groups match the store. If the tempo or the companies change before the first
  tick, the tick writes the moves again; the opener's first section keeps the tempo it was laid at.
- `lifecycleSim.ts`'s `buildSongSimRoster` makes the same start, so the sims replay spawn's roster.
  With no locale, `spawnInitialRoster` spawns nothing.
- `spawnRobot(localeId, { docking, batteryLevel })` sets `activity` from `docking` (Active →
  `'waiting'`, else `'offstage'`) and places the robot at `generateSpawnPosition` (below the bottom
  edge). `spawnInitialRoster` then runs `placeRosterAtStart`, which moves the `Active` ones to their
  first sites.
- A `Docked` robot has no job at load. It takes its first with its first site, as it slides out.
- `spawnRobot`'s `AudioEngine.reserveVoice`/`registerRobotMelody` calls are **unconditional** —
  every robot gets a voice and a registered melody at spawn regardless of docking state.
  `audioMode` starts at `'none'` for every robot; a robot created `Docked` is muted by its docking
  state from the very first tick (rule 6).

## Audibility and the Audio Load Budget

Whether a robot is *heard* is now two independent things. **Eligibility** (`isRobotAudible` in `src/utils/robotAudibility.ts`) reads the user's `audioMode` and the robot's docking: Mute always silences; under any Solo only the soloed robots are heard, docked or not; otherwise a `Docked` or `Undocking` robot is silent (rule 6). The sound does not cut at the dock: the robot's bus has faded to 0 by the bar line, or its last note rings out past it (the exit's roll, "The stage cues"). A robot gives up its budget slot when it lands `Docked`, though it is still in view, and is stood by from then: its voice is released once its last note has ended. **The Audio Load budget** ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget)) then caps how many *eligible* robots may sound at once (2–12 by the Robot Load slider; all 12 at Full — the separate Effects Load slider doesn't affect this cap): `audioBudgetSystem` admits them first come, first served, ranked Solo, then Highlight, then the playing section's singers (the tune's singer, then the others out; roadmap 103), then its group in front (roadmap 100), then everyone else, and one that is eligible but over the cap **stands by** — silent, its card's mode light dim, otherwise unchanged.

Standing-by robots keep the whole lifecycle: they work, dock and undock as the song sends them out, and keep their registered melody. Only the sound stops: the note trigger is gated (`triggerWithCap`), and the voice is released after the last note and rebuilt on admission ([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget)). The groups read company membership only, never the budget, so more robots out than the tier holds are heard in part: the group in front first (roadmap 100), a robot of a group behind standing by for it. So the sections are what supply the turnover — a robot docking frees its slot for the earliest waiter within a measure or two. An explicit unmute of a robot when the set is full does not jump the queue (its light stays dim until a slot frees); a soloed robot evicts the newest Auto robot, else the newest of the group in front, else the newest other singer, else the tune's singer, else the newest Highlight, and waits only when every slot holds a Solo; a highlighted robot evicts the newest Auto robot, else the newest of the group in front, else the newest other singer, else the tune's singer; the tune's singer evicts the newest Auto robot, else the newest of the group in front, else the newest other singer; another singer evicts the newest Auto robot, else the newest of the group in front; a robot of the group in front evicts the newest Auto robot only. The lifecycle code itself is untouched — the budget system only reads `audioMode` and `docking` through a signature and writes nothing back to a robot.

The robot's cards show its own Monitor Mode, never an audibility word ([specs/MONITOR_MODE_TRUSTWORTHY.md](specs/MONITOR_MODE_TRUSTWORTHY.md) §1.5–1.6, backlog 81): the Status is the mode word (Auto, Solo, Mute, Highlight) in every state, led by a small light in the mode's colour (Auto green, Solo yellow, Mute red, Highlight blue). The light is lit only while the robot is heard, `isRobotEmitting` (eligible and in the sounding set), and dim for any silence: docked, under another robot's Solo, standing by, or muted. The roster tile reads `{status} · {job} · {dockingState} · {activity}`; the robot screen's Status well comes first, and its phone band reads `{status} · {job} · {dockingState} · {activity} · {battery}`.

## Mounts and the Power Cycle

`startRobotLifecycle(localeId)`/`stopRobotLifecycle()` are a module-singleton pair (one active
`subscribeToMeasure` unsubscribe function at a time), mirroring the retired
`startSpawnScheduler`/`stopSpawnScheduler`'s exact pattern. `worldTransition.ts`'s
`startLocaleSystems` — the START half of `initializeLocale`, run when its `startSystems` option is
true and by `powerController.powerOnSequence()` for a world built while the tablet was off — calls
`stopRobotLifecycle(); startRobotLifecycle(localeId);`, then `stopWorkLoop(); startWorkLoop(localeId);`,
then the stage cues' pair (`stopStageCues(); startStageCues(localeId);`), then the swells'
pair, unconditionally, and writes the world state `'running'`. The unconditional
stop first is what lets a repeat start (a second cold start, a retransmit) re-subscribe: without
`stopRobotLifecycle()` nulling the module's `lifecycleUnsubscribe` reference, a later
`startRobotLifecycle()` would see it as "already running" and never resubscribe.

**Power-off is a pause, not a teardown** (`docs/specs/OFF_SCREEN.md` §1.2; the order and the three
states are in [AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#power-is-a-pause)). `powerController.pause()` freezes
the work loop's clock, pauses every `'world'` timeline and suspends the AudioContext; the lifecycle
subscription stands with its tick frozen, no timeline is killed, no site is released, no voice goes.
An exit fade pauses with the context (its ramp is automation on the context's clock); a slide, a pause, a
power-down and a swim off pause with the world timelines.
`resume()` undoes it in reverse, and the measure tick continues from the measure it was in.
A world **change** is the teardown. When it replaces a paused world, `tearDownPausedWorld`
(`worldTransition.ts`) runs first: it stops the lifecycle, the work loop, the stage cues and the swells,
and calls `AudioEngine.killAll()`, which rewinds the Transport and resets the BeatClock. Then, for any
replaced world, `removeLocale` releases each robot's voice,
`initializeLocale(..., { startSystems: isPoweredOn })`
rebuilds, and with the tablet off it holds the systems and writes `'cold'`, so the next flip is a
`start`. `stopWorkLoop` (a world change, `startLocaleSystems`) kills every `work-*`, `swim-*`,
`bob-wait-*`, `slide-*`, `home-*`, `wake-*` and `dissolve-*` timeline and drops the site state, the held
spots and the record of who was going home. A job in progress is
first run to its end without its callback, so the orbiters are back on their docks and the bob at
rest before they're unlocked. The robot keeps whatever `activity` it had; the next start decides
what follows.

**Mounts.** `Robot.tsx`'s mount (a `useGSAP` layout effect) calls `onRobotMounted(localeId, robotId)`:

- **With the loop running** for that locale, the loop **adopts** the robot (`adopt`): its legs are
  dropped (a job finished silently), and any site or spot it held is released, the site with no cooldown.
  Then, by what it was doing:

  | Robot | What happens |
  |---|---|
  | `'offstage'`, `Active` | the missed cue |
  | `'offstage'`, otherwise | hidden where it is |
  | going home, `Docked` | shown dark where it is, and home at once: no wait for its bar line, no pause |
  | going home, `Undocking` | shown where it is, `'emerging'` and lit, until it is `Active` |
  | `'emerging'`, `Undocking` | shown where its slide was cut, until it is `Active` |
  | any other | shown, and decides from where its body is (a `Docked` one is sent home by the next stage cue) |

- **With no loop yet** (the scene mounts before the systems start), it only hides the `'offstage'`
  robots, where they are; the rest stay shown where they stand. `startWorkLoop` then adopts every robot
  with a mounted body.

`powerController.ts`'s `start()` — the cold path only; a resume starts nothing — calls
`spawnSystem.ts`'s `reRegisterAllRobotsAudio(localeId)`, which re-registers **every** robot in the
locale (not filtered by docking): every melody, and every voice the Audio Load budget has not stood
by. `reserveVoice` refuses a robot standing by (over the cap, or muted or docked since backlog 67's
G1), and that robot gets its voice back when the budget admits it
([AUDIO_SYSTEM.md](AUDIO_SYSTEM.md#audio-load-budget)). `AudioEngine.killAll()` itself does not touch the
`compositeVoices` map, and a power cycle never calls it (only `tearDownPausedWorld` does, above), so
voices are not invalidated by a power cycle; the re-registration is
defensive work carried over as-is rather than a verified requirement. The docking state (unaffected
by the power cycle, since it lives in `useLocaleStore`, not `AudioEngine`) is what keeps Docked
robots silent afterward.

## Known gaps

- **A few background parks sit below the roof** (spec §7 Q6, raised in J1, still open). A park is
  `PARK_CLEARANCE` above the roof, clamped to `WORLD_MARGIN`, so the tallest background factories
  park lower. Measured over the 121-seed grid (2026-10-08): 10 of 1 523 eligible background sites,
  in 7 worlds, park below where they should (up to 52 units below the roof top), and in 4–7 of them,
  depending on body size, the robot overlaps the building. It can't clip: the back row draws over
  every background building, so the robot works in front of the facade's top instead of above
  the roof. The spec's options are to drop such sites or park them beside the building.
- **The orbiters' Size tween isn't stopped by the lock.** A Size edit mid-job would fight the pulse
  on `scale`.
- **The picture runs a little ahead after a power cycle** (backlog 84; figures in
  [its plan](tasks/PLAY_UNTIL_IN_THE_STATION.md#checkpoint-b--gate-crawfords-eye-and-ear-spec-54-stop)):
  the world timelines resume before the context clock runs again (0.1–0.3 s, measured headless on
  2026-11-14, not since). A slide out or a wait for a bar line that was in flight at the pause ends that
  much early against the music. No note is lost by it: the silence is the docking state's, which moves
  with the context. The order is `resume()`'s in `powerController.ts`.
- **A theme changed during a pause reaches the chords at once** (roadmap 102, seen at its Gate R4).
  The theme is changed on the off screen, so with the world paused; on the resume the section laid
  before keeps its bars, hold, map and groups, so who is out does not move, but its chords are read
  from the song built again in the new theme's bands, on the same bar. Where the new bands lay other
  connectors, the laid section's place names another section of the new song (Classic's connector's
  four bars played as Float's last chorus, then its outro). The laid section remembers no bands; his
  call ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-step)).

## Testing Notes

`robotSystems.test.ts`, `songForm.test.ts`, `stageCues.test.ts`, `workLoop.test.ts`,
`workLoop.integration.test.ts`, `lifecycleSim.test.ts`, `siteChoice.test.ts`, `siteAndSpot.test.ts`,
`cover.test.ts`, `spawnSystem.test.ts`, `spawnSystem.songStart.test.ts`, `worldTransition.test.ts` and
`powerController.test.ts` cover (the form's own cases, `songForm.test.ts` and `songTables.test.ts`,
are listed in [SONG_SYSTEM.md](SONG_SYSTEM.md#testing)):
- the song step (roadmap 97, the spec's named mutants run by hand; the commits name them): the moves table row by row (on spells since roadmap 100, HOW_BUSY spec §1.11); the four transitions; at a boundary the leavers landing `Docked` and the arrivals `Active` on one measure; a robot out in two sections in a row not recalled between them; a group joining partway (Undocking the bar before its spell, Active on its first bar, whole) and leaving partway (recalled the lead before its last bar, Docked on the bar line after it, as the others play on); the ending (every robot out landing `Docked` on the gap's first bar, nobody out in the gap) and the next song's first groups landing on its first bar; a company changed inside the lead (a robot recalled on the forecast that the bar line's groups include docking and coming straight back out, a state a measure; one left `Active` that they do not include recalled on that tick); a tempo jump that puts a recall in the past recalling on that tick, held to the bar line after its exit; the gauge (10 on the bar line after the exit, 100 on the entrance, never the wrong way); the song stepped before the robots; neither input changed; and the endings and the break through the step (roadmap 101 Task 18: a thinning fade's groups each recalled the lead before its own last bar and landing `Docked` on the bar line after it as the others play on, nobody out in the break, the next song beginning with its own group; a master fade's every robot recalled the lead before the song's last bar and landing `Docked` on the bar line after it), with a prove-it through an ending (the live tick against one replay, every measure)
- `recallLeadBars`: 24 seconds in bars, rounded up, at the five tempos and at 110 and 25 BPM
- the tick writing what the step gives at the store's tempo and the locale's key, `Locale.song` on the measure a section begins and on no other, a locale with no song given its opener and caught up, the song plain JSON, and never `audioMode`; the prove-it (a spawned 12-robot roster ticked into its second song and one replay identical field for field, the song included, through two boundaries, an ending and a gap)
- in the integration test at 60 and 200 BPM: a company of three recalled together, docking on one bar line, its fades (when the roll gives them) all ending there, then leaving one by one; at a boundary, driven by the form, the leaving group's fades ending and the arriving group landing `Active` on one bar line; a join and a leave partway; at an ending every robot out docking together and each sent home, and at a thinning one each group on its own last bar
- the store keeping a fractional battery
- hold-elapsed landing on `Active`/`Docked`
- `landOnActive`/`landOnDocked` leaving every `audioMode` (Auto, Mute, Solo, Highlight) as it was and not touching voice reservation/melody registration, writing no position, job or swim themselves, and calling `onLifecycleChange` with the right `to`; the `./workLoop` import as the tick's only route to visuals
- a `Docked` landing leaving the melody alone, stored and registered (the same array, no `registerRobotMelody` call), through two whole dock cycles, and a Click Track robot still registered as the click track after one (roadmap 92 Task 8)
- the dock's mute and Solo beating it (`robotAudibility.test.ts`, `audioBudgetSystem.test.ts`, `AudioEngine.test.ts`, the roster tile and the World view's count): a Solo and a Mute each survive a dock cycle
- `replayLifecycle` on the song step (a hand-written loop matched with the song carried, the no-op case, `fromMeasure` excluded, the environment handed to every step)
- the work loop: one robot per site, the cooldown, the job sticking until no ready site hosts it, recall changing nothing in each activity, adoption on mount and on start, settling, the body-less timelines, stop finishing a job silently, and callbacks that never touch `AudioEngine` (spy); every mutant run in Tasks 22–24 is killed
- the two robot rows (J4; plus `layerSwitch.test.ts` and `midgroundSilhouettes.test.tsx`): front → back and back → front legs, the switch point's clear run, the skip with no switch point, the 0.75 row scale, the dissolve copy in both directions and every interruption of it (stop, a dropped leg's re-mount, an overlapping fade), and a recall leaving it to finish. The J1–J3 loop tests run with `backHosts: false`
- the real tick into the real loop at 20/110/200 BPM: transit → working → recall → the job finishes at full length → docked → powering-down → leaving → offstage (hidden) → undocking → emerging → transit → working, plus the hidden-tab turn-back mid swim off at 200 BPM. The integration test runs the real stage cues: a partial `beatClock` mock captures its `'16n'` callback and the simulated Transport runs it at every sixteenth it crosses, the lifecycle tick first on a bar line
- going out of sight and coming back (roadmap 107): `stageCues.test.ts` (the exit's roll, shared by one bar line and apart between two; Solo; the seconds to a bar line as heard; going home and the slide out each cued once; every draw's own key); `workLoop.test.ts` (`goHome` step by step, the other way and the band spot, the call back and `'active'` with none at each step, each adopt row, `emergeOnBar`'s wait, reach, stop-off and power-up, no ready site, the missed cue, and no `AudioEngine` call through any of it); `siteAndSpot.test.ts` and `cover.test.ts` (the spots, and each row's mask over the grid); `robotAudibility.test.ts` and `audioBudgetSystem.test.ts` for the silence beginning at the dock whatever the activity
- `spawnInitialRoster`'s start on the opener (`generateSongStart`: the robots out on the opener's first bar `Active` at 100 and everyone else `Docked` at its seeded level in all 121 grid worlds, at least one robot out in every grid world at every tempo, the moves the step would write, the locale holding the opener's first section with the real ids, the group in front drawn by index the one `castGroups` gives from the store, each company whole, the section laid in the bands handed in and the live world's in the installed theme's), seeded battery variation, determinism, every `Active` robot at the `park` of a site of its own with a job it hosts (or `'waiting'` with none left) and every `Docked` one `'offstage'`, one store write, and every robot (Docked included) holding a reserved voice/registered melody, every one with `audioMode: 'none'`
- `startRobotLifecycle`/`stopRobotLifecycle` and `startWorkLoop`/`stopWorkLoop` idempotency; `pauseWorkLoop`/`resumeWorkLoop` (a cooldown stamped before a pause is unexpired after it, two pauses accumulate, a start resets); `powerController.test.ts`'s pause and resume orders, the cold path, `markHeardWorld` once, and the fade awaited before either path
- `types/Robot.test.ts`: the four docking states
- `lifecycleSim.ts`: the song sim roster matching the real spawn path (docking, battery and moves, index for index), determinism, no store/BeatClock (and no GSAP for the loop sim), over the grid at 60 and 120 BPM every bar of a section with a group out on it and somebody out and nobody out in a gap, the song run's rows on hand-built traces, the readiness sim on the song step with nobody offstage while visible, and the loop sim's hand-worked timelines for each work-loop branch

## Removed in Phase 43

History, so an old reference can be traced. None of this exists in `src/` any more.

- **The legacy adapter** (`lifecycleVisuals.ts`, J1): the seam's first target, which kept the
  pre-Phase-43 visuals. On `'recalled'` it swam the robot straight down off-screen
  (`pickExitDestination` + `createSwimTimeline`); on `'docked'` it wrote an off-screen dock spot
  from `generateSpawnPosition`, seeded by the dock-cycle count; on `'active'` it ran `assignJob`
  then `handleRobotIdle(…, { isReturning: true })`. Deleted at Task 24.
- **Idle wandering** (`idleSystem.ts`): `handleRobotIdle` picked a random on-screen destination
  (`pickDestination`, the `'idle.target.*'` noise keys) and swam there, forever. Its bottom-only
  rules confined a returning robot to `BOTTOM_HALF_Y_RANGE` and a robot below
  `BATTERY_LOWER_THIRD_THRESHOLD` (15 %) to `LOWER_THIRD_Y_RANGE`, so exits stayed short. Replaced
  by the work loop.
- **`RobotState`** (`Robot.state`: Idle/Moving/Selected/Interacting/Leaving), `Robot.destination`
  and `Robot.direction`: the wandering's state. Replaced by `Robot.activity`.
- **Job affinity scoring**: `scoreJobAffinities` scored the original four jobs from a robot's
  seeded melodic attributes (register, density, motif length, variance), and `assignJob` gave each
  newly Active robot its best job not already held by `JOB_MAX_ROBOTS_PER_TYPE` (3) others. Salvage
  and Maintenance were never chosen. Replaced by `chooseNextSite`: jobs follow which buildings are
  ready.
- **Per-job battery surcharges** and the job in the replay snapshot (J1, above).
- `interactionSystem.ts` and the factory production fields (J1 Task 6); `collisionSystem.ts` went
  earlier, in roadmap Phase 19.
