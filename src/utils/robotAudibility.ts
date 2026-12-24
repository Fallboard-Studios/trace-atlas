import { DockingState, type Robot, type RobotActivity } from '@/types/Robot';

/**
 * The dock's own mute: a robot in the station — Docked, or Undocking on its way out — is silent whatever its
 * audioMode, which stays the user's alone (Crawford, 2026-11-11: the dock used to write `audioMode` itself, which
 * overwrote a Solo, Mute or Highlight at every landing). A Recalled robot is still heard on its way home.
 *
 * "In the station" is read from the work loop's `activity` too (backlog 84, docs/specs/PLAY_UNTIL_IN_THE_STATION.md
 * §1.3): the battery lands a robot on Docked while it is still swimming home, so a Docked robot that is `'leaving'`
 * or `'hiding'` is heard; the silence begins at `'offstage'` and covers the slide out, `'emerging'` (roadmap 107,
 * docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.7). An Active `'emerging'` robot is heard. `activity` is required so no reader
 * can leave it out; an undefined one (a robot not yet in the store) is not in the station, as an undefined `docking`
 * is not.
 */
export function isDockMuted(docking: DockingState | undefined, activity: RobotActivity | undefined): boolean {
  return (docking === DockingState.Docked || docking === DockingState.Undocking) && isOutOfSight(activity);
}

/** The two activities the dock's silence covers: behind cover (`'offstage'`) and sliding out (`'emerging'`). The
 *  budget's key reads the same bit, so the move between the two recomputes nothing. */
export function isOutOfSight(activity: RobotActivity | undefined): boolean {
  return activity === 'offstage' || activity === 'emerging';
}

/**
 * True if a robot with `audioMode` and `docking` would actually be heard right now, given whether ANY robot in
 * its locale is currently soloed — mirrors AudioEngine.ts's own triggerWithCap mute/solo check
 * exactly (that check is refactored to call this instead of re-deriving the rule, see
 * docs/specs/archive/ROBOT_CARDS_REDESIGN.md §1.2). `undefined` (a robot not yet in the store, or
 * audioMode unset) behaves identically to `'none'`; an undefined docking is out of the station. Mute always wins;
 * under any Solo only the soloed robots are heard, in the station or not (Solo beats the dock); otherwise the dock
 * mutes a robot in the station.
 *
 * Takes `anySolo: boolean`, not the full locale robot list (bugfix, found live: the only thing
 * this ever read off that list was this same boolean, but every caller still had to subscribe to
 * the WHOLE array to compute it — for RobotSelectionCard.tsx specifically, that meant a fresh
 * Zustand subscription re-render on every robot-attribute write anywhere in the locale, including
 * audioSwells.ts's own 16n modulation ticks on totally unrelated robots, ~8-9x a second. Each
 * caller now derives `anySolo` itself, the way RobotSelectionCard.tsx does via a boolean-typed
 * selector — a primitive Zustand can bail out on with its own default equality check, unlike an
 * array reference that changes every tick regardless of whether solo state itself changed).
 */
export function isRobotAudible(
  audioMode: Robot['audioMode'],
  anySolo: boolean,
  docking: DockingState | undefined,
  activity: RobotActivity | undefined,
): boolean {
  if (audioMode === 'mute') return false;
  if (anySolo) return audioMode === 'solo';
  return !isDockMuted(docking, activity);
}

/**
 * True while a robot is heard right now: audible by the mute/solo/dock rule AND in the Audio Load budget's sounding
 * set (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.5). The Deck's "n of m" counts it; the mode light is lit by it.
 * `isRobotAudible`'s four arguments in its order, then `isSounding`.
 */
export function isRobotEmitting(
  audioMode: Robot['audioMode'],
  anySolo: boolean,
  docking: DockingState | undefined,
  activity: RobotActivity | undefined,
  isSounding: boolean,
): boolean {
  return isRobotAudible(audioMode, anySolo, docking, activity) && isSounding;
}

/**
 * Whether the budget lets this robot sound, for use as a per-robot boolean selector (never subscribe a card to
 * the whole list). An EMPTY list means the budget system is not running — it is cleared on stop and, once
 * running, always holds at least the minimum audible robots for any eligible one — so every robot reads as
 * sounding and Full stays exactly today's behavior.
 */
export function isRobotSounding(soundingRobotIds: readonly string[], robotId: string): boolean {
  return soundingRobotIds.length === 0 || soundingRobotIds.includes(robotId);
}
