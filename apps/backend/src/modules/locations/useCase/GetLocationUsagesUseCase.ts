import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetLinksService, ResponseAssetUsagesDto } from "#src/modules/asset-links/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";

/** Where the place is used: links, places inside it and other modules' usages, as far as the viewer reads them. */
export class GetLocationUsagesUseCase {
  constructor(
    private readonly service: LocationsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; locationId: string },
  ): Promise<ResponseAssetUsagesDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { asset } = await this.service.requireReadableLocation(access, input);

    return this.links.getUsages(access, asset.id);
  }
}
