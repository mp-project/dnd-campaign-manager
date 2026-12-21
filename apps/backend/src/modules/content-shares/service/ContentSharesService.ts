import type { SQL } from "drizzle-orm";

import type { PublicService } from "#core/app/publicService";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { randomUUID } from "node:crypto";

import type { ContentViewer } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import { CHRONICLED_EVENTS, chronicledDomainEvent, chronicledEvent } from "#core/chronicle/events";
import type { ChronicleEntryKind } from "#core/chronicle/fact";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { EventBus } from "#core/events/EventBus";
import {
  ConflictError,
  InternalError,
  NotFoundError,
  ValidationError,
  VersionConflictError,
} from "#core/error/http/index";
import type { AssetUsageItemDto } from "#src/modules/asset-links/index";
import {
  ASSET_TYPES,
  type AssetRow,
  type AssetsService,
  type AssetType,
} from "#src/modules/assets/index";
import type { CreateContentShareDto } from "#src/modules/content-shares/domain/dto/CreateContentShareDto";
import type { UpdateContentShareDto } from "#src/modules/content-shares/domain/dto/UpdateContentShareDto";
import { audienceMatchesRecipients } from "#src/modules/content-shares/domain/dto/BaseContentShareDto";
import type {
  ContentShareRow,
  ContentSharesRepository,
  ReceivedShareRow,
} from "#src/modules/content-shares/domain/repository/ContentSharesRepository";
import type {
  ContentShareChange,
  ContentShareChangedEvent,
} from "#src/modules/content-shares/events/ContentShareChangedEvent";

/** Memberships of a campaign; provided by the campaign-memberships module. */
type ShareMembershipPort = {
  getById(
    campaignId: string,
    membershipId: string,
    db: AppDatabase,
  ): Promise<{ id: string; role: "EDITOR" | "PLAYER"; status: string } | null>;
  getActiveByUser(
    campaignId: string,
    userId: string,
    db: AppDatabase,
  ): Promise<{ id: string; role: "EDITOR" | "PLAYER" } | null>;
  listActiveByCampaign(
    campaignId: string,
    db: AppDatabase,
  ): Promise<{ id: string; userId: string; role: "EDITOR" | "PLAYER" }[]>;
};

/** The chronicle's kind of what a share reveals; the rest is story. */
const CHRONICLE_KIND_OF_TYPE: Partial<Record<AssetType, ChronicleEntryKind>> = {
  NPC: "NPC",
  LOCATION: "LOCATION",
  ITEM: "ITEM",
  QUEST: "QUEST",
  NOTE: "NOTE",
};

type SharePath = { campaignId: string; shareId: string };

/**
 * Reveals of campaign content to players. Shares are no content, so they bypass the history; a
 * share that ends is deleted.
 */
export class ContentSharesService {
  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: ContentSharesRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly memberships: ShareMembershipPort,
    private readonly eventBus: EventBus,
  ) {}

  /** After the commit: shares have no history, so nothing else reports their changes. */
  async publishChange(
    change: ContentShareChange,
    params: { campaignId: string; actorId: string; shareId: string },
  ): Promise<void> {
    const event: ContentShareChangedEvent = {
      id: randomUUID(),
      name: `content-shares.share.${change}`,
      occurredAt: new Date(),
      campaignId: params.campaignId,
      actorId: params.actorId,
      payload: { shareId: params.shareId },
    };

    logEvent(LOG_EVENTS.contentShare[change], { id: params.shareId }, { campaignId: params.campaignId });
    await this.eventBus.publish([event]);
  }

  /**
   * Story content can be shared (`kind: "STORY"` in its content type, with its player view);
   * nothing else. The module decides what players see: only what its player view schema describes
   * reaches them.
   */
  isShareable(assetType: AssetType): boolean {
    return this.storyType(assetType) !== undefined;
  }

  private storyType(assetType: AssetType) {
    const type = this.assets.getContentType(assetType);

    return type?.kind === "STORY" ? type : undefined;
  }

  // ---------------------------------------------------------------------------
  // Visibility for other modules
  // ---------------------------------------------------------------------------

  /**
   * Assets shared with this actor as an active player. Types that are no longer shareable grant
   * nothing, so a module stays in control of its content.
   */
  visibleAssetIds(input: { campaignId: string; actorId: string }): SQL {
    return this.repository.receivedAssetIdsQuery({
      ...input,
      types: ASSET_TYPES.filter((assetType) => this.isShareable(assetType)),
    });
  }

  /** Shares reaching the actor; empty unless the actor is an active player. */
  async listReceived(
    input: { campaignId: string; actorId: string },
    db: AppDatabase = this.db,
  ): Promise<ReceivedShareRow[]> {
    const membership = await this.memberships.getActiveByUser(input.campaignId, input.actorId, db);

    if (membership?.role !== "PLAYER") {
      return [];
    }

    return this.repository.listReceived(db, {
      campaignId: input.campaignId,
      memberId: membership.id,
    });
  }

  /** Usage group `shares`. Players only learn about a share that reaches them. */
  async listUsages(
    input: { assetId: string; campaignId: string; actorId?: string },
    db: AppDatabase = this.db,
  ): Promise<AssetUsageItemDto[]> {
    const shares = (await this.repository.findByAsset(db, input.assetId)).filter(
      (share) => share.campaignId === input.campaignId,
    );
    const visible =
      input.actorId === undefined
        ? shares
        : (await this.listReceived({ campaignId: input.campaignId, actorId: input.actorId }, db))
            .map(({ share }) => share)
            .filter((share) => share.assetId === input.assetId);
    const asset = (await this.assets.findMany([input.assetId], db)).get(input.assetId);

    return visible.map((share) => ({
      id: share.id,
      type: "CONTENT_SHARE",
      label: input.actorId === undefined ? share.audience : null,
      assetId: share.assetId,
      assetType: asset?.assetType ?? null,
      editRoute: `/campaigns/${share.campaignId}/shares/${share.id}`,
    }));
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireShare(db: AppDatabase, path: SharePath): Promise<ContentShareRow> {
    const share = await this.repository.findById(db, path.shareId);

    if (!share || share.campaignId !== path.campaignId) {
      throw new NotFoundError("Share not found");
    }

    return share;
  }

  /** Recipients that are still active players; a removed member no longer counts. */
  async listActiveRecipients(
    campaignId: string,
    shareIds: readonly string[],
    db: AppDatabase = this.db,
  ): Promise<Map<string, string[]>> {
    const [recipients, members] = await Promise.all([
      this.repository.listRecipientIds(db, shareIds),
      this.memberships.listActiveByCampaign(campaignId, db),
    ]);
    const players = new Set(members.filter((member) => member.role === "PLAYER").map((m) => m.id));

    return new Map(
      [...recipients].map(([shareId, ids]) => [shareId, ids.filter((id) => players.has(id))]),
    );
  }

  /**
   * The shared assets a share still reveals: active, of a shareable type, of the campaign. A share
   * grants the asset itself, so no other grant is needed.
   */
  async findVisibleAsset(
    viewer: Pick<ContentViewer, "campaignId">,
    assetIds: readonly string[],
  ): Promise<Map<string, AssetRow>> {
    const assets = await this.assets.findMany(assetIds);

    return new Map(
      [...assets].filter(
        ([, asset]) =>
          asset.campaignId === viewer.campaignId &&
          this.isShareable(asset.assetType) &&
          asset.status === "ACTIVE",
      ),
    );
  }

  /**
   * The accounts a share reaches now: every active player for `ALL_PLAYERS`, else the selected
   * ones that are still active players.
   */
  async readersOf(share: ContentShareRow, db: AppDatabase = this.db): Promise<string[]> {
    const [recipients, members] = await Promise.all([
      share.audience === "ALL_PLAYERS"
        ? Promise.resolve(null)
        : this.repository.listRecipientIds(db, [share.id]).then((ids) => new Set(ids.get(share.id) ?? [])),
      this.memberships.listActiveByCampaign(share.campaignId, db),
    ]);

    return members
      .filter((member) => member.role === "PLAYER" && (recipients === null || recipients.has(member.id)))
      .map((member) => member.userId);
  }

  /**
   * The shared content as the owning module shows it to players. Editors get the same view as a
   * preview of what the share's players see, built from those players.
   */
  async loadSharedContent(
    viewer: Pick<ContentViewer, "actorId" | "campaignId" | "view">,
    shareId: string,
  ): Promise<{ share: ContentShareRow; asset: AssetRow; content: unknown }> {
    const share =
      viewer.view === "FULL"
        ? await this.requireShare(this.db, { campaignId: viewer.campaignId, shareId })
        : (await this.listReceived(viewer)).find((item) => item.share.id === shareId)?.share;
    const asset = share
      ? (await this.findVisibleAsset(viewer, [share.assetId])).get(share.assetId)
      : undefined;
    const definition = asset ? this.storyType(asset.assetType) : undefined;

    if (!share || !asset || !definition) {
      throw new NotFoundError("Share not found");
    }

    const readerIds = viewer.view === "FULL" ? await this.readersOf(share) : [viewer.actorId];
    const loaded = await definition.playerView.load(
      { campaignId: viewer.campaignId, assetId: asset.id, readerIds },
      this.db,
    );
    const parsed = definition.playerView.schema.safeParse(loaded);

    // A module error, not a client error: a 500 without details; the cause is logged, never sent.
    if (!parsed.success) {
      throw new InternalError(
        `Player content of '${asset.assetType}' does not match its schema`,
        undefined,
        { cause: parsed.error },
      );
    }

    return { share, asset, content: parsed.data };
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /**
   * Deletes the expired shares of a campaign. Call it before a transaction: inside one, a refused
   * request would roll the deletion back.
   */
  async deleteExpired(campaignId: string): Promise<void> {
    const expired = await this.repository.deleteExpired(this.db, campaignId);

    if (expired.length > 0) {
      logEvent(LOG_EVENTS.contentShare.expired, { ids: expired }, { campaignId });
    }
  }

  /** One share per asset; a second one is a conflict, the existing one can be changed. */
  async createShare(
    tx: AppDatabase,
    params: { actorId: string; campaignId: string },
    input: CreateContentShareDto,
  ): Promise<ContentShareRow> {
    // Archiving takes a stronger lock on the row and ends the asset's shares, so it either sees
    // this share or the share sees the archived asset (like links).
    await this.assets.lockForUse([input.assetId], tx);

    const { asset } = await this.assets.assertAvailable(
      { assetId: input.assetId, campaignId: params.campaignId },
      tx,
    );

    await this.assertShareable(asset, tx);
    this.assertFuture(input.expiresAt);

    const recipients = input.recipientMemberIds ?? [];

    await this.assertRecipients(tx, params.campaignId, recipients);

    const share = await this.withConstraintErrors(() =>
      this.repository.create(tx, {
        campaignId: params.campaignId,
        assetId: asset.id,
        audience: input.audience,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        createdBy: params.actorId,
      }),
    );

    await this.repository.replaceRecipients(tx, {
      shareId: share.id,
      memberIds: recipients,
      actorId: params.actorId,
    });
    await this.chronicleReveal(tx, params, share, asset.assetType, recipients);

    return share;
  }

  /**
   * Makes sure every player sees the content for good: shares it, or widens the share it has.
   * Answers what changed for `publishChange` after the commit; null when all see it already. Call
   * `deleteExpired` before the transaction.
   */
  async revealToAll(
    tx: AppDatabase,
    params: { actorId: string; campaignId: string },
    assetId: string,
  ): Promise<{ shareId: string; change: "created" | "updated" } | null> {
    const current = (await this.repository.findByAsset(tx, assetId)).find((share) => share.campaignId === params.campaignId);

    if (!current) {
      const share = await this.createShare(tx, params, { assetId, audience: "ALL_PLAYERS" });

      return { shareId: share.id, change: "created" };
    }
    if (current.audience === "ALL_PLAYERS" && current.expiresAt === null) return null;

    await this.updateShare(tx, {
      ...params,
      shareId: current.id,
      command: { audience: "ALL_PLAYERS", recipientMemberIds: [], expiresAt: null, expectedVersion: current.version },
    });

    return { shareId: current.id, change: "updated" };
  }

  /** Whether any player of the campaign was shown this content. */
  async isShared(campaignId: string, assetId: string, db: AppDatabase = this.db): Promise<boolean> {
    return (await this.repository.findByAsset(db, assetId)).some((share) => share.campaignId === campaignId);
  }

  /**
   * The reveal for the chronicle, in the outbox of the share's transaction: the players it reaches
   * read it (all, or those chosen).
   */
  private async chronicleReveal(
    tx: AppDatabase,
    params: { actorId: string; campaignId: string },
    share: ContentShareRow,
    assetType: AssetType,
    recipientMemberIds: readonly string[],
  ): Promise<void> {
    const chosen = new Set(recipientMemberIds);
    const visibleTo =
      share.audience === "ALL_PLAYERS"
        ? null
        : (await this.memberships.listActiveByCampaign(params.campaignId, tx))
            .filter((member) => chosen.has(member.id))
            .map((member) => member.userId);
    const event = chronicledEvent(
      CHRONICLED_EVENTS.contentShared,
      params.campaignId,
      {
        kind: CHRONICLE_KIND_OF_TYPE[assetType] ?? "STORY",
        code: "content.shared",
        params: { assetType, temporary: share.expiresAt !== null },
        subjectAssetId: share.assetId,
        visibility: "PLAYERS",
        visibleTo,
      },
      { shareId: share.id },
    );

    await this.eventBus.record(tx, [chronicledDomainEvent(event, params.actorId)]);
  }

  /**
   * Version check without merging, because a share has no history to merge against. Becoming a
   * share for all players counts as a new reveal.
   */
  async updateShare(
    tx: AppDatabase,
    params: SharePath & { actorId: string; command: UpdateContentShareDto },
  ): Promise<ContentShareRow> {
    const current = await this.requireShare(tx, params);
    const { expectedVersion, ...patch } = params.command;
    const audience = patch.audience ?? current.audience;
    const recipients =
      patch.recipientMemberIds ??
      (audience === current.audience
        ? ((await this.repository.listRecipientIds(tx, [current.id])).get(current.id) ?? [])
        : []);

    if (!audienceMatchesRecipients({ audience, recipientMemberIds: recipients })) {
      throw new ValidationError("All players take no recipients, selected players at least one");
    }

    this.assertFuture(patch.expiresAt);

    // Only recipients named anew are checked: a stored one who left the campaign meanwhile (no
    // longer shown, no longer reading) must not block changing the end of the share.
    if (patch.recipientMemberIds !== undefined) {
      await this.assertRecipients(tx, params.campaignId, recipients);
    }

    await this.assets.lockForUse([current.assetId], tx);

    const asset = await this.assets.requireAsset(tx, current.assetId);

    await this.assertShareable(asset, tx);

    const values: Parameters<ContentSharesRepository["update"]>[1]["values"] = {};

    if (patch.audience !== undefined) {
      values.audience = patch.audience;

      if (patch.audience === "ALL_PLAYERS" && current.audience !== "ALL_PLAYERS") {
        values.sharedAt = new Date();
      }
    }

    if (patch.expiresAt !== undefined) {
      values.expiresAt = patch.expiresAt ? new Date(patch.expiresAt) : null;
    }

    const updated = await this.repository.update(tx, {
      shareId: current.id,
      expectedVersion,
      values,
      actorId: params.actorId,
    });

    if (!updated) {
      throw new VersionConflictError("The share was changed by someone else", {
        currentVersion: current.version,
        conflicts: [],
      });
    }

    await this.repository.replaceRecipients(tx, {
      shareId: updated.id,
      memberIds: recipients,
      actorId: params.actorId,
    });

    return updated;
  }

  /**
   * Ends every share of an asset, for modules whose content must not be shown again on its own,
   * for example after archiving. Runs in the caller's transaction.
   */
  async endSharesOfAsset(tx: AppDatabase, assetId: string): Promise<void> {
    await this.repository.deleteByAsset(tx, assetId);
  }

  /** Ending a share deletes it; the content itself stays as it is. */
  async revokeShare(tx: AppDatabase, path: SharePath): Promise<void> {
    await this.requireShare(tx, path);

    // A parallel revoke may have deleted it after the lookup.
    if (!(await this.repository.delete(tx, path.shareId))) {
      throw new NotFoundError("Share not found");
    }
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private async assertShareable(asset: AssetRow, db: AppDatabase): Promise<void> {
    const definition = this.storyType(asset.assetType);

    if (!definition) {
      throw new ConflictError("This content type cannot be shared", {
        assetType: asset.assetType,
      });
    }

    if (asset.status !== "ACTIVE") {
      throw new ConflictError("Only active content can be shared", { reason: "notActive", status: asset.status });
    }

    await definition.assertShareable?.(asset, db);
  }

  private assertFuture(expiresAt: string | null | undefined): void {
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      throw new ValidationError("The end of a share must lie in the future");
    }
  }

  /** Only active players of the campaign; editors see everything anyway. */
  private async assertRecipients(
    db: AppDatabase,
    campaignId: string,
    memberIds: readonly string[],
  ): Promise<void> {
    const invalid: string[] = [];

    for (const memberId of memberIds) {
      const member = await this.memberships.getById(campaignId, memberId, db);

      if (member?.status !== "ACTIVE" || member.role !== "PLAYER") {
        invalid.push(memberId);
      }
    }

    if (invalid.length > 0) {
      throw new ConflictError("Recipients must be active players of this campaign", {
        recipientMemberIds: invalid,
      });
    }
  }

  private async withConstraintErrors<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (findPgErrorCode(error) === "23505") {
        throw new ConflictError("This content is already shared; change the existing share");
      }

      throw error;
    }
  }
}
