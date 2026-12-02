import { type SQL, sql } from "drizzle-orm";

/** A fixed list of asset ids as a select of `id`, for test visibility providers. */
export function visibleIds(ids: readonly string[]): SQL {
  if (ids.length === 0) {
    return sql`select null::uuid as id where false`;
  }

  return sql`select listed.id::uuid as id from (values ${sql.join(
    ids.map((id) => sql`(${id})`),
    sql`, `,
  )}) as listed(id)`;
}
