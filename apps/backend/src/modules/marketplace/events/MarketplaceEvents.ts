import type { DomainEvent } from "#core/events/DomainEvent";
import type { MarketplaceNews } from "#src/modules/marketplace/email/MarketplaceMessages";
import type { MarketplaceReportRow } from "#src/modules/marketplace/domain/entities/MarketplaceTables";

export const MARKETPLACE_VERSION_SUBMITTED_EVENT = "marketplace.version.submitted";
export const MARKETPLACE_PACKAGE_DECIDED_EVENT = "marketplace.package.decided";
export const MARKETPLACE_REPORT_RECEIVED_EVENT = "marketplace.report.received";
export const MARKETPLACE_REPORT_DECIDED_EVENT = "marketplace.report.decided";

/** A version was submitted; the worker builds its file (`BuildPackageVersionHandler`). */
export type MarketplaceVersionSubmittedEvent = DomainEvent<typeof MARKETPLACE_VERSION_SUBMITTED_EVENT, { versionId: string }>;

/**
 * A reviewer decided about a package. Recorded in the outbox by the admin website, in the action
 * that wrote the decision (version status and reason, package listing or lock); the author learns
 * it here (`InformPackageAuthorHandler`: realtime, and a letter for all but `unlocked`). `versionId`
 * names the version decided about, null for a lock or unlock.
 */
export type MarketplacePackageDecidedEvent = DomainEvent<
  typeof MARKETPLACE_PACKAGE_DECIDED_EVENT,
  { packageId: string; versionId: string | null; news: MarketplaceNews | "unlocked" }
>;

/** An account reported a package; it gets a letter confirming the receipt (`InformReporterHandler`). */
export type MarketplaceReportReceivedEvent = DomainEvent<typeof MARKETPLACE_REPORT_RECEIVED_EVENT, { reportId: string }>;

/**
 * A reviewer decided about a report. Recorded by the admin website in the action that wrote the
 * decision; the reporter gets a letter with it, the reviewer's `note` and the ways to object
 * (`InformReporterHandler`).
 */
export type MarketplaceReportDecidedEvent = DomainEvent<
  typeof MARKETPLACE_REPORT_DECIDED_EVENT,
  { reportId: string; decision: NonNullable<MarketplaceReportRow["decision"]>; note: string | null }
>;
