import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { CreateMediaUploadDto } from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  type ResponseCreateMediaUploadDto,
  toMediaUploadResponse,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import type { MediaQuotaService } from "#src/modules/media/service/MediaQuotaService";
import { MediaUploadService } from "#src/modules/media/service/MediaUploadService";
import type { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";

export class CreateMediaUploadUseCase {
  constructor(
    private readonly uploadService: MediaUploadService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly quota: MediaQuotaService,
    private readonly writeRules: MediaWriteRules,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: CreateMediaUploadDto },
  ): Promise<ResponseCreateMediaUploadDto> {
    await this.writeRules.assertCanUpload(context, input.campaignId, input.command.assetId, this.uploadService.db);

    const upload = await this.uploadService.create({
      campaignId: input.campaignId,
      actorId: this.assetsService.assertAuthenticated(context),
      systemRole: context.systemRole,
      input: input.command,
    });

    logEvent(
      LOG_EVENTS.media.uploadStarted,
      { id: upload.id, mimeType: upload.mimeType, sizeBytes: upload.sizeBytes },
      { campaignId: input.campaignId },
    );

    return {
      ...toMediaUploadResponse(upload, []),
      storageUsage: await this.quota.findVisibleUsage(context, input.campaignId),
    };
  }
}
