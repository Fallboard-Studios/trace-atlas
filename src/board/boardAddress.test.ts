// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { boardSearch } from './boardAddress';

// The board's address (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2; plan Task 4): Kryndara when it names no world.
describe('boardSearch', () => {
  const kryndara = (search: string) => {
    const params = new URLSearchParams(search);
    return [params.get('seed'), params.get('x'), params.get('y')];
  };

  it('names Kryndara when the address is empty', () => {
    expect(kryndara(boardSearch(''))).toEqual(['kr1nd4ra', '12', '68']);
  });

  it('names Kryndara on a bare question mark', () => {
    expect(kryndara(boardSearch('?'))).toEqual(['kr1nd4ra', '12', '68']);
  });

  it('leaves an address that names a seed as it came', () => {
    expect(boardSearch('?seed=abc&x=1&y=2&theme=float')).toBe('?seed=abc&x=1&y=2&theme=float');
  });

  it('leaves a seed alone even with no coordinates', () => {
    expect(boardSearch('?seed=abc')).toBe('?seed=abc');
  });

  it('keeps the address\u2019s other parts and adds the three', () => {
    const search = boardSearch('?debug');
    expect(new URLSearchParams(search).has('debug')).toBe(true);
    expect(kryndara(search)).toEqual(['kr1nd4ra', '12', '68']);
  });

  it('gives Kryndara\u2019s coordinates over ones that came with no seed', () => {
    const search = boardSearch('?x=5&debug&y=9');
    expect(new URLSearchParams(search).getAll('x')).toEqual(['12']);
    expect(new URLSearchParams(search).getAll('y')).toEqual(['68']);
    expect(search).toBe('?debug&seed=kr1nd4ra&x=12&y=68');
  });

  // Plan Task 7a: a link's tweaks would leave their global half (the tempo, the pedals) under the rebuilt roster.
  it('drops a link\u2019s s= from an address that names a seed, and keeps the rest as written', () => {
    expect(boardSearch('?seed=abc&x=1&y=2&s=1.xyz')).toBe('?seed=abc&x=1&y=2');
    expect(boardSearch('?s=1.xyz&seed=abc&s=1.uvw&theme=float')).toBe('?seed=abc&theme=float');
  });

  it('drops an s= with no value, and one whose name is percent-encoded, as the link reader would read them', () => {
    expect(boardSearch('?seed=a&s&%73=1.xyz')).toBe('?seed=a');
  });

  it('drops a link\u2019s s= from an address with no seed, then adds Kryndara', () => {
    expect(boardSearch('?s=1.xyz&debug')).toBe('?debug&seed=kr1nd4ra&x=12&y=68');
  });

  it('keeps a pin as it was written', () => {
    const search = boardSearch('?pin=song:1,section:3&debug');
    expect(search.startsWith('?pin=song:1,section:3&debug&')).toBe(true);
    expect(kryndara(search)).toEqual(['kr1nd4ra', '12', '68']);
  });
});
