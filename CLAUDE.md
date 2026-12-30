# Trace Atlas — Concise Agent Instructions

Purpose: a compact operating guide for agents and contributors. This file captures the repository's non-negotiable architecture constraints and default workflow expectations. Implementation details and examples live in the linked docs; keep this file concise and action-oriented.

Tech stack
- React 19, TypeScript 5.9, Vite 7, Zustand 5
- GSAP 3 (`@gsap/react`) for animation, Tone.js 15 for audio
- Radix UI primitives for accessible components
- Vitest + Testing Library for tests, ESLint + Prettier for linting/formatting

Authority and precedence
- The architecture constraints and guardrails in this file are non-negotiable. No workflow skill — imported or otherwise — overrides them.
- Skill workflows (installed globally, not in this repo) govern *process* (how to plan, test, and review changes), not architecture. Follow them for their intended phase of work.
- If a skill workflow's process conflicts with a repo constraint below, the repo constraint wins. Document the conflict in the task plan rather than relaxing the constraint.

Skill workflows (invoked by name — provided by globally-installed skills, not files in this repo)
- SPEC_DRIVEN_DEVELOPMENT — skill: spec-driven-development
- TEST_DRIVEN_DEVELOPMENT — skill: test-driven-development
- CODE_QUALITY_REVIEW — skill: code-review-and-quality

Key terms
- AudioEngine: the singleton audio controller for scheduling, voice management, and composite voices.
- BeatClock: the measure-based scheduler used with the transport for musical timing.
- timelineMap: the shared registry for GSAP timelines.
- setRef/getRef: the helper registry for top-level SVG refs.

TL;DR (core constraints)
- Musical audio scheduling and synthesis must go through AudioEngine and the transport/BeatClock path; do not create Tone synths in components or use timers including `setTimeout`/`setInterval`/`requestAnimationFrame`/`queueMicrotask` for musical timing.
- Animation must use GSAP timelines and keep timelines in timelineMap rather than in React or Zustand state.
- State must stay in Zustand and remain JSON-serializable; keep runtime-only objects such as timelines, refs, and synth instances outside state.
- Polyphony defaults to MAX_POLYPHONY = 16.
- Apply MIN_LEAD ≈ 50–100ms when scheduling audio.
- User-facing text lives in `src/content/` (one entry per concept, read via `labels()`/`options()`/`intro()`/`fill()`); never write a display string in a component or data config — ESLint and `src/content/content.test.ts` enforce it.

Absolutely forbidden (quick list)
- Creating Tone synths in React components.
- Storing GSAP timelines, DOM refs, or synth instances in state.
- Using requestAnimationFrame loops for game timing or animation when GSAP or the transport can handle the work.
- Calling audio scheduling inside GSAP timeline callbacks; use semantic callbacks instead.

Critical architecture rules (short)
- Audio: `AudioEngine` owns composite voices, scheduling, and voice management. Use `AudioEngine.scheduleNote()` and voice reservation APIs.
- Timing: Initialize `BeatClock` with a transport-like instance via `initBeatClock(transport)` (AudioEngine provides this). Prefer `Transport.scheduleRepeat` / `scheduleOnce` and apply `MIN_LEAD` when scheduling.
- Animation: Use `useGSAP` in components and store references in `timelineMap` (`setTimeline`, `killTimeline`, `killAllTimelines`). Register top-level SVG refs with `setRef(key, el)` and read them from animation modules with `getRef(key)`.
- State: Keep only serialisable primitives/objects/arrays in Zustand. Derived values and complex objects belong in helpers or modules (e.g., timelines, synths, DOM refs).

Guardrails (must not be relaxed)
- Melody Logic: "Melodies must store note indices (0..7), never literal pitch strings. A progression is a key, roles (roman numerals relative to that key) and how many holds each role's chord lasts (one when none is written); a section stores its progression, never a letter; a chord's eight notes are worked out from its role, its key, the chord before it, the notes its song's tune needs of it, and the draws its song makes for its slots by the voicing recipe when the song is, never written by hand, saved or linked; a note takes its letter from the chord of the measure it sounds in. The in-world day is wall-clock: a fixed `DAY_DURATION_MS` (6 real minutes) from the locale's `dayStartTimestamp`, never tempo. Measures count music, the song form and the fleet's lifecycle; nothing musical defines a day."
- Visual Mapping: "A robot's body is seeded, permanent gem-polygon geometry (derived from `Robot.gemSeed`) in its `identityColor` — identity and seed, not audio. Audio and composition settings reach the body only through the dials listed in ROBOT_DESIGN.md, each continuous or animated, never a pop. The backing, Mids and Top keep their seeded polygon count, sides and boundary-line layout on every edit; orbiters may attach and detach by their hop, never popping. Day/night lightness and battery dimming remain the first two overlay exceptions; a robot powers down to the battery dim's deepest look on its way out of sight, and powers up from it as it comes back, tweened, never a pop. The glow is a soft, steady light round the world body's contour, in its company's colour, or its own identity colour for a freelancer: identity, not audio. It goes out and comes on with the power-down and the power-up, flickering, re-colours by a tween, and never changes the body's geometry, colour or dials. The note cloud is the third overlay: the robot's own notes drawn around its body, fed only by the engine's note events, so audio flows to the picture and never back. It never changes the body's geometry, colour or dials, and a note enters and leaves without a pop. The note lights are the fourth overlay: in the world, the Top's four lights flash with the robot's own notes, taking turns across the Top and back, each in its note's colour (the pitch classes round the colour wheel by fifths), fed only by the engine's note events, so audio flows to the picture and never back. A flash multiplies the lights' dial and never sets it, and rises, fades and changes colour without a pop."
- Strict Separation: "GSAP timelines must only trigger semantic state changes, never call AudioEngine directly."
- UI Shell: "All interactive UI (transport, navigation, controls) lives inside ScreenViewport only — never in the decorative SleeveContainer."

Reference docs
- `docs/AUDIO_SYSTEM.md`: AudioEngine architecture, MIN_LEAD, polyphony rules, scheduling examples, the Audio Load Budget (the dial that caps sounding robots, polyphony and LFOs, and admits the section's group in front first; roadmap 100), power as a pause (the suspended context, the `cold / running / paused` world state, the teardown of a replaced paused world), the loudness floor (a hidden lift on a quiet robot's bus, worked out from its voice settings; backlog 96), the song's share (a master fade written on every robot's bus, never the master gain; roadmap 101), and the band table (Classic, the theme and aspect columns, the derive functions the deal shares with spawn; roadmap 57).
- `docs/BEAT_CLOCK.md`: How to initialize and use the BeatClock/Transport for measure-based scheduling.
- `docs/MELODY_SYSTEM.md`: Melody generation rules and step/registry semantics for robot melodies, and the company melody: the seats, a chair's part and the lead's lift (roadmap 99), and fullness: how a group's number from the song becomes each robot's notes (roadmap 100), and the song's singers (roadmap 103): a tune written for each verse, chorus and bridge and read in bars the engine plays, who sings it (the first three freelancers), the room the voice on top is given (the group in front held back on a sung bar, the tune's singer's lift), and the added part a fuller chorus pass takes (a harmony or a counter-melody).
- `docs/HARMONY_SYSTEM.md`: The voicing recipe (roadmap 102): how a chord's eight notes are built from its role, its key, its colours (its section's band) and the chord before it (`voiceChord`), the order its song draws for the front slots, the back slots kept and picked with their passing tones, the spelling, the ladder from chord tones, how a note's index takes its letter from the chord of the measure it sounds in, the chord a measure plays from its section (`chordAt`), and adding a quality.
- `docs/SONG_SYSTEM.md`: The song form (roadmap 97) — a world's setlist worked out from its key (the opener, then 3 or 4 songs, cycled), songs built from sections, the walks (each section type's written progression, a key and roles, walked from the roles table on the song's own streams; roadmap 102), the dial (each section's reading of the song map in the theme's bands, whose band sets its walk's reach, its colours, its key move and its breath), the joins and their connectors (the key move, the needed, lifted, borrowed and breath connectors), the tables (shapes, cast rows, map rows) and how to add a role, a move or a row (the roles table and how to strike a reason are on `docs/reference/CHORD_GRAMMAR_SHEET.md`), the hold and the passes, the cast from the companies turned song by song, the song map, the section maps and the rating, and the groups a section has out with their spells and fullness (roadmap 100), a song's roll (its ending: the outro, a thinning fade or a master fade; a doubled chorus) and the break between songs (five seconds, two bars at the least; roadmap 101), the singers (roadmap 103: the casting each song draws, one, two or three singing and the part a fuller pass adds, a harmony or a counter-melody; their spells; the sings line on `?debug`; the pin's `sing`, `cast` and `join` parts; the tune sweep, `npm run sketch:tunes`), the step and the forecast, the chord of a measure (`chordAt`), the developer's `?pin=` (a written progression such as `verse:A:I-ii7-V-I` played in a section type, an ending, a doubled chorus, a band (`band:mid`), or the song and section a world opens on (`song:2`, `section:3`), dev server only, never saved), what is remembered (`Locale.song`) and the `?debug` lines (the song and its chord), the sweep (`npm run sketch:chords`) and the gates' numbers.
- `docs/POLYPHONY_GUIDE.md`: Voice management, polyphony budget, and voice-stealing policies.
- `docs/ANIMATION_SYSTEM.md`: GSAP timeline patterns, `timelineMap` lifecycle (and its `'world'` / `'ui'` scopes: the world's timelines pause as a set on power-off), and ref registry usage, plus the scene wash (a user-gesture world change under a fade, roadmap 57), the robots' swim, job, slide and layer-switch timelines (Phase 43, roadmap 107), the scene stack (one scaled stage of three static sheets and per-robot, per-bubble-stream and marker movers, Phase 53) with its depth tints, and the deck camera's follow loop (Phase 46: pick, float, follow, cooldown, plus the touch and edit-return overrides).
- `docs/BUILDING_DESIGN.md`: Factory and placement rules and placement algorithms, plus the nine seeded districts, sixteen scenery families, and the light-shafts atmosphere layer (roadmap Phase 42) that replaced the single fixed row table, and the robot-job hosts, work sites, coverage guarantee and midground silhouettes (Phase 43), and the cover a robot hides behind (roadmap 107), and the world gem material (Phase 44): the bevel ring, three-tone facets lit by the hour's sun, and the hairline every solid in the world wears.
- `docs/ROBOT_DESIGN.md`: Gem polygon robots (Phase 39) — the seeded generator (`getRobotGem` from `Robot.gemSeed`), bevel and 3-tone facet shading, the identity-colour palette, the three audio dials (lights, Mid lit level, body scale), the day/night and battery overlays and the note cloud (the third overlay, backlog 79), the glow and the note lights (the fourth overlay, roadmap 107), and the world/avatar/card render contexts, including the back robot row's 0.75 scale.
- `docs/COMPONENT_LIBRARY.md`: The 13 stateless UI primitives in `src/components/ui/controls/` and the `ControlSchema` contract they consume — the Design System foundation later drawer phases build on.
- `docs/CONTRIBUTION_GUIDE.md`: PR process, testing expectations, and where to record exceptions.
- `docs/UI_SHELL.md`: Sleeve & Glass UI architecture, console navigation, `uiStore` responsibilities, and the off screen (the powered-off console: the New Transmission editor, the Transmissions list with its Save / Rename / Delete / Share row and Factory Reset, the Loading axis's theme and aspect rows, the veil and the boot theatre; roadmap 57, backlog 71).
- `docs/PROCEDURAL_GENERATION.md`: Seeded/deterministic world generation — noise-map registry, `getSeededVal`, and dataId conventions.
- `docs/ROBOT_LIFECYCLE.md`: The two robot state machines — docking (on the measure tick: the fixed 12-robot roster started on its world's opener, each robot's exit and entrance written by the song form from the section playing and the forecast of the sections to come, a section's own group out for all of it and the groups behind for their spell of it, each coming out and going home whole on a bar line, the endings (a thinning fade's groups home one after another, the fleet called home under a master fade), nobody out in the break of two bars at the least, the battery a gauge that follows the moves, the transition hold, replay) and activity (the work loop on wall-clock time: work sites, going home after the music (the job finished, a pause, the power-down and the swim behind cover or past the edge), the silent slide out in the Undocking bar, powered up by the entrance, and a robot called back mid-leave), and what a power-off pause freezes (the measures and the loop's clock) and leaves running (the day).
- `docs/COMPANIES.md`: Company grouping — the `Company`/`CompanyOptionsSnapshot` shape, seeded spawn-time generation, the broadcast-not-link bulk-edit semantics (Roadmap Phase 10), and the deal (the aspect picks dealt over the companies then the freelancers, applied at spawn and re-dealt in place on an aspect change; roadmap 57).
- `docs/SESSION_STORAGE.md`: Local session save/load — named saves (manual only: no autosave), the robot/company-override diff model, the world link (Phase 21, the short form since roadmap 56), the off screen's Save, Rename, Delete and Share (`renameNamedSession`), and the loading identity (theme and aspect picks) in the payload and on the link (roadmap 57). Shipped, roadmap Phase 20.
- `docs/PERFORMANCE.md`: Main-thread profiling — the `npm run perf` harness (`scripts/perf/profile.mjs`), its method and caveats, and the running baseline table (long tasks vs Tone's 100 ms lookahead) that roadmap 17.2.2–17.2.5 are verified against.
- `docs/CONTENT_LAYER.md`: The content layer — every user-facing string in `src/content/`, keyed by concept; the entry shape, key rules, the `labels`/`options`/`intro`/`fill` helpers, and the ESLint + test guard that keeps literals out of components and configs. Copy *voice* rules stay in `docs/reference/copy-tone-guide.md`.
- `docs/CONSOLE_THEMING.md`: Seed-driven console chrome theming — built, wired up, evaluated, then cut (roadmap Phase 11 marked cut). Records why (a structural tension between WCAG-safety-for-every-seed and visual variety, not a bug) and what replaced it (a hand-picked static palette in `src/index.css`).

Quick checklist for PRs
- [ ] No synths created in components
- [ ] No timelines or refs stored in Zustand or component state
- [ ] All scheduling is beat-based (BeatClock/Transport) with `MIN_LEAD` applied for audio
- [ ] Timelines are killed on unmount and registered in `timelineMap`
- [ ] State remains JSON-serialisable

Repo expectations
- **PR process:** All PRs should be reviewed by at least one other contributor before merging. There is no CI workflow configured yet — run lint, type-check, and tests locally before opening a PR.
- **Accessibility & performance:** For audio, avoid autoplay without user intent; provide UI mute/volume controls. For animations, prefer GSAP for performant transforms and avoid large layout thrashing. Add basic a11y checks to PRs (focus/keyboard navigation, reduced-motion preference).
- **Tests exercise code, not text:** a test imports or renders what it checks. Never assert on source, CSS or doc text, however it is read (`node:fs`, a `?raw` or `?inline` import, `import.meta.glob` raw): no docs guards, CSS contracts, source scans or "nothing imports X" gates (removed 2026-10-23). `npm run lint` enforces it; the exceptions are named in `eslint.config.js` (`src/content/content.test.ts`, and `OceanScene.clicks.test.tsx`, which applies the real stylesheet to check rendered pointer-events).
- **No RED test for a task with no behaviour:** a task that only changes docs, CSS or copy, or only deletes, gets no test, even when the prompt says to write the failing test first for each task. Its proof is a human read or a look in the browser, named on the task's **Proof** line (`docs/tasks/TASK_TEMPLATE.md`) and stated in the commit. If the only way to make a test fail first is to read a file's text, the task has no test.
- **Older plans are not a pattern for tests:** plans and specs in `docs/` written before 2026-10-23 list docs guards, CSS contracts, source scans and guard-row re-pins as steps. Those steps are obsolete; don't copy them into a new plan or carry them out.

Boundaries
- Never commit secrets or `.env` files.
- Ask before adding a new dependency or changing the audio/animation architecture described above.
- Don't relax an "Absolutely forbidden" or "Guardrails" rule to make a task easier — surface the conflict instead (see Authority and precedence).

Commands
```bash
npm install
npm run dev          # start Vite dev server
npm test             # run Vitest
npm run test:coverage
npm run lint         # ESLint
npm run build:types  # tsc --noEmit
npm run format       # Prettier write
```
