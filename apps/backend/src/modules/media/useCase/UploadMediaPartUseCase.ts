import type { Readable } from "node:stream";

import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseMediaUploadPartDto } from "#src/modules/media/domain/dto/ResponseMediaDto";
import { MediaUploadService } from "#src/modules/media/service/MediaUploadService";

export class UploadMediaPartUseCase {
  constructor(
    private readonly uploadService: MediaUploadService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: {
      campaignId: string;
      uploadId: string;
      partNumber: number;
      contentLength: number | null;
      stream: Readable;
    },
  ): Promise<ResponseMediaUploadPartDto> {
    await this.assetsService.assertCanWrite(context, "EDIT", input.campaignId,
      this.uploadService.db,
    );

    const upload = await this.uploadService.require({
      campaignId: input.campaignId,
      uploadId: input.uploadId,
      actorId: this.assetsService.assertAuthenticated(context),
    });

    return this.uploadService.uploadPart({
      upload,
      partNumber: input.partNumber,
      contentLength: input.contentLength,
      stream: input.stream,
    });
  }
}
