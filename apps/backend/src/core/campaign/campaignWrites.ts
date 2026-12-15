import type { AppDatabase } from "#core/db/pool";
import { ConflictError } from "#core/error/http/index";

/**
 * Why nothing in a campaign may change: it is archived, its owner's plan allows fewer active
 * campaigns than the owner has and this one isn't among those that stay writable, or it is being
 * built from an export (the worker writes it; nobody else until it is done).
 */
export const CAMPAIGN_READ_ONLY_REASONS = ["ARCHIVED", "PLAN_LIMIT", "IMPORTING"] as const;

export type CampaignReadOnly = (typeof CAMPAIGN_READ_ONLY_REASONS)[number];

/**
 * Whether a campaign is read-only right now, set by the campaigns module. Checked once for every
 * writing request on a `:campaignId` route (authorization hook) and before undo/restore in the
 * history; routes that may run anyway say why in `config.whileReadOnly`. Uses its own connection
 * (the owner's plan): call it outside of transactions.
 */
export type CampaignWritesPort = {
  readOnlyOf(campaignId: string): Promise<CampaignReadOnly | null>;
  /**
   * For an archived campaign: 409 (`campaignLimit`) unless its owner's plan has a place for it
   * again, and the same check to run again inside the transaction that brings it back (under the
   * owner's lock, like creating and restoring), so two of them can't take one place. Null for a
   * campaign that isn't archived. The history asks it before undoing or restoring the campaign
   * row itself.
   */
  placeToRestore(campaignId: string): Promise<((tx: AppDatabase) => Promise<void>) | null>;
};

/** `config.whileReadOnly` of routes that check or calculate without storing anything. */
export const READS_ONLY = "checks or calculates, stores nothing";

/** 409 with `details.reason` `campaignReadOnly` and why (`readOnly`). */
class CampaignReadOnlyError extends ConflictError {
  constructor(readOnly: CampaignReadOnly) {
    super("Campaign is read-only", { reason: "campaignReadOnly", readOnly });
    this.name = "CampaignReadOnlyError";
  }
}

export async function assertCampaignWritable(
  port: CampaignWritesPort,
  campaignId: string,
): Promise<void> {
  const readOnly = await port.readOnlyOf(campaignId);

  if (readOnly) {
    throw new CampaignReadOnlyError(readOnly);
  }
}
