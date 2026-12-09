import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { campaignRoleOf } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { AssetsService } from "#src/modules/assets/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import type { LocationsModuleDependencies } from "#src/modules/locations/index";
import type { CreateReputationAccountDto } from "#src/modules/reputation/domain/dto/CreateReputationAccountDto";
import {
  type ReputationSubjectDto,
  type ResponseReputationAccountDetailDto,
  type ResponseReputationAccountDto,
  type ResponseReputationEntryDto,
  toReputationAccountResponse,
  toReputationEntryResponse,
} from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import type { ReputationSourceSchema } from "#src/modules/reputation/domain/dto/BaseReputationDto";
import type {
  ReputationAccountRow,
  ReputationEntryRow,
  ReputationRepository,
} from "#src/modules/reputation/domain/repository/ReputationRepository";
import {
  clampPoints,
  REPUTATION_LOCATION_TYPES,
  REPUTATION_SUBJECT_TYPES,
  type ReputationSubjectType,
  tierOf,
} from "#src/modules/reputation/domain/ReputationTiers";
import {
  createTrackedReputationAccount,
  createTrackedReputationEntry,
} from "#src/modules/reputation/history/TrackedReputation";
import type { z } from "zod";

type Booking = {
  delta: number;
  source: z.infer<typeof ReputationSourceSchema>;
  note: string | null;
  reversesEntryId?: string;
  /** Refused (409 `atLimit`) unless the whole delta applies (taking a change back). */
  exact?: boolean;
};

function conflict(reason: string, message: string, cause?: unknown): ConflictError {
  return new ConflictError(message, { reason }, cause === undefined ? undefined : { cause });
}

function isUniqueViolation(error: unknown): boolean {
  return findPgErrorCode(error) === "23505";
}

/**
 * The group's reputation with factions, persons and regions of a campaign (game master and editors
 * only, and only while the campaign keeps it): accounts with points from −100 to 100 and the
 * changes that led there. Every change is written once; taking one back is a new entry.
 */
export class ReputationService {
  readonly trackedAccount;
  readonly trackedEntry;

  constructor(
    public readonly db: AppDatabase,
    public readonly repository: ReputationRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly locations: LocationsModuleDependencies["service"],
    private readonly settings: CampaignSettingsModuleDependencies["service"],
    campaignAccess: CampaignAccessPort,
  ) {
    const resolveRole = async (campaignId: string, actorId: string, db: AppDatabase) =>
      campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, db));
    this.trackedAccount = createTrackedReputationAccount({ resolveRole });
    this.trackedEntry = createTrackedReputationEntry({ resolveRole });
  }

  async isEnabled(campaignId: string, db: AppDatabase = this.db): Promise<boolean> {
    return (await this.settings.reputation(campaignId, db)).enabled;
  }

  /** 404 while the campaign doesn't keep the group's reputation (stored accounts stay). */
  async assertEnabled(campaignId: string, db: AppDatabase = this.db): Promise<void> {
    if (!(await this.isEnabled(campaignId, db))) {
      throw new NotFoundError("The campaign doesn't keep a reputation", { reason: "reputationDisabled" });
    }
  }

  async requireAccount(db: AppDatabase, campaignId: string, accountId: string): Promise<ReputationAccountRow> {
    const account = await this.repository.findAccount(db, accountId);

    if (!account || account.campaignId !== campaignId) {
      throw new NotFoundError("Reputation account not found");
    }

    return account;
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** Subjects by asset, with their current name, status and (for places) kind. */
  async subjectsOf(assetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, ReputationSubjectDto>> {
    const found = await this.assets.findMany(assetIds, db);
    const placeIds = [...found.values()].filter((asset) => asset.assetType === "LOCATION").map((asset) => asset.id);
    const placeTypes = await this.locations.typesOf(placeIds, db);

    return new Map(
      [...found.values()].map((asset) => [
        asset.id,
        {
          assetId: asset.id,
          type: asset.assetType as ReputationSubjectType,
          name: asset.title,
          status: asset.status,
          locationType: placeTypes.get(asset.id) ?? null,
        },
      ]),
    );
  }

  async toAccountResponses(
    accounts: readonly ReputationAccountRow[],
    db: AppDatabase = this.db,
  ): Promise<ResponseReputationAccountDto[]> {
    const [subjects, summaries] = await Promise.all([
      this.subjectsOf(accounts.map((account) => account.subjectAssetId), db),
      this.repository.listNewestEntries(db, accounts.map((account) => account.id)),
    ]);
    // The newest entry is never taken back yet: taking it back would be newer.
    const reversedBy = new Map<string, string>();

    return accounts.flatMap((account) => {
      const subject = subjects.get(account.subjectAssetId);
      const summary = summaries.get(account.id);
      return subject && summary ? [toReputationAccountResponse(account, subject, summary, reversedBy)] : [];
    });
  }

  async toAccountDetail(account: ReputationAccountRow, db: AppDatabase = this.db): Promise<ResponseReputationAccountDetailDto> {
    const [response] = await this.toAccountResponses([account], db);
    const entries = await this.repository.listEntries(db, account.id);

    if (!response) throw new NotFoundError("Reputation account not found");

    return { ...response, entries: await this.toEntryResponses(entries, db) };
  }

  async toEntryResponses(entries: readonly ReputationEntryRow[], db: AppDatabase = this.db): Promise<ResponseReputationEntryDto[]> {
    const reversedBy = await this.repository.findReversals(db, entries.map((entry) => entry.id));

    return entries.map((entry) => toReputationEntryResponse(entry, reversedBy));
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /**
   * Opens an account for an active or draft faction, person or place (world, region, city, village)
   * of the campaign, one per subject; a start value other than 0, or a note, is its first entry.
   */
  async createAccount(scope: ActionScope, campaignId: string, input: CreateReputationAccountDto): Promise<ReputationAccountRow> {
    await this.assertSubject(scope.tx, campaignId, input.subjectAssetId);

    if (await this.repository.findAccountBySubject(scope.tx, input.subjectAssetId)) {
      throw conflict("accountExists", "The group already has a reputation account with this subject");
    }

    const account = await scope
      .create(this.trackedAccount, { campaignId, subjectAssetId: input.subjectAssetId })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw conflict("accountExists", "The group already has a reputation account with this subject", error);
        }
        throw error;
      });

    if (input.points !== 0 || input.note) {
      await this.book(scope, account, { delta: input.points, source: "START", note: input.note ?? null });
    }

    return account;
  }

  /**
   * Writes a change under the account's lock: the points move by `delta`, cut off at −100 and 100;
   * what actually changed is stored. A change that changes nothing (at the limit) is a 409, except
   * the start entry. Moving into another tier emits `reputation.account.tierChanged`.
   */
  async book(scope: ActionScope, account: ReputationAccountRow, booking: Booking): Promise<ReputationEntryRow> {
    await this.repository.lockAccount(scope.tx, account.id);
    const before = (await this.repository.findNewestEntry(scope.tx, account.id))?.pointsAfter ?? 0;
    const after = clampPoints(before + booking.delta);

    if ((after === before && booking.source !== "START") || (booking.exact && after - before !== booking.delta)) {
      throw conflict("atLimit", "The reputation is already at its limit");
    }
    if (booking.source !== "START" && tierOf(after) !== tierOf(before)) {
      scope.emit({
        name: "reputation.account.tierChanged",
        campaignId: account.campaignId,
        payload: { accountId: account.id, subjectAssetId: account.subjectAssetId, fromTier: tierOf(before), toTier: tierOf(after) },
      });
    }

    const entry = await scope
      .create(this.trackedEntry, {
        campaignId: account.campaignId,
        accountId: account.id,
        subjectAssetId: account.subjectAssetId,
        delta: after - before,
        pointsAfter: after,
        source: booking.source,
        note: booking.note,
        reversesEntryId: booking.reversesEntryId ?? null,
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw conflict("alreadyReversed", "The change was already taken back", error);
        }
        throw error;
      });

    return entry;
  }

  /** Takes a change back with the opposite change (once; a taking back itself can't be taken back). */
  async reverse(
    scope: ActionScope,
    account: ReputationAccountRow,
    entryId: string,
    note: string | null,
  ): Promise<ReputationEntryRow> {
    const entry = await this.repository.findEntry(scope.tx, entryId);

    if (!entry || entry.accountId !== account.id) {
      throw new NotFoundError("Reputation entry not found");
    }
    if (entry.reversesEntryId !== null) {
      throw conflict("isReversal", "Taking a change back can't be taken back; change the reputation instead");
    }
    // Asked under the account's lock, so taking the same change back twice at once waits and refuses.
    await this.repository.lockAccount(scope.tx, account.id);
    if ((await this.repository.findReversals(scope.tx, [entry.id])).has(entry.id)) {
      throw conflict("alreadyReversed", "The change was already taken back");
    }

    return this.book(scope, account, { delta: -entry.delta, source: "MANUAL", note, reversesEntryId: entry.id, exact: true });
  }

  private async assertSubject(db: AppDatabase, campaignId: string, assetId: string): Promise<void> {
    const [asset] = (await this.assets.findMany([assetId], db)).values();

    if (!asset || asset.campaignId !== campaignId || asset.deletedAt !== null) {
      throw conflict("subjectMissing", "The subject doesn't exist in this campaign");
    }
    if (!(REPUTATION_SUBJECT_TYPES as readonly string[]).includes(asset.assetType)) {
      throw conflict("subjectType", "Only factions, persons and regions can have a reputation account");
    }
    if (asset.status === "ARCHIVED") {
      throw conflict("subjectArchived", "Archived content can't get a reputation account");
    }
    if (asset.assetType === "LOCATION") {
      const type = (await this.locations.typesOf([asset.id], db)).get(asset.id);
      if (!type || !(REPUTATION_LOCATION_TYPES as readonly string[]).includes(type)) {
        throw conflict("subjectLevel", "Only worlds, regions, cities and villages can have a reputation account");
      }
    }
  }
}
