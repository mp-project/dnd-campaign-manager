import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { NoteBaseSchema } from "#src/modules/notes/domain/dto/BaseNoteDto";
import { notes } from "#src/modules/notes/domain/entities/NotesTable";
import type { NoteRow } from "#src/modules/notes/domain/repository/NotesRepository";

export const NOTE_ENTITY_TYPE = "note";

export const NOTE_ACTIONS = actionNames(ACTION_EVENTS.note);

/** Actions that also change the asset; GMs may undo them there as well. */
export const NOTE_ASSET_ACTIONS: readonly string[] = [
  NOTE_ACTIONS.update,
  NOTE_ACTIONS.delete,
  NOTE_ACTIONS.restore,
];

type TrackedNoteDeps = {
  resolveRole(
    campaignId: string,
    actorId: string,
    db: AppDatabase,
  ): Promise<CampaignRole | null>;
  /** The only account that reads the note's history (`NotesService.historyOwnerOf`). */
  historyOwner(row: NoteRow, db: AppDatabase): Promise<string | null>;
  /** Undoing and restoring must not change notes of archived assets either. */
  assertAssetChangeable(assetId: string, db: AppDatabase): Promise<void>;
};

/**
 * History rules of the note text: notes of GMs and editors follow the usual rights (they and the
 * author read it), a player's note and a private note only its author. In
 * the history of the asset the note appears as a child (`includeChildren`); name, summary, status
 * and tags are fields of the asset and follow its rights.
 */
export function createTrackedNote(deps: TrackedNoteDeps) {
  return defineTrackedEntity({
    type: NOTE_ENTITY_TYPE,
    table: notes,
    baseSchema: NoteBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    // The same text means something else in another format.
    groups: [["contentFormat", "content"]],
    access: campaignHistoryAccess<NoteRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
      // Players read and undo the history of their own notes, and only they: the game master sees
      // what a player shared, not how it came about. A private note's history is only its author's.
      ownedByPlayer: (row, actorId) => row.createdBy === actorId,
      hiddenFromPlayers: ["gmNotes"],
      privateTo: (row, db) => deps.historyOwner(row, db),
    }),
    fields: {
      category: field.value(),
      // Who reads the note: rights, so never undone or restored by the history.
      visibility: field.value({ revertible: false }),
      visibleTo: field.value({ revertible: false }),
      pinned: field.value(),
      contentFormat: field.value(),
      // Long texts, so fewer versions are kept.
      content: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      sortOrder: field.position(),
      // Who alone reads the history: set by the service when written, never undone.
      historyOwnerId: field.ignore(),
      // Set once when the note is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertAssetChangeable(next.assetId, db);
    },
  });
}

export type TrackedNote = ReturnType<typeof createTrackedNote>;
