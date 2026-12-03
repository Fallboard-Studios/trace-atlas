# Plan

The order in which the open work gets done, agreed with Crawford on 2026-10-22, re-ordered with him on 2026-11-02, and
re-ordered again on 2026-12-02 to his launch scope: a music box, not a music generator
([the idea](../ideas/launch-scope.md)). Later the same day its melody and chords became songs and sections
([the idea](../ideas/songs-and-sections.md)): Stages 1 to 5 follow that doc's "Scope, in order", and Stages 6 to 11
follow the launch scope's items 3 to 8.
This file is an opinion, re-ordered whenever priorities move; the records it points at are [roadmap.md](roadmap.md)
(phases) and [backlog.md](backlog.md) (smaller items), which since 2026-11-02 share one counter, so a number names one
item across the three files (the overlap below 58 predates the rule and stays). Nothing is described twice: each line
here is a stage, a number, one sentence and a link, and the detail, decisions and open questions live behind the link.
When an item ships it moves to the archives in the usual way and its line here is deleted.

Reading the stages: each one ends at a point where Crawford listens or looks before the next begins. "Interview" means
`/interview-me` → spec → plan before any code, as CLAUDE.md's workflow skills require.

**Until launch, no number is opened for a new idea** (Crawford, 2026-12-02): a new idea goes on the After launch list
below. A stage's own item that has no number yet takes one when its interview opens.

## Stage 1 — Songs on today's notes

- Roadmap [97](roadmap.md#97-the-song-form-a-world-plays-songs-built-from-sections) **The song form** — a world plays
  a setlist of songs built from sections, and a section says who is out: the written shapes, the gap after an outro,
  the opener, chords that restart with each section, every robot still on its own melody, and the world tune (roadmap
  [95](roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots)) off `main`. Interviewed 2026-12-02
  ([intent](../intent/song-form.md)); [spec](../specs/SONG_FORM.md) approved 2026-12-02;
  [plan](../tasks/SONG_FORM.md) written the same day ([scope](../ideas/songs-and-sections.md#scope-in-order), step
  1). **Built:** the world tune's removal merged (PR #670); the form is built on `feature/song-form`, and **the stop
  point passed** (Gate B, 2026-12-03: "sections sound different and songs end"), so Stages 2 to 4 go ahead on songs
  and sections. Next: his PR, then the archive.

## Stage 2 — The company melody

- No number yet. **The company melody** — a company sings its lead's melody with harmonies by seat, and a section's
  variation says who sings and how. The interview paused on 2026-12-02 resumes here
  ([scope](../ideas/songs-and-sections.md#scope-in-order), step 2).

## Stage 3 — How busy

- No number yet. **Development by song** — the song's arc and the section set how developed each group is, in place
  of the journeys. Interview first ([scope](../ideas/songs-and-sections.md#scope-in-order), step 3).

## Stage 4 — The catalogue

- Backlog [7](backlog.md#7-audio-tagged-chord-progressions-seeded-mood-chain--tag-filter) **Tagged progressions** —
  one mood of progressions, each tagged with the sections it can go in, with no tag filter and no Mood row; C major
  is home. Interview first ([scope](../ideas/songs-and-sections.md#scope-in-order), step 4; backlog
  [17](archive/backlog-archive.md#17-audit-lfo-drift--audio-swells--ping-variance--replayability-findings)'s archived
  audit notes feed its determinism design).
- No number yet. **The variation rows** — the section variations filled to Crawford's 28, by ear, with the two fade
  endings and the doubled chorus he described in Stage 1's interview
  ([intent](../intent/song-form.md#for-stage-4)).

## Stage 5 — The line on the Deck

- No number yet. **The section on screen** — one read-only line that names the song and the section
  ([scope](../ideas/songs-and-sections.md#scope-in-order), step 5).

## Stage 6 — Mix

- No number yet. **The mix** — fine tuning, overall and for the themes, once the notes have stopped changing.
- Backlog
  [96](backlog.md#96-audio-robots-are-wildly-uneven-in-loudness-and-bass-robots-vanish-on-small-speakers) **The phone
  listen** — whether bass robots vanish on a small speaker; Crawford's ear.
- Backlog [80](backlog.md#80-audio-notes-too-short-to-hear-the-instrument--more-guardrails) **Notes too short to hear
  the instrument** — waits on Crawford's second listen.

Stages 1 to 4 and 6 change what a seed plays, so they land before the preset links.

## Stage 7 — Options

- No number yet. **An Advanced switch** — hides controls and deletes none; which controls stay on screen is settled
  screen by screen.

## Stage 8 — Content

- No number yet. **The content once-over** — easing the sci-fi; a list of renamed terms is written first.
- Backlog [62](backlog.md#62-misc-review-items-a-bucket) **The misc bucket** — its text findings are fixed in this
  pass, and the rest with it.
- Roadmap [91](roadmap.md#91-control-layout-tabs-sub-tabs-boxes-and-rows-for-fleet-params-and-the-probes) **The
  control layout's content sweep** — the new tab names have no lore and World's intro is a draft (its "Not shipped").

## Stage 9 — UI

- Backlog [63](backlog.md#63-style-fixes-a-bucket) **The style bucket** — the UI list: written in one sitting, then
  closed; restyle, not rebuild.
- Backlog [78](backlog.md#78-off-screen-make-the-themes-obvious) **Off screen: themes made obvious** — style and
  wording; a sketch first.
- Backlog [3](backlog.md#3-onload-sleeve-logo) **Sleeve logo** — Crawford makes it.
- Backlog [1](backlog.md#1-onload-better-power-off-background) **Off background art** — blocked on the artwork.
- Roadmap [91](roadmap.md#91-control-layout-tabs-sub-tabs-boxes-and-rows-for-fleet-params-and-the-probes) **Featured
  styling** — the featured controls carry a flag and a class and no style yet (its "Not shipped").

## Stage 10 — Docs

- No number yet. **One line on the Deck** — says what the app is; small, and before the component. Stage 5's line may
  already be it.
- Roadmap [51](roadmap.md#51-guide-a-read-only-branch-that-teaches-the-whole-app) **The Guide** — the component that
  helps a stranger understand what they are looking at; the first thing to slip if the list runs long.

## Stage 11 — Launch

- Backlog [61](backlog.md#61-accessibility-review) **Accessibility review** — a bounded pass: keyboard, focus,
  contrast, reduced motion.
- No number. **An iPhone check** — and with it the three items parked for want of an iPhone or a Mac (below).
- Roadmap [59](roadmap.md#59-launch) **Launch** — backlog
  [45](backlog.md#45-off-screen-crawfords-three-preset-links) (the three preset links) first, as the last change that
  touches generation; then the URL, hosting, launch.

## After launch

- **Audio:** backlog [6](backlog.md#6-audio-groove-feature) **Groove**; backlog
  [65](backlog.md#65-robot-a-melody-strip-under-the-accents-slider-and-later-editing-the-notes) **Melody strip** (the
  read-only strip; its editing half closed 2026-12-02); sections that set the mix, a tempo that eases in an outro, a
  vamp and alternate verses ([songs and sections](../ideas/songs-and-sections.md#not-doing-and-why)); a lower tempo
  cap with 32nd notes ([the song form](../intent/song-form.md#tempo)).
- **Stats:** backlog [18](backlog.md#18-telemetry-charts-of-notes-played-jobs-worked-fleet-activity) **Telemetry charts**
  (needs the visit log; shares its storage decision with 25).
- **World:** backlog [25](backlog.md#25-neighbourhood-map-coherent-districts-and-the-visited-log) **Neighbourhood map,
  visited log** (moving through the world; a generation change); backlog
  [10](backlog.md#10-visuals-atmospheric-animations) **Fog, dust, precipitation**; robots that gather on screen for a
  section ([songs and sections](../ideas/songs-and-sections.md#not-doing-and-why)).
- **New ideas** raised before launch are added here, in a line, without a number.

## Parked (not sequenced)

- Roadmap [69](roadmap.md#69-the-leaner-synth-layer-robot-voices-on-native-nodes) **The leaner synth layer** — 67's
  G2b, spun off at its Gate A; 67's Gate B passed without it (2026-11-10), so it waits on a need.
- Backlog [42](backlog.md#42-audio-does-a-long-pause-on-ios-safari-come-back-measure-first) **Does a long pause on iOS
  Safari come back?** — together with roadmap [53](roadmap.md#53-per-mover-compositor-layers)'s Safari look (spec §5.3's
  manual list) and backlog [75](archive/backlog-archive.md#75-navigation-close-back-the-browsers-back-button-and-the-navs-width)'s
  browser Back check (its spec §7.2 Q4, run with `docs/sketches/tools/browser-back-probe.html`); all three wait on a
  Mac or iPhone being to hand, and Stage 11's iPhone check is the occasion.
- Backlog [34](backlog.md#34-audio-upgrade-tone-once-the-leak-fix-is-latest-then-delete-the-patch) **The Tone
  upgrade** — waits for a Tone with the leak fix to be npm's `latest`; it then deletes `tonePatches.ts`.
- Decisions, not work, left on four stubs: roadmap [43](roadmap.md#43-robot-jobs-and-charging-stations) (parks below
  the roof), [45](roadmap.md#45-layout-rework-shell-nav-section-tabs-roster-off-screen) (three notes),
  [52](roadmap.md#52-job-decorations-six-small-animations-on-the-orbiters-work) (the spec questions shipped as proposed)
  and [58](roadmap.md#58-themes-and-aspects-refinement) (whether a theme presets a Mood, once backlog 7 lands).
