import type { SystemRole } from "#core/permissions/roles";

export type { SystemRole } from "#core/permissions/roles";

export type RequestContext = {
  actorId: string | null;
  systemRole: SystemRole;
  /**
   * The request's campaign (`:campaignId` or `x-campaign-id`) as the campaign context hook found
   * it, so use cases don't look it up again; absent outside campaign routes and for campaigns that
   * don't exist.
   */
  campaign?: RequestCampaign;
  /** Campaigns a system administrator unlocked for support changes (`#core/campaign/supportView`). */
  supportEdits?: readonly string[];
  /**
   * Campaigns this request writes in as an administrator's support (checked: a support view the
   * administrator unlocked); the history marks those changes (`entity_change_events.via_support`).
   */
  supportWrites?: readonly string[];
  /**
   * Set while the request reads a campaign as one of its players (`#core/campaign/viewAs`):
   * `actorId` and the campaign role are then the player's, this is who asked.
   */
  viewAs?: ViewAsObserver;
};

/** Who asked to see a campaign as a player; content private to others than them stays hidden. */
type ViewAsObserver = {
  actorId: string;
  systemRole: SystemRole;
  campaignRole: CampaignRole | null;
};

/** The campaign of a request and the actor's role in it, resolved once per request. */
export type RequestCampaign = {
  campaignId: string;
  rulesetId: string;
  /** Null when the actor is neither owner nor active member. */
  campaignRole: CampaignRole | null;
};

/**
 * Role of the actor in a campaign; the owner counts as OWNER even without a membership row.
 */
export type CampaignRole = "OWNER" | "EDITOR" | "PLAYER";

export type CampaignContext = RequestContext & {
  campaignId: string;
  rulesetId: string;
  campaignMemberId: string | null;
  /** Set for campaign-scoped requests; null for non-members, absent for the global context. */
  campaignRole?: CampaignRole | null;
  permissions: string[];
};
