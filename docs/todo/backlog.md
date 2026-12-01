# Backlog

Tracks todos, bug fixes, and cleanup items that aren't part of a roadmap phase — either
surfaced by a `/code-review-and-quality` pass (or similar) on unrelated feature work, or
raised directly by Crawford as a smaller idea that doesn't warrant its own roadmap phase.
Distinct from `docs/todo/roadmap.md`, which tracks features/phases with their own
Create/Restructure/About/Docs shape.

Not a spec — this is a review-output backlog. Each item gets its own `/interview-me` or
spec pass (as warranted by its size) when picked up; check it off here once merged. Not
itself one of CLAUDE.md's Reference docs. The order items get done in is
[plan.md](plan.md); this file is the record, that one is the sequence.

See also [docs/DUPLICATE_VALUE_AUDIT.md](../DUPLICATE_VALUE_AUDIT.md) — a dedicated sibling
backlog for one specific bug class (independently-declared duplicate values) rather than a
duplicate of this doc.

Rewritten 2026-09-27: a full audit against git history found several fully-resolved items
still saying "not yet merged" (the underlying branches had merged months earlier — the doc
had just never been updated after the fact) and a few whose entire subject had since become
moot through later, unrelated work. Those are pruned outright below rather than kept as
closed-and-noted — git log is the record of what shipped; this file only tracks what's
still actionable. Anything genuinely still open is carried forward unchanged.

Going forward, a fully-closed item moves to [docs/todo/archive/backlog-archive.md](archive/backlog-archive.md)
instead of being pruned outright, keeping the closure's own detail around. Item numbers are
never reused or renumbered when an item moves.

**Numbering (Crawford, 2026-11-02): one counter across the three todo files.** From 58 on, a new roadmap phase or
backlog item takes the next number after the highest in *either* file, so a number names one item wherever it is
written (roadmap 58 and 59, backlog 60–63 were the first). The earlier overlap (roadmap and backlog each run from 1
into the 50s) stays as it is: nothing is renumbered. The next free number is 97.

## Open items

### 1. Onload: Better Power-Off Background

Requested by Crawford (`docs/todo/temp.md`), 2026-09-11. Low priority. Today, powering
off shows nothing but the static sleeve shell + rocker switch — no distinct background
art. Crawford wants to swap in something more considered, possibly one of his own
abstract paintings. Pure asset + `background` CSS swap on `SleeveContainer.css` — no
architecture impact. Blocked on Crawford supplying the artwork.

### 3. Onload: Sleeve Logo

Requested by Crawford (`docs/todo/temp.md`), 2026-09-11. Medium priority.
The project name is final ("Trace Atlas") and the sleeve already shows it as a text
wordmark — a CSS `::before` pseudo-element on `.sleeve-container__bottom-strip`
(`SleeveContainer.css:116-133`, uppercased, centered), not markup in `SleeveContainer.tsx`.
Crawford wants a real image logo, bottom-right — open question whether it replaces the
text wordmark or sits alongside it. Blocked only on the logo artwork itself (a favicon
cube, `public/favicon.svg`, exists but isn't a wordmark-scale logo).

### 6. Audio: Groove Feature

Requested by Crawford (`docs/todo/temp.md`), 2026-09-11. Low priority — deprioritized
behind launch. A new mechanic: a "groove" value that raises the odds of robots syncing
their rhythm to other robots while docked/recharging. Would touch `robotSystems.ts`'s
docking logic and melody/rhythm generation. Not yet scoped — open question is whether
"groove" is a single global dial (e.g. a Sector Settings or Audio Rig control) or a
per-robot/per-locale value.

Note (2026-10-06): roadmap Phase 43 puts docked robots inside 2–3 charging stations (capacity 6
each), so the robots sharing a station are a natural grouping for "who syncs with whom".

Note (2026-11-02): backlog [24](archive/backlog-archive.md#24-audio-palette-trials-transport-groove-and-tempo-walk)
(a global Transport swing, which plan.md said might satisfy this item outright) was cut at the plan review of that date,
so this item starts from scratch when it is picked up, post-launch.

### 7. Audio: Tagged Chord Progressions, Seeded Mood Chain + Tag Filter

Requested by Crawford (`docs/todo/temp.md`), 2026-09-11, as "more chord progressions +
selection UI". Low priority — deprioritized behind launch. Design discussed with Crawford
2026-10-09 and recorded here; **not interviewed, not specced** — needs its own `/interview-me`
pass when picked up, which should start from the "Open" list below.

**Note 2026-10-22 (Crawford):** the user-facing part (the tag filter, the mood choice) is now expected to
be built with item [5](archive/backlog-archive.md#5-sector-settings-ascoordsfavorites-reorganization)'s
powered-down state rather than in the Audio Rig's Pacing section as the "UI home" lean below says. The
progression engine, the catalogue and the seeded chain stay this item and are a large build in their own
right. Item 5 closed 2026-10-31 as the off screen (roadmap 57), which settled the surface: the Mood row has
its slot in the off screen's Loading axis. This item's interview decides the music.

**Note 2026-11-02 (Crawford's decisions of 2026-11-01, at the start of the themes-and-aspects refinement, roadmap
[58](roadmap.md#58-themes-and-aspects-refinement)):** Mood, the row the off screen's Loading axis holds for this item,
means only the note options: which `HARMONY_PALETTES` entries (or, once this item ships, which progressions and tags) a
world may draw from. Whether a theme limits the moods is undecided and likely later. The overlap rule between a theme
and an aspect is aspect-wins (`resolveBands` replaces whole bands, the aspect last), so theme copy must not promise what
an aspect can override. Sequenced post-launch in plan.md.

**Note 2026-11-14:** roadmap [90](roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts)
(the score) takes this item in: its lean is that the seeded chain fills a user-editable arrangement in place of being a
system of its own. Read [the idea](../ideas/the-score.md) before this item's interview.

**What exists (verified 2026-10-09).** `src/engine/harmonySystem.ts` holds one fixed progression,
`HARMONY_PALETTES`: 12 entries of 8 pitch-class names (`EighthNotes`, no octave), cycled
sequentially at `MEASURES_PER_PALETTE_ENTRY = 2`, so one lap is 24 measures. The active index is
derived statelessly from the measure and wraps by array length (the September 2026 rewrite that
replaced the hour-keyed `TIME_PITCHES`; merged). Nothing seeds it, nothing selects it, nothing persists
it. **Since one music clock (2026-11-12, [spec](../specs/ONE_MUSIC_CLOCK.md) §4.3)** the palette is a
pure function of the measure, `paletteForMeasure(measure)`, with no module state, no `2m` repeat and
no `resetHarmony()`: a power-on plays entry 0 because the transport starts at tick 0. One production
consumer: `AudioEngine.processMelodyStep` calls it per step with the measure of that step's own
callback time, so the chord changes on the bar; a palette setting would enter there, and keeps no
history (an earlier measure plays the palettes as they are then set). Palette **slot position carries musical weight**:
`melodyGenerator.ts`'s `NOTE_INDEX_WEIGHTS` (0.35 → 0.03) biases melodies toward low indices, and
the existing palettes put the root at slots 0 and 5 and the fifth at slot 1 — every new progression
must honour that slot convention or every melody changes character.

**Crawford's design (2026-10-09):**

- **Progression** = `{ id, tags, measuresPerEntry?, palettes: EighthNotes[] }`. Progressions may
  differ in length; `measuresPerEntry` defaults to 1 when omitted (the "multiples of two" constraint
  goes away — the tick becomes per-measure and computes (progression, entry) from the measure).
- **Content convention, not mechanism:** each progression ends leading to C; openings may be other
  reasonable chords. Hoped for, not enforced — the chain joins the last chord of one progression to
  the first of the next, so it only lands if openings mostly follow a dominant well.
- **Seeded, so reproducible**, with mood steered by **tags**. Each progression carries tags. A
  ranked tag queue (earlier = more likely, same decaying-weight idea as `NOTE_INDEX_WEIGHTS`) holds
  the tags of the current progression and the last-played one. Each pick: draw a tag from the
  queue, then a progression carrying that tag. Then update the queue: the chosen tag first, the new
  progression's other tags next, the just-finished progression's tags after, anything older dropped
  (de-duplicated) — a two-progression window with the chosen tag pinned in front, i.e. mood
  momentum.
- **User tag filter, maybe:** a multiselect of tags so the user can limit the feeling.
- **Themes** (`docs/ideas/themes.md`) might weight the initial tag differently per theme.

**Leans from the discussion (Claude's, unconfirmed by Crawford):**

- **Determinism model.** Keep the whole chain a pure function of (seed, theme, filter, measures
  since chain start): replay the seeded choices from the chain's start whenever the active
  progression is needed, or memoise the chain as it grows. Never an accumulated live-only state —
  that would break share links, power-cycle resets and the World Clock replay.
- **Seed = the Attenuation Style**, same source as BPM (`src/utils/bpmSeed.ts`; use
  `getUniformSeededVal` for discrete picks). Reseeds on style change; nothing new in the payload for
  the chain itself.
- **Theme list as the opening queue.** At chain start the queue is empty; let the theme supply an
  ordered tag list and treat it as the queue for the first draw, with the same decay weights. Classic
  = a default ordering that has to exist anyway, so harmony does not depend on the themes phase —
  it ships with the default and one injection point. Fits the decided "themes affect generation
  only" rule. Consequence: with a two-progression window plus momentum the chain forgets its opening
  after a while; if a theme should *hold* a mood, the hook is the theme presetting the default tag
  filter (user may still edit it), not a standing bias in the draw.
- **Tag filter semantics.** User state, not seed: a JSON `string[]` of allowed tag ids in
  `audioStore` plus an optional `SessionPayload` field, absent/empty = all tags allowed (same
  convention as the optional pacing fields; travels in share links for free). Carried forward across
  Attenuation Style switches like the swell settings, not reseeded like BPM. **Any-match**: a
  progression is reachable if at least one of its tags is allowed; queue entries the filter excludes
  are skipped; if nothing in the queue is allowed, draw uniformly over the allowed set. A live filter
  change lets the current progression finish and governs the next pick — so the live sequence and a
  reloaded one can differ, the same class of divergence a live BPM edit already causes; recomputing
  from measure 0 on change would jump chords mid-phrase.
- **Chain anchor.** A live retransmit does **not** reset the transport (`worldTransition.ts` stamps
  the new locale's `createdAtMeasure` from the running count), so the chain needs its own start
  measure when the seed changes live. Reusing `createdAtMeasure` matches the World Clock replay but
  would also restart harmony on a coordinate-only change where the harmony seed has not changed; a
  harmony-owned anchor set only on seed change avoids that.
- **Catalogue tests over runtime wildcards:** (a) every tag reachable from every other through the
  catalogue (otherwise a tag cluster can never be left), (b) each tag on at least two or three
  progressions (otherwise a one-tag filter loops one progression), (c) slot convention / 8 notes /
  no octave digits.
- **Tag ids as a string union** with display labels in `src/content/` (content layer); the restore
  boundary drops unknown tags from an old payload, the same way `sanitizeLaneSync` does for `sync`.
- **UI home: Audio Rig, Pacing section, beside BPM** (`AudioRigDrawer.tsx`) — it is a live audio
  control, not a generation band, so not beside the Attenuation Style radio or the theme picker. No
  multiselect primitive exists among the 14 controls (`RadioButton` is single-select); cheapest build
  is a row of `Toggle`s in a `PanelGroup`, and the largest-content-size rule applies. Land it on the
  reworked layout (roadmap 22 / Layout Rework), not the current drawer.
- **Debug HUD** line showing current progression id, entry and the tag queue — the cheapest way to
  tune the decay ratio by ear.

**Open (for the interview):**

1. The opening draw when no theme system exists yet — just the Classic default ordering, or a fixed
   opening progression?
2. Decay ratio (the stickiness knob). Geometric 0.5 makes the front tag win about half the time.
3. Immediate repeats: is the progression that just finished eligible again?
4. Within the chosen tag: uniform among its progressions, or a second ranked list? (Lean: uniform.)
5. Whether themes colour only the opening or also preset the filter (see the theme lean above).
6. Anchor on seed change: `createdAtMeasure` or a harmony-owned start measure.
7. Does a user-facing tag vocabulary need lore-voice names (`docs/reference/copy-tone-guide.md`), and
   how many tags (lean: 5–8).

**Side effects to accept:** adding a progression later changes the chain for every existing seed,
exactly as widening any seeded range does. Changing a tag id later is a payload migration.

A possible phase two — users authoring their own progressions and tags — is item 20 below; it
reopens the "tag ids as a string union" and "catalogue tests" leans above, so decide it before the
spec fixes those.

### 10. Visuals: Atmospheric Animations

Requested by Crawford (`docs/todo/temp.md`), 2026-09-11. Medium priority — deprioritized
behind launch. No weather/atmosphere/particle system exists in `WorldView` today — this
would be genuinely new (fog, dust, light rays, precipitation, or similar — not yet
specified). Not yet scoped.

**Update 2026-10-22:** roadmap [42](roadmap.md#42-world-view-districts)'s D3 branch shipped `LightShafts`, an
atmosphere layer of light rays. Marine snow, the particle half, was built and cut on 2026-10-07 (it read as film
grain). Fog, dust and precipitation are still unbuilt, so the item stays open.

### 18. Telemetry: Charts of Notes Played, Jobs Worked, Fleet Activity

Raised by Crawford, 2026-10-09, during the districts brainstorm on `feature/layout-rework`
("what other data analysis could we implement? Charts and graphs of notes played, jobs
worked, etc?"). Not yet scoped; needs its own `/interview-me` pass. Siblings: roadmap
[46](roadmap.md#46-mobile-deck-camera-the-world-crop-on-phones) (the letterbox band is one
candidate home), [25](#25-neighbourhood-map-coherent-districts-and-the-visited-log)
(the visited log is the first wall-clock record), and roadmap
[32](roadmap.md#32-robot-melody-history--configuration-scrubber) (per-robot melody history —
should share whatever storage decision this makes).

The useful split, verified against the code 2026-10-09, is not "which charts" but **what already
exists, what can be replayed for free, and what needs a new log**:

- **Free, because it is deterministic.** Roadmap 20.5 made docking a pure replay from seed +
  elapsed measures (`replayLifecycle` / `stepRobotLifecycle`, `src/systems/robotSystems.ts`), so
  battery curves, dock cycles, pitch-drift history and the fleet's active-vs-docked count over the
  day are computable on demand with no logging — `lifecycleSim.ts`'s `activeCountsOverTime`
  already produces the last one. Melodies are loops of note indices, so notes played per robot per
  hour = melody × measures elapsed × docked state. The harmony palette is a function of the
  transport measure (`src/engine/harmonySystem.ts` derives its index from `beatClock.ts`'s
  `getCurrentMeasure`, two measures per entry; `getCurrentHour` has no production caller since the
  September 2026 rewrite), so "which palette when" is a lookup and "which palettes you've heard"
  falls out of time spent — and stays one if item 7's seeded chain lands, since that chain is
  designed to be a pure function of seed and measure. Swell *triggers* are seeded by
  measure (item 17 above); ramp interpolation is not, and doesn't need to be for a chart.
- **Cheap, one counter at an existing seam.** Every note goes through `AudioEngine.scheduleNote`
  from one internal call site (the melody playback loop), so a per-robot tally of the eight palette
  degrees is an array increment. `src/engine/audioDiagnostics.ts` already snapshots audible,
  sounding, load and playback health about once a second for the `?debug` HUD
  (`subscribeDiagnostics`, `DiagInfo`); a bounded ring buffer behind the same subscribe gives a
  load / dropout sparkline.
- **Needs a new log, because it is wall-clock.** Jobs. The work loop (`src/systems/workLoop.ts`)
  knows robot, site, job and every activity transition (the `onLifecycleChange` seam,
  `Robot.siteId` / `Robot.job` / `Robot.activity`), but nothing records a visit today. A visit
  record — robot, site, job, start, end — is the one real logging addition, and it unlocks hours
  per job, sites visited, site popularity, variety per robot, and a heat map of work across the
  world that pairs with roadmap 46's minimap. Same for user actions (edits per robot, time per
  coordinate), which item 25's visited log starts.

**Charts that would mean something to a user, in the Meridia telemetry fiction** (lore voice per
`docs/reference/copy-tone-guide.md`): a note signature per robot (eight bars for the eight palette
degrees) and the fleet's combined one; a strip chart of the last stretch of measures, who sounded
when, dock gaps visible; the day's palette wheel with the current hour marked and time spent in
each wedge; fleet activity over the day (active vs charging) with swells as markers; jobs — hours
by job type, busiest site, each robot's variety; audio health — sounding robots against the
budget, dropouts on phones; session totals in the style of a year-end wrap (longest-serving robot,
most-played degree, districts discovered out of nine).

**Constraints that shape the build:**

- Charts are readouts, so under the UI depth rule they are recessed wells — flat, in the app
  palette, never gem material (gem stays on world and robots).
- They update on the measure tick or the diagnostics tick, never per frame
  (docs/ANIMATION_SYSTEM.md); nothing in a chart may touch the audio path.
- Per-note / per-measure records live in a module with a subscribe, like the diagnostics, with
  only bounded aggregates in Zustand (JSON-serialisable) and only what is worth keeping in session
  storage (`docs/SESSION_STORAGE.md` — a visit log would be a new payload field, optional, absent =
  none, like every field added since v1).
- Labels through the content layer (`src/content/`); use the `dataviz` skill when the charts are
  actually drawn.

**Open:** where it lives — a new Telemetry leaf in the nav, per-robot stats on the robot detail
screen, or roadmap 46's letterbox band if the 16:9 fit is chosen after all. And whether any of it
survives a reload (the visit log is the only part that can't be recomputed).

### 20. Audio: User-Authored Progressions and Tags (Editor UI) — Maybe

Raised by Crawford, 2026-10-09, straight after item 7's design discussion: "could we build a UI
where a user could easily create their own palettes and tags?" Crawford's verdict: **a maybe**. Not
interviewed, not specced. Strictly phase two of item 7 — the chain and a built-in catalogue ship
first — and, if it ever graduates, it is its own roadmap phase rather than a backlog line. Lands on
the reworked layout (roadmap 22), never the current drawers.

**Note 2026-11-14 (Crawford):** no longer only a maybe. Roadmap
[90](roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts) (the score) takes it in, and he
chose the editor's form: eight slots, each with a note picker, "lots of education", and maybe a gradient behind the
picker as a heat map. That replaces "author chords, not slots" below as the starting point.

**The design problem is musical, not technical.** A palette is 8 *weighted* slots, not a chord:
`melodyGenerator.ts`'s `NOTE_INDEX_WEIGHTS` gives slot 0 about a third of all melody notes and slot
7 about three percent, and the built-in palettes use that on purpose (the fourth entry puts F, the
seventh of G7, in slot 0 so the fleet leans on the tension note). A user typing eight pitch classes
into eight boxes would need to know that. The proposed answer: **author chords, not slots** — root +
quality (+ one extension) and a voicing template fills the eight slots in a sensible weight order,
with an "edit slots" disclosure for anyone who wants the F-over-G7 trick. One chord per entry is also
what keeps the editor usable at phone width.

**Audition through the fleet, not a preview synth.** `setAvailableNotes` (`harmonySystem.ts`) exists
with no production caller; a preview button temporarily overrides the live palette so the whole
fleet plays the chord being edited in its own melodies and voices, then hands control back to the
chain. No new audio code, and no Tone node in a component (CLAUDE.md forbids it anyway).

**Precedents already in the codebase (verified 2026-10-09):** user-created companies (random ids,
persisted whole in `SessionPayload.userCreatedCompanies` because there is no seed to regenerate them
from — the exact shape user progressions need); the Sessions panel's name input / save / load /
confirmed-delete library CRUD; `TextInput` (names), `RadioButton` (root, quality), `Stepper`
(measures per entry), a `Toggle` row (tags), `PanelGroup` / `AccordionContainer`. User-typed names
bypass the content-layer guard the same way robot and company names do; built-in tag labels stay in
`src/content/`. **No primitive for reordering entries exists** — that is the one new interaction.

**What it forces back onto item 7's design:**

- Tag ids stop being a closed string union; user tags make the type a plain string, and the restore
  sanitizer must accept any tag the payload's own progressions define instead of dropping unknowns.
- The catalogue tests (reachability, coverage) cannot cover user content — they become authoring-time
  hints in the editor, and the draw keeps its uniform fallback at runtime regardless.
- Library vs payload: a progression is made once and wanted everywhere (argues for a local library,
  like the sessions list), but a share link must reproduce the chain (argues for embedding). Lean:
  both — library for reuse, embedded copies in the payload for sharing; a progression is a few dozen
  characters, so the link cost is negligible.
- Adding a user progression reshuffles the seed's chain, exactly as adding a built-in one does —
  worth saying in the editor.

**Open:** whether it is for Crawford (a composing tool with slot-level control) or for players (chord
picker only); whether built-ins are forkable; whether a library is shareable on its own; the voicing
templates themselves (the bulk of the musical work).

### 25. Neighbourhood Map, Coherent Districts and the Visited Log

Raised by Crawford, 2026-10-09, in the same brainstorm: "a map of the nearby world, color coded by
district", and, some day, a server tracking where people went with a map of "discovered" areas. Not
yet interviewed or specced. Depends on roadmap [42](roadmap.md#42-world-view-districts) (the districts) and, for where
it is shown, on roadmap [46](roadmap.md#46-mobile-deck-camera-the-world-crop-on-phones) and the layout rework.

**Moved here from roadmap phase 47 on 2026-10-12** (Crawford: not ready to implement it, and nothing relies on it —
checked: the only references were cross-notes in roadmap 46, the mobile-deck-camera intent doc and backlog 18, all
repointed here). The roadmap number is not reused.

#### About

**The map has a hidden prerequisite.** A locale's noise map is seeded by hashing its coordinate pair
as text — ``createNoise2D(alea(`${x}:${y}`))`` in `src/utils/noiseMaps.ts` — so two neighbouring plots
share nothing, and `pickDistrict` (`src/systems/districts.ts`) draws on that map. Coloured by district,
a map of the neighbourhood is noise, not regions. For it to mean anything, the district pick needs a
**second, world-level field over coordinates**: seeded cells (Voronoi-style, each carrying a district
label) or low-frequency noise, so there is a wreck field to the east and a habitat belt to the north.
Constraints on that field:

- **Even spread stays.** Phase 42 pinned every district at ≥ 8 of the 121-coordinate grid
  (`districts.test.ts`, `lifecycleSim.ts`'s `SIM_SEED_COORDS`); simplex output is bell-curved, which is
  why `getUniformSeededVal` exists (docs/PROCEDURAL_GENERATION.md). Cellular labelling gives an even
  spread by construction; quantised low-frequency simplex fights it.
- **It is a generation change.** Every coordinate's district changes, so saved sessions and share
  links (which regenerate the locale from its coordinates) show a different place. Phase 42 accepted
  the same break; it is a conscious call again, not a side effect.
- **Everything else per locale stays as it is** — the recipe rows, derelict rolls, terrain, roster
  and stations still come from the locale's own map. Only *which* recipe is chosen moves to the
  world field.

Upside beyond the map: coherent regions make navigation a concept ("go east into the vent fields")
and give the Settings → Seeds coordinates a reason to be stepped rather than typed.

**What a map can show today, honestly, with no generation change:**

- **The visited log.** A local store of coordinates, first-seen time and district — JSON in Zustand,
  persisted beside the sessions in `localStorage` (`sessionStorageEngine.ts`'s pattern). Fog of war
  for one person; the current plot highlighted; tapping a plot retransmits to it (navigation lives
  inside `ScreenViewport`, per the UI-shell rule).
- **The day/night stripe.** A plot's hour is set by its x alone (`buildLocale`'s
  `dayStartTimestamp`, `abs(x % 24)`), so the map has vertical day/night bands that move with the
  wall clock, free and spatially coherent already.
- **District per plot** is cheap to compute on demand (one `alea` + `createNoise2D` + three samples;
  the test suite does 121 of them), but it needs its own cache keyed by coordinates — the live
  `localeMaps` cache is keyed by locale id.

#### Not Doing (and why)

- **A server, user accounts, and a shared "discovered" map** — Crawford, 2026-10-09: "a bit much to
  add now." The visited log gives one person the same screen; a server later only merges everyone's
  sets, and the map component would not change. Nothing in the local design should assume a
  server, and nothing should block one.
- **Per-plot roster, derelict counts or station counts on the map** — those need `spawnSystem` or
  `placeDistrict` per plot; too heavy for a map that paints many plots at once. District and hour
  only, until measured otherwise.
- **Colouring the map by district before the field is coherent** — it would look like a bug.

### 34. Audio: Upgrade Tone Once the Leak Fix Is `latest`, Then Delete the Patch

**Split out 2026-10-26** from [32](archive/backlog-archive.md#32-audio-oscillator-leak-fix--disconnecting-the-dead-notes-params)
when it was archived. Tone fixed the per-note oscillator leak upstream ([#1379](https://github.com/Tonejs/Tone.js/issues/1379),
[#1393](https://github.com/Tonejs/Tone.js/pull/1393)) in **15.3.11**, which so far ships only on npm's `next` tag. The
app pins `^15.1.22`, which resolves to `latest`, and works around the leak with `src/engine/tonePatches.ts`; since T6 the
patch is safe on a fixed Tone too (its repeated disconnects are swallowed), so the upgrade does not have to hurry.

**Waits on npm (Crawford, 2026-10-23):** no move to 15.3+ while the fix rides `next`. Checked 2026-10-26: `latest`
15.1.22, `next` 15.5.62. Check with `npm view tone dist-tags`.

**When a release with the fix becomes `latest`:** upgrade on its own branch: read the changelog from 15.1.22, run the
full suite, listen, and run the perf runs against the old version. In the same change, delete
`src/engine/tonePatches.ts`, its test, its call in `src/engine/audioContextSetup.ts` and `oscillatorLeakPatched`, and
the "Tone patch: the per-note oscillator leak" section of [AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md). Re-check the private
Tone and wrapper fields the engine reads, each guarded with a fallback; the list is item 11 of
[the Tone.js fixes](archive/tonejs-fixes.md#11-the-private-tone-surface-in-one-place-for-the-upgrade) (2026-11-14).

### 42. Audio: Does a Long Pause on iOS Safari Come Back? (Measure First)

**Found 2026-10-31** by the off-screen review ([OFF_SCREEN_REVIEW_FOLLOWUPS.md](../tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md)
R24). Power is a pause: `AudioEngine.pause()` suspends the AudioContext and `AudioEngine.resume()` resumes it
(`src/engine/AudioEngine.ts`). A rejected resume is only logged, in dev builds only (`devWarn`), and nothing falls back:
`powerController.resume()` is unconditional, so the world reads `'running'` over a context that may still be suspended,
and the tablet comes back silent. The engine's comment used to promise a cold-start fallback that was never built.
Whether iOS Safari refuses, or quietly drops, a resume after a long suspend is unmeasured.

**To check first:** on an iPhone in Safari, power on and let it play, power off for 10 minutes (once with the screen on,
once locked), then power on. Read `Tone.getContext().rawContext.state` right after the resume and again a second later,
and listen.

**If it stays suspended, build the fallback:** `powerOnSequence` reads the context's state after the resume, and if it is
not `'running'`, tears the paused world down (`tearDownPausedWorld`, worldTransition.ts) and starts cold. The power-on
is a user gesture, so `Tone.start()` may unlock the context there; a plain retry of `resume()` inside the gesture is the
cheaper first try. Done when a 10-minute pause on iOS comes back with sound.

### 45. Off Screen: Crawford's Three Preset Links

Moved here from the off-screen review (Crawford, 2026-11-01). The off screen's three presets
(`src/data/transmissionPresets.ts`) are still placeholders. They are the bare triples of the first build's stand-in
worlds (`kr1nd4ra` at 12, 68; `qb9mezm3` at -84, 131; `h4lcy0n` at 143, -57), named by stand-in copy
(`home.off.presets.a`–`c` in `src/content/copy/home.ts`: Kryndara, Vessport Null, Halcyon Drift). A preset is a pasted
world link ([docs/specs/OFF_SCREEN.md](../specs/OFF_SCREEN.md) assumption 13): paste each share link over its `link`,
and its name over its content entry. Nothing else changes: `presetPayload` decodes whatever the link carries, the
theme and the aspect picks included. The review's probes use Vessport Null and the `kr1nd4ra` plot by name, so a later
probe run picks its worlds again.

### 61. Accessibility Review

Requested by Crawford at the 2026-11-02 plan review. A fresh pass over the shipped UI before launch: focus order and
keyboard navigation through the nav panel, the section tabs, the roster and the off screen; the reduced-motion paths
(the scene wash, the boot theatre, the robots' and camera's motion); contrast of the console palette and the off
screen's veil and footer; labels and roles on the 13 control primitives and the dialogs. CLAUDE.md asks for basic a11y
checks on every PR; roadmap 18 (Cabinetry Verification: Accessibility & Performance) was the last planned pass and was
cut on 2026-10-22 before it ran, and the UI has been rebuilt since (roadmap 45, 57). Not yet scoped: a short interview
decides the checklist and the tools (an axe run in the browser, a keyboard walk, a screen-reader pass). Plan.md Stage 5.

Inputs from the 2026-11-14 component review ([archive/component-fixes.md](archive/component-fixes.md), items M8, M10,
L4, L7, L8 and L25 to L28). Each was read from the code, none was seen in a browser, so each is a thing to check, not
yet a thing to build:

- **The phone nav sheet has no close control inside it** (M10). It is a modal `Dialog` opened by the phone bar's
  `Toggle`, which sits outside it, so while the sheet is open the menu's ✕ is hidden from assistive tech and Escape is
  the only way out from inside. The roster's Move sheet has the same gap. A `Dialog.Close` in each sheet is the fix.
- **Delete and Factory Reset do not say they open a dialog** (M8). `Button` already takes `expanded` and `controls`,
  so the attributes can be added without making `Button` a Radix `Trigger`; the hand-rolled focus return in
  `CompanyCrudControls`, `OffScreen` and `OffScreenConfirm` works and can stay.
- **A primitive disabled on its own may show no change** (L4). `Toggle`, the three sliders and `SectionTabs` have no
  `[data-disabled]` rule; their dimmed look comes from a `.sc-held-off` ancestor. Check whether any of them is ever
  disabled outside one (the review's own example, the company cap, disables a `TextInput` and a `Button`, which do
  have rules).
- **The switch's name repeats its visible label** (L7): `aria-labelledby` to the `DualLabel` would do, and would keep
  the lore line out of the name.
- **A long press on a roster tile returns focus to the Move chip**, not the tile face that was held (L8).
- **The power rocker ignores reduced motion** (L25): its 0.06 s thunk and 1.0 s motor return always animate.
- **The rocker's `role="status"` announces nothing** (L26): only its `aria-label` changes, and a live region
  announces content.
- **The boot theatre skips on a pointer press only** (L27): no key skips it (reduced motion already does).
- **Radio options and section tabs pop on hover but not on focus** (L28), where `Button` and `NavBox` pop on both.
  Check the `:focus-visible` styles first; the review did not read the CSS.

### 62. Misc Review Items (a Bucket)

Opened by Crawford at the 2026-11-02 plan review: a place to add small review findings as he finds them, text content
included, to fix in one pass (plan.md Stage 6). One bullet per item, dated; when the pass runs, each bullet becomes its
own commit, and the item archives when the list is empty.

- 2026-11-02 — Roadmap 57's copy stand-ins, all marked in `src/content/`: the five theme sentences, the Melody label and
  four Melody sentences, the Envelope, Distance and Voice labels, names and sentences, a save row's "saved …"
  (`home.ts`; Roll was one too, until backlog 64 replaced it with Crawford's Scan), `Loaded Under` (`company.ts`, `probe.ts`), the lore footer, the Factory Reset body (`session.ts`). Roadmap
  [58](roadmap.md#58-themes-and-aspects-refinement)'s copy step rewrote the theme and aspect names and sentences (PR
  #600; Crawford, 2026-11-05: "copy is fine", a once-over to come); the rest is here.
- 2026-11-02 — Tone's `The AudioContext is "suspended"` console warning on every world rebuild while off (a pick or
  Scan): a warning, not an error, to silence or accept.
- 2026-11-02 — The off screen's unsaved line (`home.off.unsavedWarning`, "Picking another transmission discards this
  world's unsaved changes."): under backlog [64](archive/backlog-archive.md#64-off-screen-current-stays-the-world-you-came-from-and-a-new-transmission-row-with-scan)
  picking no longer discards Current, powering on into another row does. Reword it.
- 2026-11-05 — A cut note stalls a slow-attack robot (roadmap
  [58](roadmap.md#58-themes-and-aspects-refinement) R2b, `CUT_RELEASE_SECONDS` in `AudioEngine.processMelodyStep`): a
  rest, staccato, staccatissimo or marcato releases in 30 ms, the level drops to zero, and an attack of about a second
  cannot climb back inside the next eighth or sixteenth, so the robot goes near silent. Kryndara's Drift Beacon, Neon
  Nomad and Neon Courier did at Accents 49; R4 moved Classic's Accents to 0-30 so no seed reaches the cutting marks, but
  a player dragging Accents past 34 (or Dramatic's 75-100, or a theme's rests) still gets it, with no setting that shows
  why. Options considered: release short only when the robot's attack fits inside the written note (recommended), a
  release that spans the gap to the next note, or reverting R2b.
- 2026-11-14 — `SignatureArrayDrawer` (`src/components/robot/SignatureArrayDrawer.tsx`) is rendered by no screen: the
  robot and company screens map `SignatureArrayLayer` themselves. It was left in when the unused Ping Controls drawer
  went (component review L12, [archive/component-fixes.md](archive/component-fixes.md)) because its test file renders
  it 38 times and is the main coverage of `SignatureArrayLayer`, which is in use. Removing it means re-pointing those
  tests at the layer (or at the screens) first. Crawford's call: do that, or keep the drawer as the tests' harness.
- 2026-11-16 — The lore titles on the Fleet Params and robot tabs need work (Crawford, 2026-11-11, step 3 of backlog
  [76](archive/backlog-archive.md#76-fleet-params-and-the-edit-tabs-regroup-re-order-respace)). Roadmap
  [91](roadmap.md#91-control-layout-tabs-sub-tabs-boxes-and-rows-for-fleet-params-and-the-probes) regrouped the tabs
  but left lore names to the content pass (its intent's Out of scope), so they are rewritten here, in
  `src/content/copy/`.

### 63. Style Fixes (a Bucket)

Opened by Crawford at the 2026-11-02 plan review: visual chrome fixes collected as he finds them, to fix in one pass
(plan.md Stage 7, beside backlog [1](#1-onload-better-power-off-background) and [3](#3-onload-sleeve-logo)). One bullet
per item, dated; each becomes its own commit when the pass runs, and the item archives when the list is empty.

- (none yet)

### 65. Robot: A Melody Strip Under the Accents Slider (and, Later, Editing the Notes)

Raised by Crawford on 2026-11-05, during roadmap [58](roadmap.md#58-themes-and-aspects-refinement)'s families listen:
a percentage is an arbitrary way to show the Accents slider. Picked from a pitch: a read-only strip under the slider
(Composition > Details, `CompositionDetailsSection` in `CompositionSections.tsx`; the Articulation panel it named went
in roadmap [91](roadmap.md#91-control-layout-tabs-sub-tabs-boxes-and-rows-for-fleet-params-and-the-probes)), one cell per melody event, each marked cell showing its score mark
(accent, marcato, tenuto, staccato, staccatissimo) and a bar for how long the note sounds (full, three quarters, half,
a quarter), with ticks on the slider's track where the next marks unlock (34 and 67, `ACCENT_TIER_2` and
`ACCENT_TIER_3`). It reads the marks `applyPerformanceMarks` already stamps on the robot's melody, so it shows what
plays rather than a formula, and since the stamps are seeded per note, dragging adds and removes marks without
reshuffling the rest. The Rests slider stamps the same events and could share the strip (a shaded tail on the bar).

**The can of worms (Crawford):** once the notes are on screen, users will want to edit them, pitches included. That is
the larger item and the reason this sits in the backlog, not the listen: editing a note touches the melody's
determinism (a robot's melody is generated from its `compositionSeed`; an edit would have to be a saved override, like
the session diff), the content layer (the mark names and legend), and long melodies (32 events need two rows or
narrower cells, and the cells must hold their size). Neighbours: roadmap
[32](roadmap.md#32-robot-melody-history--configuration-scrubber) (Melody history). Needs an interview before a spec:
read-only strip first, or the editor with it. Plan.md Post-launch.

**Note 2026-11-14:** the note and rhythm editing half belongs to roadmap
[90](roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts) (the score), where whether an
edit lasts is a question of who owns the data, the seed or the hand ([the idea](../ideas/the-score.md)).

### 74. Audio: Fade a Robot In and Out on Its Station Arcs

**Status (2026-11-11): off plan.md, not sequenced.** Crawford: no longer needed after backlog 60's changes (the last
robot stays up, battery sizes); possibly folded into the composition feature later.

**Update (2026-11-14): its fade-out shipped with backlog [84](#84-audio-keep-a-robot-playing-until-it-is-in-the-station).**
A homebound robot now plays until it is in its station and fades to silence over its entry arc, ending on the bar line
([spec](../specs/PLAY_UNTIL_IN_THE_STATION.md) §8). What is left here is the fade-in on the way out: an exiting robot
is heard at its regular volume at once, and Crawford did not ask for a ramp up at 84's gate (its Q2). Off the plan.

Moved out of backlog [60](archive/backlog-archive.md#60-audio-cover-the-silence-when-every-active-robot-is-charging) on 2026-11-11 (spec open
question A4), where it sat as a complementary note; 60's build did not touch it. As robots exit and enter stations,
their audio presence should fade in and out to mirror their visual presence — *Semantic Fade on Lifecycle Change*
policy: when `onLifecycleChange` fires, queue audio envelope fades through `AudioEngine` (never from GSAP timeline
callbacks; respects Strict Separation): `'active'` → linear fade-in envelope (0 → full gain, 1s duration matching the
exit arc), `'docked'` → linear fade-out envelope (full → 0, same duration). The fade respects existing `audioMode` and
load-budget standing. This creates audio/visual coherence without adding scheduling logic to the lifecycle — a robot's
sonic presence mirrors when it materializes and vanishes.

Since 60 the dock mutes a robot in `Docked` and `Undocking` (`isDockMuted`, `src/utils/robotAudibility.ts`) and a Solo
overrides it, so today a robot cuts in and out on those state changes; the fade would smooth exactly that edge. Needs a
short interview before a spec. Off the plan (this line said "Plan.md Stage 3" until 2026-11-14; it was taken off on
2026-11-11).

### 78. Off Screen: Make the Themes Obvious

Raised by Crawford on 2026-11-11 (item 7 of his list): the off screen's styling and wording should make the themes more
prominent and obvious. Today the fourteen themes sit in the Loading axis's row, labelled "Trace Type" with the hint
"select one" (`home.off.loading`, `home.off.loadingHint` in `src/content/copy/home.ts`), above the aspect rows ("Trace
Aspects", "select many"). Open: what doesn't read today (the row's label, where it sits, how the picked theme and its
sentence show). A sketch first. The theme sentences are still stand-ins on backlog
[62](#62-misc-review-items-a-bucket)'s list, so the wording pass can take them too. Plan.md Stage 7.
### 80. Audio: Notes Too Short to Hear the Instrument — More Guardrails

Raised by Crawford on 2026-11-11, "the most important one": many robots still play notes too short to hear their
instrument (the robot's voice: its oscillator layers, envelope, glide and filter). More guardrails are needed, and
Crawford will listen first to find where it happens.

Guards already in place, so the new ones build on them rather than repeat them:

- **Envelope times run 0–2 s** (`ENVELOPE_TIME_MAX_SECONDS`, `src/constants/index.ts`), and the shaped stages are seeded
  short (e16593e9, 2026-10-13). Back-to-back sixteenths under a multi-second attack and release held the gate open
  into a drone.
- **The attack rail.** A slow attack narrows the seeded Rhythmic Density band (`audibleDensityBand`,
  `ATTACK_REACH_SHARE` 0.5), measured against a sixteenth at the theme's top BPM. It applies at load and on an aspect
  deal. A hand edit is free.
- **A cut note's floor.** A rest, staccato, staccatissimo or marcato sounds at least `MIN_SOUNDING_SECONDS` (0.03 s)
  and releases in `CUT_RELEASE_SECONDS` (0.03 s) (`AudioEngine.processMelodyStep`). Backlog
  [62](#62-misc-review-items-a-bucket)'s 2026-11-05 bullet (a cut note stalls a slow-attack robot) is one case of
  this item and may move here.

**First, Crawford's listen.** Which worlds, themes, aspects and robots, and what it sounds like (a click, a blip with
no timbre, a voice that never opens). Tools to hand: the `?debug` audio HUD, Solo, and the headless-Chrome probe
recipe that read `envelope.value` on live notes (2026-10-13). A measure-first pass could also list each seeded robot's
shortest sounding note against its attack and decay, to point the listen.

**The first listen found a bug, fixed 2026-11-11.** On `?seed=ez84fjmr&x=93&y=-146&theme=shatter&load=full` Crawford
heard the first robots play a few notes, then only clicks. Their oscillators had stopped: the Oscillator Leak Fix's
disconnect (`src/engine/tonePatches.ts`, backlog 32) also cut the newest node's frequency whenever a rest or cut note
gave an Oscillator two nodes at once, so it ran at 0 Hz and each note was the envelope shaping a DC step. The wrapper
now reconnects the live nodes; the cause, the measurements and the fix are in
[AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#tone-patch-the-per-note-oscillator-leak) ("The reconnect"). Any theme could hit it,
and short releases made it worst, so the rest of this item waits for a **second listen** on the fixed build: what is
still too short once every note keeps its pitch.

Seen in the same probe, for the second listen: swells drove `adsr.attack` to 4–5 s on 0.124 s sixteenths (Neon Wisp,
Azure Nomad and Rust Seeker in that world), which the attack rail does not guard; it acts at load and on a deal only.

**Then, to work out from what the listen finds:** which notes count as too short (against the attack, the attack plus
decay, or a fixed floor per voice), and which lever guards it: the seeded bands (density, note lengths, envelope), the
cut release (62's recommended option: release short only when the attack fits inside the written note), or a floor at
play time. An interview after the listen, then a spec. Plan.md Stage 3.

### 81. Monitor Mode Made Trustworthy — Highlight you can hear, from a robot that is playing, and the mode on every card

Raised by Crawford on 2026-11-11, in a review of how Auto, Solo, Mute and Highlight work. Of six findings he kept four
and called two features:

- **Highlight cannot be heard.** It halves every other robot's note velocity in `scheduleNote` (the `anyHighlight`
  block, `src/engine/AudioEngine.ts`), nominally 6 dB, and the velocity curve and the master compressor flatten it.
- **A silenced robot's Highlight still dims the players.** The check reads only the dock, so a Highlight on a robot
  silenced by another robot's Solo, or standing by over the Audio Load budget, still halves the robots that sound.
- **The budget gives Highlight no rank.** Only a Solo evicts, so on a Light tier a highlighted robot can stand by.
- **Nothing on a card or tile says which mode a robot carries**, and the roster tile's one-line status (`job ·
  docking · activity · status`) cuts the audio state with its ellipsis on the desk.

**The shape** (from the intent, every guess confirmed): Highlight becomes a bus-gain dip of about 10 dB on every robot
but the highlighted ones, ramped both ways, and the velocity halving goes. A Highlight counts only while its robot is
sounding, and the budget admits Solo, then Highlight, then Auto. The robot screen, the phone band and the roster tile
lead with the robot's own mode as a light and a word (Auto green, Solo yellow, Mute red, Highlight blue), lit only
while the robot sounds; Emitting / Standing by / Disabled go. The tile reads mode · job · docking · activity, and on
the desk holds two lines.

**Out of scope** (spec §1.8): `isRobotAudible` and the note-trigger rule; the two findings kept as features (a Mute
on the last robot defeats the stay-up rule, and a company's mode is a broadcast to its members); any mark in the world
view (the body guardrail stands); the editor's Monitor Mode radio; the power rocker's light and its four colours;
backlog [74](#74-audio-fade-a-robot-in-and-out-on-its-station-arcs) (the dock fade) and
[79](archive/backlog-archive.md#79-robots-move-in-time-with-their-own-melody) (a per-note pulse).

**Status:** intent confirmed 2026-11-11 ([intent](../intent/monitor-mode-trustworthy.md)), spec written the same day
([spec](../specs/MONITOR_MODE_TRUSTWORTHY.md), §7.2 Q1–Q2 at their defaults until the gates), plan written
([plan](../tasks/MONITOR_MODE_TRUSTWORTHY.md): Task 0, Part A Tasks 1–4 then Crawford's ear, Part B Tasks 5–11 then
his eye, docs, archive). Building on `feature/monitor-mode-trustworthy`. Plan.md Stage 3.

### 84. Audio: Keep a Robot Playing until It Is in the Station

**Status (2026-11-14): intent confirmed** ([intent](../intent/play-until-in-the-station.md)): at the port the robot
fades to silence by the next bar line while its entry arc stretches to the same length, or, with less than half a
measure left, holds for the bar and takes the whole next measure; the docking machine and the way out are untouched;
the overlap of robots at one station is judged by eye at a gate, no rule up front. **Spec and plan written the same
day** ([spec](../specs/PLAY_UNTIL_IN_THE_STATION.md), [plan](../tasks/PLAY_UNTIL_IN_THE_STATION.md)): the dock's
silence begins at `'charging'`, not at the `Docked` landing; a station fade system on the sixteenth grid applies the
half-measure rule and schedules the ramp and the arc; a turn-back reverses the arc and ramps the volume back.
Eighteen tasks. **Built 2026-11-14** on `feature/play-until-in-the-station` (Tasks 1–17; Checkpoints A, the engine's
fade and B passed with Crawford, B with three fixes he asked for); what shipped and what is left open are in the
spec's §8, "As built". Two follow-ups split off as [88](#88-power-the-world-timelines-resume-before-the-audio-clock)
and [89](#89-audio-the-note-events-lead-counts-from-tonenow). Archived after the merge (Task 18).

Raised by Crawford on 2026-11-12, during backlog [79](archive/backlog-archive.md#79-robots-move-in-time-with-their-own-melody)'s spike. 79's
notes show what a robot is playing, so they stop when it goes quiet, and a robot heading home goes quiet long before
it disappears. He wants it to keep playing until it is in its station.

**Today.** A robot's audio follows its docking state, and its swim home does not:

- A recalled robot lands on `Docked` at the first measure tick at or after the measure following the recall
  (`dockingHoldUntilMeasure: measure + 1`, `src/systems/robotSystems.ts`), so within one measure, wherever it is.
  [ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#the-docking-state-machine) says so: "a recalled robot can land on `Docked`
  while it is still swimming home, and the work loop simply finishes the trip."
- A `Docked` robot is silent (`isDockMuted`, `src/utils/robotAudibility.ts`).
- The work loop meanwhile swims it home (`activity: 'returning'`), plays the arc into the station (`'entering'`) and
  only then writes `'charging'` (`src/systems/workLoop.ts`).

So for most of the trip home the robot is in view and makes no sound.

**What it touches, so an interview comes first** (CLAUDE.md: ask before changing the audio architecture):

- **Two machines, two clocks.** ROBOT_LIFECYCLE.md: the docking machine never reads `activity`. Keeping the robot
  audible until it is in the station means either the mute follows the work loop's arrival, or the landing waits for
  it. Each breaks that rule somewhere, and which is the design question.
- **What a landing does.** `landOnDocked` is where the battery starts to recharge and the melody's pitch drift is
  stored. Whether those move with the mute or stay on the measure.
- **The Audio Load budget.** A robot muted by the dock stands by and gives up its voice (`audioBudgetSystem.ts`,
  [AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#audio-load-budget)); a robot kept playing keeps its voice and its place in the
  sounding set for the length of the swim.
- **What reads "is it sounding".** The mode light on a card and a tile, and the Deck's count of active probes.
- **The way out.** Whether a robot leaving its station is heard before it appears, the mirror of this, to be checked.
- **Backlog [74](#74-audio-fade-a-robot-in-and-out-on-its-station-arcs)** (fade a robot's audio in and out on its
  station arcs), off the plan since 2026-11-11. This item is the same edge: 74 would smooth it, this one moves it.
  Whether 74 folds into this is Crawford's call.

Plan.md Stage 4.

### 86. World: Move the Whole World to a Measure

Agreed by Crawford on 2026-11-12, in the interview for backlog
[82](archive/backlog-archive.md#82-audio-the-chord-cycle-does-not-always-change-on-time)'s fix: part two of the one music clock
([intent](../intent/one-music-clock.md)), split out of part one so the open questions below do not hold it up. An
engine call that moves the whole world to a given measure: the chords, the melody steps, and each robot's battery,
docking and whether it is playing. No player-facing control; that comes with the features in
[87](#87-composition-loops-recordings-from-measure-to-measure-links-at-a-measure).

**Why the whole world.** The battery and docking cycle is counted in measures
([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md)). If the music moved to measure 40 and the robots stayed at measure 12,
"measure" would mean two things.

**What it builds on.** Part one: the chord, the measure and the melody step all read the clock, so moving the clock
moves them. The battery and docking cycle already replays from power-on (World Clock,
[intent](../intent/world-clock-deterministic-lifecycle-replay.md)).

**Open, so an interview comes first:**

- **What the world looks like after a jump.** The robots' work loop (work sites, charging stations, recalls, the
  swim home) runs on wall-clock time, not measures. After a jump a robot whose battery says "docked" may be standing
  at a work site mid-job. Whether the work loop is re-derived, snapped, or left to catch up is the design question.
- **What stays on the wall clock.** The in-world day does (CLAUDE.md's guardrail), so a jump moves the music and the
  robots but not the time of day.
- **Repeats after a jump.** Read from Tone 15.1.22's source, not measured: a repeat moved by a `ticks` change keeps its
  original offset from the bar (`TransportRepeatEvent._restart`), so anything still on a repeat must have started on
  the bar.
- **The sound, not only the notes.** Global LFOs and effect tails run on their own timing; whether a jump matters to
  them is part of [87](#87-composition-loops-recordings-from-measure-to-measure-links-at-a-measure)'s question.

Depends on 82's fix (part one). Not yet placed in plan.md.

### 87. Composition: Loops, Recordings from Measure to Measure, Links at a Measure

Raised by Crawford on 2026-11-12, in the same interview, as where the measure work is heading. He has no vision yet
for how it goes. In his words: "i want users to be able to isolate loops and export recordings. so they'd want to make
all their compositional changes, then they'd want to find the right place to start and finish the recording. or they
may want to share a link to their composition at a certain measure."

**The promise they share.** The same world at the same measure gives the same music. Backlog
[82](archive/backlog-archive.md#82-audio-the-chord-cycle-does-not-always-change-on-time)'s fix makes it true for the notes (part one); anything
built against the clock from now on should keep it true.

**What each needs, as far as is known:**

- **Isolate a loop** (play a stretch of measures over and over): part one; and, if every pass has to sound the same
  and not only play the same notes, the global LFOs and effects synced to the clock (the LFO bank and the Free/Sync
  toggle, [intent](../intent/free-sync-toggle.md)).
- **Export a recording from one measure to another:** part two
  ([86](#86-world-move-the-whole-world-to-a-measure)) to start at the first measure, and an audio export. The app has
  no recorder today.
- **A link that opens at a measure:** the world link ([intent](../intent/short-world-link.md)) plus a measure, and part
  two to arrive there.

Interview first, when Crawford has a vision for it. Depends on 82's fix and on 86. Not yet placed in plan.md.

### 88. Power: The World Timelines Resume Before the Audio Clock

Found by backlog [84](#84-audio-keep-a-robot-playing-until-it-is-in-the-station)'s headless probe on 2026-11-14
([plan](../tasks/PLAY_UNTIL_IN_THE_STATION.md), Checkpoint B). On a power-on after a pause, `powerController.resume()`
calls `AudioEngine.resume()`, which starts the context's `resume()` without waiting for it, then `resumeWorldTimelines()`
at once. So every `'world'` timeline runs again while the context clock is still stopped: a station arc measured 0.1–0.3 s
ahead of its fade afterwards (three runs, headless Chrome; a real device may resume faster). For 84 that means a quiet
last note can be skipped when the skew is larger than the arc's lead (`AudioEngine.secondsUntilHeard`), and it is not
84's alone: anything drawn against the audio (the note cloud, the swims against the music) starts out of step by the
same amount.

The obvious shape is to resume the world timelines (and the loop clock) when the context reports `'running'`, not
before; the order and the "a no-op unless paused" guard in `powerController.ts` would have to survive a resume that
never comes (backlog [42](#42-audio-does-a-long-pause-on-ios-safari-come-back-measure-first)). Measure on a real
device first. Not yet placed in plan.md.

### 89. Audio: The Note Events' Lead Counts from Tone.now()

Noticed while building backlog [84](#84-audio-keep-a-robot-playing-until-it-is-in-the-station)'s fixes on 2026-11-14,
not measured. `announceTriggeredNote` (`src/engine/AudioEngine.ts`) gives each note event a `lead` of
`max(0, at − Tone.now()) + outputLatencySeconds()`, the time until the note leaves the speakers. But `Tone.now()` is the
context's `currentTime` plus Tone's `lookAhead` (0.1 s), so a note scheduled at its Transport callback's time reads a
lead about one lookahead short: the note cloud ([backlog 79](archive/backlog-archive.md#79-robots-move-in-time-with-their-own-melody))
may draw each note that much early. 84's `AudioEngine.secondsUntilHeard(time)` counts from `currentTime` instead; the
probe confirmed that convention for the station fade. Check against the cloud's own timing tests and by eye before
changing anything: the cloud's lead may have been tuned with the offset in it. Not yet placed in plan.md.

### 96. Audio: Robots Are Wildly Uneven in Loudness, and Bass Robots Vanish on Small Speakers

Found by Crawford on 2026-11-30 while listening to [roadmap 95](roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots)'s world tune (feature B, Gate B): so many
robots differ so much in volume, before any slider, that some are effectively silent even while they sing the tune.
It is not the tune's problem alone: a quiet robot is quiet playing its own melody too. It just shows up most clearly
on the tune.

**What varies** (a census of the 1,452 seeded robots of the 121 sim worlds, `generateRobotRosterBaseline`, 2026-11-30;
p10 to p90):

- **Layer-gain sum** (`robot.layerGain`, 0.2–1.2 each, Coaxial and Harmonic each a coin flip for 0): 0.59 to 2.25, about
  12 dB. The biggest gain spread.
- **Attack**: median 0.75 s; 40 % of robots over 1 s. A note shorter than the attack never reaches full level, though the
  development floor (`developmentFloor`, `ATTACK_REACH_SHARE` 0.5) already ties away notes the attack cannot climb halfway.
- **Sustain**: 0.11 to 0.91, so a long note's level after the decay can sit anywhere from about −19 dB to about −1 dB.
- **Volume** (`robot.masterVolume`): 0.65 to 0.90 of the slider, which the 40 dB taper (`volumePositionToGain`) turns
  into about 10 dB of bus gain. (Corrected 2026-11-30 by the measurement below. This line first said "only about 3 dB",
  which read the slider position as a gain.)
- **Filter**: 6.2 % of robots are bandpass accent robots, and 5.4 % have a cutoff under 1 kHz (`robot.accentFilterFreq`,
  400–2500 Hz, Q 3–8).
- **Waveform**: each layer is an even five-way pick (`robot.waveform`), so about two in five layers are sine or
  triangle, which have few or no harmonics.

**The octave problem.** `robot.octaveRegister` is an even pick over `OCTAVE_REGISTERS` (`src/data/octaveRegisters.ts`),
so one robot in five is `bass` (octaves 1–3) and one in five `low` (2–4). In the census 23.4 % of robots have a range
centred on octave 2 or lower, and 41.2 % on octave 3 or lower. The tune is sung in the middle of a robot's range
(`singersTune`, `src/engine/worldTune.ts`), so a bass robot sings it at octave 2, with fundamentals around 65–130 Hz.
Laptop and phone speakers typically give little below about 150–200 Hz (general knowledge, not measured here), so a sine
or triangle bass robot there has almost nothing a small speaker can play, whatever its gain. A sawtooth, square or pulse
keeps upper harmonics, so it should survive better. No gain fix reaches this.

**What feature B did, scoped to the tune** (on `feature/world-melody-b`, 59bc3897, unmerged): a singer's bus is
lifted by `TUNE_LIFT_REFERENCE` (1.8) over its layer-gain sum times how far its attack climbs on the notes it sings,
capped at +12 dB (`src/engine/tuneLift.ts`). Over the census that is no lift for 27.5 %, a median of +2.4 dB, +9.7 dB
at p90, and 6.7 % at the cap. It counts layer gain and attack only: not sustain, register, waveform or filter, and
nothing at all for a robot playing its own melody. A flat ×1.4 velocity lift was tried first and reverted: note
velocity is clamped at 1, so it topped out around +3 dB. (Retired by open point 2's floor, below: `tuneLift` is
deleted.)

**Measured, 2026-11-30 (open point 1).** Every robot's level, read from a render of its own voice.

*Method.* An offline render (`Tone.Offline`, mono, 48 kHz) of each of the 1,452 census robots (about 740 distinct
voices: a company member has its founder's), run in the dev server's page in headless Chrome. The voice is the engine's own:
`createCompositeVoice` built as `reserveVoice` builds it (the sounding layers, the shared phase, detune and pulse width),
then `robotBusGain(masterVolume)` and the bus filter. Each robot plays three programmes at 70 BPM: one 4 s note in the
middle of its range; its home melody (`composeRobotMelody`, with the motif accent, rests and marks as `stepNotes` reads
them at a journey level of 0, velocity 0.6) for 8 measures over the table's first four chords; and the world's tune
(`singersTune` at its own floor and range) for 4 measures. The reading is loudness as BS.1770 defines it (K-weighted,
gated, in LKFS; a difference is in LU, which is a dB). Three more readings ride with it: A-weighted, and K-weighted after
a 4th-order high-pass at 200 Hz and at 400 Hz, two stand-ins for a small speaker. Those two are models: no laptop or
phone was measured.

*The tool, checked.* A full-scale 997 Hz sine reads −3.01 LKFS, in the reader alone and through `Tone.Offline`. The A
curve is within 0.1 dB of the standard from 63 Hz to 1 kHz (0.3 dB over at 4 kHz). Against the live engine: in a
powered-on world (0:0, 78 BPM, the tune dial at 0) each robot's composite output was tapped through a copy of its bus
for five minutes. Eleven of the twelve read within 3 LU of their offline number (mean 0.7 under, the largest gaps 2.9
under and 3.0 over). The twelfth read 10.2 LU over; it is the journey case under "Limits".

*Not in the render:* the panner (centre for all), the sends and rooms, the master chain, a robot's LFO links, the
Dynamics velocity roll, the journey's level, and the tune's dip and lift (the lift is added to the tune's reading by
arithmetic).

**What it found.**

1. **The spread is real and large.** On its own melody a robot reads a median −31.5 LKFS, p10 −42.0, p90 −24.2: 17.8 LU
   from p10 to p90. Inside one world the loudest and the quietest robot are a median 20.6 LU apart (11.5 to 31.8 over
   p10 to p90 of the worlds). Against its own world's median, 16.4 % of robots sit 6 LU or more under (two of twelve),
   8.6 % 10 or more (one of twelve), 4.1 % 15 or more and 1.5 % 20 or more. On the tune the spread is 16.8 LU.
2. **The near-silent robots are the band-pass ones.** The 6.2 % of robots with a band-pass bus filter (90 of 1,452)
   read a median −46.3 LKFS against −31.0 for a low-pass robot: 15 LU quieter, a median 12.3 LU under their own world's
   median and 24.9 under at p10. Of the 22 robots 20 LU or more under their world, 17 are band-pass. The only three
   robots that read nothing above −70 LKFS are band-pass bass robots of sine and triangle layers: the band sits at 800
   to 2,500 Hz (Q 5 to 7), the notes under 250 Hz, and those waves have little or nothing up there to pass.
   Without the band-pass robots the tail shrinks (5.3 % are 10 LU or more under their world) but the spread stays:
   16.3 LU.
3. **What moves the level, ranked** (a straight-line fit of the own-melody reading on eleven settings; the swing is
   the fit's change from a setting's p10 to its p90):

   | Setting | Swing | Note |
   |---|---|---|
   | Band-pass filter | 16.5 LU | for the 6.2 % that have one |
   | Layer-gain sum | 10.5 LU | 0.9 LU a dB over 11.6 dB of setting; the largest share of the variance |
   | Volume | 10.0 LU | 10 dB of bus gain; the register bias puts bass 8 dB over treble (median 88 % against 68 %) |
   | Notes a bar | 8.4 LU | denser is louder: a median −33.4 at 1 to 3 notes, about −29.5 at 8 or more |
   | Register | 4.1 LU | about 1 LU an octave, higher is louder, with Volume held |
   | Attack | about 3 LU | a median −31.2 under 0.2 s, −34.2 at 1.5 s and over |
   | Sustain | under 1 LU | 7 LU on a held note, but a melody's notes end before the decay (median 0.9 s) gets there |

   Waveform also counts: among one-layer robots a square or pulse reads about 5 LU over a triangle or a sawtooth. The
   fit explains 72 % of the variance and leaves 9.6 LU from p10 to p90.
4. **What a trim worked out from the settings could reach** (the spread left, p10 to p90, by a straight-line model):
   17.8 LU as seeded; 13.9 counting Volume and layer gain; 13.2 adding the attack's reach (feature B's two factors);
   10.7 adding sustain, the register and the filter (the filter is nearly all of that step); 9.6 with all eleven. The
   rest is in how wave, filter, register and envelope combine, which a render reads and a straight line does not.
5. **The singer's lift helps, bluntly.** It takes the tune's spread from 16.8 to 13.3 LU. Singers 6 LU or more under
   the 75th percentile fall from 36.1 % to 14.6 %, and those 12 or more under from 13.5 % to 5.7 %; 17.5 % of singers
   are pushed 3 LU or more over that mark. The lift follows the real shortfall weakly (R² 21 %): it sees neither
   Volume nor the filter. Its attack term is nearly idle, because `singersTune` has already tied away the short notes:
   a singer's attack reaches a median 100 % on the tune's notes (p10 94 % at 70 BPM, 84 % at 100).
6. **The register and the small speaker** (own melody; the loss is the drop under each high-pass model, median and
   p90):

   | Register | LKFS | A-weighted | Lost at 200 Hz | Lost at 400 Hz |
   |---|---|---|---|---|
   | bass | −29.6 | −39.2 | 5.6, 13.4 | 9.0, 23.9 |
   | low | −30.9 | −38.4 | 2.2, 9.6 | 6.3, 19.1 |
   | mid | −32.3 | −36.3 | 0.1, 3.7 | 2.4, 8.2 |
   | high | −31.9 | −34.0 | 0.0, 0.1 | 0.2, 3.3 |
   | treble | −33.0 | −34.4 | 0.0, 0.0 | 0.0, 0.1 |

   A bass robot whose every layer is a sine or a triangle (71 of 337) loses a median 8.5 LU at 200 Hz and 23.7 at
   400 Hz; one with no such layer loses 4.8 and 7.3. Under the 400 Hz model a third of bass robots and a fifth of low
   ones sit 15 LU or more under the fleet's median (about 5 % and 3 % full range). Volume's register bias makes bass
   the loudest register on the K scale and still leaves it 5 dB under treble A-weighted, so how even the registers
   sound depends on the speaker and on how loud it is played.
7. **Tempo hardly moves it.** The same 360 robots at 100 BPM read a median 0.1 LU from their 70 BPM number; those with
   an attack of 1.5 s or more read 1.2 LU quieter (2.9 at p10). 40 BPM was not run.

*Limits.* A slow robot's level follows its journey, and the render plays the home melody only. In the live check the
robot that read 10.2 LU over its offline number has a 1.83 s attack and a home melody of six quarter-second notes: it
reads −49.4 on that melody, −34.4 on a held note and −39.2 live, where the journey's ties lengthen its notes. For 7.9 %
of robots the home melody reads 6 LU or more under their held note, so for those the numbers above are the quiet end.
No phone or laptop speaker was measured.

*A trap for the next offline probe.* Inside the app's page, `Tone.Offline` renders every released note at 0 Hz: the
oscillator patch (`src/engine/tonePatches.ts`) disconnects a node's frequency in `onended`, and Tone's offline context
runs every timeout before it renders. The probe replaced that handler in its own page, for offline contexts only. The
app never calls `Tone.Offline`, so nothing a user hears is affected.

The probe is `npm run perf:loudness` (`scripts/perf/robot-loudness.mjs`;
[PERFORMANCE.md](../PERFORMANCE.md#robot-loudness--npm-run-perfloudness-backlog-96-2026-11-30) has the method and the
flags). The live cross-check was a scratch script and is not in the repo.

**Open:**

1. ~~**Measure before modelling.**~~ Done on 2026-11-30, above. Still unmeasured: a real phone or laptop speaker.
2. **Fleet-wide evenness.** For example, a seeded trim on each robot's bus from a loudness estimate (layers, sustain,
   waveform, filter, register), so robots start roughly even and the Volume slider means the same on every robot. That
   would replace feature B's singer-only lift, or set its reference. What the measurement adds: the band-pass robots
   are the largest single step (15 LU, 6 % of robots); layer gain and the seeded Volume are about 10 LU each; sustain
   need not be counted; and a straight-line estimate stops near 10 LU of spread, so the choice is between a better
   estimate and a trim taken from a render.
   **Interviewed 2026-11-30** ([intent](../intent/robot-loudness-floor.md)): Crawford wants a floor, not evenness. A
   hidden lift, worked out live from a robot's settings, raises the quiet tail and leaves the spread; the Volume slider
   keeps its whole range; a singer is louder than the rest, on the same estimate, which retires feature B's formula;
   and on seed a band-pass robot of sine or triangle layers is not dealt the low octaves. The
   [spec](../specs/ROBOT_LOUDNESS_FLOOR.md) and the [plan](../tasks/ROBOT_LOUDNESS_FLOOR.md) follow it (2026-11-30).
   **Answered: built 2026-11-30 to 12-01** on `feature/robot-loudness-floor` (the plan's 22 tasks; the spec's
   [§8, "As built"](../specs/ROBOT_LOUDNESS_FLOOR.md#8-as-built)). Every robot's bus is lifted up to a floor of
   −26 LKFS (read with Volume at 100 %), by at most +12 dB, from an estimate of its voice level worked out from its
   settings (`src/engine/voiceLevel.ts`) and followed within a sixteenth of any edit; a robot singing the tune is
   lifted to 3 dB over the loudest robot that is not, on the same estimate and the same cap, and `tuneLift` is deleted;
   and on seed a band-pass robot whose sounding layers are all sines or triangles, at bass, low or mid, takes the
   low-pass. Nothing is shown, stored or saved. Both gates kept every pick (Crawford, 2026-12-01). The probe's run
   (121 worlds at 70 BPM, the fleet as it ships): robots 10 / 15 / 20 LU or more under their world's median go from
   8.1 / 3.7 / 1.2 % to 4.3 / 1.4 / 0.3 %, with 26.7 % lifted (a median 3.8 dB); the singer is as loud as every other
   robot in 66.0 % of cases (20.5 % unlifted) and as three in four in 89.6 % (45.4 %); the loudest world's summed
   level does not move.
   **Still open after it:** the tail is smaller, not gone (the floor leaves a quiet seeded Volume alone by design, and
   the estimate does not read a sparse melody or a slow attack on short notes); the band-pass robots at bass whose
   layers are not all pure, which the seed rule does not cover (the census's sixteen read around −45, twelve of them
   still 3 LU or more under the floor after +12; spec Q2); Trench now deals no band-pass robot at all, since the rule
   moves every one, which is his to keep or rule on; the spec's Q1 to Q5 were built at their defaults, not answered
   in words; and `perf:level --robot-volume-full` no longer finds the Volume slider (since Levels' sub-tabs,
   roadmap 91), so the floor's effect on a hand-pushed master is unmeasured.
3. **The octave.** Options include narrowing or raising the bass registers, singing the tune higher than the middle of
   a low robot's range, favouring harmonic-rich waveforms for bass robots, or accepting it as how the bass registers
   sound on small speakers. What the measurement adds: it is the sine and triangle bass robots that vanish (a median
   24 LU lost under the 400 Hz model, against 7 for a bass robot with no such layer), and Volume's register bias
   already lifts bass by 8 dB over treble. That is Crawford's ear's call, on a phone. Left out of the intent above on
   his word (2026-11-30): it waits for that listen.

Not yet placed in plan.md.

