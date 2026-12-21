# UI overhaul: decisions

The settled outcome of the Trace Atlas UI overhaul planning (steps 1 to 6, all agreed with Crawford on 2026-12-17). It lists decisions only, without the discussion, and is meant to be the intent source for the roadmap items in the repo.

Companion files, to copy into `docs/reference/`:

- `robots-basic-advanced.csv` covers every robot control from `Layout - Robots.csv`, with a proposed label, kind of sound, Basic or Advanced, and Basic order.
- `mix-basic-advanced.csv` does the same for every Mix (Fleet Params) control from `Layout - Params.csv`.

Visual reference: the wireframes and style tile are at https://claude.ai/artifact/TvzJHizQ2vg91vr2rXmefM. They are wireframes only. Their rounded section outlines are not part of the design, and their cabinetry is a rough stand-in; build with the app's own `CabinetBox` and `VoxelTrack`, unchanged.

## 1. Goals and audience

- **Audiences, in order:** the listener (a curious non-musician), the tinkerer (knows or wants to learn synths), and the buyer (a paid desktop build).
- **The UI's job:** get a stranger from the power rocker to "this is mine" in under two minutes, then get out of the way.
- **Phone and desk are equal.** The range runs from a 360 px phone to a maximized 4K window, using mouse, touch, keyboard and gamepad (Steam Deck).
- **Success tests:**
  - Three strangers each do the core jobs without help, each in under a minute.
  - Every Basic control is within two clicks of World and on screen without scrolling, at 1280×720 and at phone size.
  - A stranger can say what every nav item and control name does.
  - The app can be left on for 20 minutes with nothing asking for attention and nothing slowing down.
- **The sci-fi is the setting, not the labels.** Controls, tabs and nav get one plain label. Lore with no plain twin stays: Meridia, the copyright footer, the power hint and world names. The lore lines on controls move to short blurbs in the docs or Guide, which also makes translation easier.

## 2. Information architecture

- **Two scopes, made plain.** **Robots** covers one robot, a company or all robots. **Mix** covers everyone at once. Each opens on a one-page Basic view, and the two link to each other (for example, a robot's reverb send links to Mix reverb).
- **Nav (power on):** World, Mix, Robots. There is no Company or Connect nav item.
  - **World** (was Deck): the world, a status line, and the song and section line with the transport beside it.
  - **Robots** (was Probes): the roster (All robots, New company, one row per company and Freelance, Move). Company pages open from the roster.
  - **Mix** (was Fleet Params).
- **Connect** (was the off screen) is what the screen shows while the rocker is off. The power rocker on the tablet does not move.
  - World: name, coordinates, Random, and the saved worlds list with Save, Rename, Delete and Share.
  - Theme, then Fine-tune (was Trace Aspects).
  - Settings: Audio Load (moved from Fleet Params › World › Settings) and Reset everything (was Factory Reset), collapsed at the bottom.
- **Renamed terms:**
  - Nav and pages: Deck → World, Fleet Params → Mix, Probes → Robots, All Probes → All robots.
  - Companies: "Company" and "Freelance" stay. "New Consortium" goes.
  - Robot status fields become Mode, Job, Status, Activity, Battery and Company.
  - Robot tabs (Advanced): Levels → Mix, Composition → Melody, Source → Sound. Envelope stays.
  - Oscillators: Core, Companion, Accent → Oscillator 1, 2, 3. Sway, Sweep, Kinetic, Binary, Burst → Sine, Triangle, Saw, Square, Pulse.
  - Mix tabs (Advanced): World → Tempo, Time & Space → Rooms. LFOs, EQ & Filters, Color, Modulation and Output stay. LFOs are named LFO A to D.
  - Automation Rate, Length and Range → FX Rate, FX Length, FX Depth.
  - Connect: Transmission → World, Trace Type → Theme, Trace Aspects → Fine-tune.
  - The full label list is in the two CSVs.
- **Theme groups, quiet to loud:**

  | Group | Themes |
  | --- | --- |
  | Still | Trench, Floe, Float, Open Water |
  | Ripple | Beacon, Undertow, Thicket |
  | Tide | Classic, Wreck, Anchor |
  | Chop | Tidepool, Vent Field |
  | Storm | Polar Low, Shatter |

- **Fine-tune:**
  - Collapsed by default, showing a count of picks.
  - Every option stays available. Options that undo the picked theme are styled "allowed, not suggested": outlined and dashed in their family colour, never filled, last in their row, with a hint naming what they change (for example "Undoes Float's slow attack").
  - Drop the two exact repeats under their themes: Bowed under Floe, Echoing under Beacon.
- **Colour means a kind of sound,** the same on a robot and in the Mix:

  | Kind of sound | Robot | Mix |
  | --- | --- | --- |
  | Loudness | Mix tab | Output |
  | Notes and time | Melody | Tempo |
  | Tone | Sound, Envelope | EQ & Filters |
  | Space | Reverb and delay sends | Rooms |
  | Grit | Grit send | Color |
  | Movement (new) | LFO lanes | LFOs, Modulation |

  Company, Settings and World are not sounds and keep their own colours.

## 3. Basic vs Advanced

- **The rule:** a control is Basic when a stranger hears what it does within seconds and its plain name says what it does. Everything else is Advanced. Hidden controls keep their values, so themes, saves and links don't change.
- **Robot, Basic (11 controls):**
  - Listen (Mute, Solo, Spotlight) and Volume
  - Wave (Oscillator 1 type), Brightness (filter cutoff), Fade in (attack) and Tail (release)
  - How busy (note density) and Octave range (min and max as one control)
  - Reverb and Echo sends, each linking to Mix › Rooms
- **Mix, Basic (6 controls):** Tempo, Reverb, Echo, Brightness (master low-pass), Bass (3-band EQ low), and Grit (distortion mix).
- **Connect** has no Advanced split.
- **One Advanced switch for the whole app.** It is remembered on this device and off for new visitors. It sits in the header, and every Basic page ends with "Show all controls", which flips the same switch. Advanced shows today's tabs with the new names.
- **Listen:** there is no Normal button. Mute, Solo and Spotlight latch: press one to turn it on, press it again to turn it off, and pressing another turns off whichever was on.
- **Bug:** Octave Min and Max can cross today. Fix it in phase A, for both Basic and Advanced.
- **"Featured" is retired.** The `featured` flag and the `sc-featured` class from roadmap 91 are replaced by the Basic flag.

## 4. Layout

- **Nav:** a rail on desk and a bottom tab bar on phone, with the same three items in the same order.
- **Breadcrumb:** none.
- **Every page:**
  - One-line intro under the title, replacing the intro banners.
  - One scroll area.
  - A maximum content width for big screens.
- **Header:** the Advanced switch, Mute and Volume.
- **World:**
  - The transport strip sits bottom centre, on World only. Prev and Next are drawn but disabled until songs can be skipped.
  - First visits show a one-line "what is this" hint.
  - After 20 seconds idle, the chrome fades. This is one setting, tuned in phase D, and comes back on any move or key.
- **Connect:**
  - Shows "No signal" until the rocker is on; the world is revealed when the connection is made.
  - Order: World, then Theme (in its groups), then Fine-tune (collapsed), then Settings (collapsed).
- **Company page:** reuses the robot Basic page for company-wide controls, plus Rename and Delete.
- **Phone:** the same controls as desk, stacked in one column in the same order.
- **Controller and keyboard:** every control is reachable, with a visible focus ring.

## 5. Visual style

- **Kinds of sound use Crawford's existing two-tone pairs** from `ACCENT_COLORS` and `TRAIT_COLORS`:

  | Kind of sound | Pair |
  | --- | --- |
  | Loudness | burnt orange → orange |
  | Notes and time | emerald → lime |
  | Tone | cyan → indigo |
  | Space | purple → pink |
  | Grit | red → tangerine |
  | Movement | rosewood → dusty rose (seed's old pair) |
  | Company | blue → plum |

- **Theme groups are two-toned too:** Still indigo → blue, Ripple cyan → teal, Tide emerald → lime, Chop tangerine → orange, Storm red → rosewood.
- **Contrast:** not every colour has to work as text. Where a colour is used as small text and fails 4.5:1 (blue, plum, purple, indigo and rosewood all do on the panel background), the words go in light text and the colour sits beside them as a bar or glyph.
- **Never colour alone:** each kind of sound also shows its name, and optionally a glyph.
- **Robot body colours** keep coming from the same accent list, unchanged.
- **Chrome is neutral.** The teal to green brand gradient is for the power rocker light and the logo.
- **Focus:** one focus ring style for the whole app.
- **Cabinetry stays exactly as the app has it:**
  - Sharp corners, and the oblique pop on hover and press.
  - Voxel-track sliders.
  - Panels popped at the same angle.
  - Wells for readouts.
- **Type:**
  - Fugaz One for the logo only.
  - Rajdhani 700 for titles and nav.
  - Titillium Web for controls and body text.
- **Lore line, where one stays:** plain label on top, with the lore name small, lowercase and muted underneath. Screen readers read only the plain label.
- **Translations:** no languages are chosen yet (Asian languages are likely). Keep the current fonts for Latin. Add Noto Sans fallbacks (Japanese, Chinese, Korean and Cyrillic) that load only when that language is on. Layouts must cope with roughly 30% longer words and taller CJK text.

## 6. Build plan

**Order:** A, then B and C together, then D, then E. Phase A starts after the pitch walk (roadmap 104) merges. This track folds in plan.md Stages 10 (Options), 11 (Content), 12 (UI) and 13 (Docs). Backlog 61, the accessibility review, moves forward from Stage 14.

**Order against the audio overhaul (2026-12-20).** The audio overhaul ([docs/ideas/audio-overhaul/](audio-overhaul/00-overview.md)) comes first. Phase A can run alongside it, since it changes no audio, saved values or links, and it builds the Connect Fine-tune group and the World transport strip that the audio's Song aspect and song line slot into. The audio's user-facing pieces (the Song aspect row, the character name on the song line, any mood option) land after Phase A. Phases B to E wait for the audio overhaul, so copy, colours, polish and the Guide name the characters, the Song family and the mood once.

- **Phase A: structure and the Advanced switch.**
  - Nav and pages, the robot and Mix Basic pages, and the global Advanced switch.
  - Latching Listen and the octave range fix.
  - Connect's "No signal", groups, Fine-tune and Settings.
  - World's transport strip placeholder, hint and idle fade.
  - One scroll area and the width cap.
  - No change to saved values, audio, schema ranges or links.
- **Phase B: copy.**
  - Write the rename list first, from the CSVs.
  - Plain labels, the lore rule, and one-line intros.
  - Fold in backlog 62's text items and roadmap 91's content sweep.
- **Phase C: style tokens.**
  - Kind-of-sound colours and two-toned theme groups.
  - Text tints only where needed, and the single focus ring.
  - Fold in backlog 63 (the style bucket, written before this phase) and backlog 78.
- **Phase D: polish and accessibility.**
  - Keyboard, focus order and gamepad.
  - Contrast on text.
  - Reduced motion: the cabinet pop and idle fade respect the system setting.
  - 4K: run `npm run perf:idle` on a production build at 4K before and after the width cap. Look at the glow filter and the dimmed-world blur first.
  - Tune the idle fade, and do a per-screen pass on desk and phone.
- **Phase E: the Deck line and the Guide.** One line on World saying what the app is, then the Guide (roadmap 51).

**Not in this track:**

- The sleeve logo (backlog 3) and off-screen art (backlog 1).
- Real song skipping, and jumping to a measure (that would reopen roadmap 86).
- The iPhone check, which stays in Launch.

**Before phase A:**

1. Copy this file and the two CSVs into the repo.
2. Fold Stages 10 to 13 in plan.md into this track, and close roadmap 91's "not placed in plan" note.
3. File the octave overlap bug in the backlog.
4. Take baseline screenshots on desk and phone, and a 4K `perf:idle` run.
5. Wait for the pitch walk to merge.
