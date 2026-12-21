import type { RequestContext } from "#core/http/requestContext";
import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import type { RealtimeBroker } from "#core/realtime/broker";
import type { SetCampaignPictureDto } from "#src/modules/media/domain/dto/CampaignPictureDto";
import type { MediaService } from "#src/modules/media/service/MediaService";

/** The game master chooses the campaign's picture (the route lets only them and administrators in). */
export class SetCampaignPictureUseCase {
  constructor(
    private readonly media: MediaService,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, campaignId: string, command: SetCampaignPictureDto): Promise<void> {
    await this.media.setCampaignPicture(campaignId, command.mediaId, context.actorId as string);
    logEvent(LOG_EVENTS.campaign.pictureChanged, { id: campaignId, removed: command.mediaId === null });
    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "campaign", campaignId });
  }
}
