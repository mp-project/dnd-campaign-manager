import type { IconName } from "@/components/base/iconNames";

/** Places on the quarter circle; more entries go to further pages. */
export const FAN_SIZE = 5;
const FIRST_ANGLE = 6;
const LAST_ANGLE = 90;

/** `action` does something, `section` lies on the page, `page` leads to another one, `window` opens a pinned window. */
export type FanTone = "action" | "section" | "page" | "window";
/** An entry without an icon shows its first letter. */
export type FanItem = { id: string; label: string; icon?: IconName; tone: FanTone; active?: boolean };

/** The pages of the fan; every group starts on a page of its own. */
export function fanPages<T>(...groups: T[][]): T[][] {
  return groups.flatMap((group) =>
    Array.from({ length: Math.ceil(group.length / FAN_SIZE) }, (_, page) => group.slice(page * FAN_SIZE, (page + 1) * FAN_SIZE)),
  );
}

/** Offset of a place from the centre, the first at the left, the last straight above. */
export function fanPlace(index: number, radius: number): { x: number; y: number } {
  const angle = ((FIRST_ANGLE + ((LAST_ANGLE - FIRST_ANGLE) * index) / (FAN_SIZE - 1)) * Math.PI) / 180;
  return { x: Math.round(-radius * Math.cos(angle)), y: Math.round(-radius * Math.sin(angle)) };
}
