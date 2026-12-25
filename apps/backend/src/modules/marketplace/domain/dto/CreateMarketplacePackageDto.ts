import { z } from "zod";

import { OwnContentLicenseSchema } from "#core/content/license";
import { uuidDto } from "#core/http/dto";
import { MarketplacePackageBaseSchema } from "#src/modules/marketplace/domain/dto/BaseMarketplacePackageDto";

/**
 * Submits a version: for review (`PUBLIC`, the default) or into the author's library (`PRIVATE`,
 * no review). A new package, or with `packageId` a new version of one of the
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
    /** For a new package; a new version keeps its package's (409 `visibilityChanged` when another is sent). */
    visibility: MarketplacePackageBaseSchema.shape.visibility.optional(),
    description: MarketplacePackageBaseSchema.shape.description.default(""),
    tags: MarketplacePackageBaseSchema.shape.tags.default([]),
    changelog: MarketplacePackageBaseSchema.shape.changelog.optional(),
    /** Left out, a new version keeps the translations of the version before. */
    translations: MarketplacePackageBaseSchema.shape.translations.optional(),
    assetIds: MarketplacePackageBaseSchema.shape.assetIds.default([]),
    /**
     * The author's licence for everything in it that states none of its own. A public package needs
     * one (409 `licenseRequired`); left out, a new version keeps the one of the version before.
     */
    license: OwnContentLicenseSchema.optional(),
    /**
     * The submitter confirms holding the rights to everything in the version and that it breaks
     * neither the law nor the terms of use; a public version needs it (409 `rightsUnconfirmed`).
     */
    rightsConfirmed: z.literal(true).optional(),
    /**
     * A picture of the campaign as the cover (its display variant is copied, so it must be ready;
     * 409 `coverUnavailable`); null for none. Left out, a new version keeps the cover of the one
     * before.
     */
    coverMediaId: uuidDto.nullable().optional(),
    /**
     * Content whose pictures come first on the package's page, in this order; the pictures of the
     * rest follow by kind and name. Content without a ready cover is passed over.
     */
    pictureAssetIds: z.array(uuidDto).max(60).optional(),
  })
  .superRefine((value, context) => {
    if (value.kind === "CONTENT" && value.assetIds.length === 0) {
      context.addIssue({ code: "custom", path: ["assetIds"], message: "A content package names its content" });
    }
    if (value.translations?.[value.language]) {
      context.addIssue({ code: "custom", path: ["translations", value.language], message: "A translation is in another language than the package's own" });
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
