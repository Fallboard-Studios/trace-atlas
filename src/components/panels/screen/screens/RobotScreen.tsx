import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { useShell } from '../useShell';
import { useRobotMeta, type RobotMetaField } from './useRobotMeta';
import { ModeLight } from './ModeLight';
import { RobotBody } from '@/components/robot/RobotBody';
import { getRobotGem } from '@/components/robot/gem/polygon';
import { gemMotionViewBox } from '@/components/robot/gem/orbiterMotion';
import { NoteCloudLayer } from '@/components/robot/notes/NoteCloudLayers';
import { LevelsMixSection, LevelsSendsSection, type AudioSettingValue } from '@/components/robot/LevelsSections';
import { useHeldOffSends } from '@/components/robot/useHeldOffSends';
import { useIsChair } from '@/hooks/useIsChair';
import { CompositionDetailsSection, CompositionRhythmMelodySection, type PingControlsValue } from '@/components/robot/CompositionSections';
import { EnvelopeCharacterSection, EnvelopeContourSection } from '@/components/robot/EnvelopeSections';
import { SignatureArrayLayer, type SignatureArrayValue } from '@/components/robot/SignatureArrayDrawer';
import { BusFilterDrawer, type BusFilterPatch, type BusFilterValue } from '@/components/robot/BusFilterDrawer';
import { DualLabel } from '@/components/ui/controls/DualLabel';
import { IntroPanel } from '@/components/ui/controls/IntroPanel';
import { RadioButton } from '@/components/ui/controls/RadioButton';
import { SectionTabs, type SectionTabItem } from '@/components/ui/controls/SectionTabs';
import { SliderLinear } from '@/components/ui/controls/SliderLinear';
import { useUIStore, type RobotSection, type RobotSubsection } from '@/stores/uiStore';
import { useLocaleStore } from '@/stores/localeStore';
import { useAudioStore } from '@/stores/audioStore';
import { useRobotPanReadoutStore } from '@/stores/robotPanReadoutStore';
import { useActiveLocaleId } from '@/utils/localeHelpers';
import { isNoteCloudEnabled } from '@/utils/debugParams';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import { getRobotColorStyle, getTraitColorStyle } from '@/utils/traitColors';
import { DEFAULT_RHYTHMIC_MOTIF_LENGTH, DEFAULT_NOTE_VARIANCE, DEFAULT_DYNAMICS, DEFAULT_RESTS, DEFAULT_ACCENTS } from '@/engine/melodyGenerator';
import { SIGNATURE_ARRAY_CONFIG, BUS_FILTER_LFO_TARGET, type SignatureArrayParamSchema } from '@/data/robotOptionsConfig';
import { DEFAULT_LFO_LINK } from '@/data/lfoConfig';
import { DEFAULT_JOURNEY_MAX_INTENSITY, DEFAULT_JOURNEY } from '@/constants';
import { resolveBusFilterCutoff, resolveBusFilterQ, resolveBusFilterType } from '@/engine/audioEngine/busFilter';
import {
  ROBOT_SECTIONS_CONFIG, SOURCE_OSCILLATOR_SUBSECTIONS,
  activeRobotSection, activeRobotSubsection,
  type RobotOptionsTrait,
} from '@/data/robotSubsectionConfig';
import {
  ROBOT_SELECTION_ROW_SCHEMAS, BATTERY_READOUT_SCHEMA, BATTERY_READOUT_BOX_SIZE, BATTERY_READOUT_GAP_SIZE,
} from '@/data/robotSelectionConfig';
import { FREELANCE_VALUE, buildCompanyAssignmentSchema } from '@/data/companyConfig';
import {
  applyDensity, applyMotifLength, applyNoteVariance, applyPitchRepeat, applyOctaveMin, applyOctaveMax,
  applyAdsr, applyPortamento, applyBusFilter, applyLayersContinuous, applyLayersStructural, applyLayerLfoLink,
  applyAudioMode, applyVolume, applyPan, applyPanAuto, applySend, applyDynamics, applyRests, applyAccents,
  applyClickTrackActive, applyJourneyMaxIntensity, applyJourney,
} from '@/systems/robotOptionsActions';
import { cancelSwellForRobotAttribute, isRobotAttributeSwelling } from '@/systems/audioSwells';
import { useAdsrSwellingFlags, useLayerSwellingFlags, useSendSwellingFlags } from '@/components/robot/useSwellingFlags';
import type { RobotSendField } from '@/data/robotSends';
import { describeLoadedUnder } from '@/utils/loadingNames';
import { CONTENT, fill, introProps, labels } from '@/content';
import type { DualLabelSchema, LfoLinkValue } from '@/types/controls';
import type { SwellRobotAttributeId } from '@/types/audioSwell';
import type { RobotLfoTargetId } from '@/types/lfo';
import type { Company } from '@/types/Company';
import type { Robot, ADSREnvelope, WaveformType, JourneySetting } from '@/types/Robot';
import './RobotScreen.css';

// Record<RobotOptionsTrait, ...>, not a switch with a default: a new section in ROBOT_SECTIONS_CONFIG
// with a trait missing here fails build:types instead of rendering an unstyled panel.
const TRAIT_STYLES: Record<RobotOptionsTrait, CSSProperties> = {
  output: getTraitColorStyle('output'),
  composition: getTraitColorStyle('composition'),
  timeSpace: getTraitColorStyle('timeSpace'),
  spectral: getTraitColorStyle('spectral'),
};

const NO_COMPANIES: Company[] = [];
const NO_CHANGE = () => {};

// Module-level, so each is one stable function (SectionTabs is React.memo'd). A section pick clears the
// sub-tab, which belonged to the old section: Source / Accent → Envelope → Source opens Core again.
const setSection = (section: RobotSection) => {
  const s = useUIStore.getState();
  s.setSelectedSection(section);
  s.setSelectedSubsection(null);
};
const setSubsection = (sub: RobotSubsection) => useUIStore.getState().setSelectedSubsection(sub);

/**
 * The robot screen (docs/specs/LAYOUT_REWORK.md §1.4; docs/tasks/LAYOUT_REWORK.md Task 16), from
 * RobotOptionsTab and RobotDisplaySection: on the desk shell a fixed avatar column (the gem in the avatar
 * render context, the name, the read-only meta as wells in two columns, the battery and the company
 * radio) beside the controls; on the phone shell the column's small band, sticky above the controls.
 * The controls are SectionTabs over ROBOT_SECTIONS_CONFIG, each section with its sub-tab row
 * (docs/specs/CONTENT_LAYOUT.md §1.3); one section and one sub-tab are in the DOM at a time. The open tab is `selectedSection` /
 * `selectedSubsection`, resolved by robotSubsectionConfig's helpers (Source, Core Oscillator, when
 * none is stored), which the breadcrumb reads too.
 */
export function RobotScreen() {
  const selectedRobotId = useUIStore((s) => s.selectedRobotId);
  const localeId = useActiveLocaleId();
  // The robot's own object, so another robot's battery tick does not re-render this screen.
  const robot = useLocaleStore((s) => (selectedRobotId ? s.locales[localeId]?.robots?.find((r) => r.id === selectedRobotId) : undefined));

  // ProbesContent only routes here with a robot selected; this stays as a defensive fallback.
  if (!selectedRobotId) return <div className="robot-screen__empty">{CONTENT['probe.selectPrompt'].human}</div>;
  if (!robot) return <div className="robot-screen__empty">{CONTENT['probe.notFound'].human}</div>;
  return <RobotScreenPanel robot={robot} localeId={localeId} />;
}

interface RobotPanelProps {
  robot: Robot;
  localeId: string;
}

function RobotScreenPanel({ robot, localeId }: RobotPanelProps) {
  const shell = useShell();
  const robotColorStyle = useMemo(() => getRobotColorStyle(robot.identityColor), [robot.identityColor]);
  const renderSubsection = useRobotSubsectionRenderer(robot, localeId);
  return (
    <div className={`robot-screen robot-screen--${shell}`} style={robotColorStyle}>
      {shell === 'desk' ? <RobotAvatarColumn robot={robot} localeId={localeId} /> : <RobotAvatarBand robot={robot} localeId={localeId} />}
      <div className="robot-screen__controls">
        <RobotSectionTabs label={robot.name || robot.id} renderSubsection={renderSubsection} />
      </div>
    </div>
  );
}

// ========================================
// THE TABS
// ========================================

const fullTraitStyle = (trait: RobotOptionsTrait): CSSProperties => TRAIT_STYLES[trait];

interface RobotSectionTabsProps {
  /** The section row's accessible name: the robot's (the company's, on the company screen). */
  label: string;
  renderSubsection: (subsectionId: RobotSubsection) => ReactNode;
  /** A panel's trait colours. The robot screen's are the full-saturation pair; the company screen passes
   *  a function that mutes them while it has nothing to edit. Keep it stable (memoize), or the tabs rebuild. */
  traitStyle?: (trait: RobotOptionsTrait) => CSSProperties;
}

/** The section row, and each section's sub-tab row nested in its panel (docs/specs/CONTENT_LAYOUT.md §1.3). Each
 *  section's panel sits in its trait, the colour its accordion gave it, and opens with the section's intro as an
 *  expander (Crawford, 2026-10-10) — above the sub-tabs, so it stays while the sub-tab changes. Shared with the
 *  company screen, which hands its own accessible name, renderer and trait colours. */
export function RobotSectionTabs({ label, renderSubsection, traitStyle = fullTraitStyle }: RobotSectionTabsProps) {
  const storedSection = useUIStore((s) => s.selectedSection);
  const storedSubsection = useUIStore((s) => s.selectedSubsection);

  const items = useMemo<readonly SectionTabItem<RobotSection>[]>(() => ROBOT_SECTIONS_CONFIG.map((entry) => {
    const open = activeRobotSubsection(entry.id, storedSubsection);
    const subItems: readonly SectionTabItem<RobotSubsection>[] = entry.subsections.map((sub) => ({
      id: sub.id,
      content: sub.content,
      trait: entry.trait,
      render: () => renderSubsection(sub.id),
    }));
    return {
      id: entry.id,
      content: entry.content,
      trait: entry.trait,
      render: () => (
        <div className="robot-screen__section" style={traitStyle(entry.trait)}>
          <IntroPanel
            {...introProps(entry.content)}
            name={labels(entry.content).humanLabel}
            trait={entry.trait}
            collapsible
          />
          <SectionTabs
            variant="sub"
            label={labels(entry.content).humanLabel}
            items={subItems}
            value={open}
            onValueChange={setSubsection}
          />
        </div>
      ),
    };
  }), [renderSubsection, storedSubsection, traitStyle]);

  return <SectionTabs label={label} items={items} value={activeRobotSection(storedSection)} onValueChange={setSection} />;
}

/**
 * Levels > Mix with the Pan slider's live readout (docs/specs/ROBOT_PAN.md §1.4). The readout
 * subscription lives in this memoised child, not in useRobotSubsectionRenderer: that hook runs in
 * RobotScreenPanel, so subscribing there would re-render the whole screen (avatar column, tabs) on every
 * readout write. Here a write re-renders only this wrapper and, through it, the one half. The selector
 * returns undefined for a manual robot, so a manual robot's Mix never re-renders on anyone's tick.
 */
const RobotLevelsMixSection = memo(function RobotLevelsMixSection({
  robotId, ...props
}: ComponentProps<typeof LevelsMixSection> & { robotId: string }) {
  const livePan = useRobotPanReadoutStore((s) => (props.value.panAuto ? s.pan[robotId] : undefined));
  return <LevelsMixSection {...props} livePan={livePan} />;
});

/** Levels > Sends with the sends the Audio Load dial holds dark (useHeldOffSends), subscribed here so a hold-off
 *  change re-renders this half alone. */
const RobotLevelsSendsSection = memo(function RobotLevelsSendsSection(props: ComponentProps<typeof LevelsSendsSection>) {
  const heldOffSends = useHeldOffSends();
  return <LevelsSendsSection {...props} heldOffSends={heldOffSends} />;
});

/**
 * Each panel's value and handlers, moved from RobotOptionsTab: `value`s derived from `robot`, each
 * callback wired to its robotOptionsActions function, each memoized on the field it reads so the
 * React.memo'd section components bail on an unrelated robot change (a battery tick). The company
 * screen's call site, CompanyOptionsSection, wires the same components to a company's snapshot.
 */
function useRobotSubsectionRenderer(robot: Robot, localeId: string) {
  const latestRobot = useRef(robot);
  useEffect(() => {
    latestRobot.current = robot;
  });

  // Audio Swells: per-field swelling flags for each slider's own `swelling` prop (useEasedControlValue),
  // so a swell's already-smooth ramp is not eased a second time. isRobotAttributeSwelling reads
  // audioSwells.ts's module-scope Map, which React does not track: each memo's deps are the robot field
  // a swell tick writes, so it recomputes at that moment even though the body never reads them.
  const volumeSwelling = isRobotAttributeSwelling(robot.id, 'volume');
  // The five sends, read every render like Volume and kept as one object while no answer changes (useSwellingFlags).
  const sendSwelling = useSendSwellingFlags(robot.id);
  // Absent means no glide, today's sound (docs/specs/ROBOT_ARTICULATION.md assumption 1). A number, so the memo deps compare by value.
  const portamento = robot.audioAttributes.portamento ?? 0;
  const adsrSwelling = useAdsrSwellingFlags(robot.id, robot.audioAttributes.adsr);
  const layer0Swelling = useLayerSwellingFlags(robot.id, 0, robot.audioAttributes.layers?.[0]);
  const layer1Swelling = useLayerSwellingFlags(robot.id, 1, robot.audioAttributes.layers?.[1]);
  const layer2Swelling = useLayerSwellingFlags(robot.id, 2, robot.audioAttributes.layers?.[2]);
  // A chair's composition controls dim with a note (docs/specs/COMPANY_MELODY.md §1.9). Read here, not in the sections:
  // the company and All Probes screens broadcast to the lead too, so they pass no chair.
  const chair = useIsChair(robot.id);

  const audioSettingValue: AudioSettingValue = useMemo(() => ({
    audioMode: robot.audioMode ?? 'none',
    masterVolume: robot.masterVolume,
    pan: robot.pan,
    panAuto: robot.panAuto,
    reverbSend: robot.reverbSend,
    delaySend: robot.delaySend,
    gritSend: robot.gritSend,
    shimmerSend: robot.shimmerSend,
    doubleSend: robot.doubleSend,
    dynamics: robot.dynamics ?? DEFAULT_DYNAMICS,
  }), [
    robot.audioMode, robot.masterVolume, robot.pan, robot.panAuto, robot.reverbSend, robot.delaySend,
    robot.gritSend, robot.shimmerSend, robot.doubleSend, robot.dynamics,
  ]);

  const pingControlsValue: PingControlsValue = useMemo(() => ({
    rhythmicDensity: robot.rhythmicDensity ?? 50,
    rhythmicMotifLength: robot.rhythmicMotifLength?.value ?? DEFAULT_RHYTHMIC_MOTIF_LENGTH.value,
    noteVariance: robot.noteVariance?.value ?? DEFAULT_NOTE_VARIANCE.value,
    pitchRepeat: robot.pitchRepeat ?? 0,
    rests: robot.rests ?? DEFAULT_RESTS,
    accents: robot.accents ?? DEFAULT_ACCENTS,
    octaveRange: robot.octaveRange,
    clickTrackActive: robot.clickTrackActive ?? false,
    journeyMaxIntensity: robot.journeyMaxIntensity ?? DEFAULT_JOURNEY_MAX_INTENSITY,
    journey: robot.journey ?? DEFAULT_JOURNEY,
  }), [
    robot.rhythmicDensity, robot.rhythmicMotifLength, robot.noteVariance, robot.pitchRepeat, robot.rests, robot.accents,
    robot.octaveRange, robot.clickTrackActive, robot.journeyMaxIntensity, robot.journey,
  ]);

  const signatureArrayValue: SignatureArrayValue = useMemo(() => ({
    layers: robot.audioAttributes.layers ?? [],
    lfoLinks: robot.lfoLinks,
  }), [robot.audioAttributes.layers, robot.lfoLinks]);

  // The filter drawer shows what the engine plays: absence resolves through the engine's own resolvers (a robot
  // with none of the fields reads Q 1, lowpass; filterFreq 0, "no filter", reads as the open top of the band).
  // The link falls back to the stable default object, so an unlinked Cutoff keeps one reference across edits.
  const busLink = robot.lfoLinks?.[BUS_FILTER_LFO_TARGET] ?? DEFAULT_LFO_LINK[BUS_FILTER_LFO_TARGET];
  const busFilterValue: BusFilterValue = useMemo(() => ({
    filterFreq: resolveBusFilterCutoff(robot.audioAttributes.filterFreq),
    filterQ: resolveBusFilterQ(robot.audioAttributes.filterQ),
    filterType: resolveBusFilterType(robot.audioAttributes.filterType),
    lfoLink: busLink,
  }), [robot.audioAttributes.filterFreq, robot.audioAttributes.filterQ, robot.audioAttributes.filterType, busLink]);
  // The Audio Load dial's hold on the robot bus-filter links (the Audio Rig's global filter panels read filterLinksHeldOff instead).
  const busFilterLinksHeldOff = useAudioStore((s) => s.busFilterLinksHeldOff);

  const handleAudioModeChange = useCallback((mode: Robot['audioMode']) => applyAudioMode(latestRobot.current, localeId, mode), [localeId]);
  const handleVolumeChange = useCallback((pct: number) => {
    cancelSwellForRobotAttribute(latestRobot.current.id, 'volume');
    applyVolume(latestRobot.current, localeId, pct);
  }, [localeId]);

  // All five sends are swell attributes (docs/specs/ROBOT_SENDS.md Task 12, ROBOT_EFFECT_SENDS.md §1.9): a hand edit
  // interrupts that send's swell first, the handleVolumeChange shape, so the typed value is the last write and the swell
  // does not carry on over it. One handler for the five rows (docs/specs/ROBOT_SEND_TABLE.md §1.4).
  const handleSendChange = useCallback((field: RobotSendField, pct: number) => {
    cancelSwellForRobotAttribute(latestRobot.current.id, field);
    applySend(latestRobot.current, localeId, field, pct);
  }, [localeId]);

  // Dynamics is read at trigger time and is not a swell attribute: no cancel, no melody regeneration (spec §1.5).
  const handleDynamicsChange = useCallback((v: number) => applyDynamics(latestRobot.current, localeId, v), [localeId]);

  // Pan is not a swell attribute, so neither handler cancels one. Both read the latest robot, so the
  // action sees the live pan/panAuto, not the render's (applyPanAuto copies the engine's live value).
  const handlePanChange = useCallback((display: number) => applyPan(latestRobot.current, localeId, display), [localeId]);
  const handlePanAutoChange = useCallback((auto: boolean) => applyPanAuto(latestRobot.current, localeId, auto), [localeId]);

  const handleDensityChange = useCallback((v: number) => applyDensity(latestRobot.current, localeId, v), [localeId]);
  const handleMotifLengthChange = useCallback((v: number) => applyMotifLength(latestRobot.current, localeId, v), [localeId]);
  const handlePitchRepeatChange = useCallback((v: number) => applyPitchRepeat(latestRobot.current, localeId, v), [localeId]);
  const handleOctaveMinChange = useCallback((v: number) => applyOctaveMin(latestRobot.current, localeId, v), [localeId]);
  const handleOctaveMaxChange = useCallback((v: number) => applyOctaveMax(latestRobot.current, localeId, v), [localeId]);
  const handleNoteVarianceChange = useCallback((v: number) => applyNoteVariance(latestRobot.current, localeId, v), [localeId]);
  // Rests and Accents re-stamp the melody (not its notes) and are not swell attributes (docs/specs/ROBOT_PERFORMANCE.md §1.5).
  const handleRestsChange = useCallback((v: number) => applyRests(latestRobot.current, localeId, v), [localeId]);
  const handleAccentsChange = useCallback((v: number) => applyAccents(latestRobot.current, localeId, v), [localeId]);
  // The melody journey (docs/specs/MELODY_JOURNEY.md §1.9): the engine reads both when it plays, so each writes its
  // field only, no regeneration and no swell to cancel.
  const handleJourneyMaxIntensityChange = useCallback(
    (v: number) => applyJourneyMaxIntensity(latestRobot.current, localeId, v),
    [localeId],
  );
  const handleJourneyChange = useCallback((v: JourneySetting) => applyJourney(latestRobot.current, localeId, v), [localeId]);
  // The dev-only Click Track (the section shows it only under DEV_TUNING): swaps the robot's melody for a pulse on
  // every beat, without touching the stored melody (docs/tasks/ONE_MUSIC_CLOCK.md Task 10a).
  const handleClickTrackActiveChange = useCallback(
    (active: boolean) => applyClickTrackActive(latestRobot.current, localeId, active),
    [localeId],
  );

  const handleAdsrChange = useCallback((adsr: ADSREnvelope) => {
    const prevAdsr = latestRobot.current.audioAttributes.adsr;
    (Object.keys(adsr) as (keyof ADSREnvelope)[]).forEach((field) => {
      // The curve names are not swell attributes: only a/d/s/r swell.
      if (field === 'attackCurve' || field === 'releaseCurve') return;
      if (adsr[field] !== prevAdsr[field]) cancelSwellForRobotAttribute(latestRobot.current.id, `adsr.${field}`);
    });
    applyAdsr(latestRobot.current, localeId, adsr);
  }, [localeId]);

  // Portamento is not a swell attribute, so nothing to cancel; the action reads the live robot like every other handler.
  const handlePortamentoChange = useCallback((seconds: number) => applyPortamento(latestRobot.current, localeId, seconds), [localeId]);

  // The filter has no swell attribute, so nothing to cancel; both handlers read the live robot like every other one.
  const handleBusFilterChange = useCallback((patch: BusFilterPatch) => applyBusFilter(latestRobot.current, localeId, patch), [localeId]);
  const handleBusLinkChange = useCallback(
    (link: LfoLinkValue) => applyLayerLfoLink(latestRobot.current, localeId, BUS_FILTER_LFO_TARGET, link),
    [localeId],
  );

  const handleLayerTypeChange = useCallback((idx: number, type: WaveformType) => {
    const layers = latestRobot.current.audioAttributes.layers ?? [];
    applyLayersStructural(latestRobot.current, localeId, layers.map((l, i) => (i === idx ? { ...l, type } : l)));
  }, [localeId]);
  const handleLayerParamChange = useCallback((idx: number, field: SignatureArrayParamSchema['field'], v: number) => {
    cancelSwellForRobotAttribute(latestRobot.current.id, `layer${idx}.${field}` as SwellRobotAttributeId);
    const layers = latestRobot.current.audioAttributes.layers ?? [];
    applyLayersContinuous(latestRobot.current, localeId, layers.map((l, i) => (i === idx ? { ...l, [field]: v } : l)));
  }, [localeId]);
  const handleLayerLfoFieldChange = useCallback(
    (_idx: number, target: RobotLfoTargetId, value: LfoLinkValue) => applyLayerLfoLink(latestRobot.current, localeId, target, value),
    [localeId],
  );

  return useCallback((subsectionId: RobotSubsection): ReactNode => {
    // One half per sub-tab (docs/specs/CONTENT_LAYOUT.md §1.3). Both halves of a tab take the one memoised value
    // object and the same handlers they took when they were one section.
    switch (subsectionId) {
      case 'mix':
        return (
          <RobotLevelsMixSection
            robotId={robot.id}
            value={audioSettingValue}
            onAudioModeChange={handleAudioModeChange}
            onVolumeChange={handleVolumeChange}
            onPanChange={handlePanChange}
            onPanAutoChange={handlePanAutoChange}
            onDynamicsChange={handleDynamicsChange}
            volumeSwelling={volumeSwelling}
          />
        );
      case 'sends':
        return <RobotLevelsSendsSection value={audioSettingValue} onSendChange={handleSendChange} sendSwelling={sendSwelling} />;
      case 'rhythmMelody':
        return (
          <CompositionRhythmMelodySection
            value={pingControlsValue}
            onClickTrackActiveChange={handleClickTrackActiveChange}
            onDensityChange={handleDensityChange}
            onMotifLengthChange={handleMotifLengthChange}
            onPitchRepeatChange={handlePitchRepeatChange}
            onNoteVarianceChange={handleNoteVarianceChange}
            onJourneyMaxIntensityChange={handleJourneyMaxIntensityChange}
            onJourneyChange={handleJourneyChange}
            chair={chair}
          />
        );
      case 'details':
        return (
          <CompositionDetailsSection
            value={pingControlsValue}
            onRestsChange={handleRestsChange}
            onAccentsChange={handleAccentsChange}
            onOctaveMinChange={handleOctaveMinChange}
            onOctaveMaxChange={handleOctaveMaxChange}
            chair={chair}
          />
        );
      case 'envelopeContour':
        return <EnvelopeContourSection value={robot.audioAttributes.adsr} onChange={handleAdsrChange} swelling={adsrSwelling} />;
      case 'envelopeCharacter':
        return (
          <EnvelopeCharacterSection
            value={robot.audioAttributes.adsr}
            onChange={handleAdsrChange}
            portamento={portamento}
            onPortamentoChange={handlePortamentoChange}
          />
        );
      case 'baselineOscillator':
      case 'coaxialOscillator':
      case 'harmonicOscillator': {
        const idx = SOURCE_OSCILLATOR_SUBSECTIONS.indexOf(subsectionId);
        const layer = signatureArrayValue.layers[idx];
        const layerSwelling = idx === 0 ? layer0Swelling : idx === 1 ? layer1Swelling : layer2Swelling;
        return layer ? (
          <SignatureArrayLayer
            block={SIGNATURE_ARRAY_CONFIG[idx]}
            idx={idx}
            layer={layer}
            lfoLinks={signatureArrayValue.lfoLinks}
            swelling={layerSwelling}
            onTypeChange={handleLayerTypeChange}
            onParamChange={handleLayerParamChange}
            onLfoFieldChange={handleLayerLfoFieldChange}
          />
        ) : null;
      }
      case 'busFilter':
        return (
          <BusFilterDrawer
            value={busFilterValue}
            onChange={handleBusFilterChange}
            onLfoLinkChange={handleBusLinkChange}
            heldOff={busFilterLinksHeldOff}
          />
        );
      default:
        return null;
    }
  }, [
    robot.id, audioSettingValue, handleAudioModeChange, handleVolumeChange, handlePanChange, handlePanAutoChange, volumeSwelling,
    handleSendChange, handleDynamicsChange, sendSwelling,
    pingControlsValue, handleDensityChange, handleMotifLengthChange, handlePitchRepeatChange,
    handleOctaveMinChange, handleOctaveMaxChange, handleNoteVarianceChange, handleRestsChange, handleAccentsChange,
    handleClickTrackActiveChange, handleJourneyMaxIntensityChange, handleJourneyChange, chair,
    robot.audioAttributes.adsr, handleAdsrChange, portamento, handlePortamentoChange, adsrSwelling,
    signatureArrayValue, layer0Swelling, layer1Swelling, layer2Swelling,
    handleLayerTypeChange, handleLayerParamChange, handleLayerLfoFieldChange,
    busFilterValue, handleBusFilterChange, handleBusLinkChange, busFilterLinksHeldOff,
  ]);
}

// ========================================
// THE AVATAR COLUMN AND BAND
// ========================================

// Status first (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.5): the robot's own mode, its light before the word.
const META_FIELDS: readonly (readonly [RobotMetaField, DualLabelSchema])[] = [
  ['status', ROBOT_SELECTION_ROW_SCHEMAS.status],
  ['job', ROBOT_SELECTION_ROW_SCHEMAS.job],
  ['dockingState', ROBOT_SELECTION_ROW_SCHEMAS.docking],
  ['activity', ROBOT_SELECTION_ROW_SCHEMAS.activity],
];

/** The gem in the avatar render context: day/night-invariant, at scale 1, framed to its motion canvas. With `cloud`
 *  (the desk column's, not the phone band's: docs/specs/ROBOT_NOTE_CLOUD.md §1.8) it sits in the note cloud's box,
 *  unless the cloud is off (reduced motion, `?notes=off`), when it is the bare svg as before. */
function AvatarGem({ robot, cloud = false }: { robot: Robot; cloud?: boolean }) {
  const viewBox = gemMotionViewBox(getRobotGem(robot.gemSeed));
  const svg = (
    <svg className="robot-screen__gem" viewBox={viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <RobotBody robot={robot} ignoreDaylight ignoreScale motion="avatar" />
    </svg>
  );
  if (!cloud || !isNoteCloudEnabled() || prefersReducedMotion()) return svg;
  return <AvatarCloudBox viewBox={viewBox}>{svg}</AvatarCloudBox>;
}

const roundTo = (value: number, places: number) => Number(value.toFixed(places));

/**
 * The desk avatar's note cloud box (spec §1.8; docs/tasks/ROBOT_NOTE_CLOUD.md Task 27): the avatar's present size,
 * clipping, holding a behind frame, the svg and a front frame. useNoteCloud places each layer in gem canvas units, so
 * each frame's origin is the canvas's (0, 0), placed and scaled the way the svg's meet-and-centre fit places its
 * viewBox. A ResizeObserver measures the box and writes that fit as `--note-fit-x`, `--note-fit-y` and
 * `--note-fit-scale`, which the frames' CSS reads and the avatar's body reads for the hook's pixels per unit: one
 * write per resize, never per frame. A zero-sided box (not laid out) writes nothing.
 */
function AvatarCloudBox({ viewBox, children }: { viewBox: string; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const [vx, vy, vw, vh] = viewBox.split(' ').map(Number);
    const observer = new ResizeObserver((entries) => {
      for (const { contentRect } of entries) {
        const { width, height } = contentRect;
        if (width <= 0 || height <= 0) continue;
        const scale = Math.min(width / vw, height / vh);
        box.style.setProperty('--note-fit-scale', String(roundTo(scale, 6)));
        box.style.setProperty('--note-fit-x', `${roundTo((width - scale * vw) / 2 - scale * vx, 3)}px`);
        box.style.setProperty('--note-fit-y', `${roundTo((height - scale * vh) / 2 - scale * vy, 3)}px`);
      }
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [viewBox]);

  return (
    <div ref={boxRef} className="robot-screen__gem-box" data-note-cloud="">
      <div className="robot-screen__note-frame robot-screen__note-frame--behind">
        <NoteCloudLayer side="behind" />
      </div>
      {children}
      <div className="robot-screen__note-frame robot-screen__note-frame--front">
        <NoteCloudLayer side="front" />
      </div>
    </div>
  );
}

/** The "loaded under" well's caption (docs/specs/OFF_SCREEN.md assumption 24; docs/tasks/OFF_SCREEN.md Task 32). */
const LOADED_UNDER_LABELS = labels('probe.loadedUnder');

/** Desk: the gem, the name, the meta as wells (in = read) — and, when the deal loaded this robot under an aspect, one
 *  more well naming it (Task 32): a member's is its company's, a freelancer's its own, a robot loaded as the theme has
 *  none — then the battery readout and the company radio. No job reassignment and no docking override: both stay
 *  system-driven. */
const RobotAvatarColumn = memo(function RobotAvatarColumn({ robot, localeId }: RobotPanelProps) {
  const meta = useRobotMeta(robot, localeId);
  const loadedUnder = describeLoadedUnder(robot.loadedUnder);
  const companies = useLocaleStore((s) => s.locales[localeId]?.companies ?? NO_COMPANIES);
  const companyAssignmentSchema = useMemo(() => buildCompanyAssignmentSchema(companies), [companies]);
  const handleCompanyChange = useCallback((value: string) => {
    useLocaleStore.getState().assignRobotToCompany(localeId, robot.id, value === FREELANCE_VALUE ? null : value);
  }, [localeId, robot.id]);

  return (
    <div className="robot-screen__avatar-column robot-screen__avatar-column--cloud">
      <AvatarGem robot={robot} cloud />
      <div className="robot-screen__avatar-details">
        <h2 className="robot-screen__name">{robot.name || robot.id}</h2>
        <div className="robot-screen__meta">
          {META_FIELDS.map(([field, schema]) => (
            <div key={field} className="robot-screen__well">
              <DualLabel {...schema} />
              <span className="robot-screen__meta-value">
                {field === 'status' && <ModeLight mode={meta.mode} lit={meta.lit} />}
                {meta.words[field]}
              </span>
            </div>
          ))}
          {loadedUnder !== null && (
            <div className="robot-screen__well">
              <DualLabel {...LOADED_UNDER_LABELS} />
              <span className="robot-screen__meta-value">{loadedUnder}</span>
            </div>
          )}
        </div>
        <SliderLinear
          schema={BATTERY_READOUT_SCHEMA}
          value={Math.round(robot.batteryLevel)}
          onChange={NO_CHANGE}
          readOnly
          boxSize={BATTERY_READOUT_BOX_SIZE}
          gapSize={BATTERY_READOUT_GAP_SIZE}
        />
        <RadioButton schema={companyAssignmentSchema} value={robot.companyId ?? FREELANCE_VALUE} onChange={handleCompanyChange} />
      </div>
    </div>
  );
});

/** Phone: the small band only (spec §1.4; the expanded band was rejected): the gem, the name and one
 *  status line carrying the meta and the battery. Reassignment on the phone is the roster's Move sheet. */
function RobotAvatarBand({ robot, localeId }: RobotPanelProps) {
  const meta = useRobotMeta(robot, localeId);
  const battery = `${Math.round(robot.batteryLevel)}${BATTERY_READOUT_SCHEMA.unit ?? ''}`;
  return (
    <div className="robot-screen__band">
      <AvatarGem robot={robot} />
      <div className="robot-screen__band-text">
        <h2 className="robot-screen__name">{robot.name || robot.id}</h2>
        <span className="robot-screen__status-line">
          <ModeLight mode={meta.mode} lit={meta.lit} />
          {fill('probe.band.statusLine', { ...meta.words, battery })}
        </span>
      </div>
    </div>
  );
}
