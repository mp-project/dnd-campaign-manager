import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { LocationMapView } from "#src/modules/locations/domain/dto/BaseLocationMapDto";
import {
  type ResponseLocationPositionListDto,
  toLocationPositionListResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import type { LocationMapService } from "#src/modules/locations/service/LocationMapService";

/** The positions of one view, of every place the viewer reads (players: those shared with them). */
export class ListLocationPositionsUseCase {
  constructor(
    private readonly map: LocationMapService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; view: LocationMapView },
  ): Promise<ResponseLocationPositionListDto> {
    const access = await this.assets.access(context, input.campaignId);

    return toLocationPositionListResponse(await this.map.listPositions(access, input));
  }
}
