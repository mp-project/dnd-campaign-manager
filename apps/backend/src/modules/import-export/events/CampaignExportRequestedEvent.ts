import type { DomainEvent } from "#core/events/DomainEvent";

export const CAMPAIGN_EXPORT_REQUESTED_EVENT = "import-export.export.requested";

/** A game master or editor asked for an export; the worker builds it (`BuildCampaignExportHandler`). */
export type CampaignExportRequestedEvent = DomainEvent<typeof CAMPAIGN_EXPORT_REQUESTED_EVENT, { exportId: string }>;
