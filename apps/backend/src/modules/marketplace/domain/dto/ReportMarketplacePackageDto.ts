import { z } from "zod";

import { MarketplacePackageBaseSchema } from "#src/modules/marketplace/domain/dto/BaseMarketplacePackageDto";

/** A report of a package: why, and in the reporter's words (once per account and package). */
export const ReportMarketplacePackageSchema = z.strictObject({
  reason: MarketplacePackageBaseSchema.shape.reason,
  text: z.string().trim().max(1000).optional(),
});

export type ReportMarketplacePackageDto = z.infer<typeof ReportMarketplacePackageSchema>;
