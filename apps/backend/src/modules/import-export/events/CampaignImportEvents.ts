import type { DomainEvent } from "#core/events/DomainEvent";

export const CAMPAIGN_IMPORT_UPLOADED_EVENT = "import-export.import.uploaded";
export const CAMPAIGN_IMPORT_CONFIRMED_EVENT = "import-export.import.confirmed";

/** The file of an import is complete; the worker checks it (`CheckCampaignImportHandler`). */
export type CampaignImportUploadedEvent = DomainEvent<typeof CAMPAIGN_IMPORT_UPLOADED_EVENT, { importId: string }>;

/** The person decided what to import; the worker writes it (`ApplyCampaignImportHandler`). */
export type CampaignImportConfirmedEvent = DomainEvent<typeof CAMPAIGN_IMPORT_CONFIRMED_EVENT, { importId: string }>;
