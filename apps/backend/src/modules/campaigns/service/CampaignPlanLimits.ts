import { randomUUID } from "node:crypto";

import type { CampaignReadOnly } from "#core/campaign/campaignWrites";
import { lockForKey } from "#core/db/advisoryLock";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { EntitlementsPort } from "#core/entitlements/index";
import type { EventBus } from "#core/events/EventBus";
import type { RealtimeBroker } from "#core/realtime/index";
import {
  WRITABLE_CAMPAIGNS_CHANGED_EVENT,
  type WritableCampaignsChangedEvent,
} from "#src/modules/campaigns/events/WritableCampaignsChangedEvent";
import { ConflictError, NotFoundError, ValidationError } from "#core/error/http/index";
import type {
  CampaignRow,
  CampaignsRepository,
} from "#src/modules/campaigns/domain/repository/CampaignsRepository";

const ACTIVE = "campaigns.active";

/**
 * How many active campaigns an owner may have (`campaigns.active` of the owner's plan) and which of
 * them are read-only after a downgrade. Archived campaigns don't count (their files still count
 * towards the storage). Over the limit the owner's chosen campaigns stay writable, then the oldest;
 * nothing is deleted, and an upgrade or archiving one makes the others writable again.
 */
export class CampaignPlanLimits {
  /** Campaigns being built from an export, as the import-export module knows them. */
  private importing: (campaignIds: readonly string[]) => Promise<ReadonlySet<string>> = async () => new Set();

  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: CampaignsRepository,
    private readonly entitlements: EntitlementsPort,
    private readonly realtime: RealtimeBroker,
    private readonly eventBus: EventBus,
  ) {}

  /**
   * The source of campaigns being built from an export (import-export registers it): read-only
   * `IMPORTING` until the worker is done. Such a campaign counts as active like any other.
   */
  registerImporting(source: (campaignIds: readonly string[]) => Promise<ReadonlySet<string>>): void {
    this.importing = source;
  }

  /** Tells the plan page how many active campaigns the account owns. */
  registerUsage(): void {
    this.entitlements.registerUsage(ACTIVE, async (accountId) => ({
      used: await this.repository.countActiveOwned(this.db, accountId),
    }));
  }

  /** The owner's limit; uses its own connection, so call it before the transaction. */
  async activeLimitOf(ownerUserId: string): Promise<number> {
    return (await this.entitlements.forAccount(ownerUserId))[ACTIVE];
  }

  /**
   * Refuses one more active campaign of the owner (creating, restoring) once the limit is reached:
   * 409 `details.reason` `campaignLimit`. Locks per owner, so two requests can't both take the
   * last place.
   */
  async assertPlaceFree(tx: AppDatabase, ownerUserId: string, limit: number): Promise<void> {
    await lockForKey(tx, `campaigns:active:${ownerUserId}`);

    if ((await this.repository.countActiveOwned(tx, ownerUserId)) >= limit) {
      throw new ConflictError("Campaign limit reached", { reason: "campaignLimit", limit });
    }
  }

  async placeToRestore(campaignId: string): Promise<((tx: AppDatabase) => Promise<void>) | null> {
    const campaign = await this.repository.findById(this.db, campaignId);

    if (!campaign?.archivedAt) {
      return null;
    }

    const { ownerUserId } = campaign;
    const limit = await this.activeLimitOf(ownerUserId);

    if ((await this.repository.countActiveOwned(this.db, ownerUserId)) >= limit) {
      throw new ConflictError("Campaign limit reached", { reason: "campaignLimit", limit });
    }

    return (tx) => this.assertPlaceFree(tx, ownerUserId, limit);
  }

  async readOnlyOf(campaignId: string): Promise<CampaignReadOnly | null> {
    const campaign = await this.repository.findById(this.db, campaignId);

    return campaign ? ((await this.readOnlyStates([campaign])).get(campaign.id) ?? null) : null;
  }

  /**
   * Read-only reason per campaign (missing = writable), one query per call. Only campaigns count
   * towards the plan: a library or workbench is never read-only for it.
   */
  async readOnlyStates(
    campaigns: ReadonlyArray<Pick<CampaignRow, "id" | "ownerUserId" | "archivedAt" | "kind">>,
  ): Promise<Map<string, CampaignReadOnly>> {
    const states = new Map<string, CampaignReadOnly>();
    const owners = [...new Set(campaigns.filter((campaign) => !campaign.archivedAt).map((c) => c.ownerUserId))];
    const writable = await this.writableIdsOf(owners);
    const importing = await this.importing(campaigns.filter((campaign) => !campaign.archivedAt).map((campaign) => campaign.id));

    for (const campaign of campaigns) {
      if (campaign.archivedAt) {
        states.set(campaign.id, "ARCHIVED");
      } else if (importing.has(campaign.id)) {
        states.set(campaign.id, "IMPORTING");
      } else if (campaign.kind === "CAMPAIGN" && !writable.has(campaign.id)) {
        states.set(campaign.id, "PLAN_LIMIT");
      }
    }

    return states;
  }

  /** The owner's active campaigns, in the order they stay writable, with what is read-only. */
  async listActive(ownerUserId: string) {
    // One after the other: a request holds one pool connection (see `AssetsService.accessFor`).
    const ranked = await this.repository.listActiveOwnedRanked(this.db, [ownerUserId]);
    const limit = await this.activeLimitOf(ownerUserId);

    return {
      limit,
      campaigns: ranked.map((campaign, index) => ({
        campaignId: campaign.id,
        name: campaign.name,
        kept: campaign.kept,
        readOnly: index >= limit,
      })),
    };
  }

  /**
   * The owner picks which active campaigns stay writable (at most the limit; 400 `tooMany`,
   * unknown or not own active campaigns 404). An empty choice falls back to the oldest.
   */
  async chooseKept(ownerUserId: string, campaignIds: readonly string[]): Promise<void> {
    const limit = await this.activeLimitOf(ownerUserId);
    const ids = [...new Set(campaignIds)];

    if (ids.length > limit) {
      throw new ValidationError("More campaigns chosen than the plan allows", { reason: "tooMany", limit });
    }

    await this.transactionManager.inTransaction(async (tx) => {
      await lockForKey(tx, `campaigns:active:${ownerUserId}`);
      const own = new Set((await this.repository.listActiveOwnedRanked(tx, [ownerUserId])).map((c) => c.id));

      if (ids.some((id) => !own.has(id))) {
        throw new NotFoundError("Campaign not found");
      }

      await this.repository.updateKeptCampaigns(tx, ownerUserId, ids);
    });

    await this.announce(ownerUserId);
    // The owner's other pages (plan page) load the choice again.
    this.realtime.invalidate({ kind: "user", userId: ownerUserId }, { resource: "account", campaignId: null });
  }

  /**
   * Which of the owner's campaigns are read-only may have changed (choice, plan): every member of
   * them reloads the campaign.
   */
  async announce(ownerUserId: string): Promise<void> {
    const active = await this.repository.listActiveOwnedRanked(this.db, [ownerUserId]);

    for (const { id } of active) {
      this.realtime.invalidate(
        { kind: "campaignMembers", campaignId: id },
        { resource: "campaign", campaignId: id, ids: [id] },
      );
    }

    // Other modules clean up after campaigns that became read-only (invitations).
    const event: WritableCampaignsChangedEvent = {
      id: randomUUID(),
      name: WRITABLE_CAMPAIGNS_CHANGED_EVENT,
      occurredAt: new Date(),
      campaignId: null,
      actorId: ownerUserId,
      payload: { ownerUserId },
    };
    await this.eventBus.publish([event]);
  }

  private async writableIdsOf(ownerUserIds: readonly string[]): Promise<Set<string>> {
    // One after the other: a request holds one pool connection (see `AssetsService.accessFor`).
    const ranked = await this.repository.listActiveOwnedRanked(this.db, ownerUserIds);
    const limitOf = new Map<string, number>();

    for (const owner of ownerUserIds) {
      limitOf.set(owner, await this.activeLimitOf(owner));
    }

    const placed = new Map<string, number>();
    const writable = new Set<string>();

    for (const campaign of ranked) {
      const index = placed.get(campaign.ownerUserId) ?? 0;

      if (index < (limitOf.get(campaign.ownerUserId) ?? 0)) {
        writable.add(campaign.id);
      }

      placed.set(campaign.ownerUserId, index + 1);
    }

    return writable;
  }
}
