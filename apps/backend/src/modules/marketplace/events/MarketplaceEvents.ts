import type { DomainEvent } from "#core/events/DomainEvent";
import type { MarketplaceNews } from "#src/modules/marketplace/email/MarketplaceMessages";

export const MARKETPLACE_VERSION_SUBMITTED_EVENT = "marketplace.version.submitted";
export const MARKETPLACE_PACKAGE_DECIDED_EVENT = "marketplace.package.decided";

/** A version was submitted; the worker builds its file (`BuildPackageVersionHandler`). */
export type MarketplaceVersionSubmittedEvent = DomainEvent<typeof MARKETPLACE_VERSION_SUBMITTED_EVENT, { versionId: string }>;

/** A reviewer decided about a package; its author gets a letter (`InformPackageAuthorHandler`). */
export type MarketplacePackageDecidedEvent = DomainEvent<
  typeof MARKETPLACE_PACKAGE_DECIDED_EVENT,
  { packageId: string; versionId: string | null; news: MarketplaceNews }
>;
