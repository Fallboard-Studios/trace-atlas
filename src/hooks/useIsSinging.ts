import { useLocaleStore } from '@/stores/localeStore';
import { useActiveLocaleId } from '@/utils/localeHelpers';

/**
 * Whether the robot is the singer whose voice carries the tune in the section playing (docs/specs/THE_SINGER.md §1.12,
 * Task 42): the laid singer that `sings`. It reads the laid section alone, as `useIsChair` reads the laid groups, so
 * neither the lead that sings in a world with no freelancer (nothing lays it) nor a singer out on its own melody is
 * counted (Open Questions 29 and 30). One boolean from the store: the screen re-renders when the answer flips (a
 * section laid with another singer), never on a battery tick.
 */
export function useIsSinging(robotId: string): boolean {
  const localeId = useActiveLocaleId();
  return useLocaleStore((s) => {
    const section = s.locales[localeId]?.song?.section;
    return section !== undefined && section.singers.some((singer) => singer.id === robotId && singer.sings === true);
  });
}
