import { WORLD_LINK_PARAMS } from '../utils/worldLink';

/** Kryndara, the world the board opens when its address names none (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.2). */
const KRYNDARA = `${WORLD_LINK_PARAMS.seed}=kr1nd4ra&${WORLD_LINK_PARAMS.x}=12&${WORLD_LINK_PARAMS.y}=68`;

/** Kryndara's coordinates replace any that came without a seed: a lone `x` would otherwise be read first. */
const COORDINATES: ReadonlySet<string> = new Set([WORLD_LINK_PARAMS.x, WORLD_LINK_PARAMS.y]);

/** The name of one `name=value` part of a query, decoded as URLSearchParams decodes it. */
function partName(part: string): string {
  return [...new URLSearchParams(part).keys()][0] ?? '';
}

/** A query's own parts as written (a `?pin=` stays readable), less the empty ones. */
function partsOf(search: string): string[] {
  return search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => part !== '');
}

/**
 * The board's address (spec §1.2): never a link's `s=` (plan Task 7a: its tweaks' global half, the tempo and the pedals,
 * would outlive the first listen's rebuilt roster, so the board plays the untweaked world); then `search` as it came
 * when it names a `seed`, its parts kept as written when only an `s` went; otherwise its own parts bar any `x` or `y`,
 * then Kryndara's three. `main.tsx` writes it to the address before any store reads it.
 */
export function boardSearch(search: string): string {
  const parts = partsOf(search);
  const own = parts.filter((part) => partName(part) !== WORLD_LINK_PARAMS.blob);
  if (new URLSearchParams(search).has(WORLD_LINK_PARAMS.seed)) {
    return own.length === parts.length ? search : `?${own.join('&')}`;
  }
  return `?${[...own.filter((part) => !COORDINATES.has(partName(part))), KRYNDARA].join('&')}`;
}
