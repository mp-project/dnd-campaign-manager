import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseMediaRemovedDto } from "#src/modules/media/domain/dto/ResponseMediaDto";
import type { MediaQuotaService } from "#src/modules/media/service/MediaQuotaService";
import { MediaUploadService } from "#src/modules/media/service/MediaUploadService";
import type { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";

export class AbortMediaUploadUseCase {
  constructor(
    private readonly uploadService: MediaUploadService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly writeRules: MediaWriteRules,
    private readonly quota: MediaQuotaService,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; uploadId: string },
  ): Promise<ResponseMediaRemovedDto> {
    await this.writeRules.assertCanHandleUpload(context, input.campaignId, this.uploadService.db,
    );

    const upload = await this.uploadService.require({
      ...input,
      actorId: this.assetsService.assertAuthenticated(context),
    });

    await this.uploadService.abort(upload);

    logEvent(LOG_EVENTS.media.uploadAborted, { id: upload.id }, { campaignId: input.campaignId });

    return {
      storageUsage: await this.quota.findVisibleUsage(context, input.campaignId),
    };
  }
}
