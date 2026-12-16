import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { SYSTEM_USER_ID } from "#core/db/schemaHelpers";
import { assets } from "#src/modules/assets/index";
import {
  campaignRows,
  type ExportContext,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { notes } from "#src/modules/notes/domain/entities/NotesTable";

/**
 * Notes that stay out: those of players (and of people no longer in the campaign; the system counts as the game master), and every
 * private note, the exporting actor's own included: an export is a campaign object every game master and editor can download, and a
 * private note is read by its author alone.
 */
async function hiddenNotes(context: Omit<ExportContext, "hiddenAssetIds"> & { campaignId: string }, access: CampaignAccessPort): Promise<string[]> {
  const authors = new Map(
    (await campaignRows(context.db, assets, context.campaignId)).map((row) => [row.id as string, row.createdBy as string | null]),
  );
  const roles = new Map<string, boolean>();
  const writesForTheTable = async (userId: string | null): Promise<boolean> => {
    // Written by the system (no person): kept like the game master's own.
    if (!userId || userId === SYSTEM_USER_ID) return true;
    if (!roles.has(userId)) {
      const facts = await access.findCampaignRole(context.campaignId, userId, context.db);

      roles.set(userId, facts?.role === "EDITOR");
    }
    return roles.get(userId) ?? false;
  };
  const hidden: string[] = [];

  for (const note of await campaignRows(context.db, notes, context.campaignId)) {
    const assetId = note.assetId as string;
    const author = authors.get(assetId) ?? null;

    if (note.visibility === "PRIVATE" || !(await writesForTheTable(author))) hidden.push(assetId);
  }
  return hidden;
}

/**
 * The notes of the game master and editors. Readers chosen by name don't come along, so such a
 * note becomes one for the game master; private notes never come along.
 */
export function registerNoteExports(importExport: ImportExportModuleDependencies, access: CampaignAccessPort): void {
  importExport.exports.registerHiddenAssets({ module: "notes", of: (context) => hiddenNotes(context, access) });
  importExport.exports.registerFile(
    tableFile("notes", "notes", notes, {
      content: true,
      map: (row) => (row.visibility === "SELECTED" ? { ...row, visibility: "GM_ONLY", visibleTo: [] } : row),
    }),
  );
}
