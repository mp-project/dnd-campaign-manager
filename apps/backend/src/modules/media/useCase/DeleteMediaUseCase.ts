import type { PublicService } from "#core/app/publicService";
import { ForbiddenError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseMediaRemovedDto } from "#src/modules/media/domain/dto/ResponseMediaDto";
import type { MediaQuotaService } from "#src/modules/media/service/MediaQuotaService";
import { MediaService } from "#src/modules/media/service/MediaService";

/** Not an action of the history: files have none, and the object is removed after the commit. */
export class DeleteMediaUseCase {
  constructor(
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly quota: MediaQuotaService,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; mediaId: string },
  ): Promise<ResponseMediaRemovedDto> {
    const { db } = this.mediaService;

    await this.assetsService.assertCanWrite(context, "EDIT", input.campaignId, db);

    const file = await this.mediaService.requireFileInCampaign(input.campaignId, input.mediaId);

    if (file.scope === "SYSTEM" && !isSysAdminRole(context.systemRole)) {
      throw new ForbiddenError("Insufficient permissions");
    }

    const actorId = this.assetsService.assertAuthenticated(context);

    await this.mediaService.deleteIfUnused({ ...input, actorId });

    logEvent(LOG_EVENTS.media.fileDeleted, { id: input.mediaId }, { campaignId: input.campaignId });

    return {
      storageUsage: await this.quota.findVisibleUsage(context, input.campaignId),
    };
  }
}
