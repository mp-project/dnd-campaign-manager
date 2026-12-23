import type { AppDatabase } from "#core/db/pool";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { MarketplaceRepository } from "#src/modules/marketplace/domain/repository/MarketplaceRepository";
import {
  MARKETPLACE_REPORT_DECIDED_EVENT,
  MARKETPLACE_REPORT_RECEIVED_EVENT,
  type MarketplaceReportDecidedEvent,
  type MarketplaceReportReceivedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";

/**
 * Tells the reporter of a package, as the DSA asks, that the report arrived and later what was
 * decided. A letter in the app only (the reporter has an account), one per event
 * (`sourceEventId`); a report whose reporter deleted the account gets none.
 */
@EventHandler(MARKETPLACE_REPORT_RECEIVED_EVENT, MARKETPLACE_REPORT_DECIDED_EVENT, { durable: true })
export class InformReporterHandler extends AbstractEventHandler<MarketplaceReportReceivedEvent | MarketplaceReportDecidedEvent> {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: MarketplaceRepository,
    private readonly notifications: NotificationsModuleDependencies["service"],
  ) {
    super();
  }

  async handle(event: MarketplaceReportReceivedEvent | MarketplaceReportDecidedEvent): Promise<void> {
    const report = await this.repository.findReport(this.db, event.payload.reportId);
    if (!report?.reporterId) return;

    const params = { packageTitle: report.packageTitle, reason: report.reason };
    const letter =
      event.name === MARKETPLACE_REPORT_DECIDED_EVENT
        ? {
            kind: "MARKETPLACE_REPORT_DECIDED" as const,
            messageKey: "notifications.letters.marketplaceReportDecided",
            params: { ...params, decision: event.payload.decision, note: event.payload.note },
          }
        : { kind: "MARKETPLACE_REPORT_RECEIVED" as const, messageKey: "notifications.letters.marketplaceReportReceived", params };

    await this.notifications.deliver({
      userId: report.reporterId,
      campaignId: null,
      ...letter,
      subjectId: null,
      sourceEventId: event.id,
    });
  }
}
