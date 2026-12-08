import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseLocationMarkerListDto } from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import type { LocationMapService } from "#src/modules/locations/service/LocationMapService";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";

/** The markers of a place the viewer reads: all for the full view, players those shown with it. */
export class ListLocationMarkersUseCase {
  constructor(
    private readonly map: LocationMapService,
    private readonly locations: LocationsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; locationId: string },
  ): Promise<ResponseLocationMarkerListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const place = await this.locations.requireReadableLocation(access, input);

    return { data: await this.map.listMarkers(access, place) };
  }
}
