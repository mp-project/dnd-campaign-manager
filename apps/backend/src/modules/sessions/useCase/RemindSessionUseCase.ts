import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { ResponseSessionReminderDto } from "#src/modules/sessions/domain/dto/RemindSessionDto";
import type { SessionRemindersService } from "#src/modules/sessions/service/SessionRemindersService";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

/**
 * Game master or editors remind the participants who haven't answered (a letter, push and mail as
 * they chose). Nothing of the session changes, so there is no history; the reminder is logged.
 */
export class RemindSessionUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly reminders: SessionRemindersService,
  ) {}

  // The route lets only game master and editors of the campaign in.
  async execute(context: RequestContext, input: SessionPath): Promise<ResponseSessionReminderDto> {
    const actorId = context.actorId as string;
    const userIds = await this.service.transactionManager.inTransaction(async (tx) => {
      const found = await this.service.requireCampaignSession(tx, input);

      return this.reminders.remindOpen(tx, found, actorId, new Date());
    });

    logEvent(
      LOG_EVENTS.session.reminded,
      { id: input.sessionId, reminder: "ANSWER", count: userIds.length, manual: true },
      { campaignId: input.campaignId },
    );

    return { userIds };
  }
}
