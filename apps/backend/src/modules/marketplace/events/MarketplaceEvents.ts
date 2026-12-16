import type { DomainEvent } from "#core/events/DomainEvent";
import type { MarketplaceNews } from "#src/modules/marketplace/email/MarketplaceMessages";

export const MARKETPLACE_VERSION_SUBMITTED_EVENT = "marketplace.version.submitted";
export const MARKETPLACE_PACKAGE_DECIDED_EVENT = "marketplace.package.decided";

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
