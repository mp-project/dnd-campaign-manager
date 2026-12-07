import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseLocationDto,
  toLocationFullResponse,
  toLocationPlayerResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationDto";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";

/** The full view for GMs, editors and administrators; players the player view of a shared place. */
export class GetLocationUseCase {
  constructor(
    private readonly service: LocationsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; locationId: string },
  ): Promise<ResponseLocationDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableLocation(access, input);
    const surroundings = await this.service.surroundingsOf(access, found);

    return access.isFullView
      ? toLocationFullResponse(found, surroundings)
      : toLocationPlayerResponse(found, surroundings);
  }
}
