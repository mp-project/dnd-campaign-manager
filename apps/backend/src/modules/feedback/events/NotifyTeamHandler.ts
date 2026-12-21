import type { EmailPort } from "#core/email/port";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { renderFeedbackEmail } from "#src/modules/feedback/email/FeedbackEmailTemplate";
import { FEEDBACK_SUBMITTED_EVENT, type FeedbackSubmittedEvent } from "#src/modules/feedback/events/FeedbackSubmittedEvent";
import type { FeedbackService } from "#src/modules/feedback/service/FeedbackService";

/** Mails the team a short notice about a new report (`CONTACT_EMAIL_TO`); without address or mail port nothing. */
@EventHandler(FEEDBACK_SUBMITTED_EVENT, { durable: true })
export class NotifyTeamHandler extends AbstractEventHandler<FeedbackSubmittedEvent> {
  constructor(
    private readonly service: FeedbackService,
    private readonly emailPort: EmailPort | undefined,
    private readonly recipient: string | undefined,
  ) {
    super();
  }

  async handle(event: FeedbackSubmittedEvent): Promise<void> {
    if (!this.emailPort || !this.recipient) return;
    const report = await this.service.findWithSender(event.payload.reportId);

    if (!report) return;
    await this.emailPort.send({
      purpose: "feedback",
      to: this.recipient,
      ...renderFeedbackEmail(report.report, report.senderName),
    });
  }
}
