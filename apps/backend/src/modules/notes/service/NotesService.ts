import type { SQL } from "drizzle-orm";

import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort, CampaignRoleFacts } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { AssetLinksService } from "#src/modules/asset-links/index";
import {
  assetContentWriter,
  type AssetsService,
  type ContentAccess,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { TagsService } from "#src/modules/tags/index";
import type { NoteVisibility } from "#src/modules/notes/domain/dto/BaseNoteDto";
import { type ResponseNoteFullDto, toNoteFullResponse } from "#src/modules/notes/domain/dto/ResponseNoteDto";
import type { CreateNoteDto } from "#src/modules/notes/domain/dto/CreateNoteDto";
import type { UpdateNoteDto } from "#src/modules/notes/domain/dto/UpdateNoteDto";
import type {
  NoteRecord,
  NoteRow,
  NotesRepository,
  NoteWithAsset,
} from "#src/modules/notes/domain/repository/NotesRepository";
import { createTrackedNote, type TrackedNote } from "#src/modules/notes/history/TrackedNote";

/** The player rights the notes follow; provided by campaign-settings. */
type NotePlayerRightsPort = {
  playerRights(campaignId: string, db: AppDatabase): Promise<{ shareNotes: boolean }>;
};

type NotePath = { campaignId: string; noteId: string };

type MemberRole = CampaignRoleFacts | null;

/** The types of notes for the shared write use cases; notes only exist in a campaign. */
export type NoteContent = {
  path: NotePath;
  found: NoteWithAsset;
  record: NoteRecord;
  create: CreateNoteDto;
  update: UpdateNoteDto;
};

/** The path of a loaded note, to load it again. */
const pathOf = (found: NoteWithAsset): NotePath => ({ campaignId: found.note.campaignId, noteId: found.note.id });

const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/**
 * Notes, handouts, lore, clues and journal entries of a campaign. Each note is an asset of type
 * `NOTE` (authored content): the asset holds name, summary, status, tags and its author
 * (`createdBy`), the note row the text and who reads it (`visibility`, `visibleTo`). Every member
 * writes notes; the author and, unless the note is private, game master and editors change it.
 * Players read their own notes in full and the ones opened to them in the player view.
 */
export class NotesService {
  public readonly trackedNote: TrackedNote;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<NoteContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: NotesRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly tags: PublicService<TagsService>,
    private readonly links: PublicService<AssetLinksService>,
    private readonly campaignAccess: CampaignAccessPort,
    private readonly rights: NotePlayerRightsPort,
  ) {
    this.trackedNote = createTrackedNote({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      historyOwner: (row, tx) => this.historyOwnerOf(row, tx),
      assertAssetChangeable: async (assetId, tx) => {
        const asset = await assets.requireAsset(tx, assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived notes cannot be modified", { assetId });
        }
      },
    });
    this.writer = {
      ...assetContentWriter<NoteContent>(assets, {
        requireForWrite: (db, path) => this.requireNote(db, path),
        create: (scope, owner, command) => this.createNote(scope, owner, command),
        update: (scope, change) => this.updateNote(scope, change),
        reload: async (db, found) => this.loadRecord(db, await this.requireNote(db, pathOf(found))),
      }),
      // Every member writes notes; which note is checked once it is loaded.
      assertCanWrite: (context, campaignId, db) =>
        assets.assertCanWriteAuthored(context, "EDIT", { campaignId: campaignId as string }, db, "Note not found"),
      assertMayChange: async (context, found, action, db) => {
        await assets.assertCanWriteAuthored(
          context,
          action,
          { campaignId: found.note.campaignId, asset: found.asset },
          db,
          "Note not found",
        );
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Who reads a note (the kernel asks through the content type's `privacy`)
  // ---------------------------------------------------------------------------

  /** Notes a player reads: own ones and those shared with everybody or with them. */
  readableAssetIds(input: { campaignId: string; viewerId: string }): SQL {
    return this.repository.readableAssetIdsQuery(input.campaignId, input.viewerId);
  }

  /** Notes private to somebody else: nobody but their author knows them, game master included. */
  hiddenAssetIds(input: { campaignId: string; viewerId: string }): SQL {
    return this.repository.privateAssetIdsOfOthersQuery(input.campaignId, input.viewerId);
  }

  /**
   * Who reads the history of a note alone: the owner fixed when it was written (`historyOwnerId`: a
   * player author, or the author once it was private), else its author while it is private, and a
   * player author (rows written before the column); null for notes of game master and editors,
   * whose history follows the usual rights.
   */
  async historyOwnerOf(
    note: { campaignId: string; createdBy: string | null; visibility: NoteVisibility; historyOwnerId?: string | null },
    db: AppDatabase,
  ): Promise<string | null> {
    if (note.historyOwnerId) return note.historyOwnerId;
    if (!note.createdBy) return null;
    if (note.visibility === "PRIVATE") return note.createdBy;
    const author = await this.campaignAccess.findCampaignRole(note.campaignId, note.createdBy, db);
    return isPlayerRole(author) ? note.createdBy : null;
  }

  async historyOwnerOfAsset(asset: { id: string; createdBy: string | null }, db: AppDatabase): Promise<string | null> {
    const found = await this.repository.findByAssetId(db, asset.id);

    return found ? this.historyOwnerOf({ ...found.note, createdBy: asset.createdBy }, db) : null;
  }

  async privateOwnerOf(asset: { id: string; createdBy: string | null }, db: AppDatabase): Promise<string | null> {
    const found = await this.repository.findByAssetId(db, asset.id);

    return found?.note.visibility === "PRIVATE" ? asset.createdBy : null;
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireNote(db: AppDatabase, path: NotePath): Promise<NoteWithAsset> {
    const found = await this.repository.findById(db, path.noteId);

    if (!found || found.note.campaignId !== path.campaignId) {
      throw new NotFoundError("Note not found");
    }

    return found;
  }

  async loadRecord(db: AppDatabase, found: NoteWithAsset): Promise<NoteRecord> {
    return { ...found, tagIds: await this.tags.listIdsForAsset(db, found.asset.id) };
  }

  async loadRecords(db: AppDatabase, items: readonly NoteWithAsset[]): Promise<NoteRecord[]> {
    const tagIds = await this.tags.listIdsForAssets(
      db,
      items.map(({ asset }) => asset.id),
    );

    return items.map((item) => ({ ...item, tagIds: tagIds.get(item.asset.id) ?? [] }));
  }

  /**
   * A note of the campaign the viewer may read: the full view every note that isn't private to
   * somebody else, players their own and the active notes opened to them. Everything else is
   * reported as missing, so ids don't leak.
   */
  async requireReadableNote(access: ContentAccess, path: NotePath): Promise<NoteWithAsset> {
    const found = await this.requireNote(this.db, path);

    await access.require("MANAGE", found.asset, "Note not found");

    return found;
  }

  /** Edit routes for asset-links, for all notes of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const noteIds = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map(
      [...noteIds].map(([assetId, noteId]) => [
        assetId,
        `${editRoutePrefix(input.campaignId)}/notes/${noteId}`,
      ]),
    );
  }

  /**
   * Whether the actor reads GM notes: administrators, game master and editors. Players get their
   * own notes without them, also in the answers of their writes.
   */
  async seesGmNotes(context: RequestContext, campaignId: string, db: AppDatabase): Promise<boolean> {
    if (isSysAdminRole(context.systemRole)) return true;
    const member = context.actorId ? await this.campaignAccess.findCampaignRole(campaignId, context.actorId, db) : null;
    return member !== null && member.role !== null && !isPlayerRole(member);
  }

  /** The full view of a written note for the actor (`gmNotes` only for those who read them). */
  async toWriteResponse(record: NoteRecord, context: RequestContext, db: AppDatabase): Promise<ResponseNoteFullDto> {
    const full = toNoteFullResponse(record);
    return (await this.seesGmNotes(context, record.note.campaignId, db)) ? full : { ...full, gmNotes: null };
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** Asset, note, tags and links in the transaction of the action; any failure undoes all of it. */
  async createNote(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateNoteDto,
  ): Promise<NoteRecord> {
    const member = await this.campaignAccess.findCampaignRole(params.campaignId, params.actorId, scope.tx);
    const isPlayer = isPlayerRole(member);
    // Players start private, game master and editors for their own eyes.
    const visibility: NoteVisibility = input.visibility ?? (isPlayer ? "PRIVATE" : "GM_ONLY");
    const visibleTo = await this.checkAudience(scope.tx, {
      campaignId: params.campaignId,
      authorId: params.actorId,
      isPlayer,
      visibility,
      visibleTo: input.visibleTo ?? [],
    });

    if (isPlayer && input.gmNotes != null) {
      throw new ForbiddenError("Only the game master and editors write GM notes", { reason: "gmNotes" });
    }

    // Links check the target against the campaign, not against what the player reads; players link
    // once the link picker checks that (plan 2.10, step 3).
    if (isPlayer && input.relatedLinks?.length) {
      throw new ForbiddenError("Players don't link notes yet", { reason: "links" });
    }

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "NOTE",
        title: input.name,
        // Names may repeat, and notes are found by id.
        slug: slugify(input.name, { unique: true, fallback: "note" }),
        summary: input.summary ?? null,
        status: input.status,
        rulesetPolicy: "NEUTRAL",
      },
    );
    const note = await this.withConstraintErrors(() =>
      scope.create(this.trackedNote, {
        campaignId: params.campaignId,
        assetId: asset.id,
        category: input.category,
        visibility,
        visibleTo,
        pinned: input.pinned ?? false,
        contentFormat: input.contentFormat,
        content: input.content,
        gmNotes: input.gmNotes ?? null,
        sortOrder: input.sortOrder ?? 0,
        historyOwnerId: isPlayer || visibility === "PRIVATE" ? params.actorId : null,
      }),
    );

    if (input.tagIds?.length) {
      await this.tags.replaceAssignments(scope, {
        campaignId: params.campaignId,
        assetId: asset.id,
        tagIds: input.tagIds,
      });
    }

    for (const link of input.relatedLinks ?? []) {
      await this.links.createLink(
        scope,
        { actorId: params.actorId, campaignId: params.campaignId, sourceAssetId: asset.id },
        link,
      );
    }

    return this.loadRecord(scope.tx, await this.requireNote(scope.tx, { ...params, noteId: note.id }));
  }

  /**
   * Tags first, because assigning locks the tags before the asset, like deleting a tag does. Then
   * the asset fields and last the note. `merged` names the fields of all of them that kept a newer
   * value from somebody else.
   */
  async updateNote(
    scope: ActionScope,
    params: { found: NoteWithAsset; actorId: string; command: UpdateNoteDto },
  ): Promise<{ record: NoteRecord; merged: string[] }> {
    const {
      expectedVersion,
      expectedAssetVersion,
      name,
      summary,
      status,
      tagIds,
      ...noteFields
    } = params.command;
    const { note, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived notes cannot be modified", { assetId: asset.id });
    }

    const member = await this.campaignAccess.findCampaignRole(note.campaignId, params.actorId, scope.tx);
    const isPlayer = isPlayerRole(member);

    if (isPlayer && noteFields.gmNotes !== undefined) {
      throw new ForbiddenError("Only the game master and editors write GM notes", { reason: "gmNotes" });
    }

    const sameAudience =
      (noteFields.visibility === undefined || noteFields.visibility === note.visibility) &&
      (noteFields.visibleTo === undefined ||
        (noteFields.visibleTo.length === note.visibleTo.length &&
          noteFields.visibleTo.every((id) => note.visibleTo.includes(id))));

    if (sameAudience) {
      // Forms that send the whole note change nothing here, also for game master and editors.
      delete noteFields.visibility;
      delete noteFields.visibleTo;
    } else {
      if (asset.createdBy !== params.actorId) {
        throw new ForbiddenError("Only the author decides who reads a note", { reason: "notAuthor" });
      }

      const visibility = noteFields.visibility ?? note.visibility;
      noteFields.visibleTo = await this.checkAudience(scope.tx, {
        campaignId: note.campaignId,
        authorId: params.actorId,
        isPlayer,
        visibility,
        visibleTo: noteFields.visibleTo ?? (visibility === "SELECTED" ? note.visibleTo : []),
        current: note,
      });
    }

    if (tagIds !== undefined) {
      const result = await this.tags.replaceAssignments(scope, {
        campaignId: note.campaignId,
        assetId: asset.id,
        tagIds,
        expectedVersion: expectedAssetVersion,
      });

      merged.push(...result.merged);
    }

    if (name !== undefined || summary !== undefined || status !== undefined) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId: params.actorId,
        patch: {
          ...(name !== undefined ? { title: name } : {}),
          ...(summary !== undefined ? { summary } : {}),
          ...(status !== undefined ? { status } : {}),
        },
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(noteFields).filter(([, value]) => value !== undefined),
    );

    // Made private: from now on its history is the author's alone, whatever becomes of their role.
    if (noteFields.visibility === "PRIVATE" && !note.historyOwnerId) {
      set.historyOwnerId = asset.createdBy;
    }

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedNote, note.id, () => ({
        set,
        baseVersion: expectedVersion,
      }));

      merged.push(...result.merged);
    }

    const reloaded = await this.requireNote(scope.tx, pathOf(params.found));
    const record = await this.loadRecord(scope.tx, reloaded);

    return { record, merged };
  }

  /**
   * Checks who a note is opened to and returns `visibleTo` as stored: players of `SELECTED` notes
   * must be members of the campaign (not the author), and players only open notes to others while
   * the game master allows it (`shareNotes`). A note that already was shared keeps its audience
   * when the right is taken away; only widening it is refused.
   */
  private async checkAudience(
    db: AppDatabase,
    input: {
      campaignId: string;
      authorId: string;
      isPlayer: boolean;
      visibility: NoteVisibility;
      visibleTo: readonly string[];
      current?: NoteRow;
    },
  ): Promise<string[]> {
    if (input.visibility !== "SELECTED") {
      if (input.visibleTo.length > 0) {
        throw new ValidationError("Only notes for selected players name players", { field: "visibleTo" });
      }

      await this.assertMayShare(db, input);

      return [];
    }

    if (input.visibleTo.length === 0) {
      throw new ValidationError("Name at least one player", { field: "visibleTo" });
    }

    const unknown: string[] = [];

    for (const userId of input.visibleTo) {
      const member =
        userId === input.authorId ? null : await this.campaignAccess.findCampaignRole(input.campaignId, userId, db);

      // The campaign answers for non-members too, without a role.
      if (!member || (member.role === null && !member.isOwner)) unknown.push(userId);
    }

    if (unknown.length > 0) {
      throw new ValidationError("Only members of the campaign can read a note", { field: "visibleTo", userIds: unknown });
    }

    await this.assertMayShare(db, input);

    return [...input.visibleTo];
  }

  /** Players open notes to others only while the game master allows it. */
  private async assertMayShare(
    db: AppDatabase,
    input: { campaignId: string; isPlayer: boolean; visibility: NoteVisibility; visibleTo: readonly string[]; current?: NoteRow },
  ): Promise<void> {
    if (!input.isPlayer || input.visibility === "PRIVATE" || input.visibility === "GM_ONLY") {
      return;
    }

    const current = input.current;
    const narrowing =
      current !== undefined &&
      (current.visibility === "ALL" ||
        (current.visibility === "SELECTED" &&
          input.visibility === "SELECTED" &&
          input.visibleTo.every((id) => current.visibleTo.includes(id))));

    if (narrowing) {
      return;
    }

    const { shareNotes } = await this.rights.playerRights(input.campaignId, db);

    if (!shareNotes) {
      throw new ForbiddenError("The game master doesn't let players share notes", { reason: "shareNotesDisabled" });
    }
  }

  private async withConstraintErrors<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const code = findPgErrorCode(error);

      if (code === "23505") {
        throw new ConflictError("The asset already has a note");
      }

      if (code === "23503") {
        throw new NotFoundError("Referenced campaign or asset not found");
      }

      if (code === "23514") {
        throw new ConflictError("The note violates a database constraint");
      }

      throw error;
    }
  }
}

/** Members with the player role (administrators without membership and editors are no players). */
function isPlayerRole(member: MemberRole): boolean {
  return member !== null && member.role === "PLAYER" && !member.isOwner;
}
