import { z } from "zod";

/** Optional text of a row: trimmed, not empty, null when there is none. */
export const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/** A key a row keeps while it is edited (acts, routes, outcomes, connections, steps, effects), unique within its list. */
export const rowKeyDto = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/);

export const uniqueBy = <T>(key: (item: T) => string, message: string) =>
  [(items: T[]) => new Set(items.map(key)).size === items.length, { message }] as const;
