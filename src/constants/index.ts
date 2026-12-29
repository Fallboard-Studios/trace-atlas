/** Fixed roster size — every locale spawns exactly this many robots once, at load. */
export const MAX_ROBOTS = 12;

/**
 * World dimensions (SVG viewBox)
 */
export const WORLD_WIDTH = 1920;
export const WORLD_HEIGHT = 1080;

/**
 * Development tuning flag for verbose logging
 * Logs spawn events, melody registration, and other debug info
 */
export const DEV_TUNING = import.meta.env.DEV;

/**
 * Default scheduling lookahead applied when scheduling notes (seconds).
 * Typical values: 0.05–0.1 (50–100ms). AudioEngine defaults to 0.1s.
 */
export const MIN_LEAD = 0.1;

/**
 * Global cap on simultaneously triggered notes, enforced by AudioEngine's
 * triggerWithCap(). See docs/POLYPHONY_GUIDE.md. Not a per-robot limit — each
 * robot's reserved composite voice is separate from this cap; only the act of
 * triggering a note counts against it.
 */
export const MAX_POLYPHONY = 16;

// ========================================
// AUDIO LOAD BUDGET (docs/specs/archive/AUDIO_LOAD_BUDGET.md §4.2)
// ========================================
// One 0–1 dial ("Audio Load") lowers audio cost. At 1 (Full) every limit equals today's behavior:
// MAX_ROBOTS audible robots, MAX_POLYPHONY notes, drift and every LFO on, unlimited robot LFOs.
// Counts interpolate linearly between the floor and Full; the booleans switch at the thresholds below.

/** Audible robots allowed at audioLoad = 0 (rises linearly to MAX_ROBOTS at 1). */
export const LOAD_AUDIBLE_ROBOTS_MIN = 2;
/** Simultaneous notes allowed at audioLoad = 0 (rises linearly to MAX_POLYPHONY at 1). */
export const LOAD_POLYPHONY_MIN = 6;
/** The three named dial positions. */
export const AUDIO_LOAD_PRESETS = { light: 0.2, standard: 0.6, full: 1 } as const;
/** Drift ("stacked" LFOs) is on at/above this dial position — measured as the cheapest big win, so it goes first. */
export const LOAD_DRIFT_MIN = 0.8;
/** Global filter-frequency/Q LFOs are on at/above this dial position (EQ-gain LFOs are nearly free and always on). */
export const LOAD_FILTER_LFOS_MIN = 0.4;
/**
 * A robot's own bus-filter cutoff LFO link ('bus.frequency') is on at/above this dial position (Robot Articulation
 * T14b, docs/specs/ROBOT_ARTICULATION.md §5's pre-authorised tier). It sits on top of the global filter tier, never
 * under it: a bus link is held off below LOAD_FILTER_LFOS_MIN too. At 0.8 Standard (0.6) holds the bus links off
 * and Full (1) runs them, the same split drift has. A link made while it is off exists suspended; its stored lane
 * and depth are never touched.
 */
export const LOAD_BUS_FILTER_LFOS_MIN = 0.8;
/** The pedals and colour effects (every chain cell and room branch) are on at/above this dial position; below it they are held dark, their Mix kept (docs/specs/LIGHT_TIER_STANDING_COST.md H1). */
export const LOAD_EFFECTS_MIN = 0.4;
/** The global Reverb is on at/above this dial position; below it its output is unwired, its Amount, Length and Pre-Delay kept (docs/specs/LIGHT_TIER_STANDING_COST.md §1.6 (2)). Its own constant so the effects tier and it can be reverted apart. */
export const LOAD_REVERB_MIN = 0.4;
/**
 * Below this dial position the AudioContext latency hint is "playback"; at/above it, "interactive".
 * It sits above the whole dial, so every position boots at playback, Full included. Decision J
 * (docs/specs/archive/AUDIO_LOAD_BUDGET.md §7) put it at 0.61, above Standard's anchor: the Pixel 8 phone run measured
 * playback giving Standard 6.6x fewer output underruns than interactive on bravo. Backlog 67 G4
 * (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md, Gate A 2026-11-07) moved it above Full's 1: on the desktop, playback
 * lowered Full's mean render load by 0.03-0.04 for about 11 ms more output latency. `?latency=interactive` is the
 * way back (src/engine/audioContextSetup.ts).
 */
export const LOAD_PLAYBACK_BELOW = Infinity;

// ========================================
// ROBOT ARTICULATION (docs/specs/ROBOT_ARTICULATION.md §1.1)
// ========================================

/** Portamento slider bounds, seconds. 0 = no glide (today's sound). */
export const PORTAMENTO_MIN = 0;
export const PORTAMENTO_MAX = 2;
/**
 * Attack, Decay and Release run 0 to this many seconds: the sliders' maximum and the top of their seeded range, and
 * (Attack and Release only) the divisor the body normalises them by (robotVisualHelpers' BODY_NORMALISER), kept as one
 * number so they cannot drift. Past about half a second a robot's notes (often back-to-back 16ths) retrigger the
 * envelope before a stage can finish, so longer Attack and Release all sound like the same held drone, and a longer
 * Decay never reaches Sustain, which leaves the Sustain slider doing nothing; 0-10 s spent most of its travel there.
 */
export const ENVELOPE_TIME_MAX_SECONDS = 2;
/**
 * Attack and Release start here, not at 0: the sliders' minimum and the bottom of every seeded band and swell range.
 * A shorter edge is a step in the waveform, heard as a click on every note (Squall's Glass Nomad, attack 9 ms and
 * release 5 ms at 40 % sustain; a longer release cleared it by ear, 2026-11-04). The slider shows what plays: no
 * hidden floor in the engine.
 */
export const ENVELOPE_ATTACK_MIN_SECONDS = 0.015;
export const ENVELOPE_RELEASE_MIN_SECONDS = 0.02;
/**
 * The attack rail (a loading rule, never a slider's): the share of its peak a seeded robot's linear attack must reach
 * across the mean gap between its notes, at the fastest tempo its theme can seed. A slow attack on dense notes never
 * climbs: each sixteenth plays as a quiet, dull click (Solar Nomad, bbng7yv2 @ 21,-188: attack 1.14 s at density 88
 * reached about a tenth). So the density band is narrowed to the attack (audibleDensityBand). Hand edits are free.
 */
export const ATTACK_REACH_SHARE = 0.5;
/** The robot bus filter's cutoff range, Hz: the slider's range and the bus.frequency LFO's output range (same as the global LPF). */
export const ROBOT_BUS_FILTER_FREQ_RANGE = { min: 20, max: 20000 } as const;
/** The robot bus filter's resonance range (the global LPF's pair). Today's fixed Q of 1 sits inside it. */
export const ROBOT_BUS_FILTER_Q_RANGE = { min: 0.1, max: 20 } as const;
/** The robot bus filter's resonance when nothing says otherwise: the fixed Q every bus filter had before Robot Articulation. */
export const ROBOT_BUS_FILTER_Q = 1;
/** Seconds a live bus-filter frequency or Q edit ramps over, so a slider drag does not zipper. Below MIN_LEAD. */
export const FILTER_RAMP_SECONDS = 0.05;

/**
 * Fixed size of the harmony palette — every chord `voiceChord` builds
 * (harmonySystem.ts) is exactly 8 notes, structurally enforced by the `EighthNotes`
 * tuple type. This constant is for the bare-literal bounds derived from that size
 * (note-index clamping, unweighted random pick) elsewhere in melodyGenerator.ts —
 * not a substitute for the tuple type itself. Distinct from NOTE_VARIANCE_MAX below,
 * which is a different concept (max tuning-knob value) that happens to equal 8 too.
 */
export const NOTE_PALETTE_SIZE = 8;

/**
 * Fixed real-world milliseconds per full in-world day (6 minutes), and the
 * pure function that derives a locale's current hour from its own
 * dayStartTimestamp. See docs/specs/archive/ATTENUATION_STYLE.md §1.1.
 */
export { DAY_DURATION_MS, computeLocaleHour } from './time';

/**
 * Valid ranges for robot melody-generation parameters. Shared source of truth
 * for melodyGenerator.ts's clamping, localeStore.ts's updateRobot validation,
 * and the Robot Audio editor's sliders — keep these in sync across all three.
 *
 * `rhythmicDensity` is a 0-100% fill rate (not an onset count). `rhythmicMotifLength`
 * and `noteVariance` are both `{ active: boolean; value: number }` — MIN/MAX below
 * bound the nested `value`, 0-8 for both (docs/specs/archive/STEPPER_TO_SLIDER.md). `value === 0`
 * is now itself the "off" state for each; `active` is a derived, enforced consequence of
 * `value > 0` everywhere a payload for these two fields is written, never independently
 * settable. (Prior to that phase, `value`'s floor was 1 and `active: false` was the sole
 * off state — this reverses that.)
 */
export const RHYTHMIC_DENSITY_MIN = 0;
export const RHYTHMIC_DENSITY_MAX = 100;
export const RHYTHMIC_MOTIF_LENGTH_MIN = 0;
export const RHYTHMIC_MOTIF_LENGTH_MAX = 8;
export const NOTE_VARIANCE_MIN = 0;
export const NOTE_VARIANCE_MAX = 8;
export const OCTAVE_RANGE_MIN = 1;
export const OCTAVE_RANGE_MAX = 7;
/** The octave a melody event with none sounds in: the engine plays it there (stepNotes), and the journey's octave
 *  jumps read it as their start (melodyDevelopment). */
export const DEFAULT_NOTE_OCTAVE = 4;

/**
 * `pitchRepeat` is a 0-100% lock strength (not a toggle) — same shape as `rhythmicDensity`. See
 * docs/specs/archive/PITCH_REPEAT.md.
 */
export const PITCH_REPEAT_MIN = 0;
export const PITCH_REPEAT_MAX = 100;

/**
 * Robot Performance (docs/specs/ROBOT_PERFORMANCE.md §1.1): the three per-robot sliders (Dynamics,
 * Rests, Accents) run 0-100, stored as displayed. Humanize is a fleet-wide Pacing slider in
 * milliseconds; 20 ms is the most it may move a note, leaving MIN_LEAD - 20 ms = 80 ms of lead.
 * MIN_SOUNDING_SECONDS is the shortest a rested or clipped note may sound, so a staccatissimo
 * sixteenth at speed never collapses to a click.
 */
export const PERFORMANCE_MIN = 0;
export const PERFORMANCE_MAX = 100;
export const HUMANIZE_MIN_MS = 0;
export const HUMANIZE_MAX_MS = 20;
export const MIN_SOUNDING_SECONDS = 0.03;
/** The release a cut note (a rest, staccato, staccatissimo or marcato) plays in place of the robot's own, when the
 *  robot's is longer: the cut is a gap, not a held note with the same tail. Above ENVELOPE_RELEASE_MIN_SECONDS, so it
 *  never clicks. docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2b. */
export const CUT_RELEASE_SECONDS = 0.03;

/**
 * Robot Pan (docs/specs/ROBOT_PAN.md §1.1): the stored `Robot.pan` runs -1 (hard left) … 1 (hard
 * right) — wider than the Auto field's ±0.5 (engine/audioEngine/panning.ts). The slider shows it
 * ×PAN_DISPLAY_SCALE (-100…100), the same stored/displayed split as Volume.
 */
export const PAN_MIN = -1;
export const PAN_MAX = 1;
export const PAN_DISPLAY_SCALE = 100;

/**
 * Robot Sends (docs/specs/ROBOT_SENDS.md §1.1): the stored `Robot.reverbSend` / `delaySend` run 0 (dry)
 * … 1 (full send into the global room). The slider shows them ×SEND_DISPLAY_SCALE (0…100 %) in
 * SEND_STEP_PERCENT steps, the same stored/displayed split as Volume.
 */
export const SEND_MIN = 0;
export const SEND_MAX = 1;
export const SEND_DISPLAY_SCALE = 100;
export const SEND_STEP_PERCENT = 1;

/**
 * Robot Systems Engine (Roadmap Phase 7) — Battery/Docking/Job lifecycle constants.
 * See docs/specs/archive/ROBOT_SYSTEMS_ENGINE.md and src/systems/robotSystems.ts.
 */

/** The battery gauge's level on the bar line after a robot's exit (docs/specs/SONG_FORM.md §1.11: the gauge follows
 *  the moves the song form writes). */
export const BATTERY_CRITICAL_THRESHOLD = 10;
/** The battery gauge's level on a robot's entrance. */
export const BATTERY_FULL_THRESHOLD = 100;

/** How many seconds before its exit a robot is recalled: the longest trip home on record (~22 s, backlog 84's loop
 *  sim) and a little over (docs/specs/SONG_FORM.md §1.8). Turned into bars by the tempo, never by a robot's own trip. */
export const RECALL_LEAD_SECONDS = 24;
/** The battery is a gauge (docs/specs/SONG_FORM.md §1.11): where a robot has no move to aim at (out with no exit, or
 *  past it; home with no section to come that casts it), it loses this share of its level, or gains this share of what
 *  is missing, each measure, so it never sits still or jumps. */
export const BATTERY_EASE_SHARE = 0.125;

// ========================================
// MAX INTENSITY AND THE PERFORMANCE (docs/specs/HOW_BUSY.md; the melody journey, docs/specs/MELODY_JOURNEY.md, before it)
// ========================================
/** A robot's Max Intensity (§1.9; docs/specs/HOW_BUSY.md §1.13): the whole changes over its melody as written it plays
 *  at a fullness of 100, 0 to 16 (the sixteen notes a measure can hold). Absent reads as 0, so a robot built by hand
 *  never plays busier than written. */
export const JOURNEY_INTENSITY_MAX = 16;
export const DEFAULT_JOURNEY_MAX_INTENSITY = 0;
/** How a robot's performance follows its group's level (levelAtFullness, docs/specs/HOW_BUSY.md §1.7; journey
 *  dynamics, 2026-11-18). First cuts, Crawford's to move by ear. Each is scaled by the level, so each moves a little
 *  every measure and never pops.
 *  - CALM_VELOCITY_CUT: at a full calm level a note is this share quieter (0.4: about 4.4 dB). Nothing is louder on
 *    the busy side, so the output headroom holds.
 *  - BUSY_LENGTH_CUT: at a full busy level a note sounds this share shorter, never under the robot's attack floor
 *    (developmentFloor) and with its own release.
 *  - BUSY_ACCENT_GAIN: at a full busy level an accent's lift over an unaccented note is this share larger. */
export const JOURNEY_CALM_VELOCITY_CUT = 0.4;
export const JOURNEY_BUSY_LENGTH_CUT = 0.4;
export const JOURNEY_BUSY_ACCENT_GAIN = 0.5;

// ========================================
// THE SONG FORM (docs/specs/SONG_FORM.md §4)
// ========================================
/** The hold (§1.4): the bars one chord lasts, the world's alone. Under HOLD_SLOW_BELOW_BPM a chord holds 1 bar; from
 *  HOLD_FAST_FROM_BPM, 4; between the two, 2. Moved from the intent's 60 and 120 to 80 and 160 at Gate A (Crawford,
 *  2026-12-03, "go with option 2"), so a chord lasts 3 to 6 seconds from 40 BPM up and the long shapes come nearer 7
 *  minutes. */
export const HOLD_SLOW_BELOW_BPM = 80;
export const HOLD_FAST_FROM_BPM = 160;
/** A long progression is more than this many chords (Crawford: "a long chord progression is more than 4 chords"). */
export const LONG_PROGRESSION_OVER = 4;
/** The passes a verse or a chorus may draw (§1.4): on a long progression (Crawford's), and on a shorter one (a first
 *  cut). A verse draws for each verse in the shape; a chorus draws once a song. */
export const PASSES_LONG = [2, 3] as const;
export const PASSES_SHORT = [3, 4] as const;
/** The passes of a bridge and an intro (§1.4, first cuts). An outro and the four small sections play once. */
export const PASSES_BRIDGE = 2;
export const PASSES_INTRO = 2;
/** The songs in a world's setlist, after the opener (§1.6, §7.1 A5; first cuts). */
export const SETLIST_MIN = 3;
export const SETLIST_MAX = 4;
/** The break after a song (docs/specs/THE_CATALOGUE.md §1.7): GAP_SECONDS (Crawford's 5) in whole bars at the tempo,
 *  never under GAP_BARS_MIN (a first cut, the spec's Q2): a robot that plays a song's last bar needs two bars to dock
 *  and come back out for the next song's first. The same for every song, never drawn. */
export const GAP_SECONDS = 5;
export const GAP_BARS_MIN = 2;
/** A song's ending (THE_CATALOGUE §1.8, first cuts): the plain outro, the thinning fade and the master fade, their odds
 *  laid end to end on one draw of the song's stream. The opener takes the draw and always ends plainly. */
export const ENDING_ODDS = [0.7, 0.15, 0.15] as const;
/** The ending chorus's length (THE_CATALOGUE §1.10, first cuts): about this many chords thinning and fading, its passes
 *  the target over its progression's chords, rounded, at least two. */
export const ENDING_THIN_CHORDS = 16;
export const ENDING_FADE_CHORDS = 12;
/** Where a thinning ending's map ends (THE_CATALOGUE §1.11, a first cut): its rating falls from the last point of the
 *  section before to this, so the group in front ends on a few notes a bar. */
export const ENDING_THIN_TO = 10;
/** The master fade's curve (THE_CATALOGUE §1.12, a first cut): on bar b of N the song's share of every bus is
 *  (1 − b ÷ N) to this power, so at 2 the sound is 12 dB down halfway and 24 dB down three quarters through. */
export const ENDING_FADE_CURVE = 2;
/** The odds a song's last chorus plays twice its passes (THE_CATALOGUE §1.9, a first cut), of the songs that can have
 *  one: not the opener, a plain outro ending, two choruses or more. */
export const DOUBLE_CHORUS_ODDS = 0.25;

// ========================================
// THE CHORD GRAMMAR (docs/specs/CHORD_GRAMMAR.md §7.3)
// ========================================
// First cuts, each Claude's; the gates strike or move them. Keyed by the dial's bands (chordRoles.ts's DialBand).
/** The dial's bands (§1.6): a section's dial reading, 0 to 100, falls in one. */
export const DIAL_BANDS = { low: [0, 33], mid: [34, 66], high: [67, 100] } as const;
/** The farthest distance from home a band lets a walk pick (§1.6): 1 the key's own chords, 3 away. */
export const DISTANCE_BY_BAND = { low: 1, mid: 2, high: 3 } as const;
/** The colours a band's chords are voiced with (§1.9): one, a draw of one or two, two. */
export const COLOURS_BY_BAND = { low: [1], mid: [1, 2], high: [2] } as const;
/** How far round the circle of fifths a key may move at a join, by the arriving section's band (§1.6, §1.7). */
export const KEY_STEPS_BY_BAND = { low: 0, mid: 1, high: 3 } as const;
/** The odds a join that may move its key keeps it instead (§1.7: more often than not). */
export const KEY_KEPT_ODDS = 2 / 3;
/** The odds a direct join still breathes through a two-chord connector, by the arriving section's band (§1.7). */
export const BREATH_ODDS_BY_BAND = { low: 0.4, mid: 0.25, high: 0.1 } as const;
/** A walk's chord count, an even draw from the first to the second, both included (§1.5). The verse's and the
 *  chorus's cut from 4 to 8 to 4 to 6 at Gate R2 (Crawford, 2026-12-08), for the songs over 7 minutes and the
 *  opener's late chorus. */
export const WALK_CHORDS = {
  verse: [4, 6],
  chorus: [4, 6],
  bridge: [4, 4],
  intro: [3, 4],
  outro: [4, 4],
} as const;
/** The walks drawn for a cycle before the fallback `I IV V I` (§1.5). */
export const WALK_REDRAWS_MAX = 20;
/** The odds a song's intro is its chorus played plainer, and its outro the section before ended (§1.8). */
export const INTRO_VARIANT_ODDS = 0.75;
export const OUTRO_VARIANT_ODDS = 0.75;
/** The odds a chord's front slots are laid in another order than the recipe's (§1.16; plan Task 36a, Crawford
 *  2026-12-09: "a little variation ... less like an arpeggiator. the first two should change the least"): its root and
 *  fifth swapped, and its slots 2 to 4 in another order, the one that keeps the most of the chord before's notes in
 *  place (harmonySystem's slotOrder). With these, reckoned off NOTE_INDEX_WEIGHTS, about one melody note in five or
 *  six lands on another tone than the recipe's order would give it. First cuts, kept at Gate R4, his to strike at Gate L. */
export const SLOT_ORDER_ODDS = { rootFifth: 0.15, upper: 0.4 } as const;
/** The odds a back slot (5 to 7) keeps the note it held in the chord before, where the new chord has it among its own
 *  (§1.9; plan Task 38a, Crawford 2026-12-09: "half the time", for each of the three slots on its own draw); the rest
 *  are picked, colours first (harmonySystem's voiceChord). His number, kept at Gate R4, to strike at Gate L. */
export const BACK_KEPT_ODDS = 0.5;

// ========================================
// THE TUNE (roadmap 103; docs/specs/THE_SINGER.md §7.3)
// ========================================
// First cuts, each Claude's unless marked Crawford's; Gate W strikes or moves them. A slot is a sixteenth of a chord,
// whatever the tempo (§1.3); a step is a move to the next note of the chord's step scale (THE_PITCH_WALK §1.4, whose ten
// rules the style's numbers cite; docs/reference/TUNE_SHEET.md#how-an-idea-is-written). The numbers a kind of tune is
// written by live on its style's record (src/data/tuneStyles.ts; roadmap 105); these four are every style's.
/** Slots a chord (§1.3): a written note is 2, 4, 6 or 8 of them, on an even slot (tuneTables.ts's cells). */
export const TUNE_SLOTS_PER_CHORD = 16;
/** The octaves a singer sings its tune in (§1.6; Crawford's, at Gate T, 2026-12-13), C3 to B6 both in, whatever its
 *  own Octave Min and Max. */
export const TUNE_OCTAVES = [3, 6] as const;
/** The counter-melody (§1.18): a note stays this many semitones (a third) or more under the tune's sounding note. */
export const TUNE_COUNTER_UNDER_MIN = 3;
/** The most times an idea is drawn again: a flat idea (rule 10), or an own-figure B whose peak is not over A's (§1.5),
 *  then kept and marked `flat` or `low`. */
export const TUNE_REDRAWS_MAX = 20;

// ========================================
// HOW BUSY (docs/specs/HOW_BUSY.md §7.3)
// ========================================
// First cuts, each Claude's unless marked Crawford's; that spec's Gate A measures them.
/** A song map's points (§1.3): the odds of two, three and four, laid end to end on one draw. Usually two. */
export const SONG_MAP_POINT_ODDS = [0.7, 0.2, 0.1] as const;
/** How far a song map's middle point may sit from the straight line between its ends, in ratings, either way (§1.3):
 *  so a three-point climb can fill early and hold, or stay low and fill late, and a level song can arch. */
export const SONG_MAP_BEND = 25;
/** How far a section's centre drifts from the song map there, in ratings, either way, before its type's lean (§1.4). */
export const SECTION_DRIFT = 8;
/** A long section (§1.4): one of this many chords or more takes a third point in its middle. A verse or a chorus on
 *  its larger pass count (15 or 16 chords), 45 seconds or more. */
export const SECTION_LONG_CHORDS = 14;
/** How far a long section's third point may sit from the middle of its line, in ratings, either way (§1.4). */
export const SECTION_BEND = 12;
/** The brackets (§1.5, §1.6; Crawford's, ask before moving one): one group out to 33, up to two to 50, up to three
 *  to 66, up to four above. The allowance grows from 50 to 75, and over 75 every group climbs to 100. */
export const RATING_BRACKETS = [33, 50, 66, 75] as const;
/** How much more than the rating the groups out may add up to (§1.6; Crawford's "up to 50 % more" and "up to 75 %
 *  more"): half as much again at 66 and three quarters at 75, from none at 50, in straight lines between (A9). */
export const ALLOWANCE_AT_66 = 0.5;
export const ALLOWANCE_AT_75 = 0.75;
/** The most a group's weight is drawn at, the least being 1 (§1.6; Crawford's limit): no group's fullness is more than
 *  double another's. */
export const GROUP_WEIGHT_MAX = 2;
/** The least of a bracket's allowance a section type's groups use (§1.6, A10): its take is drawn from this to 1. */
export const TAKE_MIN = 0.5;
/** The fullness at which a robot plays its melody as written (§1.6, §1.7; Crawford's, Q7: "how's 25?", moved from 50):
 *  thinner under it, developed toward its Max Intensity over it. The number his table shares out around. */
export const FULLNESS_AS_WRITTEN = 25;
/** A spell's edge (§1.5): one that would start within this of a section's first bar starts on it, and one that would
 *  end within it of the last bar ends on it. The recall lead, so a group is never sent home seconds before everyone
 *  changes anyway, nor called straight back. */
export const SPELL_EDGE_SECONDS = RECALL_LEAD_SECONDS;
/** The least spell (§1.5): one with an edge partway and shorter than this is not played. One that covers its section
 *  is always kept. */
export const SPELL_MIN_SECONDS = 36;
/** The odds a company behind plays its members' own melodies, not by seat (§1.8): this at the floor of the bracket its
 *  rating is in on its spell's first bar, OWN_ODDS_MAX at the bracket's top, a straight line between. Crawford: "more
 *  likely to play their own individual melodies the higher the intensity rating is within the current intensity
 *  band". */
export const OWN_ODDS_MIN = 0.1;
export const OWN_ODDS_MAX = 0.9;
/** The odds a group joining partway fades in, not in at full on its first bar (§1.10, Q4: 1 in 2). */
export const JOIN_FADE_ODDS = 0.5;
/** How long a fade in lasts (§1.10), in whole bars at the section's tempo: at least one, at most half the spell. */
export const JOIN_FADE_SECONDS = 8;

// ========================================
// THE COMPANY'S SEATS (docs/specs/COMPANY_MELODY.md §1.5)
// ========================================
/** A chair's seeded direction (companySeats' seatChair): it moves up the chord's ladder on its stream's first draw
 *  under this, down otherwise. The parts bin's TUNE_CHAIR_UP_ODDS (roadmap 95 feature C). */
export const SEAT_CHAIR_UP_ODDS = 0.5;
/** A chair's interval tables (Crawford, 2026-12-01; the parts bin's TUNE_*_CHAIR_ODDS), each a roll's share for its
 *  interval in rungs of the chord's ladder, laid end to end: the second chair 2, 1, then 0 (the lead's own note); the
 *  third chair 3, 4, then 5. Gate A may move them. */
export const SEAT_SECOND_CHAIR_ODDS = [0.9, 0.07, 0.03] as const;
export const SEAT_THIRD_CHAIR_ODDS = [0.35, 0.25, 0.4] as const;

/**
 * Whether background-depth buildings host work sites (jobHosts.ts's isWorkSiteEligible). True
 * since Phase 43 J4 (Task 34) landed the back robot row; false puts the world back to midground
 * and foreground hosts only — J4's fallback if it misses its gates. See
 * docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.10.
 */
export const BACK_HOSTS_ENABLED = true;

/**
 * How far apart findLayerSwitchPoint (animation/layerSwitch.ts) samples a leg, scene units: the
 * first sample whose robot box overlaps no midground silhouette is where the robot changes layer
 * (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.10).
 */
export const LAYER_SWITCH_STEP = 20;

/**
 * How long a layer switch's dissolve lasts, seconds: the robot is drawn in both robot rows and the
 * copy in the row it left fades (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.10). The switch point
 * must start a run the robot swims clear of the midground for this long. Crawford, depth-tint
 * sketch gate, 2026-10-08.
 */
export const LAYER_DISSOLVE_SECONDS = 1;

/**
 * The back robot row's scale (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.10): a robot working from
 * the back row is drawn this much smaller, eased in over the swim after its layer switch and back
 * out the same way. Applied to Robot.tsx's `.robot__row` about the gem canvas centre.
 */
export const BACK_LAYER_SCALE = 0.75;

/** Keep robot destinations at least this far inside every world edge (scene units). */
export const WORLD_MARGIN = 100;

/**
 * How far above a work site's roof a working robot's centre parks — the gem body's half-height
 * plus a margin (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.5, workSites.ts).
 */
export const PARK_CLEARANCE = 70;

/**
 * Charging stations per world (stations.ts, docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.6): 2–3,
 * seeded. The minimum times STATION_CAPACITY must hold the whole roster at load.
 */
export const STATION_COUNT_MIN = 2;
export const STATION_COUNT_MAX = 3;
/** Robots one station holds — six slot lights. */
export const STATION_CAPACITY = 6;
/** Every pair of station centres is at least this far apart (scene units). */
export const STATION_MIN_SPACING = 480;
/** Where a station centre may sit: clear of the edges, above the midground roofs. */
export const STATION_X_RANGE: readonly [number, number] = [240, 1680];
export const STATION_Y_RANGE: readonly [number, number] = [220, 560];
/**
 * The station's box, centred on its centre, which must overlap no host's bounds. 200 × 200 from
 * the station sketch (Task 0a, 2026-10-07; was a 160 × 120 placeholder). The gem's back layer
 * fills 0.95 of its half short side (components/stations/stationGem.ts).
 */
export const STATION_BOX_W = 200;
export const STATION_BOX_H = 200;
/**
 * Drawn shapes per station, all three fragments plus the halo and ripple circles — the measured
 * ceiling of components/stations/stationPaint.ts (Phase 43 Task 20). The spec's 16 predates the
 * station design: Task 0a's four layers can't share paths (robots draw between them), and each
 * lit slot is its stored robot's own colour. Crawford chose facet shading by overlay (one light +
 * one dark path per layer, so a lit slot costs one path, not three), 2026-10-07: 19 empty, 25 at
 * five or six stored. A stored robot is hidden (~30 shapes out of the raster), so each lit slot
 * is a net saving; Task 26's idle-paint gate judges the rest.
 */
export const STATION_SHAPE_BUDGET = 25;
/** The station's static halo and its ripple ring, scene units (Task 0a verdict: 60, was 52). */
export const STATION_HALO_RADIUS = 60;

/**
 * A work site's rest after a robot leaves it, in seconds: siteCooldown(n) = clamp(n ×
 * COOLDOWN_PER_SITE, COOLDOWN_MIN, COOLDOWN_MAX) for n eligible sites (siteChoice.ts, spec §1.7).
 * More buildings, longer rest, so work spreads; few buildings, short rest, so robots don't starve.
 * Crawford chose 0.3/2/30 from the readiness re-run at 6–10 s jobs (Phase 43 Task 16b, 2026-10-07):
 * mean waiting 1.2 % / 1.2 % / 1.3 % of active time at 20 / 110 / 200 BPM, longest wait 20 / 14 /
 * 10 s. The previous pick, 0.4/3/30 (Task 15, against 2.2–4.3 s jobs), went 1 s over the 15 s cap
 * at 200 BPM once jobs got longer, and its variety edge had shrunk to 1.52 vs 1.40 switches per
 * stint (docs/tasks/ROBOT_JOBS_AND_STATIONS.md, Tasks 15 and 16b).
 */
export const COOLDOWN_PER_SITE = 0.3;
export const COOLDOWN_MIN = 2;
export const COOLDOWN_MAX = 30;

/** A waiting robot's one finite bob before it asks for a site again, in seconds (spec §1.7). */
export const WAIT_RETRY_SECONDS = 2;

/** A station enter or exit arc — scale + autoAlpha at the port, the ripple's one whole cycle — in
 *  seconds (spec §1.6/§1.7). 1.0 from the station sketch (Task 0a; was 0.9), landed at Task 20. */
export const STATION_ARC_SECONDS = 1;

/** How long a cancelled station fade takes to bring a robot's bus back to its regular volume, in seconds: a turn-back
 *  or an exit (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5, assumption A2). Long enough to be a ramp, short enough
 *  that a robot swimming off is at full volume before it has left the port. The gate hears it. */
export const EXIT_FADE_RECOVER_SECONDS = 0.5;

/** The fewest sixteenths left to the bar line for a homebound robot's station fade to start at once, inclusive: half
 *  a measure (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.2 step 3, assumption A3). With fewer left the robot holds at
 *  its port, still playing, and the bar-line tick starts it over the whole measure. The gate's to move. */
export const EXIT_FADE_MIN_STEPS = 8;

/** The odds that an exit fades over its last bar rather than playing to the end, rolled once per bar line from the seed
 *  (stageCues.ts; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 1): robots leaving together fade or play out together.
 *  Tuned at Gate 1. */
export const EXIT_FADE_ODDS = 0.5;

/** A robot's scale at the station port, where it vanishes on entry and appears on exit (spec §1.6,
 *  the station sketch's 0.15 — superseding §1.7's first-draft 0.4). */
export const STATION_PORT_SCALE = 0.15;

/** A station arc under reduced motion: an opacity fade in place, no scale, no ripple (spec §1.6). */
export const STATION_REDUCED_ARC_SECONDS = 0.3;

/**
 * Job time (spec §1.9): jobDuration(bpm) runs from JOB_BASE_MAX_SECONDS at 20 BPM to
 * JOB_BASE_MIN_SECONDS at 200 BPM, linear, the same for every job. Pinned by the moves sketch
 * (Phase 43 Task 0b, 2026-10-07); orbiter count was cut from timing there.
 */
export const JOB_BASE_MAX_SECONDS = 10;
export const JOB_BASE_MIN_SECONDS = 6;

/**
 * A working robot's bob (spec §1.9, buildJobTimeline.ts): ±BOB_PX scene units on its `.robot` group,
 * in whole cycles of about BOB_CYCLE_SECONDS fitting the job, so it ends where it started.
 * The distance was ±6 on a 1.2 s cycle (Phase 43 Task 0b) until 2026-11-12, when Crawford halved the bob "in
 * velocity and distance", then doubled the cycle (note cloud spec §1.11): 12 u a cycle at about 5 u a second, down
 * from 24 and 20. Jobs last 6–10 s, so a job holds 3 or 4 cycles. The waiting robot's one bob (workLoop.ts) reads the
 * same distance; its timing is WAIT_RETRY_SECONDS, not this cycle.
 */
export const BOB_PX = 3;
export const BOB_CYCLE_SECONDS = 2.4;

// ========================================
// COVER (roadmap 107; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.3)
// ========================================
/** A cover mask's cell, scene units: the world is 480 × 270 cells, each solid when its centre is inside a shape drawn
 *  in front of the row (cover.ts). A tenth of a robot's 40-unit height, so a sliver at a shape's edge is no more.
 *  It must divide WORLD_WIDTH and WORLD_HEIGHT, or the mask's cell count is a fraction. */
export const COVER_CELL = 4;
/** The cover search's grid, scene units: candidate hiding positions lie this far apart, in rings about the robot
 *  (cover.ts's nearestCover). Two cells: cover with a step or more of room around the robot's box, counted in whole
 *  cells, holds a candidate. */
export const COVER_STEP = 8;
/** How much nearer the edge must be than cover for a robot to leave by it (cover.ts's findHideSpot, the intent's Q8):
 *  the edge wins only when its run is under this times the distance to the nearest cover. Tuned at Gate 3. */
export const EDGE_PREFERENCE = 0.5;

// ========================================
// The note cloud (docs/specs/ROBOT_NOTE_CLOUD.md)
// ========================================
/** The most output latency a note event's `lead` carries (§7.2 A11): the context's `outputLatency`, else its
 *  `baseLatency` (read behind Tone's wrapper, src/engine/nativeContext.ts), is capped here so a device that reports
 *  nonsense cannot push a note seconds off its sound. */
export const NOTE_LATENCY_MAX_SECONDS = 0.5;
/** The least range, in semitones, a robot's roll height stands for (§1.3, §7.2 A1), so its first note sits at
 *  mid-height and a two-note melody does not leap the whole roll. */
export const NOTE_RANGE_MIN_SEMITONES = 12;
/** A rest, for the cloud's repeat rule (§1.3, §7.2 A4): more than this many seconds of silence between one note's
 *  sounding end and the next note's start. Humanize moves a note by 20 ms at most, so two notes written to touch can
 *  sit 40 ms apart and are still a run. */
export const NOTE_REST_MIN_SECONDS = 0.05;
/** The roll against the box the robot's parts fill, about the gem canvas centre (§1.3; Crawford's 2.5). */
export const NOTE_ROLL_SIZE = 2.5;
/** A note's time across the roll, in seconds (§1.3; Crawford's 5): the roll's speed, so a bar's length. */
export const NOTE_CROSSING_SECONDS = 5;
/** A bar's thickness against the roll's height, and its least thickness on screen in CSS pixels (§1.3): where the
 *  stage is drawn small or the robot is in the back row, the bar grows in scene units to hold the pixels. */
export const NOTE_HEIGHT_SHARE = 1 / 14;
export const NOTE_MIN_PX = 4;
/** A bar is never longer than this share of the roll's width (§1.3). */
export const NOTE_MAX_LENGTH_SHARE = 0.8;
/** The rows (§1.3): straight, but for a wave of NOTE_WAVE of the roll's height, across the right half (where a note
 *  enters: Gate 4, the lead runs in flat) and on the left until NOTE_EDGE_START of the way from the centre (0) to the
 *  left edge (1), where a note leaves. Past it the rows spread apart by up to NOTE_FAN of their middle spread at the
 *  edge, the wave grows to NOTE_WAVE_EDGE_GAIN times, and a bar tilts to its row's slope. NOTE_WAVE_COUNT waves
 *  cross the roll. */
export const NOTE_WAVE = 0.015;
export const NOTE_EDGE_START = 0.55;
export const NOTE_FAN = 0.6;
export const NOTE_WAVE_EDGE_GAIN = 5;
export const NOTE_WAVE_COUNT = 1.5;
/** "Now" (§1.4): where a note's leading end is as it leaves the speakers, this share of the roll's width in from
 *  the right edge. */
export const NOTE_NOW = 0.225;
/** The layers' mask (§1.4): clear at the left edge, rising to full strength at NOTE_DIM_FROM of the width, where a
 *  sounded note fades out on its way off the roll. */
export const NOTE_DIM_FROM = 0.3;
/** A freelancer's notes wear its identity hue's complement at this saturation and lightness (§1.3). */
export const NOTE_COMPLEMENT_S = 100;
export const NOTE_COMPLEMENT_L = 70;
/** How far ahead of its sound a note is known when it comes from the trigger (§1.4): about a fifth of a second (the
 *  transport's lookahead, MIN_LEAD and the output's latency). Every note has this lead before any preview. */
export const NOTE_KNOWN_AHEAD_SECONDS = 0.2;
/** The early notes the cloud asks the engine for (§1.9, Part E): half the run-in from the roll's right edge to "now"
 *  (NOTE_NOW of a NOTE_CROSSING_SECONDS crossing, 1.125 s) less the NOTE_KNOWN_AHEAD_SECONDS every note already has,
 *  so a note enters about halfway between the edge and "now" and fades in from there. About 0.4625 s. Crawford split
 *  the difference at Gate 4: the whole run-in (0.925 s) was a little too much lead. */
export const NOTE_PREVIEW_SECONDS = (NOTE_NOW * NOTE_CROSSING_SECONDS - NOTE_KNOWN_AHEAD_SECONDS) / 2;
/** The per-frame pass writes a note's place only when it moves by a whole quantum (§1.6, §7.2 A7): a quarter of a
 *  canvas unit across its row, a quarter of a degree in its tilt. Through the straight middle most frames write nothing. */
export const NOTE_QUANTUM_UNITS = 0.25;
export const NOTE_QUANTUM_DEGREES = 0.25;
/** A note is white while it sounds (§1.4): its white copy turns opaque over NOTE_HOT_IN_SECONDS as the note leaves
 *  the speakers, holds for the note's length, then clears over NOTE_COOL_SECONDS back to the note's own colour. */
export const NOTE_HOT_COLOR = '#fffbe6';
export const NOTE_HOT_IN_SECONDS = 0.05;
export const NOTE_COOL_SECONDS = 0.25;
/** The cloud at its strongest (§1.7): the layers' opacity on the robot screen's avatar. Every other level (its white
 *  while a note sounds) sits under it. Crawford, 2026-11-13: first "75% of their current opacity" (0.75), then, once
 *  the cloud was the avatar's alone, "down by 25%" (0.75 × 0.75). */
export const NOTE_PEAK_STRENGTH = 0.5625;
/** A re-size never pops (§1.5): the layers fade out over NOTE_WAKE_SECONDS, the roll is rebuilt, and they fade back
 *  to NOTE_PEAK_STRENGTH over the same. */
export const NOTE_WAKE_SECONDS = 0.3;

/** hoverPulse (spec §1.9): orbiters gather this far round the point (scene units), then pulse in
 *  turn to this multiple of their rest scale. Kept as sketched (Phase 43 Task 0b). */
export const HOVER_GATHER_RADIUS = 14;
export const HOVER_PULSE_SCALE = 1.3;

/** ring (spec §1.9): orbiters circle the point at RING_RADIUS scene units, scaled per robot by up
 *  to ±RING_RADIUS_JITTER (jobMoves/variation.ts), for RING_REVOLUTIONS turns per move. Kept as
 *  sketched (Phase 43 Task 0b). */
export const RING_RADIUS = 24;
export const RING_RADIUS_JITTER = 0.15;
export const RING_REVOLUTIONS = 1.5;

/** trace (spec §1.9): each orbiter starts this fraction of the move after the one before it, so
 *  they run the path in a staggered line. Kept as sketched (Phase 43 Task 0b). */
export const TRACE_STAGGER = 0.12;

/** carry (spec §1.9): orbiters shrink to this multiple of their rest scale while loaded. Kept as
 *  sketched (Phase 43 Task 0b). */
export const CARRY_SHRINK = 0.7;

/** fan (spec §1.9): orbiters spread FAN_RADIUS scene units above the point over FAN_SPREAD_DEG,
 *  then ping in turn to FAN_PING_SCALE × their rest scale. Kept as sketched (Phase 43 Task 0b). */
export const FAN_RADIUS = 40;
export const FAN_SPREAD_DEG = 120;
export const FAN_PING_SCALE = 1.5;

/** Maintenance's spark flicker (spec §1.9): each orbiter dips to FLICKER_OPACITY on
 *  FLICKER_SPARKS seeded chords of its ring (jobMoves/variation.ts). Kept as sketched (Phase 43
 *  Task 0b). */
export const FLICKER_OPACITY = 0.25;
export const FLICKER_SPARKS = 3;

/** Job decorations (docs/specs/JOB_DECORATION.md §1.9): each robot's twelve decoration sizes and
 *  timings are its own, within ±DECOR_JITTER of the sketched value (jobMoves/variation.ts).
 *  Counts and opacities never vary. */
export const DECOR_JITTER = 0.15;

/** The decoration tier a job runs at, by Robot Load (docs/specs/JOB_DECORATION.md Assumption 9;
 *  jobMoves/decor/decorTier.ts). Below Standard, then from Standard to below Full; Full is always
 *  'all'. Both are 'all' today, so every preset runs every decoration; if the idle-paint perf gate
 *  misses, binding the ladder (Light 'none', Standard 'cheap') is these two constants and nothing else. */
export const DECOR_TIER_BELOW_STANDARD: 'none' | 'cheap' | 'all' = 'all';
export const DECOR_TIER_BELOW_FULL: 'none' | 'cheap' | 'all' = 'all';

/** Vent Extraction's tethers and motes (docs/specs/JOB_DECORATION.md §1.3; decor/ventDecor.ts; sketch
 *  docs/sketches/job-decorations.html, row "ventExtraction", Crawford's settings): a wire from each
 *  orbiter to the vent mouth (VENT_WIRE_WIDTH wide, VENT_WIRE_OPACITY opaque) that brightens on its
 *  orbiter's pulse, and VENT_MOTES motes per pulse that rise VENT_MOTE_RISE scene units off the mouth
 *  over VENT_MOTE_LIFE seconds, shrinking from VENT_MOTE_RADIUS. The whole thing fades in and out over
 *  VENT_FADE seconds either side of the pulse. */
export const VENT_FADE = 0.5;
export const VENT_MOTES = 3;
export const VENT_MOTE_LIFE = 1.8;
export const VENT_MOTE_RISE = 40;
export const VENT_MOTE_RADIUS = 3.4;
export const VENT_WIRE_WIDTH = 1.8;
export const VENT_WIRE_OPACITY = 0.5;

/** Maintenance's sparks and flash (docs/specs/JOB_DECORATION.md §1.8; decor/maintenanceDecor.ts;
 *  sketch docs/sketches/job-decorations.html, row "maintenance", Crawford's settings): on each
 *  flicker chord, MAINT_SPARKS line sparks fly MAINT_SPARK_REACH scene units out over
 *  MAINT_SPARK_LIFE seconds, MAINT_SPARK_LENGTH long at birth, spread over MAINT_SPREAD_DEG
 *  degrees about the chord's direction, with a light flash of MAINT_FLASH_RADIUS at the orbiter. */
export const MAINT_SPARKS = 5;
export const MAINT_SPARK_REACH = 30;
export const MAINT_SPARK_LENGTH = 8;
export const MAINT_SPARK_LIFE = 1.2;
export const MAINT_SPREAD_DEG = 120;
export const MAINT_FLASH_RADIUS = 12;

/** Structural Inspection's scan trail and vertex ticks (docs/specs/JOB_DECORATION.md §1.5;
 *  decor/inspectionDecor.ts; sketch docs/sketches/job-decorations.html, row "structuralInspection",
 *  Crawford's settings): each orbiter trails INSPECT_TRAIL_SEGMENTS line segments
 *  INSPECT_TRAIL_LENGTH units back along the route (INSPECT_TRAIL_WIDTH wide at the head,
 *  INSPECT_TRAIL_OPACITY opaque, both fading toward the tail); the lead leaves a tick
 *  INSPECT_TICK_LENGTH long at each interior vertex that fades over INSPECT_TICK_LIFE seconds. */
export const INSPECT_TRAIL_SEGMENTS = 8;
export const INSPECT_TRAIL_LENGTH = 20;
export const INSPECT_TRAIL_WIDTH = 4;
export const INSPECT_TRAIL_OPACITY = 1;
export const INSPECT_TICK_LENGTH = 6;
export const INSPECT_TICK_LIFE = 3;

/** Fluid Monitoring's droplets and spinning valve (docs/specs/JOB_DECORATION.md §1.6;
 *  decor/fluidDecor.ts; sketch docs/sketches/job-decorations.html, row "fluidMonitoring", Crawford's
 *  settings): FLUID_DROPS droplets follow the lead along the pipe, each FLUID_DROP_LAG seconds behind
 *  the one before and FLUID_DROP_RADIUS wide at the head. At the valve a square of FLUID_VALVE_SIZE
 *  turns at FLUID_SPIN_BASE degrees a second, gaining FLUID_SPIN_STEP at each orbiter's pulse, and
 *  fades over FLUID_VALVE_FADE seconds at both ends of the pulse. */
export const FLUID_DROPS = 10;
export const FLUID_DROP_LAG = 0.33;
export const FLUID_DROP_RADIUS = 3;
export const FLUID_VALVE_SIZE = 14;
export const FLUID_SPIN_BASE = 90;
export const FLUID_SPIN_STEP = 90;
export const FLUID_VALVE_FADE = 0.3;

/** Acoustic Survey's ping arcs and wired ring (docs/specs/JOB_DECORATION.md §1.4; decor/surveyDecor.ts;
 *  sketch docs/sketches/job-decorations.html, row "acousticSurvey", Crawford's settings): on each fan
 *  ping SURVEY_ARCS arcs, SURVEY_ARC_GAP seconds apart, leave the orbiter facing away from the mast,
 *  widening up to SURVEY_PING_REACH scene units over SURVEY_PING_LIFE seconds across SURVEY_PING_SPAN_DEG
 *  degrees. During the ring the orbiters are joined by chords SURVEY_CHORD_WIDTH wide at
 *  SURVEY_CHORD_OPACITY, fading over SURVEY_RING_FADE seconds at both ends of the ring. */
export const SURVEY_ARCS = 3;
export const SURVEY_ARC_GAP = 0.15;
export const SURVEY_PING_LIFE = 1.4;
export const SURVEY_PING_REACH = 36;
export const SURVEY_PING_SPAN_DEG = 80;
export const SURVEY_CHORD_WIDTH = 0.6;
export const SURVEY_CHORD_OPACITY = 1;
export const SURVEY_RING_FADE = 0.35;

/** Salvage's wired load (docs/specs/JOB_DECORATION.md §1.7; decor/salvageDecor.ts; sketch
 *  docs/sketches/job-decorations.html, row "salvage", Crawford's settings): a gem load SALVAGE_LOAD_SIZE
 *  across hangs SALVAGE_HANG scene units below the carrying orbiters on wires of SALVAGE_WIRE_OPACITY,
 *  swinging up to SALVAGE_SWING_DEG degrees; on the return the wires go slack, sagging SALVAGE_SAG
 *  units as they fade. */
export const SALVAGE_HANG = 24;
export const SALVAGE_LOAD_SIZE = 12;
export const SALVAGE_SWING_DEG = 10;
export const SALVAGE_WIRE_OPACITY = 1;
export const SALVAGE_SAG = 16;

/** A job's later moves (spec §1.9) reach their first targets in min(MOVE_APPROACH_MAX_SECONDS,
 *  MOVE_APPROACH_FRACTION × their share of the job); the first move's approach is the detach. */
export const MOVE_APPROACH_MAX_SECONDS = 0.35;
export const MOVE_APPROACH_FRACTION = 0.25;

/** Robot swim speed, scene units per second (swimAnimation.ts; the loop sim's swims). */
export const SWIM_SPEED = 120;

/** Seconds a robot going home takes to power down, and one sliding out to power up, through the world body's power
 *  handle (usePowerMotion; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 steps 3 to 5). Tuned at Gate 1. */
export const POWER_DOWN_SECONDS = 1;
export const POWER_UP_SECONDS = 1;

/** The glow around a world body (RobotGem's `g.gem__glow`; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 steps 1 and 2), the
 *  fixed body's own outline, filled, stroked and blurred behind it: the Gaussian blur's standard deviation and how far
 *  the stroke pushes the shape past the body's edge before the blur, both in gem canvas units (the canvas leaves at
 *  least 22 to spare above and below the body and 16 at the sides, so the spread plus three blur widths may be 16 at
 *  most, or the blur is clipped); the shape's opacity; and the seconds its colour eases over when the robot's company
 *  or the company's colour changes. Tuned at Gate 2a (2026-12-27, Crawford): "20% larger and 20% darker" (the opacity
 *  0.8 → 0.64), then blur 4.5 and spread 2.5, which fill the sides' 16 exactly. */
export const GLOW_BLUR = 4.5;
export const GLOW_SPREAD = 2.5;
export const GLOW_OPACITY = 0.64;
export const GLOW_RECOLOUR_SECONDS = 0.6;

/** The glow's flicker as a robot powers down or up (usePowerMotion's `glowFlicker`; docs/specs/ROBOTS_OUT_OF_SIGHT.md
 *  §1.15 step 3): the most dips a power window holds (never more than three in any one second, WCAG 2.3.1); the level
 *  every dip's seeded low stays under (the glow's power, 1 lit); and the shortest a dip may be, in seconds, so a short
 *  window holds fewer dips and one too short for a dip holds none. Tuned at Gate 2a. */
export const GLOW_FLICKERS = 3;
export const GLOW_FLICKER_LOW = 0.3;
export const GLOW_FLICKER_MIN_SECONDS = 0.12;

/** The note lights: the Top's two lights flash with the robot's own notes, taking turns (useNoteLights;
 *  docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4): the level a light rests at between its notes (the flash's share of
 *  the light, which multiplies the lights' dial; 1 at a note's peak); the seconds a flash takes to rise to 1 from where
 *  its light stands, once the note leaves the speakers; and the seconds it then takes to ease back to the floor. Each
 *  light has every other note, so rise plus fall (0.18 s) fits sixteenths at 160 BPM (0.19 s a light). Tuned at Gate 2a. */
export const NOTE_LIGHT_FLOOR = 0.5;
export const NOTE_LIGHT_RISE_SECONDS = 0.03;
export const NOTE_LIGHT_FALL_SECONDS = 0.15;

/** The longest seeded pause a robot going home takes, in seconds, after the later of its hold's bar line as heard and
 *  its job's end, before it powers down (workLoop.goHome; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 3): a group
 *  leaving together leaves one by one. Tuned at Gate 1. */
export const GO_HOME_PAUSE_MAX_SECONDS = 2;

/** The slide out's spread (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.14): the most of its bar a robot coming back waits,
 *  hidden, before it slides (its `wait` draw times this share of the seconds to its entrance), and the most of the way
 *  from just clear of its cover toward its stop-off (spec §1.16), or its first site's park with none, it slides (its
 *  `reach` draw times this). Tuned at Gate 1. */
export const SLIDE_OUT_WAIT_SHARE = 0.5;
export const SLIDE_OUT_REACH_MAX = 0.6;
/** How far a slide out's stop-off keeps from the world's sides and top, in scene units (siteAndSpot.ts's stopOff,
 *  spec §1.16): its centre lies this far inside them, and no lower than the lowest park in its row. Tuned at Gate 2a. */
export const SLIDE_OUT_STOP_MARGIN = 100;
/** How deep the band a robot leaving by the edge first swims to is, in scene units (siteAndSpot.ts's bandSpot,
 *  docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.17): its centre lies within this of the world's left, right or top, no lower
 *  than the lowest park in its row. The same on every screen. Tuned at Gate 2a. */
export const LEAVE_BAND = 200;
/** The leave's other way (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.14 step 4): the odds a leaving robot's cue sends it to
 *  cover the other way from the nearest (stageCues.ts), and how far it looks for it, as a multiple of the nearest
 *  cover's distance (cover.ts's findHideSpot). Tuned at Gate 1. */
export const LEAVE_OTHER_WAY_ODDS = 0.3;
export const LEAVE_OTHER_WAY_REACH = 2;

/** 4/4 throughout (beatClock.ts); one measure lasts BEATS_PER_MEASURE × 60 / BPM seconds. */
export const BEATS_PER_MEASURE = 4;

/**
 * Battery-level thresholds (percent) at which a robot's window/viewport and
 * status-light SVG elements progressively dim (robotVisualHelpers.ts's
 * computeBatteryDimOpacity). A step function, most-severe tier wins — crossing
 * a lower threshold implies the higher ones too, dims don't stack additively.
 */
export const BATTERY_DIM_THRESHOLD_LOW = 50;      // <= this: 25% dim (opacity 0.75)
export const BATTERY_DIM_THRESHOLD_MID = 25;      // <  this: 50% dim (opacity 0.50)
export const BATTERY_DIM_THRESHOLD_CRITICAL = 12; // <= this: 90% dim (opacity 0.10)

/**
 * Companies (Roadmap Phase 10) — seeded groups of robots that let every editable Robot Options
 * field be broadcast across a group at once. See docs/specs/archive/COMPANIES.md.
 *
 * MAX_COMPANIES is a CRUD ceiling only — CompanyCrudControls' Create button is disabled at this
 * count. It is a separate concept from spawn generation below and is deliberately higher than
 * INITIAL_COMPANIES_MAX, leaving room for a player to create more by hand after spawn.
 * localeStore.addCompany itself does not enforce this cap (mirrors how MAX_ROBOTS is never
 * store-enforced either — the roster is simply never asked to exceed it).
 */
export const MAX_COMPANIES = 6;

/** Seeded count of companies spawnInitialCompanies creates for a fresh locale. */
export const INITIAL_COMPANIES_MIN = 2;
export const INITIAL_COMPANIES_MAX = 3;

/** Seeded member count per company at spawn — drawn disjointly from the roster, so any robot
 *  not claimed by a company (a meaningful chunk of the 12-robot roster, by design) is Freelance. */
export const COMPANY_SIZE_MIN = 3;
export const COMPANY_SIZE_MAX = 4;

/** At least this many robots stay Freelance at spawn (Company Families B4): a company's size is capped at the pool
 *  less this, and a company that cannot then reach COMPANY_SIZE_MIN is not made (B14). See generateCompanyMembership. */
export const FREELANCERS_MIN = 2;

/** The most singers a song casts (docs/specs/THE_SINGER.md §1.9): the first this many robots in no seeded company. The
 *  guardrail on their draw (singerIndices; src/data/bands/singer.ts) and the casting (songSingers.ts) read it. */
export const SINGERS_MAX = 3;

/** Who sings a song (docs/specs/THE_SINGER.md §1.10, first cuts; Gate S strikes or moves them): one voice, a chorus
 *  singer too, all three, laid end to end on a song's first draw of its casting stream. */
export const SINGER_CASTING_ODDS = [0.25, 0.4, 0.35] as const;
/** The part a song's fuller choruses add (§1.10, §1.17, first cuts): none, a harmony, a counter-melody, laid end to
 *  end on a song's second draw of its casting stream. */
export const SINGER_JOIN_ODDS = [0.35, 0.4, 0.25] as const;
/** A pass of a chorus is fuller, and the part its song drew is added to it, when its first bar rates this or over
 *  (docs/specs/THE_SINGER.md §1.17): 67, the bracket in which a fourth group may be out (RATING_BRACKETS' third top,
 *  66, plus one). Gate S may move it. */
export const FULLER_FROM_RATING = 67;
