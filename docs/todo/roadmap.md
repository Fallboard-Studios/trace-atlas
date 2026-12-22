# Roadmap

Completed and cut phases have been moved to [docs/todo/archive/roadmap-archive.md](archive/roadmap-archive.md) to keep this file focused on what's still open. Phase numbers are never reused or renumbered when a phase moves — every cross-reference from specs/tasks/intent docs and from this file's own internal links stays valid whichever file a phase currently lives in. **Since 2026-11-02 the roadmap and [backlog.md](backlog.md) share one counter** (Crawford): a new phase or item takes the next number after the highest in either file, so a number names one item across the three todo files; the earlier overlap below 58 stays as it is. The next free number is recorded in the backlog's header.

The order the open phases and backlog items get done in is [plan.md](plan.md); this file is the record, that one is the sequence.

## 0. LFO integration

**Done — Tone.js LFO engine (`src/engine/lfoEngine.ts`) and modulation types shipped; foundational work predating this doc's `**Done**`-stamp convention.**

## 1. Architecture & Components

**Done — Design System foundation (`ControlSchema`, `src/data/`, `src/components/ui/`) shipped; foundational work predating this doc's `**Done**`-stamp convention.**

## 2. Layout

**Done — mobile-first app shell, sticky transport/metadata bar, and planet-size-derived time shipped; foundational work predating this doc's `**Done**`-stamp convention.**

## 3. Hub

**Done — data-driven Hub Nav (Audio Rig / Sector Settings / Robot Selection tiles) shipped; the hub-nav model itself was later fully replaced by [Phase 22](#22-navigation--layout-rewrite)'s Navigation & Layout Rewrite.**

## 4. Audio Rig

**Done — `AudioRigDrawer` with all global effect blocks, live-wired to `AudioEngine`/`lfoEngine`, shipped.**

## 5. Sector Settings

**Done — `SectorSettingsDrawer` (Planet Calibration / Plot Tuning) shipped; the noise dead-zone Known Issue below was resolved via `LOCALE_SEED_DECOUPLING`.**

## 6. Robot Melody & Seed Engine

**Done — see [docs/specs/ROBOT_MELODY_SEED_ENGINE.md](../specs/archive/ROBOT_MELODY_SEED_ENGINE.md).**

## 7. Robot Systems Engine

**Done — see [docs/specs/ROBOT_SYSTEMS_ENGINE.md](../specs/archive/ROBOT_SYSTEMS_ENGINE.md).**

## 8. Robot Selection

**Done — see [docs/specs/ROBOT_SELECTION.md](../specs/archive/ROBOT_SELECTION.md).**

## 9. Robot Options

**Done — see [docs/specs/ROBOT_OPTIONS.md](../specs/archive/ROBOT_OPTIONS.md) and [docs/tasks/ROBOT_OPTIONS.md](../tasks/archive/ROBOT_OPTIONS.md), plus post-launch fixes.**

## 10. Companies

**Done — see [docs/specs/COMPANIES.md](../specs/archive/COMPANIES.md) and [docs/tasks/COMPANIES.md](../tasks/archive/COMPANIES.md).**

## 10.1 Attenuation Style (single-planet reskin)

**Done — see [docs/specs/ATTENUATION_STYLE.md](../specs/archive/ATTENUATION_STYLE.md) and [docs/tasks/ATTENUATION_STYLE.md](../tasks/archive/ATTENUATION_STYLE.md).**

## 10.2 LFO Modulation Engine (Stacked LFO Drift)

**Done — see [docs/specs/LFO_DRIFT.md](../specs/archive/LFO_DRIFT.md) and [docs/tasks/LFO_DRIFT.md](../tasks/archive/LFO_DRIFT.md); superseded in shape (not scope) by 10.3's 4-group reshape.**

## 10.3 LFO Modulation Engine — Multi-Group Drift

**Done — see [docs/specs/LFO_DRIFT_GROUPS.md](../specs/archive/LFO_DRIFT_GROUPS.md) and [docs/tasks/LFO_DRIFT_GROUPS.md](../tasks/archive/LFO_DRIFT_GROUPS.md).**

## 10.4 Attenuation Style Internal Rename

**Done — see [docs/specs/ATTENUATION_STYLE_RENAME.md](../specs/archive/ATTENUATION_STYLE_RENAME.md) and [docs/tasks/ATTENUATION_STYLE_RENAME.md](../tasks/archive/ATTENUATION_STYLE_RENAME.md).**

## 10.5 Company Assignment: Select → RadioButton

**Done — see [docs/specs/COMPANY_ASSIGNMENT_RADIO.md](../specs/archive/COMPANY_ASSIGNMENT_RADIO.md) and [docs/tasks/COMPANY_ASSIGNMENT_RADIO.md](../tasks/archive/COMPANY_ASSIGNMENT_RADIO.md).**

## 11. Console Theming — Cut

**Cut at Crawford's call after being fully implemented and evaluated — see [docs/CONSOLE_THEMING.md](../CONSOLE_THEMING.md) for the full retrospective.**

## 11.1.1 Oblique Cabinetry: Foundation & Button

**Done — see [docs/specs/OBLIQUE_CABINETRY_FOUNDATION.md](../specs/archive/OBLIQUE_CABINETRY_FOUNDATION.md) and [docs/tasks/OBLIQUE_CABINETRY_FOUNDATION.md](../tasks/archive/OBLIQUE_CABINETRY_FOUNDATION.md).**

## 11.1.2 Oblique Cabinetry: Toggle

**Done — see [docs/specs/OBLIQUE_CABINETRY_TOGGLE.md](../specs/archive/OBLIQUE_CABINETRY_TOGGLE.md) and [docs/tasks/OBLIQUE_CABINETRY_TOGGLE.md](../tasks/archive/OBLIQUE_CABINETRY_TOGGLE.md).**

## 11.1.3 Oblique Cabinetry: SliderLinear (Voxel-Track Foundation)

**Done — see [docs/specs/OBLIQUE_CABINETRY_SLIDER_LINEAR.md](../specs/archive/OBLIQUE_CABINETRY_SLIDER_LINEAR.md) and [docs/tasks/OBLIQUE_CABINETRY_SLIDER_LINEAR.md](../tasks/archive/OBLIQUE_CABINETRY_SLIDER_LINEAR.md).**

## 11.1.4 Oblique Cabinetry: SliderLog

**Done — see [docs/specs/OBLIQUE_CABINETRY_SLIDER_LOG.md](../specs/archive/OBLIQUE_CABINETRY_SLIDER_LOG.md) and [docs/tasks/OBLIQUE_CABINETRY_SLIDER_LOG.md](../tasks/archive/OBLIQUE_CABINETRY_SLIDER_LOG.md).**

## 11.1.5 Oblique Cabinetry: SliderCenteredZero

**Done — see [docs/specs/OBLIQUE_CABINETRY_SLIDER_CENTERED_ZERO.md](../specs/archive/OBLIQUE_CABINETRY_SLIDER_CENTERED_ZERO.md) and [docs/tasks/OBLIQUE_CABINETRY_SLIDER_CENTERED_ZERO.md](../tasks/archive/OBLIQUE_CABINETRY_SLIDER_CENTERED_ZERO.md).**

## 11.1.5.1 Oblique Cabinetry: SliderLinear vertical box verification

**Done — one real bug found and fixed (`CabinetBox`'s left-face wall height); see [docs/CONSOLE_THEMING.md](../CONSOLE_THEMING.md)'s "Voxel-track sliders" section.**

## 11.1.5.2 Oblique Cabinetry: SliderLog vertical box verification

**Done — same shared fix as 11.1.5.1, verified against `SliderLog`'s real vertical consumers; no `SliderLog`-specific issues found.**

## 11.1.5.3 Oblique Cabinetry: SliderCenteredZero vertical box verification

**Done — same shared fix as 11.1.5.1, verified against `SliderCenteredZero`'s real vertical consumers; no correction needed.**

## 11.1.6 Oblique Cabinetry: RadioButton

**Done — see [docs/specs/OBLIQUE_CABINETRY_RADIO_BUTTON.md](../specs/archive/OBLIQUE_CABINETRY_RADIO_BUTTON.md), [docs/tasks/OBLIQUE_CABINETRY_RADIO_BUTTON.md](../tasks/archive/OBLIQUE_CABINETRY_RADIO_BUTTON.md), and [docs/intent/oblique-cabinetry-radio-button.md](../intent/archive/oblique-cabinetry-radio-button.md).**

## 11.1.7 Oblique Cabinetry: AccordionContainer

**Done — see [docs/specs/OBLIQUE_CABINETRY_ACCORDION_CONTAINER.md](../specs/archive/OBLIQUE_CABINETRY_ACCORDION_CONTAINER.md), [docs/tasks/OBLIQUE_CABINETRY_ACCORDION_CONTAINER.md](../tasks/archive/OBLIQUE_CABINETRY_ACCORDION_CONTAINER.md), and [docs/intent/oblique-cabinetry-accordion-container.md](../intent/archive/oblique-cabinetry-accordion-container.md).**

## 11.1.8 Oblique Cabinetry: Select — Cut

**Cut before any implementation began — `Select` itself was removed by [10.5](#105-company-assignment-select--radiobutton), leaving no trigger to wire into Cabinetry.**

## 11.1.9 Oblique Cabinetry: TextInput / CoordsInput

**Done — see [docs/specs/OBLIQUE_CABINETRY_TEXT_INPUT.md](../specs/archive/OBLIQUE_CABINETRY_TEXT_INPUT.md), [docs/tasks/OBLIQUE_CABINETRY_TEXT_INPUT.md](../tasks/archive/OBLIQUE_CABINETRY_TEXT_INPUT.md), and [docs/intent/oblique-cabinetry-text-input.md](../intent/archive/oblique-cabinetry-text-input.md). Closing stamp added 2026-09-27; confirmed shipped on `main` via `599ea19`.**

## 12. Font Sizes: App-Wide Type Scale

**Done — see [docs/intent/type-scale.md](../intent/archive/type-scale.md), [docs/specs/TYPE_SCALE.md](../specs/archive/TYPE_SCALE.md), and [docs/tasks/TYPE_SCALE.md](../tasks/archive/TYPE_SCALE.md). Merged via PR #457.**

## 13. Bug: Vertical Slider Label Overflow

**Done — confirmed shipped on `main`; fixed by switching vertical slider `overflow-y` from `auto` to `hidden`.**

## 14. Visual Identity: Color Scheme & Trait-Based Theming

**Done — see [docs/intent/color-scheme-trait-theming.md](../intent/archive/color-scheme-trait-theming.md), [docs/specs/COLOR_SCHEME_TRAIT_THEMING.md](../specs/archive/COLOR_SCHEME_TRAIT_THEMING.md), and [docs/tasks/COLOR_SCHEME_TRAIT_THEMING.md](../tasks/archive/COLOR_SCHEME_TRAIT_THEMING.md).**

## 15.1 Component: SliderLinear Read-Only Mode

**Done — see [docs/specs/SLIDER_LINEAR_READ_ONLY.md](../specs/archive/SLIDER_LINEAR_READ_ONLY.md).**

## 15.2 Redesign: Robot Cards

**Done — see [docs/specs/ROBOT_CARDS_REDESIGN.md](../specs/archive/ROBOT_CARDS_REDESIGN.md) and [docs/intent/robot-cards-redesign.md](../intent/archive/robot-cards-redesign.md).**

## 16. Redesign: Company CRUD Area

**Done — narrower scope than originally drafted (Company Section Enhancements + Company CRUD Button Preview + 10.5's Select→RadioButton swap); see [docs/specs/COMPANY_SECTION_ENHANCEMENTS.md](../specs/archive/COMPANY_SECTION_ENHANCEMENTS.md) and [docs/specs/COMPANY_CRUD_BUTTON_PREVIEW.md](../specs/archive/COMPANY_CRUD_BUTTON_PREVIEW.md).**

## 15.3 Redesign: Robot Detail Top Card

**Done — see [docs/intent/robot-detail-top-card-redesign.md](../intent/archive/robot-detail-top-card-redesign.md), [docs/specs/ROBOT_DETAIL_TOP_CARD_REDESIGN.md](../specs/archive/ROBOT_DETAIL_TOP_CARD_REDESIGN.md), and [docs/tasks/ROBOT_DETAIL_TOP_CARD_REDESIGN.md](../tasks/archive/ROBOT_DETAIL_TOP_CARD_REDESIGN.md).**

## 17.1 Styling Overhaul: Sleeve / Tablet-Off State

**Done — styled directly by Crawford, confirmed 2026-09-27; no separate spec pass. See [docs/todo/archive/roadmap-archive.md#171-styling-overhaul-sleeve--tablet-off-state](archive/roadmap-archive.md#171-styling-overhaul-sleeve--tablet-off-state).**

## 17.2 Styling Overhaul: Console Hub (No View Selected)

**Done — superseded rather than built as originally scoped, confirmed by Crawford 2026-09-27. See [docs/todo/archive/roadmap-archive.md#172-styling-overhaul-console-hub-no-view-selected](archive/roadmap-archive.md#172-styling-overhaul-console-hub-no-view-selected).**

## 17.2.1 Performance: View-Switch Profiling Harness & Baseline

**Done — see [docs/PERFORMANCE.md](../PERFORMANCE.md). Implemented on `bug/view-change-slowdown`, merged via PR #484.**

## 17.2.2 Performance: Lazy-Mount Collapsed Accordion Content

**Done — see [docs/specs/ACCORDION_LAZY_MOUNT.md](../specs/archive/ACCORDION_LAZY_MOUNT.md) and [docs/tasks/ACCORDION_LAZY_MOUNT.md](../tasks/archive/ACCORDION_LAZY_MOUNT.md). Merged via PR #484.**

## 17.2.3 Performance: CabinetBox Mount-Time Layout Thrash

**Never built — mooted by [Phase 22](#22-navigation--layout-rewrite)'s Navigation & Layout Rewrite, whose one-node-mounted-at-a-time content model sidesteps this class of problem by construction.**

## 17.2.4 Performance: Audio Scheduling Headroom (Tone lookAhead)

**Closed without building, 2026-09-27 — confirmed by Crawford.** No longer needed: the Audio Load Budget's (17.2.6) `latencyHint` preset switch already covers the "reduce audible dropouts on a slow device" goal this item was scoped for. Raising `lookAhead` itself was never implemented. See [docs/todo/archive/roadmap-archive.md#1724-performance-audio-scheduling-headroom-tone-lookahead](archive/roadmap-archive.md#1724-performance-audio-scheduling-headroom-tone-lookahead).

## 17.2.5 Performance: Idle Paint & Composite Cost

**Done — merged via PR #524 (`perf/idle-paint`); the real-phone confirmation was never recorded here, and [53](#53-per-mover-compositor-layers) replaced the moving-layer split it built. Moved to [the archive](archive/roadmap-archive.md#1725-performance-idle-paint--composite-cost).**

## 17.2.6 Performance: Audio Load Budget

**Implemented — see [docs/specs/AUDIO_LOAD_BUDGET.md](../specs/archive/AUDIO_LOAD_BUDGET.md) §8 "As Shipped" and [docs/tasks/AUDIO_LOAD_BUDGET.md](../tasks/archive/AUDIO_LOAD_BUDGET.md). Merged via PR #485/#486.**

## 17.2.7 Performance: Robot LFO Priming

**Done — merged via PR #520 (`bug/LFO-load`); superseded by [17.2.8](#1728-performance-lfo-bank). Moved to [the archive](archive/roadmap-archive.md#1727-performance-robot-lfo-priming).**

## 17.2.8 Performance: LFO Bank

**Done — merged via PR #521 (`feature/LFO-pool`); its last open item (an Attenuation Style switch re-primes a running bank) merged via PR #579 (`perf/as-switch-reprimes-lfo-bank`). Moved to [the archive](archive/roadmap-archive.md#1728-performance-lfo-bank).**

## 17.3 Styling Overhaul: Robot Views

**Cut, 2026-10-22 (Crawford) — never interviewed; the Layout Rework ([45](#45-layout-rework-shell-nav-section-tabs-roster-off-screen)) restyled these views instead. Moved to [the archive](archive/roadmap-archive.md#173-styling-overhaul-robot-views).**

## 17.4 Styling Overhaul: Audio Rig View

**Cut, 2026-10-22 (Crawford) — never interviewed; superseded by [45](#45-layout-rework-shell-nav-section-tabs-roster-off-screen). Moved to [the archive](archive/roadmap-archive.md#174-styling-overhaul-audio-rig-view).**

## 17.5 Styling Overhaul: Sector Settings View

**Cut, 2026-10-22 (Crawford) — never interviewed; superseded by [45](#45-layout-rework-shell-nav-section-tabs-roster-off-screen). Moved to [the archive](archive/roadmap-archive.md#175-styling-overhaul-sector-settings-view).**

## 18. Cabinetry Verification: Accessibility & Performance

**Cut, 2026-10-22 (Crawford) — never run as the single pass it describes; the UI it was written against has since been rebuilt by [45](#45-layout-rework-shell-nav-section-tabs-roster-off-screen). Moved to [the archive](archive/roadmap-archive.md#18-cabinetry-verification-accessibility--performance).**

## 19. Test Coverage: Untested Core Modules

**Done — merged via PR #501 (`tests/core-modules-coverage`). Moved to [the archive](archive/roadmap-archive.md#19-test-coverage-untested-core-modules).**

## 20. Session Storage

**Done — merged via PR #503 (`feature/session-storage`); the autosave amendment and its removal followed in #506 (`features/session-updates`). Moved to [the archive](archive/roadmap-archive.md#20-session-storage).**

## 20.5. World Clock: Deterministic Lifecycle Replay

**Done — merged via PR #507 (`feature/worldclock`). Moved to [the archive](archive/roadmap-archive.md#205-world-clock-deterministic-lifecycle-replay).**

## 21. Sector Settings: Shareable Link Import/Export

**Done — merged via PR #508 (`feature/sharing`). Moved to [the archive](archive/roadmap-archive.md#21-sector-settings-shareable-link-importexport).**

## 22. Navigation & Layout Rewrite

**Done — full suite green, merged via PR #489. Checkpoint 4 confirmed complete.**

## 23. Nav Panel — Scrollable Views + New Section Depth

**Done — merged via PR #489 (same branch as 22). Checkpoint 6 confirmed complete.**

## 24. Nav Panel: Underline Link & Deepest-Level Auto-Expand — Superseded

**Superseded 4 days later by [Phase 25](#25-nav-panel-replace-underline-with-a-colored-cabinet-box) — `UnderlineLink.tsx` no longer exists; the auto-expand behavior it introduced remains live.**

## 25. Nav Panel: Replace Underline with a Colored Cabinet Box

**Done — merged via PR #491.**

## 26. Fleet Params Content Rework

**Done — merged via PR #492.**

## 27. Nav ↔ Accordion Sync

**Done — merged via PR #495.**

## 28. Robot Section/Subsection Config Consolidation

**Done — merged via PR #496.**

## 29. Nav Panel: Home Button, Welcome Text, Breadcrumb

**Done — merged via PR #497.**

## 30. Layout Updates Pass: Settings / Probes / Companies Content Restructuring

**Done — landed via PR #493 (`layout/more-content`) and part of #496; the four open items from the 2026-09-27 audit were closed as obsolete by Crawford on 2026-10-22. Moved to [the archive](archive/roadmap-archive.md#30-layout-updates-pass-settings--probes--companies-content-restructuring).**

## 31. Deterministic Robot Melody Generation

**Done — merged via PR #504 (`feature/deterministic-robot-melody`). Moved to [the archive](archive/roadmap-archive.md#31-deterministic-robot-melody-generation).**

## 32. Robot Melody History / Configuration Scrubber

**Closed 2026-12-02, not built (Crawford: "close all six").** A history of a robot's past settings is not part of a music box's launch ([the launch scope](../ideas/launch-scope.md)). Moved to [the archive](archive/roadmap-archive.md#32-robot-melody-history--configuration-scrubber).

## 33. Free | Sync Toggle

**Done — merged via PR #522 (`feature/sync-toggle`). Moved to [the archive](archive/roadmap-archive.md#33-free--sync-toggle).**

## 34. Layout Updates Pass 2: Post-Sync-Toggle Row Reshuffle

**Done — merged via PR #523 (`layout/post-sync-toggle`). Moved to [the archive](archive/roadmap-archive.md#34-layout-updates-pass-2-post-sync-toggle-row-reshuffle).**

## 35. World Palette Pull

**Done — merged via PR #525 (`feature/world-colors`). Moved to [the archive](archive/roadmap-archive.md#35-world-palette-pull).**

## 36. Robot Live Visuals

**Done — merged via PR #526 (`feature/robot-rework`); the hand-drawn shapes it animated were replaced by [39](#39-gem-polygon-robots-branch-a). Moved to [the archive](archive/roadmap-archive.md#36-robot-live-visuals).**

## 37. Robot Greebles

**Done — merged via PR #526 (`feature/robot-rework`); superseded by [39](#39-gem-polygon-robots-branch-a), which removed the greebles. Moved to [the archive](archive/roadmap-archive.md#37-robot-greebles).**

## 38. Robot Layer Markers

**Done — merged via PR #526 (`feature/robot-rework`); superseded by [39](#39-gem-polygon-robots-branch-a), which removed the layer sockets. Moved to [the archive](archive/roadmap-archive.md#38-robot-layer-markers).**

## 39. Gem Polygon Robots (Branch A)

**Done — merged via PR #527 (`feature/orbiting-polygons`, which carried `back-to-gen-robots`). Moved to [the archive](archive/roadmap-archive.md#39-gem-polygon-robots-branch-a).**

## 40. Orbiting Polygons

**Done — merged via PR #527 (`feature/orbiting-polygons`), redesigned mid-build from orbits to docking. Moved to [the archive](archive/roadmap-archive.md#40-orbiting-polygons).**

## 41. Robot Halo and Lit Lines

**Done — merged via PR #528 (`feature/mystery-light`). Moved to [the archive](archive/roadmap-archive.md#41-robot-halo-and-lit-lines).**

## 42. World View Districts

**Done — on main since PRs #534–#536 (D1 came in with `planning/jobs-locales-docking`, D2 and D3 with `feature/world-atmosphere`). Moved to [the archive](archive/roadmap-archive.md#42-world-view-districts).**

## 43. Robot Jobs and Charging Stations

**Done — merged via PRs #537–#544 (`feature/jobs-lifecycle` through `feature/jobs-depth`) and #546 (docs). Moved to [the archive](archive/roadmap-archive.md#43-robot-jobs-and-charging-stations).**

### Still open

- **Background parks below the roof** (spec §7 Q6): 10 of 1 523 background sites over the
  121-seed grid park low; drop them or park beside them is Crawford's call
  ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#known-gaps)).

## 44. World Gem Material (Option A)

**Done — on main since PR #547 (`feature/layout-rework` carried `feature/world-gem`); the Task 20 by-eye look and Pixel listen were never recorded here. Moved to [the archive](archive/roadmap-archive.md#44-world-gem-material-option-a).**

## 45. Layout Rework (shell, nav, section tabs, roster, off screen)

**Done — merged via PR #547 (`feature/layout-rework`). Moved to [the archive](archive/roadmap-archive.md#45-layout-rework-shell-nav-section-tabs-roster-off-screen).**

### Open

- The meta box's selection lines were deleted after the code review (2026-10-11): every selection opens a branch
  and `goHome` clears both ids, so the Deck never has a selection. The halo stays; bring the lines back from git
  history (commit before this note) if a surface ever shows them.
- Compositor::Update is about 15–20 % higher on Fleet Params than on `main` (not a gate metric, not
  investigated).
- The Move sheet's 500 ms tap-hold was not tested on a touch device.

## 46. Mobile Deck Camera (the world crop on phones)

**Done — merged via PR #548 (`feature/deck-camera`) and #562 (`fix/deck-camera-idle-range`). Moved to [the archive](archive/roadmap-archive.md#46-mobile-deck-camera-the-world-crop-on-phones).**

## 48. One Day Clock: Remove the Measure-Based Day

**Done — merged via PR #552 (`fix/unused-clock-code`). Moved to [the archive](archive/roadmap-archive.md#48-one-day-clock-remove-the-measure-based-day).**

## 49. Robot Pan: a Pan Slider Beside Volume, with Auto

**Done — merged via PR #553 (`feature/panning-update`). Moved to [the archive](archive/roadmap-archive.md#49-robot-pan-a-pan-slider-beside-volume-with-auto).**

## 50. Audio Palette: New Attributes Without New Libraries

**Done — all seven sub-phases below merged (PRs #555–#559, #565 and #569); the remaining palette trials live in the backlog. Moved to [the archive](archive/roadmap-archive.md#50-audio-palette-new-attributes-without-new-libraries).**

## 50.1 Robot Articulation: Portamento, Envelope Curves, Bus Filter

**Done — merged via PR #555 (`feature/palette-articulation`). Moved to [the archive](archive/roadmap-archive.md#501-robot-articulation-portamento-envelope-curves-bus-filter).**

## 50.2 Robot Sends: Per-Robot Reverb and Delay Depth

**Done — merged via PR #556 (`feature/palette-sends`). Moved to [the archive](archive/roadmap-archive.md#502-robot-sends-per-robot-reverb-and-delay-depth).**

## 50.3 Global Colour: Saturation and BitCrusher

**Done — merged via PR #557 (`feature/palette-colour`). Moved to [the archive](archive/roadmap-archive.md#503-global-colour-saturation-and-bitcrusher).**

## 50.4 Global Modulation Pedal: AutoWah or Phaser

**Done — merged via PR #558 (`feature/palette-modulation`). Moved to [the archive](archive/roadmap-archive.md#504-global-modulation-pedal-autowah-or-phaser).**

## 50.5 Robot Performance: Dynamics, Rests, Accents, Humanize

**Done — merged via PR #559 (`feature/palette-performance`). Moved to [the archive](archive/roadmap-archive.md#505-robot-performance-dynamics-rests-accents-humanize).**

## 50.6 Global Pedals: Chorus, Tremolo, Vibrato, Frequency Shifter and Width

**Done — merged via PR #565 (`feature/pedals`). Moved to [the archive](archive/roadmap-archive.md#506-global-pedals-chorus-tremolo-vibrato-frequency-shifter-and-width).**

## 50.7 Robot Effect Sends: Grit, Shimmer and Double

**Done — merged via PR #569 (`feature/robot-effect-sends`). Moved to [the archive](archive/roadmap-archive.md#507-robot-effect-sends-grit-shimmer-and-double).**

## 51. Guide: A Read-Only Branch That Teaches the Whole App

Raised by Crawford, 2026-10-12: "I need a way to educate users on the overall usage of the app, not
just what an LFO is etc." Not yet interviewed or specced — run `/interview-me` → spec → plan before
building. Picked over the alternatives discussed the same day (see Not Doing). Build after
[45](#45-layout-rework-shell-nav-section-tabs-roster-off-screen) is merged, since it is laid out with
that phase's shell, nav panel and `SectionTabs`.

**Crawford, 2026-10-22:** a large undertaking, to be approached as such. The likely shape is one tabbed
window that shows everything, rather than a branch of nav pages; the interview starts from that.

**Crawford, 2026-12-02 ([the launch scope](../ideas/launch-scope.md)):** the first audience is curious non-musicians.
This is the last item before the launch checks and the first to slip; one line on the Deck that says what the app is
comes before it. [plan.md](plan.md) Stage 13.

### About

**The gap (verified 2026-10-12).** Every explanation in the app today sits at or below the screen
level: a `?` help popover on every value control (`ContentEntry.help`, `HelpPopover`), and one
collapsed More / Less `IntroPanel` per screen and per section (`fleet.root`, `fleet.pacing`,
`probe.root`, `probe.all`, `settings.*`, `company.*` in `src/content/copy/`). The only copy that said
what the app *is* — the Deck's welcome intro, `home.root` — was deleted with the Welcome accordion in
the layout rework's follow-up on `various-small-fixes` (uncommitted as of 2026-10-12; the text is
still at `HEAD:src/content/copy/home.ts` under `home.root`); `home.ts` then carries only the off
screen's label, power hint and Transmission row. The Deck shows the world and the meta box's
world line, nothing else. So a new user powers on, hears music, watches the robots swim, and nothing
tells them the probes are the voices, that batteries drive the silences, that Fleet Params is global
and Probes per-voice, that Companies are broadcast groups, or that Sessions and the share link are how
a world is kept. The per-control and per-section copy is reachable only once they already know to open
the nav and pick a branch.

**What ships.** A fifth top-level entry in the nav panel beside Fleet Params, Probes, Companies and
Settings — working name Guide; the lore name comes out of the interview — opening a read-only screen
built from `SectionTabs`, one tab per concept, the same shell as every other branch so it reads
identically on the desk and in the phone sheet. Candidate tabs, to be settled in the interview:

- **What you're hearing** — probes are voices; each plays its own seeded melody; battery drains,
  the probe docks and goes quiet, sometimes changes its tune, then returns. The day clock. Why the
  music never repeats exactly yet is replayable.
- **Where things are** — one paragraph per branch: Fleet Params (everything at once), Probes (one
  voice, or All Probes to shift them together), Companies (groups that broadcast edits), Settings
  (sessions, sharing, audio load). What the Deck and the meta box show.
- **A first path through** — a short numbered sequence against the live app: pick a probe on the
  roster, open a section, move a slider, hear it change, save, share.
- **Sound words** — the synth vocabulary the help popovers assume, in the copy-tone guide's human
  voice, in one place: oscillator, envelope, filter, LFO, swell, sync.

Copy is content-layer entries under a new `guide.*` area (`src/content/copy/guide.ts`, the existing
`intro` shape with limited HTML, DOMPurify-sanitised as `IntroPanel` already does), written to
[docs/reference/copy-tone-guide.md](../reference/copy-tone-guide.md): lore headlines, human bodies.
The deleted `home.root` copy is the seed for the first tab, not the finished text. No new primitives:
`SectionTabs` + `IntroPanel` (non-collapsible) per tab. Nothing interactive on the screen, so no state,
no store fields beyond the nav id the panel already keeps for a branch, and nothing in the
JSON-serialisable session.

### Not Doing (and why)

- **A first-run spotlight walk over the live UI** — needs a persisted "seen" flag, a step engine, real
  component coordinates, desk and phone variants, and it fights the shell's own rules (nothing pops
  that is not interactive; the off screen stays quiet). Revisit only if people demonstrably do not read
  the Guide.
- **The manual on the off screen** — read once, before anything has been heard, in the one place
  deliberately kept quiet. The off screen keeps its one-line power hint.
- **Restoring the Deck welcome intro alone** — considered as the cheap first step; it covers the
  mental model only if the user presses More, and the Deck is the world view. Whether the Guide's first
  tab's headline also surfaces on the Deck is an interview question, not a decision here.
- **External docs or a help site** — the app is the tablet; the Guide is in it, in its voice.

### Open

- Lore name and position in the nav (last, or first for a new user?).
- Which tabs, and whether "A first path through" reads as prose or as a numbered checklist.
- Whether the Guide tab the user last read is remembered (a `uiStore` field, serialisable) or always
  opens on the first tab.
- Whether any Guide passage is linked from the help popovers or section intros (a "more in the
  Guide" line), which would need a cross-branch nav action in `navActions.ts`.

## 52. Job Decorations (six small animations on the orbiters' work)

**Done — merged via PR #551 (`feature/job-decorations`). Moved to [the archive](archive/roadmap-archive.md#52-job-decorations-six-small-animations-on-the-orbiters-work).**

### Open

- Spec questions 1, 2, 3 and 5 (battery dim, identity colour, count 1, droplet numbers) shipped as the spec
  proposed them and were not separately confirmed by Crawford.
- ~~The Pixel listen (Task 15)~~ — passed 2026-10-22 via the Robot Effect Sends T21 runs (seven runs at Full and
  Standard with the decorations in both builds, fleet working, no stutter); the Full-tier cost cut it would have
  triggered is not needed. Recorded in docs/tasks/JOB_DECORATION.md and PERFORMANCE.md.

## 53. Per-Mover Compositor Layers

**Done — merged via PR #563 (`perf/per-mover-layers`). Moved to [the archive](archive/roadmap-archive.md#53-per-mover-compositor-layers).**

### Open

- **Safari**: spec §5.3's manual list has never been run in Safari. Checkpoints B and C passed in Chrome and Firefox
  (Crawford, 2026-10-24; ticked in [the plan](../tasks/PER_MOVER_COMPOSITOR_LAYERS.md)). Run it when a Mac or iPhone is
  to hand.

The archived Open list's other three items were settled after it was written: the document repaint was the harness
counting Chrome's whole-frame `#document` paint (the gate re-run passes at 0.08 × `main`); the Pixel `main` comparison
was closed by Crawford's decision on 2026-10-18; and the bubble strips were measured (review follow-up R5), their
busy-time miss accepted on 2026-10-18. See [PERFORMANCE.md](../PERFORMANCE.md) "the Task 20 gate, re-run with the
frame wrappers left out", "the Pixel A/B: not separable on the phone" and the two R5 sections.

## 54. Output Headroom: No Clipping Out of the Box

**Done — merged via PR #573 (`feature/output-headroom`), 2026-10-23. Moved to [the archive](archive/roadmap-archive.md#54-output-headroom-no-clipping-out-of-the-box).**

## 55. Robot Sends: One Table for the Five Sends

**Done — merged via PR #570 (`refactor/robot-send-table`), 2026-10-22. Moved to [the archive](archive/roadmap-archive.md#55-robot-sends-one-table-for-the-five-sends).**

## 56. Short World Link

**Done — merged via PR #581 (`feature/short-world-link`), 2026-10-26. Moved to [the archive](archive/roadmap-archive.md#56-short-world-link).**

## 57. The Off Screen: Power as Pause, the Two-Axis Chooser, Keep, and the Band Table

**Done — merged via PR #595 (`feature/off-screen`), 2026-11-01. Moved to [the archive](archive/roadmap-archive.md#57-the-off-screen-power-as-pause-the-two-axis-chooser-keep-and-the-band-table).**

## 58. Themes and Aspects Refinement

**Done — merged via PR #600 (`feature/themes-aspects-58`), 2026-11-05. Moved to [the archive](archive/roadmap-archive.md#58-themes-and-aspects-refinement).**

### Open

- Whether a theme should preset a Mood once backlog
  [7](archive/backlog-archive.md#7-audio-tagged-chord-progressions-seeded-mood-chain--tag-filter) lands. Backlog 7
  closed with roadmap 102 on 2026-12-11 and built no Mood, so there is none yet for a theme to preset; whether this
  closes too is Crawford's call.

## 59. Launch

Raised by Crawford at the 2026-11-02 plan review as plan.md's last stage. Not yet interviewed; the checklist is drafted
when the stage opens (the shipping-and-launch workflow skill), so the About below is the order he gave, not a spec.

### About

1. Paste the three preset links (backlog [45](backlog.md#45-off-screen-crawfords-three-preset-links)) first: the last
   change that touches generation, so nothing after it moves the worlds the presets show (roadmap 56 accepted that a
   generator change silently changes what a link plays).
2. Buy the URL.
3. Decide hosting; Crawford wants to consider hosting elsewhere.
4. Launch.

### Open

- The domain name and the host.
- What "launched" means for a tablet with no accounts and no server: the URL serves `main` and the three presets play.

## 69. The Leaner Synth Layer: Robot Voices on Native Nodes

Spun off from backlog [67](archive/backlog-archive.md#67-audio-the-desktop-crackles-at-full--the-graphs-standing-cost-leaves-no-headroom)
at its Gate A (Crawford, 2026-11-07: "later"), where it was hypothesis G2b. Not yet interviewed or specced.

### About

A robot's synth layer is a `Tone.Synth` per layer inside `createCompositeVoice`. Tone's wrapper carries unity Gains and
the Omni oscillator's Signals, about 21 nodes a robot by 67's spec count, and none of them changes the sound. This is
the one inaudible cut that reaches the busiest moments. At Full the sounding robots are most of the crest bucket's
load (0.44 of 0.63 on `ez84fjmr`, 0.36 of 0.52 on `bravo`, about 0.035–0.045 a robot), and 67's four other cuts
together take only about 0.07–0.09 off the crest.

The brief is 67's plan T18, which lists the four slices: a native layer behind the composite's `LayerRecord` surface,
then the live updates and link targets, then the articulation and the note path, then the A/B, census and listen. The
prices are in [scratchy-audio-phones.md](scratchy-audio-phones.md#backlog-67-the-decomposition-at-full-2026-11-06)
§2–§5.

### Open

- ~~Whether 67's Gate B listen passes without it, and so how soon this is needed~~ — it passed by ear on 2026-11-10
  (backlog [67](archive/backlog-archive.md#67-audio-the-desktop-crackles-at-full--the-graphs-standing-cost-leaves-no-headroom)
  closed), so this waits on a need; parked in [plan.md](plan.md#parked-not-sequenced).
- Whether a native envelope keeps the stored ADSR curves exactly, which is the listen's question.

## 90. The Score: Editable Chords, a Clock with Two Rulers, Hand-Edited Parts

**Closed 2026-12-02, not built (Crawford: "close all six").** The app is a music box, not a composition tool, so nothing in it lets a user edit chords, notes or time signatures ([the launch scope](../ideas/launch-scope.md)). Of what it took in, backlog [7](archive/backlog-archive.md#7-audio-tagged-chord-progressions-seeded-mood-chain--tag-filter) stays open as the launch list's chords, without a tag filter; backlog [20](archive/backlog-archive.md#20-audio-user-authored-progressions-and-tags-editor-ui--maybe), [86](archive/backlog-archive.md#86-world-move-the-whole-world-to-a-measure) and [87](archive/backlog-archive.md#87-composition-loops-recordings-from-measure-to-measure-links-at-a-measure) closed with it, as did the editing half of [65](backlog.md#65-robot-a-melody-strip-under-the-accents-slider-and-later-editing-the-notes). Moved to [the archive](archive/roadmap-archive.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts).

## 91. Control Layout: Tabs, Sub-tabs, Boxes and Rows for Fleet Params and the Probes

Built 2026-11-15 on `features/slider-layout-update`, not yet merged (Crawford opens the PR). Intent
[control-layout.md](../intent/control-layout.md), spec [CONTENT_LAYOUT.md](../specs/CONTENT_LAYOUT.md), plan
[CONTENT_LAYOUT.md](../tasks/CONTENT_LAYOUT.md), and Crawford's two sheets,
[Layout - Params.csv](../reference/Layout%20-%20Params.csv) and [Layout - Robots.csv](../reference/Layout%20-%20Robots.csv).
A layout pass with no behaviour change: no store action, audio call, schema range or saved value moved. Crawford's look
at three widths passed on 2026-11-15 (Fleet Params, then the robot, company and All Probes sub-tabs).

### Shipped

- **Fleet Params has seven tabs**: World, LFOs, EQ & Filters, Time & Space, Color, Modulation, Output. World holds
  Pacing and Settings (the Audio Load Budget, formerly the Audio Quality tab) as sub-tabs, and the screen opens on
  World > Pacing. Every tab is a sub-tab row now, so `SINGLE_PANEL` went.
- **Every robot tab has sub-tabs**, on the robot, company and All Probes screens alike: Levels (Mix, Sends),
  Composition (Rhythm & Melody, Details), Envelope (Contour, Character), Source (the three oscillators, then
  Filter). The section components split in two along the same lines, and the three old whole-tab composites
  (`AudioSettingSection`, `PingControlsCompositionSection`, `PingContourDrawer`) were deleted (Crawford, 2026-11-15),
  their tests moved onto the halves, and their files renamed for what they now hold: `LevelsSections.tsx`,
  `CompositionSections.tsx`, `EnvelopeSections.tsx`. Envelope's first sub-tab id is `envelopeContour`.
- **Every sub-tab is boxes and rows** as the sheets lay them out: a box is a top-level `DirectionalPanel`, a shared
  row a nested `'responsive'` one, and ids follow the sheets (`<owner>.p<n>`, `<owner>.p<n>.r<m>`). An effect's
  layout is data (`AudioRigEffectBlock.layout`, one walk in `AudioRigEffectPanel` replacing five hand-written
  branches). A sub-tab of several boxes keeps its heading on the first; Composition's Rhythm, Pitches and
  Articulation headings went.
- **32 featured controls** (24 fleet, 8 robot): `ControlSchemaBase.featured`, and `withFeaturedClass` puts
  `sc-featured` on the control's cell.
- **Ten labels renamed**: Settings (was Audio Quality), LFOs (LFO Bank), Color (Colour), Decay (Decay Mode),
  Octave Min and Octave Max (Lowest and Highest Octave), Attack, Decay, Sustain and Release (each without "Time" or
  "Level").
- **The intro panels stay**, at all five sites (removed and restored the same day); World has its own, and the
  Settings, Composition, Levels and Envelope intros were kept true as the layout moved.

### Not shipped

- **Featured styling.** No stylesheet names `sc-featured`; the flag and the class are in place for a later pass.
- **The content sweep.** The new names (World, Mix, Sends, Rhythm & Melody, Details, Character) have no lore, World's
  intro is a draft from Pacing's and Settings' own, and the open label groups (Auto, "Core Type", "Core Gain" and the
  like) are unchanged.

### Open

- Not placed in [plan.md](plan.md): it was built ahead of the sequence.

## 92. The Melody Journey: A Home Melody, and a Seeded Walk That Makes It Busier and Calmer

**Done — merged via PR #656 (`feature/melody-journey`), 2026-11-19. Moved to [the archive](archive/roadmap-archive.md#92-the-melody-journey-a-home-melody-and-a-seeded-walk-that-makes-it-busier-and-calmer).**

## 93. Journey Dynamics: A Melody Journey You Can Hear

**Done — on main via PR #657 (`docs/companies-together-intent`, which sat on `feature/journey-dynamics`), 2026-11-20. Moved to [the archive](archive/roadmap-archive.md#93-journey-dynamics-a-melody-journey-you-can-hear).**

## 94. Companies Together: A Company Leaves as One, and Comings and Goings Land on the Journey's Turns

**Done — merged via PR #660 (`feature/companies-together`), 2026-11-22. Moved to [the archive](archive/roadmap-archive.md#94-companies-together-a-company-leaves-as-one-and-comings-and-goings-land-on-the-journeys-turns).**

## 95. The World Melody: A Tune Each World Keeps, Sung by Its Robots

**Done — merged via PRs #662 and #664 (features A and B), then removed from `main` via PR #670
(`feature/world-tune-removal`), 2026-12-02, in roadmap
[97](#97-the-song-form-a-world-plays-songs-built-from-sections)'s Part 1. Moved to
[the archive](archive/roadmap-archive.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots).**

## 97. The Song Form: A World Plays Songs Built from Sections

**Done — merged via PR #670 (`feature/world-tune-removal`), 2026-12-02, and PRs #672 and #673 (`feature/song-form`),
2026-12-03. Moved to [the archive](archive/roadmap-archive.md#97-the-song-form-a-world-plays-songs-built-from-sections).**

### Open

- **A tempo drag up can empty an outro for two bars:** backlog
  [98](backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars), his "if it persists".

## 99. The Company Melody: A Company Sings Its Lead's Melody by Seat

**Done — merged via PR #676 (`feature/company-melody`), 2026-12-04. Moved to
[the archive](archive/roadmap-archive.md#99-the-company-melody-a-company-sings-its-leads-melody-by-seat).**

## 100. How Busy: A Song's Intensity Map Sets Who Is Out and How Developed They Play

**Done — merged via PR #679 (`feature/how-busy`), 2026-12-05. Moved to
[the archive](archive/roadmap-archive.md#100-how-busy-a-songs-intensity-map-sets-who-is-out-and-how-developed-they-play).**

### Open

- **A link or a save cannot carry a deleted company.** It is the session diff's gap (roadmap Phases 20 and 21),
  found by Task 40.
- **Left as they are at Gate B,** each his to raise again
  ([As built §8.5](../specs/HOW_BUSY.md#85-found-and-left-as-it-is)):
  - after a leave partway, the groups left rise about 10 points on one bar;
  - the borrower's risk after a tempo drag;
  - a tempo set before Power on misses the opener's first section;
  - Max Intensity's row is shorter at 390 px;
  - the lore label "Drift Reach".
- **Checkpoint C's Look** (a count rising partway) is his, at (4, 18) and 80 BPM.
- **The look's 2,742 underruns on Kryndara** were not measured against `main`.
- **Backlog [98](backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** was not seen, and it stays
  open.



## 101. The Catalogue: More Progressions, Two Fade Endings, a Doubled Chorus and a Five-Second Break

**Done — merged via PR #682 (`feature/catalogue-pin`) and PR #683 (`feature/catalogue-endings`), 2026-12-07. Moved to
[the archive](archive/roadmap-archive.md#101-the-catalogue-more-progressions-two-fade-endings-a-doubled-chorus-and-a-five-second-break).**

### Open

- **Left as they are at Gate B,** each his to raise again
  ([As built §8.2](../specs/THE_CATALOGUE.md#82-branch-two-the-break-the-endings-and-the-doubled-chorus)):
  - a thinning fade's last group heard in the break after a tempo drag;
  - fewer notes a bar after a drag to 160 BPM;
  - 130 of 540 run songs over 7 minutes at 40, 80 and 160 BPM.
- **Backlog [98](backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** stays open.
- What this list handed to the chord-progression revamp (the batches, the 28 aim, Task 34, the spec's Q3 and Q4, and
  backlog 7) closed with roadmap
  [102](#102-the-chord-grammar-a-worlds-chords-built-from-rules-in-keys-of-their-own) on 2026-12-11, each with a line
  in [the archive](archive/roadmap-archive.md#101-the-catalogue-more-progressions-two-fade-endings-a-doubled-chorus-and-a-five-second-break).
  The spec's other eight questions stand on their defaults.

## 102. The Chord Grammar: A World's Chords Built from Rules, in Keys of Their Own

**Done — merged via PRs #687 and #688 (`feature/chord-sweep`, `feature/chord-walk`), 2026-12-08, and PRs #690, #691
and #692 (`feature/chord-recipe`, `feature/chord-dial`, `feature/join-groups`), 2026-12-11; Gate L passed the same
day. Moved to
[the archive](archive/roadmap-archive.md#102-the-chord-grammar-a-worlds-chords-built-from-rules-in-keys-of-their-own).**

### Open

- **Left as they are at Gates R4 and L,** each his to raise again
  ([the plan's Results](../tasks/CHORD_GRAMMAR.md#gate-r4)):
  - a theme changed during a pause reaches the playing section's chords at once, and its place in the song can slip
    where the new bands lay other connectors;
  - songs over 7 minutes at 40, 80 and 160 BPM: 190 of 540 at Gate R2 (the catalogue's 130), and the opener's chorus
    84 s, past the 70 s the catalogue met;
  - a pinned intro, in a world whose own intro plays the chorus's chords, takes no colour draw, so in the mid band it
    always plays one colour (the dev server's `?pin=` only).

## 103. The Song's Singers: Up to Three Freelancers Sing Tunes Written to a Song's Chords

**Done — merged via PRs #694 and #695 (`feature/singer-tune`), #696 (`feature/singer-cast`), #699
(`feature/singer-room`), #700 (`feature/singer-harmony`), #701 (`feature/singer-counter`) and #703
(`feature/singer-room-by-count`), 2026-12-12 to 2026-12-17; Gate L passed the same last day. Moved to
[the archive](archive/roadmap-archive.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords).**

### Open

- **Left as they are,** each his to raise again ([the spec's As built](../specs/THE_SINGER.md)):
  - a tempo change across a hold edge under the room;
  - the band's dip has no cap: eleven robots out is 13 dB, his to hear and strike by ear
    ([the plan's Results](../tasks/THE_SINGER.md#gate-l)).
- Roadmap [104](#104-the-pitch-walk-the-singers-tune-moves-by-step-in-a-shape-and-comes-home), the pitch walk, was
  raised beside this one and is its own item: the singer's tune rewritten to move by step, interviewed 2026-12-17.

## 104. The Pitch Walk: The Singer's Tune Moves by Step, in a Shape, and Comes Home

**Done — merged via PRs #706 (`feature/pitch-walk-reserve`) and #707 (`feature/pitch-walk`), 2026-12-18 to 2026-12-20;
Gate W passed at his listen and his rulings on 2026-12-20, nothing struck. Moved to
[the archive](archive/roadmap-archive.md#104-the-pitch-walk-the-singers-tune-moves-by-step-in-a-shape-and-comes-home).**

### Open

- **Left as they are,** each his to raise again ([the plan's Results, Gate W](../tasks/THE_PITCH_WALK.md#results)): the
  1,862 faults the tune sweep's `## Checks` lists (five classes, accepted), a `low` B not exempted from `peak`, and
  kinds up 10.8 and `again` 9.0 points from Hymn's `kindOdds` (`TUNE_STYLES.hymn` in `src/data/tuneStyles.ts`, the
  `TUNE_KIND_ODDS` constant until roadmap 105).
- **What he hears, for a new stage and not this one:** after many listens the tunes are repetitive, lots of walks up and
  down a line, less random but not deliberate. He wants a mix of jumps and walks, more interesting rhythms with some
  syncopation, and options for how a melody is made (this walk, a short motif developed through the tune, leapier
  lines), set by a complexity pick at load, with the song's fullness (roadmap 100) still deciding how busy. Taken up
  on 2026-12-20 by the audio overhaul ([the intent](../intent/audio-overhaul.md)), [plan.md](plan.md) Stages 8 to 15.

## 105. Groundwork: A Style Record, Cells in Beats, a Song Started at Any Place, and a Length on Every Chord

**Raised and interviewed 2026-12-20 (`interview-me`), intent at
[docs/intent/audio-overhaul-groundwork.md](../intent/audio-overhaul-groundwork.md). Spec written the same day
([docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md](../specs/AUDIO_OVERHAUL_GROUNDWORK.md)) and its nine questions ruled, each
as recommended; plan approved the same day ([docs/tasks/AUDIO_OVERHAUL_GROUNDWORK.md](../tasks/AUDIO_OVERHAUL_GROUNDWORK.md),
24 tasks). Built 2026-12-21: `baseline`, `style`, `character` and `cells` merged via PR #711
(`feature/audio-groundwork-style`), `start` via PR #712 (`feature/audio-groundwork-start`); `lengths` and `docs`
built on `feature/audio-groundwork-lengths`, waiting on Checkpoint C (his Melody Logic sentence, his PR).** Phase 1
of [the audio overhaul](../intent/audio-overhaul.md), Stage 8 of [plan.md](plan.md) (Crawford, 2026-12-20).

**What shipped.** The sweeps report the same music as before, slice by slice (the checkpoints' comparisons):

- **The style record.** `TuneStyle` and `TUNE_STYLES.hymn` (`src/data/tuneStyles.ts`) hold the tune's thirteen
  numbers that were constants; the tune maker takes a style, and a tune names its own (`Tune.style`).
- **The character.** `Song.character` (a `SongCharacter`, only `hymn`) picks its tunes' style (`styleOf`); a section
  may carry its own (`SongSection.character`, read through `sectionCharacter`, `songStyles`). Nothing draws one.
- **Cells in beats.** A cell is groups of beats (`TuneGroup`); `src/data/tuneCells.ts` holds `meterGroups`,
  `strongBeats` and `cellNotes`, which every reader of a cell goes through. "A note starts on each strong beat"
  replaced "one note starts on slot 8".
- **A song started at any place.** `laySongAt` (`songForm.ts`) and `generateSongStartAt` (`spawnSystem.ts`) lay any
  section and each robot's start there; `openSong` and `generateSongStart` are them at `openingPlace`.
- **A length on every chord.** `Written.lengths` (absent, every chord one hold), read by the bar arithmetic in
  `tuneBars.ts` (`chordLengths`, `holdsIn`, `placeIn`). No length is drawn or sung yet: that, and what still counts
  chords (`passChoices`, `endingPasses`, the section maps, `endingGroups` and `leaveBy`), is phase 5's.
- **The docs.** The theme sheet's empty table for phases 3 to 6, the spec's map of 4s and 16s, and the tune sheet,
  `MELODY_SYSTEM.md`, `SONG_SYSTEM.md` and `HARMONY_SYSTEM.md` brought up to date.

**What it is.** A reshaping, with no change in sound: the tune maker, the rhythm cells, the song start and the chord
arithmetic made ready so the listening board, the tune styles, the song character and chords of different lengths plug
in later without rewriting them. Its proof is that the four sweeps report the same music after it as before. Seven
modules ([the spec's §0](../specs/AUDIO_OVERHAUL_GROUNDWORK.md#0-scope-check)):

- `baseline`: the four sweeps' output kept before any change; the two that only print write a file; the tune sweep
  also runs under Trench's and Polar Low's bands.
- `style`: the `TuneStyle` record, Hymn (today's values), and the tune maker's functions taking a style.
- `character`: a song carries a character, a section may carry its own, and the character picks its tunes' style.
- `cells`: a cell written as groups of beats, the strong-beat helper, and every reader of a cell through one helper.
- `start`: "start a song at a place", a section laid at any place and each robot's start there.
- `lengths`: a length on every chord (every length 1), read by the bar arithmetic.
- `docs`: the theme sheet's table, the spec's map of 4s and 16s, and the system docs brought up to date.

**Three PRs** (the spec's ruling 7), each closing on the sweeps' comparison shown to him, no listen: `baseline`,
`style`, `character` and `cells`; then `start`; then `lengths` and `docs`. CLAUDE.md's Melody Logic sentence ("a
progression is a key and roles") is extended by him, in his words, before the `lengths` slice merges (ruling 1).

## 106. The Listening Board: One Section Played Eight Ways, Marked Keep, Bin or Love, and Exported

**Raised and interviewed 2026-12-21 (`interview-me`), intent at
[docs/intent/audio-overhaul-listening-board.md](../intent/audio-overhaul-listening-board.md). Spec written the same
day ([docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md](../specs/AUDIO_OVERHAUL_LISTENING_BOARD.md)) and its eleven
questions ruled, each as recommended; plan approved the same day
([docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md](../tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md), 24 tasks). Nothing is
built.** Phase 2 of [the audio overhaul](../intent/audio-overhaul.md), Stage 9 of [plan.md](plan.md) (Crawford,
2026-12-20); [the idea](../ideas/audio-overhaul/02-listening-board.md).

**What it is.** A dev-only page, `board.html`, that plays one section of one song of a world eight ways through the
real engine, each with the singer's tune written from a style whose numbers a round file moved inside its ranges.
Crawford marks each candidate Keep, Bin or Love with an optional note and exports the marks as a JSON file; an agent
reads the export and writes the next round. It is proved on Hymn, and Hymn's shipped numbers do not change. Six
modules ([the spec's §0](../specs/AUDIO_OVERHAUL_LISTENING_BOARD.md#0-scope-check)):

- `probe`: a world built on a plain page with no scene, playing one pinned section of its song as shipped, once,
  then silence.
- `candidate`: the pin carries a candidate; the song's chosen tune type is written in it; every reader of the song's
  tunes reads the same writing.
- `round`: the round file's type, one round for Hymn, and the function that makes eight candidates from a round.
- `reading`: what a tune did, as plain data, from the tune sweep's own readers.
- `board`: the page: the picks, the eight rows, Play / Replay / Previous / Next, the marks, the export.
- `docs`: SONG_SYSTEM.md's pin parts, a short `docs/LISTENING_BOARD.md`, CLAUDE.md's reference line, this entry and
  plan.md's Stage 9 line.

**Two PRs** (the spec's ruling 10), each closing on his listen (the spec's §5.2): `probe` and `candidate` on
`feature/listening-board-probe`, after Gate 1 (it plays); then `round`, `reading`, `board` and `docs` on
`feature/listening-board-board`, after Gate 2 (a round on Hymn).

