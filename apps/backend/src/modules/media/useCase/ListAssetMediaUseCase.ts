import { inShownLanguage } from "#src/modules/media/domain/inShownLanguage";
import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseAssetMediaListDto,
  toAssetMediaFullResponse,
  toAssetMediaPlayerResponse,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import { MediaService } from "#src/modules/media/service/MediaService";

export class ListAssetMediaUseCase {
  constructor(
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; assetId: string; languages?: "all" | undefined },
  ): Promise<ResponseAssetMediaListDto> {
    const access = await this.assetsService.access(context, input.campaignId);
    const asset = await this.assetsService.requireReadable(access, input.assetId);
    // Authors of their own content (a player's character) manage its pictures, so they see them whole.
    const isPlayer = !access.isFullView && !access.isOwnAuthored(asset);
    const all = await this.mediaService.repository.listAssignmentsOfAsset(this.mediaService.db, asset.id);
    const rows = input.languages === "all" && !isPlayer ? all : inShownLanguage(all);

    if (isPlayer) {
      return {
        data: rows
          .filter(
            ({ assignment, file }) =>
              assignment.visibility === "WITH_ASSET" && file.status === "READY",
          )
          .map(({ assignment, file }) => toAssetMediaPlayerResponse(assignment, file)),
      };
    }

    return {
      data: rows.map(({ assignment, file }) => toAssetMediaFullResponse(assignment, file)),
    };
  }
}
