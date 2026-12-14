import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { reportErrorInContext } from "#core/log/reportError";
import type { StoragePort } from "#core/storage/index";
import { campaignExports } from "#src/modules/import-export/domain/entities/CampaignExportsTable";

/**
 * Deletes the campaign's exports for good (see `CampaignPurge`): rows inside the transaction, their
 * files once it committed. An export still being built notices its row is gone and deletes its file.
 */
export function campaignExportsPurge(storage: StoragePort) {
  return async (tx: AppDatabase, campaignId: string): Promise<() => Promise<void>> => {
    const rows = await tx
      .delete(campaignExports)
      .where(eq(campaignExports.campaignId, campaignId))
      .returning({ storageKey: campaignExports.storageKey });
    const keys = rows.flatMap((row) => (row.storageKey ? [row.storageKey] : []));

    return async () => {
      for (const key of keys) {
        try {
          await storage.delete(key);
        } catch (error) {
          // The campaign is gone; a file left behind costs space only and is named in the report.
          reportErrorInContext(error, "Could not delete the file of a deleted campaign's export", {
            task: "campaign.purge",
            campaignId,
          });
        }
      }
    };
  };
}
