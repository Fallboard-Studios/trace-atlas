import { seatsAt } from '@/engine/companySeats';
import { useLocaleStore } from '@/stores/localeStore';
import { useActiveLocaleId } from '@/utils/localeHelpers';

/**
 * Whether the robot sings a chair this measure (docs/specs/COMPANY_MELODY.md §1.9, A20): `seatsAt` over the active
 * locale's roster gives it a second or third seat. The engine reads the same pure function over the same roster, so
 * the screen's dim and the sound agree. One boolean from the store: the screen re-renders when the answer flips (a
 * member docking or landing, a company edit), never on a battery tick.
 */
export function useIsChair(robotId: string): boolean {
  const localeId = useActiveLocaleId();
  return useLocaleStore((s) => {
    const role = seatsAt(s.locales[localeId]?.robots ?? []).get(robotId)?.role;
    return role === 'second' || role === 'third';
  });
}
