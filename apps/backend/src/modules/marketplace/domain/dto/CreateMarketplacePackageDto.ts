import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { MarketplacePackageBaseSchema } from "#src/modules/marketplace/domain/dto/BaseMarketplacePackageDto";

/**
 * Submits a version for review: a new package, or with `packageId` a new version of one of the
 * author's packages (its kind stays). A content package names the chosen content; a campaign
 * package takes the whole campaign and names none.
 */
export const CreateMarketplacePackageSchema = MarketplacePackageBaseSchema.pick({
  kind: true,
  title: true,
  summary: true,
  language: true,
  label: true,
  assetIds: true,
})
  .extend({
    packageId: uuidDto.optional(),
    description: MarketplacePackageBaseSchema.shape.description.default(""),
    tags: MarketplacePackageBaseSchema.shape.tags.default([]),
    changelog: MarketplacePackageBaseSchema.shape.changelog.optional(),
    assetIds: MarketplacePackageBaseSchema.shape.assetIds.default([]),
  })
  .superRefine((value, context) => {
    if (value.kind === "CONTENT" && value.assetIds.length === 0) {
      context.addIssue({ code: "custom", path: ["assetIds"], message: "A content package names its content" });
    }
    if (value.kind === "CAMPAIGN" && value.assetIds.length > 0) {
      context.addIssue({ code: "custom", path: ["assetIds"], message: "A campaign package takes the whole campaign" });
    }
  });

/** What a content package of this content would hold, before submitting it. */
export const MarketplaceSelectionSchema = z.strictObject({
  assetIds: MarketplacePackageBaseSchema.shape.assetIds.min(1),
});

export type CreateMarketplacePackageDto = z.infer<typeof CreateMarketplacePackageSchema>;
export type MarketplaceSelectionDto = z.infer<typeof MarketplaceSelectionSchema>;
