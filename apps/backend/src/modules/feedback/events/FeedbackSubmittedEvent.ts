import type { DomainEvent } from "#core/events/DomainEvent";

export const FEEDBACK_SUBMITTED_EVENT = "feedback.report.submitted";

/** An account sent a report; the team gets a short mail about it (`NotifyTeamHandler`). */
export type FeedbackSubmittedEvent = DomainEvent<typeof FEEDBACK_SUBMITTED_EVENT, { reportId: string }>;
