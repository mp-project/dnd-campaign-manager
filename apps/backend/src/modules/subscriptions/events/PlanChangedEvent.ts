import type { DomainEvent } from "#core/events/DomainEvent";

export const PLAN_CHANGED_EVENT = "subscriptions.plan.changed";

/** An account got another plan; what it allows (limits, read-only campaigns) changed with it. */
export type PlanChangedEvent = DomainEvent<typeof PLAN_CHANGED_EVENT, { accountId: string }>;
