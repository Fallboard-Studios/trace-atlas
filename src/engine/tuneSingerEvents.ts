// ========================================
// tuneSingerEvents (world melody B; Crawford, 2026-11-30: "a visual identifier on the robot singing the melody")
// ========================================
// Written by the engine, read by the animation layer, keyed by robot id: whether a robot is singing a bar of the
// world's tune this measure (never its own bar, never a rest). AudioEngine's takeTuneDip calls emitTuneSingers once a
// measure, the same cadence as the dip itself; a listener is handed a boolean and never the engine, so the arrow runs
// audio to visual only and Strict Separation stands. Not a store: a once-a-measure change, not a tick.
//
// Imports nothing.

type Listener = (singing: boolean) => void;

const listeners = new Map<string, Set<Listener>>();

/** The robot ids singing as of the last emitTuneSingers. */
let current: ReadonlySet<string> = new Set();

/** Listen for one robot's singing/not-singing changes. Told the current state at once. Returns the unsubscribe. */
export function onTuneSinging(robotId: string, listener: Listener): () => void {
  let set = listeners.get(robotId);
  if (!set) listeners.set(robotId, (set = new Set()));
  set.add(listener);
  listener(current.has(robotId));
  return () => {
    const live = listeners.get(robotId);
    if (!live?.delete(listener)) return;
    if (live.size === 0) listeners.delete(robotId);
  };
}

/** The engine's side (takeTuneDip): tells every robot whose membership changed since the last call. A throwing
 *  listener is reported and never reaches the next one. */
export function emitTuneSingers(singingIds: ReadonlySet<string>): void {
  const changed = new Set<string>();
  for (const id of current) if (!singingIds.has(id)) changed.add(id);
  for (const id of singingIds) if (!current.has(id)) changed.add(id);
  current = singingIds;
  for (const id of changed) {
    const set = listeners.get(id);
    if (!set) continue;
    const singing = singingIds.has(id);
    for (const listener of set) {
      try {
        listener(singing);
      } catch (error) {
        console.error('tuneSingerEvents: a listener threw', error);
      }
    }
  }
}
