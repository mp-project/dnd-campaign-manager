import type { DomainEvent } from "#core/events/DomainEvent";
import type { ReputationTier } from "#src/modules/reputation/domain/ReputationTiers";

/** A change moved an account into another tier; ids and tier codes only. */
export type ReputationTierChangedEvent = DomainEvent<
  "reputation.account.tierChanged",
  { accountId: string; subjectAssetId: string; fromTier: ReputationTier; toTier: ReputationTier }
>;
