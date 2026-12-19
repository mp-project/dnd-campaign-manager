import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  textOf,
} from "#src/modules/import-export/index";
import { CreateNoteSchema } from "#src/modules/notes/domain/dto/CreateNoteDto";
import type { NotesService } from "#src/modules/notes/service/NotesService";
import type { CreateNoteUseCase } from "#src/modules/notes/useCase/CreateNoteUseCase";
import type { UpdateNoteUseCase } from "#src/modules/notes/useCase/UpdateNoteUseCase";

/**
 * Notes of `notes.json` (the game master's and editors' ones, see the export), only as part of a
 * whole campaign: the account that imports them is their author. Links come with the links' part.
 */
export function registerNoteImport(
  importExport: ImportExportModuleDependencies,
  service: NotesService,
  useCases: { create: CreateNoteUseCase; update: UpdateNoteUseCase },
): void {
  importExport.imports.registerType({
    ...contentImportType({
      module: "notes",
      file: "notes",
      assetType: "NOTE",
      schema: CreateNoteSchema,
      toCommand: (record) => ({
        ...assetFieldsOf(record),
        content: textOf(record.content) ?? "",
        contentFormat: record.contentFormat ?? undefined,
        category: record.category ?? undefined,
        // Chosen readers are people of the other campaign: such a note stays with the game master.
        visibility: record.visibility === "SELECTED" ? "GM_ONLY" : (record.visibility ?? undefined),
        pinned: record.pinned ?? undefined,
        gmNotes: record.gmNotes ?? undefined,
        sortOrder: record.sortOrder ?? undefined,
      }),
      example: { asset: { title: "Gerüchte im Hafen", status: "ACTIVE" }, tags: [], content: "Man spricht von einem Schiff ohne Besatzung.", category: "LORE", visibility: "GM_ONLY" },
      create: useCases.create,
      find: async (db, assetId) => {
        const noteId = (await service.repository.findIdsByAssetIds(db, [assetId])).get(assetId);
        const found = noteId ? await service.repository.findById(db, noteId) : null;

        return found ?? undefined;
      },
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          noteId: found.note.id,
          command: { ...fields, expectedVersion: found.note.version, expectedAssetVersion: found.asset.version },
        }),
      rowIdsOf: (db, assetIds) => service.repository.findIdsByAssetIds(db, assetIds),
    }),
    campaignOnly: true,
    recordSchema: CreateNoteSchema.omit({ visibleTo: true, tagIds: true, relatedLinks: true }),
  });
}
