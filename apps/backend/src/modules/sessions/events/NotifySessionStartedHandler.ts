import type { MessageLocale } from "#core/email/locale";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";
import { sessionAppPath } from "#src/modules/sessions/domain/SessionLinks";
import { SESSION_STARTED_EVENT, type SessionStartedEvent } from "#src/modules/sessions/events/SessionEvents";
import type { SessionsService } from "#src/modules/sessions/service/SessionsService";

/**
 * The game master started a session: its participants get a short push message as each of them chose
 * (`sessions`), except who started it. No letter and no mail, since most sit at the table already.
 * Decided when the worker runs: nothing once the session no longer runs, or for accounts that left.
 */
@EventHandler(SESSION_STARTED_EVENT, { durable: true })
export class NotifySessionStartedHandler extends AbstractEventHandler<SessionStartedEvent> {
  constructor(
    private readonly sessions: SessionsService,
    private readonly campaigns: CampaignsModuleDependencies,
    private readonly notifications: NotificationsModuleDependencies["service"],
  ) {
    super();
  }

  async handle(event: SessionStartedEvent): Promise<void> {
    if (!event.campaignId) return;

    const campaignId = event.campaignId;
    const found = await this.sessions.repository.findById(this.sessions.db, event.payload.sessionId);
    const campaign = await this.campaigns.service.messageFactsOf(campaignId);

    if (!found || !campaign || found.session.state !== "RUNNING") return;

    const path = sessionAppPath({ campaignId, campaignSlug: campaign.slug, sessionId: found.session.id, area: "player" });

    for (const userId of event.payload.userIds) {
      if (userId === event.actorId || !found.session.participantIds.includes(userId)) continue;
      if (!(await this.campaigns.access.findCampaignRole(campaignId, userId, this.sessions.db))) continue;

      await this.notifications.pushHint(
        userId,
        "sessions",
        (locale) => startedPush({ number: found.session.number, sessionName: found.asset.title, campaignName: campaign.name, locale }),
        path,
      );
    }
  }
}

function startedPush(input: { number: number; sessionName: string; campaignName: string; locale: MessageLocale }): { title: string; body: string } {
  return input.locale === "en"
    ? { title: `Session ${input.number} has begun`, body: `“${input.sessionName}” in ${input.campaignName} is running.` }
    : { title: `Session ${input.number} hat begonnen`, body: `„${input.sessionName}“ in ${input.campaignName} läuft.` };
}
