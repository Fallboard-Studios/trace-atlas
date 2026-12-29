import { memo, Profiler, type ComponentProps } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within, cleanup } from '@testing-library/react';

/*
 * docs/tasks/LAYOUT_REWORK.md Task 16 (spec §1.3, §1.4): the robot screen — the avatar column (desk) or
 * the small band (phone) beside SectionTabs over ROBOT_SECTIONS_CONFIG, one section in the DOM at a
 * time. RobotOptionsTab's wiring tests and RobotDisplaySection's column tests moved here.
 */

// A subscribing mock, as the real hook is (useSyncExternalStore over matchMedia): jsdom has no
// matchMedia, which would make every test the phone shell.
const shell = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    current: 'desk' as 'desk' | 'phone',
    set(next: 'desk' | 'phone') {
      this.current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});
vi.mock('@/components/panels/screen/useShell', async (importOriginal) => {
  const { useSyncExternalStore } = await import('react');
  return {
    ...(await importOriginal<typeof import('@/components/panels/screen/useShell')>()),
    useShell: () => useSyncExternalStore((listener) => shell.subscribe(listener), () => shell.current),
  };
});

// The section components have their own suites; these stubs render probe buttons that call the captured
// callbacks, so a wiring bug (wrong action, wrong argument) still shows here.
// What the Levels stub saw, for the re-render and handler-identity cases (Robot Pan Task 9).
// Levels is two halves since control layout Task 16 (Mix, Sends), one in the DOM at a time: each records the handlers
// it was given, so `last` is the open half's.
const levelsStub = vi.hoisted(() => {
  interface LevelsHandlers {
    onPanChange?: unknown;
    onPanAutoChange?: unknown;
    onVolumeChange?: unknown;
    onSendChange?: (field: string, pct: number) => void;
    onDynamicsChange?: (value: number) => void;
  }
  const stub = {
    renders: 0,
    last: null as null | LevelsHandlers,
    // A method, not an assignment in the stub's render body: the React compiler's lint rejects mutating a value in render.
    record(handlers: LevelsHandlers) {
      stub.renders++;
      stub.last = handlers;
    },
    reset() {
      stub.renders = 0;
      stub.last = null;
    },
  };
  return stub;
});
// Each half shows only what it is given: the Mix stub has no send attribute and the Sends stub no Mix one, so a case
// that reads a value from the wrong half fails rather than passing on the shared value object.
vi.mock('@/components/robot/LevelsSections', () => ({
  LevelsMixSection: memo((props: {
    value: { audioMode: string; masterVolume: number; pan: number; panAuto: boolean; dynamics: number };
    onAudioModeChange: (mode: string) => void;
    onVolumeChange: (pct: number) => void;
    onPanChange: (display: number) => void;
    onPanAutoChange: (auto: boolean) => void;
    onDynamicsChange: (value: number) => void;
    livePan?: number;
    volumeSwelling?: boolean;
  }) => {
    levelsStub.record({
      onPanChange: props.onPanChange, onPanAutoChange: props.onPanAutoChange, onVolumeChange: props.onVolumeChange,
      onDynamicsChange: props.onDynamicsChange,
    });
    return (
      <div
        data-testid="levels-stub"
        data-half="mix"
        data-audio-mode={props.value.audioMode}
        data-master-volume={props.value.masterVolume}
        data-pan={props.value.pan}
        data-pan-auto={String(props.value.panAuto)}
        data-dynamics={props.value.dynamics}
        data-live-pan={props.livePan}
        data-volume-swelling={String(props.volumeSwelling)}
      >
        <button onClick={() => props.onAudioModeChange('solo')}>probe-audio-mode</button>
        <button onClick={() => props.onVolumeChange(55)}>probe-volume</button>
        <button onClick={() => props.onPanChange(40)}>probe-pan</button>
        <button onClick={() => props.onPanAutoChange(false)}>probe-pan-auto-off</button>
        <button onClick={() => props.onPanAutoChange(true)}>probe-pan-auto-on</button>
        <button onClick={() => props.onDynamicsChange(65)}>probe-dynamics</button>
      </div>
    );
  }),
  LevelsSendsSection: memo((props: {
    value: { reverbSend: number; delaySend: number; gritSend?: number; shimmerSend?: number; doubleSend?: number };
    // Robot Send Table T11 (docs/specs/ROBOT_SEND_TABLE.md §1.4): one handler and one flag record for the five sends.
    onSendChange: (field: string, pct: number) => void;
    sendSwelling?: Record<'reverbSend' | 'delaySend' | 'gritSend' | 'shimmerSend' | 'doubleSend', boolean>;
    heldOffSends?: Record<'reverbSend' | 'delaySend' | 'gritSend' | 'shimmerSend' | 'doubleSend', boolean>;
    // The five old per-field props, captured only so a case can prove the screen no longer passes them.
    onReverbSendChange?: unknown;
    reverbSendSwelling?: unknown;
  }) => {
    levelsStub.record({ onSendChange: props.onSendChange });
    return (
      <div
        data-testid="levels-stub"
        data-half="sends"
        data-reverb-send={props.value.reverbSend}
        data-delay-send={props.value.delaySend}
        data-grit-send={props.value.gritSend}
        data-shimmer-send={props.value.shimmerSend}
        data-double-send={props.value.doubleSend}
        data-has-send-handlers={String(typeof props.onSendChange === 'function')}
        data-has-old-send-props={String(props.onReverbSendChange !== undefined || props.reverbSendSwelling !== undefined)}
        data-reverb-swelling={String(props.sendSwelling?.reverbSend)}
        data-delay-swelling={String(props.sendSwelling?.delaySend)}
        data-grit-swelling={String(props.sendSwelling?.gritSend)}
        data-shimmer-swelling={String(props.sendSwelling?.shimmerSend)}
        data-double-swelling={String(props.sendSwelling?.doubleSend)}
        data-held-off-sends={Object.entries(props.heldOffSends ?? {}).filter(([, on]) => on).map(([field]) => field).join(',')}
      >
        <button onClick={() => props.onSendChange('reverbSend', 40)}>probe-reverb-send</button>
        <button onClick={() => props.onSendChange('delaySend', 40)}>probe-delay-send</button>
        <button onClick={() => props.onSendChange('gritSend', 40)}>probe-grit-send</button>
        <button onClick={() => props.onSendChange('shimmerSend', 40)}>probe-shimmer-send</button>
        <button onClick={() => props.onSendChange('doubleSend', 40)}>probe-double-send</button>
      </div>
    );
  }),
}));
// What the Composition stub saw, for the re-render and handler-identity cases (Robot Performance Task 10).
// Composition is two halves since control layout Task 16 (Rhythm & Melody, Details); `last` is the open half's.
const compositionStub = vi.hoisted(() => {
  const stub = {
    renders: 0,
    last: null as null | { onRestsChange?: unknown; onAccentsChange?: unknown; onDensityChange?: unknown },
    record(handlers: { onRestsChange?: unknown; onAccentsChange?: unknown; onDensityChange?: unknown }) {
      stub.renders++;
      stub.last = handlers;
    },
    reset() {
      stub.renders = 0;
      stub.last = null;
    },
  };
  return stub;
});
vi.mock('@/components/robot/CompositionSections', () => ({
  CompositionRhythmMelodySection: memo((props: {
    value: { rhythmicDensity: number; rhythmicMotifLength: number; pitchRepeat: number; noteVariance: number; clickTrackActive: boolean; journeyMaxIntensity?: number };
    onClickTrackActiveChange?: (active: boolean) => void;
    onDensityChange: (v: number) => void;
    onMotifLengthChange: (v: number) => void;
    onPitchRepeatChange: (v: number) => void;
    onNoteVarianceChange: (v: number) => void;
    onJourneyMaxIntensityChange?: (v: number) => void;
    chair?: boolean;
    singing?: boolean;
  }) => {
    compositionStub.record({ onDensityChange: props.onDensityChange });
    return (
      <div
        data-testid="composition-stub"
        data-half="rhythmMelody"
        data-chair={String(props.chair)}
        data-singing={String(props.singing)}
        data-density={props.value.rhythmicDensity}
        data-pitch-repeat={props.value.pitchRepeat}
        data-click-track={String(props.value.clickTrackActive)}
        data-journey-max-intensity={String(props.value.journeyMaxIntensity)}
        data-has-journey={String('journey' in props.value)}
        data-has-journey-handler={String('onJourneyChange' in props)}
      >
        {props.onJourneyMaxIntensityChange && <button onClick={() => props.onJourneyMaxIntensityChange!(11)}>probe-journey-max-intensity</button>}
        {props.onClickTrackActiveChange && <button onClick={() => props.onClickTrackActiveChange!(true)}>probe-click-track</button>}
        <button onClick={() => props.onDensityChange(77)}>probe-density</button>
        <button onClick={() => props.onMotifLengthChange(6)}>probe-motif-length</button>
        <button onClick={() => props.onPitchRepeatChange(88)}>probe-pitch-repeat</button>
        <button onClick={() => props.onNoteVarianceChange(0)}>probe-note-variance</button>
      </div>
    );
  }),
  CompositionDetailsSection: memo((props: {
    value: { rests: number; accents: number };
    onOctaveMinChange: (v: number) => void;
    onOctaveMaxChange: (v: number) => void;
    onRestsChange: (v: number) => void;
    onAccentsChange: (v: number) => void;
    chair?: boolean;
    singing?: boolean;
  }) => {
    compositionStub.record({ onRestsChange: props.onRestsChange, onAccentsChange: props.onAccentsChange });
    return (
      <div data-testid="composition-stub" data-half="details" data-chair={String(props.chair)} data-singing={String(props.singing)} data-rests={props.value.rests} data-accents={props.value.accents}>
        <button onClick={() => props.onOctaveMinChange(4)}>probe-octave-min</button>
        <button onClick={() => props.onOctaveMaxChange(6)}>probe-octave-max</button>
        <button onClick={() => props.onRestsChange(100)}>probe-rests</button>
        <button onClick={() => props.onAccentsChange(100)}>probe-accents</button>
      </div>
    );
  }),
}));
// What the Envelope stub saw, for the re-render and handler-identity cases (Robot Articulation Task 8).
// Envelope is two halves since control layout Task 16 (Contour, Character); `last` is the open half's.
const envelopeStub = vi.hoisted(() => {
  const stub = {
    renders: 0,
    last: null as null | { onChange: unknown; onPortamentoChange?: unknown },
    record(handlers: { onChange: unknown; onPortamentoChange?: unknown }) {
      stub.renders++;
      stub.last = handlers;
    },
    reset() {
      stub.renders = 0;
      stub.last = null;
    },
  };
  return stub;
});
vi.mock('@/components/robot/EnvelopeSections', () => ({
  EnvelopeContourSection: memo((props: { value: { attack: number }; onChange: (next: unknown) => void }) => {
    envelopeStub.record({ onChange: props.onChange });
    return (
      <div data-testid="envelope-stub" data-half="contour" data-attack={props.value.attack}>
        <button onClick={() => props.onChange({ attack: 0.9, decay: 0.1, sustain: 0.5, release: 0.2 })}>probe-adsr</button>
      </div>
    );
  }),
  EnvelopeCharacterSection: memo((props: {
    value: { attack: number; attackCurve?: string; releaseCurve?: string };
    onChange: (next: unknown) => void;
    portamento: number;
    onPortamentoChange: (seconds: number) => void;
  }) => {
    envelopeStub.record({ onChange: props.onChange, onPortamentoChange: props.onPortamentoChange });
    return (
      <div data-testid="envelope-stub" data-half="character" data-portamento={props.portamento}>
        <button onClick={() => props.onChange({ ...props.value, attackCurve: 'bounce' })}>probe-attack-curve</button>
        <button onClick={() => props.onPortamentoChange(0.7)}>probe-portamento</button>
      </div>
    );
  }),
}));
// What the Filter stub saw, for the re-render and handler-identity cases (Robot Articulation Task 9).
const filterStub = vi.hoisted(() => {
  const stub = {
    renders: 0,
    last: null as null | { value: unknown; onChange: unknown; onLfoLinkChange: unknown },
    record(seen: { value: unknown; onChange: unknown; onLfoLinkChange: unknown }) {
      stub.renders++;
      stub.last = seen;
    },
    reset() {
      stub.renders = 0;
      stub.last = null;
    },
  };
  return stub;
});
vi.mock('@/components/robot/BusFilterDrawer', () => ({
  BusFilterDrawer: memo((props: {
    value: { filterFreq: number; filterQ: number; filterType: string; lfoLink: { lane: string | null; depth: number } };
    onChange: (patch: Record<string, unknown>) => void;
    onLfoLinkChange: (link: { lane: string | null; depth: number }) => void;
    heldOff: boolean;
    disabled?: boolean;
  }) => {
    filterStub.record({ value: props.value, onChange: props.onChange, onLfoLinkChange: props.onLfoLinkChange });
    return (
      <div
        data-testid="bus-filter-drawer-stub"
        data-freq={props.value.filterFreq}
        data-q={props.value.filterQ}
        data-type={props.value.filterType}
        data-lane={props.value.lfoLink.lane ?? 'off'}
        data-depth={props.value.lfoLink.depth}
        data-held-off={String(props.heldOff)}
        data-disabled={String(!!props.disabled)}
      >
        <button onClick={() => props.onChange({ filterFreq: 640 })}>probe-cutoff</button>
        <button onClick={() => props.onChange({ filterQ: 6 })}>probe-resonance</button>
        <button onClick={() => props.onChange({ filterType: 'bandpass' })}>probe-filter-type</button>
        <button onClick={() => props.onLfoLinkChange({ ...props.value.lfoLink, lane: 'c' })}>probe-filter-link</button>
      </div>
    );
  }),
}));
vi.mock('@/components/robot/SignatureArrayDrawer', () => ({
  SignatureArrayLayer: memo((props: {
    idx: number;
    layer: { type: string };
    lfoLinks?: Record<string, { lane: string | null; depth: number }>;
    onTypeChange: (idx: number, type: string) => void;
    onParamChange: (idx: number, field: string, v: number) => void;
    onLfoFieldChange: (idx: number, target: string, value: { lane: string | null; depth: number }) => void;
  }) => (
    <div data-testid={`signature-array-layer-stub-${props.idx}`} data-type={props.layer.type}>
      <button onClick={() => props.onTypeChange(props.idx, 'sawtooth')}>probe-layer-type-{props.idx}</button>
      <button onClick={() => props.onParamChange(props.idx, 'gain', 0.5)}>probe-layer-gain-{props.idx}</button>
      <button
        onClick={() => {
          const current = props.lfoLinks?.[`layer${props.idx}.gain`] ?? { lane: null, depth: 0 };
          props.onLfoFieldChange(props.idx, `layer${props.idx}.gain`, { ...current, lane: 'a' });
        }}
      >
        probe-layer-lfo-{props.idx}
      </button>
    </div>
  )),
}));

// Captures each schema the real RadioButton receives, keeping its rendering — the company radio's
// schema identity is checked below (RobotDisplaySection's memo tests).
const capturedRadioSchemas = vi.hoisted(() => [] as { id: string }[]);
vi.mock('@/components/ui/controls/RadioButton', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/ui/controls/RadioButton')>();
  function RadioButtonSchemaCapture(props: ComponentProps<typeof actual.RadioButton>) {
    capturedRadioSchemas.push(props.schema);
    return <actual.RadioButton {...props} />;
  }
  return { ...actual, RadioButton: RadioButtonSchemaCapture };
});

// Task 9: the gem button's click wiring is tested here; the module's own pan/idle/target behaviour
// has its own suite (deckCamera.test.ts).
// Partial: a world robot's body (note cloud Task 28) reads the followed robot through robotAttention.
vi.mock('@/animation/deckCamera', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/animation/deckCamera')>()),
  moveCameraTo: vi.fn(),
}));

// The note cloud's ?notes=off switch is read once at load; the flag lets a case turn it off (note cloud Task 27).
const noteCloudSwitch = vi.hoisted(() => ({ on: true }));
vi.mock('@/utils/debugParams', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/debugParams')>()),
  isNoteCloudEnabled: () => noteCloudSwitch.on,
}));

import { RobotScreen } from './RobotScreen';
import { NavBreadcrumb } from '../nav/NavBreadcrumb';
import { moveCameraTo } from '@/animation/deckCamera';
import { CONTENT, fill, type ContentEntry } from '@/content';
import { useUIStore, type RobotSection, type RobotSubsection } from '@/stores/uiStore';
import { useLocaleStore } from '@/stores/localeStore';
import { useAudioStore } from '@/stores/audioStore';
import { useRobotPanReadoutStore } from '@/stores/robotPanReadoutStore';
import { AudioEngine, triggerWithCap } from '@/engine/AudioEngine';
import { emitRobotNote, hasRobotNoteListener } from '@/engine/noteEvents';
import { RobotBody } from '@/components/robot/RobotBody';
import { NoteCloudLayer } from '@/components/robot/notes/NoteCloudLayers';
import { clearNoteCloudModel, subscribeDrawnNotes } from '@/components/robot/notes/noteCloudModel';
import { noteThickness, rollBox } from '@/components/robot/notes/noteRows';
import { getTimeline, getTimelineScope } from '@/animation/timelineMap';
import { setWorldState } from '@/systems/worldState';
import { getActiveLocaleId } from '@/utils/localeHelpers';
import { getTraitColorStyle } from '@/utils/traitColors';
import { DEFAULT_LFO_LINK } from '@/data/lfoConfig';
import { ROBOT_SELECTION_ROW_SCHEMAS, ACTIVITY_LABELS } from '@/data/robotSelectionConfig';
import { buildCompanyAssignmentSchema } from '@/data/companyConfig';
import { getRobotGem } from '@/components/robot/gem/polygon';
import { gemMotionViewBox } from '@/components/robot/gem/orbiterMotion';
import * as orbiterMotion from '@/components/robot/gem/orbiterMotion';
import * as robotOptionsActions from '@/systems/robotOptionsActions';
import * as audioSwells from '@/systems/audioSwells';
import type { Robot, RobotActivity } from '@/types/Robot';
import type { Locale } from '@/types/locale';
import type { Trait } from '@/types/traits';

const localeId = getActiveLocaleId();
const human = (key: keyof typeof CONTENT) => CONTENT[key].human;
const LEVELS = human('probe.levels');
const COMPOSITION = human('probe.composition');
const ENVELOPE = human('probe.envelope');
const SOURCE = human('probe.source');
const CORE = human('probe.source.core');
const COMPANION = human('probe.source.companion');
const ACCENT = human('probe.source.accent');
const FILTER = human('probe.source.filter');
const MIX = human('probe.levels.mix');
const SENDS = human('probe.levels.sends');
const RHYTHM_MELODY = human('probe.composition.rhythmMelody');
const DETAILS = human('probe.composition.details');
const CONTOUR = human('probe.envelope.contour');
const CHARACTER = human('probe.envelope.character');

function makeRobot(id = 'r1', overrides: Partial<Robot> = {}): Robot {
  return {
    id,
    name: 'Test Robot',
    identityColor: '#428d95',
    position: { x: 0, y: 0 },
    melody: [],
    audioAttributes: {
      adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.3 },
      filterFreq: 0,
      waveform: 'sine',
      layers: [
        { type: 'sine', gain: 1, detune: 0, phase: 0 },
        { type: 'square', gain: 0.8, detune: 5, phase: 10, pulseWidth: 0.4 },
        { type: 'triangle', gain: 0.6, detune: -5, phase: 20 },
      ],
    },
    octaveRange: [3, 4],
    masterVolume: 0.7,
    docking: 'active',
    activity: 'working',
    batteryLevel: 82,
    audioMode: 'none',
    job: 'acousticSurvey',
    gemSeed: 20261004,
    rhythmicDensity: 42,
    pitchRepeat: 33,
    ...overrides,
  } as Robot;
}

/** Puts the robot in the locale and selects it, at a section and subsection if given. */
function selectRobot(robot: Robot, section: RobotSection | null = null, subsection: RobotSubsection | null = null) {
  useLocaleStore.getState().addRobot(localeId, robot);
  useUIStore.getState().selectRobot(robot.id);
  useUIStore.getState().setSelectedSection(section);
  useUIStore.getState().setSelectedSubsection(subsection);
}

/** selectRobot opening the given sub-tab, for a describe whose cases all live on it (control layout Task 16: Sends,
 *  Details and Character are each their tab's second sub-tab). */
const onSub = (subsection: RobotSubsection) => (robot: Robot, section: RobotSection | null = null) => selectRobot(robot, section, subsection);

const sectionRow = (name = 'Test Robot') => screen.getByRole('tablist', { name });
const subRow = () => screen.getByRole('tablist', { name: SOURCE });
const tabNames = (list: HTMLElement) => within(list).getAllByRole('tab').map((t) => t.textContent);
const selectedTab = (list: HTMLElement) => within(list).getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')!;
const pick = (name: string) => fireEvent.mouseDown(screen.getByRole('tab', { name }));
const STUBS = ['levels-stub', 'composition-stub', 'envelope-stub', 'signature-array-layer-stub-0', 'signature-array-layer-stub-1', 'signature-array-layer-stub-2', 'bus-filter-drawer-stub'];
/** Every section panel the screen can mount, by its stub's test id. */
const mounted = () => STUBS.filter((id) => screen.queryByTestId(id));
const column = (container: HTMLElement) => container.querySelector('.robot-screen__avatar-column');
const band = (container: HTMLElement) => container.querySelector('.robot-screen__band');
const metaValues = (container: HTMLElement) => [...container.querySelectorAll('.robot-screen__meta-value')].map((el) => el.textContent);

beforeEach(() => {
  shell.set('desk');
  useUIStore.setState(useUIStore.getInitialState(), true);
  useLocaleStore.getState().setLocaleData(localeId, { robots: [], companies: [] } as unknown as Partial<Locale>);
  capturedRadioSchemas.length = 0;
  levelsStub.reset();
  compositionStub.reset();
  envelopeStub.reset();
  filterStub.reset();
  useRobotPanReadoutStore.setState({ pan: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
  useUIStore.getState().setActiveLocaleLocalTime(null);
  useAudioStore.setState({ soundingRobotIds: [], filterLinksHeldOff: false, busFilterLinksHeldOff: false, effectsHeldOff: false });
});

describe('RobotScreen — fallbacks', () => {
  it('renders the not-selected prompt when no robot is selected', () => {
    render(<RobotScreen />);
    expect(screen.getByText(human('probe.selectPrompt'))).toBeTruthy();
  });

  it('renders "not found" when selectedRobotId points at a robot that no longer exists', () => {
    useUIStore.getState().selectRobot('gone');
    render(<RobotScreen />);
    expect(screen.getByText(human('probe.notFound'))).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});

// Crawford, 2026-10-10 (spec §1.3 amended): each section's intro is back, first in its panel, as an
// expander (IntroPanel `collapsible`) — the headline shows, a More button reveals the rest.
describe('RobotScreen — each section opens with its intro, an expander', () => {
  const SECTIONS: readonly [RobotSection, keyof typeof CONTENT][] = [
    ['volume', 'probe.levels'], ['melody', 'probe.composition'], ['envelope', 'probe.envelope'], ['source', 'probe.source'],
  ];

  it.each(SECTIONS)('%s: %s\'s intro, first in the panel, collapsed until More', (section, key) => {
    selectRobot(makeRobot(), section);
    const { container } = render(<RobotScreen />);
    const panel = container.querySelector('.robot-screen__section') as HTMLElement;
    const intro = panel.firstElementChild as HTMLElement;
    expect(intro.classList.contains('sc-intro-panel')).toBe(true);
    expect(within(intro).getByText((CONTENT[key] as ContentEntry).intro!.lore)).toBeTruthy();
    const body = intro.querySelector('.sc-intro-panel__body') as HTMLElement;
    expect(body.hidden).toBe(true);
    fireEvent.click(within(intro).getByRole('button', { name: fill('ui.intro.more', { name: human(key) }) }));
    expect(body.hidden).toBe(false);
  });

  it('Source\'s intro sits above its sub-tab row, so it stays while the oscillator changes', () => {
    selectRobot(makeRobot(), 'source');
    const { container } = render(<RobotScreen />);
    const intro = container.querySelector('.robot-screen__section > .sc-intro-panel') as HTMLElement;
    expect(intro.compareDocumentPosition(subRow()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(intro).getByRole('button'));
    pick(COMPANION);
    expect(within(intro).getByRole('button').getAttribute('aria-expanded')).toBe('true');
  });

  it('exactly one intro on the screen at a time: the open section\'s', () => {
    selectRobot(makeRobot(), 'envelope');
    const { container } = render(<RobotScreen />);
    expect(container.querySelectorAll('.sc-intro-panel')).toHaveLength(1);
  });
});

describe('RobotScreen — the section tabs (spec §1.3)', () => {
  it("opens on Source with Core Oscillator's sub-tab, and only that panel is in the DOM", () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    expect(selectedTab(sectionRow()).textContent).toBe(SOURCE);
    expect(selectedTab(subRow()).textContent).toBe(CORE);
    expect(mounted()).toEqual(['signature-array-layer-stub-0']);
  });

  it("the section row is Levels, Composition, Envelope, Source, named after the robot, each in its section's trait", () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    expect(tabNames(sectionRow())).toEqual([LEVELS, COMPOSITION, ENVELOPE, SOURCE]);
    const traits: Trait[] = ['output', 'composition', 'timeSpace', 'spectral'];
    within(sectionRow()).getAllByRole('tab').forEach((tab, i) => {
      expect(tab.style.getPropertyValue('--color-accent'), traits[i]).toBe((getTraitColorStyle(traits[i]) as Record<string, string>)['--color-accent']);
    });
  });

  it("a robot with no name names the row by its id, as the tree's rows did", () => {
    selectRobot(makeRobot('r7', { name: '' }));
    render(<RobotScreen />);
    expect(sectionRow('r7')).toBeTruthy();
  });

  it("Source's sub-tab row is Core, Companion and Accent Oscillator, then Filter, in its trait", () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    expect(tabNames(subRow())).toEqual([CORE, COMPANION, ACCENT, FILTER]);
    const spectral = (getTraitColorStyle('spectral') as Record<string, string>)['--color-accent'];
    within(subRow()).getAllByRole('tab').forEach((tab) => expect(tab.style.getPropertyValue('--color-accent')).toBe(spectral));
  });

  // docs/specs/CONTENT_LAYOUT.md §1.3 (docs/tasks/CONTENT_LAYOUT.md Task 16): every tab has a sub-tab row now.
  it.each<[string, string[], Trait]>([
    [LEVELS, [MIX, SENDS], 'output'],
    [COMPOSITION, [RHYTHM_MELODY, DETAILS], 'composition'],
    [ENVELOPE, [CONTOUR, CHARACTER], 'timeSpace'],
  ])('%s has a sub-tab row, %j, in its trait, opening on the first', (name, subTabs, trait) => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    pick(name);
    const row = screen.getByRole('tablist', { name });
    expect(tabNames(row)).toEqual(subTabs);
    expect(selectedTab(row).textContent).toBe(subTabs[0]);
    const accent = (getTraitColorStyle(trait) as Record<string, string>)['--color-accent'];
    within(row).getAllByRole('tab').forEach((tab) => expect(tab.style.getPropertyValue('--color-accent')).toBe(accent));
  });

  it('Levels opens on Mix; picking Sends writes the sub-tab and shows the five sends and not Volume', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    pick(LEVELS);
    expect(screen.getByText('probe-volume')).toBeTruthy();
    expect(screen.queryByText('probe-reverb-send')).toBeNull();

    pick(SENDS);
    expect(useUIStore.getState().selectedSubsection).toBe('sends');
    for (const send of ['reverb', 'delay', 'grit', 'shimmer', 'double']) expect(screen.getByText(`probe-${send}-send`), send).toBeTruthy();
    expect(screen.queryByText('probe-volume')).toBeNull();
    expect(screen.queryByText('probe-pan')).toBeNull();
    expect(screen.getAllByTestId('levels-stub')).toHaveLength(1);
  });

  it.each<[RobotSection, RobotSubsection, string, string]>([
    ['melody', 'details', 'probe-rests', 'probe-density'],
    ['envelope', 'envelopeCharacter', 'probe-portamento', 'probe-adsr'],
  ])('a stored %s / %s shows that half only', (section, subsection, shown, hidden) => {
    selectRobot(makeRobot(), section, subsection);
    render(<RobotScreen />);
    expect(screen.getByText(shown)).toBeTruthy();
    expect(screen.queryByText(hidden)).toBeNull();
  });

  it.each<[string, string]>([
    [LEVELS, 'levels-stub'],
    [COMPOSITION, 'composition-stub'],
    [ENVELOPE, 'envelope-stub'],
  ])('picking %s writes the section, clears the sub-tab and mounts only its panel', (name, stub) => {
    selectRobot(makeRobot(), 'source', 'coaxialOscillator');
    render(<RobotScreen />);
    pick(name);
    expect(useUIStore.getState().selectedSection).toBe(name === LEVELS ? 'volume' : name === COMPOSITION ? 'melody' : 'envelope');
    expect(useUIStore.getState().selectedSubsection).toBeNull();
    expect(mounted()).toEqual([stub]);
  });

  // Light tier standing cost T12b: the Levels panel dims the sends into rooms the Audio Load dial holds dark.
  it('hands the Levels panel the held-off sends, following the store', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    pick(LEVELS);
    pick(SENDS);
    const stub = () => screen.getByTestId('levels-stub');
    expect(stub().getAttribute('data-held-off-sends')).toBe('');
    act(() => useAudioStore.setState({ effectsHeldOff: true }));
    expect(stub().getAttribute('data-held-off-sends')).toBe('gritSend,shimmerSend,doubleSend');
  });

  it('a sub-tab pick writes the subsection and swaps the oscillator layer', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    pick(ACCENT);
    expect(useUIStore.getState().selectedSubsection).toBe('harmonicOscillator');
    expect(mounted()).toEqual(['signature-array-layer-stub-2']);
  });

  it('leaving Source and coming back opens Core Oscillator again', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    pick(COMPANION);
    pick(ENVELOPE);
    pick(SOURCE);
    expect(selectedTab(subRow()).textContent).toBe(CORE);
    expect(mounted()).toEqual(['signature-array-layer-stub-0']);
  });

  it.each<[RobotSection | null, RobotSubsection | null, string]>([
    ['volume', 'coaxialOscillator', 'levels-stub'],
    ['melody', 'busFilter', 'composition-stub'],
    ['source', 'details', 'signature-array-layer-stub-0'],
    [null, 'harmonicOscillator', 'signature-array-layer-stub-2'],
  ])('a stored %s / %s shows %s, without a store write', (section, subsection, stub) => {
    selectRobot(makeRobot(), section, subsection);
    render(<RobotScreen />);
    expect(mounted()).toEqual([stub]);
    expect(useUIStore.getState().selectedSection).toBe(section);
    expect(useUIStore.getState().selectedSubsection).toBe(subsection);
  });

  it('switching to another robot opens it on its default tab', () => {
    const r1 = makeRobot('r1');
    const r2 = makeRobot('r2', { name: 'Other' });
    useLocaleStore.getState().addRobot(localeId, r2);
    selectRobot(r1);
    render(<RobotScreen />);
    pick(ENVELOPE);
    act(() => useUIStore.getState().selectRobot('r2'));
    expect(selectedTab(sectionRow('Other')).textContent).toBe(SOURCE);
    expect(mounted()).toEqual(['signature-array-layer-stub-0']);
  });

  // The section intros came back as expanders (Crawford, 2026-10-10); there is still no accordion.
  it('has no accordion: the tabs and the intro expanders are the only chrome over the panels (spec §1.3)', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    expect(container.querySelector('.sc-accordion')).toBeNull();
  });
});

describe('RobotScreen — each section reaches the robot as before (moved from RobotOptionsTab)', () => {
  describe('Levels (LevelsMixSection, LevelsSendsSection)', () => {
    it("derives its value from the robot's audioMode / masterVolume", () => {
      selectRobot(makeRobot('r1', { audioMode: 'mute', masterVolume: 0.42 }), 'volume');
      render(<RobotScreen />);
      const stub = screen.getByTestId('levels-stub');
      expect(stub.getAttribute('data-audio-mode')).toBe('mute');
      expect(stub.getAttribute('data-master-volume')).toBe('0.42');
    });

    it('wires onAudioModeChange to applyAudioMode', () => {
      const robot = makeRobot();
      selectRobot(robot, 'volume');
      const spy = vi.spyOn(robotOptionsActions, 'applyAudioMode').mockImplementation(() => {});
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-audio-mode'));
      expect(spy).toHaveBeenCalledWith(robot, localeId, 'solo');
    });

    it('wires onVolumeChange to applyVolume, interrupting a Volume swell first', () => {
      const robot = makeRobot();
      selectRobot(robot, 'volume');
      const apply = vi.spyOn(robotOptionsActions, 'applyVolume').mockImplementation(() => {});
      const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-volume'));
      expect(apply).toHaveBeenCalledWith(robot, localeId, 55);
      expect(cancel).toHaveBeenCalledWith(robot.id, 'volume');
    });

    // docs/tasks/ROBOT_SENDS.md Tasks 9-10: the screen passes the robot's stored sends and wires both handlers.
    describe('Reverb and Delay sends', () => {
      const selectRobot = onSub('sends');

      it("derives reverbSend and delaySend from the robot's own fields", () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.35, delaySend: 0.15 }), 'volume');
        render(<RobotScreen />);
        const stub = screen.getByTestId('levels-stub');
        expect(stub.getAttribute('data-reverb-send')).toBe('0.35');
        expect(stub.getAttribute('data-delay-send')).toBe('0.15');
      });

      it('a fully dry robot (both sends 0) reaches the section as 0 and 0, not as a missing value', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0, delaySend: 0 }), 'volume');
        render(<RobotScreen />);
        const stub = screen.getByTestId('levels-stub');
        expect(stub.getAttribute('data-reverb-send')).toBe('0');
        expect(stub.getAttribute('data-delay-send')).toBe('0');
      });

      it('follows the store: a send edited elsewhere reaches the section on the next render', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2, delaySend: 0.1 }), 'volume');
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { reverbSend: 0.6 }));
        const stub = screen.getByTestId('levels-stub');
        expect(stub.getAttribute('data-reverb-send')).toBe('0.6');
        expect(stub.getAttribute('data-delay-send')).toBe('0.1');
      });

      it('hands the section the one send handler and the flag record, and none of the old per-field props', () => {
        selectRobot(makeRobot('r1'), 'volume');
        render(<RobotScreen />);
        const stub = screen.getByTestId('levels-stub');
        expect(stub.getAttribute('data-has-send-handlers')).toBe('true');
        expect(stub.getAttribute('data-has-old-send-props')).toBe('false');
        expect(stub.getAttribute('data-reverb-swelling')).toBe('false');
      });

      it('wires the Reverb row to applySend with the robot, reverbSend and the display number, once', () => {
        const robot = makeRobot('r1', { reverbSend: 0.2 });
        selectRobot(robot, 'volume');
        const apply = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-reverb-send'));
        expect(apply).toHaveBeenCalledTimes(1);
        expect(apply).toHaveBeenCalledWith(robot, localeId, 'reverbSend', 40);
      });

      it('wires the Delay row to applySend with the robot, delaySend and the display number, once', () => {
        const robot = makeRobot('r1', { delaySend: 0.1 });
        selectRobot(robot, 'volume');
        const apply = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-delay-send'));
        expect(apply).toHaveBeenCalledTimes(1);
        expect(apply).toHaveBeenCalledWith(robot, localeId, 'delaySend', 40);
      });

      it('the send handler reads the latest robot, not the one from the first render', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.1, delaySend: 0.1 }), 'volume');
        const apply = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { reverbSend: 0.7, delaySend: 0.3 }));
        fireEvent.click(screen.getByText('probe-reverb-send'));
        fireEvent.click(screen.getByText('probe-delay-send'));
        expect(apply.mock.calls[0][0]).toMatchObject({ id: 'r1', reverbSend: 0.7, delaySend: 0.3 });
        expect(apply.mock.calls.map((call) => call[2])).toEqual(['reverbSend', 'delaySend']);
      });

      // docs/tasks/ROBOT_SEND_TABLE.md T11: every row goes through the one handler: cancel that field's swell on this
      // robot, then applySend with the latest robot - once each, in that order, and nothing else.
      it.each(['reverbSend', 'delaySend', 'gritSend', 'shimmerSend', 'doubleSend'] as const)(
        'the %s row cancels that swell, then applies that field, once each and in that order',
        (field) => {
          selectRobot(makeRobot('r1', { [field]: 0.1 }), 'volume');
          const order: string[] = [];
          vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute').mockImplementation((id, attribute) => { order.push(`cancel:${id}:${attribute}`); });
          const apply = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation((robot, l, f, pct) => {
            order.push(`apply:${robot.id}:${l}:${f}:${pct}`);
          });
          render(<RobotScreen />);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.6 }));
          fireEvent.click(screen.getByText(`probe-${field.replace('Send', '')}-send`));
          expect(order).toEqual([`cancel:r1:${field}`, `apply:r1:${localeId}:${field}:40`]);
          expect(apply.mock.calls[0][0]).toMatchObject({ id: 'r1', [field]: 0.6 });
        },
      );

      // The real actions, nothing mocked but the engine: the store and the engine both receive the send.
      it('a Reverb drag reaches the store as a 0..1 fraction and the engine as a reverb-only send', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2, delaySend: 0.1 }), 'volume');
        const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-reverb-send'));
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        expect(stored.reverbSend).toBe(0.4);
        expect(stored.delaySend).toBe(0.1);
        expect(engine).toHaveBeenCalledTimes(1);
        expect(engine).toHaveBeenCalledWith('r1', { reverb: 0.4 });
      });

      it('a Delay drag reaches the store as a 0..1 fraction and the engine as a delay-only send', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2, delaySend: 0.1 }), 'volume');
        const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-delay-send'));
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        expect(stored.delaySend).toBe(0.4);
        expect(stored.reverbSend).toBe(0.2);
        expect(engine).toHaveBeenCalledWith('r1', { delay: 0.4 });
      });

      it('the screen shows the dragged value back: the store write re-derives the section value', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2 }), 'volume');
        vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-reverb-send'));
        expect(screen.getByTestId('levels-stub').getAttribute('data-reverb-send')).toBe('0.4');
      });

      it.each([
        ['over the top', 150, 1],
        ['below zero', -5, 0],
        ['exactly zero (fully dry)', 0, 0],
        ['exactly full', 100, 1],
      ] as const)('a Reverb drag %s stores and primes the clamped fraction', (_name, display, expected) => {
        selectRobot(makeRobot('r1', { reverbSend: 0.5 }), 'volume');
        const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => levelsStub.last!.onSendChange!('reverbSend', display));
        expect(useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!.reverbSend).toBe(expected);
        expect(engine).toHaveBeenLastCalledWith('r1', { reverb: expected });
      });

      it('a Delay drag below zero stores 0, not a negative send', () => {
        selectRobot(makeRobot('r1', { delaySend: 0.3 }), 'volume');
        vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => levelsStub.last!.onSendChange!('delaySend', -20));
        expect(useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!.delaySend).toBe(0);
      });

      it('a NaN display number changes neither the store nor the engine', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.3, delaySend: 0.2 }), 'volume');
        const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => {
          levelsStub.last!.onSendChange!('reverbSend', NaN);
          levelsStub.last!.onSendChange!('delaySend', NaN);
        });
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        expect(stored.reverbSend).toBe(0.3);
        expect(stored.delaySend).toBe(0.2);
        expect(engine).not.toHaveBeenCalled();
      });

      it('a fractional display number is kept, not truncated', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2 }), 'volume');
        vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => levelsStub.last!.onSendChange!('reverbSend', 12.5));
        expect(useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!.reverbSend).toBe(0.125);
      });

      it('a send drag on one robot leaves another robot untouched', () => {
        useLocaleStore.getState().addRobot(localeId, makeRobot('r2', { reverbSend: 0.9, delaySend: 0.8 }));
        selectRobot(makeRobot('r1', { reverbSend: 0.2 }), 'volume');
        vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-reverb-send'));
        const other = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r2')!;
        expect(other.reverbSend).toBe(0.9);
        expect(other.delaySend).toBe(0.8);
      });

      it('the send handler keeps its identity across an unrelated robot change, and the section does not re-render', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2, delaySend: 0.1 }), 'volume');
        render(<RobotScreen />);
        const first = levelsStub.last!;
        const sectionBefore = levelsStub.renders;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 10 }));
        expect(levelsStub.last!.onSendChange).toBe(first.onSendChange);
        expect(levelsStub.renders).toBe(sectionBefore);
      });

      // docs/tasks/ROBOT_SENDS.md Task 13 - the swell flags and the hand-edit cancel (the Volume shape).
      describe('swell flags and the hand-edit cancel (Task 13)', () => {
        const swellingOnly = (...attributes: string[]) =>
          vi.spyOn(audioSwells, 'isRobotAttributeSwelling').mockImplementation((id, attribute) => id === 'r1' && attributes.includes(attribute));
        // The Volume flag is Mix's, on the other sub-tab since control layout Task 16; these read the two send flags.
        const flags = () => {
          const stub = screen.getByTestId('levels-stub');
          return {
            reverb: stub.getAttribute('data-reverb-swelling'),
            delay: stub.getAttribute('data-delay-swelling'),
          };
        };

        it('with a swell on reverbSend the section gets reverb true and delay false', () => {
          selectRobot(makeRobot('r1'), 'volume');
          swellingOnly('reverbSend');
          render(<RobotScreen />);
          expect(flags()).toEqual({ reverb: 'true', delay: 'false' });
        });

        it('with a swell on delaySend the section gets delay true and reverb false', () => {
          selectRobot(makeRobot('r1'), 'volume');
          swellingOnly('delaySend');
          render(<RobotScreen />);
          expect(flags()).toEqual({ reverb: 'false', delay: 'true' });
        });

        it('with no swell both flags are false, and with both swelling both are true', () => {
          selectRobot(makeRobot('r1'), 'volume');
          const spy = swellingOnly();
          const first = render(<RobotScreen />);
          expect(flags()).toEqual({ reverb: 'false', delay: 'false' });
          first.unmount();

          spy.mockImplementation((id, attribute) => id === 'r1' && ['volume', 'reverbSend', 'delaySend'].includes(attribute));
          render(<RobotScreen />);
          expect(flags()).toEqual({ reverb: 'true', delay: 'true' });
        });

        it('asks about this robot only: a swell on another robot reads as no swell here', () => {
          useLocaleStore.getState().addRobot(localeId, makeRobot('r2'));
          selectRobot(makeRobot('r1'), 'volume');
          vi.spyOn(audioSwells, 'isRobotAttributeSwelling').mockImplementation((id, attribute) => id === 'r2' && attribute === 'reverbSend');
          render(<RobotScreen />);
          expect(flags().reverb).toBe('false');
        });

        it('the flag follows the swell as the tick writes the send: false, then true, then false', () => {
          selectRobot(makeRobot('r1', { reverbSend: 0.2 }), 'volume');
          const spy = swellingOnly();
          render(<RobotScreen />);
          expect(flags().reverb).toBe('false');

          spy.mockImplementation((id, attribute) => id === 'r1' && attribute === 'reverbSend');
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { reverbSend: 0.3 })); // a swell tick's write
          expect(flags().reverb).toBe('true');

          spy.mockImplementation(() => false);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { reverbSend: 0.2 })); // the exact return to base
          expect(flags().reverb).toBe('false');
        });

        it('a flag that flips while the screen re-renders for an unrelated field still reaches the section', () => {
          selectRobot(makeRobot('r1', { reverbSend: 0.2 }), 'volume');
          const spy = swellingOnly();
          render(<RobotScreen />);
          expect(flags().delay).toBe('false');

          spy.mockImplementation((id, attribute) => id === 'r1' && attribute === 'delaySend');
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 5 })); // no send field changes
          expect(flags()).toEqual({ reverb: 'false', delay: 'true' });
        });

        it('a Reverb drag cancels the reverbSend swell on this robot, and only that one', () => {
          selectRobot(makeRobot('r1'), 'volume');
          vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
          const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
          render(<RobotScreen />);
          fireEvent.click(screen.getByText('probe-reverb-send'));
          expect(cancel).toHaveBeenCalledTimes(1);
          expect(cancel).toHaveBeenCalledWith('r1', 'reverbSend');
        });

        it('a Delay drag cancels the delaySend swell on this robot, and only that one', () => {
          selectRobot(makeRobot('r1'), 'volume');
          vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
          const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
          render(<RobotScreen />);
          fireEvent.click(screen.getByText('probe-delay-send'));
          expect(cancel).toHaveBeenCalledTimes(1);
          expect(cancel).toHaveBeenCalledWith('r1', 'delaySend');
        });

        it('the cancel runs before the apply, so the typed value is the last write', () => {
          selectRobot(makeRobot('r1'), 'volume');
          const order: string[] = [];
          vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute').mockImplementation((_id, attribute) => { order.push(`cancel:${attribute}`); });
          vi.spyOn(robotOptionsActions, 'applySend').mockImplementation((_robot, _localeId, field) => { order.push(`apply:${field}`); });
          render(<RobotScreen />);
          fireEvent.click(screen.getByText('probe-reverb-send'));
          fireEvent.click(screen.getByText('probe-delay-send'));
          expect(order).toEqual(['cancel:reverbSend', 'apply:reverbSend', 'cancel:delaySend', 'apply:delaySend']);
        });

        it('mid-swell, a Reverb drag leaves the typed value in the store and the engine, not the swell value', () => {
          selectRobot(makeRobot('r1', { reverbSend: 0.55 }), 'volume'); // 0.55 stands in for a value a swell tick just wrote
          const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
          render(<RobotScreen />);
          fireEvent.click(screen.getByText('probe-reverb-send'));
          expect(useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!.reverbSend).toBe(0.4);
          expect(engine).toHaveBeenLastCalledWith('r1', { reverb: 0.4 });
        });

        it('the Volume handler still cancels only volume (unchanged)', () => {
          onSub('mix')(makeRobot('r1'), 'volume');
          vi.spyOn(robotOptionsActions, 'applyVolume').mockImplementation(() => {});
          const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
          render(<RobotScreen />);
          fireEvent.click(screen.getByText('probe-volume'));
          expect(cancel).toHaveBeenCalledTimes(1);
          expect(cancel).toHaveBeenCalledWith('r1', 'volume');
        });

        it('the cancel reads the latest robot id, not the first render', () => {
          selectRobot(makeRobot('r1'), 'volume');
          vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
          const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
          render(<RobotScreen />);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { reverbSend: 0.7 }));
          fireEvent.click(screen.getByText('probe-reverb-send'));
          expect(cancel).toHaveBeenCalledWith('r1', 'reverbSend');
        });

        it('the send handler keeps its identity when only a swell flag changes', () => {
          selectRobot(makeRobot('r1', { reverbSend: 0.2 }), 'volume');
          const spy = swellingOnly();
          render(<RobotScreen />);
          const first = levelsStub.last!;
          spy.mockImplementation((id, attribute) => id === 'r1' && attribute === 'reverbSend');
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { reverbSend: 0.3 }));
          expect(levelsStub.last!.onSendChange).toBe(first.onSendChange);
        });
      });

      // docs/tasks/ROBOT_EFFECT_SENDS.md Task 13: Grit, Shimmer and Double get the same swell flag and hand-edit cancel.
      describe.each([
        { field: 'gritSend', flag: 'grit', probe: 'probe-grit-send', key: 'grit' },
        { field: 'shimmerSend', flag: 'shimmer', probe: 'probe-shimmer-send', key: 'shimmer' },
        { field: 'doubleSend', flag: 'double', probe: 'probe-double-send', key: 'double' },
      ] as const)('$field swell flag and the hand-edit cancel (Robot Effect Sends T13)', ({ field, flag, probe, key }) => {
        // Volume's flag is Mix's, on the other sub-tab (control layout Task 16).
        const SEND_FLAGS = ['reverb', 'delay', 'grit', 'shimmer', 'double'] as const;
        const swellingOnly = (...attributes: string[]) =>
          vi.spyOn(audioSwells, 'isRobotAttributeSwelling').mockImplementation((id, attribute) => id === 'r1' && attributes.includes(attribute));
        const flags = () => {
          const stub = screen.getByTestId('levels-stub');
          return Object.fromEntries(SEND_FLAGS.map((f) => [f, stub.getAttribute(`data-${f}-swelling`)]));
        };
        const onlyFlag = (on: string | null) => Object.fromEntries(SEND_FLAGS.map((f) => [f, String(f === on)]));
        const storedField = () => useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')![field];

        it(`with a swell on ${field} the section gets ${flag} true and every other flag false`, () => {
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          swellingOnly(field);
          render(<RobotScreen />);
          expect(flags()).toEqual(onlyFlag(flag));
        });

        it('with no swell the flag is false, and a swell on another robot reads as no swell here', () => {
          useLocaleStore.getState().addRobot(localeId, makeRobot('r2', { [field]: 0.2 }));
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          vi.spyOn(audioSwells, 'isRobotAttributeSwelling').mockImplementation((id, attribute) => id === 'r2' && attribute === field);
          render(<RobotScreen />);
          expect(flags()).toEqual(onlyFlag(null));
        });

        it('the flag follows the swell as the tick writes the send: false, then true, then false', () => {
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          const spy = swellingOnly();
          render(<RobotScreen />);
          expect(flags()[flag]).toBe('false');

          spy.mockImplementation((id, attribute) => id === 'r1' && attribute === field);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.3 })); // a swell tick's write
          expect(flags()[flag]).toBe('true');

          spy.mockImplementation(() => false);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.2 })); // the exact return to base
          expect(flags()[flag]).toBe('false');
        });

        it('a flag that flips while the screen re-renders for an unrelated field still reaches the section', () => {
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          const spy = swellingOnly();
          render(<RobotScreen />);
          expect(flags()[flag]).toBe('false');

          spy.mockImplementation((id, attribute) => id === 'r1' && attribute === field);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 5 })); // no send field changes
          expect(flags()).toEqual(onlyFlag(flag));
        });

        it(`a drag cancels the ${field} swell on this robot, and only that one, before applySend runs`, () => {
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          const order: string[] = [];
          const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute').mockImplementation((_id, attribute) => { order.push(`cancel:${attribute}`); });
          vi.spyOn(robotOptionsActions, 'applySend').mockImplementation((_robot, _localeId, f) => { order.push(`apply:${f}`); });
          render(<RobotScreen />);
          fireEvent.click(screen.getByText(probe));
          expect(cancel).toHaveBeenCalledTimes(1);
          expect(cancel).toHaveBeenCalledWith('r1', field);
          expect(order).toEqual([`cancel:${field}`, `apply:${field}`]);
        });

        it('mid-swell, a drag leaves the typed value in the store and the engine, not the swell value', () => {
          selectRobot(makeRobot('r1', { [field]: 0.55 }), 'volume'); // 0.55 stands in for a value a swell tick just wrote
          const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
          render(<RobotScreen />);
          fireEvent.click(screen.getByText(probe));
          expect(storedField()).toBe(0.4);
          expect(engine).toHaveBeenLastCalledWith('r1', { [key]: 0.4 });
        });

        it('the cancel reads the latest robot, after the store has moved on', () => {
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          const apply = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
          const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
          render(<RobotScreen />);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.7 }));
          fireEvent.click(screen.getByText(probe));
          expect(cancel).toHaveBeenCalledWith('r1', field);
          expect(apply.mock.calls[0][0]).toMatchObject({ id: 'r1', [field]: 0.7 });
          expect(apply.mock.calls[0][2]).toBe(field);
        });

        it('the handler keeps its identity when only the swell flag changes', () => {
          selectRobot(makeRobot('r1', { [field]: 0.2 }), 'volume');
          const spy = swellingOnly();
          render(<RobotScreen />);
          const first = levelsStub.last!.onSendChange;
          spy.mockImplementation((id, attribute) => id === 'r1' && attribute === field);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.3 }));
          expect(flags()[flag]).toBe('true');
          expect(levelsStub.last!.onSendChange).toBe(first);
        });
      });

      it('the value memo recomputes for a send change, once, and not for an unrelated one', () => {
        selectRobot(makeRobot('r1', { reverbSend: 0.2, delaySend: 0.1 }), 'volume');
        render(<RobotScreen />);
        const before = levelsStub.renders;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { delaySend: 0.5 }));
        expect(levelsStub.renders).toBe(before + 1);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 5 }));
        expect(levelsStub.renders).toBe(before + 1);
      });
    });

    // docs/tasks/ROBOT_EFFECT_SENDS.md Task 11: the screen passes the robot's three new sends and routes each handler to its
    // action. The swell flags and the hand-edit cancel arrive in Task 13.
    describe('Grit, Shimmer and Double sends (Robot Effect Sends Task 11)', () => {
      const selectRobot = onSub('sends');
      const SENDS = [
        { name: 'Grit', field: 'gritSend', attr: 'data-grit-send', button: 'probe-grit-send', engineKey: 'grit' },
        { name: 'Shimmer', field: 'shimmerSend', attr: 'data-shimmer-send', button: 'probe-shimmer-send', engineKey: 'shimmer' },
        { name: 'Double', field: 'doubleSend', attr: 'data-double-send', button: 'probe-double-send', engineKey: 'double' },
      ] as const;
      const stub = () => screen.getByTestId('levels-stub');
      const storedR1 = () => useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;

      it("derives the three sends from the robot's own fields, each from its own field", () => {
        selectRobot(makeRobot('r1', { gritSend: 0.45, shimmerSend: 0.3, doubleSend: 0.12 }), 'volume');
        render(<RobotScreen />);
        expect(stub().getAttribute('data-grit-send')).toBe('0.45');
        expect(stub().getAttribute('data-shimmer-send')).toBe('0.3');
        expect(stub().getAttribute('data-double-send')).toBe('0.12');
      });

      it('a robot with all three at 0 reaches the section as 0, 0 and 0, not as missing values', () => {
        selectRobot(makeRobot('r1', { gritSend: 0, shimmerSend: 0, doubleSend: 0 }), 'volume');
        render(<RobotScreen />);
        SENDS.forEach(({ attr }) => expect(stub().getAttribute(attr)).toBe('0'));
      });

      describe.each(SENDS)('$name', ({ field, attr, button, engineKey }) => {
        it('follows the store: an edit elsewhere reaches the section on the next render, and re-renders it once', () => {
          selectRobot(makeRobot('r1', { gritSend: 0, shimmerSend: 0, doubleSend: 0 }), 'volume');
          render(<RobotScreen />);
          const before = levelsStub.renders;
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.6 }));
          expect(stub().getAttribute(attr)).toBe('0.6');
          expect(levelsStub.renders).toBe(before + 1);
        });

        it(`routes its row to applySend with the robot, ${field} and the display number, once`, () => {
          const robot = makeRobot('r1', { gritSend: 0.1, shimmerSend: 0.1, doubleSend: 0.1 });
          selectRobot(robot, 'volume');
          const apply = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
          render(<RobotScreen />);
          fireEvent.click(screen.getByText(button));
          expect(apply.mock.calls).toEqual([[robot, localeId, field, 40]]);
        });

        it('the handler reads the latest robot, not the one from the first render', () => {
          selectRobot(makeRobot('r1', { [field]: 0.1 }), 'volume');
          const spy = vi.spyOn(robotOptionsActions, 'applySend').mockImplementation(() => {});
          render(<RobotScreen />);
          act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { [field]: 0.7 }));
          fireEvent.click(screen.getByText(button));
          expect(spy.mock.calls[0][0]).toMatchObject({ id: 'r1', [field]: 0.7 });
        });

        // The real actions, nothing mocked but the engine.
        it('a drag reaches the store as a 0..1 fraction and the engine under its own key only; the other sends stay', () => {
          selectRobot(makeRobot('r1', { reverbSend: 0.2, delaySend: 0.1, gritSend: 0.05, shimmerSend: 0.06, doubleSend: 0.07 }), 'volume');
          const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
          render(<RobotScreen />);
          const before = storedR1();
          fireEvent.click(screen.getByText(button));
          const after = storedR1();
          expect(after[field]).toBe(0.4);
          for (const other of ['reverbSend', 'delaySend', 'gritSend', 'shimmerSend', 'doubleSend'] as const) {
            if (other !== field) expect(after[other], other).toBe(before[other]);
          }
          expect(engine).toHaveBeenCalledTimes(1);
          expect(engine).toHaveBeenCalledWith('r1', { [engineKey]: 0.4 });
          expect(stub().getAttribute(attr)).toBe('0.4');
        });
      });

      it('a drag past 100 stores 1 and a NaN changes nothing (the action rules reach the screen)', () => {
        selectRobot(makeRobot('r1', { gritSend: 0.3, shimmerSend: 0.3 }), 'volume');
        const engine = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => levelsStub.last!.onSendChange!('gritSend', 150));
        act(() => levelsStub.last!.onSendChange!('shimmerSend', NaN));
        expect(storedR1().gritSend).toBe(1);
        expect(storedR1().shimmerSend).toBe(0.3);
        expect(engine).toHaveBeenCalledTimes(1);
      });

      it('the send handler keeps its identity across a send edit (only the value changes)', () => {
        selectRobot(makeRobot('r1', { gritSend: 0.1 }), 'volume');
        render(<RobotScreen />);
        const first = levelsStub.last!;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { gritSend: 0.5 }));
        expect(levelsStub.last!.onSendChange).toBe(first.onSendChange);
      });

      it('a drag on one robot leaves another robot untouched', () => {
        useLocaleStore.getState().addRobot(localeId, makeRobot('r2', { gritSend: 0.9, shimmerSend: 0.8, doubleSend: 0.7 }));
        selectRobot(makeRobot('r1'), 'volume');
        vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => {});
        render(<RobotScreen />);
        SENDS.forEach(({ button }) => fireEvent.click(screen.getByText(button)));
        const other = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r2')!;
        expect([other.gritSend, other.shimmerSend, other.doubleSend]).toEqual([0.9, 0.8, 0.7]);
      });
    });

    // docs/specs/ROBOT_PAN.md §1.5 — Pan and its Auto toggle (docs/tasks/ROBOT_PAN.md Task 9).
    // docs/tasks/ROBOT_PERFORMANCE.md Task 9: the screen passes the robot's Dynamics (50 when absent) and wires one handler.
    describe('Dynamics (Robot Performance Task 9)', () => {
      const stubDynamics = () => screen.getByTestId('levels-stub').getAttribute('data-dynamics');

      it("derives dynamics from the robot's own field", () => {
        selectRobot(makeRobot('r1', { dynamics: 72 }), 'volume');
        render(<RobotScreen />);
        expect(stubDynamics()).toBe('72');
      });

      it('a robot with the field absent reaches the section as 50, the neutral Dynamics', () => {
        selectRobot(makeRobot('r1'), 'volume');
        render(<RobotScreen />);
        expect(stubDynamics()).toBe('50');
      });

      it('a robot at 0 reaches the section as 0 (flat is a value, not an absent one)', () => {
        selectRobot(makeRobot('r1', { dynamics: 0 }), 'volume');
        render(<RobotScreen />);
        expect(stubDynamics()).toBe('0');
      });

      it('follows the store: a Dynamics edited elsewhere reaches the section on the next render', () => {
        selectRobot(makeRobot('r1', { dynamics: 30 }), 'volume');
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { dynamics: 90 }));
        expect(stubDynamics()).toBe('90');
      });

      it('wires onDynamicsChange to applyDynamics with the robot and the number, once, and calls no other action', () => {
        const robot = makeRobot('r1', { dynamics: 30 });
        selectRobot(robot, 'volume');
        const dynamics = vi.spyOn(robotOptionsActions, 'applyDynamics').mockImplementation(() => {});
        const rests = vi.spyOn(robotOptionsActions, 'applyRests').mockImplementation(() => {});
        const accents = vi.spyOn(robotOptionsActions, 'applyAccents').mockImplementation(() => {});
        const volume = vi.spyOn(robotOptionsActions, 'applyVolume').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-dynamics'));
        expect(dynamics).toHaveBeenCalledTimes(1);
        expect(dynamics).toHaveBeenCalledWith(robot, localeId, 65);
        [rests, accents, volume].forEach((spy) => expect(spy).not.toHaveBeenCalled());
      });

      it('the handler reads the latest robot, not the one from the first render', () => {
        selectRobot(makeRobot('r1', { dynamics: 10 }), 'volume');
        const dynamics = vi.spyOn(robotOptionsActions, 'applyDynamics').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { dynamics: 80 }));
        fireEvent.click(screen.getByText('probe-dynamics'));
        expect(dynamics.mock.calls[0][0]).toMatchObject({ id: 'r1', dynamics: 80 });
      });

      it('a drag reaches the store as the number it was given, and never regenerates the melody or touches the engine', () => {
        selectRobot(makeRobot('r1', { dynamics: 30 }), 'volume');
        const engine = vi.spyOn(AudioEngine, 'registerRobotMelody');
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-dynamics'));
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        expect(stored.dynamics).toBe(65);
        expect(engine).not.toHaveBeenCalled();
      });

      it('an edit does not interrupt a swell (Dynamics is not a swell attribute)', () => {
        selectRobot(makeRobot('r1'), 'volume');
        vi.spyOn(robotOptionsActions, 'applyDynamics').mockImplementation(() => {});
        const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-dynamics'));
        expect(cancel).not.toHaveBeenCalled();
      });

      it("another robot's Dynamics is untouched by an edit on this one", () => {
        selectRobot(makeRobot('r1', { dynamics: 30 }), 'volume');
        useLocaleStore.getState().addRobot(localeId, makeRobot('r2', { dynamics: 20 }));
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-dynamics'));
        expect(useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r2')!.dynamics).toBe(20);
      });

      it('the handler keeps its identity across an unrelated robot change, and the section does not re-render', () => {
        selectRobot(makeRobot('r1', { dynamics: 30 }), 'volume');
        render(<RobotScreen />);
        const first = levelsStub.last!;
        const sectionBefore = levelsStub.renders;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 10 }));
        expect(levelsStub.last!.onDynamicsChange).toBe(first.onDynamicsChange);
        expect(levelsStub.renders).toBe(sectionBefore);
      });

      it('a Dynamics change re-renders the section (the value is in its memo key) but keeps every handler identity', () => {
        selectRobot(makeRobot('r1', { dynamics: 30 }), 'volume');
        render(<RobotScreen />);
        const first = levelsStub.last!;
        const sectionBefore = levelsStub.renders;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { dynamics: 31 }));
        expect(levelsStub.renders).toBeGreaterThan(sectionBefore);
        expect(levelsStub.last!.onDynamicsChange).toBe(first.onDynamicsChange);
        expect(levelsStub.last!.onVolumeChange).toBe(first.onVolumeChange);
      });
    });

    describe('Pan', () => {
      it("derives pan and panAuto from the robot's own fields", () => {
        selectRobot(makeRobot('r1', { pan: -0.3, panAuto: false }), 'volume');
        render(<RobotScreen />);
        const stub = screen.getByTestId('levels-stub');
        expect(stub.getAttribute('data-pan')).toBe('-0.3');
        expect(stub.getAttribute('data-pan-auto')).toBe('false');
      });

      it('a spawned robot (pan 0, Auto on) reaches the section as 0 and true', () => {
        selectRobot(makeRobot('r1', { pan: 0, panAuto: true }), 'volume');
        render(<RobotScreen />);
        const stub = screen.getByTestId('levels-stub');
        expect(stub.getAttribute('data-pan')).toBe('0');
        expect(stub.getAttribute('data-pan-auto')).toBe('true');
      });

      it('wires onPanChange to applyPan with the latest robot and the display number', () => {
        const robot = makeRobot('r1', { pan: 0.1, panAuto: false });
        selectRobot(robot, 'volume');
        const spy = vi.spyOn(robotOptionsActions, 'applyPan').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-pan'));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(robot, localeId, 40);
      });

      it.each([
        ['probe-pan-auto-off', false],
        ['probe-pan-auto-on', true],
      ] as const)('%s wires onPanAutoChange to applyPanAuto with the latest robot', (button, auto) => {
        const robot = makeRobot('r1', { panAuto: !auto });
        selectRobot(robot, 'volume');
        const spy = vi.spyOn(robotOptionsActions, 'applyPanAuto').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText(button));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(robot, localeId, auto);
      });

      it('the handlers read the latest robot, not the one from the first render', () => {
        const robot = makeRobot('r1', { pan: 0, panAuto: true });
        selectRobot(robot, 'volume');
        const spy = vi.spyOn(robotOptionsActions, 'applyPan').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { panAuto: false, pan: 0.5 }));
        fireEvent.click(screen.getByText('probe-pan'));
        expect(spy.mock.calls[0][0]).toMatchObject({ id: 'r1', pan: 0.5, panAuto: false });
      });

      it('a Pan edit never touches a swell (pan is not a swell attribute)', () => {
        selectRobot(makeRobot('r1', { panAuto: false }), 'volume');
        vi.spyOn(robotOptionsActions, 'applyPan').mockImplementation(() => {});
        vi.spyOn(robotOptionsActions, 'applyPanAuto').mockImplementation(() => {});
        const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-pan'));
        fireEvent.click(screen.getByText('probe-pan-auto-on'));
        expect(cancel).not.toHaveBeenCalled();
      });

      it('livePan stays undefined until the engine writes a first readout', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        expect(screen.getByTestId('levels-stub').hasAttribute('data-live-pan')).toBe(false);
      });

      it('an Auto robot shows the engine readout: a setPan for it reaches the section as livePan', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0.3));
        expect(screen.getByTestId('levels-stub').getAttribute('data-live-pan')).toBe('0.3');
        act(() => useRobotPanReadoutStore.getState().setPan('r1', -0.45));
        expect(screen.getByTestId('levels-stub').getAttribute('data-live-pan')).toBe('-0.45');
      });

      it('a readout that was already there when the screen mounts is shown straight away', () => {
        useRobotPanReadoutStore.getState().setPan('r1', 0.2);
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        expect(screen.getByTestId('levels-stub').getAttribute('data-live-pan')).toBe('0.2');
      });

      it('a readout of exactly 0 (dead centre) is passed through, not dropped as falsy', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0.25));
        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0));
        expect(screen.getByTestId('levels-stub').getAttribute('data-live-pan')).toBe('0');
      });

      it('another robot readout never reaches this robot section and does not re-render it', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        const before = levelsStub.renders;
        act(() => useRobotPanReadoutStore.getState().setPan('r2', 0.4));
        expect(levelsStub.renders).toBe(before);
        expect(screen.getByTestId('levels-stub').hasAttribute('data-live-pan')).toBe(false);
      });

      it('a manual robot never receives livePan, even with a stale readout in the store', () => {
        useRobotPanReadoutStore.getState().setPan('r1', 0.4);
        selectRobot(makeRobot('r1', { panAuto: false, pan: 0.9 }), 'volume');
        render(<RobotScreen />);
        expect(screen.getByTestId('levels-stub').hasAttribute('data-live-pan')).toBe(false);
      });

      it('a manual robot readout write does not re-render the section or the screen at all', () => {
        selectRobot(makeRobot('r1', { panAuto: false, pan: 0.9 }), 'volume');
        let renders = 0;
        render(
          <Profiler id="robot" onRender={() => renders++}>
            <RobotScreen />
          </Profiler>,
        );
        const before = renders;
        const sectionBefore = levelsStub.renders;
        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0.1));
        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0.2));
        expect(renders).toBe(before);
        expect(levelsStub.renders).toBe(sectionBefore);
      });

      it('flipping Auto off hides the readout at once, and flipping it back shows the latest write', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0.3));
        expect(screen.getByTestId('levels-stub').getAttribute('data-live-pan')).toBe('0.3');

        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { panAuto: false, pan: 0.3 }));
        expect(screen.getByTestId('levels-stub').hasAttribute('data-live-pan')).toBe(false);

        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { panAuto: true }));
        expect(screen.getByTestId('levels-stub').getAttribute('data-live-pan')).toBe('0.3');
      });

      it('an Auto readout write re-renders the Levels section once and nothing else on the screen', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        const sectionBefore = levelsStub.renders;
        const columnBefore = capturedRadioSchemas.length; // the avatar column's company radio renders with its column

        act(() => useRobotPanReadoutStore.getState().setPan('r1', 0.3));

        expect(levelsStub.renders).toBe(sectionBefore + 1);
        expect(capturedRadioSchemas.length).toBe(columnBefore);
      });

      it('the Pan handlers keep their identity across an unrelated robot change (a battery tick), and the section does not re-render', () => {
        selectRobot(makeRobot('r1', { panAuto: true }), 'volume');
        render(<RobotScreen />);
        const first = levelsStub.last!;
        const sectionBefore = levelsStub.renders;

        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 10 }));

        expect(levelsStub.last!.onPanChange).toBe(first.onPanChange);
        expect(levelsStub.last!.onPanAutoChange).toBe(first.onPanAutoChange);
        expect(levelsStub.last!.onVolumeChange).toBe(first.onVolumeChange);
        expect(levelsStub.renders).toBe(sectionBefore);
      });
    });
  });

  describe('Composition (CompositionRhythmMelodySection, CompositionDetailsSection)', () => {
    it('derives its value from the robot', () => {
      selectRobot(makeRobot(), 'melody');
      render(<RobotScreen />);
      const stub = screen.getByTestId('composition-stub');
      expect(stub.getAttribute('data-density')).toBe('42');
      expect(stub.getAttribute('data-pitch-repeat')).toBe('33');
    });

    it.each([
      ['probe-density', 'applyDensity', 77],
      ['probe-motif-length', 'applyMotifLength', 6],
      ['probe-pitch-repeat', 'applyPitchRepeat', 88],
      ['probe-octave-min', 'applyOctaveMin', 4],
      ['probe-octave-max', 'applyOctaveMax', 6],
      ['probe-note-variance', 'applyNoteVariance', 0],
    ] as const)('%s calls %s', (button, action, value) => {
      const robot = makeRobot();
      // The octave sliders moved to Details (control layout Task 14); the rest are Rhythm & Melody's, the default.
      selectRobot(robot, 'melody', button.startsWith('probe-octave') ? 'details' : null);
      const spy = vi.spyOn(robotOptionsActions, action).mockImplementation(() => {});
      render(<RobotScreen />);
      fireEvent.click(screen.getByText(button));
      expect(spy).toHaveBeenCalledWith(robot, localeId, value);
    });

    // Max Intensity (docs/specs/MELODY_JOURNEY.md §1.9, §1.10; roadmap 92 Tasks 16, 30), in Development's place. HOW_BUSY
    // Task 34 (docs/specs/HOW_BUSY.md §1.13): the Journey control beside it is gone, so the screen hands the section
    // neither a journey value nor its handler. Task 38 took the field off the robot.
    describe('Max Intensity, and no Journey (HOW_BUSY Task 34)', () => {
      const stubAttr = (name: string) => screen.getByTestId('composition-stub').getAttribute(name);
      const stored = () => useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;

      it("passes the robot's own max intensity, and neither a journey value nor a journey handler", () => {
        selectRobot(makeRobot('r1', { journeyMaxIntensity: 9 }), 'melody');
        render(<RobotScreen />);
        expect(stubAttr('data-journey-max-intensity')).toBe('9');
        expect(stubAttr('data-has-journey')).toBe('false');
        expect(stubAttr('data-has-journey-handler')).toBe('false');
      });

      it('passes 0 for a robot with no max intensity, and no journey value', () => {
        selectRobot(makeRobot('r1'), 'melody');
        render(<RobotScreen />);
        expect(stubAttr('data-journey-max-intensity')).toBe('0');
        expect(stubAttr('data-has-journey')).toBe('false');
      });

      it('moving Max Intensity writes robot.journeyMaxIntensity, and regenerates nothing', () => {
        selectRobot(makeRobot('r1', { journeyMaxIntensity: 0 }), 'melody');
        const melodyBefore = stored().melody;
        const engine = vi.spyOn(AudioEngine, 'registerRobotMelody');
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-journey-max-intensity'));
        expect(stored().journeyMaxIntensity).toBe(11);
        expect(stored().melody).toBe(melodyBefore);
        expect(engine).not.toHaveBeenCalled();
        expect(stubAttr('data-journey-max-intensity')).toBe('11');
      });

      it('the Max Intensity handler calls its apply with the latest robot', () => {
        selectRobot(makeRobot('r1', { journeyMaxIntensity: 3 }), 'melody');
        const maxIntensity = vi.spyOn(robotOptionsActions, 'applyJourneyMaxIntensity').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { pitchRepeat: 12 }));
        fireEvent.click(screen.getByText('probe-journey-max-intensity'));
        expect(maxIntensity).toHaveBeenCalledTimes(1);
        expect(maxIntensity.mock.calls[0][0]).toMatchObject({ id: 'r1', pitchRepeat: 12 });
        expect(maxIntensity.mock.calls[0].slice(1)).toEqual([localeId, 11]);
      });
    });

    // docs/specs/COMPANY_MELODY.md §1.9 (docs/tasks/COMPANY_MELODY.md Task 18): the screen asks seatsAt over the same
    // roster the engine reads whether the robot sings a chair, and hands both halves `chair`. A boolean selector: a seat
    // flip re-renders, a battery tick does not.
    describe('the chair (company melody Task 18)', () => {
      const chairOf = () => screen.getByTestId('composition-stub').getAttribute('data-chair');
      const OUT = { docking: 'active', activity: 'working' } as const;
      const HOME = { docking: 'docked', activity: 'offstage' } as const;
      /** A company of `size` members (m1, m2, ...) in roster order with the given states, plus a freelancer f1 out. */
      function seedCompany(states: readonly (typeof OUT | typeof HOME)[]) {
        states.forEach((state, i) => useLocaleStore.getState().addRobot(localeId, makeRobot(`m${i + 1}`, { companyId: 'c1', ...state })));
        useLocaleStore.getState().addRobot(localeId, makeRobot('f1', OUT));
      }
      const select = (id: string, subsection: RobotSubsection | null = null) => {
        useUIStore.getState().selectRobot(id);
        useUIStore.getState().setSelectedSection('melody');
        useUIStore.getState().setSelectedSubsection(subsection);
      };

      it.each([
        ['the second of two out is a chair', 2, 'm2', 'true'],
        ['the third of three out is a chair', 3, 'm3', 'true'],
        ['the lead is no chair', 2, 'm1', 'false'],
        ['the fourth of four out, a later lead, is no chair', 4, 'm4', 'false'],
        ['a freelancer is no chair', 2, 'f1', 'false'],
      ] as const)('Rhythm & Melody: %s', (_name, size, id, expected) => {
        seedCompany(Array.from({ length: size }, () => OUT));
        select(id);
        render(<RobotScreen />);
        expect(chairOf()).toBe(expected);
      });

      it('Details gets the same answer: true for a chair, false for its lead', () => {
        seedCompany([OUT, OUT]);
        select('m2', 'details');
        const chair = render(<RobotScreen />);
        expect(screen.getByTestId('composition-stub').getAttribute('data-half')).toBe('details');
        expect(chairOf()).toBe('true');
        chair.unmount();
        select('m1', 'details');
        render(<RobotScreen />);
        expect(chairOf()).toBe('false');
      });

      it('a member home in its station is not out: the second of two, its lead home, is no chair', () => {
        seedCompany([HOME, OUT]);
        select('m2');
        render(<RobotScreen />);
        expect(chairOf()).toBe('false');
      });

      it('a store write that docks the lead into charging flips its chair to false on the next render', () => {
        seedCompany([OUT, OUT]);
        select('m2');
        render(<RobotScreen />);
        expect(chairOf()).toBe('true');
        act(() => useLocaleStore.getState().updateRobot(localeId, 'm1', HOME));
        expect(chairOf()).toBe('false');
      });

      it('a store write that lands a member out ahead of it flips it to true', () => {
        seedCompany([HOME, OUT]);
        select('m2');
        render(<RobotScreen />);
        expect(chairOf()).toBe('false');
        act(() => useLocaleStore.getState().updateRobot(localeId, 'm1', OUT));
        expect(chairOf()).toBe('true');
      });

      it('a battery tick on another robot does not re-render the screen or the section, a chair selected', () => {
        seedCompany([OUT, OUT, OUT]);
        select('m2');
        let renders = 0;
        render(
          <Profiler id="robot" onRender={() => renders++}>
            <RobotScreen />
          </Profiler>,
        );
        const before = { screen: renders, section: compositionStub.renders };
        act(() => useLocaleStore.getState().updateRobot(localeId, 'm3', { batteryLevel: 10 }));
        act(() => useLocaleStore.getState().updateRobot(localeId, 'm1', { batteryLevel: 11 }));
        expect(renders).toBe(before.screen);
        expect(compositionStub.renders).toBe(before.section);
        expect(chairOf()).toBe('true');
      });
    });

    // docs/specs/THE_SINGER.md §1.12 (docs/tasks/THE_SINGER.md Task 43): the screen asks `useIsSinging` whether the robot
    // is the singer of the section playing, and hands both halves `singing`. It follows the store.
    describe('the singer (the singer Task 43)', () => {
      const singingOf = () => screen.getByTestId('composition-stub').getAttribute('data-singing');
      /** The section playing, its singers as given. */
      const layTune = (singers: { id: string; sings?: boolean }[]) =>
        act(() => {
          useLocaleStore.getState().setLocaleData(localeId, {
            song: {
              songIndex: 0,
              section: {
                index: 0, start: 0, bars: 16, hold: 2, map: [50, 50], take: 1, groups: [],
                singers: singers.map((s) => ({ cast: 'main', from: 0, to: 15, ...s })),
              },
            },
          } as unknown as Partial<Locale>);
        });
      const select = (id: string, subsection: RobotSubsection | null = null) => {
        useUIStore.getState().selectRobot(id);
        useUIStore.getState().setSelectedSection('melody');
        useUIStore.getState().setSelectedSubsection(subsection);
      };
      // Two robots and no song: the locale's song outlives the suite's own reset, so it is cleared here.
      const seed = (subsection: RobotSubsection | null = null) => {
        useLocaleStore.getState().setLocaleData(localeId, { song: undefined } as unknown as Partial<Locale>);
        useLocaleStore.getState().addRobot(localeId, makeRobot('s1'));
        useLocaleStore.getState().addRobot(localeId, makeRobot('s2'));
        select('s1', subsection);
      };
      afterEach(() => {
        useLocaleStore.getState().setLocaleData(localeId, { song: undefined } as unknown as Partial<Locale>);
      });

      it('Rhythm & Melody: true for the singer of the section playing, false for a robot on its own melody', () => {
        seed();
        layTune([{ id: 's1', sings: true }, { id: 's2' }]);
        const singer = render(<RobotScreen />);
        expect(singingOf()).toBe('true');
        singer.unmount();
        select('s2');
        render(<RobotScreen />);
        expect(singingOf()).toBe('false');
      });

      it('Details gets the same answer', () => {
        seed('details');
        layTune([{ id: 's1', sings: true }]);
        render(<RobotScreen />);
        expect(screen.getByTestId('composition-stub').getAttribute('data-half')).toBe('details');
        expect(singingOf()).toBe('true');
      });

      it('false with no song laid', () => {
        seed();
        render(<RobotScreen />);
        expect(singingOf()).toBe('false');
      });

      it('the next section laid with another singer flips the dim on the open screen', () => {
        seed();
        layTune([{ id: 's1', sings: true }]);
        render(<RobotScreen />);
        expect(singingOf()).toBe('true');
        layTune([{ id: 's2', sings: true }]);
        expect(singingOf()).toBe('false');
        layTune([{ id: 's1', sings: true }]);
        expect(singingOf()).toBe('true');
      });
    });

    // The dev-only Click Track, back on the robot screen (one music clock, Task 10a).
    describe('Click Track', () => {
      it("passes the robot's own flag, and false when the field is absent", () => {
        selectRobot(makeRobot('r1', { clickTrackActive: true }), 'melody');
        const on = render(<RobotScreen />);
        expect(screen.getByTestId('composition-stub').getAttribute('data-click-track')).toBe('true');
        on.unmount();

        selectRobot(makeRobot('r2'), 'melody');
        render(<RobotScreen />);
        expect(screen.getByTestId('composition-stub').getAttribute('data-click-track')).toBe('false');
      });

      it('wires the flip to applyClickTrackActive with the robot and the new state, once, and regenerates nothing', () => {
        const robot = makeRobot();
        selectRobot(robot, 'melody');
        const click = vi.spyOn(robotOptionsActions, 'applyClickTrackActive').mockImplementation(() => {});
        const density = vi.spyOn(robotOptionsActions, 'applyDensity').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-click-track'));
        expect(click).toHaveBeenCalledTimes(1);
        expect(click).toHaveBeenCalledWith(robot, localeId, true);
        expect(density).not.toHaveBeenCalled();
      });
    });

    // docs/tasks/ROBOT_PERFORMANCE.md Task 10: the screen passes the robot's Rests and Accents (0 when absent) and wires two handlers.
    describe('Rests and Accents (Robot Performance Task 10)', () => {
      const selectRobot = onSub('details');
      const stub = () => screen.getByTestId('composition-stub');

      it("derives rests and accents from the robot's own fields", () => {
        selectRobot(makeRobot('r1', { rests: 35, accents: 80 }), 'melody');
        render(<RobotScreen />);
        expect(stub().getAttribute('data-rests')).toBe('35');
        expect(stub().getAttribute('data-accents')).toBe('80');
      });

      it('a robot with the fields absent reaches the section as 0 and 0, the neutral Rests and Accents', () => {
        selectRobot(makeRobot(), 'melody');
        render(<RobotScreen />);
        expect(stub().getAttribute('data-rests')).toBe('0');
        expect(stub().getAttribute('data-accents')).toBe('0');
      });

      it('a robot at 100 reaches the section as 100 (the far end is a value too)', () => {
        selectRobot(makeRobot('r1', { rests: 100, accents: 100 }), 'melody');
        render(<RobotScreen />);
        expect(stub().getAttribute('data-rests')).toBe('100');
        expect(stub().getAttribute('data-accents')).toBe('100');
      });

      it('follows the store: a Rests edited elsewhere reaches the section, and Accents stays', () => {
        selectRobot(makeRobot('r1', { rests: 10, accents: 20 }), 'melody');
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { rests: 60 }));
        expect(stub().getAttribute('data-rests')).toBe('60');
        expect(stub().getAttribute('data-accents')).toBe('20');
      });

      it('wires onRestsChange to applyRests with the robot and the number, once, and calls neither applyAccents nor applyDensity', () => {
        const robot = makeRobot('r1', { rests: 10 });
        selectRobot(robot, 'melody');
        const rests = vi.spyOn(robotOptionsActions, 'applyRests').mockImplementation(() => {});
        const accents = vi.spyOn(robotOptionsActions, 'applyAccents').mockImplementation(() => {});
        const density = vi.spyOn(robotOptionsActions, 'applyDensity').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-rests'));
        expect(rests).toHaveBeenCalledTimes(1);
        expect(rests).toHaveBeenCalledWith(robot, localeId, 100);
        expect(accents).not.toHaveBeenCalled();
        expect(density).not.toHaveBeenCalled();
      });

      it('wires onAccentsChange to applyAccents with the robot and the number, once, and calls neither applyRests nor applyDensity', () => {
        const robot = makeRobot('r1', { accents: 10 });
        selectRobot(robot, 'melody');
        const rests = vi.spyOn(robotOptionsActions, 'applyRests').mockImplementation(() => {});
        const accents = vi.spyOn(robotOptionsActions, 'applyAccents').mockImplementation(() => {});
        const density = vi.spyOn(robotOptionsActions, 'applyDensity').mockImplementation(() => {});
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-accents'));
        expect(accents).toHaveBeenCalledTimes(1);
        expect(accents).toHaveBeenCalledWith(robot, localeId, 100);
        expect(rests).not.toHaveBeenCalled();
        expect(density).not.toHaveBeenCalled();
      });

      it('the handlers read the latest robot, not the one from the first render', () => {
        selectRobot(makeRobot('r1', { rests: 10, accents: 10 }), 'melody');
        const rests = vi.spyOn(robotOptionsActions, 'applyRests').mockImplementation(() => {});
        const accents = vi.spyOn(robotOptionsActions, 'applyAccents').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { rests: 55, accents: 66 }));
        fireEvent.click(screen.getByText('probe-rests'));
        fireEvent.click(screen.getByText('probe-accents'));
        expect(rests.mock.calls[0][0]).toMatchObject({ id: 'r1', rests: 55, accents: 66 });
        expect(accents.mock.calls[0][0]).toMatchObject({ id: 'r1', rests: 55, accents: 66 });
      });

      it('the handlers keep their identity across an unrelated robot change, and the section does not re-render', () => {
        selectRobot(makeRobot('r1', { rests: 10, accents: 20 }), 'melody');
        render(<RobotScreen />);
        const first = compositionStub.last!;
        const before = compositionStub.renders;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 10 }));
        expect(compositionStub.last!.onRestsChange).toBe(first.onRestsChange);
        expect(compositionStub.last!.onAccentsChange).toBe(first.onAccentsChange);
        expect(compositionStub.renders).toBe(before);
      });

      // The real actions, nothing mocked but the engine: Rests / Accents change the registered melody's stamps and
      // never its notes (docs/specs/ROBOT_PERFORMANCE.md §1.2).
      describe('with the real actions', () => {
        type RegisteredEvent = { startStep: number; length: string; noteIndex: number; octave: number; rest?: number; mark?: string };
        const seeded = () => makeRobot('r1', { compositionSeed: 20261015, rhythmicDensity: 80, octaveRange: [3, 4] });
        // Event ids are fresh UUIDs on every generation, so the notes are compared by what they sound, not by id.
        const notes = (melody: RegisteredEvent[]) =>
          melody.map((e) => [e.startStep, e.length, e.noteIndex, e.octave]);

        it('a Rests drag registers a rested melody with the very same notes', () => {
          const robot = seeded();
          selectRobot(robot, 'melody');
          const register = vi.spyOn(AudioEngine, 'registerRobotMelody').mockImplementation(() => {});
          render(<RobotScreen />);
          robotOptionsActions.applyRests(robot, localeId, 0); // the plain melody to compare against
          fireEvent.click(screen.getByText('probe-rests')); // rests 100
          const [plain, rested] = register.mock.calls.map((call) => call[1] as RegisteredEvent[]);
          expect(plain.length).toBeGreaterThan(0);
          expect(plain.every((e) => e.rest === undefined)).toBe(true);
          expect(rested.every((e) => e.rest !== undefined && e.rest >= 0.25 && e.rest <= 0.75)).toBe(true);
          expect(notes(rested)).toEqual(notes(plain));
        });

        it('an Accents drag registers a marked melody with the very same notes, and leaves rests alone', () => {
          const robot = seeded();
          selectRobot(robot, 'melody');
          const register = vi.spyOn(AudioEngine, 'registerRobotMelody').mockImplementation(() => {});
          render(<RobotScreen />);
          robotOptionsActions.applyAccents(robot, localeId, 0);
          fireEvent.click(screen.getByText('probe-accents')); // accents 100
          const [plain, marked] = register.mock.calls.map((call) => call[1] as RegisteredEvent[]);
          expect(plain.every((e) => e.mark === undefined)).toBe(true);
          expect(marked.every((e) => e.mark !== undefined)).toBe(true);
          expect(marked.every((e) => e.rest === undefined)).toBe(true);
          expect(notes(marked)).toEqual(notes(plain));
        });

        it('the store keeps the new value after a drag', () => {
          selectRobot(seeded(), 'melody');
          vi.spyOn(AudioEngine, 'registerRobotMelody').mockImplementation(() => {});
          render(<RobotScreen />);
          fireEvent.click(screen.getByText('probe-rests'));
          fireEvent.click(screen.getByText('probe-accents'));
          const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
          expect([stored.rests, stored.accents]).toEqual([100, 100]);
        });
      });
    });
  });

  describe('Envelope (EnvelopeContourSection, EnvelopeCharacterSection)', () => {
    it("derives its value from audioAttributes.adsr and wires onChange to applyAdsr", () => {
      const robot = makeRobot();
      selectRobot(robot, 'envelope');
      const spy = vi.spyOn(robotOptionsActions, 'applyAdsr').mockImplementation(() => {});
      render(<RobotScreen />);
      expect(screen.getByTestId('envelope-stub').getAttribute('data-attack')).toBe('0.01');
      fireEvent.click(screen.getByText('probe-adsr'));
      expect(spy).toHaveBeenCalledWith(robot, localeId, { attack: 0.9, decay: 0.1, sustain: 0.5, release: 0.2 });
    });

    it('an ADSR edit interrupts a swell on exactly the changed fields', () => {
      selectRobot(makeRobot(), 'envelope');
      vi.spyOn(robotOptionsActions, 'applyAdsr').mockImplementation(() => {});
      const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-adsr')); // decay stays 0.1
      expect(cancel).toHaveBeenCalledWith('r1', 'adsr.attack');
      expect(cancel).toHaveBeenCalledWith('r1', 'adsr.sustain');
      expect(cancel).toHaveBeenCalledWith('r1', 'adsr.release');
      expect(cancel).not.toHaveBeenCalledWith('r1', 'adsr.decay');
    });

    describe('Portamento and the shape radios (Robot Articulation Task 8)', () => {
      const selectRobot = onSub('envelopeCharacter');
      it('passes the stored portamento to the drawer, and 0 for a robot that has none', () => {
        selectRobot(makeRobot('r1', { audioAttributes: { ...makeRobot().audioAttributes, portamento: 0.3 } }), 'envelope');
        const first = render(<RobotScreen />);
        expect(screen.getByTestId('envelope-stub').getAttribute('data-portamento')).toBe('0.3');
        first.unmount();
        useLocaleStore.getState().setLocaleData(localeId, { robots: [], companies: [] } as unknown as Partial<Locale>);
        selectRobot(makeRobot('r2'), 'envelope');
        render(<RobotScreen />);
        expect(screen.getByTestId('envelope-stub').getAttribute('data-portamento')).toBe('0');
      });

      it('a Portamento edit calls applyPortamento with the robot, the locale and the seconds, and nothing else', () => {
        const robot = makeRobot();
        selectRobot(robot, 'envelope');
        const portamento = vi.spyOn(robotOptionsActions, 'applyPortamento').mockImplementation(() => {});
        const adsr = vi.spyOn(robotOptionsActions, 'applyAdsr').mockImplementation(() => {});
        const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-portamento'));
        expect(portamento).toHaveBeenCalledTimes(1);
        expect(portamento).toHaveBeenCalledWith(robot, localeId, 0.7);
        expect(adsr).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled(); // portamento is not a swell attribute
      });

      it('a Portamento edit reads the live robot, not the one the render closed over', () => {
        selectRobot(makeRobot(), 'envelope');
        const portamento = vi.spyOn(robotOptionsActions, 'applyPortamento').mockImplementation(() => {});
        render(<RobotScreen />);
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { name: 'Renamed' }));
        fireEvent.click(screen.getByText('probe-portamento'));
        expect((portamento.mock.calls[0][0] as Robot).name).toBe('Renamed');
      });

      it('a shape edit goes to applyAdsr with the curve and the other ADSR fields, and interrupts no swell', () => {
        const robot = makeRobot();
        selectRobot(robot, 'envelope');
        const spy = vi.spyOn(robotOptionsActions, 'applyAdsr').mockImplementation(() => {});
        const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
        render(<RobotScreen />);
        fireEvent.click(screen.getByText('probe-attack-curve'));
        expect(spy).toHaveBeenCalledWith(robot, localeId, { ...robot.audioAttributes.adsr, attackCurve: 'bounce' });
        expect(cancel).not.toHaveBeenCalled(); // only a/d/s/r swell; a curve name is not one
      });

      it('the drawer handlers keep their identity, and the drawer does not re-render, across an unrelated robot change', () => {
        selectRobot(makeRobot(), 'envelope');
        render(<RobotScreen />);
        const first = envelopeStub.last!;
        expect(first.onPortamentoChange).toBeTypeOf('function'); // not a vacuous undefined === undefined
        const before = envelopeStub.renders;
        act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 10 }));
        expect(envelopeStub.last!.onChange).toBe(first.onChange);
        expect(envelopeStub.last!.onPortamentoChange).toBe(first.onPortamentoChange);
        expect(envelopeStub.renders).toBe(before);
      });

      it('a Portamento change in the store re-renders the drawer with the new value', () => {
        selectRobot(makeRobot(), 'envelope');
        render(<RobotScreen />);
        const before = envelopeStub.renders;
        // The stored audioAttributes spread, so adsr keeps its identity: only portamento can move the drawer.
        act(() => {
          const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
          useLocaleStore.getState().updateRobot(localeId, 'r1', { audioAttributes: { ...stored.audioAttributes, portamento: 1.2 } });
        });
        expect(envelopeStub.renders).toBeGreaterThan(before);
        expect(screen.getByTestId('envelope-stub').getAttribute('data-portamento')).toBe('1.2');
      });
    });
  });

  describe('Source (SignatureArrayLayer)', () => {
    it.each([
      ['baselineOscillator', 0, 'sine'],
      ['coaxialOscillator', 1, 'square'],
      ['harmonicOscillator', 2, 'triangle'],
    ] as const)('%s is bound to layer %i', (subsection, idx, type) => {
      selectRobot(makeRobot(), 'source', subsection);
      render(<RobotScreen />);
      expect(screen.getByTestId(`signature-array-layer-stub-${idx}`).getAttribute('data-type')).toBe(type);
    });

    it('a layer param edit goes to applyLayersContinuous, keeping the other layers, and interrupts its swell', () => {
      const robot = makeRobot();
      selectRobot(robot, 'source', 'coaxialOscillator');
      const apply = vi.spyOn(robotOptionsActions, 'applyLayersContinuous').mockImplementation(() => {});
      const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-layer-gain-1'));
      expect(apply).toHaveBeenCalledWith(robot, localeId, [
        { type: 'sine', gain: 1, detune: 0, phase: 0 },
        { type: 'square', gain: 0.5, detune: 5, phase: 10, pulseWidth: 0.4 },
        { type: 'triangle', gain: 0.6, detune: -5, phase: 20 },
      ]);
      expect(cancel).toHaveBeenCalledWith(robot.id, 'layer1.gain');
    });

    it('a layer type change goes to applyLayersStructural', () => {
      const robot = makeRobot();
      selectRobot(robot, 'source', 'harmonicOscillator');
      const apply = vi.spyOn(robotOptionsActions, 'applyLayersStructural').mockImplementation(() => {});
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-layer-type-2'));
      expect(apply).toHaveBeenCalledWith(robot, localeId, [
        { type: 'sine', gain: 1, detune: 0, phase: 0 },
        { type: 'square', gain: 0.8, detune: 5, phase: 10, pulseWidth: 0.4 },
        { type: 'sawtooth', gain: 0.6, detune: -5, phase: 20 },
      ]);
    });

    it("a layer's LFO lane change goes to applyLayerLfoLink", () => {
      const robot = makeRobot();
      selectRobot(robot, 'source', 'coaxialOscillator');
      const spy = vi.spyOn(robotOptionsActions, 'applyLayerLfoLink').mockImplementation(() => {});
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-layer-lfo-1'));
      expect(spy).toHaveBeenCalledWith(robot, localeId, 'layer1.gain', { lane: 'a', depth: 0 });
    });

    it('a robot with fewer layers renders no panel for a missing one', () => {
      const robot = makeRobot();
      selectRobot({ ...robot, audioAttributes: { ...robot.audioAttributes, layers: [robot.audioAttributes.layers![0]] } }, 'source', 'harmonicOscillator');
      render(<RobotScreen />);
      expect(mounted()).toEqual([]);
    });

    it('renders no held-off note while the Audio Load dial holds filter links off (robot layers never are)', () => {
      useAudioStore.setState({ filterLinksHeldOff: true });
      selectRobot(makeRobot(), 'source');
      render(<RobotScreen />);
      expect(screen.queryByText('Held off by Audio Load')).toBeNull();
    });
  });

  describe('Source → Filter (Robot Articulation Task 9)', () => {
    const withAudio = (extra: Partial<Robot['audioAttributes']>, robotOverrides: Partial<Robot> = {}) => {
      const base = makeRobot();
      return makeRobot('r1', { ...robotOverrides, audioAttributes: { ...base.audioAttributes, ...extra } });
    };
    const drawer = () => screen.getByTestId('bus-filter-drawer-stub');

    it('picking the Filter sub-tab writes busFilter and mounts only the filter drawer', () => {
      selectRobot(makeRobot());
      render(<RobotScreen />);
      pick(FILTER);
      expect(useUIStore.getState().selectedSubsection).toBe('busFilter');
      expect(mounted()).toEqual(['bus-filter-drawer-stub']);
    });

    it('sits in the Spectral trait with the other Source sub-tabs', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      const { container } = render(<RobotScreen />);
      const wrapper = container.querySelector('.robot-screen__section') as HTMLElement;
      const expected = getTraitColorStyle('spectral') as Record<string, string>;
      expect(wrapper.style.getPropertyValue('--color-accent-a')).toBe(expected['--color-accent-a']);
      expect(wrapper.contains(drawer())).toBe(true);
    });

    it('shows a robot with none of the new fields as Q 1, lowpass and an unlinked Cutoff', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      expect(drawer().getAttribute('data-q')).toBe('1');
      expect(drawer().getAttribute('data-type')).toBe('lowpass');
      expect(drawer().getAttribute('data-lane')).toBe('off');
      expect(filterStub.last!.value).toMatchObject({ lfoLink: DEFAULT_LFO_LINK['bus.frequency'] });
    });

    it('shows the stored cutoff, resonance, type and link', () => {
      const robot = withAudio({ filterFreq: 900, filterQ: 4, filterType: 'bandpass' }, { lfoLinks: { ...makeRobot().lfoLinks, 'bus.frequency': { lane: 'b', depth: 40 } } as Robot['lfoLinks'] });
      selectRobot(robot, 'source', 'busFilter');
      render(<RobotScreen />);
      expect(drawer().getAttribute('data-freq')).toBe('900');
      expect(drawer().getAttribute('data-q')).toBe('4');
      expect(drawer().getAttribute('data-type')).toBe('bandpass');
      expect(drawer().getAttribute('data-lane')).toBe('b');
      expect(drawer().getAttribute('data-depth')).toBe('40');
    });

    it('resolves the "no filter" sentinel (filterFreq 0) to the open top of the band, not 0 Hz', () => {
      selectRobot(withAudio({ filterFreq: 0 }), 'source', 'busFilter');
      render(<RobotScreen />);
      expect(drawer().getAttribute('data-freq')).toBe('20000');
    });

    it('falls back to the default link for a robot whose lfoLinks lack the bus target', () => {
      const robot = withAudio({}, { lfoLinks: {} as Robot['lfoLinks'] });
      selectRobot(robot, 'source', 'busFilter');
      render(<RobotScreen />);
      expect(filterStub.last!.value).toMatchObject({ lfoLink: DEFAULT_LFO_LINK['bus.frequency'] });
      expect((filterStub.last!.value as { lfoLink: unknown }).lfoLink).toBe(DEFAULT_LFO_LINK['bus.frequency']);
    });

    it.each([
      ['probe-cutoff', { filterFreq: 640 }],
      ['probe-resonance', { filterQ: 6 }],
      ['probe-filter-type', { filterType: 'bandpass' }],
    ])('%s goes to applyBusFilter with the robot, the locale and that one field, and interrupts no swell', (probe, patch) => {
      const robot = makeRobot();
      selectRobot(robot, 'source', 'busFilter');
      const spy = vi.spyOn(robotOptionsActions, 'applyBusFilter').mockImplementation(() => {});
      const cancel = vi.spyOn(audioSwells, 'cancelSwellForRobotAttribute');
      render(<RobotScreen />);
      fireEvent.click(screen.getByText(probe));
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(robot, localeId, patch);
      expect(cancel).not.toHaveBeenCalled(); // the filter has no swell attribute
    });

    it('a link edit goes to applyLayerLfoLink for bus.frequency, and not to applyBusFilter', () => {
      const robot = makeRobot();
      selectRobot(robot, 'source', 'busFilter');
      const link = vi.spyOn(robotOptionsActions, 'applyLayerLfoLink').mockImplementation(() => {});
      const bus = vi.spyOn(robotOptionsActions, 'applyBusFilter').mockImplementation(() => {});
      render(<RobotScreen />);
      fireEvent.click(screen.getByText('probe-filter-link'));
      expect(link).toHaveBeenCalledTimes(1);
      expect(link).toHaveBeenCalledWith(robot, localeId, 'bus.frequency', { ...DEFAULT_LFO_LINK['bus.frequency'], lane: 'c' });
      expect(bus).not.toHaveBeenCalled();
    });

    it('an edit reads the live robot, not the one the render closed over', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      const spy = vi.spyOn(robotOptionsActions, 'applyBusFilter').mockImplementation(() => {});
      render(<RobotScreen />);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { name: 'Renamed' }));
      fireEvent.click(screen.getByText('probe-cutoff'));
      expect((spy.mock.calls[0][0] as Robot).name).toBe('Renamed');
    });

    it('passes heldOff from the Audio Load dial, and follows it as it flips', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      expect(drawer().getAttribute('data-held-off')).toBe('false');
      act(() => useAudioStore.setState({ busFilterLinksHeldOff: true }));
      expect(drawer().getAttribute('data-held-off')).toBe('true');
      act(() => useAudioStore.setState({ busFilterLinksHeldOff: false }));
      expect(drawer().getAttribute('data-held-off')).toBe('false');
    });

    it('reads the robot bus-filter flag, not the global filter flag (Robot Articulation T14b)', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      act(() => useAudioStore.setState({ filterLinksHeldOff: true }));
      expect(drawer().getAttribute('data-held-off')).toBe('false'); // the budget system sets the bus flag too whenever it sets this one
      act(() => useAudioStore.setState({ filterLinksHeldOff: false }));
    });

    it('the stored link survives a hold: the drawer is handed the real lane and depth while heldOff', () => {
      const robot = makeRobot('r1', { lfoLinks: { 'bus.frequency': { lane: 'd', depth: 70 } } as Robot['lfoLinks'] });
      useAudioStore.setState({ busFilterLinksHeldOff: true });
      selectRobot(robot, 'source', 'busFilter');
      render(<RobotScreen />);
      expect(drawer().getAttribute('data-held-off')).toBe('true');
      expect(drawer().getAttribute('data-lane')).toBe('d');
      expect(drawer().getAttribute('data-depth')).toBe('70');
    });

    it('does not pass disabled: a robot is always editable', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      expect(drawer().getAttribute('data-disabled')).toBe('false');
    });

    it('the drawer handlers keep their identity, and the drawer does not re-render, across an unrelated robot change', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      const first = filterStub.last!;
      expect(first.onChange).toBeTypeOf('function'); // not a vacuous undefined === undefined
      expect(first.onLfoLinkChange).toBeTypeOf('function');
      const before = filterStub.renders;
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 10 }));
      expect(filterStub.last!.onChange).toBe(first.onChange);
      expect(filterStub.last!.onLfoLinkChange).toBe(first.onLfoLinkChange);
      expect(filterStub.last!.value).toBe(first.value);
      expect(filterStub.renders).toBe(before);
    });

    it('an edit to another Source field leaves the filter drawer alone', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      const before = filterStub.renders;
      expect(before).toBeGreaterThan(0); // the drawer is mounted, so an unchanged count means something
      act(() => {
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        useLocaleStore.getState().updateRobot(localeId, 'r1', { audioAttributes: { ...stored.audioAttributes, portamento: 0.5 } });
      });
      expect(filterStub.renders).toBe(before);
    });

    it.each<[string, (stored: Robot) => Partial<Robot>, string, string]>([
      ['Resonance', (r) => ({ audioAttributes: { ...r.audioAttributes, filterQ: 7 } }), 'data-q', '7'],
      ['Type', (r) => ({ audioAttributes: { ...r.audioAttributes, filterType: 'highpass' } }), 'data-type', 'highpass'],
      ['link', () => ({ lfoLinks: { 'bus.frequency': { lane: 'c', depth: 60 } } as Robot['lfoLinks'] }), 'data-lane', 'c'],
    ])('a stored %s change re-renders the drawer with the new value', (_name, change, attr, expected) => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      const before = filterStub.renders;
      act(() => {
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        useLocaleStore.getState().updateRobot(localeId, 'r1', change(stored));
      });
      expect(filterStub.renders).toBeGreaterThan(before);
      expect(drawer().getAttribute(attr)).toBe(expected);
    });

    it('a stored Cutoff change re-renders the drawer with the new value', () => {
      selectRobot(makeRobot(), 'source', 'busFilter');
      render(<RobotScreen />);
      const before = filterStub.renders;
      act(() => {
        const stored = useLocaleStore.getState().locales[localeId].robots.find((r) => r.id === 'r1')!;
        useLocaleStore.getState().updateRobot(localeId, 'r1', { audioAttributes: { ...stored.audioAttributes, filterFreq: 700 } });
      });
      expect(filterStub.renders).toBeGreaterThan(before);
      expect(drawer().getAttribute('data-freq')).toBe('700');
    });
  });
});

describe('RobotScreen — colour', () => {
  it("scopes the screen to the robot's identity colour", () => {
    selectRobot(makeRobot('r1', { identityColor: '#68cb97' }));
    const { container } = render(<RobotScreen />);
    const root = container.querySelector('.robot-screen') as HTMLElement;
    expect(root.style.getPropertyValue('--color-accent-a')).toBe('#68cb97');
    expect(root.style.getPropertyValue('--color-accent-b')).toBe('#68cb97');
  });

  it.each<[RobotSection, Trait, string]>([
    ['volume', 'output', 'levels-stub'],
    ['melody', 'composition', 'composition-stub'],
    ['envelope', 'timeSpace', 'envelope-stub'],
    ['source', 'spectral', 'signature-array-layer-stub-0'],
  ])("%s's panel sits in its trait (%s), as its accordion coloured it", (section, trait, stub) => {
    selectRobot(makeRobot(), section);
    const { container } = render(<RobotScreen />);
    const wrapper = container.querySelector('.robot-screen__section') as HTMLElement;
    const expected = getTraitColorStyle(trait) as Record<string, string>;
    expect(wrapper.style.getPropertyValue('--color-accent-a')).toBe(expected['--color-accent-a']);
    expect(wrapper.style.getPropertyValue('--color-accent-b')).toBe(expected['--color-accent-b']);
    expect(wrapper.contains(screen.getByTestId(stub))).toBe(true);
  });
});

// Moved from RobotDisplaySection.test.tsx: the column is that component's content, on the desk shell.
describe('RobotScreen — the avatar column (desk shell)', () => {
  it("draws the robot's seeded gem as the avatar, framed to its motion canvas at scale 1", () => {
    let seed = 0;
    while (getRobotGem(seed).widthFactor !== 2) seed++;
    selectRobot(makeRobot('r1', { gemSeed: seed }));
    const { container } = render(<RobotScreen />);
    const avatar = column(container)!.querySelector('svg.robot-screen__gem')!;
    expect(avatar.getAttribute('viewBox')).toBe(gemMotionViewBox(getRobotGem(seed)));
    expect(avatar.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(avatar.querySelector('g.gem')!.getAttribute('transform')).toContain('scale(1)');
    const quads = [...avatar.querySelectorAll('.gem__top .gem__facets')].flatMap((p) => p.getAttribute('d')!.split('Z').filter(Boolean));
    expect(quads).toHaveLength(getRobotGem(seed).top.pts.length);
  });

  it('the avatar is the avatar render context: its orbiter timeline under the avatar key, all four orbiter copies, both Mids', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    const avatar = column(container)!;
    expect(getTimeline('orbiters-avatar-r1')).toBeDefined();
    expect(getTimeline('orbiters-world-r1')).toBeUndefined();
    expect(avatar.querySelectorAll('.gem__orbiter')).toHaveLength(4);
    expect(avatar.querySelector('.gem__mid--left')).not.toBeNull();
    expect(avatar.querySelector('.gem__mid--right')).not.toBeNull();
  });

  it('ignores daylight: the same fill at noon and midnight', () => {
    selectRobot(makeRobot());
    useUIStore.getState().setActiveLocaleLocalTime(12);
    const { container: noon, unmount } = render(<RobotScreen />);
    const noonFill = noon.querySelector('.robot-screen__gem .gem__top .gem__face')!.getAttribute('fill');
    unmount();
    useUIStore.getState().setActiveLocaleLocalTime(0);
    const { container: midnight } = render(<RobotScreen />);
    expect(noonFill).not.toBeNull();
    expect(midnight.querySelector('.robot-screen__gem .gem__top .gem__face')!.getAttribute('fill')).toBe(noonFill);
  });

  it("heads the column with the robot's name, falling back to its id", () => {
    selectRobot(makeRobot('r1', { name: 'Tidal Wisp' }));
    const { container, unmount } = render(<RobotScreen />);
    expect(within(column(container) as HTMLElement).getByRole('heading', { name: 'Tidal Wisp' })).toBeTruthy();
    unmount();
    useUIStore.getState().selectRobot('r9');
    useLocaleStore.getState().addRobot(localeId, makeRobot('r9', { name: '' }));
    const { container: c2 } = render(<RobotScreen />);
    expect(within(column(c2) as HTMLElement).getByRole('heading', { name: 'r9' })).toBeTruthy();
  });

  // Monitor mode spec §1.5: the Status well moves to the front.
  it('shows the read-only meta as four wells — status, job, docking, phase — each under its caption, none interactive', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    const wells = [...container.querySelectorAll('.robot-screen__meta > .robot-screen__well')];
    expect(wells).toHaveLength(4);
    expect(metaValues(container)).toEqual(['Auto', 'Acoustic Survey', 'Active', 'Working']);
    const captions = wells.map((w) => w.querySelector('.sc-dual-label__lore')!.textContent);
    expect(captions).toEqual([
      ROBOT_SELECTION_ROW_SCHEMAS.status.loreLabel,
      ROBOT_SELECTION_ROW_SCHEMAS.job.loreLabel,
      ROBOT_SELECTION_ROW_SCHEMAS.docking.loreLabel,
      ROBOT_SELECTION_ROW_SCHEMAS.activity.loreLabel,
    ]);
    container.querySelectorAll('.robot-screen__meta-value').forEach((el) => {
      expect(el.closest('button, input, [role="button"], [role="radio"], [role="switch"]')).toBeNull();
    });
  });

  it.each(['offstage', 'emerging', 'transit', 'working', 'waiting', 'powering-down', 'leaving'] as const satisfies readonly RobotActivity[])(
    'reads the %s activity',
    (activity) => {
      selectRobot(makeRobot('r1', { activity }));
      const { container } = render(<RobotScreen />);
      expect(metaValues(container)[3]).toBe(ACTIVITY_LABELS[activity].humanLabel);
    },
  );

  it('follows a robot change in the store (a new activity)', () => {
    selectRobot(makeRobot('r1', { activity: 'powering-down', docking: 'docked' }));
    const { container } = render(<RobotScreen />);
    act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { activity: 'leaving' }));
    expect(metaValues(container)[3]).toBe(ACTIVITY_LABELS.leaving.humanLabel);
  });

  it('reads "Unassigned" with no job, and the Maintenance label for that job', () => {
    selectRobot(makeRobot('r1', { job: undefined, docking: 'docked' }));
    const { container, unmount } = render(<RobotScreen />);
    expect(metaValues(container)[1]).toBe('Unassigned');
    unmount();
    useLocaleStore.getState().updateRobot(localeId, 'r1', { job: 'maintenance' });
    const { container: c2 } = render(<RobotScreen />);
    expect(metaValues(c2)[1]).toBe('Maintenance');
  });

  // Monitor mode spec §1.5: the status well reads the robot's own mode word, whatever silences it, and leads with the
  // mode light, lit only while the robot is heard.
  describe('the status well', () => {
    const statusWell = (container: HTMLElement) => container.querySelector('.robot-screen__meta > .robot-screen__well') as HTMLElement;
    const lightState = (container: HTMLElement) => {
      const light = statusWell(container).querySelector('.mode-light') as HTMLElement;
      return [light.dataset.mode, light.dataset.lit];
    };

    it('reads Auto for an Auto robot and Mute for a muted one', () => {
      selectRobot(makeRobot('r1', { audioMode: 'mute' }));
      const { container } = render(<RobotScreen />);
      expect(metaValues(container)[0]).toBe('Mute');
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { audioMode: 'none' }));
      expect(metaValues(container)[0]).toBe('Auto');
    });

    it('reads Solo and Highlight for those modes', () => {
      selectRobot(makeRobot('r1', { audioMode: 'solo' }));
      const { container } = render(<RobotScreen />);
      expect(metaValues(container)[0]).toBe('Solo');
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { audioMode: 'highlight' }));
      expect(metaValues(container)[0]).toBe('Highlight');
    });

    it('reads its mode word, not Standing by, while the Audio Load budget holds it back', () => {
      selectRobot(makeRobot('r1', { audioMode: 'highlight' }));
      useAudioStore.setState({ soundingRobotIds: ['other'] });
      const { container } = render(<RobotScreen />);
      expect(metaValues(container)[0]).toBe('Highlight');
      act(() => useAudioStore.setState({ soundingRobotIds: ['other', 'r1'] }));
      expect(metaValues(container)[0]).toBe('Highlight');
    });

    it('still reads Auto while another robot is soloed', () => {
      useLocaleStore.getState().addRobot(localeId, makeRobot('r2'));
      selectRobot(makeRobot());
      const { container } = render(<RobotScreen />);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r2', { audioMode: 'solo' }));
      expect(metaValues(container)[0]).toBe('Auto');
    });

    it('reads Auto for a robot in its station', () => {
      selectRobot(makeRobot('r1', { docking: 'docked', activity: 'offstage', audioMode: 'none' }));
      const { container } = render(<RobotScreen />);
      expect(metaValues(container)[0]).toBe('Auto');
    });

    it('holds the mode light before the word, inside the value, and no other well has one', () => {
      selectRobot(makeRobot());
      const { container } = render(<RobotScreen />);
      const value = statusWell(container).querySelector('.robot-screen__meta-value')!;
      expect(value.firstElementChild?.classList.contains('mode-light')).toBe(true);
      expect(value.textContent).toBe('Auto');
      expect(container.querySelectorAll('.robot-screen__meta .mode-light')).toHaveLength(1);
    });

    it('lights in the robot own mode while it sounds: Auto, Solo, Highlight', () => {
      selectRobot(makeRobot('r1', { audioMode: 'none' }));
      const { container } = render(<RobotScreen />);
      expect(lightState(container)).toEqual(['none', 'true']);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { audioMode: 'solo' }));
      expect(lightState(container)).toEqual(['solo', 'true']);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { audioMode: 'highlight' }));
      expect(lightState(container)).toEqual(['highlight', 'true']);
    });

    it('is a dim red for a muted robot', () => {
      selectRobot(makeRobot('r1', { audioMode: 'mute' }));
      const { container } = render(<RobotScreen />);
      expect(lightState(container)).toEqual(['mute', 'false']);
    });

    it('dims while the budget holds the robot standing by, and lights once admitted', () => {
      selectRobot(makeRobot('r1', { audioMode: 'highlight' }));
      useAudioStore.setState({ soundingRobotIds: ['other'] });
      const { container } = render(<RobotScreen />);
      expect(lightState(container)).toEqual(['highlight', 'false']);
      act(() => useAudioStore.setState({ soundingRobotIds: ['other', 'r1'] }));
      expect(lightState(container)).toEqual(['highlight', 'true']);
    });

    it('is a dim green under another robot Solo, and dim in the station unless soloed there', () => {
      useLocaleStore.getState().addRobot(localeId, makeRobot('r2'));
      selectRobot(makeRobot('r1', { docking: 'docked', activity: 'offstage' }));
      const { container } = render(<RobotScreen />);
      expect(lightState(container)).toEqual(['none', 'false']);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { docking: 'active', activity: 'working' }));
      expect(lightState(container)).toEqual(['none', 'true']);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r2', { audioMode: 'solo' }));
      expect(lightState(container)).toEqual(['none', 'false']);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r2', { audioMode: 'none' }));
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { docking: 'docked', activity: 'offstage', audioMode: 'solo' }));
      expect(lightState(container)).toEqual(['solo', 'true']);
    });
  });

  it('shows the battery as a read-only readout, rounded to a whole percent, under its own caption', () => {
    selectRobot(makeRobot('r1', { batteryLevel: 81.6 }));
    const { container } = render(<RobotScreen />);
    const readout = column(container)!.querySelector('[data-readonly="true"]')!;
    expect(readout.getAttribute('role')).toBe('status');
    expect(readout.textContent).toContain('82%');
    expect(within(column(container) as HTMLElement).getByText(CONTENT['probe.battery'].human)).toBeTruthy();
    expect(within(column(container) as HTMLElement).queryByRole('slider')).toBeNull();
  });

  it('offers no job reassignment or docking override', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    expect(screen.queryByRole('combobox', { name: /job/i })).toBeNull();
    expect(screen.queryByRole('radio', { name: /docked|undocking|active|recalled/i })).toBeNull();
  });

  describe('the company radio', () => {
    it('selects Freelance for an unassigned robot and the company for a member', () => {
      useLocaleStore.getState().addCompany(localeId, { id: 'c1', name: 'Iron Consortium', color: '#4f6d7a', robotIds: [] });
      selectRobot(makeRobot('r1', { companyId: undefined }));
      const { unmount } = render(<RobotScreen />);
      expect(screen.getByRole('radio', { name: 'Freelance' }).getAttribute('aria-checked')).toBe('true');
      unmount();
      useLocaleStore.getState().assignRobotToCompany(localeId, 'r1', 'c1');
      render(<RobotScreen />);
      expect(screen.getByRole('radio', { name: 'Iron Consortium' }).getAttribute('aria-checked')).toBe('true');
    });

    it("picking a company calls assignRobotToCompany with its id; Freelance with null", () => {
      useLocaleStore.getState().addCompany(localeId, { id: 'c1', name: 'Iron Consortium', color: '#4f6d7a', robotIds: [] });
      selectRobot(makeRobot('r1', { companyId: undefined }));
      const assign = vi.spyOn(useLocaleStore.getState(), 'assignRobotToCompany');
      render(<RobotScreen />);
      fireEvent.click(screen.getByRole('radio', { name: 'Iron Consortium' }));
      expect(assign).toHaveBeenCalledWith(localeId, 'r1', 'c1');
      fireEvent.click(screen.getByRole('radio', { name: 'Freelance' }));
      expect(assign).toHaveBeenLastCalledWith(localeId, 'r1', null);
    });

    it('keeps its schema across a robot change while the companies have not changed, and rebuilds it when they do', () => {
      selectRobot(makeRobot());
      render(<RobotScreen />);
      const companyId = buildCompanyAssignmentSchema([]).id;
      const companySchemas = () => capturedRadioSchemas.filter((s) => s.id === companyId);
      act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 50 }));
      const afterTick = companySchemas();
      expect(afterTick.length).toBeGreaterThanOrEqual(2);
      expect(afterTick.at(-1)).toBe(afterTick[0]);
      act(() => useLocaleStore.getState().addCompany(localeId, { id: 'c1', name: 'Iron Consortium', color: '#4f6d7a', robotIds: [] }));
      expect(companySchemas().at(-1)).not.toBe(afterTick[0]);
    });
  });

  it('the column has no band, and the band no column', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    expect(column(container)).not.toBeNull();
    expect(band(container)).toBeNull();
  });
});

describe('RobotScreen — the phone band (spec §1.4: small form only)', () => {
  beforeEach(() => {
    shell.set('phone');
  });

  // Monitor mode spec §1.6: the band leads with the mode, then job, docking, activity, battery.
  it('shows the gem, the name and one status line: mode · job · docking · phase · battery', () => {
    selectRobot(makeRobot('r1', { name: 'Tidal Wisp' }));
    const { container } = render(<RobotScreen />);
    const b = band(container) as HTMLElement;
    expect(b).not.toBeNull();
    expect(b.querySelector('svg.robot-screen__gem .gem')).not.toBeNull();
    expect(within(b).getByRole('heading', { name: 'Tidal Wisp' })).toBeTruthy();
    const battery = `82${CONTENT['probe.battery'].unit}`;
    const line = b.querySelector('.robot-screen__status-line')!.textContent;
    expect(line).toBe(fill('probe.band.statusLine', { job: 'Acoustic Survey', dockingState: 'Active', activity: 'Working', status: 'Auto', battery }));
    expect(line).toBe(`Auto · Acoustic Survey · Active · Working · ${battery}`);
  });

  it('carries the mode light first in its line, in the robot own mode, lit while it sounds and dim when muted', () => {
    selectRobot(makeRobot('r1', { audioMode: 'highlight' }));
    const { container } = render(<RobotScreen />);
    const line = container.querySelector('.robot-screen__status-line')!;
    const light = line.firstElementChild as HTMLElement;
    expect(light.classList.contains('mode-light')).toBe(true);
    expect([light.dataset.mode, light.dataset.lit]).toEqual(['highlight', 'true']);
    expect(light.getAttribute('aria-hidden')).toBe('true');
    act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { audioMode: 'mute' }));
    const muted = container.querySelector('.robot-screen__status-line .mode-light') as HTMLElement;
    expect([muted.dataset.mode, muted.dataset.lit]).toEqual(['mute', 'false']);
    expect(container.querySelector('.robot-screen__status-line')!.textContent!.startsWith('Mute · ')).toBe(true);
  });

  it('carries none of the column: no meta wells, no battery readout, no company radio', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    expect(column(container)).toBeNull();
    expect(container.querySelector('.robot-screen__well')).toBeNull();
    expect(container.querySelector('[data-readonly="true"]')).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Freelance' })).toBeNull();
  });

  it('follows the robot: a battery tick and a mute update the line', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { batteryLevel: 40.4, audioMode: 'mute' }));
    const line = container.querySelector('.robot-screen__status-line')!.textContent!;
    expect(line).toContain(`40${CONTENT['probe.battery'].unit}`);
    expect(line).toContain('Mute');
  });

  it('keeps the same tabs and panels as the desk', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    expect(tabNames(sectionRow())).toEqual([LEVELS, COMPOSITION, ENVELOPE, SOURCE]);
    expect(mounted()).toEqual(['signature-array-layer-stub-0']);
  });

  it('a shell change swaps the band for the column and back, keeping the open tab', () => {
    selectRobot(makeRobot(), 'envelope');
    const { container } = render(<RobotScreen />);
    act(() => shell.set('desk'));
    expect(column(container)).not.toBeNull();
    expect(band(container)).toBeNull();
    act(() => shell.set('phone'));
    expect(band(container)).not.toBeNull();
    expect(mounted()).toEqual(['envelope-stub']);
  });
});

// docs/specs/ROBOT_NOTE_CLOUD.md §1.8 (note cloud Task 27): the desk avatar's svg sits in a positioned box
// (data-note-cloud, clipped) between a behind note layer and a front one. Each layer hangs in a frame whose origin
// is the gem canvas's (0, 0), placed and scaled by the box's fit: the meet-and-centre fit the svg itself makes of
// its viewBox, measured by a ResizeObserver and written as custom properties. The phone band's gem has no box.
/** A ResizeObserver a case can fire by hand, for the avatar box's fit (note cloud Tasks 27, 28). */
class FitObserver {
  static instances: FitObserver[] = [];
  callback: ResizeObserverCallback;
  observed: Element[] = [];
  disconnected = false;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FitObserver.instances.push(this);
  }
  observe(target: Element) {
    this.observed.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  fire(width: number, height: number) {
    this.callback([{ contentRect: { width, height } } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
}

describe('RobotScreen — the desk avatar holds the note cloud (note cloud Task 27)', () => {
  let originalObserver: typeof ResizeObserver;
  let originalMatchMedia: typeof window.matchMedia | undefined;

  function setReducedMotion(reduced: boolean) {
    window.matchMedia = ((query: string) => ({
      matches: reduced && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  }

  beforeEach(() => {
    noteCloudSwitch.on = true;
    FitObserver.instances = [];
    originalObserver = globalThis.ResizeObserver;
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FitObserver;
    originalMatchMedia = window.matchMedia;
  });

  afterEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = originalObserver;
    if (originalMatchMedia) window.matchMedia = originalMatchMedia;
    else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
    noteCloudSwitch.on = true;
  });

  const box = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-note-cloud]');
  /** The observer watching the avatar's box (other controls on the screen may observe their own). */
  const boxObserver = (el: HTMLElement) => FitObserver.instances.find((o) => o.observed.includes(el))!;

  it('the desk avatar is a box holding a behind frame, the svg, then a front frame, each frame one note layer', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    const b = box(container)!;
    expect(b).not.toBeNull();
    expect(b.parentElement!.classList.contains('robot-screen__avatar-column')).toBe(true);
    expect(b.classList.contains('robot-screen__gem-box')).toBe(true);
    const kids = [...b.children];
    expect(kids).toHaveLength(3);
    expect(kids[0].classList.contains('robot-screen__note-frame--behind')).toBe(true);
    expect(kids[1].matches('svg.robot-screen__gem')).toBe(true);
    expect(kids[2].classList.contains('robot-screen__note-frame--front')).toBe(true);
    expect(kids[0].querySelectorAll('.note-layer')).toHaveLength(1);
    expect(kids[0].querySelector('.note-layer--behind')).not.toBeNull();
    expect(kids[2].querySelectorAll('.note-layer')).toHaveLength(1);
    expect(kids[2].querySelector('.note-layer--front')).not.toBeNull();
  });

  it('both note layers are aria-hidden, each holding one empty belt', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    const layers = box(container)!.querySelectorAll('.note-layer');
    expect(layers).toHaveLength(2);
    for (const layer of layers) {
      expect(layer.getAttribute('aria-hidden')).toBe('true');
      expect(layer.children).toHaveLength(1);
      expect(layer.firstElementChild!.classList.contains('note-layer__belt')).toBe(true);
      expect(layer.firstElementChild!.children).toHaveLength(0);
    }
  });

  it('the phone band gem has no box and no note layers', () => {
    shell.set('phone');
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    expect(box(container)).toBeNull();
    expect(container.querySelector('.note-layer')).toBeNull();
    expect(band(container)!.querySelector(':scope > svg.robot-screen__gem')).not.toBeNull();
  });

  it('with reduced motion the desk avatar is the bare svg in its column, as before the cloud', () => {
    setReducedMotion(true);
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    expect(box(container)).toBeNull();
    expect(container.querySelector('.note-layer')).toBeNull();
    expect(column(container)!.querySelector(':scope > svg.robot-screen__gem')).not.toBeNull();
  });

  it('with ?notes=off the desk avatar is the bare svg in its column, as before the cloud', () => {
    noteCloudSwitch.on = false;
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    expect(box(container)).toBeNull();
    expect(container.querySelector('.note-layer')).toBeNull();
    expect(column(container)!.querySelector(':scope > svg.robot-screen__gem')).not.toBeNull();
  });

  it('a shell change to the phone drops the box and back to the desk brings it', () => {
    selectRobot(makeRobot());
    const { container } = render(<RobotScreen />);
    act(() => shell.set('phone'));
    expect(box(container)).toBeNull();
    act(() => shell.set('desk'));
    expect(box(container)).not.toBeNull();
  });

  describe('the fit', () => {
    /** What the svg's meet-and-centre fit of its viewBox does with a W x H box: the scale, and where the canvas's
     *  (0, 0) lands in the box. Worked out here from the viewBox numbers, not from the screen's code. */
    function expectedFit(seed: number, width: number, height: number) {
      const [vx, vy, vw, vh] = gemMotionViewBox(getRobotGem(seed)).split(' ').map(Number);
      const scale = Math.min(width / vw, height / vh);
      return { scale, x: (width - scale * vw) / 2 - scale * vx, y: (height - scale * vh) / 2 - scale * vy };
    }
    const fitOf = (el: HTMLElement) => ({
      scale: parseFloat(el.style.getPropertyValue('--note-fit-scale')),
      x: parseFloat(el.style.getPropertyValue('--note-fit-x')),
      y: parseFloat(el.style.getPropertyValue('--note-fit-y')),
    });
    /** The first seed whose gem is `factor` canvases wide (an 80-unit-tall canvas, 80 × factor wide). */
    function seedOfWidth(factor: number) {
      let seed = 0;
      while (getRobotGem(seed).widthFactor !== factor) seed++;
      return seed;
    }
    // The square gem's motion canvas is today its 80 × 80 canvas (no orbiter reaches past it), so the numbers below
    // can be read off by hand; expectedFit covers a padded viewBox too.
    const SQUARE_VIEWBOX = '0 0 80 80';

    it('observes the box, and writes no fit until the observer reports', () => {
      selectRobot(makeRobot());
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      expect(boxObserver(b)).toBeDefined();
      expect(b.style.getPropertyValue('--note-fit-scale')).toBe('');
      expect(b.style.getPropertyValue('--note-fit-x')).toBe('');
      expect(b.style.getPropertyValue('--note-fit-y')).toBe('');
    });

    it('a wide box fits a square gem by height and centres it across: 400 x 300 is scale 3.75 from (50, 0)', () => {
      const seed = seedOfWidth(1);
      expect(gemMotionViewBox(getRobotGem(seed))).toBe(SQUARE_VIEWBOX);
      selectRobot(makeRobot('r1', { gemSeed: seed }));
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      act(() => boxObserver(b).fire(400, 300));
      expect(b.style.getPropertyValue('--note-fit-scale')).toBe('3.75');
      expect(b.style.getPropertyValue('--note-fit-x')).toBe('50px');
      expect(b.style.getPropertyValue('--note-fit-y')).toBe('0px');
    });

    it('a narrow box fits a square gem by width and centres it down: 120 x 300 is scale 1.5 from (0, 90)', () => {
      selectRobot(makeRobot('r1', { gemSeed: seedOfWidth(1) }));
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      act(() => boxObserver(b).fire(120, 300));
      expect(b.style.getPropertyValue('--note-fit-scale')).toBe('1.5');
      expect(b.style.getPropertyValue('--note-fit-x')).toBe('0px');
      expect(b.style.getPropertyValue('--note-fit-y')).toBe('90px');
    });

    it('a wide gem in the same box fits by width: the fit follows the gem, as the svg does', () => {
      const seed = seedOfWidth(2);
      selectRobot(makeRobot('r1', { gemSeed: seed }));
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      act(() => boxObserver(b).fire(400, 300));
      const want = expectedFit(seed, 400, 300);
      expect(want.scale).toBe(2.5); // 400 / 160
      const got = fitOf(b);
      expect(got.scale).toBeCloseTo(want.scale, 5);
      expect(got.x).toBeCloseTo(want.x, 2);
      expect(got.y).toBeCloseTo(want.y, 2);
    });

    it('a padded motion canvas puts the canvas origin inside the padding, where the svg draws the canvas', () => {
      // No seed pads its motion canvas today (no orbiter reaches past the canvas), but gemMotionViewBox pads by design.
      vi.spyOn(orbiterMotion, 'gemMotionViewBox').mockReturnValue('-10 -5 100 90');
      selectRobot(makeRobot());
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      act(() => boxObserver(b).fire(400, 300));
      // scale min(4, 3.33…) = 10/3; across, (400 − 1000/3) / 2 + 10 × 10/3 = 66.667; down, 0 + 5 × 10/3 = 16.667.
      expect(parseFloat(b.style.getPropertyValue('--note-fit-scale'))).toBeCloseTo(10 / 3, 5);
      expect(b.style.getPropertyValue('--note-fit-x')).toBe('66.667px');
      expect(b.style.getPropertyValue('--note-fit-y')).toBe('16.667px');
    });

    it('writes clean numbers: the scale to six places, the offsets in px to three', () => {
      selectRobot(makeRobot('r1', { gemSeed: seedOfWidth(1.75) }));
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      act(() => boxObserver(b).fire(333, 301));
      expect(b.style.getPropertyValue('--note-fit-scale')).toMatch(/^\d+(\.\d{1,6})?$/);
      expect(b.style.getPropertyValue('--note-fit-x')).toMatch(/^-?\d+(\.\d{1,3})?px$/);
      expect(b.style.getPropertyValue('--note-fit-y')).toMatch(/^-?\d+(\.\d{1,3})?px$/);
    });

    it('a later report replaces the fit; a zero-sided one changes nothing', () => {
      const seed = seedOfWidth(1.5);
      selectRobot(makeRobot('r1', { gemSeed: seed }));
      const { container } = render(<RobotScreen />);
      const b = box(container)!;
      act(() => boxObserver(b).fire(400, 300));
      act(() => boxObserver(b).fire(200, 150));
      expect(fitOf(b).scale).toBeCloseTo(expectedFit(seed, 200, 150).scale, 5);
      act(() => boxObserver(b).fire(0, 150));
      act(() => boxObserver(b).fire(200, 0));
      expect(fitOf(b).scale).toBeCloseTo(expectedFit(seed, 200, 150).scale, 5);
      expect(fitOf(b).x).toBeCloseTo(expectedFit(seed, 200, 150).x, 2);
    });

    it('another robot on the screen refits to its own gem', () => {
      const wide = seedOfWidth(2);
      selectRobot(makeRobot('r1', { gemSeed: seedOfWidth(1) }));
      useLocaleStore.getState().addRobot(localeId, makeRobot('r2', { gemSeed: wide }));
      const { container } = render(<RobotScreen />);
      act(() => boxObserver(box(container)!).fire(400, 300));
      act(() => useUIStore.getState().selectRobot('r2'));
      const b = box(container)!;
      const observer = FitObserver.instances.filter((o) => o.observed.includes(b)).at(-1)!;
      act(() => observer.fire(400, 300));
      expect(fitOf(b).scale).toBeCloseTo(expectedFit(wide, 400, 300).scale, 5);
    });

    it('disconnects its observer when the screen closes', () => {
      selectRobot(makeRobot());
      const { container, unmount } = render(<RobotScreen />);
      const observer = boxObserver(box(container)!);
      unmount();
      expect(observer.disconnected).toBe(true);
    });
  });
});

// docs/specs/ROBOT_NOTE_CLOUD.md §1.8 (note cloud Task 28) and §8.4: the avatar's body is the only cloud, at the peak
// strength whatever its battery or attention; a world body beside it draws nothing. Closing the screen takes its
// timelines, its bars and its listener, and forgets the model. C4 is an even pitch class, so it crosses in front.
describe('RobotScreen — the avatar cloud (note cloud Task 28)', () => {
  const C4 = { lead: 0.2, duration: 0.25, at: 1, note: 'C4' };
  const PEAK = 0.5625; // the cloud at its strongest: 0.75, then down by a quarter (Crawford, 2026-11-13)
  let originalObserver: typeof ResizeObserver;

  /** A world robot's body as Robot.tsx mounts it: a cloud box with a layer either side of its svg. */
  function renderWorldRobot(robot: Robot) {
    return render(
      <div data-note-cloud="" data-testid="world-cloud">
        <NoteCloudLayer side="behind" />
        <svg><RobotBody robot={robot} motion="world" /></svg>
        <NoteCloudLayer side="front" />
      </div>,
    );
  }
  const avatarBox = (container: HTMLElement) => container.querySelector<HTMLElement>('.robot-screen__gem-box')!;
  const bars = (root: Element, side: 'front' | 'behind') => root.querySelectorAll(`.note-layer--${side} .note`);

  beforeEach(() => {
    noteCloudSwitch.on = true;
    FitObserver.instances = [];
    originalObserver = globalThis.ResizeObserver;
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FitObserver;
    setWorldState('running');
    clearNoteCloudModel('r1');
  });

  afterEach(() => {
    cleanup();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = originalObserver;
    setWorldState('cold');
    clearNoteCloudModel('r1');
  });

  it('an event for the robot on screen places a bar in the avatar, whose layers are at the peak at 10% battery', () => {
    selectRobot(makeRobot('r1', { batteryLevel: 10 }));
    const { container } = render(<RobotScreen />);
    const box = avatarBox(container);
    const layers = [...box.querySelectorAll<HTMLElement>('.note-layer')];
    expect(layers).toHaveLength(2);
    for (const layer of layers) expect(layer.style.opacity).toBe(String(PEAK));
    emitRobotNote('r1', C4);
    expect(bars(box, 'front')).toHaveLength(1);
    expect(bars(box, 'behind')).toHaveLength(0);
  });

  it('the avatar registers its belt under the robot id, as a world timeline', () => {
    selectRobot(makeRobot());
    render(<RobotScreen />);
    expect(getTimeline('note-belt-r1')).toBeDefined();
    expect(getTimelineScope('note-belt-r1')).toBe('world');
  });

  it('with the world robot and the avatar both mounted, one event places a bar in the avatar only (§8.4)', () => {
    const robot = makeRobot('r1', { batteryLevel: 90 });
    selectRobot(robot);
    const world = renderWorldRobot(robot);
    const screenView = render(<RobotScreen />);
    const worldCloud = world.getByTestId('world-cloud');
    const box = avatarBox(screenView.container);
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 1, note: 'B3' }); // odd pitch class: behind
    emitRobotNote('r1', C4);
    emitRobotNote('r1', { ...C4, at: 1.25 }); // the same note straight after: a repeat
    expect(bars(box, 'behind')).toHaveLength(1);
    expect(bars(box, 'front')).toHaveLength(1);
    expect(worldCloud.querySelectorAll('.note')).toHaveLength(0);
  });

  it('closing the screen takes the avatar bars, timeline and listener, and forgets the model', () => {
    const robot = makeRobot('r1', { batteryLevel: 90 });
    selectRobot(robot);
    const screenView = render(<RobotScreen />);
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 0, note: 'C3' });
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 0.5, note: 'B5' });
    emitRobotNote('r1', C4);
    const box = avatarBox(screenView.container);
    expect(box.querySelectorAll('.note')).toHaveLength(3);
    screenView.unmount();
    expect(box.querySelectorAll('.note')).toHaveLength(0);
    expect(getTimeline('note-belt-r1')).toBeUndefined();
    expect(getTimeline('note-resize-r1')).toBeUndefined();
    expect(hasRobotNoteListener('r1')).toBe(false);
    // The model forgot its run and its range: C4 again straight after is drawn, and at mid-height.
    const rows: number[] = [];
    const off = subscribeDrawnNotes('r1', (note) => rows.push(note.row));
    emitRobotNote('r1', { ...C4, at: 1.25 });
    off();
    expect(rows).toEqual([0]);
  });

  it('the avatar 4-pixel floor reads the avatar own fit, not the stage', () => {
    let seed = 0;
    while (getRobotGem(seed).widthFactor !== 1) seed++;
    selectRobot(makeRobot('r1', { gemSeed: seed }));
    const { container } = render(<RobotScreen />);
    const box = avatarBox(container);
    const observer = FitObserver.instances.find((o) => o.observed.includes(box))!;
    const rollH = rollBox(getRobotGem(seed), 1).h;
    act(() => observer.fire(8, 8)); // a tenth of a pixel per unit: the floor is 40 units
    emitRobotNote('r1', C4);
    const small = bars(box, 'front')[0] as HTMLElement;
    expect(parseFloat(small.style.height)).toBeCloseTo(noteThickness(rollH, 0.1), 3);
    expect(parseFloat(small.style.height)).toBeCloseTo(40, 3);
    act(() => observer.fire(400, 300)); // 3.75 px a unit: the share of the roll
    emitRobotNote('r1', { lead: 0.2, duration: 0.25, at: 2, note: 'E4' });
    const large = bars(box, 'front')[1] as HTMLElement;
    expect(parseFloat(large.style.height)).toBeCloseTo(noteThickness(rollH, 3.75), 3);
    expect(parseFloat(large.style.height)).toBeLessThan(40);
  });

  // The engine's gate (AudioEngine.test.ts, "refused notes emit nothing") is what keeps a muted robot's notes off
  // every cloud; here the real trigger refuses the muted robot on screen and its avatar stays empty. jsdom has no
  // audio context, so this case cannot tell the mute gate from a missing voice: it checks the wiring, not the gate.
  it('a muted robot avatar gains no bars: the trigger refuses it and nothing is emitted', () => {
    selectRobot(makeRobot('r1', { audioMode: 'mute' }));
    const { container } = render(<RobotScreen />);
    expect(hasRobotNoteListener('r1')).toBe(true);
    expect(triggerWithCap({ robotId: 'r1', note: 'C4', duration: 0.25, time: 0 })).toBe(false);
    expect(avatarBox(container).querySelectorAll('.note')).toHaveLength(0);
  });
});

describe('RobotScreen — the gem is not a camera control (deck-camera follow, Task 2)', () => {
  it.each(['desk', 'phone'] as const)('%s: the gem renders bare, with no button around it', (shellKind) => {
    shell.set(shellKind);
    selectRobot(makeRobot('r1', { name: 'Tidal Wisp' }));
    const { container } = render(<RobotScreen />);
    const gem = container.querySelector('svg.robot-screen__gem');
    expect(gem).not.toBeNull();
    expect(gem!.closest('button')).toBeNull();
    expect(container.querySelector('.robot-screen__pan')).toBeNull();
  });

  it.each(['desk', 'phone'] as const)('%s: clicking the gem never reaches the deck camera', (shellKind) => {
    shell.set(shellKind);
    selectRobot(makeRobot('r1', { name: 'Tidal Wisp' }));
    const { container } = render(<RobotScreen />);
    fireEvent.click(container.querySelector('svg.robot-screen__gem')!);
    expect(moveCameraTo).not.toHaveBeenCalled();
  });

  it('an unnamed robot gets no pan button either', () => {
    selectRobot(makeRobot('r9', { name: '' }));
    const { container } = render(<RobotScreen />);
    const gem = container.querySelector('svg.robot-screen__gem');
    expect(gem).not.toBeNull();
    expect(gem!.closest('button')).toBeNull();
  });

  it('leaves selectedRobotId and activeHubTile unchanged when the gem is clicked', () => {
    selectRobot(makeRobot('r1', { name: 'Tidal Wisp' }));
    useUIStore.getState().setActiveHubTile('robots');
    const { container } = render(<RobotScreen />);
    fireEvent.click(container.querySelector('svg.robot-screen__gem')!);
    expect(useUIStore.getState().selectedRobotId).toBe('r1');
    expect(useUIStore.getState().activeHubTile).toBe('robots');
  });
});

describe('RobotScreen — re-render discipline', () => {
  it("another robot's battery tick does not re-render the screen", () => {
    useLocaleStore.getState().addRobot(localeId, makeRobot('r2'));
    selectRobot(makeRobot());
    let renders = 0;
    render(
      <Profiler id="robot" onRender={() => renders++}>
        <RobotScreen />
      </Profiler>,
    );
    const before = renders;
    act(() => useLocaleStore.getState().updateRobot(localeId, 'r2', { batteryLevel: 10 }));
    expect(renders).toBe(before);
  });
});

describe('RobotScreen — the breadcrumb names the open tab (Root / Probes / <robot> / <section>)', () => {
  it('follows each pick', () => {
    selectRobot(makeRobot('r1', { name: 'Tidal Wisp' }));
    useUIStore.getState().setActiveHubTile('robots');
    render(
      <>
        <RobotScreen />
        <NavBreadcrumb />
      </>,
    );
    const crumb = () => screen.getByRole('navigation', { name: human('nav.breadcrumb') }).textContent;
    const path = (section: string) => [human('nav.root'), human('probe.root'), 'Tidal Wisp', section].join(' / ');
    expect(crumb()).toBe(path(SOURCE));
    pick(LEVELS);
    expect(crumb()).toBe(path(LEVELS));
    pick(COMPOSITION);
    expect(crumb()).toBe(path(COMPOSITION));
  });
});

describe('RobotScreen — the "loaded under" line (docs/tasks/OFF_SCREEN.md Task 32; spec assumption 24)', () => {
  const wells = (container: HTMLElement) => [...container.querySelectorAll('.robot-screen__meta > .robot-screen__well')];
  const caption = CONTENT['probe.loadedUnder'];

  it('shows the aspect a freelancer was dealt as a fifth well: its name under the caption', () => {
    selectRobot(makeRobot('r1', { loadedUnder: { melody: 'wandering' } }));
    const { container } = render(<RobotScreen />);
    expect(wells(container)).toHaveLength(5);
    expect(metaValues(container)[4]).toBe(human('home.off.melody.wandering'));
    const well = wells(container)[4] as HTMLElement;
    expect(well.querySelector('.sc-dual-label__lore')?.textContent).toBe(caption.lore);
    expect(well.textContent).toContain(caption.human);
  });

  it("shows a member's record, which is its company's: the deal seats a company as one group", () => {
    useLocaleStore.getState().setLocaleData(localeId, {
      robots: [],
      companies: [{ id: 'c1', name: 'Rust Syndicate', color: '#b5502a', robotIds: ['r1'] }],
    } as unknown as Partial<Locale>);
    selectRobot(makeRobot('r1', { companyId: 'c1', loadedUnder: { melody: 'hypnotic' } }));
    const { container } = render(<RobotScreen />);
    expect(metaValues(container)[4]).toBe(human('home.off.melody.hypnotic'));
  });

  it('is absent for a robot loaded as the theme: four wells, no caption', () => {
    selectRobot(makeRobot('r1'));
    const { container } = render(<RobotScreen />);
    expect(wells(container)).toHaveLength(4);
    expect(screen.queryByText(caption.human)).toBeNull();
  });

  it('is text, not a control', () => {
    selectRobot(makeRobot('r1', { loadedUnder: { melody: 'mechanical' } }));
    const { container } = render(<RobotScreen />);
    const well = wells(container)[4] as HTMLElement;
    expect(within(well).queryAllByRole('button')).toHaveLength(0);
    expect(within(well).queryAllByRole('radio')).toHaveLength(0);
    expect(within(well).queryByRole('textbox')).toBeNull();
  });

  it('follows the store: a deal written after mount brings the line', () => {
    selectRobot(makeRobot('r1'));
    const { container } = render(<RobotScreen />);
    expect(wells(container)).toHaveLength(4);
    act(() => useLocaleStore.getState().updateRobot(localeId, 'r1', { loadedUnder: { melody: 'mechanical' } }));
    expect(wells(container)).toHaveLength(5);
    expect(metaValues(container)[4]).toBe(human('home.off.melody.mechanical'));
  });

  it('a record naming an aspect the app does not know shows nothing', () => {
    selectRobot(makeRobot('r1', { loadedUnder: { melody: 'frantic' } as unknown as Robot['loadedUnder'] }));
    const { container } = render(<RobotScreen />);
    expect(wells(container)).toHaveLength(4);
  });

  it('an empty record shows nothing', () => {
    selectRobot(makeRobot('r1', { loadedUnder: {} }));
    const { container } = render(<RobotScreen />);
    expect(wells(container)).toHaveLength(4);
  });

  // docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T7c: Motion and Performance join the line after Voice, in family order.
  it('names a Motion and a Performance aspect after the others, in family order', () => {
    selectRobot(makeRobot('r1', { loadedUnder: { performance: 'halting', voice: 'woody', motion: 'gliding' } }));
    const { container } = render(<RobotScreen />);
    expect(metaValues(container)[4]).toBe(
      [human('home.off.voice.woody'), human('home.off.motion.gliding'), human('home.off.performance.halting')].join(' + '),
    );
  });
});
