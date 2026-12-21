import type { CampaignMembershipFacts } from "#core/content/viewer";
import type { AppDatabase } from "#core/db/pool";

/** A campaign and what an actor is in it, for access checks of other modules. */
export type CampaignRoleFacts = CampaignMembershipFacts & {
  campaignId: string;
  /** The campaign's ruleset; a library's is only the default of its content, which names its own. */
  rulesetId: string;
  /** `LIBRARY`: an account's library, whose content names its own rulesets. */
  kind: "CAMPAIGN" | "WORKBENCH" | "OFFICIAL" | "LIBRARY";
};

/**
 * Campaign lookups other modules need for their own access and ruleset rules; the campaigns
 * module implements it (`CampaignsModuleDependencies.access`). `db` is always given, so a caller
 * inside a transaction reads on its `tx` and never needs a second pool connection.
 */
export interface CampaignAccessPort {
  /**
   * The campaign and the actor's role in it, or null for an unknown or deleted campaign. The owner
   * counts as `EDITOR` with `isOwner`; no or an inactive membership yields `role: null`.
   */
  findCampaignRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRoleFacts | null>;
  /** Kind of the campaign (`LIBRARY`: content names its own rulesets), or null for an unknown or deleted one. */
  findKind(campaignId: string, db: AppDatabase): Promise<CampaignRoleFacts["kind"] | null>;
  /** Ruleset of the campaign, or null for an unknown or deleted campaign. */
  findRulesetId(campaignId: string, db: AppDatabase): Promise<string | null>;
  /** Ruleset of each campaign in one query; unknown and deleted campaigns are missing. */
  findRulesetIds(campaignIds: readonly string[], db: AppDatabase): Promise<Map<string, string>>;
}
