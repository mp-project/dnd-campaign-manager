import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import type { ActionScope } from "#core/history/types";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  type ResponseStatBlockDto,
  STAT_BLOCK_PARTS,
  type StatBlock,
  type StatBlockChange,
  type StatBlockInput,
  StatBlockSchema,
} from "#src/modules/actors/domain/dto/StatBlockDto";
import type { ActorRow, ActorsRepository } from "#src/modules/actors/domain/repository/ActorsRepository";
import { deriveStatBlock } from "#src/modules/actors/domain/StatBlock";
import { createTrackedActor, STAT_BLOCK_GROUP, type TrackedActor } from "#src/modules/actors/history/TrackedActor";
import type { AssetsService } from "#src/modules/assets/index";

/**
 * Stat blocks of creatures. Content modules (monsters now, persons and characters later) own the
 * asset; they create and change its stat block here inside their own action, after their own
 * rights checks, and show it with `toResponse`. An actor is never archived on its own: it follows
 * its asset, whose archiving makes it unchangeable.
 */
export class ActorsService {
  public readonly trackedActor: TrackedActor;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: ActorsRepository,
    assets: PublicService<AssetsService>,
    campaignAccess: CampaignAccessPort,
  ) {
    this.trackedActor = createTrackedActor({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("The stat block of archived content cannot be modified", { assetId: asset.id });
        }
      },
    });
  }

  /** The stat blocks of these assets, by asset id. */
  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, ActorRow>> {
    return this.repository.findByAssetIds(db, assetIds);
  }

  /** Creates the stat block of an asset; parts not given take the defaults of a new stat block. */
  async createBase(
    scope: ActionScope,
    params: { campaignId: string; assetId: string },
    input: StatBlockInput,
  ): Promise<ActorRow> {
    const block = StatBlockSchema.parse(input);

    return scope.create(this.trackedActor, { campaignId: params.campaignId, assetId: params.assetId, ...block });
  }

  /**
   * Changes the parts of a stat block that `change` names. Parts it leaves out are taken from the
   * version the client edited, so a concurrent change of another part is a conflict (412).
   * `merged` names parts that kept somebody else's newer value.
   */
  async updateStatBlock(
    scope: ActionScope,
    actorId: string,
    change: StatBlockChange,
  ): Promise<{ row: ActorRow; merged: string[] }> {
    const { expectedVersion, ...parts } = change;
    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(parts).filter(([, value]) => value !== undefined),
    );

    if (Object.keys(set).length === 0) {
      return { row: await this.requireActor(scope.tx, actorId), merged: [] };
    }

    const result = await scope.change(this.trackedActor, actorId, async (current) => ({
      set: await withBaseGroup(scope, this.trackedActor, current, STAT_BLOCK_GROUP, set, expectedVersion),
      baseVersion: expectedVersion,
    }));

    return { row: result.row, merged: result.merged };
  }

  /**
   * Removes the stat block of content that keeps existing without one (a person). Deleted rows stay
   * deleted: the history keeps the entry, but no undo brings the stat block back.
   */
  async deleteBase(scope: ActionScope, actorId: string): Promise<void> {
    await scope.softDelete(this.trackedActor, actorId);
  }

  /** The stored parts of a stat block, e.g. to copy it. */
  statBlockOf(row: ActorRow): StatBlock {
    return StatBlockSchema.parse(Object.fromEntries(STAT_BLOCK_PARTS.map((part) => [part, row[part]])));
  }

  /**
   * A stat block as answers carry it, with its computed values. `proficiencyBonus` is the one of the
   * creature's challenge rating or level, used unless the stat block names its own.
   */
  toResponse(row: ActorRow, context: { proficiencyBonus: number }): ResponseStatBlockDto {
    const block = this.statBlockOf(row);

    return {
      ...block,
      traits: block.traits.map((trait) => ({
        ...trait,
        descriptionHtml: renderSafeMarkdown("MARKDOWN", trait.description),
      })),
      version: row.version,
      derived: deriveStatBlock(block, context),
    };
  }

  private async requireActor(db: AppDatabase, actorId: string): Promise<ActorRow> {
    const row = await this.repository.findById(db, actorId);

    if (!row) {
      throw new NotFoundError("Stat block not found");
    }

    return row;
  }
}
