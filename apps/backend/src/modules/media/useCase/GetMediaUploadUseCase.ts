import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseMediaUploadDto,
  toMediaUploadResponse,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import { MediaUploadService } from "#src/modules/media/service/MediaUploadService";
import type { MediaWriteRules } from "#src/modules/media/service/MediaWriteRules";

/** Tells a client that lost its connection which parts it still has to send. */
export class GetMediaUploadUseCase {
  constructor(
    private readonly uploadService: MediaUploadService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly writeRules: MediaWriteRules,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; uploadId: string },
  ): Promise<ResponseMediaUploadDto> {
    await this.writeRules.assertCanHandleUpload(context, input.campaignId, this.uploadService.db,
    );

    const upload = await this.uploadService.require({
      ...input,
      actorId: this.assetsService.assertAuthenticated(context),
    });

    return toMediaUploadResponse(upload, await this.uploadService.listUploadedParts(upload));
  }
}
