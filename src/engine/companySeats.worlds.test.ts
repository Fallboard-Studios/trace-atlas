// ========================================
// IMPORTS
// ========================================
// The worlds sweep of docs/specs/COMPANY_MELODY.md §5.1 over every seeded company lead of the 121 sim worlds, in its
// own file so it runs in parallel with the unit file (as melodyDevelopment.worlds.test.ts does).
import { describe, it, expect } from 'vitest';
import { chairEvents, seatChair, type SeatChair } from './companySeats';
import { chordLadder, stepInPalette, voiceChord } from './harmonySystem';
import { ROLES as CHORD_ROLES } from '../data/chordRoles';
import { developMelody, developmentFloor } from './melodyDevelopment';
import { composeRobotMelody } from './regenerateMelody';
import { generateCompanyMembership, generateRobotRosterBaseline } from '../systems/spawnSystem';
import { SIM_SEED_COORDS, simNoiseMap } from '../systems/lifecycleSim';
import { getUniformSeededVal } from '../utils/getSeededVal';
import { getBand } from '../data/bands/loadingContext';
import { MAX_ROBOTS } from '../constants';
import type { MelodyEvent } from '../types/Robot';

// ========================================
// THE LEADS
// ========================================
interface SweepLead {
  label: string;
  /** The lead's home melody, then its developed melody at positions 1 to 4. */
  bars: MelodyEvent[][];
  range: [number, number];
  /** A chair of the company's: its second member's seeded rolls (the direction is forced both ways below). */
  chair: SeatChair;
}

/** Every seeded company's founder (its lowest index, its lead when every member is out) over the 121 worlds: its home
 *  melody as spawn composes it (melodyDevelopment.worlds.test.ts's recipe) and its developed melody at positions 1 to
 *  4, its octave range (a seeded member's is its founder's, so one range serves the lead and its chairs). */
const LEADS: SweepLead[] = SIM_SEED_COORDS.flatMap(({ x, y }) => {
  const noiseMap = simNoiseMap(x, y);
  const worldKey = `${x}:${y}`;
  const baselines = generateRobotRosterBaseline(noiseMap, MAX_ROBOTS);
  return generateCompanyMembership(noiseMap, MAX_ROBOTS).map((members) => {
    const [founder, second] = [...members].sort((a, b) => a - b);
    const b = baselines[founder];
    const compositionSeed = getUniformSeededVal(noiseMap, 'robot.compositionSeed', founder, 0, 1);
    const home = composeRobotMelody({ ...b, compositionSeed }, worldKey);
    const options = { floor: developmentFloor(b.audioAttributes.adsr.attack, getBand('bpm').max), seed: compositionSeed };
    return {
      label: `${worldKey} #${founder}`,
      bars: [home, ...[1, 2, 3, 4].map((p) => developMelody(home, p, options))],
      range: b.octaveRange,
      chair: seatChair(worldKey, `sim-${second}`),
    };
  });
});

// ========================================
// AN INDEPENDENT READING
// ========================================
// Semitones above C by note name, read apart from harmonySystem's pitchClass.
const SEMIS: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

/** Crawford's interval tables (2026-12-01) as he wrote them: second 2 under 0.90, 1 under 0.97, else 0; third 3 under
 *  0.35, 4 under 0.60, else 5. */
function tableInterval(role: 'second' | 'third', roll: number): number {
  if (role === 'second') return roll < 0.9 ? 2 : roll < 0.97 ? 1 : 0;
  return roll < 0.35 ? 3 : roll < 0.6 ? 4 : 5;
}

/** The lead note as the engine sounds it, as a note name and octave (AudioEngine's step: stepInPalette when stepped). */
function heard(palette: readonly string[], e: MelodyEvent, range: [number, number]): { name: string; octave: number } {
  if (!e.pitchStep) return { name: palette[e.noteIndex], octave: e.octave };
  const s = stepInPalette(palette, e.noteIndex, e.octave, e.pitchStep, range);
  return { name: s.note, octave: s.octave };
}

/** Why the chair's `got` is not the lead `lead` moved by `interval` along the ladder laid over `range`, or null. */
function notMoved(
  palette: readonly string[],
  lead: MelodyEvent,
  got: MelodyEvent,
  interval: number,
  up: boolean,
  range: [number, number],
): string | null {
  const ladder = chordLadder(palette);
  const L = ladder.length;
  if (got.noteIndex < 0 || got.noteIndex > 7 || !Number.isInteger(got.noteIndex)) return `slot ${got.noteIndex} out of 0..7`;
  if (!ladder.includes(got.noteIndex)) return `slot ${got.noteIndex} is not a rung`;
  if (got.octave < range[0] || got.octave > range[1]) return `octave ${got.octave} outside ${range}`;
  if (got.pitchStep !== undefined) return 'a pitchStep on a chair note';
  const h = heard(palette, lead, range);
  const rung = ladder.findIndex((slot) => SEMIS[palette[slot]] === SEMIS[h.name]);
  if (rung < 0) return `the lead's ${h.name} is not on the ladder`;
  const start = h.octave >= range[0] && h.octave <= range[1] ? h.octave : Math.floor((range[0] + range[1]) / 2);
  const from = start * L + rung;
  const room = up ? (range[1] + 1) * L - 1 - from : from - range[0] * L;
  const to = got.octave * L + ladder.indexOf(got.noteIndex);
  const want = from + (up ? 1 : -1) * Math.min(interval, room);
  if (to !== want) return `moved to ${to}, want ${want} (interval ${interval}, room ${room})`;
  const leadOwn = SEMIS[palette[got.noteIndex]] === SEMIS[h.name] && got.octave === h.octave;
  if (leadOwn && interval !== 0 && room !== 0) return 'the lead own note with an interval and room';
  return null;
}

/** Collects every lead's failures of `check`, so a miss names the lead and the run makes one assertion. */
function sweep(check: (lead: SweepLead) => string | null): string[] {
  const misses: string[] = [];
  for (const lead of LEADS) {
    const miss = check(lead);
    if (miss) misses.push(`${lead.label}: ${miss}`);
  }
  return misses.slice(0, 20);
}

const ROLES = ['second', 'third'] as const;
/** The palettes a chair is swept over (CHORD_GRAMMAR Task 26): every role in C at two colours, as the recipe voices
 *  it (the old table's twelve rows until then). */
const PALETTES = CHORD_ROLES.map((r) => ({ label: `${r.name} in C`, notes: voiceChord(r.name, 'C', 2).notes }));

// ========================================
// TESTS
// ========================================
describe('chairEvents over every seeded company lead of the 121 sim worlds (spec §5.1)', () => {
  it('sweeps every lead: 288 companies, each with a home melody and four developed bars', () => {
    const companies = SIM_SEED_COORDS.reduce(
      (sum, { x, y }) => sum + generateCompanyMembership(simNoiseMap(x, y), MAX_ROBOTS).length,
      0,
    );
    expect(LEADS).toHaveLength(companies);
    expect(LEADS).toHaveLength(288);
    expect(LEADS.every((l) => l.bars.length === 5 && l.bars.every((bar) => bar.length > 0))).toBe(true);
  });

  it('keeps the lead rhythm note for note: ids, starts, lengths, sixteenths, rests and marks', () => {
    expect(
      sweep((lead) => {
        for (const [p, bar] of lead.bars.entries()) {
          for (const { label, notes } of PALETTES) {
            for (const role of ROLES) {
              const got = chairEvents(notes, bar, role, lead.chair, lead.range, lead.range);
              if (got.length !== bar.length) return `p${p} ${label} ${role}: ${got.length} notes for ${bar.length}`;
              for (const [i, e] of bar.entries()) {
                const c = got[i];
                if (c.id !== e.id || c.startStep !== e.startStep || c.length !== e.length) return `p${p}: note ${i} re-timed`;
                if (c.sixteenths !== e.sixteenths || c.rest !== e.rest || c.mark !== e.mark) return `p${p}: note ${i} re-marked`;
              }
            }
          }
        }
        return null;
      }),
    ).toEqual([]);
  });

  it('moves every chair note min(interval, room) rungs along the ladder laid over its range, both roles and directions', () => {
    let notes = 0;
    expect(
      sweep((lead) => {
        for (const [p, bar] of lead.bars.entries()) {
          for (const { label, notes: palette } of PALETTES) {
            for (const role of ROLES) {
              for (const up of [true, false]) {
                const chair = { ...lead.chair, up };
                const got = chairEvents(palette, bar, role, chair, lead.range, lead.range);
                for (const [i, e] of bar.entries()) {
                  const interval = tableInterval(role, chair.rolls[e.startStep - 1]);
                  const miss = notMoved(palette, e, got[i], interval, up, lead.range);
                  if (miss) return `p${p} ${label} ${role} ${up ? 'up' : 'down'} note ${i}: ${miss}`;
                  notes++;
                }
              }
            }
          }
        }
        return null;
      }),
    ).toEqual([]);
    // Read nothing is a miss: the sweep walked every note.
    expect(notes).toBeGreaterThan(288 * 5 * 12 * 4);
  });
});
