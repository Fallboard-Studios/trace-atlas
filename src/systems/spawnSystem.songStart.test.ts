// ========================================
// IMPORTS
// ========================================
import { describe, it, expect } from 'vitest';

import { companyIdsByIndex, generateSongStart } from './spawnSystem';
import { SIM_SEED_COORDS, simNoiseMap } from './lifecycleSim';
import { stepSongLifecycle, type SongLifecycleSnapshot } from './robotSystems';
import { castGroups, castOf, holdFor, sectionBars, songOf } from '../engine/songForm';
import { PROGRESSIONS } from '../data/songTables';
import { getUniformSeededVal } from '../utils/getSeededVal';
import { DockingState } from '../types/Robot';
import { MAX_ROBOTS } from '../constants';

// ========================================
// HELPERS
// ========================================
const keyOf = ({ x, y }: { x: number; y: number }) => `${x}:${y}`;

/** A world's start at `bpm` from `startMeasure`. */
const startOf = (c: { x: number; y: number }, bpm = 60, startMeasure = 0) =>
  generateSongStart(simNoiseMap(c.x, c.y), { bpm, worldKey: keyOf(c), startMeasure });

/** The start as the song step's snapshots, under the placeholder ids the cast names. */
const snapshotsOf = (entries: ReturnType<typeof startOf>['entries']): SongLifecycleSnapshot[] =>
  entries.map((e, i) => ({ id: `roster-${i}`, ...e }));

/** The opener's first cast, read independently: the seeded companies by roster index, cast by songForm's own rule. */
function openerCast(c: { x: number; y: number }): string[] {
  const companyOf = companyIdsByIndex(simNoiseMap(c.x, c.y));
  const roster = Array.from({ length: MAX_ROBOTS }, (_, i) => ({ id: `roster-${i}`, companyId: companyOf.get(i) }));
  return castOf(songOf(keyOf(c), 0), 0, castGroups(roster, 0));
}

/** Every tempo the hold changes at, and the slider's ends. */
const TEMPOS = [20, 25, 59, 60, 119, 120, 160, 200];

// ========================================
// TESTS
// ========================================

// Roadmap 97 Task 25 (docs/specs/SONG_FORM.md §1.11): a world starts on its opener.
describe('generateSongStart (roadmap 97 Task 25, spec §1.11)', () => {
  it("the opener's first cast is Active at 100 and every other robot Docked at its seeded level, in all 121 grid worlds", () => {
    let docked = 0;
    for (const c of SIM_SEED_COORDS) {
      const { entries } = startOf(c);
      expect(entries).toHaveLength(MAX_ROBOTS);
      const cast = new Set(openerCast(c));
      const noiseMap = simNoiseMap(c.x, c.y);
      entries.forEach((e, i) => {
        if (cast.has(`roster-${i}`)) {
          expect({ docking: e.docking, batteryLevel: e.batteryLevel }, `${keyOf(c)} #${i}`).toEqual({ docking: DockingState.Active, batteryLevel: 100 });
        } else {
          docked++;
          expect(e.docking, `${keyOf(c)} #${i}`).toBe(DockingState.Docked);
          expect(e.batteryLevel, `${keyOf(c)} #${i}`).toBe(Math.floor(getUniformSeededVal(noiseMap, 'roster.dockedBattery', i, 0, 100)));
        }
      });
    }
    // Not vacuous: most robots start home.
    expect(docked).toBeGreaterThan(SIM_SEED_COORDS.length * 4);
  });

  it('starts at least one robot out in every grid world, at every tempo', () => {
    for (const c of SIM_SEED_COORDS) {
      for (const bpm of [20, 60, 200]) {
        const { entries, song } = startOf(c, bpm);
        expect(song.section.cast.length, `${keyOf(c)} @${bpm}`).toBeGreaterThan(0);
        expect(entries.some((e) => e.docking === DockingState.Active), `${keyOf(c)} @${bpm}`).toBe(true);
      }
    }
  });

  it("each robot carries its seeded company, as spawnInitialCompanies names it", () => {
    for (const c of SIM_SEED_COORDS.slice(0, 30)) {
      const companyOf = companyIdsByIndex(simNoiseMap(c.x, c.y));
      startOf(c).entries.forEach((e, i) => expect(e.companyId, `${keyOf(c)} #${i}`).toBe(companyOf.get(i)));
    }
  });

  it("the section is the opener's first, on the start measure, with the hold of the tempo handed in", () => {
    for (const c of SIM_SEED_COORDS.slice(0, 20)) {
      for (const bpm of TEMPOS) {
        for (const startMeasure of [0, 37]) {
          const { song } = startOf(c, bpm, startMeasure);
          const intro = songOf(keyOf(c), 0).sections[0];
          const chords = PROGRESSIONS.find((p) => p.id === intro.progressionId)!.chords.length;
          expect(intro.type).toBe('intro');
          expect(song, `${keyOf(c)} @${bpm} from ${startMeasure}`).toEqual({
            songIndex: 0,
            section: {
              index: 0,
              start: startMeasure,
              hold: holdFor(bpm),
              bars: sectionBars(chords, holdFor(bpm), intro.passes),
              cast: openerCast(c),
            },
          });
        }
      }
    }
  });

  it('stepping the start once with stepSongLifecycle changes no moves: the start wrote the ones the step writes', () => {
    let exits = 0;
    let entrances = 0;
    for (const c of SIM_SEED_COORDS) {
      for (const bpm of [20, 60, 200]) {
        const startMeasure = 12;
        const { entries, song } = startOf(c, bpm, startMeasure);
        const before = snapshotsOf(entries);
        const after = stepSongLifecycle(before, song, startMeasure + 1, { bpm, worldKey: keyOf(c) });
        const moves = (r: SongLifecycleSnapshot) => ({ entersAtMeasure: r.entersAtMeasure, exitsAtMeasure: r.exitsAtMeasure });
        expect(after.roster.map(moves), `${keyOf(c)} @${bpm}`).toEqual(before.map(moves));
        expect(after.song, `${keyOf(c)} @${bpm}`).toEqual(song);
        exits += before.filter((r) => r.exitsAtMeasure !== undefined).length;
        entrances += before.filter((r) => r.entersAtMeasure !== undefined).length;
      }
    }
    // Not vacuous: the start writes both moves, and many of them.
    expect(exits).toBeGreaterThan(SIM_SEED_COORDS.length);
    expect(entrances).toBeGreaterThan(SIM_SEED_COORDS.length);
  });

  it("an out robot's exit is the last bar of its run, and a home robot's entrance the first bar of the first section to cast it", () => {
    for (const c of SIM_SEED_COORDS.slice(0, 20)) {
      const { entries, song } = startOf(c, 60, 0);
      const { section } = song;
      entries.forEach((e, i) => {
        if (e.docking === DockingState.Active) {
          // The intro's cast is the elsewhere group, which no chorus casts: the run ends on the intro's last bar.
          expect(e.exitsAtMeasure, `${keyOf(c)} #${i}`).toBe(section.start + section.bars - 1);
          expect(e.entersAtMeasure).toBeUndefined();
        } else {
          expect(e.exitsAtMeasure).toBeUndefined();
          if (e.entersAtMeasure !== undefined) expect(e.entersAtMeasure).toBeGreaterThanOrEqual(section.start + section.bars);
        }
      });
      // The opener's chorus comes out on the intro's last bar line.
      const next = entries.filter((e) => e.entersAtMeasure === section.start + section.bars);
      expect(next.length, keyOf(c)).toBeGreaterThan(0);
    }
  });

  it('gives the same world the same start twice', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 10)) expect(startOf(c, 87, 12)).toEqual(startOf(c, 87, 12));
  });
});
