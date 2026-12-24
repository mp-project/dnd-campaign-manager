import type { DomainEvent } from "#core/events/DomainEvent";

export const CAMPAIGN_IMPORT_UPLOADED_EVENT = "import-export.import.uploaded";
export const CAMPAIGN_IMPORT_CONFIRMED_EVENT = "import-export.import.confirmed";
export const CAMPAIGN_IMPORT_RESUMED_EVENT = "import-export.import.resumed";

/** The file of an import is complete; the worker checks it (`CheckCampaignImportHandler`). */
export type CampaignImportUploadedEvent = DomainEvent<typeof CAMPAIGN_IMPORT_UPLOADED_EVENT, { importId: string }>;

/** The person decided what to import; the worker writes it (`ApplyCampaignImportHandler`). */
export type CampaignImportConfirmedEvent = DomainEvent<typeof CAMPAIGN_IMPORT_CONFIRMED_EVENT, { importId: string }>;

/**
 * A write cut off goes on: started again after its worker went silent, or by the person after it
 * was paused; the worker goes on from the journal (`ApplyCampaignImportHandler`).
 */
export type CampaignImportResumedEvent = DomainEvent<typeof CAMPAIGN_IMPORT_RESUMED_EVENT, { importId: string }>;

export const CONTENT_VERSION_RELEASED_EVENT = "import-export.version.released";

/**
 * A new version of a package campaigns take over is out (an official release, an approved
 * marketplace version): campaigns holding an older one are offered the update (`OfferContentUpdateHandler`).
 */
export type ContentVersionReleasedEvent = DomainEvent<
  typeof CONTENT_VERSION_RELEASED_EVENT,
  { sourceKind: "OFFICIAL" | "PACKAGE"; sourceId: string; versionId: string }
>;
