// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi, afterEach } from 'vitest';

import { companyIdsByIndex, generateSongStart, generateSongStartAt, songStartState, spawnInitialCompanies, spawnInitialRoster } from './spawnSystem';
import * as debugParams from '../utils/debugParams';
import * as helpers from '../utils/helpers';
import type { SongPin } from '../types/song';
import { SIM_SEED_COORDS, simNoiseMap } from './lifecycleSim';
import { songListing } from './songListing';
import { stepSongLifecycle, type SongLifecycleSnapshot } from './robotSystems';
import {
  castGroups,
  castOf,
  entranceOf,
  forecast,
  holdFor,
  laySongAt,
  openingPlace,
  openSong,
  runEnd,
  sectionBars,
  songOf,
  songPlace,
  spellOf,
} from '../engine/songForm';
import { castingOf, dealtRoster } from '../engine/songSingers';
import { outOn } from '../engine/sectionGroups';
import { parseWritten } from '../engine/chordWalk';
import { resolveBands, songBandsOf } from '../data/bands/resolveBands';
import { CAST_ROWS } from '../data/songTables';
import { withLoading } from '../data/bands/loadingContext';
import { useLocaleStore } from '../stores/localeStore';
import { getUniformSeededVal } from '../utils/getSeededVal';
import { DockingState, type Robot } from '../types/Robot';
import { MAX_ROBOTS } from '../constants';

// ========================================
// HELPERS
// ========================================
const keyOf = ({ x, y }: { x: number; y: number }) => `${x}:${y}`;

/** A world's start at `bpm` from `startMeasure`. */
const startOf = (c: { x: number; y: number }, bpm = 60, startMeasure = 0) =>
  generateSongStart(simNoiseMap(c.x, c.y), { bpm, worldKey: keyOf(c), startMeasure });

/** The ids these tests name the roster by, in roster order. */
const IDS = Array.from({ length: MAX_ROBOTS }, (_, i) => `robot-${i}`);

/** The start as the song step's snapshots, under IDS. */
const snapshotsOf = (entries: ReturnType<typeof startOf>['entries']): SongLifecycleSnapshot[] =>
  entries.map((e, i) => ({ id: IDS[i], ...e }));

/** The seeded roster under IDS: each id and its company by roster index. */
function rosterUnderIds(c: { x: number; y: number }) {
  const companyOf = companyIdsByIndex(simNoiseMap(c.x, c.y));
  return IDS.map((id, i) => ({ id, companyId: companyOf.get(i) }));
}

/** The roster the opener's groups are dealt from (THE_SINGER Task 37): `roster` without the opener's singers. */
const dealtForOpener = (key: string, roster: readonly { id: string; companyId?: string }[]) =>
  dealtRoster(roster, castingOf(key, songPlace(key, 0), roster));

/** The opener's first section's group in front under IDS, read independently: the seeded companies by roster index,
 *  the section's own group by songForm's own rule (castOf), its groups dealt without the opener's singers. */
function openerFront(c: { x: number; y: number }): string[] {
  return castOf(songOf(keyOf(c), 0), 0, castGroups(dealtForOpener(keyOf(c), rosterUnderIds(c)), 0));
}

/** Trench's three song bands (docs/specs/HOW_BUSY.md §1.3). */
const TRENCH_SONG = songBandsOf(resolveBands('trench', {}));

/** A live robot as the song step's snapshot. */
const songSnapshotOf = (r: Robot): SongLifecycleSnapshot => ({
  id: r.id,
  docking: r.docking,
  batteryLevel: r.batteryLevel,
  dockingHoldUntilMeasure: r.dockingHoldUntilMeasure,
  companyId: r.companyId,
  entersAtMeasure: r.entersAtMeasure,
  exitsAtMeasure: r.exitsAtMeasure,
});

/** Every tempo the hold changes at (80 and 160 since Gate A), either side of each, and the slider's ends. */
const TEMPOS = [20, 25, 79, 80, 159, 160, 200];

// ========================================
// TESTS
// ========================================

// Roadmap 97 Task 25 (docs/specs/SONG_FORM.md §1.11): a world starts on its opener.
describe('generateSongStart (roadmap 97 Task 25, spec §1.11)', () => {
  it("the robots out on the opener's first bar are Active at 100 and every other robot Docked at its seeded level, in all 121 grid worlds (HOW_BUSY Task 13)", () => {
    let docked = 0;
    let behind = 0;
    for (const c of SIM_SEED_COORDS) {
      const { entries } = startOf(c);
      expect(entries).toHaveLength(MAX_ROBOTS);
      // Read independently: the opener the form lays under IDS, and the groups it has out on its first bar.
      const out = new Set(outOn(openSong(0, { bpm: 60, worldKey: keyOf(c) }, rosterUnderIds(c)).section, 0));
      if (out.size > openerFront(c).length) behind++;
      const noiseMap = simNoiseMap(c.x, c.y);
      entries.forEach((e, i) => {
        if (out.has(IDS[i])) {
          expect({ docking: e.docking, batteryLevel: e.batteryLevel }, `${keyOf(c)} #${i}`).toEqual({ docking: DockingState.Active, batteryLevel: 100 });
        } else {
          docked++;
          expect(e.docking, `${keyOf(c)} #${i}`).toBe(DockingState.Docked);
          expect(e.batteryLevel, `${keyOf(c)} #${i}`).toBe(Math.floor(getUniformSeededVal(noiseMap, 'roster.dockedBattery', i, 0, 100)));
        }
      });
    }
    // Not vacuous: most robots start home, and in many worlds a group behind starts out with the group in front.
    expect(docked).toBeGreaterThan(SIM_SEED_COORDS.length * 4);
    expect(behind).toBeGreaterThan(20);
  });

  it('starts at least one robot out in every grid world, at every tempo', () => {
    for (const c of SIM_SEED_COORDS) {
      for (const bpm of [20, 60, 200]) {
        const { entries, section } = startOf(c, bpm);
        expect(section.groups.length, `${keyOf(c)} @${bpm}`).toBeGreaterThan(0);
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
          const song = songStartState(startOf(c, bpm, startMeasure).section, IDS);
          const intro = songOf(keyOf(c), 0).sections[0];
          const chords = intro.chords.length;
          expect(intro.type).toBe('intro');
          // HOW_BUSY Task 12: the section also holds its map, take and groups (pinned in the case below).
          expect(song, `${keyOf(c)} @${bpm} from ${startMeasure}`).toMatchObject({
            songIndex: 0,
            section: {
              index: 0,
              start: startMeasure,
              hold: holdFor(bpm),
              bars: sectionBars(chords, holdFor(bpm), intro.passes),
            },
          });
          expect(song.section.groups[0].ids, `${keyOf(c)} @${bpm} from ${startMeasure}`).toEqual(openerFront(c));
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
        const { entries, section } = startOf(c, bpm, startMeasure);
        const song = songStartState(section, IDS);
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

  it("an out robot's exit is the last bar of its run, and a home robot's entrance the first bar of its first spell to come (HOW_BUSY Task 13)", () => {
    let runsOn = 0;
    let joinsIntro = 0;
    for (const c of SIM_SEED_COORDS) {
      for (const bpm of [20, 60]) {
        const startMeasure = 7;
        const { entries, section } = startOf(c, bpm, startMeasure);
        // The opener and its forecast, laid under IDS by the form.
        const env = { bpm, worldKey: keyOf(c) };
        const song = openSong(startMeasure, env, rosterUnderIds(c));
        const sections = [song.section, ...forecast(song, env, rosterUnderIds(c))];
        const introEnd = section.start + section.bars - 1;
        entries.forEach((e, i) => {
          const where = `${keyOf(c)} @${bpm} #${i}`;
          if (e.docking === DockingState.Active) {
            expect(e.exitsAtMeasure, where).toBe(runEnd(sections, IDS[i]));
            expect(e.entersAtMeasure, where).toBeUndefined();
            if (e.exitsAtMeasure! > introEnd) runsOn++;
          } else {
            expect(e.exitsAtMeasure, where).toBeUndefined();
            expect(e.entersAtMeasure, where).toBe(entranceOf(sections, IDS[i], startMeasure));
            if (e.entersAtMeasure !== undefined && e.entersAtMeasure <= introEnd) {
              // A group behind that joins the intro partway: home on its first bar, out on its spell's.
              expect(e.entersAtMeasure, where).toBeGreaterThan(startMeasure);
              expect(e.entersAtMeasure, where).toBe(spellOf(song.section, IDS[i])!.from);
              joinsIntro++;
            }
          }
        });
      }
    }
    // Not vacuous: runs carried past the intro, and (at 20 BPM, where an intro lasts a minute) joins inside it.
    expect(runsOn).toBeGreaterThan(SIM_SEED_COORDS.length);
    expect(joinsIntro).toBeGreaterThan(5);
  });

  it('gives the same world the same start twice', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 10)) expect(startOf(c, 87, 12)).toEqual(startOf(c, 87, 12));
  });

  it('lays the opener s first section as the form does, in the bands handed in (Classic s with none), its groups by roster index (HOW_BUSY Task 12)', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 12)) {
      const env = { bpm: 120, worldKey: keyOf(c) };
      const plain = songStartState(startOf(c, 120, 5).section, IDS);
      const themed = songStartState(generateSongStart(simNoiseMap(c.x, c.y), { ...env, startMeasure: 5, bands: TRENCH_SONG }).section, IDS);
      expect(plain, keyOf(c)).toEqual(openSong(5, env, rosterUnderIds(c)));
      expect(themed, keyOf(c)).toEqual(openSong(5, { ...env, bands: TRENCH_SONG }, rosterUnderIds(c)));
      expect(themed.section.map, keyOf(c)).not.toEqual(plain.section.map);
    }
  });

  it('names each group by roster index: each a whole index into the roster, once, in roster order', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 20)) {
      const { groups } = startOf(c).section;
      for (const list of groups.map((g) => g.ids)) {
        for (const i of list) expect(Number.isInteger(i) && i >= 0 && i < MAX_ROBOTS, `${keyOf(c)} ${i}`).toBe(true);
        expect(list, keyOf(c)).toEqual([...new Set(list)].sort((a, b) => a - b));
      }
      expect(groups.length, keyOf(c)).toBeGreaterThan(0);
    }
  });
});

// AUDIO_OVERHAUL_GROUNDWORK Task 17 (spec §1.5): the start at any place, not only the opening one.
describe('generateSongStartAt (AUDIO_OVERHAUL_GROUNDWORK Task 17, spec §1.5)', () => {
  /** The place of song `songIndex`'s first chorus in the world at `c`. */
  const chorusOf = (c: { x: number; y: number }, songIndex: number) => ({
    songIndex,
    index: songOf(keyOf(c), songIndex).sections.findIndex((s) => s.type === 'chorus'),
  });

  it('at openingPlace(env) is generateSongStart for the same env: plain, in a theme s bands, and under a pin', () => {
    const pins: (SongPin | undefined)[] = [
      undefined,
      { progressions: {}, song: '2', section: '3' },
      { progressions: { chorus: 'A:I-ii7-V-I' }, opensOn: 'chorus' },
    ];
    for (const c of SIM_SEED_COORDS.slice(0, 12)) {
      for (const pin of pins) {
        for (const bands of [undefined, TRENCH_SONG]) {
          const env = { bpm: 87, worldKey: keyOf(c), startMeasure: 21, ...(bands ? { bands } : {}), ...(pin ? { pin } : {}) };
          const noiseMap = simNoiseMap(c.x, c.y);
          expect(generateSongStartAt(noiseMap, env, openingPlace(env)), keyOf(c)).toEqual(generateSongStart(noiseMap, env));
        }
      }
    }
  });

  it("at a song's first chorus: its section laid there, those outOn gives on the start bar Active at 100 with runEnd's exit, the rest Docked with entranceOf's entrance", () => {
    let out = 0;
    let entrances = 0;
    for (const c of SIM_SEED_COORDS.slice(0, 30)) {
      for (const songIndex of [0, 1]) {
        for (const bpm of [60, 120]) {
          const startMeasure = 37;
          const place = chorusOf(c, songIndex);
          expect(place.index, keyOf(c)).toBeGreaterThan(0);
          const env = { bpm, worldKey: keyOf(c) };
          const { entries, section, songIndex: laidSong } = generateSongStartAt(simNoiseMap(c.x, c.y), { ...env, startMeasure }, place);
          const where = `${keyOf(c)} song ${songIndex} @${bpm}`;
          // Read independently: the section the form lays at that place, under IDS, and the sections to come after it.
          const roster = rosterUnderIds(c);
          const laid = laySongAt(place, startMeasure, env, roster);
          expect(laidSong, where).toBe(songIndex);
          expect(songStartState(section, IDS, laidSong), where).toEqual(laid);
          const sections = [laid.section, ...forecast(laid, env, roster)];
          const outNow = new Set(outOn(laid.section, startMeasure));
          const noiseMap = simNoiseMap(c.x, c.y);
          entries.forEach((e, i) => {
            if (outNow.has(IDS[i])) {
              out++;
              expect(e, `${where} #${i}`).toMatchObject({ docking: DockingState.Active, batteryLevel: 100 });
              expect(e.exitsAtMeasure, `${where} #${i}`).toBe(runEnd(sections, IDS[i]));
              expect(e.exitsAtMeasure, `${where} #${i}`).toBeGreaterThanOrEqual(startMeasure);
              expect(e.entersAtMeasure, `${where} #${i}`).toBeUndefined();
            } else {
              expect(e.docking, `${where} #${i}`).toBe(DockingState.Docked);
              expect(e.batteryLevel, `${where} #${i}`).toBe(Math.floor(getUniformSeededVal(noiseMap, 'roster.dockedBattery', i, 0, 100)));
              expect(e.exitsAtMeasure, `${where} #${i}`).toBeUndefined();
              expect(e.entersAtMeasure, `${where} #${i}`).toBe(entranceOf(sections, IDS[i], startMeasure));
              if (e.entersAtMeasure !== undefined) entrances++;
            }
          });
        }
      }
    }
    // Not vacuous: robots out on the chorus's first bar, each with an exit, and robots home with an entrance to come.
    expect(out).toBeGreaterThan(120);
    expect(entrances).toBeGreaterThan(120);
  });

  it("one past a song's last section is its break: twelve Docked robots, no groups, no singers", () => {
    let entrances = 0;
    for (const c of SIM_SEED_COORDS.slice(0, 30)) {
      for (const songIndex of [0, 1]) {
        const startMeasure = 37;
        const place = { songIndex, index: songOf(keyOf(c), songIndex).sections.length };
        const env = { bpm: 60, worldKey: keyOf(c) };
        const { entries, section } = generateSongStartAt(simNoiseMap(c.x, c.y), { ...env, startMeasure }, place);
        const where = `${keyOf(c)} song ${songIndex}`;
        expect({ groups: section.groups, singers: section.singers }, where).toEqual({ groups: [], singers: [] });
        expect(entries, where).toHaveLength(MAX_ROBOTS);
        const roster = rosterUnderIds(c);
        const laid = laySongAt(place, startMeasure, env, roster);
        const sections = [laid.section, ...forecast(laid, env, roster)];
        entries.forEach((e, i) => {
          expect(e.docking, `${where} #${i}`).toBe(DockingState.Docked);
          expect(e.exitsAtMeasure, `${where} #${i}`).toBeUndefined();
          // The next song's first section is the only one to come: its robots' entrances.
          expect(e.entersAtMeasure, `${where} #${i}`).toBe(entranceOf(sections, IDS[i], startMeasure));
          if (e.entersAtMeasure !== undefined) entrances++;
        });
      }
    }
    // Not vacuous: the next song's first section calls robots out.
    expect(entrances).toBeGreaterThan(60);
  });

  it('stepping a start at a chorus or at the break once with stepSongLifecycle changes no moves: the start wrote the ones the step writes', () => {
    // Read against the step itself, not its helpers (spec §1.5: "by the rules the step uses").
    let exits = 0;
    let entrances = 0;
    for (const c of SIM_SEED_COORDS.slice(0, 30)) {
      for (const songIndex of [0, 1]) {
        for (const bpm of [20, 60, 200]) {
          const startMeasure = 37;
          const env = { bpm, worldKey: keyOf(c) };
          const places = [chorusOf(c, songIndex), { songIndex, index: songOf(keyOf(c), songIndex).sections.length }];
          for (const place of places) {
            const { entries, section, songIndex: laidSong } = generateSongStartAt(simNoiseMap(c.x, c.y), { ...env, startMeasure }, place);
            const song = songStartState(section, IDS, laidSong);
            const before = snapshotsOf(entries);
            const after = stepSongLifecycle(before, song, startMeasure + 1, env);
            const moves = (r: SongLifecycleSnapshot) => ({ entersAtMeasure: r.entersAtMeasure, exitsAtMeasure: r.exitsAtMeasure });
            const where = `${keyOf(c)} song ${songIndex} section ${place.index} @${bpm}`;
            expect(after.roster.map(moves), where).toEqual(before.map(moves));
            expect(after.song, where).toEqual(song);
            exits += before.filter((r) => r.exitsAtMeasure !== undefined).length;
            entrances += before.filter((r) => r.entersAtMeasure !== undefined).length;
          }
        }
      }
    }
    // Not vacuous: the starts write both moves, and many of them.
    expect(exits).toBeGreaterThan(120);
    expect(entrances).toBeGreaterThan(120);
  });
});

describe('songStartState (spec §1.11)', () => {
  const { section } = startOf(SIM_SEED_COORDS[3]);
  const named = (ids: readonly string[]) => ({
    songIndex: 0,
    section: {
      ...section,
      groups: section.groups.map((g) => ({ ...g, ids: g.ids.map((i) => ids[i]) })),
      singers: section.singers.map((s) => ({ ...s, id: ids[s.id] })),
    },
  });

  it('is song 0 on the start section, each group index named by the id at that place', () => {
    expect(songStartState(section, IDS)).toEqual(named(IDS));
    const reversed = [...IDS].reverse();
    expect(songStartState(section, reversed)).toEqual(named(reversed));
    expect(section.groups.length).toBeGreaterThan(0);
  });

  it('names each singer index by the id at that place, in order (THE_SINGER Task 37: the start lays its singers)', () => {
    const sung = {
      ...section,
      singers: [
        { id: 3, cast: 'main' as const, from: 4, to: 9, sings: true as const },
        { id: 0, cast: 'chorus' as const, from: 6, to: 9 },
      ],
    };
    const reversed = [...IDS].reverse();
    const song = songStartState(sung, reversed);
    expect(song.section.singers).toEqual([
      { id: reversed[3], cast: 'main', from: 4, to: 9, sings: true },
      { id: reversed[0], cast: 'chorus', from: 6, to: 9 },
    ]);
    song.section.singers[0].to = 99;
    expect(sung.singers[0].to).toBe(9);
  });

  it('leaves the section it is handed as it was', () => {
    const before = JSON.stringify(section);
    const song = songStartState(section, IDS);
    song.section.groups[0].ids.push('extra');
    song.section.map.push(1);
    expect(JSON.stringify(section)).toBe(before);
  });
});

// THE_SINGER Task 38: a world opens with its main singer out (spec §1.10, §1.11). The start's section lays the main
// singer on its first bar, so its robot starts Active at 100 with its run to the singer's last bar in the moves.
describe('the start with its main singer (THE_SINGER Task 38)', () => {
  it("a world opens with its main singer out on the start bar: Active at 100, its run read through the forecast to its last bar", () => {
    let mains = 0;
    let runsOn = 0;
    for (const c of SIM_SEED_COORDS) {
      for (const bpm of [60, 120]) {
        for (const startMeasure of [0, 37]) {
          const { entries, section } = startOf(c, bpm, startMeasure);
          const main = section.singers.find((s) => s.cast === 'main');
          if (!main) continue;
          mains++;
          const where = `${keyOf(c)} @${bpm} from ${startMeasure}`;
          expect(main.from, where).toBeLessThanOrEqual(startMeasure);
          expect(main.to, where).toBeGreaterThanOrEqual(startMeasure);
          expect(entries[main.id].docking, where).toBe(DockingState.Active);
          expect(entries[main.id].batteryLevel, where).toBe(100);
          expect(entries[main.id].entersAtMeasure, where).toBeUndefined();
          // The whole run, through the forecast: a singer that carries past its section's join is out on through it.
          const env = { bpm, worldKey: keyOf(c) };
          const song = openSong(startMeasure, env, rosterUnderIds(c));
          const sections = [song.section, ...forecast(song, env, rosterUnderIds(c))];
          expect(entries[main.id].exitsAtMeasure, where).toBe(runEnd(sections, IDS[main.id]));
          if (entries[main.id].exitsAtMeasure! > main.to) runsOn++;
        }
      }
    }
    // Not vacuous: the opener of most worlds carries a main singer, and some singers run on past their section.
    expect(mains).toBeGreaterThan(SIM_SEED_COORDS.length);
    expect(runsOn).toBeGreaterThan(0);
  });

  it("a singer the opener has not out on the start bar starts home, battery seeded, with its entrance on the first bar of its first spell, in a section of its players", () => {
    let waiting = 0;
    for (const c of SIM_SEED_COORDS) {
      for (const bpm of [60, 120]) {
        for (const startMeasure of [0, 37]) {
          const key = keyOf(c);
          const env = { bpm, worldKey: key };
          const roster = rosterUnderIds(c);
          const { entries } = startOf(c, bpm, startMeasure);
          const song = openSong(startMeasure, env, roster);
          const sections = [song.section, ...forecast(song, env, roster)];
          const shape = songOf(key, 0).sections;
          for (const [cast, id] of Object.entries(castingOf(key, songPlace(key, 0), roster).singers)) {
            const where = `${key} @${bpm} from ${startMeasure} ${cast} ${id}`;
            const e = entries[IDS.indexOf(id)];
            const here = spellOf(song.section, id);
            // Read independently of outOn: out when a spell covers the start bar.
            if (here && here.from <= startMeasure && startMeasure <= here.to) {
              expect(e.docking, where).toBe(DockingState.Active);
              continue;
            }
            expect(e.docking, where).toBe(DockingState.Docked);
            expect(e.batteryLevel, where).toBeLessThan(100);
            // The opener's own sections (the forecast runs on into the next song's first, with its own singers). A bridge
            // singer of a song whose opener has no bridge has no spell to come.
            const first = sections.slice(0, shape.length - song.section.index).find((s) => spellOf(s, id) !== undefined);
            if (!first) continue;
            expect(e.entersAtMeasure, where).toBe(first.start);
            // Its players are in that section: a chorus for the chorus singer, a bridge for the bridge singer, or a section
            // that borrows theirs.
            const row = CAST_ROWS[shape[first.index].type];
            expect('borrows' in row || row.out.includes(cast as 'chorus' | 'bridge'), where).toBe(true);
            waiting++;
          }
        }
      }
    }
    // Not vacuous: chorus singers wait in hundreds of starts. (The opener has no bridge, so no bridge singer waits in one;
    // the song sim's rows read the bridge singer.)
    expect(waiting).toBeGreaterThan(100);
  });
});

// Roadmap 97 Task 31 (docs/specs/SONG_FORM.md §1.11): spawn reads generateSongStart, so a real locale brought online
// starts on its opener, its groups the real robot ids by roster index.
describe('spawnInitialRoster on the opener (roadmap 97 Task 31, spec §1.11)', () => {
  let counter = 0;
  /** A fresh locale at `c`, created on `createdAtMeasure`, its roster spawned at `bpm` (and its companies made, with
   *  `companies`). Returns the locale as the store then holds it. */
  function spawnAt(c: { x: number; y: number }, { bpm = 60, createdAtMeasure = 0, companies = false } = {}) {
    const id = `song-start-spawn-${counter++}`;
    useLocaleStore.getState().addLocale('pelagos', {
      id, attenuationStyleId: 'pelagos', name: id, coordinates: c, dayStartTimestamp: 0, createdAtMeasure, robots: [], actors: [], companies: [],
    });
    spawnInitialRoster(id, { bpm });
    if (companies) spawnInitialCompanies(id);
    return useLocaleStore.getState().getLocaleById(id)!;
  }

  it("holds the opener's first section on its createdAtMeasure, its groups the real ids, those out on its first bar Active at 100 and the rest Docked", () => {
    for (const c of SIM_SEED_COORDS.slice(0, 12)) {
      for (const [bpm, createdAtMeasure] of [[60, 0], [87, 37], [200, 1_250]]) {
        const locale = spawnAt(c, { bpm, createdAtMeasure });
        const { entries, section } = startOf(c, bpm, createdAtMeasure);
        const where = `${keyOf(c)} @${bpm} from ${createdAtMeasure}`;
        expect(locale.song, where).toEqual(songStartState(section, locale.robots.map((r) => r.id)));
        expect(locale.song!.section.start).toBe(createdAtMeasure);
        const out = new Set(outOn(locale.song!.section, createdAtMeasure));
        expect(out.size, where).toBeGreaterThan(0);
        locale.robots.forEach((r, i) => {
          expect(r.docking, `${where} #${i}`).toBe(out.has(r.id) ? DockingState.Active : DockingState.Docked);
          if (out.has(r.id)) expect(r.batteryLevel).toBe(100);
          // Each robot carries the moves the start wrote for its index.
          expect({ enters: r.entersAtMeasure, exits: r.exitsAtMeasure }, `${where} #${i}`).toEqual({ enters: entries[i].entersAtMeasure, exits: entries[i].exitsAtMeasure });
        });
      }
    }
  });

  it('the group in front drawn by index is the one castGroups gives from the store once the companies exist', () => {
    let companies = 0;
    for (const c of SIM_SEED_COORDS.slice(0, 30)) {
      const locale = spawnAt(c, { companies: true });
      companies += locale.companies.length;
      expect(locale.song!.section.groups[0].ids, keyOf(c)).toEqual(
        castOf(songOf(keyOf(c), 0), 0, castGroups(dealtForOpener(keyOf(c), locale.robots), 0)),
      );
      // The whole section, its groups by the real ids, is the opener the form lays from the store (HOW_BUSY Task 12).
      expect(locale.song, keyOf(c)).toEqual(openSong(0, { bpm: 60, worldKey: keyOf(c) }, locale.robots));
      // And the sections to come, read from the store, agree with the moves spawn wrote.
      const env = { bpm: 60, worldKey: keyOf(c) };
      const after = stepSongLifecycle(locale.robots.map(songSnapshotOf), locale.song!, 1, env);
      expect(after.roster.map((r) => [r.entersAtMeasure, r.exitsAtMeasure]), keyOf(c)).toEqual(locale.robots.map((r) => [r.entersAtMeasure, r.exitsAtMeasure]));
    }
    // Not vacuous: the worlds have companies.
    expect(companies).toBeGreaterThan(30);
  });

  it('lays the opener in the installed theme s bands (HOW_BUSY Task 12)', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 6)) {
      const locale = withLoading({ theme: 'trench', aspects: {} }, () => spawnAt(c, { companies: true }));
      expect(locale.song, keyOf(c)).toEqual(openSong(0, { bpm: 60, worldKey: keyOf(c), bands: TRENCH_SONG }, locale.robots));
    }
  });

  // Moved from spawnSystem.rosterStart.test.ts (roadmap 94 Task 23), re-pinned on the opener: the groups out on its
  // first bar are whole groups (HOW_BUSY Task 13), so a company starts whole, out or home.
  // Roadmap 107 Task 22: no stations. These worlds have no actors, so no sites: every robot out waits where it spawned.
  it("a spawned world's companies are each whole, out or home; those out 'waiting' (no sites here), everyone else 'offstage'", () => {
    let companies = 0;
    let mixed = 0;
    for (const c of SIM_SEED_COORDS.slice(0, 12)) {
      const { robots } = spawnAt(c, { companies: true });
      for (const co of new Set(robots.map((r) => r.companyId).filter(Boolean))) {
        companies++;
        expect(new Set(robots.filter((r) => r.companyId === co).map((m) => m.docking)).size, `${keyOf(c)} ${co}`).toBe(1);
      }
      for (const r of robots) expect(r.activity).toBe(r.docking === DockingState.Active ? 'waiting' : 'offstage');
      // Some out in every world; some home too, in most (an intro can have every group out, HOW_BUSY Task 13).
      expect(robots.some((r) => r.docking === DockingState.Active), keyOf(c)).toBe(true);
      if (robots.some((r) => r.docking === DockingState.Docked)) mixed++;
    }
    expect(companies).toBeGreaterThan(12);
    expect(mixed).toBeGreaterThan(6);
  });

  it('the song on the locale is plain JSON', () => {
    const { song } = spawnAt(SIM_SEED_COORDS[5], { bpm: 120, createdAtMeasure: 9 });
    expect(JSON.parse(JSON.stringify(song))).toEqual(song);
  });
});

// The catalogue, Task 5 (docs/specs/THE_CATALOGUE.md §1.6): the start is handed the pin, so a pinned world starts on its
// pinned section with that section's groups out; spawnInitialRoster reads the boot pin and warns what it ignores.
describe('a pinned start (the catalogue, Task 5)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A pin of one type to a written progression (`A:I-ii7-V-I`, docs/specs/CHORD_GRAMMAR.md §1.13), opened on. */
  const pinOf = (type: string, written: string): SongPin => ({ progressions: { [type]: written }, opensOn: type });

  /** Three pins the opener's first section is not: a chorus, a bridge (the opener has none) and a borrower, the outro
   *  (no shape plays a small section since the chord grammar, docs/specs/CHORD_GRAMMAR.md §1.7). */
  const PINS: [string, string][] = [['chorus', 'A:I-ii7-V-I'], ['bridge', 'E:vi7-IV-I-V'], ['outro', 'Bb:IV-V-Isus-I']];

  it('starts on the pinned section, the form s own opening under the pin, those out on its first bar Active and the rest home', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 15)) {
      for (const [type, id] of PINS) {
        const pin = pinOf(type, id);
        const env = { bpm: 87, worldKey: keyOf(c), pin };
        const { entries, section } = generateSongStart(simNoiseMap(c.x, c.y), { ...env, startMeasure: 21 });
        const where = `${keyOf(c)} ${type}:${id}`;
        const song = songStartState(section, IDS);
        // Read independently: the section the form opens a pinned world on, under IDS.
        expect(song, where).toEqual(openSong(21, env, rosterUnderIds(c)));
        const played = songOf(keyOf(c), 0, pin).sections[song.section.index];
        expect({ type: played.type, written: played.written }, where).toEqual({ type, written: parseWritten(id) });
        const out = new Set(outOn(song.section, 21));
        expect(out.size, where).toBeGreaterThan(0);
        entries.forEach((e, i) => expect(e.docking, `${where} #${i}`).toBe(out.has(IDS[i]) ? DockingState.Active : DockingState.Docked));
      }
    }
  });

  it('with a null pin, the start is the unpinned one', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 6)) {
      const plain = startOf(c, 87, 21);
      expect(generateSongStart(simNoiseMap(c.x, c.y), { bpm: 87, worldKey: keyOf(c), startMeasure: 21, pin: null }), keyOf(c)).toEqual(plain);
      expect(plain.section.index, keyOf(c)).toBe(0);
    }
  });

  /** A fresh locale at `c`, its roster spawned at 60 BPM from measure 0, under `pin` read at boot. */
  let counter = 0;
  function spawnPinned(c: { x: number; y: number }, pin: SongPin | null) {
    vi.spyOn(debugParams, 'getSongPin').mockReturnValue(pin);
    const id = `pinned-start-spawn-${counter++}`;
    useLocaleStore.getState().addLocale('pelagos', {
      id, attenuationStyleId: 'pelagos', name: id, coordinates: c, dayStartTimestamp: 0, createdAtMeasure: 0, robots: [], actors: [], companies: [],
    });
    spawnInitialRoster(id, { bpm: 60 });
    return useLocaleStore.getState().getLocaleById(id)!;
  }

  it('spawnInitialRoster starts a world on the pin read at boot: its song and every robot s docking', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 8)) {
      const pin = pinOf('bridge', 'E:vi7-IV-I-V');
      const locale = spawnPinned(c, pin);
      const { entries, section } = generateSongStart(simNoiseMap(c.x, c.y), { bpm: 60, worldKey: keyOf(c), startMeasure: 0, pin });
      expect(locale.song, keyOf(c)).toEqual(songStartState(section, locale.robots.map((r) => r.id)));
      expect(songOf(keyOf(c), 0, pin).sections[locale.song!.section.index].type, keyOf(c)).toBe('bridge');
      locale.robots.forEach((r, i) => expect(r.docking, `${keyOf(c)} #${i}`).toBe(entries[i].docking));
    }
  });

  it('warns each part the tables do not know, once a world, and starts as the unpinned world does', () => {
    const warn = vi.spyOn(helpers, 'devWarn').mockImplementation(() => {});
    const c = SIM_SEED_COORDS[4];
    const pin: SongPin = { progressions: { bogus: 'thing', chorus: 'no-such' }, opensOn: 'bogus' };
    const locale = spawnPinned(c, pin);
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'pin: "bogus" is not a section type; "bogus:thing" is ignored',
      'pin: "no-such" is not a key and roles; "chorus:no-such" is ignored',
    ]);
    expect(locale.song).toEqual(songStartState(startOf(c, 60, 0).section, locale.robots.map((r) => r.id)));
    // A pin the tables know warns nothing (a chorus that comes round V → I; `A:I-ii7-V-I` comes round I → I and warns).
    warn.mockClear();
    spawnPinned(c, pinOf('chorus', 'D:I-vi7-IV-ii7-V'));
    expect(warn).not.toHaveBeenCalled();
  });

  // CHORD_GRAMMAR Task 40a: a pin's song and section are where the world opens; its band lays every section.
  const SONG_2_SECTION_3: SongPin = { progressions: {}, song: '2', section: '3' };

  it('starts on the song and section a pin names: the start hands back the song s number, those out on its bar Active (Task 40a)', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 10)) {
      const env = { bpm: 87, worldKey: keyOf(c), pin: SONG_2_SECTION_3 };
      const start = generateSongStart(simNoiseMap(c.x, c.y), { ...env, startMeasure: 21 });
      const where = keyOf(c);
      expect(start.songIndex, where).toBe(2);
      const song = songStartState(start.section, IDS, start.songIndex);
      // Read independently: the section the form opens the world on, under IDS.
      expect(song, where).toEqual(openSong(21, env, rosterUnderIds(c)));
      expect(song.songIndex, where).toBe(2);
      expect(song.section.index, where).toBe(2);
      const out = new Set(outOn(song.section, 21));
      start.entries.forEach((e, i) => expect(e.docking, `${where} #${i}`).toBe(out.has(IDS[i]) ? DockingState.Active : DockingState.Docked));
    }
    // With no song named, song 0.
    expect(startOf(SIM_SEED_COORDS[0]).songIndex).toBe(0);
  });

  it('spawnInitialRoster starts a world on the pin s song and section: its song, at song 2, and every robot s docking (Task 40a)', () => {
    for (const c of SIM_SEED_COORDS.slice(0, 6)) {
      const locale = spawnPinned(c, SONG_2_SECTION_3);
      const start = generateSongStart(simNoiseMap(c.x, c.y), { bpm: 60, worldKey: keyOf(c), startMeasure: 0, pin: SONG_2_SECTION_3 });
      expect(locale.song?.songIndex, keyOf(c)).toBe(2);
      expect(locale.song?.section.index, keyOf(c)).toBe(2);
      expect(locale.song, keyOf(c)).toEqual(songStartState(start.section, locale.robots.map((r) => r.id), 2));
      locale.robots.forEach((r, i) => expect(r.docking, `${keyOf(c)} #${i}`).toBe(start.entries[i].docking));
    }
  });

  it('warns a band, a song or a section it cannot read, and a section past the song s last (Task 40a)', () => {
    const warn = vi.spyOn(helpers, 'devWarn').mockImplementation(() => {});
    const c = SIM_SEED_COORDS[4];
    const sections = songOf(keyOf(c), 2).sections.length;
    spawnPinned(c, { progressions: {}, band: 'loud', song: '2', section: String(sections + 1) });
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'pin: "loud" is not a band (low, mid or high); "band:loud" is ignored',
      `pin: song 2 has ${sections} sections; "section:${sections + 1}" is ignored`,
    ]);
  });

  it('prints the world s songs to the console once under ?debug, and nothing without it (Task 40a)', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const c = SIM_SEED_COORDS[2];
    const pin: SongPin = { progressions: {}, band: 'low', song: '1' };
    const listing = songListing({ bpm: 60, worldKey: keyOf(c), pin });
    const printed = () => log.mock.calls.filter(([text]) => text === listing);
    vi.spyOn(debugParams, 'isDebugEnabled').mockReturnValue(true);
    spawnPinned(c, pin);
    expect(printed()).toHaveLength(1);
    expect(log).toHaveBeenCalledTimes(1);
    log.mockClear();
    vi.spyOn(debugParams, 'isDebugEnabled').mockReturnValue(false);
    spawnPinned(c, pin);
    expect(log).not.toHaveBeenCalled();
  });
});
