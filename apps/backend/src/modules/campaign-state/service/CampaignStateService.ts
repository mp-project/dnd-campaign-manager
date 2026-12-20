import { campaignRoleOf } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CreateCampaignFlagDto } from "#src/modules/campaign-state/domain/dto/CreateCampaignFlagDto";
import type { UpdateCampaignFlagDto } from "#src/modules/campaign-state/domain/dto/UpdateCampaignFlagDto";
import type { CampaignFlagRow } from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";
import type { CampaignFlagsRepository } from "#src/modules/campaign-state/domain/repository/CampaignFlagsRepository";
import {
  createTrackedCampaignFlag,
  type TrackedCampaignFlag,
} from "#src/modules/campaign-state/history/TrackedCampaignFlag";

const FLAG_NOT_FOUND = "Story flag not found";

/** Content of another module naming a flag (a storyline whose conditions or scenes name it). */
type FlagUsage = { id: string; name: string; assetId: string };

/**
 * What of a module names the flag, in the transaction of the deletion. Providers name only content
 * that keeps the flag (not archived); the route lets only game masters and editors in, who read all
 * of it.
 */
type FlagUsageProvider = (tx: AppDatabase, campaignId: string, flagId: string) => Promise<FlagUsage[]>;

function nameTaken(cause?: unknown): ConflictError {
  return new ConflictError(
    "Another flag of the campaign has this name",
    { reason: "nameTaken" },
    cause === undefined ? undefined : { cause },
  );
}

/**
 * The state of a campaign's game that isn't content: for now its story flags ("Story-Merker"),
 * which the game master and editors set and unset and storylines name in conditions and effects.
 */
export class CampaignStateService {
  readonly trackedFlag: TrackedCampaignFlag;
  private readonly usageProviders: FlagUsageProvider[] = [];

  constructor(
    public readonly db: AppDatabase,
    public readonly repository: CampaignFlagsRepository,
    private readonly campaigns: CampaignsModuleDependencies,
  ) {
    this.trackedFlag = createTrackedCampaignFlag({
      resolveRole: async (campaignId, actorId, db) =>
        campaignRoleOf(await this.campaigns.access.findCampaignRole(campaignId, actorId, db)),
      assertCampaignWritable: (campaignId, db) => this.campaigns.service.assertWritable(campaignId, db),
    });
  }

  /** Modules naming flags register what of them does; a flag in use can't be deleted. */
  registerFlagUsage(provider: FlagUsageProvider): void {
    this.usageProviders.push(provider);
  }

  /**
   * Which of these ids are flags of the campaign (not deleted). Share-locks them for the rest of the
   * transaction, so a write naming a flag and its deletion wait for each other.
   */
  async flagsAmong(campaignId: string, ids: readonly string[], db: AppDatabase = this.db): Promise<Set<string>> {
    return this.repository.lockFlagIdsAmong(db, campaignId, [...new Set(ids)]);
  }

  async listFlags(campaignId: string, db: AppDatabase = this.db): Promise<CampaignFlagRow[]> {
    return this.repository.listByCampaign(db, campaignId);
  }

  /** A flag of the campaign; those of other campaigns are 404. */
  async requireFlag(db: AppDatabase, campaignId: string, flagId: string, options: { lock?: boolean } = {}): Promise<CampaignFlagRow> {
    const flag = options.lock ? await this.repository.lockFlag(db, flagId) : await this.repository.findById(db, flagId);

    if (!flag || flag.campaignId !== campaignId) {
      throw new NotFoundError(FLAG_NOT_FOUND);
    }

    return flag;
  }

  /** A new flag; its name must be free in the campaign (409 `nameTaken`). */
  async createFlag(scope: ActionScope, campaignId: string, input: CreateCampaignFlagDto): Promise<CampaignFlagRow> {
    // Creating isn't seen by the history guard: check (and share-lock) the campaign here.
    await this.campaigns.service.assertWritable(campaignId, scope.tx);
    await this.assertNameFree(scope.tx, { campaignId, name: input.name });

    return this.withNameConflict(() =>
      scope.create(this.trackedFlag, {
        campaignId,
        name: input.name,
        description: input.description ?? null,
        isSet: input.isSet,
        setAt: input.isSet ? new Date() : null,
      }),
    );
  }

  /**
   * Changes the sent fields; the version must match (412). Setting stamps `setAt`, unsetting clears
   * it, sending the same state keeps it.
   */
  async updateFlag(
    scope: ActionScope,
    input: { campaignId: string; flagId: string; command: UpdateCampaignFlagDto },
  ): Promise<CampaignFlagRow> {
    const { expectedVersion, ...fields } = input.command;
    const flag = await this.requireFlag(scope.tx, input.campaignId, input.flagId, { lock: true });

    if (flag.version !== expectedVersion) {
      throw new VersionConflictError("The flag changed meanwhile", { currentVersion: flag.version });
    }

    if (fields.name !== undefined) {
      await this.assertNameFree(scope.tx, { campaignId: flag.campaignId, name: fields.name, exceptId: flag.id });
    }

    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    );

    if (fields.isSet !== undefined && fields.isSet !== flag.isSet) {
      set.setAt = fields.isSet ? new Date() : null;
    }

    const result = await this.withNameConflict(() =>
      scope.change(this.trackedFlag, flag.id, () => ({ set, baseVersion: expectedVersion })),
    );

    return result.row;
  }

  /** Sets or unsets a flag whatever its version, as a scene's effect does; the same state again changes nothing. */
  async setFlag(scope: ActionScope, input: { campaignId: string; flagId: string; isSet: boolean }): Promise<void> {
    const flag = await this.requireFlag(scope.tx, input.campaignId, input.flagId, { lock: true });

    if (flag.isSet === input.isSet) return;

    await this.updateFlag(scope, { ...input, command: { expectedVersion: flag.version, isSet: input.isSet } });
  }

  /**
   * Deletes a flag (soft, no undo) at the version the client saw (412 otherwise), only while nothing
   * names it: 409 `flagInUse` with the content that does (`usages`).
   */
  async deleteFlag(scope: ActionScope, input: { campaignId: string; flagId: string; expectedVersion: number }): Promise<void> {
    // Locked before the uses are looked for: a write naming the flag share-locks it (`flagsAmong`).
    const flag = await this.requireFlag(scope.tx, input.campaignId, input.flagId, { lock: true });

    if (flag.version !== input.expectedVersion) {
      throw new VersionConflictError("The flag changed meanwhile", { currentVersion: flag.version });
    }

    const usages: FlagUsage[] = [];

    for (const provider of this.usageProviders) {
      usages.push(...(await provider(scope.tx, flag.campaignId, flag.id)));
    }

    if (usages.length > 0) {
      throw new ConflictError("The flag is still in use", { reason: "flagInUse", usages });
    }

    await scope.softDelete(this.trackedFlag, flag.id);
  }

  private async assertNameFree(db: AppDatabase, input: { campaignId: string; name: string; exceptId?: string }): Promise<void> {
    if (await this.repository.nameTaken(db, input)) {
      throw nameTaken();
    }
  }

  /** Two writes taking the same name at once: the unique index refuses the second. */
  private async withNameConflict<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (findPgErrorCode(error) === "23505") {
        throw nameTaken(error);
      }
      throw error;
    }
  }
}
