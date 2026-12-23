import { and, eq, isNull } from "drizzle-orm";

import type { AccountErasureAfterCommit } from "#core/account/accountErasure";
import type { AppDatabase } from "#core/db/pool";
import { campaignImports } from "#src/modules/import-export/domain/entities/CampaignImportsTable";
import type { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";

/**
 * Deletes a deleted account's uploads waiting for a campaign (an export to build a campaign from):
 * rows inside the erasure, files once it committed. Imports and exports of other campaigns stay
 * with them.
 */
export function accountImportsErasure(service: CampaignImportsService) {
  return async (tx: AppDatabase, accountId: string): Promise<AccountErasureAfterCommit> => {
    const rows = await tx
      .delete(campaignImports)
      .where(and(eq(campaignImports.requestedBy, accountId), isNull(campaignImports.campaignId)))
      .returning({
        storageKey: campaignImports.storageKey,
        storageUploadId: campaignImports.storageUploadId,
        packageVersionId: campaignImports.packageVersionId,
        officialReleaseId: campaignImports.officialReleaseId,
      });

    return async () => {
      for (const row of rows) await service.removeFile({ ...row, campaignId: null });
    };
  };
}
