import { eq } from "drizzle-orm";

import type { AccountErasureAfterCommit } from "#core/account/accountErasure";
import type { AppDatabase } from "#core/db/pool";
import {
  marketplaceAdoptions,
  marketplacePackageVersions,
  marketplaceReports,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/**
 * Deletes a deleted account's packages (campaigns that took one over keep their copies) and its
 * adoptions; its reports stay for their retention without the name, and versions it handed in for
 * an official workbench lose it too.
 */
export function accountMarketplaceErasure(service: MarketplaceService) {
  return async (tx: AppDatabase, accountId: string): Promise<AccountErasureAfterCommit> => {
    const removeFiles = await service.deleteAllOfAuthor(tx, accountId);

    await tx.update(marketplaceReports).set({ reporterId: null }).where(eq(marketplaceReports.reporterId, accountId));
    await tx.delete(marketplaceAdoptions).where(eq(marketplaceAdoptions.userId, accountId));
    await tx
      .update(marketplacePackageVersions)
      .set({ submittedBy: null })
      .where(eq(marketplacePackageVersions.submittedBy, accountId));

    return removeFiles;
  };
}
