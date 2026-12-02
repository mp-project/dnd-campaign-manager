import type { Readable } from "node:stream";

import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestMediaContentQueryDto } from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  MediaService,
  streamedContentHeaders,
  variantKindOf,
} from "#src/modules/media/service/MediaService";

export type MediaContent =
  | { redirectUrl: string }
  | { stream: Readable; headers: Record<string, string> };

/**
 * The rights are checked on every request. With object storage the request then continues there via
 * a short-lived signed link, so the bytes don't pass through the API and seeking in videos works; a
 * revoked right ends when the link does. Without such a storage the API streams the content itself.
 * The route's `signedLink` cache policy lets the browser keep either answer as long as a link works.
 */
export class GetMediaContentUseCase {
  constructor(
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; mediaId: string; query: RequestMediaContentQueryDto },
  ): Promise<MediaContent> {
    const access = await this.assetsService.access(context, input.campaignId);
    const file = await this.mediaService.requireFileForViewer(access, input.mediaId);
    const target = await this.mediaService.resolveContentTarget(
      file,
      variantKindOf(input.query.variant),
      { variantsOnly: !access.isFullView },
    );

    if (this.mediaService.supportsDirectDownload) {
      return { redirectUrl: await this.mediaService.createContentUrl(target) };
    }

    return {
      stream: await this.mediaService.openContent(target),
      headers: streamedContentHeaders(target),
    };
  }
}
