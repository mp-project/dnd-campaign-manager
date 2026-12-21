import type { SystemRole } from "#core/permissions/roles";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError } from "#core/error/http/index";

/**
 * Why nothing in a campaign may change: it is archived, its owner's plan allows fewer active
 * campaigns than the owner has and this one isn't among those that stay writable, or it is being
 * built from an export (the worker writes it; nobody else until it is done).
 */
const CAMPAIGN_READ_ONLY_REASONS = ["ARCHIVED", "PLAN_LIMIT", "IMPORTING"] as const;

export type CampaignReadOnly = (typeof CAMPAIGN_READ_ONLY_REASONS)[number];

/**
 * What a campaign is read-only for in the eyes of one viewer: its own reasons, or `SUPPORT` for an
 * administrator who opened it without being a member and hasn't unlocked it (`#core/campaign/supportView`).
 */
export const CAMPAIGN_VIEW_READ_ONLY_REASONS = [...CAMPAIGN_READ_ONLY_REASONS, "SUPPORT"] as const;

export type CampaignViewReadOnly = (typeof CAMPAIGN_VIEW_READ_ONLY_REASONS)[number];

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
  /**
   * Whether `actor` sees the campaign as an administrator's support view: a system administrator who
   * is neither its owner nor an active member, in a campaign that isn't a workbench.
   */
  supportViewOf(campaignId: string, actor: { actorId: string | null; systemRole: SystemRole }): Promise<boolean>;
  /**
   * Notes that an administrator opened the campaign for support (`editing`: with changes unlocked),
   * at most once an hour per administrator, campaign and `editing`; logs `campaign.supportOpened`.
   */
  noteSupportAccess(campaignId: string, adminId: string, editing: boolean): Promise<void>;
};

/** `config.whileReadOnly` of routes that check or calculate without storing anything. */
export const READS_ONLY = "checks or calculates, stores nothing";

/** 409 with `details.reason` `campaignReadOnly` and why (`readOnly`). */
class CampaignReadOnlyError extends ConflictError {
  constructor(readOnly: CampaignViewReadOnly) {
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

/**
 * 409 `campaignReadOnly` (`readOnly` `SUPPORT`) unless the administrator in `context` unlocked the
 * campaign for changes or isn't seeing it as a support view; notes the access either way.
 */
export async function assertSupportWritable(
  port: CampaignWritesPort,
  campaignId: string,
  context: { actorId: string | null; systemRole: SystemRole; supportEdits?: readonly string[] },
): Promise<boolean> {
  if (!(await port.supportViewOf(campaignId, context))) return false;
  const editing = context.supportEdits?.includes(campaignId) ?? false;
  await port.noteSupportAccess(campaignId, context.actorId!, editing);
  if (!editing) throw new CampaignReadOnlyError("SUPPORT");
  return true;
}

/** The context of a request writing in these campaigns as an administrator's support (`supportWrites`). */
export function withSupportWrites<C extends { supportWrites?: readonly string[] }>(context: C, campaignIds: readonly string[]): C {
  return campaignIds.length ? { ...context, supportWrites: [...(context.supportWrites ?? []), ...campaignIds] } : context;
}
