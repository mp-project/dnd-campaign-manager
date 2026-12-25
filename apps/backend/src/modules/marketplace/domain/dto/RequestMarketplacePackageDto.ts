import { z } from "zod";

import { booleanQueryDto, enumListQueryDto, paginationDto, uuidDto, valueListQueryDto } from "#core/http/dto";
import { MarketplacePackageBaseSchema, PACKAGE_LANGUAGES } from "#src/modules/marketplace/domain/dto/BaseMarketplacePackageDto";
import { PACKAGE_KINDS } from "#src/modules/marketplace/domain/entities/MarketplaceTables";

const MARKETPLACE_SORTS = ["popular", "updated", "name"] as const;

export const RequestMarketplacePackageParamsSchema = z.strictObject({ packageId: uuidDto });

/** A signed cover link's token (`MarketplaceService.coverLinks`). */
export const RequestMarketplaceCoverParamsSchema = z.strictObject({ token: z.string().min(1).max(100) });

export const RequestMarketplaceCampaignParamsSchema = z.strictObject({ campaignId: uuidDto });

/** Browsing: words of title, summary or tags, kind, language, edition, tags; most adopted first by default. */
export const RequestMarketplacePackageListQuerySchema = paginationDto.extend({
  q: z.string().trim().max(100).optional(),
  kind: enumListQueryDto(z.enum(PACKAGE_KINDS)).optional(),
  /** Packages written in any of these languages or translated into one. */
  language: enumListQueryDto(z.enum(PACKAGE_LANGUAGES)).optional(),
  /** Packages of any of these edition years (neutral packages, without one, match every year). */
  editionYear: valueListQueryDto(z.coerce.number().int().min(1970).max(2200), 10).optional(),
  tag: MarketplacePackageBaseSchema.shape.tags.element.optional(),
  /** Only packages marked as official. */
  official: booleanQueryDto.optional(),
  /** Only official content packages new campaigns may take along. */
  offered: booleanQueryDto.optional(),
  sort: z.enum(MARKETPLACE_SORTS).default("popular"),
});

export type RequestMarketplacePackageListQueryDto = z.infer<typeof RequestMarketplacePackageListQuerySchema>;
export type MarketplaceSort = (typeof MARKETPLACE_SORTS)[number];
