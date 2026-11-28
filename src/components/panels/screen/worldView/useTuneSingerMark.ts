// ========================================
// useTuneSingerMark (docs/specs/WORLD_MELODY.md §1.16, the listening switch)
// ========================================
// A finding aid for the dev server: under `?showlead` the robot singing the world tune wears a red ring
// (OceanScene.css, `[data-tune-singer]` on its mover) while it sings a bar of the tune. Listens to tuneSingerEvents,
// which the engine sets once a measure, and writes one attribute on the mover getRef('robot-<id>') returns: nothing
// in state, nothing on the robot's body (its geometry, colour and dials are untouched), nothing back to the engine.
// Off, it registers nothing. Never imports AudioEngine.

import { useEffect } from 'react';

import { getTuneSinger, onTuneSinger } from '@/engine/tuneSingerEvents';
import { isSingerMarked } from '@/utils/debugParams';
import { getRef } from '@/utils/refs';

const ATTR = 'data-tune-singer';

export function useTuneSingerMark(): void {
  useEffect(() => {
    if (!isSingerMarked()) return;
    let marked: Element | null = null;
    const mark = (robotId: string | null) => {
      marked?.removeAttribute(ATTR);
      marked = robotId === null ? null : (getRef(`robot-${robotId}`) as Element | null | undefined) ?? null;
      marked?.setAttribute(ATTR, '');
    };
    mark(getTuneSinger());
    const off = onTuneSinger(mark);
    return () => {
      off();
      mark(null);
    };
  }, []);
}
