// ========================================
// useNoteLights — the robot's two lights flash with its own notes, taking turns
// (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4, Task 27d)
// ========================================
// Real GSAP. The lights' timeline is driven by hand through its registered key (`note-lights-${id}`), so no test waits
// on a frame. What is read is the two levels the timeline writes as the opacity of each side's own group,
// `g.gem__note-light[data-note-light="left|right"]` (Task 27h: never a property on the root, which restyles the body).
import { useRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

vi.unmock('gsap');
// One GSAP, as in the built app (the real-GSAP useGSAP recipe).
gsap.registerPlugin(useGSAP);

import { useNoteLights, noteLightColour, NOTE_LIGHT_ATTR } from './useNoteLights';
import { POWER_GLOW_VAR } from './usePowerMotion';
import {
  NOTE_LIGHT_FALL_SECONDS,
  NOTE_LIGHT_FLOOR,
  NOTE_LIGHT_LIGHTNESS,
  NOTE_LIGHT_RISE_SECONDS,
  NOTE_LIGHT_SATURATION,
} from '../../../constants';
import {
  getTimeline,
  getTimelineScope,
  killAllTimelines,
  pauseWorldTimelines,
  resumeWorldTimelines,
  timelineMap,
} from '../../../animation/timelineMap';
import { emitRobotNote, hasRobotNoteListener } from '../../../engine/noteEvents';

// ========================================
// FIXTURES
// ========================================
const KEY = 'note-lights-r1';
const RISE = NOTE_LIGHT_RISE_SECONDS;
const FALL = NOTE_LIGHT_FALL_SECONDS;
const FLOOR = NOTE_LIGHT_FLOOR;

/** A body's root holding the Top's two lights as RobotGem draws them on a power body: each light's own group keeps
 *  the dial (`opacity`), and its inner group is the side's. `generation` as the lights' key redraws them (a re-render
 *  that replaces the groups). */
function Harness({ robotId = 'r1', enabled = true, generation = 0 }: { robotId?: string; enabled?: boolean; generation?: number }) {
  const ref = useRef<SVGGElement>(null);
  useNoteLights({ root: ref, robotId, enabled });
  return (
    <svg>
      <g className="gem" ref={ref}>
        {(['right', 'left'] as const).map((side) => (
          <g key={`${generation}-${side}`} className="gem__light" opacity={0.7}>
            <g className="gem__note-light" {...{ [NOTE_LIGHT_ATTR]: side }} />
          </g>
        ))}
      </g>
    </svg>
  );
}

function root(container: HTMLElement): SVGGElement {
  const el = container.querySelector<SVGGElement>('g.gem');
  if (!el) throw new Error('no gem root');
  return el;
}

type Side = 'left' | 'right';

function group(container: HTMLElement, side: Side): SVGGElement {
  const el = container.querySelector<SVGGElement>(`g.gem__note-light[${NOTE_LIGHT_ATTR}="${side}"]`);
  if (!el) throw new Error(`no ${side} note light`);
  return el;
}

/** The raw opacity written on a side's group, '' when nothing has been. */
const raw = (container: HTMLElement, side: Side) => group(container, side).style.getPropertyValue('opacity');
const light = (container: HTMLElement, side: Side) => Number(raw(container, side));

/** The note-light custom properties on the root's style: none, since Task 27h. */
const rootLightProps = (container: HTMLElement) =>
  [...root(container).style].filter((p) => p.startsWith('--gem-note-light'));

/** The registered timeline, moved to `seconds` from its start and held there (paused), so the ticker does not carry it
 *  on before the next read or note. */
function lightsTo(seconds: number): void {
  const tl = getTimeline(KEY);
  if (!tl) throw new Error('no note-lights timeline registered');
  act(() => {
    // `pause(seconds)` would suppress the onUpdate that writes the levels; pause, then seek.
    tl.pause();
    tl.time(seconds);
  });
}

function note(lead: number, robotId = 'r1', pitch = 'C4'): void {
  act(() => emitRobotNote(robotId, { lead, duration: 0.2, at: 1, note: pitch }));
}

/** The fill written on a side's group, '' when nothing has been. */
const fill = (container: HTMLElement, side: Side) => group(container, side).style.getPropertyValue('fill');

/** A colour as the style keeps it once written (the DOM may normalise it). */
function styled(colour: string): string {
  const el = document.createElement('div');
  el.style.setProperty('fill', colour);
  return el.style.getPropertyValue('fill');
}

const reduceMotion = () =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));

// ========================================
// TESTS
// ========================================
describe('useNoteLights — the two lights flash with the robot’s own notes, taking turns (§1.15 step 4)', () => {
  beforeEach(() => {
    killAllTimelines();
  });

  afterEach(() => {
    cleanup();
    resumeWorldTimelines();
    killAllTimelines();
    vi.unstubAllGlobals();
  });

  it('mounting writes the floor on both sides and listens to its robot’s notes', () => {
    const { container } = render(<Harness />);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 10);
    expect(light(container, 'right')).toBeCloseTo(FLOOR, 10);
    expect(hasRobotNoteListener('r1')).toBe(true);
  });

  it('a note flashes its light at its lead: the floor until then, 1 by lead + rise, the floor again by lead + rise + fall', () => {
    const { container } = render(<Harness />);
    const lead = 0.2;
    note(lead);
    expect(getTimelineScope(KEY)).toBe('world');
    lightsTo(0);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 5);
    lightsTo(lead - 0.01);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 5);
    lightsTo(lead + RISE / 2);
    expect(light(container, 'left')).toBeGreaterThan(FLOOR);
    lightsTo(lead + RISE);
    expect(light(container, 'left')).toBeCloseTo(1, 5);
    lightsTo(lead + RISE + FALL / 2);
    const mid = light(container, 'left');
    expect(mid).toBeGreaterThan(FLOOR);
    expect(mid).toBeLessThan(1);
    lightsTo(lead + RISE + FALL);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 5);
  });

  it('a light never goes above 1 or below the floor through a flash', () => {
    const { container } = render(<Harness />);
    note(0.15);
    const end = 0.15 + RISE + FALL;
    for (let i = 0; i <= 200; i += 1) {
      lightsTo((end * i) / 200);
      expect(light(container, 'left')).toBeLessThanOrEqual(1 + 1e-9);
      expect(light(container, 'left')).toBeGreaterThanOrEqual(FLOOR - 1e-9);
    }
  });

  it('notes take turns: left, right, left', () => {
    const { container } = render(<Harness />);
    // Three told of together, a beat apart (each light at rest again before its next note).
    const leads = [0.1, 0.4, 0.7];
    for (const lead of leads) note(lead);
    const expected: Side[] = ['left', 'right', 'left'];
    leads.forEach((lead, i) => {
      lightsTo(lead + RISE);
      const lit = expected[i];
      const other: Side = lit === 'left' ? 'right' : 'left';
      expect(light(container, lit)).toBeCloseTo(1, 5);
      expect(light(container, other)).toBeCloseTo(FLOOR, 5);
    });
  });

  it('a note on one side leaves the other side’s level alone', () => {
    const { container } = render(<Harness />);
    note(0.1);
    const end = 0.1 + RISE + FALL;
    for (let i = 0; i <= 50; i += 1) {
      lightsTo((end * i) / 50);
      expect(light(container, 'right')).toBeCloseTo(FLOOR, 10);
    }
  });

  it('a second note on the same side, landing mid-fall, rises from the level it finds', () => {
    const { container } = render(<Harness />);
    note(0.1); // left
    note(0.1); // right, so the next note is the left's again
    lightsTo(0.1 + RISE + FALL / 3);
    const found = light(container, 'left');
    expect(found).toBeGreaterThan(FLOOR + 0.05);
    expect(found).toBeLessThan(1 - 0.05);
    note(0.02); // left
    // Until it lands the first flash's fall carries on from where it was found, smoothly.
    lightsTo(0);
    expect(light(container, 'left')).toBeCloseTo(found, 10);
    lightsTo(0.02);
    const landed = light(container, 'left');
    expect(landed).toBeLessThanOrEqual(found);
    expect(landed).toBeGreaterThan(FLOOR + 0.05);
    // From the level it finds when it lands it rises to 1, never dropping first.
    let last = landed;
    for (let i = 1; i <= 40; i += 1) {
      lightsTo(0.02 + (RISE * i) / 40);
      const v = light(container, 'left');
      expect(v).toBeGreaterThanOrEqual(last - 1e-9);
      last = v;
    }
    expect(light(container, 'left')).toBeCloseTo(1, 5);
  });

  it('a note told of before its side’s last note lands does not cancel that flash', () => {
    const { container } = render(<Harness />);
    note(0.2); // left
    note(0.25); // right
    lightsTo(0.1);
    // The third, the left's again, is told of now, 0.1 s before the left's first sounds, and sounds 0.4 s from now.
    note(0.4);
    lightsTo(0.1 + RISE);
    expect(light(container, 'left')).toBeCloseTo(1, 5);
    lightsTo(0.4 + RISE);
    expect(light(container, 'left')).toBeCloseTo(1, 5);
    lightsTo(0.4 + RISE + FALL);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 5);
  });

  it('a fast part shows every note: sixteenths at 160 BPM each reach 1 on their own light and each light is back near its floor before its next note', () => {
    const { container } = render(<Harness />);
    const gap = 0.09;
    const leads = [0.1, 0.1 + gap, 0.1 + 2 * gap, 0.1 + 3 * gap, 0.1 + 4 * gap, 0.1 + 5 * gap];
    for (const lead of leads) note(lead);
    leads.forEach((lead, i) => {
      const side: Side = i % 2 === 0 ? 'left' : 'right';
      lightsTo(lead + RISE);
      expect(light(container, side)).toBeCloseTo(1, 5);
      const next = leads[i + 2];
      if (next !== undefined) {
        lightsTo(next - 1e-6);
        expect(light(container, side)).toBeLessThan(FLOOR + 0.1);
      }
    });
  });

  it('another robot’s note moves nothing', () => {
    const { container } = render(<Harness />);
    note(0.1, 'r2');
    expect(getTimeline(KEY)).toBeUndefined();
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 10);
    expect(light(container, 'right')).toBeCloseTo(FLOOR, 10);
  });

  it('writes only the lights’ levels, never the glow’s power level', () => {
    const { container } = render(<Harness />);
    note(0.1);
    lightsTo(0.1 + RISE);
    expect(root(container).style.getPropertyValue(POWER_GLOW_VAR)).toBe('');
  });

  // Task 27h: a property on the root inherits, so every flash frame restyled the whole body (Gate 2a's A/B).
  it('writes nothing on the root: no note-light property after mount or through a flash', () => {
    const { container } = render(<Harness />);
    expect(rootLightProps(container)).toEqual([]);
    note(0.1);
    lightsTo(0.1 + RISE);
    expect(light(container, 'left')).toBeCloseTo(1, 5);
    expect(rootLightProps(container)).toEqual([]);
  });

  it('the light’s own group keeps its dial opacity and is never written', () => {
    const { container } = render(<Harness />);
    note(0.1);
    note(0.12);
    lightsTo(0.12 + RISE);
    for (const L of container.querySelectorAll<SVGGElement>('g.gem__light')) {
      expect(L.getAttribute('opacity')).toBe('0.7');
      expect(L.style.getPropertyValue('opacity')).toBe('');
    }
  });

  it('a re-render that redraws the lights is written on the new groups, the floor included, never the old', () => {
    const { container, rerender } = render(<Harness />);
    const oldLeft = group(container, 'left');
    note(0.1);
    rerender(<Harness generation={1} />);
    const newLeft = group(container, 'left');
    expect(newLeft).not.toBe(oldLeft);
    // The level is the same floor the old group was last given: it is still written on the new one.
    lightsTo(0.05);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 10);
    expect(light(container, 'right')).toBeCloseTo(FLOOR, 10);
    lightsTo(0.1 + RISE);
    expect(light(container, 'left')).toBeCloseTo(1, 5);
    expect(Number(oldLeft.style.getPropertyValue('opacity'))).toBeCloseTo(FLOOR, 10);
  });

  it('under reduced motion it writes 1 on both and never listens', () => {
    reduceMotion();
    const { container } = render(<Harness />);
    expect(light(container, 'left')).toBe(1);
    expect(light(container, 'right')).toBe(1);
    expect(hasRobotNoteListener('r1')).toBe(false);
    note(0.1);
    expect(getTimeline(KEY)).toBeUndefined();
  });

  it('disabled, it writes nothing and never listens', () => {
    const { container } = render(<Harness enabled={false} />);
    expect(raw(container, 'left')).toBe('');
    expect(raw(container, 'right')).toBe('');
    expect(hasRobotNoteListener('r1')).toBe(false);
  });

  it('unmount unsubscribes and leaves no note-lights timeline', () => {
    const { unmount } = render(<Harness />);
    note(0.1);
    expect(getTimeline(KEY)).toBeDefined();
    unmount();
    expect(hasRobotNoteListener('r1')).toBe(false);
    expect([...timelineMap.keys()].filter((k) => k.startsWith('note-lights-'))).toEqual([]);
  });

  // ---- The note's colour (spec §1.15 step 4, amended 2026-12-29, Task 33e) ----
  it('before any note neither light is given a colour', () => {
    const { container } = render(<Harness />);
    expect(fill(container, 'left')).toBe('');
    expect(fill(container, 'right')).toBe('');
  });

  it('a note’s light takes the note’s colour when the note lands, not when told of, and the other light is untouched', () => {
    const { container } = render(<Harness />);
    note(0.2, 'r1', 'G4'); // left
    lightsTo(0.1);
    expect(fill(container, 'left')).toBe('');
    lightsTo(0.2 + RISE / 2);
    expect(fill(container, 'left')).toBe(styled(noteLightColour('G4')!));
    expect(fill(container, 'right')).toBe('');
  });

  it('notes taking turns each colour their own light', () => {
    const { container } = render(<Harness />);
    note(0.1, 'r1', 'D3'); // left
    note(0.2, 'r1', 'F5'); // right
    lightsTo(0.2 + RISE);
    expect(fill(container, 'left')).toBe(styled(noteLightColour('D3')!));
    expect(fill(container, 'right')).toBe(styled(noteLightColour('F5')!));
  });

  it('a light at rest keeps its last note’s colour; an unreadable note leaves the colour as it stands', () => {
    const { container } = render(<Harness />);
    note(0.1, 'r1', 'A4'); // left
    note(0.1, 'r1', 'E4'); // right
    lightsTo(0.1 + RISE + FALL + 0.05);
    expect(fill(container, 'left')).toBe(styled(noteLightColour('A4')!));
    note(0.05, 'r1', 'X9'); // left, unreadable
    lightsTo(0.05 + RISE + FALL);
    expect(light(container, 'left')).toBeCloseTo(FLOOR, 5);
    expect(fill(container, 'left')).toBe(styled(noteLightColour('A4')!));
  });

  it('under reduced motion no colour is written', () => {
    reduceMotion();
    const { container } = render(<Harness />);
    note(0.1, 'r1', 'G4');
    expect(fill(container, 'left')).toBe('');
    expect(fill(container, 'right')).toBe('');
  });

  it('the world’s power-off pause holds both levels where they stand', () => {
    const { container } = render(<Harness />);
    note(0.1);
    note(0.12);
    const tl = getTimeline(KEY)!;
    // A plain seek, left playing, so the pause below is the world's.
    act(() => {
      tl.time(0.12 + RISE + FALL / 4);
    });
    expect(tl.paused()).toBe(false);
    act(() => pauseWorldTimelines());
    expect(tl.paused()).toBe(true);
    const held = { left: light(container, 'left'), right: light(container, 'right') };
    expect(held.left).toBeGreaterThan(FLOOR);
    expect(held.right).toBeGreaterThan(FLOOR);
    // A note told of while the world is paused rebuilds the timeline paused, and the levels stay.
    note(0.1);
    expect(getTimeline(KEY)?.paused()).toBe(true);
    expect(light(container, 'left')).toBe(held.left);
    expect(light(container, 'right')).toBe(held.right);
  });
});

describe('noteLightColour — the pitch classes round the colour wheel in fifths (§1.15 step 4, amended 2026-12-29)', () => {
  const hsl = (hue: number) => `hsl(${hue}, ${NOTE_LIGHT_SATURATION}%, ${NOTE_LIGHT_LIGHTNESS}%)`;

  it('C, G, D and F sit at hues 0, 30, 60 and 330: one step round the wheel a fifth', () => {
    expect(noteLightColour('C4')).toBe(hsl(0));
    expect(noteLightColour('G4')).toBe(hsl(30));
    expect(noteLightColour('D4')).toBe(hsl(60));
    expect(noteLightColour('F4')).toBe(hsl(330));
  });

  it('every pitch class has its own hue, twelve in all', () => {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    expect(new Set(names.map((n) => noteLightColour(`${n}4`))).size).toBe(12);
  });

  it('a sharp and its flat are one colour, and the octave changes nothing', () => {
    expect(noteLightColour('C#4')).toBe(noteLightColour('Db4'));
    expect(noteLightColour('A2')).toBe(noteLightColour('A6'));
  });

  it('a note it cannot read has no colour', () => {
    expect(noteLightColour('X9')).toBeNull();
    expect(noteLightColour('')).toBeNull();
  });
});
