/** A world's key: its coordinates, `${x}:${y}`, the same input its noise map hashes, so a world reloaded from a save
 *  or a link keys its rhythms, its setlist and its songs as it did (melodyWorldKey). */
export function worldKeyOf(coordinates: { x: number; y: number }): string {
  return `${coordinates.x}:${coordinates.y}`;
}
