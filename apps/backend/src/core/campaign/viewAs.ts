import type { CampaignRole, SystemRole } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";

/**
 * Game master, editors and administrators read a campaign as one of its players sees it, or as
 * every player does (`VIEW_AS_PLAYERS`): the presentation of the players' board, and checking what
 * a player sees. The app sends the player in this header; the request then reads as that player,
 * but never more than the one asking may read (`ViewAsObserver`), and writes nothing.
 */
export const VIEW_AS_HEADER = "x-view-as";

/** Every player at once: somebody who belongs to the group but got nothing of their own. */
export const VIEW_AS_PLAYERS = "players";

/**
 * The account standing in for every player. No account has it, so nothing shared with single
 * players, no own character and no own note reaches it.
 */
export const VIEW_AS_PLAYERS_ACTOR_ID = "00000000-0000-4000-8000-000000000000";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The player named by `VIEW_AS_HEADER`: an account id, `VIEW_AS_PLAYERS`, or null without (or with a malformed) header. */
export function viewAsTargetOf(header: string | string[] | undefined): string | null {
  const value = (Array.isArray(header) ? header[0] : header)?.trim().toLowerCase();

  if (!value) return null;
  if (value === VIEW_AS_PLAYERS) return VIEW_AS_PLAYERS;
  return UUID.test(value) ? value : null;
}

/** Who may look through a player's eyes: those who see everything of the campaign anyway. */
export function mayViewAs(systemRole: SystemRole, campaignRole: CampaignRole | null): boolean {
  return isSysAdminRole(systemRole) || campaignRole === "OWNER" || campaignRole === "EDITOR";
}
