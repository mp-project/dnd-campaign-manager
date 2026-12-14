import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import type { PublicService } from "#core/app/publicService";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { campaignRoleOf } from "#core/content/viewer";
import { ConflictError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import { warnFallback } from "#core/log/warnFallback";
import { decodeStringCursor, encodePaginationCursor } from "#core/http/listResponse";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { CreateChronicleEntryDto } from "#src/modules/chronicle/domain/dto/CreateChronicleEntryDto";
import type { RequestChronicleQueryDto } from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import type { UpdateChronicleEntryDto } from "#src/modules/chronicle/domain/dto/UpdateChronicleEntryDto";
import type {
  ChronicleEntryKind,
  ChronicleEntryVisibility,
} from "#src/modules/chronicle/domain/entities/ChronicleEntriesTable";
import type {
  ChronicleEntriesRepository,
  ChronicleEntryRow,
  NewChronicleEntry,
} from "#src/modules/chronicle/domain/repository/ChronicleEntriesRepository";
import type { SessionsModuleDependencies } from "#src/modules/sessions/index";

const NOT_FOUND = "Chronicle entry not found";

export type ChroniclePath = { campaignId: string; entryId: string };

/** What another module reports for the chronicle (see `ChronicleService.record`). */
type ChronicleRecord = {
  campaignId: string;
  kind: ChronicleEntryKind;
  /** What happened, e.g. `quest.state`; the app writes the sentence from it. */
  code: string;
  /** Codes, numbers and ids only. */
  params: Record<string, string | number | boolean | null>;
  subjectAssetId: string | null;
  visibility: ChronicleEntryVisibility;
  visibleTo?: readonly string[] | null;
  occurredAt: Date;
  /** The event it records: one entry per event, however often it arrives. */
  sourceEventId: string;
  actorId: string | null;
};

/** The fields a recorded entry keeps; only these change through `PATCH`. */
const RECORDED_CHANGEABLE = new Set(["sessionId", "visibility", "visibleTo", "openThread", "resolved", "expectedVersion"]);

/**
 * The chronicle of a campaign: entries game master and editors write, and those recorded from what
 * other modules report. Entries have no history; a written one changes at the version its writer saw.
 */
export class ChronicleService {
  constructor(
    readonly db: AppDatabase,
    readonly transactionManager: TransactionManager,
    readonly repository: ChronicleEntriesRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly sessions: SessionsModuleDependencies["service"],
    private readonly campaignAccess: CampaignAccessPort,
  ) {}

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** A page of the chronicle, newest first: everything for the full view, what a player may read else. */
  async list(
    access: ContentAccess,
    campaignId: string,
    query: RequestChronicleQueryDto,
  ): Promise<{ rows: ChronicleEntryRow[]; nextCursor: string | null }> {
    const before = query.cursor ? decodeStringCursor(query.cursor) : null;
    const rows = await this.repository.list(this.db, {
      campaignId,
      sessionId: query.sessionId,
      kinds: query.kind,
      openThreads: query.openThreads,
      q: query.q,
      readable: access.isFullView ? undefined : this.repository.playerWhere(access.viewer.actorId, access.where("READ")),
      before: before ? { occurredAt: new Date(before.value), id: before.id } : undefined,
      limit: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return {
      rows: page,
      nextCursor: rows.length > query.limit && last ? encodePaginationCursor({ sortValue: last.occurredAt, id: last.id }) : null,
    };
  }

  /** An entry of the campaign for game master and editors (others' writes never reach here). */
  async requireEntry(db: AppDatabase, path: ChroniclePath): Promise<ChronicleEntryRow> {
    const row = await this.repository.findInCampaign(db, path.campaignId, path.entryId);

    if (!row) {
      throw new NotFoundError(NOT_FOUND);
    }

    return row;
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** A written entry; it belongs to the session of its time unless `sessionId` says otherwise. */
  async create(access: ContentAccess, campaignId: string, command: CreateChronicleEntryDto, now: Date): Promise<ChronicleEntryRow> {
    const occurredAt = command.occurredAt ? new Date(command.occurredAt) : now;
    await this.assertSubject(access, command.subjectAssetId);
    await this.assertReaders(campaignId, command.visibility, command.visibleTo);

    return this.transactionManager.inTransaction(async (tx) => {
      const sessionId =
        command.sessionId === undefined ? await this.sessions.sessionIdAt(campaignId, occurredAt, tx) : command.sessionId;
      await this.assertSession(campaignId, sessionId, tx);

      const row = await this.repository.create(tx, {
        campaignId,
        sessionId,
        kind: command.kind,
        occurredAt,
        text: command.text,
        subjectAssetId: command.subjectAssetId,
        visibility: command.visibility,
        visibleTo: command.visibility === "PLAYERS" ? command.visibleTo : null,
        openThread: command.openThread,
        createdBy: access.viewer.actorId,
      } satisfies NewChronicleEntry);

      if (!row) {
        throw new ConflictError("The entry could not be written");
      }

      return row;
    });
  }

  /**
   * Changes an entry at the version its writer saw. A recorded entry keeps what was recorded and
   * changes only its session, readers and thread (409 `recorded`).
   */
  async update(access: ContentAccess, path: ChroniclePath, command: UpdateChronicleEntryDto, now: Date): Promise<ChronicleEntryRow> {
    const current = await this.requireEntry(this.db, path);

    if (current.code !== null && Object.keys(command).some((key) => !RECORDED_CHANGEABLE.has(key))) {
      throw new ConflictError("A recorded entry keeps what was recorded", { reason: "recorded" });
    }
    if (command.subjectAssetId !== undefined && command.subjectAssetId !== current.subjectAssetId) {
      await this.assertSubject(access, command.subjectAssetId);
    }

    const visibility = command.visibility ?? current.visibility;
    const visibleTo = visibility === "PLAYERS" ? (command.visibleTo !== undefined ? command.visibleTo : current.visibleTo) : null;
    const openThread = command.openThread ?? current.openThread;

    if (command.visibleTo !== undefined || command.visibility !== undefined) {
      await this.assertReaders(path.campaignId, visibility, visibleTo);
    }
    if (command.resolved !== undefined && !openThread) {
      throw new ConflictError("Only an open thread is resolved", { reason: "notThread" });
    }

    return this.transactionManager.inTransaction(async (tx) => {
      if (command.sessionId !== undefined) {
        await this.assertSession(path.campaignId, command.sessionId, tx);
      }

      const resolvedAt = !openThread
        ? null
        : command.resolved === undefined
          ? current.resolvedAt
          : command.resolved
            ? (current.resolvedAt ?? now)
            : null;
      const row = await this.repository.update(tx, current.id, command.expectedVersion, {
        ...(command.text !== undefined ? { text: command.text } : {}),
        ...(command.kind !== undefined ? { kind: command.kind } : {}),
        ...(command.occurredAt !== undefined ? { occurredAt: new Date(command.occurredAt) } : {}),
        ...(command.sessionId !== undefined ? { sessionId: command.sessionId } : {}),
        ...(command.subjectAssetId !== undefined ? { subjectAssetId: command.subjectAssetId } : {}),
        visibility,
        visibleTo,
        openThread,
        resolvedAt,
        updatedBy: access.viewer.actorId,
      });

      return row ?? this.conflict(tx, path);
    });
  }

  /** Deletes an entry for good at the version its writer saw. */
  async delete(access: ContentAccess, path: ChroniclePath, expectedVersion: number): Promise<ChronicleEntryRow> {
    return this.transactionManager.inTransaction(async (tx) => {
      await this.requireEntry(tx, path);
      const row = await this.repository.delete(tx, path.entryId, expectedVersion, access.viewer.actorId);

      return row ?? this.conflict(tx, path);
    });
  }

  /**
   * Records what another module reported, once per event (null when it was recorded already): it
   * belongs to the session of its time.
   */
  async record(input: ChronicleRecord, db: AppDatabase = this.db): Promise<ChronicleEntryRow | null> {
    const sessionId = await this.sessions.sessionIdAt(input.campaignId, input.occurredAt, db);

    return this.repository
      .create(db, {
      campaignId: input.campaignId,
      sessionId,
      kind: input.kind,
      occurredAt: input.occurredAt,
      code: input.code,
      params: input.params,
      subjectAssetId: input.subjectAssetId,
      visibility: input.visibility,
      visibleTo: input.visibility === "PLAYERS" && input.visibleTo && input.visibleTo.length > 0 ? [...input.visibleTo] : null,
        sourceEventId: input.sourceEventId,
        ...(input.actorId ? { createdBy: input.actorId } : {}),
      })
      .catch((error: unknown) => {
        // The campaign (or the session just found) was deleted for good meanwhile: nothing left to
        // record into, and retrying wouldn't change that.
        if (findPgErrorCode(error) === "23503") {
          warnFallback(error, "chronicle entry not recorded: its campaign is gone", { sourceEventId: input.sourceEventId });
          return null;
        }
        throw error;
      });
  }

  // ---------------------------------------------------------------------------
  // Checks
  // ---------------------------------------------------------------------------

  /** A changed version or a gone entry: 404 when it is gone, else 412 with the current version. */
  private async conflict(db: AppDatabase, path: ChroniclePath): Promise<never> {
    const now = await this.repository.findInCampaign(db, path.campaignId, path.entryId);

    if (!now) {
      throw new NotFoundError(NOT_FOUND);
    }

    throw new VersionConflictError("The entry changed meanwhile", { currentVersion: now.version });
  }

  /** The content an entry is about must be readable to its writer (409 `subjectMissing`). */
  private async assertSubject(access: ContentAccess, subjectAssetId: string | null): Promise<void> {
    if (!subjectAssetId) return;

    try {
      await this.assets.requireReadable(access, subjectAssetId);
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new ConflictError("The content the entry is about isn't there", { reason: "subjectMissing" }, { cause: error });
      }
      throw error;
    }
  }

  /** A session named must be one of the campaign's (409 `sessionMissing`). */
  private async assertSession(campaignId: string, sessionId: string | null, db: AppDatabase): Promise<void> {
    if (sessionId && !(await this.sessions.existsInCampaign(campaignId, sessionId, db))) {
      throw new ConflictError("The session isn't one of the campaign's", { reason: "sessionMissing" });
    }
  }

  /** Players named as readers must be members (409 `notMember` with `userIds`). */
  private async assertReaders(
    campaignId: string,
    visibility: ChronicleEntryVisibility,
    visibleTo: readonly string[] | null,
  ): Promise<void> {
    if (visibility !== "PLAYERS" || !visibleTo) return;

    const outsiders: string[] = [];

    for (const userId of new Set(visibleTo)) {
      if (campaignRoleOf(await this.campaignAccess.findCampaignRole(campaignId, userId, this.db)) === null) {
        outsiders.push(userId);
      }
    }

    if (outsiders.length > 0) {
      throw new ConflictError("Only members of the campaign read an entry", { reason: "notMember", userIds: outsiders });
    }
  }
}
