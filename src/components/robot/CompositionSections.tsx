import { memo, useCallback } from 'react';
import { SliderLinear } from '@/components/ui/controls/SliderLinear';
import { Toggle } from '@/components/ui/controls/Toggle';
import { DirectionalPanel } from '@/components/ui/controls/DirectionalPanel';
import { RadioButton } from '@/components/ui/controls/RadioButton';
import {
  JOURNEY_MAX_INTENSITY_SCHEMA,
  JOURNEY_SCHEMA,
  CLICK_TRACK_SCHEMA,
  DENSITY_SCHEMA,
  MOTIF_LENGTH_SCHEMA,
  PITCH_REPEAT_SCHEMA,
  OCTAVE_RANGE_MIN_SCHEMA,
  OCTAVE_RANGE_MAX_SCHEMA,
  NOTE_VARIANCE_SCHEMA,
  RESTS_SCHEMA,
  ACCENTS_SCHEMA,
} from '@/data/robotOptionsConfig';
import { DEV_TUNING } from '@/constants';
import type { DirectionalPanelSchema } from '@/types/controls';
import type { JourneySetting } from '@/types/Robot';

import { CONTENT } from '@/content';
import '@/components/ui/controls/HeldOffNote.css';

export interface PingControlsValue {
  rhythmicDensity: number;
  /**
   * 0-8, min extended down to 0 (docs/specs/archive/STEPPER_TO_SLIDER.md) — 0 is the off state
   * (equivalent to the old rhythmicMotifLength.active === false), reproduced exactly in
   * melodyGenerator.ts. The slider itself is never disabled purely because its value is 0 —
   * there's no separate toggle left to turn it back on, so dragging it back above 0 is the
   * only way. {active, value} reconstruction happens only in robotOptionsActions.ts.
   */
  rhythmicMotifLength: number;
  /** Same off-via-0 shape as rhythmicMotifLength above. */
  noteVariance: number;
  /**
   * 0-100. Increasingly locks a tiled motif's repeated cells to the base cell's pitches. Only
   * meaningful while `rhythmicMotifLength` is nonzero — the slider is disabled whenever it's 0,
   * in addition to the usual `generationDisabled` gate.
   */
  pitchRepeat: number;
  /** 0-100. Chance per event of a rest, and how deep it cuts (docs/specs/ROBOT_PERFORMANCE.md). Baked into the melody. */
  rests: number;
  /** 0-100. Chance per event of an articulation mark, and how many kinds are in play. Baked into the melody. */
  accents: number;
  octaveRange: [number, number];
  /**
   * Testing-only: whether the robot's (or, in company mode, every broadcast member's) real
   * melody is currently overridden by the fixed click-track pattern (see
   * src/engine/clickTrack.ts). This one *is* company-scoped — broadcasting
   * it turns the click track on/off for every member at once, e.g. to check tempo consistency
   * across a whole company. The toggle itself only renders behind `DEV_TUNING` (see below) — a
   * production build can never set this true.
   */
  clickTrackActive: boolean;
  /**
   * The melody journey (docs/specs/MELODY_JOURNEY.md §1.9, §1.10): max intensity, the bound on the journey in whole
   * changes from home (0-16), and whose journey it travels. Read by the engine when it plays, so neither regenerates
   * the melody. Each caller resolves an absent field to DEFAULT_JOURNEY_MAX_INTENSITY and DEFAULT_JOURNEY.
   */
  journeyMaxIntensity: number;
  journey: JourneySetting;
}

// ========================================
// COMPOSITION (docs/specs/CONTENT_LAYOUT.md §1.3): two one-box halves, Rhythm & Melody and Details
// ========================================
// Panel schemas hoisted to module scope, same "schema is always a stable reference" convention
// EnvelopeSections.tsx's own TOP_ROW_SCHEMA/BOTTOM_ROW_SCHEMA already establish. A top-level panel is the box; its
// 'responsive' rows sit side by side on desktop and stack below it.
const RHYTHM_MELODY_P1_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.rhythmMelody.p1', type: 'directionalPanel', orientation: 'column' };
const RHYTHM_MELODY_P1_R1_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.rhythmMelody.p1.r1', type: 'directionalPanel', orientation: 'responsive' };
const RHYTHM_MELODY_P1_R2_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.rhythmMelody.p1.r2', type: 'directionalPanel', orientation: 'responsive' };
const RHYTHM_MELODY_P1_R3_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.rhythmMelody.p1.r3', type: 'directionalPanel', orientation: 'responsive' };
const DETAILS_P1_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.details.p1', type: 'directionalPanel', orientation: 'column' };
const DETAILS_P1_R1_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.details.p1.r1', type: 'directionalPanel', orientation: 'responsive' };
const DETAILS_P1_R2_SCHEMA: DirectionalPanelSchema = { id: 'robotOptions.details.p1.r2', type: 'directionalPanel', orientation: 'responsive' };

/** Every Composition prop, both halves' together; each half picks its own (docs/specs/CONTENT_LAYOUT.md §1.3). */
interface CompositionProps {
  value: Pick<PingControlsValue, 'rhythmicDensity' | 'rhythmicMotifLength' | 'pitchRepeat' | 'noteVariance' | 'octaveRange' | 'rests' | 'accents' | 'clickTrackActive'>;
  /** The dev-only Click Track toggle renders only when this is given (the robot screen, and the company and All
   *  Probes screens' broadcast, docs/tasks/ONE_MUSIC_CLOCK.md Task 10b) and DEV_TUNING is on. */
  onClickTrackActiveChange?: (active: boolean) => void;
  onDensityChange: (value: number) => void;
  onMotifLengthChange: (value: number) => void;
  onPitchRepeatChange: (value: number) => void;
  onOctaveMinChange: (value: number) => void;
  onOctaveMaxChange: (value: number) => void;
  onNoteVarianceChange: (value: number) => void;
  onRestsChange: (value: number) => void;
  onAccentsChange: (value: number) => void;
  /** The melody journey's row: Max Intensity beside Journey (docs/specs/MELODY_JOURNEY.md §1.10, C1). */
  onJourneyMaxIntensityChange: (value: number) => void;
  onJourneyChange: (value: JourneySetting) => void;
  disabled?: boolean;
  /** The robot sings a chair (docs/specs/COMPANY_MELODY.md §1.9): its own melody is not heard, so the controls that
   *  shape it are dimmed, values kept, and one note above the box says why. The octaves and the dev Click Track stay
   *  live. Only the robot screen passes it; the company and All Probes screens broadcast to the lead too. */
  chair?: boolean;
}

/** The chair's one line above a section's box (docs/specs/COMPANY_MELODY.md §1.9), in the held-off note's look. */
function ChairNote() {
  return (
    <p className="held-off-note" role="note">
      {CONTENT['probe.composition.syncing'].human}
    </p>
  );
}

type RhythmMelodyProps = Pick<
  CompositionProps,
  | 'onClickTrackActiveChange' | 'onDensityChange' | 'onMotifLengthChange' | 'onPitchRepeatChange' | 'onNoteVarianceChange'
  | 'onJourneyMaxIntensityChange' | 'onJourneyChange' | 'disabled' | 'chair'
> & {
  value: Pick<PingControlsValue, 'rhythmicDensity' | 'rhythmicMotifLength' | 'pitchRepeat' | 'noteVariance' | 'clickTrackActive' | 'journeyMaxIntensity' | 'journey'>;
};

/**
 * Composition > Rhythm & Melody (docs/specs/CONTENT_LAYOUT.md §1.3): one box, Note Density beside Phrase Length, then
 * Pitch Repeat Chance beside Note Variance, then Max Intensity beside Journey (docs/specs/MELODY_JOURNEY.md §1.10), then
 * the dev-only Click Track as its last row when the caller passes
 * `onClickTrackActiveChange` (the robot, company and All Probes screens; docs/tasks/ONE_MUSIC_CLOCK.md Tasks 10a and 10b,
 * so the downbeat can be heard). The sliders stay live while it plays: the engine registers the click pattern in place
 * of any melody while the flag is on (`AudioEngine.registerRobotMelody`), so an edit changes the stored melody heard
 * once it is off.
 */
export const CompositionRhythmMelodySection = memo(function CompositionRhythmMelodySection({
  value, onClickTrackActiveChange, onDensityChange, onMotifLengthChange, onPitchRepeatChange, onNoteVarianceChange,
  onJourneyMaxIntensityChange, onJourneyChange, disabled, chair,
}: RhythmMelodyProps) {
  // A chair's own melody is not heard, so the six controls that shape it dim with the section's own `disabled`; the
  // Click Track reads `disabled` alone, since it overrides the seat (docs/specs/COMPANY_MELODY.md §1.9, A13).
  const melodyDisabled = disabled || chair;
  // Pitch Repeat still needs a tiled motif to lock cells within — no cell concept exists when
  // Motif Length is off (docs/specs/archive/PITCH_REPEAT.md) — unrelated to the removed Click Track gate.
  const pitchRepeatDisabled = melodyDisabled || value.rhythmicMotifLength === 0;
  // Journey does nothing while Max Intensity is 0: dimmed, its value kept (§1.10).
  const journeyDisabled = melodyDisabled || value.journeyMaxIntensity === 0;
  // RadioButton hands back a string; JOURNEY_SCHEMA's options are the three settings. Memoised so an edit to another
  // field does not hand the memoised radio a new onChange (LevelsSections' Audio Setting, the same way).
  const handleJourneyChange = useCallback((v: string) => onJourneyChange(v as JourneySetting), [onJourneyChange]);
  return (
    <>
      {chair && <ChairNote />}
      <DirectionalPanel schema={RHYTHM_MELODY_P1_SCHEMA}>
        <DirectionalPanel schema={RHYTHM_MELODY_P1_R1_SCHEMA}>
          <SliderLinear schema={DENSITY_SCHEMA} value={value.rhythmicDensity} onChange={onDensityChange} disabled={melodyDisabled} />
          <SliderLinear schema={MOTIF_LENGTH_SCHEMA} value={value.rhythmicMotifLength} onChange={onMotifLengthChange} disabled={melodyDisabled} />
        </DirectionalPanel>
        <DirectionalPanel schema={RHYTHM_MELODY_P1_R2_SCHEMA}>
          <SliderLinear schema={PITCH_REPEAT_SCHEMA} value={value.pitchRepeat} onChange={onPitchRepeatChange} disabled={pitchRepeatDisabled} />
          {/* The wrapper held the retired "Pitches" scroll anchor (docs/tasks/LAYOUT_REWORK.md Task 18);
              kept so the row lays out exactly as it did. */}
          <div>
            <SliderLinear schema={NOTE_VARIANCE_SCHEMA} value={value.noteVariance} onChange={onNoteVarianceChange} disabled={melodyDisabled} />
          </div>
        </DirectionalPanel>
        <DirectionalPanel schema={RHYTHM_MELODY_P1_R3_SCHEMA}>
          <SliderLinear
            schema={JOURNEY_MAX_INTENSITY_SCHEMA}
            value={value.journeyMaxIntensity}
            onChange={onJourneyMaxIntensityChange}
            disabled={melodyDisabled}
          />
          <RadioButton
            schema={JOURNEY_SCHEMA}
            value={value.journey}
            onChange={handleJourneyChange}
            disabled={journeyDisabled}
          />
        </DirectionalPanel>
        {DEV_TUNING && onClickTrackActiveChange && (
          <Toggle schema={CLICK_TRACK_SCHEMA} value={value.clickTrackActive} onChange={onClickTrackActiveChange} disabled={disabled}>
            {CONTENT['probe.composition.clickTrack'].human}
          </Toggle>
        )}
      </DirectionalPanel>
    </>
  );
});

type DetailsProps = Pick<
  CompositionProps,
  'onRestsChange' | 'onAccentsChange' | 'onOctaveMinChange' | 'onOctaveMaxChange' | 'disabled' | 'chair'
> & { value: Pick<PingControlsValue, 'rests' | 'accents' | 'octaveRange'> };

/**
 * Composition > Details (docs/specs/CONTENT_LAYOUT.md §1.3): one box, Rests beside Accents (docs/specs/ROBOT_PERFORMANCE.md
 * §1.6; a plain row now, the Articulation panel and its heading gone), then Octave Min beside Octave Max. Neither Rests
 * nor Accents needs a tiled motif, so unlike Pitch Repeat they are gated by `disabled` and `chair` alone. A chair
 * (docs/specs/COMPANY_MELODY.md §1.9, A19) dims Rests and Accents, baked into the melody nobody hears, and keeps the
 * octaves live: a chair sings in its own range.
 */
export const CompositionDetailsSection = memo(function CompositionDetailsSection({
  value, onRestsChange, onAccentsChange, onOctaveMinChange, onOctaveMaxChange, disabled, chair,
}: DetailsProps) {
  const [octMin, octMax] = value.octaveRange;
  const melodyDisabled = disabled || chair;
  return (
    <>
      {chair && <ChairNote />}
      <DirectionalPanel schema={DETAILS_P1_SCHEMA}>
        <DirectionalPanel schema={DETAILS_P1_R1_SCHEMA}>
          <SliderLinear schema={RESTS_SCHEMA} value={value.rests} onChange={onRestsChange} disabled={melodyDisabled} />
          <SliderLinear schema={ACCENTS_SCHEMA} value={value.accents} onChange={onAccentsChange} disabled={melodyDisabled} />
        </DirectionalPanel>
        <DirectionalPanel schema={DETAILS_P1_R2_SCHEMA}>
          <SliderLinear schema={OCTAVE_RANGE_MIN_SCHEMA} value={octMin} onChange={onOctaveMinChange} disabled={disabled} />
          <SliderLinear schema={OCTAVE_RANGE_MAX_SCHEMA} value={octMax} onChange={onOctaveMaxChange} disabled={disabled} />
        </DirectionalPanel>
      </DirectionalPanel>
    </>
  );
});
