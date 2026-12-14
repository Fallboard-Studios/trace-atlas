// ========================================
// IMPORTS
// ========================================
import { Profiler } from 'react';
import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { initDiagState } from '../../utils/audioHealth';
import type { DiagSnapshot } from '../../engine/audioDiagnostics';
import { useAttenuationStyleStore, DEFAULT_PELAGOS } from '../../stores/attenuationStyleStore';
import { useLocaleStore, DEFAULT_LOCALE, DEFAULT_LOCALE_ID } from '../../stores/localeStore';
import * as debugParams from '../../utils/debugParams';
import { withLoading } from '../../data/bands/loadingContext';
import { resolveBands, songBandsOf } from '../../data/bands/resolveBands';
import * as hudLines from './hudLines';

// ========================================
// MOCKS
// ========================================
const stop = vi.fn();
const start = vi.fn(() => stop);

let currentSnapshot: DiagSnapshot;

vi.mock('../../engine/audioDiagnostics', () => ({
  startAudioDiagnostics: () => start(),
  subscribeDiagnostics: () => () => {},
  getDiagnosticsSnapshot: () => currentSnapshot,
}));

// The measure the song line reads (roadmap 97 Task 34), and the listener a measure tick calls.
const clock = vi.hoisted(() => ({ measure: 0, listeners: [] as Array<(m: number) => void> }));
vi.mock('../../engine/beatClock', () => ({
  getCurrentMeasure: () => clock.measure,
  subscribeToMeasure: (listener: (m: number) => void) => {
    clock.listeners.push(listener);
    return () => {
      clock.listeners = clock.listeners.filter((l) => l !== listener);
    };
  },
}));

import { AudioDebugHud } from './AudioDebugHud';

// ========================================
// HELPERS
// ========================================
const makeSnapshot = (ctxState = 'running'): DiagSnapshot => ({
  timing: { ...initDiagState(0), ctxState, clockRate: 1, fps: 60, lagMs: 0, maxLagMs: 0 },
  info: {
    latencyHint: 'playback',
    lookAheadMs: 100,
    baseLatencyMs: 10,
    outputLatencyMs: 30,
    voices: 2,
    maxVoices: 16,
    transport: 'started',
    linksOn: 5,
    linksTotal: 7,
    bankRunning: 2,
    audibleRobots: 4,
    totalRobots: 12,
    robotLoad: 1,
    effectsLoad: 1,
    soundingRobots: 4,
    maxAudibleRobots: 12,
    fxConnected: 2,
    effectsHeldOff: false,
    reverbHeldOff: false,
    transportEvents: 37,
  },
});

// ========================================
// TESTS
// ========================================

describe('AudioDebugHud', () => {
  beforeEach(() => {
    start.mockClear();
    stop.mockClear();
    currentSnapshot = makeSnapshot();
  });

  it('renders the diagnostics readout', () => {
    const { container } = render(<AudioDebugHud />);
    const hud = container.querySelector('.audio-debug-hud');
    expect(hud).not.toBeNull();
    expect(hud!.textContent).toContain('ctx running');
    expect(hud!.textContent).toContain('latency playback');
    expect(hud!.textContent).toContain('voices 2/16');
  });

  it('is a passive overlay: hidden from assistive tech and not focusable', () => {
    const { container } = render(<AudioDebugHud />);
    const hud = container.querySelector('.audio-debug-hud')!;
    expect(hud.getAttribute('aria-hidden')).toBe('true');
    expect(hud.querySelector('button, a, input, [tabindex]')).toBeNull();
  });

  it('flags a bad state so it is visible at a glance', () => {
    currentSnapshot = makeSnapshot('suspended');
    const { container } = render(<AudioDebugHud />);
    expect(container.querySelector('.audio-debug-hud--bad')).not.toBeNull();
  });

  it('is not flagged bad while healthy', () => {
    const { container } = render(<AudioDebugHud />);
    expect(container.querySelector('.audio-debug-hud--bad')).toBeNull();
  });

  it('starts diagnostics on mount and stops them on unmount', () => {
    const { unmount } = render(<AudioDebugHud />);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('renders nothing visible to screen readers: no live region', () => {
    render(<AudioDebugHud />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  // docs/specs/SHORT_WORLD_LINK.md Task 10: the world line names the live Attenuation Style, read from the store,
  // not from the deleted seed override (which nothing in the app set any more, so every world read "random").
  describe('the world line', () => {
    const firstLine = (container: HTMLElement) => container.querySelector('.audio-debug-hud')!.firstElementChild!.textContent!;

    beforeEach(() => {
      useAttenuationStyleStore.setState({
        attenuationStyles: [{ ...DEFAULT_PELAGOS, name: 'n40dh8p8' }],
        currentAttenuationStyleId: DEFAULT_PELAGOS.id,
      });
      useLocaleStore.setState({
        locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, coordinates: { x: 29, y: -14 } } },
      });
    });

    it('starts with the current style name and the locale coordinates', () => {
      const { container } = render(<AudioDebugHud />);
      expect(firstLine(container)).toMatch(/^n40dh8p8 @ 29,-14 /);
    });

    it('follows a retransmit to a new style name', () => {
      const { container } = render(<AudioDebugHud />);
      act(() => {
        useAttenuationStyleStore.setState({ attenuationStyles: [{ ...DEFAULT_PELAGOS, name: 'Kryndara' }] });
      });
      expect(firstLine(container)).toMatch(/^Kryndara @ 29,-14 /);
    });

    it('prints random only when there is no current style at all', () => {
      useAttenuationStyleStore.setState({ attenuationStyles: [], currentAttenuationStyleId: 'gone' });
      const { container } = render(<AudioDebugHud />);
      expect(firstLine(container)).toMatch(/^random @ /);
    });

    it('does not re-render when the style object changes but its name does not', () => {
      let commits = 0;
      render(
        <Profiler id="hud" onRender={() => commits++}>
          <AudioDebugHud />
        </Profiler>,
      );
      const before = commits;
      act(() => {
        useAttenuationStyleStore.setState({
          attenuationStyles: [{ ...DEFAULT_PELAGOS, name: 'n40dh8p8', locales: [DEFAULT_LOCALE_ID, 'another'] }],
        });
      });
      expect(commits).toBe(before);
    });
  });

  // Roadmap 97 Task 34 (docs/specs/SONG_FORM.md §7.1 A17): the song line reads the locale's song and the measure.
  describe('the song line', () => {
    const songText = (container: HTMLElement) =>
      [...container.querySelectorAll('.audio-debug-hud > div')].map((d) => d.textContent!).find((t) => t.startsWith('song '));
    const INTRO = {
      songIndex: 0,
      section: { index: 0, start: 100, bars: 12, hold: 2 as const, map: [50, 50], take: 1, groups: [{ ids: ['f1', 'f2'], from: 100, to: 111, weight: 1 }], singers: [] },
    };

    beforeEach(() => {
      clock.measure = 0;
      clock.listeners = [];
      useAttenuationStyleStore.setState({ attenuationStyles: [{ ...DEFAULT_PELAGOS }], currentAttenuationStyleId: DEFAULT_PELAGOS.id });
      useLocaleStore.setState({
        locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, coordinates: { x: 0, y: 0 }, song: INTRO } },
      });
    });

    it("names the locale's song at the current measure, and moves on with the measure", () => {
      clock.measure = 104;
      const { container } = render(<AudioDebugHud />);
      expect(songText(container)).toMatch(/^song 0 · intro 1\/\d+ · bar 5\/12 · hold 2 · out 2$/);
      act(() => {
        clock.measure = 105;
        for (const l of clock.listeners) l(105);
      });
      expect(songText(container)).toContain('· bar 6/12 ·');
    });

    it('follows the song the tick writes on a section change', () => {
      clock.measure = 112;
      const { container } = render(<AudioDebugHud />);
      act(() => {
        useLocaleStore.getState().setLocaleData(DEFAULT_LOCALE_ID, {
          song: {
            songIndex: 0,
            // World 0:0's first chorus: index 2 since the bands (CHORD_GRAMMAR Task 33) lay a breath before it.
            section: { index: 2, start: 112, bars: 24, hold: 2, map: [50, 50], take: 1, groups: [{ ids: ['a1', 'a2'], from: 112, to: 135, weight: 1 }], singers: [] },
          },
        });
      });
      expect(songText(container)).toMatch(/^song 0 · chorus 3\/\d+ · bar 1\/24 · hold 2 · out 2$/);
    });

    it('shows a dash with no song on the locale', () => {
      useLocaleStore.setState({ locales: { [DEFAULT_LOCALE_ID]: { ...DEFAULT_LOCALE, coordinates: { x: 0, y: 0 } } } });
      const { container } = render(<AudioDebugHud />);
      expect(songText(container)).toBe('song -');
    });

    // The catalogue, Task 6 (docs/specs/THE_CATALOGUE.md §1.6, §1.14): the overlay hands in the pin read at boot, so the
    // song line and the chord line read the pinned song.
    it('reads the pin read at boot: the song line s tail and the chord line s progression', () => {
      const spy = vi.spyOn(debugParams, 'getSongPin').mockReturnValue({ progressions: { intro: 'D:I-vi7-IV-ii7-V' }, opensOn: 'intro' });
      try {
        clock.measure = 104;
        const { container } = render(<AudioDebugHud />);
        expect(songText(container)).toMatch(/^song 0 · intro 1\/\d+ · bar 5\/12 · hold 2 · out 2 · pin intro:D:I-vi7-IV-ii7-V$/);
        const chord = [...container.querySelectorAll('.audio-debug-hud > div')].map((d) => d.textContent!).find((t) => t.startsWith('chord '));
        // Bar 5 of the intro, two bars a chord: the pin's third chord, IV in D.
        expect(chord).toMatch(/^chord 3\/5 · intro in D · IV G · /);
      } finally {
        spy.mockRestore();
      }
    });

    // CHORD_GRAMMAR Task 32 (§1.6): the song is read in the installed theme's song bands, as the engine reads it.
    it('hands the lines the installed theme s song bands', () => {
      const build = vi.spyOn(hudLines, 'buildHudLines');
      try {
        withLoading({ theme: 'trench', aspects: {} }, () => render(<AudioDebugHud />));
        expect(build).toHaveBeenCalled();
        expect(build.mock.calls[0][1].bands).toEqual(songBandsOf(resolveBands('trench', {})));
      } finally {
        build.mockRestore();
      }
    });
  });

  // Roadmap 99 Task 19 (docs/specs/COMPANY_MELODY.md A21): the seats line reads the locale's robots.
  describe('the seats line', () => {
    const seatsText = (container: HTMLElement) =>
      [...container.querySelectorAll('.audio-debug-hud > div')].map((d) => d.textContent!).find((t) => t.startsWith('seats'));
    const member = (id: string, name: string, docking: 'active' | 'docked' = 'active') =>
      ({ id, name, companyId: 'c1', docking, activity: docking === 'active' ? 'working' : 'charging' });

    beforeEach(() => {
      useAttenuationStyleStore.setState({ attenuationStyles: [{ ...DEFAULT_PELAGOS }], currentAttenuationStyleId: DEFAULT_PELAGOS.id });
      useLocaleStore.setState({
        locales: {
          [DEFAULT_LOCALE_ID]: {
            ...DEFAULT_LOCALE,
            robots: [member('r1', 'Solar Seeker'), member('r2', 'Glass Pilot')],
          } as unknown as typeof DEFAULT_LOCALE,
        },
      });
    });

    it("names the locale's seats, and follows a member docking", () => {
      const { container } = render(<AudioDebugHud />);
      expect(seatsText(container)).toBe('seats Solar Seeker L · Glass Pilot 2');
      act(() => {
        useLocaleStore.getState().updateRobot(DEFAULT_LOCALE_ID, 'r1', { docking: 'docked', activity: 'charging' });
      });
      expect(seatsText(container)).toBe('seats Glass Pilot L');
    });
  });
});
