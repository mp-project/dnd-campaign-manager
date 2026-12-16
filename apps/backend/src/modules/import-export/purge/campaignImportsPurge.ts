import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaignImports } from "#src/modules/import-export/domain/entities/CampaignImportsTable";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/**
 * Deletes the campaign's imports for good (see `CampaignPurge`): rows inside the transaction, their
 * files (or open uploads) once it committed. Origins of imported content go with the content.
 */
export function campaignImportsPurge(service: CampaignImportsService) {
  return async (tx: AppDatabase, campaignId: string): Promise<() => Promise<void>> => {
    const rows = await tx
      .delete(campaignImports)
      .where(eq(campaignImports.campaignId, campaignId))
      .returning({
        storageKey: campaignImports.storageKey,
        storageUploadId: campaignImports.storageUploadId,
        packageVersionId: campaignImports.packageVersionId,
      });

    return async () => {
      for (const row of rows) await service.removeFile({ ...row, campaignId });
    };
  };
}
