import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestMediaQueryDto } from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  type ResponseMediaListDto,
  toMediaFullResponse,
  toMediaListResponse,
  toMediaPlayerResponse,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import type { MediaQuotaService } from "#src/modules/media/service/MediaQuotaService";
import { MediaService } from "#src/modules/media/service/MediaService";

export class ListMediaUseCase {
  constructor(
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly quota: MediaQuotaService,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestMediaQueryDto },
  ): Promise<ResponseMediaListDto> {
    const access = await this.assetsService.access(context, input.campaignId);
    const { viewer } = access;
    const { db, repository } = this.mediaService;
    const { limit, cursor, kind } = input.query;

    if (viewer.view === "PLAYER") {
      const page = await repository.listFilesPage(db, {
        campaignId: viewer.campaignId,
        limit,
        cursor,
        kind,
        onAssetIds: await access.listReadableOwnIds(),
      });

      return toMediaListResponse({
        page,
        data: page.items.map((file) => toMediaPlayerResponse(file, viewer.campaignId)),
        limit,
        storageUsage: null,
      });
    }

    const hiddenAssetIds = [...access.hiddenAssetIds];
    const page = await repository.listFilesPage(db, {
      campaignId: viewer.campaignId,
      limit,
      cursor,
      kind,
      hiddenAssetIds,
    });
    const usage = await repository.countAssignments(
      db,
      page.items.map((file) => file.id),
      hiddenAssetIds,
    );

    return toMediaListResponse({
      page,
      data: page.items.map((file) =>
        toMediaFullResponse(file, viewer.campaignId, usage.get(file.id) ?? 0),
      ),
      limit,
      storageUsage: await this.quota.findVisibleUsage(context, viewer.campaignId),
    });
  }
}
