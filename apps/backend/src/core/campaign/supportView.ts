import type { SystemRole } from "#core/permissions/roles";
import { isSysAdminRole } from "#core/permissions/roles";

/**
 * Administrators open campaigns they don't belong to for support: read-only at first (`readOnly`
 * `SUPPORT`), and changing only for the campaigns they unlocked in their browser session, which the
 * app sends in this header (comma-separated campaign ids). Workbenches are the administrators' own
 * and never a support view.
 */
export const SUPPORT_EDIT_HEADER = "x-support-edit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The campaigns an administrator unlocked for changes (`SUPPORT_EDIT_HEADER`); none for anybody else. */
export function supportEditsOf(systemRole: SystemRole, header: string | string[] | undefined): readonly string[] {
  if (!isSysAdminRole(systemRole) || header === undefined) return [];
  const value = Array.isArray(header) ? header.join(",") : header;
  return value
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter((id) => UUID.test(id))
    .slice(0, 200);
}
