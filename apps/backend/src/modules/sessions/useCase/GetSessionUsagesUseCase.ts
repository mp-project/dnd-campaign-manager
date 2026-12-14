import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetLinksService, ResponseAssetUsagesDto } from "#src/modules/asset-links/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

/** Where the session is used: links and other modules' usages, as far as the viewer reads them. */
export class GetSessionUsagesUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
  ) {}

  async execute(context: RequestContext, input: SessionPath): Promise<ResponseAssetUsagesDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { asset } = await this.service.requireReadableSession(access, input);

    return this.links.getUsages(access, asset.id);
  }
}
