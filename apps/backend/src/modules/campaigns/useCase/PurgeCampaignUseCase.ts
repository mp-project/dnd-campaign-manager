import { randomUUID } from "node:crypto";

import type { EventBus } from "#core/events/EventBus";
import { ValidationError } from "#core/error/http/ValidationError";
import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { reportErrorInContext } from "#core/log/reportError";
import type { PurgeCampaignDto } from "#src/modules/campaigns/domain/dto/PurgeCampaignDto";
import {
  CAMPAIGN_DELETED_EVENT,
  type CampaignDeletedEvent,
} from "#src/modules/campaigns/events/CampaignDeletedEvent";
import {
  listPurgedCampaignMembers,
  purgeCampaignRows,
} from "#src/modules/campaigns/purge/purgeCampaignRows";
import type { CampaignPurge } from "#src/modules/campaigns/service/CampaignPurge";
import type { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";

/** Message key of the letter to former members; the client shows it in the reader's language. */
const CAMPAIGN_DELETED_LETTER_KEY = "notifications.letters.campaignDeleted";

type PurgeCampaignInput = {
  campaignId: string;
  /** `accountDeleted`: the game master's account is being deleted; the letters say so instead of naming them. */
  reason?: "accountDeleted";
} & PurgeCampaignDto;

/**
 * Deletes a campaign for good, archived or not: every module's rows, its history and the
 * campaign, in one transaction; files in storage after the commit. Nothing can bring it back, so
 * the request must name the campaign. Only the game master (and system admins).
 *
 * No history (it goes as well); the log line `campaign.deleted` is what remains. Every other member
 * gets a letter, written in the same transaction because afterwards nothing of the campaign is left
 * to name; `InformFormerMembersHandler` (durable) then pushes and mails them.
 */
export class PurgeCampaignUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly purge: CampaignPurge,
    private readonly history: HistoryPort,
    private readonly eventBus: EventBus,
    private readonly notifications: NotificationsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: PurgeCampaignInput): Promise<void> {
    const actorId = await this.campaignsService.requireActorId(context);
    const actor = await this.campaignsService.usersDependencies.useCases.getOneUserBy.execute({ userId: actorId });
    const { campaignId } = input;
    const eventId = randomUUID();

    const { event, afterCommit } = await this.campaignsService.transactionManager.inTransaction(
      async (tx) => {
        // Writers share-lock the campaign, so they finish first and nothing new comes in.
        await this.campaignsService.lockCampaign(tx, campaignId);
        await this.campaignsService.assertCanManage(context, campaignId, tx);

        const campaign = await this.campaignsService.repository.findById(tx, campaignId);

        if (!campaign || campaign.name !== input.confirmName) {
          throw new ValidationError("The name does not match the campaign", { reason: "confirmName" });
        }

        // Official campaigns' only member is the system account, which reads no letters.
        const memberIds = campaign.kind === "WORKBENCH" || campaign.kind === "OFFICIAL" ? [] : await listPurgedCampaignMembers(tx, campaignId);
        const lostLetterRecipientIds = await this.notifications.listRecipientsOfCampaign(tx, campaignId);
        const work = await this.purge.run(tx, campaignId);

        await this.history.deleteCampaignHistory(tx, campaignId);
        await purgeCampaignRows(tx, campaignId);

        // Without a campaign: the letter outlives it (and its cascade).
        const letters = await this.notifications.writeLetters(
          tx,
          memberIds
            .filter((userId) => userId !== actorId)
            .map((userId) => ({
              userId,
              campaignId: null,
              kind: "CAMPAIGN_DELETED" as const,
              messageKey: CAMPAIGN_DELETED_LETTER_KEY,
              params: input.reason
                ? { campaignName: campaign.name, deletedByName: null, reason: input.reason }
                : { campaignName: campaign.name, deletedByName: actor?.displayName ?? null },
              subjectId: null,
              sourceEventId: eventId,
            })),
        );
        const deleted: CampaignDeletedEvent = {
          id: eventId,
          name: CAMPAIGN_DELETED_EVENT,
          occurredAt: new Date(),
          campaignId,
          actorId,
          payload: {
            ownerUserId: campaign.ownerUserId,
            memberIds,
            letterIds: letters.map((letter) => letter.id),
            lostLetterRecipientIds,
          },
        };

        // After the campaign's open events were removed, so this one stays.
        await this.eventBus.record(tx, [deleted]);

        return { event: deleted, afterCommit: work };
      },
    );

    logEvent(
      LOG_EVENTS.campaign.deleted,
      { id: campaignId, members: event.payload.memberIds.length },
      { campaignId },
    );
    await this.eventBus.publish([event]);

    for (const work of afterCommit) {
      try {
        await work();
      } catch (error) {
        // The campaign is gone already; leftovers in storage are swept by the media cleanup.
        reportErrorInContext(error, "Work after deleting a campaign failed", {
          task: "campaigns.purge",
          campaignId,
        });
      }
    }
  }
}
