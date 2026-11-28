// ========================================
// tuneSingerEvents (docs/specs/WORLD_MELODY.md §1.16, the listening switch)
// ========================================
// Who is singing the world tune now, written by the engine and read by the picture: the dev-only `?showlead` mark
// (useTuneSingerMark) rings that robot. The engine sets it once a measure, where it takes the tune's dip: the lead's
// id on a bar of the tune, null on the lead's own bars and with no lead. A listener is handed an id and never the
// engine, so the arrow runs audio to picture only, as noteEvents does. Not a store: nothing here is saved or rendered
// by React.
//
// Imports nothing.

type Listener = (robotId: string | null) => void;

/** Each subscription is its own entry, so the same function can listen twice and a spent unsubscribe removes only its
 *  own. */
const listeners = new Set<{ listener: Listener }>();
let singer: string | null = null;

/** Listen for a change of singer. Returns the unsubscribe. */
export function onTuneSinger(listener: Listener): () => void {
  const entry = { listener };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}

/** The robot singing the tune now, or null. */
export function getTuneSinger(): string | null {
  return singer;
}

/** The engine's side: tells every listener when the singer changes, and nobody when it has not. A throwing listener
 *  is reported and reaches neither the caller nor the next listener. */
export function setTuneSinger(robotId: string | null): void {
  if (robotId === singer) return;
  singer = robotId;
  for (const { listener } of listeners) {
    try {
      listener(robotId);
    } catch (error) {
      console.error('tuneSingerEvents: a singer listener threw', error);
    }
  }
}
