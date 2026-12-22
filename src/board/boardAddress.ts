import { WORLD_LINK_PARAMS } from '../utils/worldLink';

/** Kryndara, the world the board opens when its address names none (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2). */
const KRYNDARA = `${WORLD_LINK_PARAMS.seed}=kr1nd4ra&${WORLD_LINK_PARAMS.x}=12&${WORLD_LINK_PARAMS.y}=68`;

/** Kryndara's coordinates replace any that came without a seed: a lone `x` would otherwise be read first. */
const COORDINATES: ReadonlySet<string> = new Set([WORLD_LINK_PARAMS.x, WORLD_LINK_PARAMS.y]);

/** The name of one `name=value` part of a query, decoded as URLSearchParams decodes it. */
function partName(part: string): string {
  return [...new URLSearchParams(part).keys()][0] ?? '';
}

/**
 * The board's address (spec §1.2): `search` unchanged when it names a `seed`; otherwise its own parts, kept as written
 * (a `?pin=` stays readable) bar any `x` or `y`, then Kryndara's three. `main.tsx` writes it to the address before any
 * store reads it.
 */
export function boardSearch(search: string): string {
  if (new URLSearchParams(search).has(WORLD_LINK_PARAMS.seed)) return search;
  const own = search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => part !== '' && !COORDINATES.has(partName(part)));
  return `?${[...own, KRYNDARA].join('&')}`;
}
