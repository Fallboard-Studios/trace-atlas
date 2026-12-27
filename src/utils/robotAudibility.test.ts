import { describe, it, expect } from 'vitest';

import { isDockMuted, isRobotAudible, isRobotEmitting, isRobotSounding } from './robotAudibility';
import { DockingState } from '@/types/Robot';

const OUT = DockingState.Active;
const AUDIO_MODES = ['none', 'solo', 'mute', 'highlight', undefined] as const;
const DOCKINGS = [DockingState.Active, DockingState.Recalled, DockingState.Docked, DockingState.Undocking, undefined] as const;

// Roadmap 107 (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 2): the dock's silence begins at the dock. Docked or
// Undocking is silent whatever the robot is doing (finishing its job, pausing, powering down, swimming off, sliding
// out); the activity is not read.
describe('isDockMuted: the dock\'s silence begins at the dock (roadmap 107, spec §1.13 step 2)', () => {
  it('is true for Docked and Undocking', () => {
    expect(isDockMuted(DockingState.Docked)).toBe(true);
    expect(isDockMuted(DockingState.Undocking)).toBe(true);
  });

  it('is false for Active, Recalled and a robot not yet in the store', () => {
    expect(isDockMuted(DockingState.Active)).toBe(false);
    expect(isDockMuted(DockingState.Recalled)).toBe(false); // heard until its hold's bar line
    expect(isDockMuted(undefined)).toBe(false);
  });

  it('isRobotAudible passes it through: a Docked or Undocking robot is silent, an Active or Recalled one heard', () => {
    expect(isRobotAudible('none', false, DockingState.Docked)).toBe(false);
    expect(isRobotAudible('highlight', false, DockingState.Docked)).toBe(false);
    expect(isRobotAudible('none', false, DockingState.Undocking)).toBe(false);
    expect(isRobotAudible('none', false, DockingState.Active)).toBe(true);
    expect(isRobotAudible('none', false, DockingState.Recalled)).toBe(true);
  });

  it('an Active robot is heard wherever it is, such as a missed cue emerging on its half bar', () => {
    expect(isRobotAudible('none', false, DockingState.Active)).toBe(true);
    expect(isRobotEmitting('none', false, DockingState.Active, true)).toBe(true);
  });

  it('Mute still wins and Solo still beats the dock', () => {
    expect(isRobotAudible('mute', false, DockingState.Active)).toBe(false);
    expect(isRobotAudible('mute', false, DockingState.Docked)).toBe(false);
    expect(isRobotAudible('solo', true, DockingState.Docked)).toBe(true);
    expect(isRobotAudible('solo', true, DockingState.Undocking)).toBe(true);
    expect(isRobotAudible('none', true, DockingState.Recalled)).toBe(false); // another robot's Solo
  });

  it('isRobotEmitting passes it through, and still needs the sounding set', () => {
    expect(isRobotEmitting('none', false, DockingState.Recalled, true)).toBe(true);
    expect(isRobotEmitting('none', false, DockingState.Recalled, false)).toBe(false);
    expect(isRobotEmitting('none', false, DockingState.Docked, true)).toBe(false);
    expect(isRobotEmitting('none', false, DockingState.Undocking, true)).toBe(false);
    expect(isRobotEmitting('solo', true, DockingState.Docked, true)).toBe(true);
  });
});

describe('isRobotAudible', () => {
  it('returns false when audioMode is mute, regardless of anySolo', () => {
    expect(isRobotAudible('mute', false, OUT)).toBe(false);
    expect(isRobotAudible('mute', true, OUT)).toBe(false);
  });

  it('returns true when audioMode is none/undefined/highlight and no robot is solo', () => {
    expect(isRobotAudible('none', false, OUT)).toBe(true);
    expect(isRobotAudible(undefined, false, OUT)).toBe(true);
    expect(isRobotAudible('highlight', false, OUT)).toBe(true);
  });

  it('returns false when anySolo is true and this audioMode is not solo', () => {
    expect(isRobotAudible('none', true, OUT)).toBe(false);
    expect(isRobotAudible(undefined, true, OUT)).toBe(false);
    expect(isRobotAudible('highlight', true, OUT)).toBe(false);
  });

  it('returns true when audioMode is solo, even when anySolo is true', () => {
    expect(isRobotAudible('solo', true, OUT)).toBe(true);
  });

  it('returns true when anySolo is false, unless audioMode is itself mute', () => {
    expect(isRobotAudible('none', false, OUT)).toBe(true);
    expect(isRobotAudible('solo', false, OUT)).toBe(true);
    expect(isRobotAudible('mute', false, OUT)).toBe(false);
  });

  describe('the dock mutes on its own; Solo beats it (no-silence follow-up, Crawford 2026-11-11)', () => {
    it('a Docked or Undocking robot is silent with Off, Highlight or no mode, solo or not', () => {
      for (const docking of [DockingState.Docked, DockingState.Undocking]) {
        for (const audioMode of ['none', 'highlight', undefined] as const) {
          expect(isRobotAudible(audioMode, false, docking), `${audioMode}/${docking}`).toBe(false);
          expect(isRobotAudible(audioMode, true, docking), `${audioMode}/${docking}/solo`).toBe(false);
        }
      }
    });

    it('a soloed robot is heard in the station', () => {
      expect(isRobotAudible('solo', true, DockingState.Docked)).toBe(true);
      expect(isRobotAudible('solo', true, DockingState.Undocking)).toBe(true);
    });

    it('a muted robot stays silent anywhere', () => {
      for (const docking of DOCKINGS) expect(isRobotAudible('mute', false, docking)).toBe(false);
    });

    it('a Recalled robot is heard on its way home, as an Active one is', () => {
      expect(isRobotAudible('none', false, DockingState.Recalled)).toBe(true);
      expect(isRobotAudible('highlight', false, DockingState.Recalled)).toBe(true);
    });
  });
});

describe('isRobotEmitting (monitor mode spec §1.5: the light is lit only while the robot is heard)', () => {
  it('is true for an audible robot in the sounding set, whatever its own mode but Mute', () => {
    for (const audioMode of ['none', 'highlight', undefined] as const) {
      expect(isRobotEmitting(audioMode, false, OUT, true), String(audioMode)).toBe(true);
    }
    expect(isRobotEmitting('solo', true, OUT, true)).toBe(true);
    expect(isRobotEmitting('solo', false, OUT, true)).toBe(true);
  });

  it('is false for a muted robot, sounding or not, under a Solo or not', () => {
    for (const anySolo of [false, true]) {
      for (const isSounding of [false, true]) expect(isRobotEmitting('mute', anySolo, OUT, isSounding)).toBe(false);
    }
  });

  it('is false for a robot silenced by another robot Solo, even in the sounding set', () => {
    for (const audioMode of ['none', 'highlight', undefined] as const) {
      expect(isRobotEmitting(audioMode, true, OUT, true), String(audioMode)).toBe(false);
    }
  });

  it('is false in the station unless soloed; a soloed robot in its station that is sounding is true', () => {
    for (const docking of [DockingState.Docked, DockingState.Undocking]) {
      expect(isRobotEmitting('none', false, docking, true)).toBe(false);
      expect(isRobotEmitting('highlight', false, docking, true)).toBe(false);
      expect(isRobotEmitting('solo', true, docking, true)).toBe(true);
    }
    expect(isRobotEmitting('none', false, DockingState.Recalled, true)).toBe(true); // heard on its way home
  });

  it('is false for an audible robot the budget holds standing by', () => {
    expect(isRobotEmitting('none', false, OUT, false)).toBe(false);
    expect(isRobotEmitting('highlight', false, OUT, false)).toBe(false);
    expect(isRobotEmitting('solo', true, DockingState.Docked, false)).toBe(false);
  });

  it('is isRobotAudible && isSounding for every combination', () => {
    for (const audioMode of AUDIO_MODES) {
      for (const anySolo of [false, true]) {
        for (const docking of DOCKINGS) {
          for (const isSounding of [false, true]) {
            expect(isRobotEmitting(audioMode, anySolo, docking, isSounding), `${audioMode}/${anySolo}/${docking}/${isSounding}`)
              .toBe(isRobotAudible(audioMode, anySolo, docking) && isSounding);
          }
        }
      }
    }
  });
});

describe('isRobotSounding', () => {
  it('reads every robot as sounding while the sounding list is empty (the budget system has not run, so Full is a no-op)', () => {
    expect(isRobotSounding([], 'r1')).toBe(true);
    expect(isRobotSounding([], 'anything')).toBe(true);
  });

  it('is true only for robots in a non-empty list', () => {
    expect(isRobotSounding(['r1', 'r2'], 'r1')).toBe(true);
    expect(isRobotSounding(['r1', 'r2'], 'r3')).toBe(false);
  });

  it('does not treat a partial id match as membership', () => {
    expect(isRobotSounding(['robot-12'], 'robot-1')).toBe(false);
  });
});
