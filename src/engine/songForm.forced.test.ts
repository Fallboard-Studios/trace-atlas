// ========================================
// THE SONG'S WALK AND JOIN RULES THE LIVE TABLE NEVER TESTS (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7)
// ========================================
// Two rules the grid passes by coincidence, put there by hand. walkOf is wrapped so each song's bridge first draws the
// verse's roles, then the chorus's: the bridge must be drawn again past both. connectorOf is handed a table whose roles
// move nowhere, so every join it writes is `borrowed`: the arriving section's last two roles (V7 into a I). In a file
// of its own, because the wrappers reach every songOf of the module.
import { describe, expect, it, vi } from 'vitest';

/** What the wrapped walkOf has seen and forced (read by the cases below). */
const seen = vi.hoisted(() => ({
  verse: undefined as readonly string[] | undefined,
  chorus: undefined as readonly string[] | undefined,
  bridgeDraws: 0,
  forced: 0,
}));

vi.mock('./chordWalk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./chordWalk')>();
  const { ROLES } = await vi.importActual<typeof import('../data/chordRoles')>('../data/chordRoles');
  /** The table with every move taken away: no join is direct and no path is found, so each connector is borrowed. */
  const NO_MOVES = ROLES.map((role) => ({ ...role, next: [] }));
  return {
    ...actual,
    walkOf: vi.fn((...args: Parameters<typeof actual.walkOf>) => {
      const walked = actual.walkOf(...args);
      const [type, key] = args;
      if (type === 'verse') {
        // A song's walks start at its verse: its bridge's first two draws are forced again.
        seen.verse = walked.roles;
        seen.bridgeDraws = 0;
      }
      if (type === 'chorus') seen.chorus = walked.roles;
      if (type !== 'bridge') return walked;
      seen.bridgeDraws += 1;
      const copied = seen.bridgeDraws === 1 ? seen.verse : seen.bridgeDraws === 2 ? seen.chorus : undefined;
      if (!copied) return walked;
      seen.forced += 1;
      return { key, roles: [...copied] };
    }),
    connectorOf: vi.fn((...args: Parameters<typeof actual.connectorOf>) => {
      const [leaving, from, arriving, to, band, rand, arrivingTail] = args;
      return actual.connectorOf(leaving, from, arriving, to, band, rand, arrivingTail, NO_MOVES);
    }),
  };
});

import { setlistSize, songOf } from './songForm';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import { worldKeyOf } from '../utils/worldKey';
import type { Song } from '../types/song';

/** Every song of the grid: each world's opener and its setlist. */
const gridSongs = (): { key: string; song: Song }[] =>
  SIM_SEED_COORDS.map(worldKeyOf).flatMap((key) =>
    Array.from({ length: setlistSize(key) + 1 }, (_, index) => ({ key, song: songOf(key, index) }))
  );

describe('the bridge is drawn again until it differs from the verse and the chorus (CHORD_GRAMMAR §1.5)', () => {
  it('plays a bridge of its own though its first draw is the verse and its second the chorus', () => {
    let bridges = 0;
    for (const { key, song } of gridSongs()) {
      const rolesOf = (type: string) => song.sections.find((s) => s.type === type && !s.connector)?.written.roles.join(' ');
      const bridge = rolesOf('bridge');
      if (bridge === undefined) continue;
      bridges += 1;
      const where = `${key} ${song.shapeId}: bridge ${bridge}`;
      expect(bridge, where).not.toBe(rolesOf('verse'));
      expect(bridge, where).not.toBe(rolesOf('chorus'));
    }
    expect(bridges).toBeGreaterThan(10);
    // Each place's bridge was forced twice: the copies were drawn, and drawn past.
    expect(seen.forced).toBeGreaterThan(2 * 10);
  });
});

describe('a borrowed connector plays the arriving section s last two roles (CHORD_GRAMMAR §1.7)', () => {
  it('writes every connector borrowed: V7 into a I, else the last two roles of the section it leads to, in its key', () => {
    let tails = 0;
    for (const { key, song } of gridSongs()) {
      song.sections.forEach((section, i) => {
        if (!section.connector) return;
        const arriving = song.sections[i + 1];
        const where = `${key} ${song.shapeId} ${section.type} → ${arriving.type} ${arriving.written.roles.join(' ')}`;
        expect(section.connector, where).toBe('borrowed');
        expect(section.written.key, where).toBe(arriving.written.key);
        const roles = arriving.written.roles;
        if (roles[0] === 'I') {
          expect(section.written.roles, where).toEqual(['V7']);
          return;
        }
        expect(section.written.roles, where).toEqual([roles[roles.length - 2], roles[roles.length - 1]]);
        if (roles.slice(0, 2).join(' ') !== roles.slice(-2).join(' ')) tails += 1;
      });
    }
    // Tails that a slice from the front would get wrong.
    expect(tails).toBeGreaterThan(10);
  });
});
