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

/**
 * Offset of a place from the centre: the entries of a page spread over the whole quarter circle,
 * the first at the left, the last straight above; a single one stands in the middle of the arc.
 */
export function fanPlace(index: number, count: number, radius: number): { x: number; y: number } {
  const share = count > 1 ? index / (count - 1) : 0.5;
  const angle = ((FIRST_ANGLE + (LAST_ANGLE - FIRST_ANGLE) * share) * Math.PI) / 180;
  return { x: Math.round(-radius * Math.cos(angle)), y: Math.round(-radius * Math.sin(angle)) };
}

const BUTTON_PX: Record<number, number> = { 1: 64, 2: 64, 3: 60, 4: 54 };

/** Diameter of the entries' buttons in px: the fewer on a page, the larger, with their icon. */
export function fanButtonSize(count: number): { button: number; icon: number } {
  const button = BUTTON_PX[count] ?? 48;
  return { button, icon: Math.round(button * 0.46) };
}
