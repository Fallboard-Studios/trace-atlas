// ========================================
// IMPORTS
// ========================================
import { memo, useMemo, useRef } from 'react';

import type { Robot } from '../../types/Robot';
import {
  bodyShapeFromAdsr,
  calculateBodyScale,
  calculateLampIntensity,
  computeBatteryDimOpacity,
  layerLitLevel,
  LAMP_MIN,
} from './robotVisualHelpers';
import { useUIStore } from '../../stores/uiStore';
import { useLocaleStore } from '../../stores/localeStore';
import { useActiveLocaleId } from '../../utils/localeHelpers';
import { RobotGem, type RobotGemOrbiters, type RobotGemGlow } from './gem/RobotGem';
import { useOrbiterMotion } from './gem/useOrbiterMotion';
import { usePowerMotion } from './gem/usePowerMotion';
import { useNoteLights } from './gem/useNoteLights';
import { getRobotGem } from './gem/polygon';
import { gemPalette } from './gem/gemPalette';
import { batteryFacetContrast } from './gem/gemShading';
import { orbiterDials } from './gem/orbiterDials';
import { orbiterPlan } from './gem/orbiterMotion';
import { useNoteCloud } from './notes/useNoteCloud';
import { noteColor } from './notes/noteRows';

// ========================================
// TYPES
// ========================================
interface RobotBodyProps {
  robot: Robot;
  /**
   * When true, renders as if local time is always neutral (no day/night dimming) — used by the
   * selection card and the detail avatar so they read the same at any time of day. Battery dim
   * is a separate, non-audio signal and is unaffected either way.
   */
  ignoreDaylight?: boolean;
  /**
   * When true, draws at scale 1 so the robot exactly fills its own canvas — the card and avatar
   * pair this with gemViewBox, fitting every robot to its tile. Body scale (octave range ×
   * attack, up to 1.69) still shows in-world, where nothing frames it.
   */
  ignoreScale?: boolean;
  /**
   * 'world' | 'avatar' enables orbiter motion — passed through to `RobotGem`'s `orbiters.motion`.
   * `Robot.tsx` passes 'world' and `RobotScreen.tsx`'s avatar passes 'avatar'; a caller that omits it
   * (the roster's gems) stays on the static path.
   */
  motion?: 'world' | 'avatar';
}

/** Same default the hand-drawn shapes applied when a fixture omitted identityColor. */
const FALLBACK_IDENTITY = '#78cce2';

// ========================================
// COMPONENT
// ========================================
/**
 * RobotBody — a gem polygon robot (Roadmap Phase 39, docs/specs/GEM_POLYGON_ROBOTS.md §1.5).
 *
 * The body is seeded identity, not audio: its geometry is getRobotGem(robot.gemSeed) and its
 * colour robot.identityColor. Audio reaches it through three continuous dials only — light
 * intensity, each Mid's lit level, and scale — computed in the memo below, which nothing
 * non-audio may enter (backlog item 22: the once/sec daylight tick must not recompute it).
 *
 * Every boundary line is one fixed width (gemLines.ts, backlog 85), so there is no line memo and nothing flickers on
 * an edit. The halo waves Phase 41 added for the station arcs went with the stations (roadmap 107 Task 30). On cards
 * (no `motion`) the orbiter hook is disabled — `enabled: false` returns before touching GSAP.
 */
export const RobotBody = memo(function RobotBody({ robot, ignoreDaylight, ignoreScale, motion }: RobotBodyProps) {
  // Day/night from the active locale's local time (0..24, written once a second by
  // AttenuationStyleView) — the same curve buildings use.
  // A body that ignores daylight (the roster's gems) reads a constant, so the once-a-second clock tick
  // does not re-render it.
  const localTime = useUIStore((s) => (ignoreDaylight ? 12 : (s.activeLocaleLocalTime ?? 12)));
  const daylight = ignoreDaylight ? 1 : 0.5 + 0.5 * Math.sin(((localTime - 6) / 24) * Math.PI * 2);

  // Battery is not audio — outside the memo.
  const dimOpacity = computeBatteryDimOpacity(robot.batteryLevel);

  // Audio only. Inputs: the envelope, the octave range and the layer gains.
  const audio = useMemo(() => {
    const { adsr, layers } = robot.audioAttributes;
    const octaveRange = robot.audioAttributes.octaveRange ?? robot.octaveRange;
    const bodyShape = bodyShapeFromAdsr(adsr);
    const midLit: [number, number] = [layerLitLevel(layers?.[1]?.gain), layerLitLevel(layers?.[2]?.gain)];
    return {
      scale: calculateBodyScale(octaveRange, bodyShape.scale),
      lampIntensity: calculateLampIntensity(layers, bodyShape.detail),
      // Coaxial (layers[1]) lights midLeft, Harmonic (layers[2]) midRight.
      midLit,
    };
  }, [robot.audioAttributes, robot.octaveRange]);

  // Composition only — separate from the audio memo above so an envelope edit never recomputes
  // this, and a composition edit never recomputes that (backlog item 22's same discipline).
  const composition = useMemo(
    () =>
      orbiterDials({
        rhythmicDensity: robot.rhythmicDensity,
        rhythmicMotifLength: robot.rhythmicMotifLength,
      }),
    [robot.rhythmicDensity, robot.rhythmicMotifLength],
  );
  // Seeded layout — a Map hit after the first render of this seed, outside both memos.
  const plan = orbiterPlan(robot.gemSeed);

  // Company colour — the one non-audio visual input, which the glow and the note cloud read. The selector returns a
  // single string, so only a colour change of *this* robot's company re-renders the body.
  const localeId = useActiveLocaleId();
  const companyColor = useLocaleStore((s) => s.locales[localeId]?.companies?.find((c) => c.id === robot.companyId)?.color);

  // Seeded identity — a Map hit after the first render of this seed.
  const gem = getRobotGem(robot.gemSeed);
  const palette = gemPalette(gem, robot.identityColor ?? FALLBACK_IDENTITY, daylight, audio.midLit, batteryFacetContrast(dimOpacity));
  const lightOpacity = (LAMP_MIN + (1 - LAMP_MIN) * audio.lampIntensity) * dimOpacity;

  const orbiters: RobotGemOrbiters = {
    count: composition.count,
    size: composition.size,
    cornerOrder: plan.cornerOrder,
    motion: motion !== undefined,
  };

  const gemRef = useRef<SVGGElement>(null);
  const motionEnabled = motion !== undefined;

  useOrbiterMotion({
    root: gemRef,
    robotId: robot.id,
    context: motion ?? 'world',
    gem,
    plan,
    dials: composition,
    enabled: motionEnabled,
  });

  // The power handle (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4), world only: a robot going home powers down to
  // the battery dim's deepest look before it swims off, and one sliding out powers up. Its tween writes on the root,
  // never React or the store; the battery dim drawn here is what it combines with, the deeper of the two showing.
  const powered = motion === 'world';
  usePowerMotion({ root: gemRef, robotId: robot.id, context: motion ?? 'world', dimOpacity, enabled: powered });

  // The glow (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15), world only: a soft light around the fixed body's outline in its
  // company's colour, else its identity colour. Identity, not audio; the battery dim reaches it as it does the lights.
  const glow: RobotGemGlow | undefined = powered
    ? { color: companyColor ?? (robot.identityColor || FALLBACK_IDENTITY), dim: dimOpacity, filterId: `glow-${robot.id}` }
    : undefined;
  // The note lights (§1.15 step 4), world only: the Top's two lights flash with the robot's own notes, taking turns,
  // fed by note events. The glow stays steady.
  useNoteLights({ root: gemRef, robotId: robot.id, enabled: powered });

  // The note cloud (docs/specs/ROBOT_NOTE_CLOUD.md §1.3–§1.8), on the desk avatar alone: never in the world (§8.4,
  // Crawford 2026-11-13: it makes no sense there, by the lore or to the eye) and never on a card. Its colour is the
  // company's, else the identity hue's complement. It places every note at the peak strength (the hook's), and its
  // pixel is the fit its box wrote (`--note-fit-scale`), read from the inline style when a note arrives: no layout read.
  useNoteCloud({
    root: gemRef,
    robotId: robot.id,
    enabled: motion === 'avatar',
    gem,
    scale: ignoreScale ? 1 : audio.scale,
    color: noteColor(robot.identityColor || FALLBACK_IDENTITY, companyColor),
    pxPerUnit: () => parseFloat(gemRef.current?.closest<HTMLElement>('[data-note-cloud]')?.style.getPropertyValue('--note-fit-scale') ?? ''),
  });

  return (
    <RobotGem
      ref={gemRef}
      gem={gem}
      palette={palette}
      lightOpacity={lightOpacity}
      scale={ignoreScale ? 1 : audio.scale}
      orbiters={orbiters}
      power={powered}
      glow={glow}
    />
  );
});
