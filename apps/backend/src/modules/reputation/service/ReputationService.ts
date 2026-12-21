import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { campaignRoleOf } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import type { ActionScope } from "#core/history/types";
import type { AssetsService } from "#src/modules/assets/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import type { FactionsModuleDependencies } from "#src/modules/factions/index";
import type { LocationsModuleDependencies } from "#src/modules/locations/index";
import type { CreateReputationAccountDto } from "#src/modules/reputation/domain/dto/CreateReputationAccountDto";
import {
  type ReputationSubjectDto,
  type ResponseReputationAccountDetailDto,
  type ResponseReputationAccountDto,
  type ResponseReputationEntryDto,
  toReputationAccountResponse,
  toReputationEntryResponse,
  type EntryRelations,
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
  type ReputationTier,
  tierOf,
} from "#src/modules/reputation/domain/ReputationTiers";
import { REPUTATION_CONTENT_SOURCES } from "#src/modules/reputation/domain/entities/ReputationTable";
import {
  createTrackedReputationAccount,
  createTrackedReputationEntry,
} from "#src/modules/reputation/history/TrackedReputation";
import type { z } from "zod";

/** An entry of an export: its own id, the account built here, and ids of other entries of the export. */
export type TakenOverEntry = {
  id: string;
  accountId: string;
  delta: number;
  pointsAfter: number;
  source: z.infer<typeof ReputationSourceSchema>;
  note: string | null;
  reversesEntryId: string | null;
  causedByEntryId: string | null;
  sourceAssetId: string | null;
  sourceKey: string | null;
};

type Booking = {
  delta: number;
  source: z.infer<typeof ReputationSourceSchema>;
  note: string | null;
  reversesEntryId?: string;
  /** For a share: the change it follows. */
  causedByEntryId?: string;
  /** For a change booked by content: its asset and what of it booked the change. */
  sourceAssetId?: string;
  sourceKey?: string;
  /** Refused (409 `atLimit`) unless the whole delta applies (taking a change back by hand). */
  exact?: boolean;
};

/** Places a share ends at: the chain runs from a faction or district up to its city or village. */
const SETTLEMENTS: ReadonlySet<string> = new Set(["CITY", "VILLAGE"]);

/** The share of a change, rounded towards zero. */
function shareOf(delta: number, percent: number): number {
  return Math.trunc((delta * percent) / 100);
}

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
    private readonly factions: FactionsModuleDependencies["service"],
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

  /**
   * For conditions at the game table: how these subjects stand to the group, by asset. A subject of
   * the campaign nobody opened an account for is neutral; nothing while the campaign keeps no reputation.
   */
  async tiersOf(campaignId: string, subjectAssetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, ReputationTier>> {
    if (subjectAssetIds.length === 0 || !(await this.isEnabled(campaignId, db))) return new Map();

    const subjects = [...(await this.assets.findMany(subjectAssetIds, db)).values()].filter((asset) => asset.campaignId === campaignId);
    const accounts = new Map((await this.repository.listAccounts(db, { campaignId })).map((account) => [account.subjectAssetId, account.id]));
    const newest = await this.repository.listNewestEntries(
      db,
      subjects.flatMap(({ id }) => accounts.get(id) ?? []),
    );

    return new Map(subjects.map(({ id }) => [id, tierOf(newest.get(accounts.get(id) ?? "")?.newest[0]?.pointsAfter ?? 0)]));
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
    const newest = [...summaries.values()].flatMap(({ newest }) => newest.slice(0, 1));
    const relations: EntryRelations = {
      reversedBy: new Map(),
      causes: await this.causesOf(newest, db),
      sources: await this.sourcesOf(newest, db),
    };

    return accounts.flatMap((account) => {
      const subject = subjects.get(account.subjectAssetId);
      const summary = summaries.get(account.id);
      return subject && summary ? [toReputationAccountResponse(account, subject, summary, relations)] : [];
    });
  }

  async toAccountDetail(account: ReputationAccountRow, db: AppDatabase = this.db): Promise<ResponseReputationAccountDetailDto> {
    const [response] = await this.toAccountResponses([account], db);
    const entries = await this.repository.listEntries(db, account.id);

    if (!response) throw new NotFoundError("Reputation account not found");

    return { ...response, entries: await this.toEntryResponses(entries, db) };
  }

  async toEntryResponses(entries: readonly ReputationEntryRow[], db: AppDatabase = this.db): Promise<ResponseReputationEntryDto[]> {
    const [reversedBy, causes, sources] = await Promise.all([
      this.repository.findReversals(db, entries.map((entry) => entry.id)),
      this.causesOf(entries, db),
      this.sourcesOf(entries, db),
    ]);

    return entries.map((entry) => toReputationEntryResponse(entry, { reversedBy, causes, sources }));
  }

  /** Content that booked some of the entries (quests), by asset id with its current name. */
  private async sourcesOf(entries: readonly ReputationEntryRow[], db: AppDatabase) {
    const ids = [...new Set(entries.flatMap((entry) => (entry.sourceAssetId ? [entry.sourceAssetId] : [])))];
    const found = await this.assets.findMany(ids, db);

    return new Map([...found.values()].map((asset) => [asset.id, { assetId: asset.id, assetType: asset.assetType, name: asset.title }]));
  }

  /** For the shares among the entries: the subject of the change each followed, by that change's id. */
  private async causesOf(entries: readonly ReputationEntryRow[], db: AppDatabase): Promise<Map<string, ReputationSubjectDto>> {
    const causeIds = [...new Set(entries.flatMap((entry) => (entry.causedByEntryId ? [entry.causedByEntryId] : [])))];
    if (!causeIds.length) return new Map();

    const causes = await this.repository.findEntries(db, causeIds);
    const subjects = await this.subjectsOf([...causes.values()].map((entry) => entry.subjectAssetId), db);

    return new Map(
      [...causes.values()].flatMap((entry) => {
        const subject = subjects.get(entry.subjectAssetId);
        return subject ? [[entry.id, subject] as const] : [];
      }),
    );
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
   * Changes the reputation with a subject as a scene's effect does, opening its account when there
   * is none yet; 409 `reputationDisabled` while the campaign keeps no reputation.
   */
  async adjustSubject(
    scope: ActionScope,
    campaignId: string,
    change: { subjectAssetId: string; delta: number; note: string },
  ): Promise<void> {
    if (!(await this.isEnabled(campaignId, scope.tx))) {
      throw conflict("reputationDisabled", "The campaign doesn't keep a reputation");
    }
    const account =
      (await this.repository.findAccountBySubject(scope.tx, change.subjectAssetId)) ??
      (await this.createAccount(scope, campaignId, { subjectAssetId: change.subjectAssetId, points: 0 }));

    if (account.campaignId !== campaignId) throw new NotFoundError("Reputation account not found");

    await this.book(scope, account, { delta: change.delta, source: "MANUAL", note: change.note });
  }

  /**
   * Changes of an exported campaign as they were there, in their order (`sequence`): nothing is
   * booked again, passed on or announced. Answers the new id of every entry written.
   */
  async takeOver(scope: ActionScope, campaignId: string, entries: readonly TakenOverEntry[]): Promise<Map<string, string>> {
    const written = new Map<string, string>();

    for (const entry of entries) {
      const account = await this.requireAccount(scope.tx, campaignId, entry.accountId);
      const row = await scope.create(this.trackedEntry, {
        campaignId,
        accountId: account.id,
        subjectAssetId: account.subjectAssetId,
        delta: entry.delta,
        pointsAfter: clampPoints(entry.pointsAfter),
        source: entry.source,
        note: entry.note,
        reversesEntryId: entry.reversesEntryId ? (written.get(entry.reversesEntryId) ?? null) : null,
        causedByEntryId: entry.causedByEntryId ? (written.get(entry.causedByEntryId) ?? null) : null,
        sourceAssetId: entry.sourceAssetId,
        sourceKey: entry.sourceAssetId ? entry.sourceKey : null,
      });

      written.set(entry.id, row.id);
    }

    return written;
  }

  /**
   * Writes a change under the account's lock: the points move by `delta`, cut off at −100 and 100;
   * what actually changed is stored. A change that changes nothing (at the limit) is a 409, except
   * the start entry. Moving into another tier emits `reputation.account.tierChanged`.
   */
  async book(scope: ActionScope, account: ReputationAccountRow, booking: Booking & { exact: true }): Promise<ReputationEntryRow>;
  async book(scope: ActionScope, account: ReputationAccountRow, booking: Booking): Promise<ReputationEntryRow | null>;
  async book(scope: ActionScope, account: ReputationAccountRow, booking: Booking): Promise<ReputationEntryRow | null> {
    await this.repository.lockAccount(scope.tx, account);
    const before = (await this.repository.findNewestEntry(scope.tx, account.id))?.pointsAfter ?? 0;
    const after = clampPoints(before + booking.delta);

    if ((after === before && booking.source !== "START") || (booking.exact && after - before !== booking.delta)) {
      // A share, a booking by content or an automatic reversal that changes nothing is simply left out.
      if (booking.source === "SHARE" || isContentSource(booking.source) || (booking.reversesEntryId && !booking.exact)) return null;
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
        causedByEntryId: booking.causedByEntryId ?? null,
        sourceAssetId: booking.sourceAssetId ?? null,
        sourceKey: booking.sourceKey ?? null,
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw conflict("alreadyReversed", "The change was already taken back", error);
        }
        throw error;
      });

    // The chronicle: the group's reputation is the game master's.
    scope.emit(
      chronicledEvent(
        CHRONICLED_EVENTS.reputationBooked,
        account.campaignId,
        {
          kind: "REPUTATION",
          code: "reputation.entry",
          params: {
            delta: entry.delta,
            pointsAfter: entry.pointsAfter,
            tier: tierOf(entry.pointsAfter),
            source: entry.source,
            reversal: entry.reversesEntryId !== null,
            sourceAssetId: entry.sourceAssetId,
          },
          subjectAssetId: account.subjectAssetId,
          visibility: "GM_ONLY",
        },
        { accountId: account.id, entryId: entry.id },
      ),
    );

    // Taking back passes its shares back one by one (`reverse`), never as a new share.
    if (!booking.reversesEntryId && booking.source !== "START") {
      await this.passShareOn(scope, account, entry);
    }

    return entry;
  }

  /**
   * A change at a faction moves the place it sits in along, a change at a district its city or
   * village: by the campaign's share, rounded towards zero, booked as `SHARE` naming the change.
   * The next place up is the nearest district, city or village with an active account above (from
   * the seat for a faction); a share at a district passes on to its city, a city ends the chain.
   */
  private async passShareOn(scope: ActionScope, account: ReputationAccountRow, entry: ReputationEntryRow): Promise<void> {
    const subject = (await this.assets.findMany([account.subjectAssetId], scope.tx)).get(account.subjectAssetId);
    if (!subject) return;

    let start: string | null = null;
    let fromDistrict = false;
    if (subject.assetType === "FACTION") {
      start = (await this.factions.seatsOf([subject.id], scope.tx)).get(subject.id) ?? null;
    } else if (subject.assetType === "LOCATION") {
      const [self, ...above] = await this.locations.placesAbove(account.campaignId, subject.id, scope.tx);
      if (self?.type !== "DISTRICT") return;
      fromDistrict = true;
      start = above[0]?.assetId ?? null;
    }
    if (!start) return;

    const percent = (await this.settings.reputation(account.campaignId, scope.tx)).sharePercent;
    const delta = shareOf(entry.delta, percent);
    if (delta === 0) return;

    for (const place of await this.locations.placesAbove(account.campaignId, start, scope.tx)) {
      const settlement = SETTLEMENTS.has(place.type);
      if (place.type !== "DISTRICT" && !settlement) continue;
      // From a district only its city or village takes a share.
      if (fromDistrict && !settlement) continue;
      const target = place.status === "ARCHIVED" ? null : await this.repository.findAccountBySubject(scope.tx, place.assetId);
      if (target) {
        await this.book(scope, target, { delta, source: "SHARE", note: null, causedByEntryId: entry.id });
        return;
      }
      if (settlement) return;
    }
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
    await this.repository.lockAccount(scope.tx, account);
    if ((await this.repository.findReversals(scope.tx, [entry.id])).has(entry.id)) {
      throw conflict("alreadyReversed", "The change was already taken back");
    }

    const reversal = await this.book(scope, account, { delta: -entry.delta, source: "MANUAL", note, reversesEntryId: entry.id, exact: true });
    await this.reverseShares(scope, entry.id);

    return reversal;
  }

  /**
   * Books what content (a quest reaching an outcome, an encounter resolved) changes in the group's reputation, once per
   * `sourceKey`: a subject whose change under this key stands (not taken back) is left alone. Only
   * while the campaign keeps a reputation (else `null`); subjects without an active account get
   * nothing and are named in `missing`. Shares pass on like for any change.
   */
  async applySource(
    scope: ActionScope,
    input: {
      campaignId: string;
      source: (typeof REPUTATION_CONTENT_SOURCES)[number];
      sourceAssetId: string;
      sourceKey: string;
      changes: readonly { subjectAssetId: string; delta: number }[];
    },
  ): Promise<{ booked: number; missing: string[] } | null> {
    if (!(await this.isEnabled(input.campaignId, scope.tx))) return null;

    const standing = await this.standingBySource(scope.tx, input.sourceAssetId, input.sourceKey);
    let booked = 0;
    const missing: string[] = [];

    for (const change of input.changes) {
      const account = await this.repository.findAccountBySubject(scope.tx, change.subjectAssetId);
      const [subject] = account ? (await this.assets.findMany([account.subjectAssetId], scope.tx)).values() : [];

      if (!account || account.campaignId !== input.campaignId || !subject || subject.status === "ARCHIVED") {
        missing.push(change.subjectAssetId);
        continue;
      }
      if (standing.has(account.id)) continue;

      const entry = await this.book(scope, account, {
        delta: change.delta,
        source: input.source,
        note: null,
        sourceAssetId: input.sourceAssetId,
        sourceKey: input.sourceKey,
      });
      if (entry) booked += 1;
    }

    return { booked, missing };
  }

  /**
   * Takes back what content booked under `sourceKey` (a quest leaving the outcome), with the shares
   * those changes passed on; cut off at the limits and left out when nothing would change. Also
   * while the campaign keeps no reputation, so nothing stays booked for an outcome that is gone.
   */
  async withdrawSource(scope: ActionScope, input: { sourceAssetId: string; sourceKey: string }): Promise<number> {
    let withdrawn = 0;

    for (const entry of await this.repository.listBySource(scope.tx, input.sourceAssetId, input.sourceKey)) {
      const account = await this.repository.findAccount(scope.tx, entry.accountId);
      if (!account) continue;
      await this.repository.lockAccount(scope.tx, account);
      if ((await this.repository.findReversals(scope.tx, [entry.id])).has(entry.id)) continue;

      const reversal = await this.book(scope, account, { delta: -entry.delta, source: "MANUAL", note: null, reversesEntryId: entry.id });
      await this.reverseShares(scope, entry.id);
      if (reversal) withdrawn += 1;
    }

    return withdrawn;
  }

  /** Accounts with a change under the key that stands (not taken back). */
  private async standingBySource(db: AppDatabase, sourceAssetId: string, sourceKey: string): Promise<Set<string>> {
    const entries = await this.repository.listBySource(db, sourceAssetId, sourceKey);
    const reversed = await this.repository.findReversals(db, entries.map((entry) => entry.id));

    return new Set(entries.filter((entry) => !reversed.has(entry.id)).map((entry) => entry.accountId));
  }

  /**
   * Taking a change back takes back the shares it passed on (and theirs), as far as they are not
   * taken back yet; cut off at the limits like any change, left out when nothing would change.
   */
  private async reverseShares(scope: ActionScope, entryId: string): Promise<void> {
    for (const share of await this.repository.listShares(scope.tx, entryId)) {
      const target = await this.repository.findAccount(scope.tx, share.accountId);
      if (!target) continue;
      await this.repository.lockAccount(scope.tx, target);
      if ((await this.repository.findReversals(scope.tx, [share.id])).has(share.id)) continue;
      await this.book(scope, target, { delta: -share.delta, source: "MANUAL", note: null, reversesEntryId: share.id });
      await this.reverseShares(scope, share.id);
    }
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

function isContentSource(source: string): boolean {
  return (REPUTATION_CONTENT_SOURCES as readonly string[]).includes(source);
}
