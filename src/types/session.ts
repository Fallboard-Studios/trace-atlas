/**
 * Session Storage (Roadmap Phase 20, docs/specs/SESSION_STORAGE.md) — local save/load payload
 * shapes. A saved session is a diff on top of a freshly regenerated world, never a full snapshot:
 * see docs/specs/SESSION_STORAGE.md §1.2 for exactly which fields are (and are not) persisted.
 */
import type { ADSREnvelope, JourneySetting, RobotFilterType } from './Robot';
import type { OscillatorLayer } from './layeredAudio';
import type { Company } from './Company';
import type { GlobalAudioSettings } from './globalAudio';
import type { RobotLfoTargetId, GlobalLfoTargetId, LfoLaneId, LfoLink, BankLfoSettings } from './lfo';
import type { ThemeId } from '../data/bands/themes';
import type { FamilyPicks } from '../data/bands/aspects';

/**
 * Only the audio-relevant fields a robot's Robot Options can override — never job assignment,
 * docking state, battery level, audioMode, or masterVolume (explicitly excluded, spec §1.2/§7).
 * Every field optional: an untouched field is simply absent, not present-with-a-default value.
 */
export interface RobotAudioOverrideDiff {
  adsr?: ADSREnvelope;
  layers?: OscillatorLayer[];
  /** AudioAttributes.filterFreq — the robot's bus filter cutoff (Hz): seeded, and the Cutoff slider's
   *  value once edited. "Transducer Pressure" is the Volume slider's lore label, not this field's. */
  filterFreq?: number;
  /** AudioAttributes.portamento — glide seconds. A recorded 0 is a real value (the seeded glide switched off). */
  portamento?: number;
  /** AudioAttributes.filterQ — bus filter resonance. */
  filterQ?: number;
  /** AudioAttributes.filterType — bus filter type. */
  filterType?: RobotFilterType;
  rhythmicDensity?: number;
  rhythmicMotifLength?: { active: boolean; value: number };
  noteVariance?: { active: boolean; value: number };
  pitchRepeat?: number;
  /** As Robot.journeyMaxIntensity and Robot.journey (docs/specs/MELODY_JOURNEY.md §1.9): diffed against the seeded
   *  baseline like pitchRepeat. A 0 is a real value (the robot set to its home melody). */
  journeyMaxIntensity?: number;
  journey?: JourneySetting;
  /** As Robot.dynamics / rests / accents (docs/specs/ROBOT_PERFORMANCE.md §1.7), 0-100 integers. */
  dynamics?: number;
  rests?: number;
  accents?: number;
  octaveRange?: [number, number];
  /** Present ⇒ Auto off at this value (−1…1). Absent ⇒ Auto, the default. There is no panAuto key:
   *  "Auto on" is the baseline for every robot, so it is the absence of this field
   *  (docs/specs/ROBOT_PAN.md assumption 3). Unlike masterVolume, a manual pan is a composition choice. */
  pan?: number;
  /** Stored 0…1, as Robot.reverbSend / delaySend, at two decimals (the slider's step). Present only when it differs from
   *  the seeded send; a session saved mid-swell stores the swell's base, not the interpolated value
   *  (docs/specs/ROBOT_SENDS.md §1.8). */
  reverbSend?: number;
  delaySend?: number;
  /** As reverbSend, for Robot.gritSend / shimmerSend / doubleSend (docs/specs/ROBOT_EFFECT_SENDS.md §1.7). */
  gritSend?: number;
  shimmerSend?: number;
  doubleSend?: number;
  name?: string;
  /** Only the targets whose link differs from the spawn seed baseline (LFO Bank, docs/tasks/
   *  LFO_BANK.md Task 18) — an untouched target has no key here, same "absent means untouched"
   *  contract every other field on this interface already follows. */
  lfoLinks?: Partial<Record<RobotLfoTargetId, LfoLink>>;
}

/** A spawn-generated company's diff — membership and/or a rename. User-created companies (no
 *  seed to regenerate from) are never represented this way; see SessionPayload.userCreatedCompanies. */
export interface CompanyDiff {
  name?: string;
  robotIds?: string[];
}

/** Payload schema version, independent of sessionStorageEngine.ts's own storage-key version
 *  (which only versions the local blob). This field travels WITH the payload — the only version
 *  marker still present once a payload is exported/imported outside this browser (roadmap Phase
 *  21, which depends on this phase). Unused by this phase's own code; it exists purely so a
 *  future importer can distinguish payload shapes, which isn't retrofittable after sessions
 *  already exist without it. Version 3 (docs/specs/OFF_SCREEN.md assumption 10) carries the loading identity. */
export type SessionPayloadVersion = 1 | 2 | 3;

export interface SessionPayload {
  version: SessionPayloadVersion;
  /** This codebase has no literal "seed" field. Locale/robot generation keys off {x, y} alone
   *  (noiseMaps.ts's getLocaleNoiseMap); Audio Rig/global-LFO generation keys off the
   *  Attenuation Style's NAME alone (deriveAttenuationStyleSeed) — its id is a random bookkeeping
   *  value, never a seed input. Maps directly onto worldTransition.ts's existing
   *  retransmitWorld({ attenuationStyleName, coordinates }) entry point. */
  attenuationStyleName: string;
  coordinates: { x: number; y: number };
  /** The loading identity (docs/specs/OFF_SCREEN.md assumption 10, version 3): the theme every band resolved under, and
   *  per family the picks the deal seated, each list in canonical option order. Absent - every version 1 and 2 payload -
   *  reads as 'classic' and {} (decode leniency, not a compatibility promise), and so does an unknown id or a malformed
   *  list (loadingOf, src/data/bands/loadingIdentity.ts). buildSessionPayload and fillWorldFromSeed always write both. */
  theme?: ThemeId;
  aspects?: FamilyPicks;
  globalAudio: GlobalAudioSettings;
  /** The LFO Bank's 4 lanes and the 7 global-chain links (docs/tasks/LFO_BANK.md Task 18) —
   *  always whole in a payload, as globalAudio is. The world link carries only the lanes and links
   *  that differ from the seed's and fills the rest back in before a payload exists
   *  (seedBaseline.ts, docs/specs/SHORT_WORLD_LINK.md assumptions 4 and 6). Optional only so a payload
   *  saved before this field existed (version 1) still decodes — applySessionPayload leaves the
   *  freshly-seeded value untouched when absent, same convention as the pacing fields below. */
  lfoBank?: Record<LfoLaneId, BankLfoSettings>;
  globalLfoLinks?: Record<GlobalLfoTargetId, LfoLink>;
  /** Pacing section fields — audioStore state, not part of GlobalAudioSettings. Freely
   *  user-editable and (bpm aside) carried forward across Attenuation Style switches, so they
   *  can't be re-derived from attenuationStyleName/coordinates alone and must be captured
   *  explicitly. Optional so an older payload (pre this field) still decodes: applySessionPayload
   *  leaves whatever retransmitWorld/regenerateGlobalAudioFromSeed already produced untouched
   *  when a field is absent, rather than defaulting to 0. */
  bpm?: number;
  swellFrequency?: number;
  swellDuration?: number;
  /** audioStore.humanize, ms (docs/specs/ROBOT_PERFORMANCE.md §1.7). Absent = the seeded value. */
  humanize?: number;
  /** audioStore.tuneAmount, the world tune's dial in whole percent (docs/specs/WORLD_MELODY.md §1.15). Written into
   *  every save. Absent, or not a finite number (a payload is untrusted where it is applied) = the dial as the world
   *  change left it: the draw of the world's name. */
  tuneAmount?: number;
  pingVarianceAutomation?: number;
  /** Keyed by robot id. An untouched robot has no entry (not an entry equal to {}). */
  robotOverrides: Record<string, RobotAudioOverrideDiff>;
  /** Keyed by the company's deterministic spawn-generated id. */
  companyDiffs: Record<string, CompanyDiff>;
  /** User-created companies (crypto.randomUUID() ids) persist as full objects — no seed to
   *  regenerate them from, per docs/SESSION_STORAGE.md's original treatment. */
  userCreatedCompanies: Company[];
}

export interface SessionEntry {
  /** The storage key for a named session — saving under an existing name overwrites this entry. */
  name: string;
  savedAt: number;
  payload: SessionPayload;
}
