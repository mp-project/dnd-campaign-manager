import { and, eq, gt, or, type SQL, type SQLWrapper } from "drizzle-orm";

/**
 * Rows after the cursor of a list sorted ascending by a value with the id as tie-breaker
 * (`order by value, id`); nothing to filter without a cursor. The decoder turns a malformed cursor
 * into a 400 (`decodeStringCursor`, `decodeNumberCursor` from `#core/http/listResponse`).
 */
export function ascendingAfter<T>(
  cursor: string | undefined,
  decode: (cursor: string) => { value: T; id: string },
  value: SQLWrapper,
  id: SQLWrapper,
): SQL | undefined {
  if (!cursor) {
    return undefined;
  }

  const after = decode(cursor);

  return or(gt(value, after.value), and(eq(value, after.value), gt(id, after.id)));
}
