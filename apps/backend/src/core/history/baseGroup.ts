import type { ActionScope, TrackedEntity, TrackedTable } from "#core/history/types";

/**
 * Completes an update of a field group that forms one unit (a definition stored as several parts)
 * from the version the client edited: parts it didn't send are taken from that version, not from
 * the current row. A change somebody else made to such a part in between then meets the client's
 * base version and becomes a conflict (412) instead of being mixed in silently. Nothing changes
 * when the client edited the current version or sent no part of the group.
 */
export async function withBaseGroup<T extends TrackedTable>(
  scope: ActionScope,
  entity: TrackedEntity<T>,
  current: { id: string; version: number },
  group: readonly string[],
  set: Record<string, unknown>,
  baseVersion: number,
): Promise<Record<string, unknown>> {
  if (baseVersion >= current.version || !Object.keys(set).some((key) => group.includes(key))) {
    return set;
  }

  const completed = { ...set };

  for (const part of group) {
    if (completed[part] === undefined) {
      const stored = await scope.valueAt(entity, current.id, part, baseVersion);

      if (stored.known) {
        completed[part] = stored.value;
      }
    }
  }

  return completed;
}
