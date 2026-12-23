import type { EmailPort } from "#core/email/port";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { reportErrorInContext } from "#core/log/reportError";
import {
  campaignDeletedPush,
  type CampaignDeletedMessageInput,
  renderCampaignDeletedEmail,
} from "#src/modules/campaigns/email/CampaignDeletedMessages";
import {
  CAMPAIGN_DELETED_EVENT,
  type CampaignDeletedEvent,
} from "#src/modules/campaigns/events/CampaignDeletedEvent";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";
import type { UsersModuleDependencies } from "#src/modules/users/index";

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

/**
 * The letters to the former members were written with the deletion (the campaign is gone, so
 * nothing could be looked up later). This announces each one in the app, pushes it and mails it,
 * each as the member chose (`campaignDeleted`). Each letter is claimed before anything is sent, so
 * a repeated job (after a failure or a crash) skips the letters done already. Push and mail are
 * hints next to the letter: a failed send is reported, not thrown.
 */
@EventHandler(CAMPAIGN_DELETED_EVENT, { durable: true })
export class InformFormerMembersHandler extends AbstractEventHandler<CampaignDeletedEvent> {
  constructor(
    private readonly notifications: NotificationsModuleDependencies["service"],
    private readonly users: UsersModuleDependencies["service"],
    private readonly emailPort: EmailPort | undefined,
    private readonly frontendOrigin: string,
  ) {
    super();
  }

  async handle(event: CampaignDeletedEvent): Promise<void> {
    for (const letterId of event.payload.letterIds) {
      const letter = await this.notifications.claimAnnouncement(letterId);

      // Announced by an earlier run of this job, or deleted by its recipient in the meantime.
      if (!letter) continue;

      const names: CampaignDeletedMessageInput = {
        campaignName: text(letter.params.campaignName) ?? "",
        deletedByName: text(letter.params.deletedByName),
        reason: letter.params.reason === "accountDeleted" ? "accountDeleted" : null,
      };

      await this.notifications.announce(letter, (locale) => campaignDeletedPush({ ...names, locale }));
      await this.mail(letter.userId, names, event.campaignId);
    }
  }

  private async mail(userId: string, names: CampaignDeletedMessageInput, campaignId: string | null): Promise<void> {
    if (!this.emailPort) return;

    const recipient = await this.users.recipientOf(userId);

    if (!recipient || recipient.status !== "ACTIVE" || !recipient.emailVerified || !recipient.channels.campaignDeleted.email) {
      return;
    }

    const message = renderCampaignDeletedEmail({
      ...names,
      locale: recipient.audience.locale,
      siteOrigin: this.frontendOrigin,
    });

    try {
      await this.emailPort.send({
        purpose: "campaigns.deleted",
        to: recipient.email,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      // The letter is in the app; the mail port logged `email.failed` already.
      reportErrorInContext(error, "Could not mail a former member about a deleted campaign", {
        task: "campaigns.purge",
        campaignId,
        userId,
      });
    }
  }
}
