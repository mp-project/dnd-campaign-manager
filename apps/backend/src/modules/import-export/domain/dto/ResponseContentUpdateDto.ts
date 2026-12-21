import { z } from "zod";

import { CONTENT_SOURCE_KINDS } from "#src/modules/import-export/domain/entities/CampaignImportsTable";

/** Where copies came from: the official package of a ruleset (`id` the ruleset) or a marketplace package. */
const ContentSourceSchema = z.strictObject({
  kind: z.enum(CONTENT_SOURCE_KINDS),
  id: z.uuid(),
  /** The package's title, or for the official package the ruleset's name. */
  title: z.string(),
  /** A package of its author's library (private) rather than of the marketplace. */
  library: z.boolean(),
  /** Marked as official: the official package, or a marketplace package the administrators mark so. */
  official: z.boolean(),
});

/** A package the campaign took over, the version it holds and a newer one to update to. */
const ResponseContentInstallSchema = z.strictObject({
  id: z.uuid(),
  source: ContentSourceSchema,
  /** Null for official content copied before any release of it. */
  installed: z.strictObject({ versionId: z.uuid(), label: z.string() }).nullable(),
  /** A newer version, when there is one. */
  available: z
    .strictObject({ versionId: z.uuid(), label: z.string(), note: z.string().nullable(), releasedAt: z.date() })
    .nullable(),
  /**
   * A library entry whose content changed in the library since its newest version: copying it
   * again (`POST …/marketplace/library-copies` with the entry) builds a new version and updates.
   */
  libraryChanged: z.boolean(),
  installedAt: z.date(),
  updatedAt: z.date(),
});

export const ResponseContentUpdateListSchema = z.strictObject({ data: z.array(ResponseContentInstallSchema) });

export type ResponseContentUpdateListDto = z.infer<typeof ResponseContentUpdateListSchema>;

export const ResponseContentOriginSchema = z.strictObject({
  assetId: z.uuid(),
  source: ContentSourceSchema,
  /** The version it was last written in; null for official content copied before any release. */
  versionLabel: z.string().nullable(),
  /** Whether the campaign changed it since; null for players. */
  changed: z.boolean().nullable(),
});

/** Where content came from, for those of the asked ones that are copies of a package. */
export const ResponseContentOriginsSchema = z.strictObject({ data: z.array(ResponseContentOriginSchema) });

export type ResponseContentOriginsDto = z.infer<typeof ResponseContentOriginsSchema>;
