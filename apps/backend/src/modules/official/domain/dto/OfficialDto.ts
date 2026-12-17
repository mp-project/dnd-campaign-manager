import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";

/** A ruleset's official workbench: the campaign its official content is kept in. */
export const OfficialWorkbenchSchema = z.strictObject({
  campaignId: uuidDto,
  slug: z.string(),
  name: z.string(),
});

const OfficialRulesetSchema = z.strictObject({
  id: uuidDto,
  code: z.string(),
  name: z.string(),
  editionYear: z.number().int(),
  status: z.enum(["ACTIVE", "ARCHIVED"]),
  description: z.string().nullable(),
  attribution: z.string().nullable(),
  licenseCode: z.string(),
  /** For changes (`expectedVersion`). */
  version: z.number().int(),
  /** What names it: a ruleset in use can't be deleted. */
  usage: z.strictObject({ campaigns: z.number().int().min(0), content: z.number().int().min(0) }),
  workbench: OfficialWorkbenchSchema.nullable(),
  /** The newest ready official version, which new campaigns take. */
  latestRelease: z.strictObject({ id: uuidDto, label: z.string(), readyAt: isoDateTimeDto.nullable() }).nullable(),
});

export const ResponseOfficialRulesetsSchema = z.strictObject({ data: z.array(OfficialRulesetSchema) });

export const SetUpWorkbenchSchema = z.strictObject({ rulesetId: uuidDto });

/** An official campaign: an adventure the administrators keep and publish as an official campaign package. */
export const OfficialCampaignSchema = z.strictObject({
  id: uuidDto,
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  ruleset: z.strictObject({ id: uuidDto, name: z.string(), editionYear: z.number().int() }),
  archivedAt: isoDateTimeDto.nullable(),
  createdAt: isoDateTimeDto,
  updatedAt: isoDateTimeDto,
});

export const ResponseOfficialCampaignsSchema = z.strictObject({ data: z.array(OfficialCampaignSchema) });

export const CreateOfficialCampaignSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).nullable().default(null),
  rulesetId: uuidDto,
  /** Start with the ruleset's official rule content and monsters, as a new campaign would. */
  officialContent: z.boolean().default(true),
});

/** The official library: edition-free official content (story content; rule content naming its rulesets). */
const OfficialLibrarySchema = z.strictObject({ id: uuidDto, slug: z.string(), rulesetId: uuidDto });

/** `library` null until it is set up. */
export const ResponseOfficialLibrarySchema = z.strictObject({ library: OfficialLibrarySchema.nullable() });

export type OfficialLibraryDto = z.infer<typeof OfficialLibrarySchema>;

export const RequestOfficialPackageParamsSchema = z.strictObject({ packageId: uuidDto });

/** Whether new campaigns may take an official content package along. */
export const SetPackageOfferedSchema = z.strictObject({ offered: z.boolean() });

export type OfficialCampaignDto = z.infer<typeof OfficialCampaignSchema>;
export type CreateOfficialCampaignDto = z.infer<typeof CreateOfficialCampaignSchema>;

export type OfficialRulesetDto = z.infer<typeof OfficialRulesetSchema>;
export type OfficialWorkbenchDto = z.infer<typeof OfficialWorkbenchSchema>;
export type SetUpWorkbenchDto = z.infer<typeof SetUpWorkbenchSchema>;

export const RequestOfficialRulesetParamsSchema = z.strictObject({ rulesetId: uuidDto });
export const RequestOfficialReleaseParamsSchema = z.strictObject({ releaseId: uuidDto });

export const CreateOfficialReleaseSchema = z.strictObject({
  label: z.string().trim().min(1).max(20),
  /** What changed, for the game masters the version is offered to. */
  note: z.string().trim().min(1).max(2000).nullable().default(null),
});

export const OfficialReleaseSchema = z.strictObject({
  id: uuidDto,
  rulesetId: uuidDto,
  label: z.string(),
  note: z.string().nullable(),
  status: z.enum(["BUILDING", "READY", "FAILED"]),
  failure: z.string().nullable(),
  /** Records per data file of the version. */
  counts: z.record(z.string(), z.number().int()).nullable(),
  sizeBytes: z.number().int().nullable(),
  /** Display name of the administrator who released it; null when unknown or gone. */
  releasedByName: z.string().nullable(),
  createdAt: isoDateTimeDto,
  readyAt: isoDateTimeDto.nullable(),
});

export const ResponseOfficialReleasesSchema = z.strictObject({ data: z.array(OfficialReleaseSchema) });

/** What a release would change now, compared with the newest version. */
export const ResponseOfficialChangesSchema = z.strictObject({
  /** The newest version; null: nothing released yet, everything is new. */
  since: z.strictObject({ id: uuidDto, label: z.string(), readyAt: isoDateTimeDto.nullable() }).nullable(),
  entries: z.array(
    z.strictObject({
      /** The data file (kind of content), e.g. `features`, `monsters`. */
      file: z.string(),
      /** The workbench's content; null for content no longer there. */
      assetId: uuidDto.nullable(),
      name: z.string(),
      change: z.enum(["NEW", "CHANGED", "REMOVED"]),
      /** Fields that changed (as the history names them). */
      fields: z.array(z.string()),
    }),
  ),
  unchanged: z.number().int().min(0),
});

export type CreateOfficialReleaseDto = z.infer<typeof CreateOfficialReleaseSchema>;
export type OfficialReleaseDto = z.infer<typeof OfficialReleaseSchema>;
export type ResponseOfficialChangesDto = z.infer<typeof ResponseOfficialChangesSchema>;
