import { seatsAt } from '@/engine/companySeats';
import { ownIds } from '@/engine/sectionGroups';
import { useLocaleStore } from '@/stores/localeStore';
import { useActiveLocaleId } from '@/utils/localeHelpers';

/**
 * Whether the robot sings a chair this measure (docs/specs/COMPANY_MELODY.md §1.9, A20): `seatsAt` over the active
 * locale's roster, with the robots its playing section laid on their own melodies (ownIds; docs/specs/HOW_BUSY.md §1.8),
 * gives it a second or third seat. The engine reads the same pure function with the same set, so the screen's dim and
 * the sound agree. One boolean from the store: the screen re-renders when the answer flips (a member docking or
 * landing, a company edit, a section's first bar), never on a battery tick.
 */
export function useIsChair(robotId: string): boolean {
  const localeId = useActiveLocaleId();
  return useLocaleStore((s) => {
    const locale = s.locales[localeId];
    const song = locale?.song;
    const role = seatsAt(locale?.robots ?? [], song ? ownIds(song.section) : undefined).get(robotId)?.role;
    return role === 'second' || role === 'third';
  });
}
