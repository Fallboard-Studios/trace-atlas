// ========================================
// useTuneSingerRing (world melody B; Crawford, 2026-11-30: "a visual identifier on the robot singing the melody —
// a red ring around it is fine for now")
// ========================================
// One robot's ring: faded in while it is actually singing a bar of the world's tune, faded out the moment it is not
// (tuneSingerEvents' onTuneSinging — audio to visual only, Strict Separation). The fade runs on a registered 'world'
// timeline, so a power-off pause holds it and the ring never pops in or out.
//
// A listening aid on the dev server alone (RobotBody enables it with isTuneRingEnabled): not one of the Visual Mapping
// guardrail's overlays (day/night, battery dim, the note cloud), so a built app draws none.
import { useEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { killTimeline, setTimeline } from '../../../animation/timelineMap';
import { onTuneSinging } from '../../../engine/tuneSingerEvents';

const RING_FADE_SECONDS = 0.3;

export interface UseTuneSingerRingOptions {
  /** A node inside the robot's svg (`g.gem`); the ring is found from it with querySelector. */
  root: RefObject<SVGGElement | null>;
  robotId: string;
  /** False on a card or the avatar: the hook registers nothing. */
  enabled: boolean;
}

export function useTuneSingerRing({ root, robotId, enabled }: UseTuneSingerRingOptions): void {
  const key = `tune-singer-ring-${robotId}`;
  useEffect(() => {
    if (!enabled) return;
    const ring = root.current?.querySelector<SVGEllipseElement>('.gem__tune-ring');
    if (!ring) return;
    const unsubscribe = onTuneSinging(robotId, (singing) => {
      const tween = gsap.to(ring, { opacity: singing ? 1 : 0, duration: RING_FADE_SECONDS, ease: 'sine.inOut', overwrite: true });
      setTimeline(key, tween as unknown as ReturnType<typeof gsap.timeline>, 'world');
    });
    return () => {
      unsubscribe();
      killTimeline(key);
    };
  }, [root, robotId, enabled, key]);
}
