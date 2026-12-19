import type { EmailPort } from "#core/email/port";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { reportErrorInContext } from "#core/log/reportError";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";
import { sessionCalendar, sessionCalendarFileName } from "#src/modules/sessions/domain/SessionCalendar";
import { sessionAppUrl } from "#src/modules/sessions/domain/SessionLinks";
import {
  renderSessionEmail,
  type SessionMessageInput,
  type SessionNews,
  sessionPush,
} from "#src/modules/sessions/email/SessionMessages";
import {
  SESSION_CANCELLED_EVENT,
  SESSION_INVITED_EVENT,
  SESSION_REMINDED_EVENT,
  SESSION_RESCHEDULED_EVENT,
  type SessionLetterEvent,
} from "#src/modules/sessions/events/SessionEvents";
import type { SessionsService } from "#src/modules/sessions/service/SessionsService";
import type { UsersModuleDependencies } from "#src/modules/users/index";

type Letter = {
  news: SessionNews;
  kind: "SESSION_INVITATION" | "SESSION_RESCHEDULED" | "SESSION_CANCELLED" | "SESSION_REMINDER";
  messageKey: string;
};

/** Letter kind and message key of each news. */
function letterOf(event: SessionLetterEvent): Letter {
  switch (event.name) {
    case SESSION_INVITED_EVENT:
      return { news: "invited", kind: "SESSION_INVITATION", messageKey: "notifications.letters.sessionInvitation" };
    case SESSION_RESCHEDULED_EVENT:
      return { news: "rescheduled", kind: "SESSION_RESCHEDULED", messageKey: "notifications.letters.sessionRescheduled" };
    case SESSION_CANCELLED_EVENT:
      return { news: "cancelled", kind: "SESSION_CANCELLED", messageKey: "notifications.letters.sessionCancelled" };
    case SESSION_REMINDED_EVENT:
      return event.payload.reminder === "START"
        ? { news: "reminder", kind: "SESSION_REMINDER", messageKey: "notifications.letters.sessionReminder" }
        : { news: "answerReminder", kind: "SESSION_REMINDER", messageKey: "notifications.letters.sessionAnswerReminder" };
  }
}

/**
 * Tells the participants of a session what happened to it: a letter in the app (with the answer
 * inside, for invitations), and push and mail as each of them chose (`sessions`). Decided when the
 * worker runs: accounts no longer invited or no longer members get nothing, and invitations or
 * changes of a session called off meanwhile are left out (the cancellation comes instead). One
 * letter per account and event (`sourceEventId`), so a repeated job writes nothing twice and sends
 * no second mail; push and mail are hints next to the letter, a failed send is reported, not thrown.
 * Reminders go only to those they still fit (`START`: said yes, `ANSWER`: no answer yet), and while
 * the session hasn't started; nothing goes out for a session archived meanwhile, or in an archived
 * campaign, except a cancellation. Every mail carries the session as calendar file (a cancellation
 * with `STATUS:CANCELLED`), so the entry in the reader's calendar follows it.
 */
@EventHandler(SESSION_INVITED_EVENT, SESSION_RESCHEDULED_EVENT, SESSION_CANCELLED_EVENT, SESSION_REMINDED_EVENT, {
  durable: true,
})
export class InformSessionParticipantsHandler extends AbstractEventHandler<SessionLetterEvent> {
  constructor(
    private readonly sessions: SessionsService,
    private readonly campaigns: CampaignsModuleDependencies,
    private readonly users: UsersModuleDependencies["service"],
    private readonly notifications: NotificationsModuleDependencies["service"],
    private readonly emailPort: EmailPort | undefined,
    private readonly frontendOrigin: string,
  ) {
    super();
  }

  async handle(event: SessionLetterEvent): Promise<void> {
    if (!event.campaignId) return;

    const found = await this.sessions.repository.findById(this.sessions.db, event.payload.sessionId);
    const campaign = await this.campaigns.service.messageFactsOf(event.campaignId);

    if (!found || !campaign) return;

    const { session, asset } = found;
    const letter = letterOf(event);
    const cancelled = event.name === SESSION_CANCELLED_EVENT;
    const now = new Date();

    if (!cancelled && session.state !== "INVITED") return;
    // Archived meanwhile (the session or its campaign): players can't open it, so nobody is told.
    if (!cancelled && (asset.status === "ARCHIVED" || campaign.archived)) return;
    if (event.name === SESSION_REMINDED_EVENT && session.startsAt.getTime() <= now.getTime()) return;

    const answers =
      event.name === SESSION_REMINDED_EVENT
        ? new Map(
            (await this.sessions.repository.listResponses(this.sessions.db, [session.id])).map((row) => [
              row.userId,
              row.response,
            ]),
          )
        : null;
    const stillFits = (userId: string) => {
      if (event.name !== SESSION_REMINDED_EVENT || !answers) return true;

      return event.payload.reminder === "START" ? answers.get(userId) === "YES" : !answers.has(userId);
    };

    const sender = event.actorId ? await this.users.getOneBy({ userId: event.actorId }) : null;
    const base: SessionMessageInput = {
      news: letter.news,
      campaignName: campaign.name,
      sessionName: asset.title,
      number: session.number,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      mode: session.mode,
      place: session.place,
      replyBy: session.replyBy,
      senderName: sender?.displayName ?? null,
      message: session.invitationMessage,
      fields: event.name === SESSION_RESCHEDULED_EVENT ? event.payload.fields : [],
      responsesReset: event.name === SESSION_RESCHEDULED_EVENT && event.payload.responsesReset,
      url: sessionAppUrl({
        frontendOrigin: this.frontendOrigin,
        campaignId: event.campaignId,
        campaignSlug: campaign.slug,
        sessionId: session.id,
        area: "player",
      }),
    };
    const calendar = {
      filename: sessionCalendarFileName(session.number),
      contentType: "text/calendar; charset=utf-8; method=PUBLISH",
      content: sessionCalendar({
        sessionId: session.id,
        version: session.version,
        number: session.number,
        name: asset.title,
        campaignName: campaign.name,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        mode: session.mode,
        place: session.place,
        description: session.announcement,
        url: base.url,
        cancelled,
        now,
      }),
    };

    for (const userId of event.payload.userIds) {
      if (!cancelled && !session.participantIds.includes(userId)) continue;
      if (!stillFits(userId)) continue;
      if (!(await this.campaigns.access.findCampaignRole(event.campaignId, userId, this.sessions.db))) continue;

      const recipient = await this.users.recipientOf(userId);
      if (!recipient || recipient.status !== "ACTIVE") continue;

      const row = await this.notifications.deliver({
        userId,
        campaignId: event.campaignId,
        kind: letter.kind,
        messageKey: letter.messageKey,
        params: {
          campaignName: campaign.name,
          sessionName: asset.title,
          number: session.number,
          startsAt: session.startsAt.toISOString(),
          senderName: base.senderName,
          ...(event.name === SESSION_RESCHEDULED_EVENT
            ? { previousStartsAt: event.payload.previousStartsAt, responsesReset: event.payload.responsesReset }
            : {}),
        },
        subjectId: session.id,
        sourceEventId: event.id,
        push: () => sessionPush({ ...base, audience: recipient.audience }),
      });

      // A repeat of a delivered letter: its mail went out with it.
      if (!row || !this.emailPort || !recipient.emailVerified || !recipient.channels.sessions.email) continue;

      const message = renderSessionEmail({ ...base, audience: recipient.audience, siteOrigin: this.frontendOrigin });

      try {
        await this.emailPort.send({
          purpose: `sessions.${letter.news}`,
          to: recipient.email,
          subject: message.subject,
          text: message.text,
          html: message.html,
          attachments: [calendar],
        });
      } catch (error) {
        // The letter is in the app; the mail port logged `email.failed` already.
        reportErrorInContext(error, "Could not mail a participant about a session", {
          task: "sessions.inform",
          campaignId: event.campaignId,
          userId,
        });
      }
    }
  }
}
