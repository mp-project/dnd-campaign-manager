import type { SQL } from "drizzle-orm";

import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import { lockForKey } from "#core/db/advisoryLock";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, ForbiddenError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import {
  type AssetRow,
  type AssetsService,
  assetContentWriter,
  type ContentAccess,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { CloseSessionDto } from "#src/modules/sessions/domain/dto/CloseSessionDto";
import type { CreateSessionDto } from "#src/modules/sessions/domain/dto/CreateSessionDto";
import type { SessionExtras, SessionRefDto } from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import {
  type CancelSessionDto,
  type InviteSessionDto,
  type RespondSessionDto,
  type UpdateSessionDto,
} from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type {
  SessionResponseRow,
  SessionsRepository,
  SessionWithAsset,
} from "#src/modules/sessions/domain/repository/SessionsRepository";
import {
  SESSION_CANCELLED_EVENT,
  SESSION_INVITED_EVENT,
  SESSION_RESCHEDULED_EVENT,
  SESSION_STARTED_EVENT,
} from "#src/modules/sessions/events/SessionEvents";
import { createTrackedSession, type TrackedSession } from "#src/modules/sessions/history/TrackedSession";

const NOT_FOUND = "Session not found";

/** Fields of the asset that sessions show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/** Fields whose change the participants may be told about (`notice`). */
const SCHEDULE_FIELDS = ["startsAt", "endsAt", "mode", "place"] as const;

/** Fields stored as timestamps, sent as ISO strings. */
const TIME_FIELDS = new Set(["startsAt", "endsAt", "replyBy"]);
/** What only a played session has: changed after closing, never before. */
const PLAYED_FIELDS = ["playedMinutes", "attendeeIds", "recap", "protocol", "protocolShared"] as const;

/** Why a session that isn't invited takes no answer. */
const NO_ANSWER_REASONS = { DRAFT: "notInvited", RUNNING: "started", PLAYED: "notInvited", CANCELLED: "cancelled" } as const;

/** Content that can't be prepared for a session. */
const NOT_PREPARABLE = new Set<string>(["SESSION"]);

export type SessionPath = { campaignId: string; sessionId: string };

/** The types of sessions for the shared write use cases (`CreateContentUseCase` …). */
export type SessionContent = {
  path: SessionPath;
  found: SessionWithAsset;
  record: SessionWithAsset;
  create: CreateSessionDto;
  update: UpdateSessionDto;
};

/** Content a session names that must exist when named anew (no reference: it stays archivable). */
type NamedCheck = { assetId: string; path: (string | number)[]; allowed: (asset: AssetRow) => boolean };

const sameIds = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

const timeOf = (value: Date | null) => value?.getTime() ?? null;

/**
 * The game sessions of a campaign, each an asset of type `SESSION` (`STORY` content that is never
 * shared: the participants it invites read it). The asset holds name and summary, the session row
 * date, place, texts, prepared content and who is invited; the answers are rows of their own.
 * Inviting, rescheduling and calling off tell the participants through durable handlers.
 */
export class SessionsService {
  public readonly trackedSession: TrackedSession;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<SessionContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: SessionsRepository,
    public readonly assets: PublicService<AssetsService>,
    private readonly campaignAccess: CampaignAccessPort,
  ) {
    this.trackedSession = createTrackedSession({
      resolveRole: (campaignId, actorId, tx) => this.roleOf(campaignId, actorId, tx),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived sessions cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<SessionContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignSession(db, path),
      create: (scope, owner, command) => this.createSession(scope, owner, command),
      update: (scope, change) => this.updateSession(scope, change),
      reload: (db, found) => this.requireSession(db, found.session.id),
    });
  }

  /** The sessions an account is invited to, for the visibility provider (a select of asset ids). */
  invitedAssetIds(input: { campaignId: string; actorId: string }): SQL {
    return this.repository.invitedAssetIdsQuery(input.campaignId, input.actorId);
  }

  /** For the chronicle: the session a moment belongs to (`SessionsRepository.findAt`), its id or null. */
  async sessionIdAt(campaignId: string, at: Date, db: AppDatabase = this.db): Promise<string | null> {
    return (await this.repository.findAt(db, campaignId, at))?.id ?? null;
  }

  /** For the chronicle: whether the session is one of the campaign's (not deleted). */
  async existsInCampaign(campaignId: string, sessionId: string, db: AppDatabase = this.db): Promise<boolean> {
    const found = await this.repository.findById(db, sessionId);

    return found?.session.campaignId === campaignId;
  }

  /** The session running at the campaign's game table, or null. */
  running(campaignId: string, db: AppDatabase = this.db): Promise<SessionWithAsset | null> {
    return this.repository.findRunning(db, campaignId);
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireSession(db: AppDatabase, sessionId: string): Promise<SessionWithAsset> {
    const found = await this.repository.findById(db, sessionId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A session of the campaign; those of other campaigns are 404. */
  async requireCampaignSession(db: AppDatabase, path: SessionPath): Promise<SessionWithAsset> {
    const found = await this.requireSession(db, path.sessionId);

    if (found.session.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A session the viewer reads: every one for the full view, those they are invited to for players. */
  async requireReadableSession(access: ContentAccess, path: SessionPath, db: AppDatabase = this.db): Promise<SessionWithAsset> {
    const found = await this.requireCampaignSession(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND);

    return found;
  }

  /** The sessions the viewer reads (`archived`: the archived ones instead), newest start first. */
  list(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; assetId?: string | undefined },
    db: AppDatabase = this.db,
  ): Promise<SessionWithAsset[]> {
    return this.repository.list(db, {
      campaignId: input.campaignId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }),
    });
  }

  /**
   * What the views need besides the rows, by session id: the answers, and for the full view the
   * start scene and prepared content by current name.
   */
  async extrasOf(
    rows: readonly SessionWithAsset[],
    viewer: { actorId: string | null; full: boolean },
    db: AppDatabase = this.db,
  ): Promise<Map<string, SessionExtras>> {
    const answers = await this.repository.listResponses(
      db,
      rows.map(({ session }) => session.id),
    );
    const named = viewer.full
      ? await this.assets.findMany(
          rows.flatMap(({ session }) => namedIds(session)),
          db,
        )
      : new Map<string, AssetRow>();

    return new Map(
      rows.map(({ session }) => [
        session.id,
        {
          answers: answers.filter((row) => row.sessionId === session.id),
          viewerId: viewer.actorId,
          references: viewer.full ? referencesOf(namedIds(session), named) : [],
        },
      ]),
    );
  }

  /** The extras of one session for the full view, for the answers of writes. */
  async fullExtrasOf(found: SessionWithAsset, actorId: string | null, db: AppDatabase): Promise<SessionExtras> {
    return (await this.extrasOf([found], { actorId, full: true }, db)).get(found.session.id) as SessionExtras;
  }

  /** Edit routes for asset-links, for all sessions of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/sessions/${id}`]));
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** Asset and session in the transaction of the action, as a draft with the campaign's next number. */
  async createSession(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateSessionDto,
  ): Promise<SessionWithAsset> {
    await this.assertNamed(scope.tx, params.campaignId, namedChecks(input, null));
    await this.assertMembers(scope.tx, params.campaignId, input.participantIds);
    // Two sessions planned at once must not get the same number.
    await lockForKey(scope.tx, `sessions.number:${params.campaignId}`);
    const number = await this.repository.nextNumber(scope.tx, params.campaignId);

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "SESSION",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "session" }),
        summary: input.summary ?? null,
        status: "ACTIVE",
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedSession, {
      campaignId: params.campaignId,
      assetId: asset.id,
      number,
      state: "DRAFT",
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      mode: input.mode,
      place: input.place,
      announcement: input.announcement,
      agenda: input.agenda,
      startSectionAssetId: input.startSectionAssetId,
      preparedAssetIds: input.preparedAssetIds,
      participantIds: input.participantIds,
      replyBy: input.replyBy ? new Date(input.replyBy) : null,
      invitationMessage: input.invitationMessage,
      invitedAt: null,
      cancelledAt: null,
    });

    return this.requireSession(scope.tx, created.id);
  }

  /**
   * Asset fields first, then the session. Answers of accounts no longer invited go; accounts added
   * to an invited session are invited at once; a changed date, time or place is told to the
   * participants when `notice.inform` asks for it (and their answers reset with `resetResponses`).
   */
  async updateSession(
    scope: ActionScope,
    params: { found: SessionWithAsset; actorId: string; command: UpdateSessionDto },
  ): Promise<{ record: SessionWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, notice, ...fields } = params.command;
    const { session, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived sessions cannot be modified", { assetId: asset.id });
    }
    if (session.state === "CANCELLED") {
      throw new ConflictError("A called-off session isn't changed any more", { reason: "cancelled" });
    }

    if (session.state !== "PLAYED" && PLAYED_FIELDS.some((key) => fields[key] !== undefined)) {
      throw new ConflictError("Only a played session has a protocol", { reason: "notPlayed" });
    }
    await this.assertNamed(scope.tx, session.campaignId, namedChecks(fields, session));
    if (fields.attendeeIds) {
      await this.assertAttendees(scope.tx, session, fields.attendeeIds);
    }
    if (fields.participantIds) {
      const known = new Set(session.participantIds);
      await this.assertMembers(
        scope.tx,
        session.campaignId,
        fields.participantIds.filter((id) => !known.has(id)),
      );
    }

    const assetPatch = Object.fromEntries(
      Object.entries(ASSET_FIELDS)
        .filter(([key]) => fields[key as keyof typeof ASSET_FIELDS] !== undefined)
        .map(([key, column]) => [column, fields[key as keyof typeof ASSET_FIELDS]]),
    );

    if (Object.keys(assetPatch).length > 0) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId: params.actorId,
        patch: assetPatch,
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(fields)
        .filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS))
        .map(([key, value]) => [key, TIME_FIELDS.has(key) && typeof value === "string" ? new Date(value) : value]),
    );

    // Participants and times are compared with the row as it is under the lock (after the asset's,
    // the usual order): a change saved meanwhile by somebody else isn't announced a second time.
    const before = (await this.repository.lockForUpdate(scope.tx, session.id)) ?? session;

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedSession, session.id, () => ({ set, baseVersion: expectedVersion }));

      merged.push(...result.merged);
    }

    const record = await this.requireSession(scope.tx, session.id);

    await this.settleParticipants(scope, before, record, notice);

    return { record, merged };
  }

  /**
   * Sends the invitation of a draft (the version must match: it tells people). Only for a session
   * with participants that hasn't started yet.
   */
  async invite(scope: ActionScope, read: SessionWithAsset, command: InviteSessionDto, now: Date): Promise<void> {
    const found = await this.lockRead(scope.tx, read);
    const { session } = found;

    this.assertChangeableNow(found, command.expectedVersion);
    if (session.state !== "DRAFT") {
      throw new ConflictError("Only a draft is invited", { reason: "notDraft" });
    }
    if (session.participantIds.length === 0) {
      throw new ConflictError("Nobody is invited to the session", { reason: "noParticipants" });
    }
    if (session.startsAt.getTime() <= now.getTime()) {
      throw new ConflictError("The session has started already", { reason: "started" });
    }

    await scope.change(this.trackedSession, session.id, () => ({
      set: {
        state: "INVITED",
        invitedAt: now,
        ...(command.invitationMessage !== undefined ? { invitationMessage: command.invitationMessage } : {}),
      },
      baseVersion: command.expectedVersion,
    }));
    scope.emit({
      name: SESSION_INVITED_EVENT,
      campaignId: session.campaignId,
      payload: { sessionId: session.id, userIds: [...session.participantIds] },
    });
  }

  /**
   * Starts a planned session at the game table, whenever the group meets: at most one of the campaign
   * runs (409 `otherRunning`). The participants are told by a push message; the event names them.
   */
  async start(scope: ActionScope, path: SessionPath, expectedVersion: number, now: Date): Promise<SessionWithAsset> {
    const found = await this.lockRead(scope.tx, await this.requireCampaignSession(scope.tx, path));
    const { session } = found;

    if (session.state === "RUNNING") {
      throw new ConflictError("The session runs already", { reason: "running" });
    }
    if (session.state === "CANCELLED" || session.state === "PLAYED") {
      throw new ConflictError("The session is over", { reason: session.state === "PLAYED" ? "played" : "cancelled" });
    }
    this.assertChangeableNow(found, expectedVersion);
    await lockForKey(scope.tx, `sessions.running:${session.campaignId}`);
    const running = await this.repository.findRunning(scope.tx, session.campaignId);

    if (running) {
      throw new ConflictError("Another session of the campaign runs", { reason: "otherRunning", sessionId: running.session.id });
    }

    await scope.change(this.trackedSession, session.id, () => ({
      set: { state: "RUNNING", startedAt: now },
      baseVersion: expectedVersion,
    }));
    scope.emit({
      name: SESSION_STARTED_EVENT,
      campaignId: session.campaignId,
      payload: { sessionId: session.id, userIds: [...session.participantIds] },
    });

    return this.requireSession(scope.tx, session.id);
  }

  /** Takes back the start of a running session: it is planned or invited again, as it was before. */
  async withdrawStart(scope: ActionScope, path: SessionPath): Promise<SessionWithAsset> {
    const { session } = await this.lockRead(scope.tx, await this.requireCampaignSession(scope.tx, path));

    if (session.state !== "RUNNING") {
      throw new ConflictError("The session doesn't run", { reason: "notRunning" });
    }

    await scope.change(this.trackedSession, session.id, () => ({
      set: { state: session.invitedAt ? "INVITED" : "DRAFT", startedAt: null },
      baseVersion: session.version,
    }));

    return this.requireSession(scope.tx, session.id);
  }

  /** A running session can't be archived: it is closed or its start taken back first. */
  async assertNotRunning(asset: AssetRow, db: AppDatabase): Promise<void> {
    if (asset.assetType !== "SESSION") return;

    if ((await this.repository.findByAssetIds(db, [asset.id])).get(asset.id)?.session.state === "RUNNING") {
      throw new ConflictError("A running session isn't archived", { reason: "running" });
    }
  }

  /**
   * Closes a session that took place (it runs, or its start lies behind): who came, how long, what happened.
   * Nobody is told; the participants read it once `protocolShared` is set.
   */
  async close(scope: ActionScope, read: SessionWithAsset, command: CloseSessionDto, now: Date): Promise<void> {
    const found = await this.lockRead(scope.tx, read);
    const { session } = found;

    if (session.state === "CANCELLED") {
      throw new ConflictError("A called-off session isn't played", { reason: "cancelled" });
    }
    if (session.state === "PLAYED") {
      throw new ConflictError("The session is closed already", { reason: "played" });
    }
    this.assertChangeableNow(found, command.expectedVersion);
    if (session.state !== "RUNNING" && session.startsAt.getTime() > now.getTime()) {
      throw new ConflictError("The session hasn't started yet", { reason: "notStarted" });
    }
    await this.assertAttendees(scope.tx, session, command.attendeeIds);

    await scope.change(this.trackedSession, session.id, () => ({
      set: {
        state: "PLAYED",
        playedAt: now,
        playedMinutes: command.playedMinutes,
        attendeeIds: command.attendeeIds,
        recap: command.recap,
        protocol: command.protocol,
        protocolShared: command.protocolShared,
      },
      baseVersion: command.expectedVersion,
    }));
  }

  /** Calls the session off for good; the participants of an invited one are told. */
  async cancel(scope: ActionScope, read: SessionWithAsset, command: CancelSessionDto, now: Date): Promise<void> {
    const found = await this.lockRead(scope.tx, read);
    const { session } = found;

    if (session.state === "CANCELLED") {
      throw new ConflictError("The session is called off already", { reason: "cancelled" });
    }
    if (session.state === "PLAYED") {
      throw new ConflictError("A played session isn't called off", { reason: "played" });
    }
    if (session.state === "RUNNING") {
      throw new ConflictError("A running session isn't called off", { reason: "running" });
    }
    this.assertChangeableNow(found, command.expectedVersion);

    await scope.change(this.trackedSession, session.id, () => ({
      set: { state: "CANCELLED", cancelledAt: now },
      baseVersion: command.expectedVersion,
    }));

    if (session.state === "INVITED" && session.participantIds.length > 0) {
      scope.emit({
        name: SESSION_CANCELLED_EVENT,
        campaignId: session.campaignId,
        payload: { sessionId: session.id, userIds: [...session.participantIds] },
      });
    }
  }

  /**
   * The participant's own answer, until the session starts. Players who aren't invited don't read the
   * session (404); game master and editors who aren't invited may not answer (403).
   */
  async respond(
    tx: AppDatabase,
    access: ContentAccess,
    path: SessionPath,
    command: RespondSessionDto,
    now: Date,
  ): Promise<SessionResponseRow> {
    const found = await this.requireReadableSession(access, path, tx);
    const actorId = access.viewer.actorId;
    // Waits for a change of the session running meanwhile, and decides on its result.
    const session = await this.repository.lockForShare(tx, found.session.id);

    if (!session || found.asset.status === "ARCHIVED") {
      throw new NotFoundError(NOT_FOUND);
    }
    if (!session.participantIds.includes(actorId)) {
      throw new ForbiddenError("Only participants answer", { reason: "notParticipant" });
    }
    if (session.state !== "INVITED") {
      throw new ConflictError("The session takes no answers", { reason: NO_ANSWER_REASONS[session.state] });
    }
    if (session.startsAt.getTime() <= now.getTime()) {
      throw new ConflictError("The session has started already", { reason: "started" });
    }

    return this.repository.upsertResponse(tx, {
      sessionId: session.id,
      campaignId: session.campaignId,
      userId: actorId,
      response: command.response,
      respondedAt: now,
    });
  }

  /**
   * Attendees are the session's participants or other members of the campaign; those already named
   * stay allowed when they left the campaign since.
   */
  private async assertAttendees(db: AppDatabase, session: SessionWithAsset["session"], attendeeIds: readonly string[]): Promise<void> {
    const known = new Set([...session.participantIds, ...session.attendeeIds]);

    await this.assertMembers(
      db,
      session.campaignId,
      attendeeIds.filter((id) => !known.has(id)),
    );
  }

  /**
   * The session row locked until commit: a command that tells people checks its exact version and
   * decides (participants told, started or not) on the row as it is, not on a read a concurrent
   * change has passed meanwhile.
   */
  private async lockRead(tx: AppDatabase, found: SessionWithAsset): Promise<SessionWithAsset> {
    const session = await this.repository.lockForUpdate(tx, found.session.id);

    if (!session) {
      throw new NotFoundError(NOT_FOUND);
    }

    return { ...found, session };
  }

  /** Commands that tell people decide on the state they saw: the version must match exactly. */
  private assertChangeableNow({ session, asset }: SessionWithAsset, expectedVersion: number): void {
    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived sessions cannot be modified", { assetId: asset.id });
    }
    if (session.version !== expectedVersion) {
      throw new VersionConflictError("The session changed meanwhile", { currentVersion: session.version });
    }
  }

  /** Answers and letters after the participants, date or place of a session changed. */
  private async settleParticipants(
    scope: ActionScope,
    before: SessionWithAsset["session"],
    after: SessionWithAsset,
    notice: UpdateSessionDto["notice"],
  ): Promise<void> {
    const { session } = after;
    const participantsChanged = !sameIds(before.participantIds, session.participantIds);

    if (participantsChanged) {
      await this.repository.deleteResponses(scope.tx, session.id, session.participantIds);
    }
    if (session.state !== "INVITED") {
      return;
    }

    const known = new Set(before.participantIds);
    const added = session.participantIds.filter((id) => !known.has(id));
    const rescheduled = SCHEDULE_FIELDS.filter((field) =>
      field === "startsAt" || field === "endsAt"
        ? timeOf(before[field]) !== timeOf(session[field])
        : before[field] !== session[field],
    );

    if (added.length > 0) {
      scope.emit({
        name: SESSION_INVITED_EVENT,
        campaignId: session.campaignId,
        payload: { sessionId: session.id, userIds: added },
      });
    }
    if (rescheduled.length === 0 || !notice) {
      return;
    }
    if (notice.resetResponses) {
      await this.repository.deleteResponses(scope.tx, session.id);
    }
    // Those invited just now get the invitation with the new date instead.
    const told = session.participantIds.filter((id) => known.has(id));

    if (notice.inform && told.length > 0) {
      scope.emit({
        name: SESSION_RESCHEDULED_EVENT,
        campaignId: session.campaignId,
        payload: {
          sessionId: session.id,
          userIds: told,
          fields: [...rescheduled],
          previousStartsAt: before.startsAt.toISOString(),
          responsesReset: notice.resetResponses,
        },
      });
    }
  }

  /**
   * The start scene must be a scene of the campaign, prepared content the campaign's own (no other
   * session); both active when named anew.
   */
  private async assertNamed(db: AppDatabase, campaignId: string, checks: NamedCheck[]): Promise<void> {
    if (checks.length === 0) return;

    const found = await this.assets.findMany(
      checks.map((check) => check.assetId),
      db,
    );
    const issues = checks.flatMap((check) => {
      const asset = found.get(check.assetId);

      if (!asset || asset.campaignId !== campaignId || !check.allowed(asset)) {
        return [{ path: check.path, code: "REFERENCE_MISSING", message: "The content doesn't exist" }];
      }
      if (asset.status === "ARCHIVED") {
        return [{ path: check.path, code: "REFERENCE_ARCHIVED", message: "The content is archived" }];
      }
      return [];
    });

    if (issues.length > 0) {
      throw new ConflictError("The session names content it can't name", { issues });
    }
  }

  /** Accounts invited anew must be members of the campaign (409 `notMember` naming them). */
  private async assertMembers(db: AppDatabase, campaignId: string, userIds: readonly string[]): Promise<void> {
    const outsiders: string[] = [];

    for (const userId of userIds) {
      if ((await this.roleOf(campaignId, userId, db)) === null) outsiders.push(userId);
    }

    if (outsiders.length > 0) {
      throw new ConflictError("Only members of the campaign are invited", { reason: "notMember", userIds: outsiders });
    }
  }

  private async roleOf(campaignId: string, actorId: string, db: AppDatabase) {
    return campaignRoleOf(await this.campaignAccess.findCampaignRole(campaignId, actorId, db));
  }
}

/** Ids of the content a session names: its start scene and what is prepared. */
function namedIds(session: SessionWithAsset["session"]): string[] {
  return [...(session.startSectionAssetId ? [session.startSectionAssetId] : []), ...session.preparedAssetIds];
}

function referencesOf(ids: readonly string[], assets: ReadonlyMap<string, AssetRow>): SessionRefDto[] {
  return [...new Set(ids)].flatMap((id) => {
    const asset = assets.get(id);
    return asset ? [{ assetId: asset.id, assetType: asset.assetType, name: asset.title }] : [];
  });
}

/** The named content of a create or update command that must exist: only what it names anew. */
function namedChecks(
  input: { startSectionAssetId?: string | null | undefined; preparedAssetIds?: string[] | undefined },
  stored: SessionWithAsset["session"] | null,
): NamedCheck[] {
  const checks: NamedCheck[] = [];
  const kept = new Set(stored ? namedIds(stored) : []);

  if (input.startSectionAssetId && !kept.has(input.startSectionAssetId)) {
    checks.push({
      assetId: input.startSectionAssetId,
      path: ["startSectionAssetId"],
      allowed: (asset) => asset.assetType === "STORYLINE_SECTION",
    });
  }
  (input.preparedAssetIds ?? []).forEach((assetId, index) => {
    if (kept.has(assetId)) return;
    checks.push({
      assetId,
      path: ["preparedAssetIds", index],
      allowed: (asset) => !NOT_PREPARABLE.has(asset.assetType),
    });
  });

  return checks;
}
