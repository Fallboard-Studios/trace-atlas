import type { Vec2 } from './Vec2';
import type { OscillatorLayer } from './layeredAudio';
import type { RobotLfoTargetId, LfoLink } from './lfo';

/**
 * Note duration values for Tone.js scheduling
 * Standard musical note lengths: 32nd, 16th, 8th, quarter, half
 */
export type NoteDuration = '32n' | '16n' | '8n' | '4n' | '2n' | '1n' | '2m' | '4m';

/** Whose melody journey a robot travels (docs/specs/MELODY_JOURNEY.md §1.3, §1.9). */
export type JourneySetting = 'own' | 'company' | 'fleet';

/** Every journey setting `Robot.journey` takes (§1.9): who a robot travels with. */
export const JOURNEY_SETTINGS: readonly JourneySetting[] = ['own', 'company', 'fleet'];

/**
 * Docking state machine — orthogonal to `activity` (the work loop's). Purely battery-driven
 * (see src/systems/robotSystems.ts): Docked/Active are the two "settled"
 * states; Undocking/Recalled are held for up to one measure as a transition
 * buffer before landing on Active/Docked respectively.
 */
export const DockingState = {
  Docked: 'docked',
  Undocking: 'undocking',
  Active: 'active',
  Recalled: 'recalled',
} as const;
export type DockingState = (typeof DockingState)[keyof typeof DockingState];

/**
 * The six jobs a robot can hold (Phase 43). Live visual state, never replayed or persisted. The
 * work loop picks them from the sites that host them (siteChoice.ts's chooseNextSite).
 */
export const JobType = {
  VentExtraction: 'ventExtraction',
  AcousticSurvey: 'acousticSurvey',
  StructuralInspection: 'structuralInspection',
  FluidMonitoring: 'fluidMonitoring',
  Salvage: 'salvage',
  Maintenance: 'maintenance',
} as const;
export type JobType = (typeof JobType)[keyof typeof JobType];

/**
 * The work loop's live visual state (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.2). Never replayed. Audio reads one
 * thing from it, whether the robot is in its station (`'charging'`): the dock's silence begins there, not at the
 * Docked landing (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.3, robotAudibility.ts's isDockMuted). The docking
 * machine never reads it. Stored on `Robot.activity`.
 */
export type RobotActivity = 'charging' | 'exiting' | 'transit' | 'working' | 'waiting' | 'returning' | 'entering';

/**
 * Oscillator waveform shapes for timbral variety
 */
export type WaveformType = 'sine' | 'square' | 'triangle' | 'sawtooth' | 'pulse';

/**
 * The attack / release curve shapes Tone.Envelope accepts (docs/specs/ROBOT_ARTICULATION.md §1.1).
 * 'linear' first: it is Tone's default and so today's sound.
 */
export type EnvelopeCurveName = 'linear' | 'exponential' | 'sine' | 'cosine' | 'bounce' | 'ripple' | 'step';

export const ENVELOPE_CURVE_NAMES: readonly EnvelopeCurveName[] = [
  'linear', 'exponential', 'sine', 'cosine', 'bounce', 'ripple', 'step',
];

/** The robot bus filter's type. 'lowpass' first: it is today's fixed type. */
export type RobotFilterType = 'lowpass' | 'bandpass' | 'highpass';

export const ROBOT_FILTER_TYPES: readonly RobotFilterType[] = ['lowpass', 'bandpass', 'highpass'];

/**
 * ADSR envelope parameters for synth
 */
export interface ADSREnvelope {
  attack: number;      // seconds
  decay: number;       // seconds
  sustain: number;     // 0-1
  release: number;     // seconds
  /** Absent = 'linear' (Tone's default; today's sound). decayCurve is deliberately not exposed. */
  attackCurve?: EnvelopeCurveName;
  /** Absent = 'linear' (Tone's default; today's sound). */
  releaseCurve?: EnvelopeCurveName;
}

/**
 * Audio attributes determine both sound synthesis and visual appearance
 * Visual appearance is derived from these at render time, not stored separately
 */
export interface AudioAttributes {
  adsr: ADSREnvelope;
  /** Seeded octave register [min, max] — populated at spawn time via generateAudioAttributes */
  octaveRange?: [number, number];
  filterFreq: number;  // Hz (cutoff frequency, 0 = no filter; the slider now runs 20–20000)
  /** Bus filter resonance. Absent = 1 (today's fixed value). */
  filterQ?: number;
  /** Bus filter type. Absent = 'lowpass' (today's fixed type). */
  filterType?: RobotFilterType;
  /** Seconds each layer glides into the next note. Absent or 0 = no glide (today). */
  portamento?: number;
  /** Canonical ordered list of oscillator layers (index 0 is base) */
  layers?: OscillatorLayer[];
  waveform: WaveformType; // Oscillator shape applied once at voice reservation time
  /** Phase in degrees (0..360) applied to oscillator at reservation time */
  phase?: number; // degrees (0..360)
  /** Detune in cents (e.g. -100..100) applied to synth at reservation time */
  detune?: number; // cents (e.g. -100..100)
  /** Deprecated: pulseWidth moved to per-layer `layers[].pulseWidth`. */
}

/**
 * The five classical articulation marks the Accents slider stamps onto melody events
 * (docs/specs/ROBOT_PERFORMANCE.md §1.1). What each one means in velocity and length lives in one
 * table, engine/articulation.ts's ARTICULATION_MARKS.
 */
export type ArticulationMark = 'accent' | 'marcato' | 'staccato' | 'staccatissimo' | 'tenuto';

/** Every mark, in the order Accents unlocks them from (see engine/articulation.ts's unlockedMarks). */
export const ARTICULATION_MARK_NAMES: readonly ArticulationMark[] = [
  'accent',
  'marcato',
  'staccato',
  'staccatissimo',
  'tenuto',
];

/**
 * Single melody event within a robot's one-measure, 16-sixteenth-note loop
 */
export interface MelodyEvent {
  id: string;                           // Unique identifier (UUID)
  startStep: number;                    // 1-16 (16th-note grid position)
  length: NoteDuration;                 // Note duration
  noteIndex: number;                    // 0-7 (index into available harmony palette)
  octave: number;                       // Concrete octave assigned at spawn time
  /**
   * Pitch Repeat (docs/specs/archive/PITCH_REPEAT.md): true only on a locked non-base-cell repeat whose
   * noteIndex was copied verbatim from the base cell, bypassing Note Variance. Never set on
   * base-cell (repeat 0) events or on any event when Pitch Repeat locking didn't apply — those
   * stay `undefined`, not `false`.
   */
  pitchLocked?: boolean;
  /**
   * Rests (docs/specs/ROBOT_PERFORMANCE.md §1.2): the fraction of `length` that is silent,
   * 0.25–0.75. Present only on a rested event; absent otherwise, never 0.
   */
  rest?: number;
  /** Accents: the articulation mark. Present only on a marked event; absent otherwise, never 'none'. */
  mark?: ArticulationMark;
  /**
   * The event's length in sixteenths, a whole number from 1, for a length that has no note name (3, 5, 6, 7...).
   * Present, it is the length; absent, `length` is. Two things write it, and neither is a home event (`Robot.melody`):
   * a developed event (the melody journey, docs/specs/MELODY_JOURNEY.md §1.4), where a split or a tie makes it and it
   * is 16 at most; and an event of the world tune (docs/specs/WORLD_MELODY.md §1.8), where it is the note's whole
   * length, which can sound on past the end of its bar and so be over 16.
   */
  sixteenths?: number;
  /**
   * The melody journey (§1.4): a signed whole number of steps through the measure's palette, in pitch order, from this
   * event's own slot and octave; the engine resolves it when the note plays. Index data, never a pitch. Written only
   * on a developed event, never on a home event.
   */
  pitchStep?: number;
}

/** See `Robot.lineage`. */
export interface RobotLineage {
  /** Roster (spawn) index of the company's founder, its lowest-index member (B6). */
  founderIndex: number;
}

/**
 * Main Robot entity
 * All fields are serializable (JSON-compatible) for Zustand state management
 * Visual appearance is derived from audioAttributes at render time
 */
export interface Robot {
  id: string;
  /** Seed for deterministic melody generation (Roadmap Phase 31) — drawn once at spawn from the
   *  noise map, own dataId, exactly like `id`. Never user-edited, never inherited on the
   *  spawn-time copy path (always fresh, same treatment as `id`/`name`/`melody`). Feeds
   *  melodyGenerator.ts's buildSeededComposition alongside a robot's current rhythmic
   *  attributes, both at spawn and on every later Robot Options edit. */
  compositionSeed: number;
  /** Human-readable display name (generated at spawn) */
  name?: string;
  /**
   * Deterministic per-robot identity color (one of the 18 `ROBOT_IDENTITY_COLOR_NAMES` hues,
   * seeded at spawn) — UI chrome (RobotSelectionCard/RobotDisplaySection) **and** the colour of
   * the robot's whole gem-polygon body: the Top polygon and orbiters take it directly, the Mids a
   * darker tone of it lit by their layer's gain (gem/gemPalette.ts). Identity and seed, not audio:
   * the body's geometry is `getRobotGem(gemSeed)`; audio and composition settings reach it only
   * through the dials in docs/ROBOT_DESIGN.md (the Visual Mapping guardrail). See
   * docs/specs/archive/COLOR_SCHEME_TRAIT_THEMING.md §1.4, docs/specs/GEM_POLYGON_ROBOTS.md §1.4 and
   * docs/specs/ORBITING_POLYGONS.md (the orbiter dials).
   */
  identityColor: string;
  /**
   * Seed for the robot's gem-polygon body (docs/specs/GEM_POLYGON_ROBOTS.md §1.1). The geometry
   * is derived — `getRobotGem(gemSeed)` in components/robot/gem/polygon.ts, cached per seed — and
   * never stored here. Drawn once at spawn ('robot.gem.seed'), never user-edited, never inherited
   * from a company founder, never diffed into a session — regenerated identically from the world seed.
   */
  gemSeed: number;
  /**
   * A family member's descent (Company Families, docs/specs/NO_SILENCE_AND_COMPANY_FAMILIES.md
   * §1.11). Set at spawn on a seeded company's members only; absent means an original, whose own
   * roster index founds it. The aspect deal reads it to deal a member from its founder. It plays no
   * part in the melody: a member plays its founder's rhythm because it inherits its founder's
   * density and motif (B16). Never user-edited, never shown, never diffed into a session —
   * regenerated identically from the world seed — and kept when the robot is moved by hand into
   * another company (B15).
   */
  lineage?: RobotLineage;
  /** The gem canvas's top-left in the scene. Written by the work loop on every leg's arrival. */
  position: Vec2;
  melody: MelodyEvent[];
  audioAttributes: AudioAttributes;
  /** Octave range [min, max] this robot plays within. Melody events store concrete octaves within this range. */
  octaveRange: [number, number];
  layer?: 'background' | 'foreground'; // SVG rendering layer (default: foreground)
  /**
   * Overall robot loudness (0–1), edited live via Robot Options' Volume slider. Roadmap Phase 9:
   * drives the robot's own live per-robot bus gain (AudioEngine.reserveVoice's masterVolume
   * parameter / updateRobotMasterVolume) — a continuously-live AudioParam, not baked into any
   * note's own trigger velocity, so a live edit affects an already-sounding note's tail too, not
   * just the next note this robot plays. Per-note velocity has its own small random variance,
   * independent of this field (see AudioEngine.ts's computeNoteVelocitySeeded).
   */
  masterVolume: number;
  /** Stereo position, −1 (left) … 1 (right), written by the Pan slider and by switching Auto off (the
   *  live value at that moment). Ignored by the engine while `panAuto` is true. Spawn default 0.
   *  docs/specs/ROBOT_PAN.md §1.1. */
  pan: number;
  /** True (spawn default): the panner follows the robot's live x (updateAllPanners, ±0.5 field) and
   *  `pan` is ignored. False: `pan` is written to the panner and the tick leaves this robot alone.
   *  Only the panner is affected — the robot keeps moving either way. */
  panAuto: boolean;
  /** Reverb send, 0…1 — how much of this robot's post-Volume signal enters the global Reverb room.
   *  Seeded at spawn; the Reverb slider edits it. 0 = no reverb for this probe.
   *  docs/specs/ROBOT_SENDS.md §1.1. */
  reverbSend: number;
  /** Delay send, 0…1 — as reverbSend, into the Delay room. */
  delaySend: number;
  /** Grit send, 0…1 — how much of this robot's post-Volume signal enters the Colour room (Distortion, Chebyshev and
   *  Bit Crusher in parallel). Seeded at spawn (the band table's `gritSend` row); the Grit slider edits it. 0 = this
   *  probe is never coloured. docs/specs/ROBOT_EFFECT_SENDS.md §1.1. */
  gritSend: number;
  /** Shimmer send, 0…1 — as gritSend, into the Shimmer room (the Frequency Shifter). */
  shimmerSend: number;
  /** Double send, 0…1 — as gritSend, into the Double room (the Chorus). */
  doubleSend: number;
  /** Docking state — see DockingState. Every robot has one from creation. */
  docking: DockingState;
  /**
   * Measure at which an Undocking/Recalled hold ends and the robot lands on
   * Active/Docked. Undefined when docking is Docked or Active (no hold in
   * progress). Set by robotSystems.ts on threshold crossing.
   */
  dockingHoldUntilMeasure?: number;
  /** 0-100. Drains while Active, recharges while Docked. Seeded at spawn. */
  batteryLevel: number;
  /**
   * Divides both the drain and the recharge, so a big battery is a long shift and a long charge
   * (docs/specs/NO_SILENCE_AND_COMPANY_FAMILIES.md §1.3). Drawn once at spawn ('robot.batterySize'),
   * never user-edited, never shown, never diffed into a session — regenerated identically from the
   * world seed. Absent reads as DEFAULT_BATTERY_SIZE, the flat rates.
   */
  batterySize?: number;
  /**
   * The measure this robot next lands Active on: its group's entrance turn, or a staggered bar after it
   * (docs/specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md §1.7). Set while it is home. Live lifecycle state like
   * `docking`: replayed, never saved, linked or shown.
   */
  entersAtMeasure?: number;
  /**
   * The turning measure this robot fades over (spec §1.6); its sound ends on the bar line after. Set while it is out.
   * Absent on an Active robot: it is staying (spec §1.9). Live lifecycle state, as entersAtMeasure.
   */
  exitsAtMeasure?: number;
  /** The tempo the two measures above were last scaled at (spec §1.12). Live lifecycle state, as entersAtMeasure. */
  shiftBpm?: number;
  /**
   * Where entersAtMeasure and exitsAtMeasure aim, unsnapped, after a tempo change (spec §1.12; review 2026-11-21): a
   * change scales the aim and the move is the turn at or after it, so a run of changes snaps once. Absent: the move
   * itself (as drawn). Live lifecycle state, as entersAtMeasure.
   */
  entersAim?: number;
  exitsAim?: number;
  /** Taken with a site by the work loop (chooseNextSite) and kept across sites until none ready
   *  hosts it. Undefined until the first site. Not cleared on the way home — stale while charging,
   *  and heldJobs ignores it there. */
  job?: JobType;
  /** The work loop's visual state (spec §1.2). Set at spawn from `docking` (Docked → 'charging',
   *  Active → 'exiting'), the work loop's from then on. Live only — never replayed. Audibility reads
   *  whether it is `'charging'` (in the station, where the dock's silence begins; isDockMuted); the
   *  docking machine never reads it. */
  activity: RobotActivity;
  /** The station the robot is in, heading to, or last left (spec §1.6). Assigned at locale load. */
  stationId?: string;
  /** The actor id of the work site the robot holds — heading to or working at (spec §1.7). */
  siteId?: string;
  /**
   * Solo/mute/highlight mode set by the Robot Audio editor.
   * Runtime semantics (enforced by AudioEngine):
   * - `none` (Off): no special routing.
   * - `mute` (Mute): scheduled notes for this robot are suppressed.
   * - `solo` (Solo): other robots in the same locale are suppressed.
   * - `highlight` (Highlight): other robots are attenuated by ~50% at mix/scheduling time.
   * Default: 'none'
   */
  audioMode?: 'none' | 'solo' | 'mute' | 'highlight';
  /**
   * Number of melody events (4–12). Maps to `onsetCount` in generateMelodyForRobot().
   * Default: derived from initial melody length at spawn.
   */
  rhythmicDensity?: number;
  /**
   * Motif length in 16th-note subdivisions, with an on/off toggle. `value` is 0-8.
   * `active` is a derived, enforced consequence of `value > 0` — never independently
   * settable. When `active` is false (`value === 0`), onsets scatter freely across the
   * measure and `value` is inert; when true, a `value`-length cell tiles across the
   * measure and truncates at measure end. Default: { active: true, value: 8 }.
   */
  rhythmicMotifLength?: { active: boolean; value: number };
  /**
   * Weighted note-selection toggle, with a 0-8 slice-size `value`. `active` is a
   * derived, enforced consequence of `value > 0` — never independently settable. When
   * `active` is false (`value === 0`), notes are picked unweighted from all 8 indices
   * and `value` is inert; when true, selection is a weighted slice of `value` notes
   * from the pitch array. Default: { active: false, value: 0 }.
   */
  noteVariance?: { active: boolean; value: number };
  /**
   * 0-100. Increasingly locks a tiled motif's repeated cells to the base cell's pitches as it
   * rises (100 = full verbatim repetition). Inert whenever `rhythmicMotifLength.active` is false
   * — no cell concept exists to lock pitches within when tiling is off. Same plain-number shape
   * as `rhythmicDensity` (no `{active, value}` toggle of its own). Default: 0 (today's behavior,
   * unlocked). See docs/specs/archive/PITCH_REPEAT.md.
   */
  pitchRepeat?: number;
  /**
   * 0-100. Scales the per-note velocity variance; 50 = today's fixed variance exactly, 0 = every note
   * at the baseline, 100 = twice the rate and width. Read at trigger time, so it never regenerates the
   * melody. Absent = 50 (DEFAULT_DYNAMICS). docs/specs/ROBOT_PERFORMANCE.md.
   */
  dynamics?: number;
  /**
   * 0-100. Chance per event of a rest (the note ends early and leaves a gap), and how deep it cuts.
   * Stamped onto the melody as `MelodyEvent.rest`. Absent = 0 (DEFAULT_RESTS, no rests).
   */
  rests?: number;
  /**
   * 0-100. Chance per event of an articulation mark, and how many kinds are in play. Stamped onto the
   * melody as `MelodyEvent.mark`. Absent = 0 (DEFAULT_ACCENTS, no marks).
   */
  accents?: number;
  /**
   * The melody journey (docs/specs/MELODY_JOURNEY.md §1.9): how far from home the journey may head, in whole changes,
   * 0 to 16 (JOURNEY_INTENSITY_MAX). 0 = the home melody always. Read by the engine when it plays (robotJourney), so
   * an edit never regenerates the home melody. Absent = 0 (DEFAULT_JOURNEY_MAX_INTENSITY).
   */
  journeyMaxIntensity?: number;
  /**
   * The melody journey (§1.9): whose journey the robot travels: its own, its company's, or the fleet's. On Company
   * with no company it travels on Fleet. Absent = 'own' (DEFAULT_JOURNEY).
   */
  journey?: JourneySetting;
  /**
   * Seeded lane links for all 6 RobotLfoTargetId modulation targets (docs/specs/LFO_BANK.md),
   * generated once at spawn time (src/systems/spawnSystem.ts's generateRobotLfoLinks). `lane: null`
   * means the target isn't linked into the bank at all.
   */
  lfoLinks?: Record<RobotLfoTargetId, LfoLink>;
  /**
   * The Company (Roadmap Phase 10) this robot belongs to, if any. Undefined means Freelance —
   * the implicit default, not a distinct flag. Seeded at spawn (spawnSystem.ts's
   * spawnInitialCompanies) and reassignable afterward via the company Select control in
   * RobotSelectionCard/RobotDisplaySection (localeStore.assignRobotToCompany).
   */
  companyId?: string;
  /**
   * What the deal loaded this robot under (docs/specs/OFF_SCREEN.md assumptions 22 and 24): per aspect family, the
   * aspect whose bands that family's fields were re-derived from — one key per dealt family (Melody, Envelope, Distance
   * and Voice since docs/tasks/OFF_SCREEN_REVISIONS.md Tasks 8 and 10). A family absent means as theme for that family.
   * Written by the deal (aspectDeal.ts: applyAspectDeal at spawn, applyDealToBaselines for the baseline, rederiveLoading
   * when a theme or aspect row changes the live world), read by the company and robot readouts, and the old side of
   * rederiveLoading's comparison. A robot moved between companies keeps what it rolled until a theme or aspect change
   * moves the aspect its new company is dealt (docs/tasks/OFF_SCREEN_FINAL_FIXES.md F20). JSON.
   */
  loadedUnder?: import('../data/bands/aspects').FamilyAspects;
  /**
   * Testing-only override, toggled from the top of Ping Controls: when true, AudioEngine plays
   * a fixed 4-quarter-note downbeat pattern (see src/engine/clickTrack.ts) instead of this
   * robot's real melody, to make tempo/BPM changes easy to track by ear. `melody` itself is left
   * untouched — turning this back off restores exact playback of the real, generated melody.
   * Default: false/undefined.
   */
  clickTrackActive?: boolean;
}
