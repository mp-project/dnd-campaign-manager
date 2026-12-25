import { z } from "zod";

import { OwnContentLicenseSchema } from "#core/content/license";
import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  PACKAGE_KINDS,
  PACKAGE_REPORT_REASONS,
  PACKAGE_VERSION_STATUSES,
  PACKAGE_VISIBILITIES,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";

/** The languages a package can be written in (the app's languages). */
export const PACKAGE_LANGUAGES = ["de", "en"] as const;

/** Most pieces of content one content package may name (what they name comes along on top). */
const MAX_PACKAGE_ASSETS = 500;

const title = z.string().trim().min(1).max(120);
const summary = z.string().trim().min(1).max(200);
const description = z.string().max(20000);

/** Title, summary and description of a package in a further language. */
const PackageTranslationSchema = z.strictObject({ title, summary, description: description.default("") });

/**
 * A package of the marketplace as its author describes it: the listing others browse, the version
 * it is (`label`, `changelog`) and, for a content package, the content chosen.
 */
export const MarketplacePackageBaseSchema = z.strictObject({
  id: uuidDto,
  kind: z.enum(PACKAGE_KINDS),
  visibility: z.enum(PACKAGE_VISIBILITIES),
  title,
  summary,
  /** Markdown with the package's page text. */
  description,
  /** The language title, summary and description are written in. */
  language: z.enum(PACKAGE_LANGUAGES),
  /** The same texts in further languages; the package is found under each of them. */
  translations: z.partialRecord(z.enum(PACKAGE_LANGUAGES), PackageTranslationSchema),
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
  label: z.string().trim().min(1).max(20),
  changelog: z.string().trim().max(4000).nullable(),
  assetIds: z.array(uuidDto).max(MAX_PACKAGE_ASSETS),
  license: OwnContentLicenseSchema.nullable(),
  status: z.enum(PACKAGE_VERSION_STATUSES),
  reason: z.enum(PACKAGE_REPORT_REASONS),
  editionYear: z.number().int().nullable(),
  adoptionCount: z.number().int().min(0),
  createdAt: isoDateTimeDto,
});
